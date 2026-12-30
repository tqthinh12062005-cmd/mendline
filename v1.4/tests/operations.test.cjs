'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const load=p=>fs.readFileSync(require('node:path').join(__dirname,'..',p),'utf8');
require('../dist/mapper.js');require('../dist/engine.js');require('../dist/pilot.js');
const M=require('../dist/reconcile.js'),guard=require('../dist/guard.js');
require('../dist/operations.js');
const {check,record}=MendOps;
const demo=JSON.parse(load('dist/ops-view.js').split('const demo=')[1].split(';\n')[0]);
const run=(s)=>check({operation:'pilot',sources:[s,demo.approved]});
test('Pilot discloses a wrong proposal and exports no order rows or identifiers',()=>{
 assert.equal(demo.raw,load('samples/pilot-input.csv'));
 assert.equal(demo.approved,load('samples/pilot-approved.csv'));
 const {report:r,csv}=run(demo.raw);
 assert.equal(r.status,'stop');assert.equal(r.incorrectReleases,1);assert.equal(r.coverage,.5);assert.equal(csv,null);
 const receipt=record(r,12,7.4);
 assert.equal(receipt.minuteDifference,4.6);assert.equal(receipt.decision,'stop');
 assert(!JSON.stringify(receipt).includes('PX-'));
});
test('Fully approved pilot remains read-only, validates timings and measures negative savings',()=>{
 const {report:r,csv}=run(demo.ok);
 assert.equal(r.status,'matched');assert.equal(r.coverage,1);assert.equal(csv,null);
 assert.equal(record(r,1,3).minuteDifference,-2);
 for(const n of [NaN,0,-1,1441,Infinity,'4'])assert.throws(()=>record(r,n,3));
 assert.throws(()=>run(demo.approved));assert.throws(()=>run(''));
 assert.throws(()=>check({operation:'pilot',sources:[demo.raw,demo.approved.split('\n')[0]+'\n']}));
});
test('Cross-file UI returns CSV only for a complete disjoint set',()=>{
 for(const k of ['duplicate','conflict','clean']){
  const out=check({operation:'batch',sources:[M.sample.base,M.sample[k]]});
  assert.equal(!!out.csv,k==='clean');assert.equal('clean' in out.report,false);
 }
});
test('Browser historical replay covers both stored sources and all nine price swaps',()=>{
 const hist=require('../dist/history14.js');
 assert.equal(hist.uk,load('samples/external-uk.csv'));assert.equal(hist.us,load('samples/external-iowa.csv'));
 const result=hist.replay();
 assert.equal(result.uk,96);assert.equal(result.rows.length,9);assert.equal(result.matched,6);
 assert.deepEqual(result.rows[0],['S08102400013','79.44','119.04','119.04','Retail matches']);
 assert.equal(result.rows[1][4],'Hold');
});
test('The line-approval UI examples refuse carton counts and prices per 100 even before projection',()=>{
 const {clean,subtotal,reference}=guard.sample;
 for (const input of [clean.replace('Quantity,','Quantity (cartons),'),clean.replace('Unit price,','Unit price per 100,').replaceAll(',11.90,',',1190.00,')]){
  const r=guard.run(input,reference,subtotal);assert.ok(r.unitIssue);assert.equal(r.status,'blocked');assert.throws(()=>guard.csv(r));
 }
});
