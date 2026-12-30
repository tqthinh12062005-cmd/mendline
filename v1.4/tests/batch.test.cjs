'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {spawnSync} = require('node:child_process');
const {runBatch} = require('../cli/batch.cjs');
const sample = name => join(__dirname,'..','samples',name+'.csv');
const valid = sample('pilot-approved');
const ambiguous = sample('birch_prices');
const mixed = sample('harbor_orders');
function staging(t) {
  const dir = fs.mkdtempSync(join(tmpdir(),'mendline-pool-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('Batch preserves input order across lane counts and withholds entire problematic feeds',async()=>{
  const files = [mixed,valid,ambiguous,sample('northwind_dates'),sample('pilot-input')];
  const serial = await runBatch(files,{jobs:1});
  const parallel = await runBatch(files,{jobs:2});
  assert.equal(parallel.workers,2);
  assert.deepEqual({...parallel,workers:1},serial);
  assert.equal(parallel.status,'review');
  assert.deepEqual(parallel.files.map(r=>r.position),[1,2,3,4,5]);
  assert.deepEqual(parallel.files.map(r=>r.status),['review','pass','blocked','review','review']);
  assert.equal(parallel.rows.passing,4);
  const r = parallel.rows;
  assert.equal(r.parsed,r.blocked+r.held+r.duplicates+r.candidates);
  for (const f of parallel.files) {
    assert.equal(Boolean(f.csvSha256), f.status==='pass');
  }
  assert.doesNotMatch(JSON.stringify(parallel),/PX-101|HB-8041|csv"|harbor_orders|pilot-approved/);
});

test('Repeated file content under different names prevents a batch pass', async t=>{
  const dir = staging(t);
  const second = join(dir,'renamed.csv');
  fs.copyFileSync(valid,second);
  const report = await runBatch([valid,second],{jobs:2});
  assert.equal(report.status,'review');
  assert.equal(report.rows.passing,0);
  assert.equal(report.feeds.repeated,2);
  assert.ok(report.files.every(f=>f.repeated && !f.csvSha256));
});

test('A duplicate row alone puts the whole feed into review',async t=>{
  const path = join(staging(t),'rep.csv');
  const original = fs.readFileSync(valid,'utf8').trim();
  fs.writeFileSync(path,original+'\n'+original.split('\n')[1]);
  const report = await runBatch([path],{jobs:4});
  assert.equal(report.workers,1);
  assert.equal(report.status,'review');
  assert.equal(report.rows.held,0);
  assert.equal(report.rows.duplicates,1);
  assert.equal(report.rows.passing,0);
  assert.equal(report.files[0].csvSha256,undefined);
});

test('Bad inputs stop approval without exposing records or causing other lanes to lose results',async t=>{
  const dir = staging(t);
  const binary = join(dir,'Binary.csv'), huge = join(dir,'Huge.csv');
  fs.writeFileSync(binary,Buffer.from([0xff,0xfe]));
  fs.writeFileSync(huge,'');
  fs.truncateSync(huge,5*1024*1024+1);
  const report = await runBatch([dir,binary,huge,join(dir,'Private.csv'),valid],{jobs:2});
  assert.equal(report.status,'error');
  assert.equal(report.feeds.error,4);
  assert.equal(report.files[4].status,'pass');
  assert.equal(report.rows.parsed,4);
  assert.doesNotMatch(JSON.stringify(report),/Private|Binary|Huge/);
  assert.deepEqual(fs.readdirSync(dir).sort(),['Binary.csv','Huge.csv']);
});

test('Unbounded pool sizes, timeouts and queue lengths rejected before dispatch',async()=>{
  for (const args of [{jobs:0},{jobs:2.5},{jobs:5},{timeoutMs:0},{timeoutMs:120001}]) {
    await assert.rejects(runBatch([valid],args),{exitCode:2});
  }
  await assert.rejects(runBatch([]),{exitCode:2});
  await assert.rejects(runBatch(Array(257).fill(valid)),{exitCode:2});
});

test('Pool timeout rejects without returning a partial pass',async()=>{
  await assert.rejects(runBatch([mixed,valid],{jobs:1,timeoutMs:1}),/stopped or timed out/);
});

test('Batch CLI never writes output files and signals distinct exit codes', t=>{
  const cwd = staging(t);
  const cli = require.resolve('../cli/batch.cjs');
  for (const [code,...args] of [[0,valid],[1,'missing.csv'],[2,'--jobs','5',valid],
      [2,'--jobs','1','--jobs','2',valid],[3,valid,ambiguous]]) {
    const r = spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',timeout:15000});
    assert.equal(r.status,code,r.stderr);
    assert.equal(JSON.parse(r.stdout).status,['pass','error','error','review'][code]);
    assert.deepEqual(fs.readdirSync(cwd),[]);
  }
});
