'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

for (const name of ['mapper', 'engine']) {
  const files = ['.', './dist', '../dist', '../mapper', '../engine', '..']
    .map(d => path.join(__dirname, d, name + '.js'));
  const found = files.find(f => fs.existsSync(f));
  assert.ok(found, 'Cannot find ' + name + '.js');
  require(found);
}
const E = globalThis.MendEngine;
const heading = E.fields.join(';');
const input = (...lines) => [heading, ...lines].join('\n');
const line = (id = 'AO-001', date = '2026-12-01', sku = 'P-1', quantity = '2', price = '10.00', code = 'USD') =>
  [id, date, sku, quantity, price, code].join(';');
const money = (price, code) => line(undefined, undefined, undefined, undefined, price, code);
const pinned = Object.fromEntries(E.fields.map((f,i) => [f,i]));
const fixed = (...lines) => E.run(input(...lines), {mapping:pinned});

test('CSV dialect detection is confined to header and handles BOM, escapes, multiline values and CRLF', () => {
  for (const d of [';', ',', '\t', '|']) {
    const data = '\uFEFF"Order, reference"' + d + 'Notes\r\nABC' + d + '"a ""quote""\r\nb, c, d"\r\n' + 'DEF' + d + '""';
    assert.deepEqual(E.parse(data), {headers:['Order, reference', 'Notes'], delimiter:d, rows:[['ABC', 'a "quote"\r\nb, c, d'], ['DEF','']]});
  }
  assert.deepEqual(E.parse('a,b\n1,\n\n3,4\n').rows, [['1',''], [''], ['3','4']]);
});

test('unreadable CSV stops at intake with a failure trace', () => {
  for (const bad of ['', 'a', 'x,y', 'x,,z\na,b,c', 'x,y\n"open', 'x,y\n"a"oops,b', 'x,y\na"b,c', 'x,y\na,\x00', 'x,y\na,\uFFFD']) {
    assert.throws(() => E.run(bad), err => err.trace?.[0].status === 'blocked' && err.trace[0].tool === 'parse.csv');
  }
});

test('all intake budgets fail before release', () => {
  assert.throws(() => E.parse('a,b\n' + '🛒'.repeat(1350000)), /MiB/);
  assert.throws(() => E.parse('a,b\n' + 'a,b\n'.repeat(E.limits.rows + 1)), /25,000/);
  assert.throws(() => E.parse('a,'.repeat(E.limits.columns) + 'b\n1,2'), /64/);
  assert.throws(() => E.parse('a,b\n1,' + 'x'.repeat(E.limits.cell + 1)), /8,192/);
});

test('trained model + solver support reordered vendor columns and extra decoys', () => {
  const r = E.run('Discount;SKU;Unit Price;Order ID;Currency;Qty;Order Date\n5%;A-002;€1.234,50;00001;eur;002;31/12/2026');
  assert.equal(r.status, 'ready', r.issues.join(', '));
  assert.equal(r.verified, true);
  assert.deepEqual(r.mapping, {order_id:3, ordered_at:6, sku:1, quantity:5, unit_price:2, currency:4});
  assert.deepEqual(r.clean, [['00001','2026-12-31','A-002','2','1234.50','EUR']]);
  assert.equal(r.changes.length, 4);
  assert.equal(r.trace.at(-1).tool, 'release.verify');
  assert.ok(r.trace.every(step => step.ms >= 0));
});

test('solve globally instead of greedily, including constrained replanning', () => {
  const scores = Object.fromEntries(E.fields.map((f,i) => [f, E.fields.map((_,j)=>i===j?1:0)]));
  scores.order_id = [.96, .92, 0, 0, 0, 0];
  scores.ordered_at = [.91, .01, 0, 0, 0, 0];
  const p = E.plan(scores, 6);
  assert.equal(p.mapping.order_id, 1);
  assert.equal(p.mapping.ordered_at, 0);
  assert.deepEqual(p.issues, []);
  assert.ok(Math.abs(p.margins.order_id - .86) < 1e-10);
  assert.deepEqual(E.plan(scores, 6, {order_id:0}).unresolved, ['ordered_at']);
  assert.throws(() => E.plan(scores, 6, {order_id:0,ordered_at:0}), /separate/);
  assert.throws(() => E.plan(scores, 6, {order_id:6}), /Invalid/);
  assert.throws(() => E.plan(scores, 6, {guess:1}), /Unknown/);
  assert.throws(() => E.plan({...scores, order_id:[1,2,3,4,5,6]}, 6), /Invalid model/);
});

test('matching agrees with exhaustive search on seeded rectangular score matrices', () => {
  let seed = 8081;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2**32);
  for (let t=0; t<10; t++) {
    const columns = Array.from({length:7}, (_,i)=>i);
    const scores = Object.fromEntries(E.fields.map(f => [f, columns.map(random)]));
    const p = E.plan(scores, columns.length);
    function brute(i, cols) {
      return i===6 ? 0 : Math.max(...cols.map(c => scores[E.fields[i]][c] + brute(i+1, cols.filter(x=>x!==c))));
    }
    const actual = E.fields.reduce((total,f) => total + scores[f][p.mapping[f]], 0);
    assert.ok(Math.abs(actual - brute(0, columns)) < 1e-10);
  }
});

test('equally plausible columns stop release until a single manual pin is provided', () => {
  const text = heading + ';quantity\n' + line() + ';4';
  const blocked = E.run(text);
  assert.equal(blocked.status, 'blocked');
  assert.deepEqual(blocked.unresolved, ['quantity']);
  assert.equal(blocked.verified, false);
  assert.deepEqual(blocked.clean, []);
  const fixed = E.run(text, {mapping:{quantity:6}});
  assert.equal(fixed.clean[0][3], '4');
  assert.equal(fixed.verified, true);
  assert.equal(E.run('order_id,sku\nA1,P1').status, 'blocked');
});

test('explicit auto mode uses only valid one-direction evidence', () => {
  const one = line('1', '01/02/2026');
  const a = E.run(input(one), {dateOrder:'auto'});
  assert.equal(a.dateOrder,'unknown');
  assert.match(a.quarantine[0].reasons[0], /Ambiguous date/);
  assert.equal(E.run(input(one), {dateOrder:'MDY'}).clean[0][1], '2026-01-02');
  const b = E.run(input(one,line('2','18/01/2026')), {dateOrder:'auto'});
  assert.equal(b.dateOrder,'DMY');
  assert.equal(b.clean[0][1], '2026-02-01');
  const c = E.run(input(one,line('2','18/01/2026'),line('3','02/20/2026')), {dateOrder:'auto'});
  assert.equal(c.dateOrder,'mixed');
  assert.equal(c.quarantine.length, 1);
  assert.deepEqual(c.sourceLines,[3,4]);
  const d = E.run(input(one, line('2','31/02/2026')), {dateOrder:'auto'});
  assert.equal(d.dateOrder,'unknown');
  assert.equal(d.quarantine.length, 2);
  assert.throws(() => E.run(input(one), {dateOrder:'bad'}), /Date order/);
});

test('calendar constraints, explicit order conflict, year-first dates, leap centuries', () => {
  const result = E.run(input(line('a','02/29/2000'),line('b','02/29/1900'),line('c','2024/2/29'),line('d','31/12/2026'),line('e','06/06/2026')), {dateOrder:'MDY'});
  assert.deepEqual(result.sourceLines,[2,4,6]);
  assert.deepEqual(result.clean.map(c=>c[1]),['2000-02-29','2024-02-29','2026-06-06']);
});

test('price normalization is lexical, locale-aware and does not convert currency', () => {
  for (const [v,c,expected] of [
    ['1.234,56 €','eur','1234.56'], ['1,234.50','GBP','1234.50'], ['USD 00.1','USD','0.10'],
    ['1\u202f200','VND','1200.00'], ['¥200','JPY','200.00'], ['1,234,567','USD','1234567.00'],
    ['999999999999.99','USD','999999999999.99'], ['0','CAD','0.00']
  ]) assert.equal(fixed(money(v,c)).clean[0][4],expected);
  for (const [v,c] of [
    ['1.234','EUR'], ['1,234','USD'], ['1.234.50','USD'], ['1,23.99','USD'], ['1.2345','EUR'],
    ['¥20.01','JPY'], ['€12','USD'], ['12','XXX'], ['+1','GBP'], ['-1','USD'], ['1e3','USD'],
    ['1000000000000','USD'],['2 34','USD'],['€4 USD','USD']
  ]) assert.equal(fixed(money(v,c)).quarantine.length,1, v+' '+c);
});

test('unsafe and malformed records cannot enter canonical output', () => {
  const r = fixed(line('=evil'),line('a','2026-01-01','\t+foo'),line('b','2026-01-01','S1','0'),
    line('c','2026-01-01','S1','2.2'),line('d','2026-01-01','S1','1000000000'),line('e')+';surplus','too;short',line('f'));
  assert.equal(r.quarantine.length,7);
  assert.deepEqual(r.sourceLines,[9]);
  assert.equal(r.verified,true);
});

test('duplicate collapse occurs after normalization and conflict isolation is group-wide', () => {
  const r = fixed(line(), line(' AO-001 ','2026/12/01','P-1','02','10','usd'), line('AO-001','2026-12-01','P-2'),
    line('B'),line('B'),line('B','2026-12-01','P-1','3'), line('C'),line('C','2026-13-01'));
  assert.deepEqual(r.sourceLines, [2,4]);
  assert.deepEqual(r.duplicates.map(x=>[x.line,x.of]),[[3,2]]);
  assert.deepEqual(r.quarantine.map(x=>x.line), [5,6,7,8,9]);
  assert.ok(r.quarantine.every(x=>x.reasons.some(reason=>reason.includes('Conflict'))));
});

test('transient retry is bounded and idempotent, nontransient model failure stops', () => {
  const text=input(line(), line());
  const a=E.run(text), b=E.run(text,{injectFault:true});
  assert.equal(b.trace.filter(t=>t.status==='retry').length,1);
  assert.deepEqual(a.clean,b.clean);
  assert.deepEqual(a.duplicates,b.duplicates);
  const original=globalThis.MendMapper;
  try {
    let calls=0;
    globalThis.MendMapper={infer:()=>{calls++; throw new Error('Permanent model error');}};
    assert.throws(()=>E.run(text), /Permanent/);
    assert.equal(calls,1);
    calls=0;
    globalThis.MendMapper={infer:()=>{calls++; throw Object.assign(new Error('Still unavailable'),{transient:true});}};
    assert.throws(()=>E.run(text), err => err.trace.at(-1).status==='blocked' && err.trace.at(-2).status==='retry');
    assert.equal(calls,2);
  } finally { globalThis.MendMapper=original; }
});

test('verification rejects corrupted output, accounting, lineage and changes', () => {
  const r = fixed(line('a','2026/12/01'),line('a','2026/12/01'),line('b','not-a-date'),line('c'));
  assert.equal(E.verify(JSON.parse(JSON.stringify(r))), true);
  for (const corrupt of [
    p=>p.clean[0][1]='2026-02-29', p=>p.clean[0][3]='8', p=>p.clean[0][4]='1.999',
    p=>p.sourceLines[0]=5, p=>p.duplicates[0].of=5, p=>p.quarantine.pop(), p=>p.changes.pop(),
    p=>p.mapping.quantity=p.mapping.currency, p=>p.quarantine[0].reasons=[]
  ]) {
    const p = JSON.parse(JSON.stringify(r));
    corrupt(p);
    assert.throws(() => E.verify(p), /Release blocked/);
  }
});

test('CSV export is reversible for safe values and escapes spreadsheet formulas', () => {
  const rows=[['a"b','c,d','\nfirst'],['=A1',' \t+cmd','-1'], ['@SUM','＝1','line\nbreak']];
  const encoded = E.csv(['A','B','C'], rows);
  assert.ok(encoded.endsWith('\r\n'));
  assert.deepEqual(E.parse(encoded).rows, [['a"b','c,d',"'\nfirst"],["'=A1","' \t+cmd","'-1"],["'@SUM","'＝1",'line\nbreak']]);
});

test('a malformed row with an identifiable matching key prevents sibling release', () => {
  const r = fixed(line(), line()+';surplus',line('b'),line('b').split(';').slice(0,3).join(';'),line('c'));
  assert.deepEqual(r.sourceLines,[6]);
  assert.equal(r.quarantine.length,4);
  assert.equal(r.verified,true);
});

test('25,000-row synthetic batch at the configured boundary accounts for 100,000 cell edits', () => {
  const fixture = heading + '\n' + Array.from({length:25000}, (_,i) =>
    'ORD-'+i+';31/12/2026;SKU-'+i+';02;1.234,56;eur').join('\n');
  assert.equal(Buffer.byteLength(fixture),1152832);
  const r = E.run(fixture);
  assert.equal(r.verified,true);
  assert.equal(r.clean.length,25000);
  assert.equal(r.changes.length,100000);
  assert.deepEqual(r.clean[24999],['ORD-24999','2026-12-31','SKU-24999','2','1234.56','EUR']);
});

test('hold quarantines differing year-last readings despite a clear DMY or MDY signal', () => {
  for (const [anchor, detected, normal] of [['31/01/2026','DMY','2026-04-03'], ['01/31/2026','MDY','2026-03-04']]) {
    const batch = input(line('a',anchor),line('b','03/04/2026'),line('c','2026-04-03'),line('d','05/05/2026'));
    const standard = E.run(batch,{dateOrder:'auto'});
    assert.equal(standard.dateOrder,detected);
    assert.equal(standard.clean[1][1],normal);
    const held = E.run(batch);
    assert.equal(held.dateOrder,'hold');
    assert.equal(held.dateEvidence.detected,detected);
    assert.equal(held.dateEvidence.ambiguous,1);
    assert.deepEqual(held.sourceLines,[2,4,5]);
    assert.deepEqual(held.clean.map(row=>row[1]),['2026-01-31','2026-04-03','2026-05-05']);
    assert.equal(held.quarantine[0].line,3);
    assert.match(held.quarantine[0].reasons[0],/Ambiguous date/);
    assert.equal(held.verified,true);
    standard.dateOrder='hold';
    assert.throws(()=>E.verify(standard),/source mismatch/);
  }
});

test('hold accepts either unique reading in a mixed batch and still rejects invalid dates', () => {
  const batch = input(line('a','29.02.2024'),line('b','02-29-2024'),line('c','03.04.2026'),
    line('d','04-03-2026'),line('e','29/02/2026'),line('f','2026-04-03'));
  const r = E.run(batch,{dateOrder:'hold'});
  assert.equal(r.dateEvidence.detected,'mixed');
  assert.equal(r.dateEvidence.ambiguous,2);
  assert.deepEqual(r.sourceLines,[2,3,7]);
  assert.deepEqual(r.clean.map(row=>row[1]),['2024-02-29','2024-02-29','2026-04-03']);
  assert.match(r.quarantine[2].reasons[0],/Invalid order date/);
  assert.equal(r.verified,true);
});
