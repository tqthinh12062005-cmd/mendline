'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {run, score, fuzzy} = require('../benchmark/challenge.cjs');
const fixtures = require('../benchmark/challenge-data.cjs');
const proof = require('../proof/challenge.json');
const E = globalThis.MendEngine;

test('Challenge has 24 unique layouts, 20 labeled batches and 4 mandatory holds', () => {
  assert.equal(fixtures.length,24);
  assert.equal(new Set(fixtures.map(f=>f.headers.join('|'))).size,24);
  assert.equal(fixtures.filter(f=>f.mustHold).length,4);
  for(const file of fixtures){
    const {headers,rows}=E.parse(file.csv);
    assert.deepEqual(headers,file.headers);
    assert.equal(rows.length,12);
    assert(rows.every(row=>row.length===headers.length));
    assert.equal(file.expected.length,file.mustHold?0:12);
    assert.equal(new Set(file.expected.map(r=>r[0]+'|'+r[2])).size,file.expected.length);
    for(const row of file.expected) {
      assert.equal(row.length,6);
      assert.match(row[1],/^2026-12-\d{2}$/);
      assert.match(row[4],/^\d+\.\d{2}$/);
      assert(row.every(cell=>typeof cell==='string'));
    }
  }
});

test('Each released row must match its source line and all six expected fields once', () => {
  const [a,b] = fixtures[0].expected;
  assert.deepEqual(score([a,b],[b,a],[3,2]), {correct:2, incorrect:0});
  assert.deepEqual(score([a,b],[b,a],[2,3]), {correct:0, incorrect:2});
  assert.deepEqual(score([a,b],[a,a],[2,2]), {correct:1, incorrect:1});
  assert.deepEqual(score([], [b],[2]), {correct:0, incorrect:1});
  for(let i=0;i<6;i++){
    const edited=a.slice();
    edited[i]='other';
    assert.deepEqual(score([a,b],[edited],[2]),{correct:0,incorrect:1});
  }
  assert.throws(()=>score([a],[a],[]));
});

test('Header-only comparison rejects ties and reuses the old augmented vocabulary', () => {
  const old = ['Retail Order ID','Order Date Local','Stock Code ERP','Qty Export','Selling price EUR','Currency (ISO)'];
  assert.deepEqual(fuzzy(old),{order_id:0,ordered_at:1,sku:2,quantity:3,unit_price:4,currency:5});
  assert.equal(fuzzy([...old,'unit_price']),null);
});

test('Rebuilding the complete report reproduces every layout, hold and baseline', () => {
  const report=run();
  assert.deepEqual(report,proof);
  assert.equal(report.eligibleRows,240);
  for(const stats of Object.values(report.summary)){
    assert.equal(stats.incorrect,0);
    assert.equal(stats.fullHoldsOnAmbiguous,4);
  }
  const wins=report.layouts.filter(l=>l.results.mendline.correct>l.results.fuzzy.correct);
  assert.deepEqual(wins.map(l=>l.label),['Coldroom','Market','Supplier','EDI','VN shop']);
});
