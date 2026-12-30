'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const cli = path.join(__dirname,'../cli/mendline.cjs');
const replay = path.join(__dirname,'replay.cjs');
const header = 'order_id,ordered_at,sku,quantity,unit_price,currency,price';
const prior = header + '\nA1,31/12/2026,B1,2,5.00,USD,6.00\n';
const incoming = header + '\nA2,07/08/2026,B2,3,9.00,USD,24.00\n';

function fixture(t, source=prior, options=['--date-order','DMY']) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'replay-test-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const invoke = (script,...args) => spawnSync(process.execPath, [script,...args],
    {cwd,shell:false,encoding:'utf8'});
  const write=(name,text)=>fs.writeFileSync(path.join(cwd,name),text);
  const read=name=>fs.readFileSync(path.join(cwd,name),'utf8');
  const exists=name=>fs.existsSync(path.join(cwd,name));
  write('prior.csv',source);
  const setup=invoke(cli,'--out','baseline','--map','unit_price=5',...options,'prior.csv');
  assert.equal(setup.status,0,setup.stderr);
  const manifest='baseline/manifest.json';
  const run=(text=incoming,out='new',input='current.csv')=>{
    write(input,text);
    const r=invoke(replay,'--manifest',manifest,'--previous','prior.csv','--out',out,input);
    return {status:r.status, summary:JSON.parse(r.stdout)};
  };
  return {read,write,exists,run,manifest};
}

test('trusted pinned competing price and explicit date order survive replay', t=>{
  const f=fixture(t);
  const r=f.run();
  assert.equal(r.status,0,JSON.stringify(r.summary));
  assert.deepEqual(r.summary.pins,['unit_price']);
  assert.ok(f.read('new/clean.csv').includes('A2,2026-08-07,B2,3,9.00,USD'));
  const persisted=JSON.parse(f.read('new/manifest.json'));
  assert.equal(persisted.policy.strict,true);
  assert.equal(persisted.plan.unit_price.pinned,true);
  assert.equal(persisted.plan.currency.pinned,false);
  assert.equal(persisted.source.sha256,r.summary.inputSha256);
});

test('a default hold survives replay even with a DMY signal in the baseline', t=>{
  const f=fixture(t,prior,[]);
  const baseline=JSON.parse(f.read(f.manifest));
  assert.equal(baseline.dateEvidence.detected,'DMY');
  assert.equal(baseline.policy.dateOrder,'hold');
  assert.equal(baseline.dateOrder,'hold');
  const r=f.run();
  assert.equal(r.status,4);
  assert.equal(r.summary.dateOrder,'hold');
  assert.equal(f.exists('new/clean.csv'),false);
  assert.ok(f.exists('new/quarantine.csv'));
});

test('an inferred or conflicting date policy cannot authorize a new batch', t=>{
  const f=fixture(t);
  const baseline=JSON.parse(f.read(f.manifest));
  for (const dateOrder of ['auto','hold',null]) {
    const changed=structuredClone(baseline);
    changed.policy.dateOrder=dateOrder;
    f.write(f.manifest,JSON.stringify(changed));
    const r=f.run();
    assert.equal(r.status,3);
    assert.match(r.summary.message,/date policy/);
    assert.equal(f.exists('new'),false);
  }
});

test('header order, extras, rename and delimiter drift stop before creating any output',t=>{
  const f=fixture(t);
  for (const txt of [incoming.replace('order_id,ordered_at','ordered_at,order_id'),
    incoming.replace('currency','ccy'),incoming.replace('price\n','price,dummy\n'),incoming.replaceAll(',',';')]) {
    assert.equal(f.run(txt).status,3);
    assert.equal(f.exists('new'),false);
  }
});

test('duplicate normalized headers invalidate even a previously pinned assignment',t=>{
  const duplicate=prior.replace(',price\n',',UNIT_PRICE\n');
  const f=fixture(t,duplicate);
  assert.match(f.run(duplicate).summary.message,/Duplicate/);
  assert.equal(f.exists('new'),false);
});

test('content drift blocks the replay even with identical headers',t=>{
  const f=fixture(t);
  const r=f.run(incoming.replace('9.00','USD 9.00'));
  assert.equal(r.status,3);
  assert.match(r.summary.message,/drift/);
  assert.equal(f.exists('new'),false);
});

test('a prior hold, a changed binary fingerprint or a mismatched input cannot establish trust',t=>{
  const f=fixture(t);
  const original=JSON.parse(f.read(f.manifest));
  for (const edit of [m=>m.verified=false,m=>m.counts.held=1,m=>m.code.cliSha256='changed',
    m=>m.plan.unit_price.column=7,m=>m.files['clean.csv'].sha256='changed']) {
    const m=structuredClone(original);
    edit(m);
    f.write(f.manifest,JSON.stringify(m));
    assert.equal(f.run().status,3);
  }
  f.write(f.manifest,JSON.stringify(original));
  f.write('prior.csv',incoming);
  assert.equal(f.run().status,3);
  assert.equal(f.exists('new'),false);
});

test('row failure with a stable profile yields a strict hold', t=>{
  const f=fixture(t);
  const r=f.run(incoming.replace(',3,',',0,'));
  assert.equal(r.status,4);
  assert.equal(f.exists('new/clean.csv'),false);
  assert.equal(r.summary.counts.held,1);
});

test('spaces and shell punctuation are literal and an existing destination is preserved',t=>{
  const f=fixture(t);
  const out='result & notes';
  const r=f.run(incoming,out,'today ; orders.csv');
  assert.equal(r.status,0);
  assert.ok(f.exists(out+'/manifest.json'));
  const before=f.read(out+'/clean.csv');
  assert.equal(f.run(prior,out).status,1);
  assert.equal(f.read(out+'/clean.csv'),before);
});
