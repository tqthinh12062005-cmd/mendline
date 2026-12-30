'use strict';
// Run "node benchmark/latency.cjs ." from the project root.
// The argument is a locally extracted copy of the Mendline source that you trust.
const {resolve,join} = require('node:path');
const {existsSync} = require('node:fs');
const {performance} = require('node:perf_hooks');
const assert = require('node:assert/strict');
const os = require('node:os');
const root = resolve(process.argv[2] || '.');
const dir = existsSync(join(root,'dist','mapper.js')) ? join(root,'dist') : root;
require(join(dir,'mapper.js'));
require(join(dir,'engine.js'));
const engine = globalThis.MendEngine;
const result = {node:process.version, platform:process.platform, arch:process.arch,
  cpu:os.cpus()[0]?.model, workload:'Single process, one batch at a time, CSV string to verified result. First two runs per size excluded. No file IO, rendering or UI worker transfer.', cases:[]};
for (const n of [120, 1000, 5000, 25000]) {
  const input = engine.fields.join(';')+'\n'+Array.from({length:n}, (_,i) =>
    'ORD-'+i+';31/12/2026;SKU-'+i+';02;1.234,56;eur').join('\n');
  function trial(){
    const start = performance.now();
    const r = engine.run(input);
    const ms = performance.now()-start;
    assert.equal(r.verified,true);
    assert.equal(r.clean.length,n);
    assert.equal(r.changes.length,n*4);
    assert.deepEqual(r.clean[n-1],['ORD-'+(n-1),'2026-12-31','SKU-'+(n-1),'2','1234.56','EUR']);
    return Number(ms.toFixed(3));
  }
  trial();trial();
  const elapsedMs = Array.from({length:11},trial);
  const sorted = [...elapsedMs].sort((a,b)=>a-b);
  result.cases.push({rows:n,bytes:Buffer.byteLength(input),edits:n*4,elapsedMs,
    minMs:sorted[0],medianMs:sorted[5],maxMs:sorted[10]});
}
console.log(JSON.stringify(result,null,2));
