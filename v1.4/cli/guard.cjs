#!/usr/bin/env node
'use strict';
// Local, whole-batch check. No storage unless --out was supplied and every line matched.
const fs = require('node:fs');
const path = require('node:path');
const {parseArgs} = require('node:util');
const {createHash} = require('node:crypto');
require('../dist/mapper.js');
require('../dist/engine.js');
const guard = require('../dist/guard.js');
const hash = b => createHash('sha256').update(b).digest('hex');
const usage = 'node cli/guard.cjs supplier.csv approved.csv --subtotal "USD 773.50" [--out NEW_DIR]';

function read(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd, {bigint:true});
    if (!stat.isFile() || stat.size > BigInt(MendEngine.limits.bytes)) throw Error();
    const bytes = Buffer.alloc(Number(stat.size)+1);
    let n = 0;
    while (n < bytes.length) {
      const count = fs.readSync(fd, bytes, n, bytes.length - n, null);
      if (!count) break;
      n += count;
    }
    if (BigInt(n) !== stat.size) throw Error();
    const data = bytes.subarray(0,n);
    return {dev:stat.dev, ino:stat.ino, text:new TextDecoder('utf-8',{fatal:true}).decode(data),
      sha256:hash(data)};
  } finally {
    fs.closeSync(fd);
  }
}

function save(directory, csv, info) {
  // mkdir reserves a new output path. Never merge with or replace an old run.
  fs.mkdirSync(directory, {mode:0o700});
  const written = [];
  function store(name,data) {
    const file = path.join(directory,name);
    const fd = fs.openSync(file,'wx',0o600);
    written.push(file);
    try { fs.writeFileSync(fd, data); }
    finally { fs.closeSync(fd); }
  }
  try {
    store('clean.csv',csv);
    store('manifest.json',JSON.stringify(info,null,2)+'\n');
  } catch (err) {
    for (const file of written.reverse()) {
      try { fs.unlinkSync(file); } catch {}
    }
    try { fs.rmdirSync(directory); } catch {}
    throw err;
  }
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(usage+'\nSee docs/GUARD.md for the approved CSV contract. Without --out this is a read-only check.');
    return 0;
  }
  let message = usage;
  try {
    const {values,positionals,tokens} = parseArgs({
      args, allowPositionals:true, tokens:true,
      options:{subtotal:{type:'string'},out:{type:'string'}}
    });
    if (positionals.length !== 2 || !values.subtotal || values.out === '' ||
        ['subtotal','out'].some(k=>tokens.filter(t=>t.kind === 'option' && t.name === k).length>1)) throw Error();
    message = 'Use two distinct regular UTF-8 files up to 5 MiB each.';
    const source = read(positionals[0]), approved = read(positionals[1]);
    if (source.dev === approved.dev && source.ino === approved.ino) throw Error();
    message = 'Could not verify the batch. Check the contracts in docs/GUARD.md.';
    const result = guard.run(source.text, approved.text, values.subtotal);
    const {clean,issues,...summary} = result;
    if (result.status !== 'ready') {
      console.log(JSON.stringify({...summary,written:false},null,2));
      return 3;
    }
    const csv = guard.csv(result);
    if (values.out) {
      message = 'Could not save. Use a fresh writable output path.';
      save(path.resolve(values.out),csv,{
        ...summary, subtotal:values.subtotal,
        sha256:{source:source.sha256,approved:approved.sha256,clean:hash(csv)}
      });
    }
    console.log(JSON.stringify({...summary,written:!!values.out},null,2));
    return 0;
  } catch {
    console.log(JSON.stringify({status:'error',message}));
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
