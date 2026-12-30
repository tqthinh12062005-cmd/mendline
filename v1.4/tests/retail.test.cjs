'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {sample,measure}=require('../benchmark/retail.cjs');
test('26 adapted transactions retain all six fields and five invoice sums',()=>{
  assert.deepEqual(measure(sample),require('../proof/retail.json'));
  assert.equal(fs.readFileSync(require.resolve('../dist/retail-26.csv'),'utf8'),sample);
});
test('a one-penny change invalidates the published replay',()=>assert.throws(()=>measure(sample.replace('2.55','2.56'))));
