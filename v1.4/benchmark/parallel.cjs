#!/usr/bin/env node
'use strict';
// Repeatable paired workload. File generation and reference generation are untimed.
const fs = require('node:fs');
const os = require('node:os');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {runBatch} = require('../cli/batch.cjs');
const sha = text => createHash('sha256').update(text).digest('hex');
const feeds = 12, rows = 2500;
const header = 'order_id,ordered_at,sku,quantity,unit_price,currency';

async function main(dir) {
  const expected = [];
  const files = Array.from({length:feeds},(_,f)=>{
    const input = [header], output = [header];
    for (let i=0;i<rows;i++) {
      const order = 'ORD-'+f+'-'+i;
      const sku = 'ITM-'+(i%191);
      const quantity = 1 + (i%7);
      const price = (11+f)+'.'+String(i%100).padStart(2,'0');
      input.push([order,'31/12/2026',sku,'0'+quantity,price,'usd'].join(','));
      output.push([order,'2026-12-31',sku,quantity,price,'USD'].join(','));
    }
    const text = input.join('\n')+'\n';
    const path = join(dir,f+'.csv');
    fs.writeFileSync(path,text,{flag:'wx',mode:0o600});
    expected.push({source:sha(text), csv:sha(output.join('\r\n')+'\r\n')});
    return path;
  });
  const times = {1:[],2:[]};
  let baseline;
  // One unmeasured run in each mode. Alternate order across four measured pairs.
  for (const round of [0,1,2,3,4]) {
    for (const jobs of round%2 ? [2,1] : [1,2]) {
      const start = performance.now();
      const report = await runBatch(files,{jobs});
      const elapsed = performance.now()-start;
      assert.equal(report.status,'pass');
      assert.equal(report.workers,jobs);
      assert.equal(report.rows.passing,feeds*rows);
      assert.deepEqual(report.files.map(f=>({source:f.sourceSha256,csv:f.csvSha256})),expected);
      const {workers,...evidence} = report;
      baseline ??= evidence;
      assert.deepEqual(evidence,baseline);
      if (round) times[jobs].push(+elapsed.toFixed(3));
    }
  }
  const modes = Object.entries(times).map(([jobs,ms])=>{
    const sorted = ms.slice().sort((a,b)=>a-b);
    const median = (sorted[1] + sorted[2])/2;
    return {workers:+jobs,elapsedMs:ms,medianMs:+median.toFixed(3),
      rowsPerSecond:Math.round(feeds*rows*1000/median)};
  });
  console.log(JSON.stringify({
    schema:'mendline.parallel/1', node:process.version, platform:process.platform,
    cpu:os.cpus()[0]?.model, availableParallelism:os.availableParallelism(),
    workload:'Synthetic, independent, single-price CSV feeds. New pool per run. Includes thread startup, file reads, inference, verification, hashing and shutdown. No ERP, network or output writes.',
    feeds, rowsPerFeed:rows, rowsPerRun:feeds*rows, warmupsPerMode:1, measuredPairs:4,
    allRunsMatched:true, oracle:'All 12 source and canonical CSV digests checked on all 10 runs. Ordered reports identical except worker count.',
    expectedDigest:sha(JSON.stringify(expected)), modes,
    medianSpeedRatio:+(modes[0].medianMs/modes[1].medianMs).toFixed(3)
  },null,2));
}

const dir = fs.mkdtempSync(join(os.tmpdir(),'mendline-parallel-'));
main(dir).catch(e=>{console.error(e);process.exitCode=1;})
  .finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
