#!/usr/bin/env node
'use strict';
// A shadow run never writes orders. The approved file is an answer key,
// never a model input, a mapping hint or a source of replacement values.
const fs = require('node:fs');
require('../dist/mapper.js');
require('../dist/engine.js');
const engine = globalThis.MendEngine;
require('../dist/pilot.js');

function readFile(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const info = fs.fstatSync(fd, {bigint:true});
    const {dev, ino, size} = info;
    if (!info.isFile() || size > BigInt(engine.limits.bytes)) throw Error();
    const buf = Buffer.alloc(Number(size) + 1);
    let n = 0;
    while (n < buf.length) {
      const bytes = fs.readSync(fd, buf, n, buf.length - n, null);
      if (!bytes) break;
      n += bytes;
    }
    if (n !== Number(size)) throw Error();
    return {dev, ino, text:new TextDecoder('utf-8', {fatal:true}).decode(buf.subarray(0,n))};
  } finally { fs.closeSync(fd); }
}

function compare(input,reference) {
  return MendPilot.audit(engine.run(input,{dateOrder:'hold'}),reference);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    console.log('node cli/pilot.cjs supplier.csv approved.csv\nOffline shadow comparison. See docs/PILOT.md for the reference contract.');
  } else {
    let reason = 'Expected one supplier file and one approved file.';
    try {
      if (args.length !== 2) throw Error();
      reason = 'Use two separate regular UTF-8 files up to 5 MiB each.';
      const source = readFile(args[0]), reference = readFile(args[1]);
      if (source.dev === reference.dev && source.ino === reference.ino) throw Error();
      reason = 'Check the input format and the approved headers, values and unique keys in docs/PILOT.md.';
      const report = compare(source.text,reference.text);
      console.log(JSON.stringify(report,null,2));
      process.exitCode = {matched:0, review:2, stop:3, blocked:4}[report.status];
    } catch {
      // Never pass through parse errors, file paths, row data or stack traces.
      console.log(JSON.stringify({status:'error',message:reason}));
      process.exitCode = 1;
    }
  }
} else module.exports = {compare};
