const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
require('../dist/mapper.js');
require('../dist/engine.js');
require('../dist/samples.js');
require('../dist/evaluation.js');
require('../dist/runner.js');
const E=globalThis.MendEngine;
test('synthetic data in the interface matches the corresponding on-disk inputs',()=>{
  for(const s of MendSamples)assert.equal(read('samples/'+s.name),s.text);
  assert.equal(read('mapper/mapper.js'),read('dist/mapper.js'));
});
test('browser audit, CLI core and downloaded CSV agree on Birch',()=>{
  const audit=JSON.parse(read('proof/birch-audit.json'));
  assert.equal(audit.report.mode,'Web Worker');
  assert.equal(audit.options.mapping.unit_price,4);
  assert(E.verify(audit.report));
  const data=read('samples/birch_prices.csv');
  assert.equal(E.run(data).status,'blocked');
  const result=E.run(data,audit.options);
  assert.deepEqual(result.clean,audit.report.clean);
  assert.equal(E.csv(E.fields,result.clean),read('proof/birch-clean.csv'));
});
test('fallback path and strict manifest report the same split',async()=>{
  const r=await MendRunner({text:MendSamples[0].text,options:{dateOrder:MendSamples[0].datePolicy}},new AbortController().signal);
  assert.equal(r.mode,'Main thread');
  const m=JSON.parse(read('proof/harbor-strict.json'));
  assert.equal(m.status,'strict_hold');
  assert(!Object.hasOwn(m.files,'clean.csv'));
  assert.deepEqual(m.counts,{input:r.rows.length,clean:r.clean.length,held:r.quarantine.length,duplicates:r.duplicates.length,edits:r.changes.length});
});
test('benchmark and negative control reproduce the report',()=>{
  assert.deepEqual(MendEvaluation(),JSON.parse(read('proof/benchmark.json')));
});

require('../dist/pilot.js');
const {replay}=require('../dist/replay.js');
const execute=input=>MendRunner(input,new AbortController().signal);
test('all seven synthetic browser checks produce reproducible independent evidence',async()=>{
  const shown=[];
  const evidence=await replay(execute,entry=>shown.push(entry));
  assert.equal(shown.length,7);
  assert.deepEqual(shown,evidence.checks);
  assert.equal(shown[0].verified,false);
  assert.deepEqual(shown[4].clean,shown[1].clean);
  assert.equal(shown[5].held[0].line,3);
  assert.deepEqual(shown[6].audit,JSON.parse(read('proof/pilot.json')));
  for(const k of ['input','approved']) assert.equal(MendShadowSample[k],read('samples/pilot-'+k+'.csv'));
});
test('a renderer cannot report replay success if a changed date policy hides the hold',async()=>{
  await assert.rejects(replay(input=>execute(input.text.includes('MX-2')?
    {...input,options:{dateOrder:'auto'}}:input),()=>{}),/ambiguous date/);
});
test('shadow comparison rejects mutation of the proposed price before scoring',()=>{
  const result=E.run(MendShadowSample.input);
  result.clean[0][4]='99.00';
  assert.throws(()=>MendPilot.audit(result,MendShadowSample.approved));
});
