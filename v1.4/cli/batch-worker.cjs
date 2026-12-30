'use strict';
// One job holds a complete feed. Only compact, deterministic evidence leaves the worker.
const fs = require('node:fs');
const {parentPort} = require('node:worker_threads');
const {createHash} = require('node:crypto');
require('../dist/mapper.js');
require('../dist/engine.js');
const engine = globalThis.MendEngine;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function read(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd, {bigint:true});
    if (!before.isFile() || before.size > BigInt(engine.limits.bytes)) throw new Error('input');
    const bytes = Buffer.alloc(Number(before.size) + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const n = fs.readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!n) break;
      offset += n;
    }
    const after = fs.fstatSync(fd, {bigint:true});
    if (BigInt(offset) !== before.size || before.size !== after.size ||
        before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs) throw new Error('changed');
    return bytes.subarray(0, offset);
  } finally {
    fs.closeSync(fd);
  }
}

function inspect(file) {
  let bytes;
  try { bytes = read(file); } catch { return {status:'error', reason:'input'}; }
  const sourceSha256 = digest(bytes);
  let result;
  try {
    const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
    result = engine.run(text, {dateOrder:'hold'});
  } catch {
    return {sourceSha256, status:'error', reason:'parse_or_engine'};
  }
  const rows = result.rows.length;
  if (result.status === 'blocked') return {sourceSha256, rows, status:'blocked'};
  const candidates = result.clean.length;
  const held = result.quarantine.length;
  const duplicates = result.duplicates.length;
  if (result.status !== 'ready' || result.verified !== true || !rows ||
      candidates + held + duplicates !== rows) {
    return {sourceSha256, status:'error', reason:'verification'};
  }
  const summary = {sourceSha256, rows, candidates, held, duplicates};
  if (held || duplicates) return {...summary, status:'review'};
  return {...summary, status:'pass', csvSha256:digest(engine.csv(engine.fields, result.clean))};
}

parentPort.on('message', ({index,file}) => {
  parentPort.postMessage({index, result:inspect(file)});
});
