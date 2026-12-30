'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.env.MENDLINE_ROOT || path.join(__dirname, '..'));
require(path.join(root, 'dist/mapper.js'));
require(path.join(root, 'dist/engine.js'));
const E = globalThis.MendEngine;
const source = fs.readFileSync(path.join(root, 'samples/birch_prices.csv'), 'utf8').trim();
const plus = (file, label, value) => file.split(/\r?\n/).map((line,i) => line+','+(i ? value : label)).join('\n');
const wide = plus(source, 'Warehouse', 'A1');
const run = (file, controlTotal='USD 773.50') => E.run(file, {controlTotal});
function reject(file) {
  const r = run(file);
  assert.equal(r.status,'blocked');
  assert.equal(r.verified,false);
  assert.equal(r.clean.length,0);
  assert.throws(()=>E.verify(r), /Release blocked/);
}

test('Warehouse is recorded and both price projections survive a wider file', () => {
  const preview = E.run(wide);
  assert.equal(preview.verified,false);
  assert.equal(preview.comparison.available,true);
  assert.deepEqual(preview.comparison.metadataColumns,[7]);
  for (const total of ['USD 773.50', 'USD 975.00']) {
    const original = run(source,total);
    const report = run(wide,total);
    assert.deepEqual(report.clean,original.clean);
    assert.deepEqual(report.comparison.candidates,original.comparison.candidates);
    assert.equal(report.clean.length,10);
    assert.deepEqual(report.comparison.metadataColumns,[7]);
    assert.equal(E.verify(JSON.parse(JSON.stringify(report))),true);
    assert.deepEqual(E.run(wide,{controlTotal:total,injectFault:true}).clean,report.clean);
  }
  assert.equal(run(wide,'USD 773.51').verified,false);
});

test('Leading Region and interleaved Warehouse columns keep the original source indexes', () => {
  const file=plus(wide,'Region','East').split('\n').map(line=>{
    const cells=line.split(',');
    return [8,5,0,6,2,7,4,1,3].map(i=>cells[i]).join(';');
  }).join('\n');
  const r=run(file);
  assert.equal(r.verified,true);
  assert.deepEqual(r.comparison.metadataColumns,[0,5]);
  assert.deepEqual(r.comparison.candidates.map(c=>[c.column,c.total]),[[1,'975.00'],[6,'773.50']]);
  assert.equal(r.mapping.unit_price,6);
  assert.deepEqual(r.clean,run(source).clean);
});

test('64 columns are supported, 65 are rejected at intake', () => {
  let file=source;
  for (let i=1;i<=57;i++) file=plus(file,'Warehouse_'+i,'A'+i);
  const r=run(file);
  assert.equal(r.verified,true);
  assert.equal(r.comparison.metadataColumns.length,57);
  assert.deepEqual(r.clean,run(source).clean);
  assert.throws(()=>run(plus(file,'Region','West')), /64 columns/);
});

test('A third price, unrecognized source or contradictory units stop the whole comparison', () => {
  for(const [label,value] of [['Unit price 2','13.20'],['Unit price per pack','14'],['USD','X'],
    ['Warehouse costs','55'],['Discount','0'],['Region price','0'],['Amount','free'],['Region','USD 3'],
    ['Warehouse','15.00'],['Note','=1'],['Warehouse €','2'],['Unclassified','ABC']]) reject(plus(wide,label,value));
  for(const label of ['Unit price (cents)','Unit price per kg','Unit price/pack','Unit price (%)',
    'Unit price per dozen','Unit price per carton','Unit price (EUR)','Unit price ?','Unit price ×100'])
    reject(wide.replace('Unit price alt',label));
});

test('A monetary value past row 128 cannot hide in metadata',()=>{
  const header=wide.split('\n')[0];
  const file=[header,...Array.from({length:129},(_,i)=>'B-'+i+',2026-12-19,A-1,1,1.00,2.00,USD,A1')].join('\n');
  assert.ok(run(file,'USD 129.00').verified);
  assert.equal(run(file.replace(/A1$/,'€95'),'USD 129.00').verified,false);
});

test('Verifier independently rechecks metadata, scores and the losing alternative',()=>{
  const r=run(wide);
  assert.ok(E.verify(r));
  for(const alter of [
    a=>{a.headers[7]='Unit price 3';},
    a=>{a.rows[0][7]='USD 2';},
    a=>{a.comparison.metadataColumns[0]=4;},
    a=>{delete a.comparison;},
    a=>{a.scores.unit_price[5]=a.comparison.candidates[1].score=0.95;},
    a=>{a.rows[0][5]='1.00';}
  ]) {
    const altered=JSON.parse(JSON.stringify(r));
    alter(altered);
    assert.throws(()=>E.verify(altered),/Release blocked/);
  }
});
