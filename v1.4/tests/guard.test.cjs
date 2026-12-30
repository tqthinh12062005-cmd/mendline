'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const {createHash} = require('node:crypto');
require('../dist/mapper.js');
require('../dist/engine.js');
const guard = require('../dist/guard.js');
const {clean, tampered, reference, subtotal} = guard.sample;
const sample = k => path.resolve(__dirname,'../samples/guard-'+k+'.csv');
const check = (source = clean, approved = reference, amount = subtotal) => guard.run(source,approved,amount);
function blocked(report) {
  assert.equal(report.status,'blocked');
  assert.deepEqual(report.clean,[]);
  assert.throws(()=>guard.csv(report));
}
const split = s => s.trimEnd().split('\n');

test('Guard demo inputs on disk match the browser samples',()=>{
  for (const k of ['clean','tampered','reference'])
    assert.equal(fs.readFileSync(sample(k),'utf8').replaceAll('\r\n','\n'),guard.sample[k]);
});

test('Guard refuses compensated price changes even when the aggregate passes',()=>{
  const aggregate = MendEngine.run(tampered,{controlTotal:subtotal});
  assert.equal(aggregate.verified,true);
  assert.equal(aggregate.clean.length,10);
  const report = check(tampered);
  blocked(report);
  assert.ok(report.subtotalMatched);
  assert.equal(report.selectedColumn,5);
  assert.equal(report.matched,8);
  assert.equal(report.changed,2);
  assert.equal(report.priceMismatches,2);
  assert.deepEqual(report.issues.map(i=>[i.orderId,i.sku,i.actual,i.expected,i.deltaCents]),[
    ['BR-100','MUG-809','11.93','11.90','6'],['BR-101','MUG-810','11.88','11.90','-6']
  ]);
});

test('Approve by composite key, independent of reference order. Keep source order.',()=>{
  const [header, ...lines] = split(reference);
  const r = check(clean,[header,...lines.reverse()].join('\r\n'));
  assert.equal(r.matched,10);
  assert.equal(r.status,'ready');
  assert.equal(guard.csv(r),reference.replaceAll('\n','\r\n'));
  assert.throws(()=>{r.clean[0][4]='99.00';});
  assert.throws(()=>guard.csv(JSON.parse(JSON.stringify(r))));
  assert.throws(()=>guard.csv({...r,status:'ready'}));
});

test('Reference never selects or repairs a price column',()=>{
  const mismatch = check(clean,reference,'USD 975.00');
  blocked(mismatch);
  assert.equal(mismatch.selectedColumn,6);
  assert.equal(mismatch.priceMismatches,10);
  const alt = check(clean,reference.replaceAll('11.90','15.00'),'USD 975.00');
  assert.equal(alt.status,'ready');
  assert.equal(alt.selectedColumn,6);
  assert.equal(alt.clean[9][4],'15.00');
  assert.equal(check(clean,reference,'USD 773.51').subtotalMatched,false);
});

test('Missing, malformed or mismatched subtotals never permit release',()=>{
  for(const amount of [null,undefined,773.5,'773.50','USD 773.5','EUR 773.50','USD 773.51','USD 00773.50'])
    blocked(guard.run(clean,reference,amount));
});

test('A missing key, extra key, changed SKU or changed order ID vetoes the whole batch',()=>{
  const short = split(reference).slice(0,-1).join('\n');
  const long = reference+split(reference)[1].replace('BR-100','BR-200')+'\n';
  const less = check(clean,short), more = check(clean,long);
  blocked(less); blocked(more);
  assert.equal(less.unexpected,1);
  assert.equal(more.missing,1);
  for (const [oldId,newId] of [['BR-100','BR-200'],['MUG-809','MUG-819']]) {
    const mismatch = check(clean,reference.replace(oldId,newId));
    blocked(mismatch);
    assert.equal(mismatch.unexpected,1);
    assert.equal(mismatch.missing,1);
  }
});

test('Validate date, quantity, unit price and currency on every matched key',()=>{
  for (const [before,after,field] of [
    ['2026-12-19','2026-12-18','ordered_at'],[',2,',',5,','quantity'],
    ['11.90','11.91','unit_price'],['USD','EUR','currency']
  ]) {
    const r=check(clean,reference.replace(before,after));
    blocked(r);
    assert.equal(r.matched,9);
    assert.equal(r.changed,1);
    assert.equal(r.issues[0].field,field);
  }
});

test('Reject repeated source or approved keys, even exact duplicates',()=>{
  blocked(check(clean+split(clean)[1]+'\n'));
  blocked(check(clean,reference+split(reference)[1]+'\n'));
  blocked(check(clean,reference+split(reference)[1].replace('11.90','11.99')+'\n'));
});

test('Fail closed on invalid CSV and noncanonical approvals',()=>{
  for (const bad of ['',null,undefined,reference.split('\n')[0],clean,
    reference.replace('order_id','Order ID'),reference.replace('BR-100','@BR-100'),
    reference.replace('BR-100',' BR-100'),reference.replace('2026-12-19','2026-02-30'),
    reference.replace('11.90','11.9'),reference.replace(',2,',',02,'),
    reference.replace('USD','usd'),reference.replace('USD','VND'),
    reference.replace('USD','INVALID'),reference.replace('USD','USD,extra')])
    blocked(guard.run(clean,bad,subtotal));
  for (const source of ['',null,reference,clean.replace('2026-12-19','07/03/2026')])
    blocked(check(source));
});

test('CLI reserves fresh output paths and emits no records for rejected batches',t=>{
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),'guard-'));
  t.after(()=>fs.rmSync(temp,{force:true,recursive:true}));
  const cli = path.resolve(__dirname,'../cli/guard.cjs');
  const run = (...args) => {
    const r = spawnSync(process.execPath,[cli,...args],{cwd:temp,encoding:'utf8',timeout:20000});
    assert.equal(r.stderr,'');
    assert.doesNotMatch(r.stdout,/BR-100|MUG-809/);
    return {code:r.status,...JSON.parse(r.stdout)};
  };
  const args = [sample('reference'),'--subtotal',subtotal];
  const out = ['--out','batch'];
  assert.equal(run(sample('tampered'),...args,...out).code,3);
  assert.equal(run(sample('clean'),...args).written,false);
  assert.equal(run(sample('clean'),...args,...out,'--out','other').code,1);
  assert.equal(run(sample('clean'),sample('clean'),'--subtotal',subtotal,...out).code,1);
  assert.deepEqual(fs.readdirSync(temp),[]);
  assert.equal(run(sample('clean'),...args,...out).code,0);
  const dir = path.join(temp,'batch');
  assert.deepEqual(fs.readdirSync(dir).sort(),['clean.csv','manifest.json']);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
  assert.equal(manifest.status,'ready');
  assert.equal(manifest.matched,10);
  const hash = file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const csv = path.join(dir,'clean.csv');
  assert.deepEqual(manifest.sha256,{source:hash(sample('clean')),approved:hash(sample('reference')),clean:hash(csv)});
  assert.equal(run(sample('clean'),...args,...out).code,1);
  assert.equal(hash(csv),manifest.sha256.clean);
});
