'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');

const script = path.join(__dirname,'mendline.cjs');
const sample = fs.readFileSync(path.join(__dirname,'vendor-sample.csv'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const header = 'order_id,ordered_at,sku,quantity,unit_price,currency\n';

function setup(t, data = sample) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'mendline-test-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'input.csv'),data);
  const invoke = args => spawnSync(process.execPath,[script,...args],{
    cwd:dir,encoding:'utf8',timeout:10000
  });
  function run(expected, ...args) {
    const child = invoke(['input.csv','--json',...args]);
    assert.equal(child.status,expected,child.stderr + child.stdout);
    assert.equal(child.stderr,'');
    const report = JSON.parse(child.stdout);
    assert.equal(report.exitCode,expected);
    return report;
  }
  return {dir,run,invoke,read:name => fs.readFileSync(path.join(dir,name),'utf8'),
    exists:name => fs.existsSync(path.join(dir,name))};
}

test('recovery, replay, counters, source and output digests', t => {
  const {run,read} = setup(t);
  const a = run(0,'--retry-test','--date-order','DMY');
  assert.equal(a.source.sha256,hash(sample));
  assert.equal(a.status,'ready');
  assert.equal(a.verified,true);
  assert.deepEqual([a.counts.input,a.counts.clean,a.counts.held,a.counts.duplicates],[6,4,1,1]);
  assert.equal(a.trace.filter(s => s.status === 'retry').length,1);
  assert.equal(a.dateOrder,'DMY');
  assert.deepEqual(a.acceptedSourceRecords,[2,3,4,7]);
  const manifest = JSON.parse(read('input.mendline/manifest.json'));
  for (const [name,meta] of Object.entries(manifest.files)) {
    assert.equal(meta.sha256,hash(read('input.mendline/'+name)));
    assert.equal(meta.bytes,Buffer.byteLength(read('input.mendline/'+name)));
  }
  assert.match(read('input.mendline/clean.csv'),/1299\.99/);
  assert.match(read('input.mendline/quarantine.csv'),/Check quantity/);
  assert.match(read('input.mendline/duplicates.csv'),/kept_record/);
  const replay = run(0,'--out','replay','--date-order','DMY');
  assert.deepEqual(a.files,replay.files);
});

test('strict mode preserves review information and withholds the subset', t => {
  const {run,exists} = setup(t);
  const held = run(4,'--strict','--out','review');
  assert.equal(held.status,'strict_hold');
  assert.equal(held.policy.dateOrder,'hold');
  assert.deepEqual([held.counts.clean,held.counts.held,held.counts.duplicates],[3,2,1]);
  assert.ok(exists('review/manifest.json'));
  assert.ok(exists('review/quarantine.csv'));
  assert.ok(!exists('review/clean.csv'));
});

test('ambiguous dates require vendor evidence or an explicit policy', t => {
  const {run,read} = setup(t,header + 'ORD-1,04/05/2026,SKU-1,3,2.25,USD\n');
  run(4,'--strict');
  for (const [order,date] of [['DMY','2026-05-04'],['MDY','2026-04-05']]) {
    const r = run(0,'--strict','--date-order',order,'--out',order);
    assert.equal(r.policy.dateOrder,order);
    assert.ok(read(order+'/clean.csv').includes(date));
  }
});

test('competing columns block output until the operator pins a source', t => {
  const {run,exists,read} = setup(t,header.trim() + ',quantity\nORD-1,2026-12-25,SKU-1,3,12.25,USD,5\n');
  const blocked = run(3);
  assert.equal(blocked.status,'blocked');
  assert.ok(blocked.unresolved.includes('quantity'));
  assert.ok(!exists('input.mendline'));
  const r = run(0,'--map','quantity=7','--map','currency=6');
  assert.equal(r.plan.quantity.column,7);
  assert.equal(r.plan.quantity.pinned,true);
  assert.match(read('input.mendline/clean.csv'),/SKU-1"?,[\x22]?5/);
});

test('too few columns cannot generate an import', t => {
  const {run,exists} = setup(t,'id,price\nO-2,35\n');
  const r = run(3);
  assert.ok(r.issues.length);
  assert.ok(!exists('input.mendline'));
});

test('existing outputs are never overwritten', t => {
  const {run,read,invoke} = setup(t);
  const child = invoke(['input.csv']);
  assert.equal(child.status,0,child.stderr);
  assert.match(child.stdout,/6 in = 3 clean \+ 2 held/);
  const original = read('input.mendline/manifest.json');
  assert.match(run(1,'--strict').message,/already exists/);
  assert.equal(read('input.mendline/manifest.json'),original);
});

test('invalid flags and invalid source indices cannot change output', t => {
  const {run,exists} = setup(t);
  run(2,'--map','quantity=0');
  run(2,'--map','unknown=4');
  run(2,'--map','quantity=4','--map','quantity=5');
  run(2,'--map','quantity=4','--map','sku=4');
  run(2,'--date-order','auto');
  run(2,'--date-order','MDY','--date-order','DMY');
  run(2,'--not-a-flag');
  run(1,'--map','quantity=99');
  assert.ok(!exists('input.mendline'));
});

test('reject undecodable input and avoid output on failure', t => {
  const {run,exists} = setup(t,Buffer.from([0xff,0xff]));
  assert.match(run(1).message,/UTF-8/);
  assert.ok(!exists('input.mendline'));
});

test('malformed records fail before export and report the failing tool', t => {
  const {run,exists} = setup(t,header + 'ORD-1,"bad');
  const r = run(1);
  assert.match(r.message,/Unclosed/);
  assert.equal(r.trace.at(-1).tool,'parse.csv');
  assert.ok(!exists('input.mendline'));
});

test('quarantine preserves hostile data in an array, never as a standalone formula', t => {
  const {run,read} = setup(t,header + '=SUM(A1),2026-12-25,SKU-7,4,25.00,USD\n');
  const r = run(4,'--strict','--map','order_id=1');
  assert.equal(r.counts.held,1);
  const csv = read('input.mendline/quarantine.csv');
  assert.match(csv,/\["+=SUM/);
});
