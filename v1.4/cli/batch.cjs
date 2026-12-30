#!/usr/bin/env node
'use strict';
const {Worker} = require('node:worker_threads');
const {parseArgs} = require('node:util');
const {availableParallelism} = require('node:os');
const {resolve} = require('node:path');

const help = 'Usage: node cli/batch.cjs [--jobs 1..4] feed1.csv [feed2.csv ...]\n' +
  'Check 1–256 independent files in strict mode. JSON only. No files written.\n' +
  'Exit 0 pass, 1 processing error, 2 usage, 3 review required.\n';
const usageError = () => Object.assign(new Error('Invalid batch options'), {exitCode:2});

function aggregate(results, workers) {
  // Count both copies as repeats, regardless of which worker finished first.
  const frequencies = new Map();
  for (const {sourceSha256:hash} of results) {
    if (hash) frequencies.set(hash, (frequencies.get(hash) || 0) + 1);
  }
  const files = results.map((r,i) => {
    const repeated = frequencies.get(r.sourceSha256) > 1;
    const file = {position:i+1,...r,repeated};
    if (repeated) delete file.csvSha256;
    return file;
  });
  const feeds = {total:files.length, pass:0, blocked:0, review:0, error:0, repeated:0};
  const rows = {parsed:0, blocked:0, candidates:0, held:0, duplicates:0, passing:0};
  for (const r of files) {
    feeds[r.status]++;
    if (r.repeated) feeds.repeated++;
    if (r.status === 'error') continue;
    rows.parsed += r.rows;
    if (r.status === 'blocked') rows.blocked += r.rows;
    else {
      rows.candidates += r.candidates;
      rows.held += r.held;
      rows.duplicates += r.duplicates;
    }
    if (r.status === 'pass' && !r.repeated) rows.passing += r.rows;
  }
  const status = feeds.error ? 'error' : feeds.pass !== feeds.total || feeds.repeated ? 'review' : 'pass';
  return {schema:'mendline.batch/1', mode:'read_only', status, workers, feeds, rows, files};
}

async function runBatch(files, {jobs=Math.min(2,availableParallelism()), timeoutMs=30000}={}) {
  if (!Array.isArray(files) || !files.length || files.length > 256 ||
      files.some(f => typeof f !== 'string' || !f || f.includes('\0')) ||
      !Number.isInteger(jobs) || jobs < 1 || jobs > 4 ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000) throw usageError();
  const paths = files.map(file=>resolve(file));
  const count = Math.min(jobs, paths.length);
  const results = new Array(paths.length);
  const pool = [];
  let cursor = 0;
  let cancelled = false;
  function lane(worker) {
    return new Promise((done, fail) => {
      let timer, current;
      const stop = () => {
        clearTimeout(timer);
        cancelled = true;
        fail(new Error('Worker stopped or timed out'));
      };
      function dispatch() {
        if (cancelled) return stop();
        if (cursor >= paths.length) return done();
        current = cursor++;
        timer = setTimeout(stop, timeoutMs);
        worker.postMessage({index:current, file:paths[current]});
      }
      worker.once('error', stop);
      worker.once('exit', stop);
      worker.on('message', ({index,result}) => {
        clearTimeout(timer);
        if (index !== current || results[index] || !result) return stop();
        results[index] = result;
        dispatch();
      });
      dispatch();
    });
  }
  try {
    for (let i=0; i<count; i++) {
      pool.push(new Worker(require.resolve('./batch-worker.cjs'), {
        resourceLimits:{maxOldGenerationSizeMb:256}
      }));
    }
    await Promise.all(pool.map(lane));
    return aggregate(results, count);
  } finally {
    cancelled = true;
    await Promise.all(pool.map(w=>w.terminate()));
  }
}

module.exports = {runBatch};
if (require.main === module) {
  async function main() {
    let flags;
    try {
      flags = parseArgs({allowPositionals:true, strict:true, options:{
        jobs:{type:'string', multiple:true}, help:{type:'boolean',short:'h'}
      }});
    } catch { throw usageError(); }
    if (flags.values.help) return process.stdout.write(help);
    const jobs = flags.values.jobs;
    if (jobs && (jobs.length !== 1 || !/^[1-4]$/.test(jobs[0]))) throw usageError();
    const report = await runBatch(flags.positionals, {jobs:jobs ? Number(jobs[0]) : undefined});
    process.stdout.write(JSON.stringify(report,null,2)+'\n');
    process.exitCode = {pass:0, error:1, review:3}[report.status];
  }
  main().catch(error=>{
    process.exitCode = error.exitCode === 2 ? 2 : 1;
    process.stdout.write(JSON.stringify({status:'error', reason:process.exitCode === 2 ?
      'usage' : 'pool_failed', exitCode:process.exitCode})+'\n');
  });
}
