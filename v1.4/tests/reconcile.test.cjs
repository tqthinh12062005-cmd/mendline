'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
require('../dist/mapper.js');
require('../dist/engine.js');
const api = require('../dist/reconcile.js');
const {base,clean,duplicate,conflict} = api.sample;
const sample = name=>join(__dirname,'..','samples','reconcile-'+name+'.csv');
const read = file=>fs.readFileSync(file,'utf8');
const hash = file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const blocked = data=>{
  const r = api.run(data);
  assert.equal(r.status,'blocked');
  assert.deepEqual(r.clean,[]);
  assert.throws(()=>api.csv(r));
  return r;
};

test('Cross-file UI examples match the downloadable synthetic samples',()=>{
  for (const [key,csv] of Object.entries(api.sample)) assert.equal(read(sample(key)),csv);
});

test('Disjoint files retain source order despite different delimiters, fields and numbers',()=>{
  const r = api.run([base,clean]);
  assert.equal(r.status,'ready');
  assert.deepEqual([r.files,r.input,r.unique,r.duplicates,r.conflicts],[2,4,4,0,0]);
  assert.deepEqual(r.clean.map(row=>row[0]),['BR-100','BR-101','BR-102','BR-103']);
  assert.deepEqual(r.clean[2],['BR-102','2026-12-19','MUG-811','4','11.90','USD']);
  assert.deepEqual(MendEngine.parse(api.csv(r)).rows,r.clean);
});

test('Cross-file release requires a genuine immutable successful result',()=>{
  const r = api.run([base,clean]);
  assert.throws(()=>api.csv({...r}));
  assert.throws(()=>api.csv({status:'ready',clean:r.clean}));
  assert.throws(()=>{r.clean[0][1]='2026-10-05'});
  assert.throws(()=>{r.clean.push(r.clean[0])});
  assert.throws(()=>{r.clean=[]});
});

test('Normalizing 03, decimal comma and lowercase USD still catches a repeated line',()=>{
  const r = blocked([base,duplicate]);
  assert.deepEqual([r.files,r.input,r.unique,r.duplicates,r.conflicts],[2,4,3,1,0]);
  assert.deepEqual(r.issues[0],{kind:'duplicate',orderId:'BR-101',sku:'MUG-810',
    firstFile:1,firstLine:3,file:2,line:2,fields:[],before:[],after:[]});
});

test('Quantity conflict blocks even untouched siblings from both files',()=>{
  const r = blocked([base,conflict]);
  assert.equal(r.conflicts,1);
  assert.equal(r.duplicates,0);
  const issue = r.issues[0];
  assert.deepEqual([issue.kind,issue.fields,issue.before,issue.after],['conflict',['quantity'],['3'],['8']]);
});

test('Date, unit price and currency all participate in collision detection',()=>{
  const altered = duplicate.replace('12-19','12-18').replace('11,90','13,90').replace('usd','GBP');
  const r = blocked([base,altered]);
  assert.deepEqual(r.issues[0].fields,['ordered_at','unit_price','currency']);
  assert.deepEqual(r.issues[0].after,['2026-12-18','13.90','GBP']);
});

test('Conflict dominates duplicate for a key across three feeds, independent of order',()=>{
  for (const inputs of [[base,duplicate,conflict],[duplicate,conflict,base],[conflict,base,duplicate]]) {
    const r = blocked(inputs);
    assert.deepEqual([r.input,r.unique,r.conflicts,r.duplicates],[6,3,1,1]);
    assert.equal(r.issues.find(x=>x.sku==='MUG-810').kind,'conflict');
  }
});

test('A repeated order ID can represent a distinct SKU and vice versa',()=>{
  const alternate = clean.replace('BR-102','BR-100').replace('MUG-812','MUG-810');
  assert.equal(api.run([base,alternate]).status,'ready');
  const lowercase = duplicate.replace('BR-101','br-101');
  assert.equal(api.run([base,lowercase]).status,'ready');
});

test('Whole-file requirements hold on a repeated key, unresolved price, invalid row or ambiguous date',()=>{
  for (const f of [base+base.split('\n')[1]+'\n',base.replace(',2,',',0,'),base.replace('2026-12-19','01/02/2026'),
    read(join(__dirname,'..','samples','guard-clean.csv')),base.replace(',MUG-809,',',,')]) {
    assert.equal(blocked([clean,f]).checked,1);
  }
  assert.equal(blocked([base,base]).duplicates,2);
});

test('No partial release on malformed or oversized input, missing files or invalid UTF-8 strings',()=>{
  for (const inputs of [null,[],[base],[base,null],[base,''],[base,'a,b'],[base,'f,g\n"x,y'],[base,'\ud800'],new Array(17).fill(base),
    [base,'a'.repeat(MendEngine.limits.bytes+1)],[base,'é'.repeat(3*1024*1024)]]) blocked(inputs);
  assert.match(blocked(new Array(5).fill('a'.repeat(MendEngine.limits.bytes))).reason,/20 MiB/);
});

test('Overlap totals cover the entire set even when details are capped',()=>{
  const rows=Array.from({length:40},(_,i)=>'BR-'+(100+i)+',2026-12-19,MUG-809,2,11.90,USD');
  const f=[base.split('\n')[0],...rows].join('\n');
  const r=blocked([f,f]);
  assert.equal(r.issues.length,32);
  assert.equal(r.duplicates,40);
});

function command(t) {
  const dir = fs.mkdtempSync(join(tmpdir(),'mendline-cross-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const run = (expected,...args)=>{
    const r = spawnSync(process.execPath,[require.resolve('../cli/reconcile.cjs'),...args],
      {cwd:dir,encoding:'utf8',timeout:20000});
    assert.equal(r.status,expected,r.stdout+r.stderr);
    assert.doesNotMatch(r.stdout,/BR-10|MUG-|reconcile-base|private-data|secret/);
    return JSON.parse(r.stdout);
  };
  return {dir,run};
}

test('CLI returns redacted conflict locations and creates nothing for blocked and read-only runs',t=>{
  const {dir,run} = command(t);
  const r = run(3,sample('base'),sample('conflict'),'--out','stopped');
  assert.equal(r.written,false);
  assert.deepEqual(r.review,[{kind:'conflict',firstFile:1,firstLine:3,file:2,line:2,fields:['quantity']}]);
  assert.equal(run(3,sample('base'),sample('duplicate')).duplicates,1);
  assert.equal(run(0,sample('base'),sample('clean')).written,false);
  assert.deepEqual(fs.readdirSync(dir),[]);
});

test('CLI produces ordered source and output digests in a new directory only',t=>{
  const {dir,run} = command(t);
  const args = [sample('base'),sample('clean'),'--out','passed'];
  assert.equal(run(0,...args).written,true);
  const target = join(dir,'passed','clean.csv');
  const record = JSON.parse(read(join(dir,'passed','manifest.json')));
  assert.deepEqual(record.sha256,{sources:[hash(sample('base')),hash(sample('clean'))],clean:hash(target)});
  assert.equal(read(target),api.csv(api.run([base,clean])));
  fs.writeFileSync(target,'do not overwrite');
  run(1,...args);
  assert.equal(read(target),'do not overwrite');
});

test('CLI rejects invalid files and malformed options without silently accepting fewer feeds',t=>{
  const {dir,run} = command(t);
  fs.writeFileSync(join(dir,'private-data'),Buffer.from([0xff,0xfe]));
  for (const args of [[],['private-data'],['private-data',sample('base')],[dir,sample('base')],
    ['secret.csv',sample('base')],[sample('base'),sample('clean'),'--out','a','--out','b']])
    assert.equal(run(1,...args).status,'error');
  assert.deepEqual(fs.readdirSync(dir),['private-data']);
});

test('At 50,000 rows, catch a conflict on the final pair and refuse a 50,001st line',()=>{
  const feed = (index,n=25000) => base.split('\n')[0]+'\n' +
    Array.from({length:n},(_,i)=>'Q'+index+'-'+i+',2026-12-18,MUG-809,2,11.90,USD').join('\n')+'\n';
  const a = feed(1), b = feed(2);
  assert.equal(api.run([a,b]).clean.length,50000);
  assert.match(blocked([a,b,feed(3,1)]).reason,/50,000/);
  const late = b.replace('Q2-24999','Q1-24999').replace(/2,11\.90,USD\n$/,'3,11.90,USD\n');
  const r = blocked([a,late]);
  assert.equal(r.conflicts,1);
  assert.deepEqual([r.issues[0].firstLine,r.issues[0].line],[25001,25001]);
});
