#!/usr/bin/env node
'use strict';
// One audit over complete files, one optional release directory, no partial export.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {parseArgs} = require('node:util');
require('../dist/mapper.js');
require('../dist/engine.js');
const reconcile = require('../dist/reconcile.js');
const usage = 'node cli/reconcile.cjs first.csv second.csv [more.csv ...] [--out NEW_DIR]';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function read(file, remaining) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd, {bigint:true});
    if (!before.isFile() || before.size > BigInt(Math.min(remaining, MendEngine.limits.bytes))) throw Error();
    const bytes = Buffer.alloc(Number(before.size)+1);
    let offset = 0;
    while (offset < bytes.length) {
      const n = fs.readSync(fd, bytes, offset, bytes.length-offset, null);
      if (!n) break;
      offset += n;
    }
    const after = fs.fstatSync(fd,{bigint:true});
    if (BigInt(offset) !== before.size || after.size !== before.size ||
        before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs) throw Error();
    const data = bytes.subarray(0,offset);
    return {text:new TextDecoder('utf-8',{fatal:true}).decode(data), sha256:digest(data), size:offset};
  } finally {
    fs.closeSync(fd);
  }
}

function save(directory, csv, manifest) {
  fs.mkdirSync(directory, {mode:0o700});
  const created = [];
  try {
    for (const [file,value] of [['clean.csv',csv],['manifest.json',JSON.stringify(manifest,null,2)+'\n']]) {
      const full = path.join(directory,file);
      const fd = fs.openSync(full,'wx',0o600);
      created.push(full);
      try { fs.writeFileSync(fd,value); }
      finally { fs.closeSync(fd); }
    }
  } catch (e) {
    for (const file of created.reverse()) { try { fs.unlinkSync(file); } catch {} }
    try { fs.rmdirSync(directory); } catch {}
    throw e;
  }
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(usage+'\nCheck 2 to 16 supplier feeds sharing one key space. See docs/RECONCILE.md.');
    return 0;
  }
  let message = usage;
  try {
    const {positionals,values,tokens} = parseArgs({
      args, allowPositionals:true, tokens:true, options:{out:{type:'string'}}
    });
    if (positionals.length < 2 || positionals.length > reconcile.limits.files ||
        values.out === '' || tokens.filter(t=>t.kind==='option').length > 1) throw Error();
    let remaining = reconcile.limits.bytes;
    const files = positionals.map((file,i) => {
      message = 'Check file '+(i+1)+'. Use regular UTF-8 files up to 5 MiB each and 20 MiB combined.';
      const source = read(file,remaining);
      remaining -= source.size;
      return source;
    });
    message = 'Verification failed. No release.';
    const r = reconcile.run(files.map(f=>f.text));
    // Keep all identifiers, paths and raw values out of reports and terminal output.
    const {issues,clean,...summary} = r;
    if (r.status !== 'ready') {
      const review = issues.map(({kind,firstFile,firstLine,file,line,fields})=>
        ({kind,firstFile,firstLine,file,line,fields}));
      console.log(JSON.stringify({...summary,review,written:false},null,2));
      return 3;
    }
    if (values.out) {
      message = 'Could not save. Supply a new directory in a writable location.';
      const csv = reconcile.csv(r);
      save(path.resolve(values.out),csv,{
        ...summary, dateOrder:'hold',
        sha256:{sources:files.map(f=>f.sha256),clean:digest(csv)}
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
