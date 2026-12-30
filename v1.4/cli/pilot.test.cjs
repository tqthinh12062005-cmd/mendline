'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {join} = require('node:path');
const {readFileSync} = require('node:fs');
const {compare} = require('./pilot.cjs');

const file = name => join(__dirname,'..','samples',name);
const run = (...args) => spawnSync(process.execPath,[join(__dirname,'pilot.cjs'),...args],{encoding:'utf8'});
const header = 'order_id,ordered_at,sku,quantity,unit_price,currency\n';
const a = 'PX-100,2026-12-24,MUG-A,1,3.80,USD';
const b = '"PX,101",2026-01-13,PLATE-B,2,5.00,USD';
const csv = (...lines) => header + lines.join('\n');

test('synthetic replay catches a plausible price error and hides row values', () => {
  const r = run(file('pilot-input.csv'), file('pilot-approved.csv'));
  assert.equal(r.status, 3);
  assert.equal(r.stderr, '');
  assert.doesNotMatch(r.stdout, /PX-|9\.60|6\.90|USD|\.csv/);
  assert.deepEqual(JSON.parse(r.stdout), {
    schema:'mendline.pilot/1',mode:'shadow',dateOrder:'hold',status:'stop',
    input:5,blockedRows:0,held:1,duplicates:1,proposed:3,approved:4,
    exactMatches:2,incorrectReleases:1,changed:1,unexpected:0,missingKeys:1,
    missedEligible:2,differentFields:{ordered_at:0,quantity:0,unit_price:1,currency:0}
  });
});

test('comparison matches by key across row order, quoting and normalized units', () => {
  const r = compare(csv(a.replace('3.80,USD','3.8,usd'),b,a),csv(b,a));
  assert.equal(r.status,'matched');
  assert.equal(r.exactMatches,2);
  assert.equal(r.duplicates,1);
});

test('a different key counts as an unexpected proposal and a missing approval', () => {
  const r = compare(csv(a),csv(b));
  assert.equal(r.status,'stop');
  assert.equal(r.unexpected,1);
  assert.equal(r.missingKeys,1);
  assert.equal(r.missedEligible,1);
  assert.equal(r.incorrectReleases,1);
});

test('multiple deviations on one key count as one incorrect release', () => {
  const r = compare(csv(a),csv('PX-100,2026-12-23,MUG-A,5,8.00,EUR'));
  assert.equal(r.incorrectReleases,1);
  assert.equal(r.missedEligible,1);
  assert.equal(r.missingKeys,0);
  assert.deepEqual(r.differentFields,{ordered_at:1,quantity:1,unit_price:1,currency:1});
});

test('ambiguous dates stay held despite a neighboring anchor and a known approval', () => {
  const r = compare(csv(a.replace('2026-12-24','24/12/2026'), b.replace('2026-01-13','01/02/2026')),
    csv(a,b.replace('2026-01-13','2026-02-01')));
  assert.equal(r.status,'review');
  assert.equal(r.exactMatches,1);
  assert.equal(r.held,1);
  assert.equal(r.missedEligible,1);
  assert.equal(r.incorrectReleases,0);
});

test('a blocked mapping never appears to pass, even with zero approved rows', () => {
  const r = compare(readFileSync(file('birch_prices.csv'),'utf8'),header);
  assert.equal(r.status,'blocked');
  assert.equal(r.blockedRows,10);
  assert.equal(r.proposed,0);
  assert.equal(compare(csv(a),header).status,'stop');
});

test('references require literal canonical data and one row per key', () => {
  for (const ref of [csv(a,a),csv(a).replace('currency','money'),csv(a.replace('3.80','3.8')),
    csv(a.replace('USD','JPY')),csv(a.replace('2026-12-24','2026-02-29')),
    csv(a.replace('PX-100','=X')),csv(a.replace(',1,',',01,')),csv(a.replace('USD','usd'))]) {
    assert.throws(() => compare(csv(a),ref));
  }
});

test('rejects the same file, missing paths and an invalid reference with redacted errors', () => {
  for (const ref of ['pilot-input.csv','private-customer-123.csv','birch_prices.csv']) {
    const r = run(file('pilot-input.csv'),file(ref));
    assert.equal(r.status,1);
    assert.equal(r.stderr,'');
    assert.equal(JSON.parse(r.stdout).status,'error');
    assert.doesNotMatch(r.stdout,/private-customer|\.csv|PX-|BR-10|USD/);
  }
});
