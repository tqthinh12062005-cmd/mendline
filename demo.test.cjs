const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
require('./mapper.js');
require('./engine.js');
require('./samples.js');
require('./evaluation.js');
require('./runner.js');
const E=globalThis.MendEngine;
test('synthetic data in the interface matches the corresponding on-disk inputs',()=>{
  for(const s of MendSamples)assert.equal(read(s.name),s.text);
  const archived=JSON.parse(read('harbor-strict.json')).code.modelSha256;
  const digest=require('node:crypto').createHash('sha256').update(read('mapper.js').replace(/\r\n/g,'\n')).digest('hex');
  assert.equal(digest,archived);
});
test('browser audit, CLI core and downloaded CSV agree on Birch',()=>{
  const audit=JSON.parse(read('birch-audit.json'));
  assert.equal(audit.report.mode,'Web Worker');
  assert.equal(audit.options.mapping.unit_price,4);
  assert(E.verify(audit.report));
  const data=read('birch_prices.csv');
  assert.equal(E.run(data).status,'blocked');
  const result=E.run(data,audit.options);
  assert.deepEqual(result.clean,audit.report.clean);
  assert.equal(E.csv(E.fields,result.clean),read('birch-clean.csv'));
});
test('fallback path and strict manifest report the same split',async()=>{
  const r=await MendRunner({text:MendSamples[0].text,options:{}},new AbortController().signal);
  assert.equal(r.mode,'Main thread');
  const m=JSON.parse(read('harbor-strict.json'));
  assert.equal(m.status,'strict_hold');
  assert(!Object.hasOwn(m.files,'clean.csv'));
  assert.deepEqual(m.counts,{input:r.rows.length,clean:r.clean.length,held:r.quarantine.length,duplicates:r.duplicates.length,edits:r.changes.length});
});
test('benchmark and negative control reproduce the report',()=>{
  assert.deepEqual(MendEvaluation(),JSON.parse(read('benchmark.json')));
});
