'use strict';
// Synthetic fixtures. Control amounts are literal expectations, independent
// of the model and of the engine's decimal and subtotal implementations.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(process.env.MENDLINE_ROOT || path.join(__dirname, '..'));
require(path.join(root, 'dist/mapper.js'));
require(path.join(root, 'dist/engine.js'));
const E = globalThis.MendEngine;
const birch = fs.readFileSync(path.join(root, 'samples/birch_prices.csv'), 'utf8');
const heading = 'Order ID;Order date;SKU;Quantity;Unit price;Unit price alt;Currency';
const dual = (...lines) => [heading, ...lines].join('\n');
const first = 'O-1;2026-10-02;SKU-1;2;1.00;2.00;USD';
const second = 'O-2;2026-10-02;SKU-2;1;5.00;4.00;USD';
const roundTrip = obj => JSON.parse(JSON.stringify(obj));

function expectBlock(report) {
  assert.equal(report.status, 'blocked');
  assert.equal(report.verified, false);
  assert.deepEqual(report.clean, []);
  assert.deepEqual(report.sourceLines, []);
  assert.ok(report.issues.length);
  assert.throws(() => E.verify(report), /Release blocked/);
}

test('Two plausible prices produce separate previews with no release by default', () => {
  const report = E.run(birch);
  expectBlock(report);
  const c = report.comparison;
  assert.equal(c.available, true);
  assert.equal(c.lines, 10);
  assert.equal(c.currency, 'USD');
  assert.equal(c.selected, null);
  assert.deepEqual(c.candidates.map(v => [v.column, v.total]), [[4,'773.50'], [5,'975.00']]);
  assert.equal(c.difference, '201.50');
});

for (const [controlTotal, column, price] of [['USD 773.50',4,'11.90'], ['USD 975.00',5,'15.00']]) {
  test(controlTotal + ' resolves only its own source and survives JSON round-trip and retry', () => {
    const report = E.run(birch, {controlTotal});
    assert.equal(report.verified, true);
    assert.equal(report.comparison.controlTotal, controlTotal);
    assert.equal(report.comparison.selected, column);
    assert.equal(report.mapping.unit_price, column);
    assert.deepEqual(report.clean.map(row => row[4]), Array(10).fill(price));
    assert.deepEqual(report.sourceLines, [2,3,4,5,6,7,8,9,10,11]);
    assert.equal(E.verify(roundTrip(report)), true);
    const retry = E.run(birch, {controlTotal, injectFault:true});
    assert.deepEqual(retry.comparison, report.comparison);
    assert.deepEqual(retry.clean, report.clean);
    assert.equal(retry.trace.filter(t => t.status === 'retry').length, 1);
    assert.deepEqual(retry.trace.filter(t => ['price.compare','subtotal.match','plan.recheck','release.verify'].includes(t.tool))
      .map(t => [t.tool,t.status]), [['price.compare','ok'],['subtotal.match','ok'],['plan.recheck','ok'],['release.verify','ok']]);
  });
}

test('Column positions come from the planner even when prices precede the order ID', () => {
  const reordered = birch.trim().split(/\r?\n/).map(line => {
    const cells = line.split(',');
    return [5,0,6,2,4,1,3].map(i => cells[i]).join(';');
  }).join('\n');
  const r = E.run(reordered, {controlTotal:'USD 975.00'});
  assert.equal(r.comparison.selected, 0);
  assert.equal(r.mapping.unit_price, 0);
  assert.equal(r.clean.length, 10);
  assert.deepEqual(r.clean[0], ['BR-100','2026-12-19','MUG-809','2','15.00','USD']);
  assert.ok(E.verify(roundTrip(r)));
});

test('One cent of error, another currency, malformed text and numeric controls all fail closed', () => {
  for (const controlTotal of ['USD 773.49','USD 773.51','EUR 773.50','773.50','USD 773.5',
    'USD 0773.50','USD 773,50','USD 7.735e2','USD -773.50',773.50,'',null]) {
    expectBlock(E.run(birch, {controlTotal}));
  }
});

test('Different line prices with the same aggregate remain unresolved', () => {
  const report = E.run(dual(first, second.replace('4.00','3.00')), {controlTotal:'USD 7.00'});
  expectBlock(report);
  assert.equal(report.comparison.difference,'0.00');
  assert.equal(report.comparison.selected,null);
  assert.match(report.issues.join(' '),/both/i);
});

test('Beyond safe integer precision, one cent on the last line still decides the winner', () => {
  const exact = dual('O-1;2026-10-02;SKU-1;999999999;999999999999.99;999999999999.99;USD',
    'O-2;2026-10-02;SKU-2;1;0.01;0.02;USD');
  const r = E.run(exact, {controlTotal:'USD 999999998999990000000.03'});
  assert.equal(r.comparison.difference,'0.01');
  assert.equal(r.comparison.selected,5);
  assert.equal(r.clean[1][4],'0.02');
  assert.equal(E.verify(roundTrip(r)),true);
});

test('Locale-aware price parsing precedes exact multiplication', () => {
  const data = dual('O-1;2026-10-02;SKU-1;3;€0,10;€0,11;EUR');
  const r = E.run(data,{controlTotal:'EUR 0.30'});
  assert.equal(r.comparison.difference,'0.03');
  assert.equal(r.comparison.selected,4);
  assert.equal(r.clean[0][4],'0.10');
});

for (const [reason, text] of [
  ['mixed currencies', dual(first, second.replace('USD','EUR'))],
  ['a broken alternative price', dual(first, second.replace('4.00','NA'))],
  ['a repeated order line', dual(first, first, second)],
  ['an unknown extra source', [heading+';Unclassified',first+';a',second+';b'].join('\n')],
  ['a price column labelled in cents', dual(first,second).replace('Unit price alt','Unit price (cents)')],
  ['a conflicting currency symbol', dual(first,second).replace('Unit price alt','Unit price (€)')],
  ['an unresolved shipping date', dual(first,second).replace('Order date','Shipment Date')]
]) {
  test('A matching subtotal cannot bypass ' + reason, () => {
    const r = E.run(text, {controlTotal:'USD 7.00'});
    expectBlock(r);
    assert.equal(r.comparison.available, false);
  });
}

test('A subtotal cannot override a manual price pin or authorize an unrelated feed', () => {
  expectBlock(E.run(birch,{mapping:{unit_price:4},controlTotal:'USD 975.00'}));
  expectBlock(E.run(dual(first).replace(';Unit price alt','').replace(';2.00;USD',';USD'),
    {controlTotal:'USD 2.00'}));
});

test('Subtotal matching requires explicit policy for ambiguous dates even with an anchor', () => {
  const text = dual(first.replace('2026-10-02','31/12/2026'),second.replace('2026-10-02','03/04/2026'));
  for (const dateOrder of ['auto','hold','MDY']) {
    expectBlock(E.run(text,{controlTotal:'USD 7.00',dateOrder}));
  }
  const report = E.run(text,{controlTotal:'USD 7.00',dateOrder:'DMY'});
  assert.deepEqual(report.clean.map(row => row[1]),['2026-12-31','2026-04-03']);
  assert.ok(E.verify(roundTrip(report)));
});

test('Changing the selected column, line count, accepted amount or currency fails audit replay', () => {
  const report = E.run(birch,{controlTotal:'USD 773.50'});
  for (const alter of [
    c => { c.selected = 5; }, c => { c.lines--; },
    c => { c.controlTotal = 'USD 975.00'; }, c => { c.currency = 'EUR'; },
    c => { c.candidates[0].total = '773.51'; }, c => { c.candidates[1].total = '773.50'; }
  ]) {
    const copy = roundTrip(report);
    alter(copy.comparison);
    assert.throws(() => E.verify(copy), /Release blocked/);
  }
});

// A replay must also check the losing projection. A second candidate
// changed to some other non-matching total would otherwise go unnoticed.
for (const [label, corrupt] of [
  ['the unselected total', r => { r.comparison.candidates[1].total = '974.99'; }],
  ['the gap between projections', r => { r.comparison.difference = '201.49'; }],
  ['the number of alternatives', r => { r.comparison.candidates.pop(); }],
  ['the source column of the alternative', r => { r.comparison.candidates[1].column = 4; }],
  ['the alternate input cells', r => { r.rows[2][5] = '15.01'; }]
]) {
  test('JSON verifier rejects a change to ' + label, () => {
    const report = roundTrip(E.run(birch,{controlTotal:'USD 773.50'}));
    assert.ok(E.verify(report));
    corrupt(report);
    assert.throws(() => E.verify(report), /Release blocked/);
  });
}

const ambiguous = 'O-100;01/02/2026;SP-123;25;1250;USD';
const validAnchor = 'O-200;31/01/2026;SP-125;2;1;USD';
const dateFeed = (...anchors) => [E.fields.join(';'), ambiguous, ...anchors].join('\n');
for (const [label, anchors, excluded] of [
  ['invalid fields',[';31/01/2026;;0;bad;XXX'],1],
  ['conflicting key',[validAnchor,validAnchor.replace(';2;1;', ';3;1;')],2],
  ['malformed sibling',[validAnchor,'O-200;31/01/2026;SP-125'],1],
  ['repeated key',[validAnchor,validAnchor],2]
]) {
  test('A date anchor with ' + label + ' cannot determine another order’s date', () => {
    const r = E.run(dateFeed(...anchors), {dateOrder:'auto'});
    assert.equal(r.dateEvidence.excludedAnchors,excluded);
    assert.equal(r.dateEvidence.DMY,0);
    assert.equal(r.dateOrder,'unknown');
    assert.ok(!r.sourceLines.includes(2));
    assert.match(r.quarantine.find(q => q.line === 2).reasons.join(' '),/ambiguous/i);
    assert.ok(E.verify(roundTrip(r)));
  });
}
test('A single valid anchor counts, while a conflicting invalid signal can only veto', () => {
  const r=E.run(dateFeed(validAnchor), {dateOrder:'auto'});
  assert.equal(r.dateOrder,'DMY');
  assert.equal(r.clean[0][1],'2026-02-01');
  const veto=E.run(dateFeed(validAnchor,'O-300;01/31/2026;SP-222;0;1;USD'), {dateOrder:'auto'});
  assert.equal(veto.dateEvidence.DMY,1);
  assert.equal(veto.dateEvidence.MDY,0);
  assert.equal(veto.dateEvidence.excludedAnchors,1);
  assert.equal(veto.dateOrder,'mixed');
  assert.deepEqual(veto.sourceLines,[3]);
});

function cliFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'mendline-control-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'orders.csv'),birch);
  function run(status,script,...args) {
    const child=spawnSync(process.execPath,[path.join(root,script),...args],
      {cwd:dir,encoding:'utf8',timeout:10000});
    assert.equal(child.status,status,child.stderr + child.stdout);
    const r=JSON.parse(child.stdout);
    assert.equal(r.exitCode,status);
    return r;
  }
  const invoke=(status,...args) => run(status,'cli/mendline.cjs','orders.csv','--json','--out','out',...args);
  return {dir,invoke,run};
}

test('CLI creates no directory on mismatch, wrong currency or duplicate subtotal flags', t => {
  const {dir,invoke}=cliFixture(t);
  for (const amount of ['USD 773.49','EUR 773.50','USD 773.5']) {
    const r=invoke(3,'--subtotal',amount);
    assert.equal(r.status,'blocked');
    assert.equal(r.verified,false);
    assert.deepEqual(fs.readdirSync(dir),['orders.csv']);
  }
  invoke(2,'--subtotal','USD 773.50','--subtotal','USD 975.00');
  assert.deepEqual(fs.readdirSync(dir),['orders.csv']);
});

test('CLI writes the selected projection and prohibits reuse of its batch-specific subtotal', t => {
  const {dir,invoke,run}=cliFixture(t);
  const r=invoke(0,'--strict','--subtotal','USD 975.00');
  assert.equal(r.plan.unit_price.column,6);
  assert.equal(r.plan.unit_price.pinned,false);
  assert.equal(r.comparison.selected,5);
  assert.equal(r.comparison.controlTotal,'USD 975.00');
  const read=name => fs.readFileSync(path.join(dir,'out',name),'utf8');
  const manifest=JSON.parse(read('manifest.json'));
  assert.deepEqual(manifest.comparison,r.comparison);
  assert.equal(manifest.verified,true);
  const rows=E.parse(read('clean.csv')).rows;
  assert.deepEqual(rows.map(row=>row[4]),Array(10).fill('15.00'));
  const refusal=run(3,'policies/replay.cjs','--manifest','out/manifest.json','--previous','orders.csv',
    '--out','reused','orders.csv');
  assert.match(refusal.message,/subtotal/i);
  assert.equal(fs.existsSync(path.join(dir,'reused')),false);
});
