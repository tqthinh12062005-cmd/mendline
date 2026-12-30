'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
require('../dist/mapper.js');
require('../dist/engine.js');
const {makeControls}=require('../dist/evaluation.js');
const fields=MendEngine.fields;
const {exact,dictionary}=makeControls(fields, MendMapper);

test('dictionary matches aliases after normalization and ignores unrelated fields',()=>{
  const headers=['Mã hàng','Đơn Giá','staff note','Order#','Số_lượng','Tiền tệ','Ngày đặt hàng'];
  assert.equal(exact(headers), null);
  assert.deepEqual(dictionary(headers), {order_id:3, ordered_at:6, sku:0, quantity:4, unit_price:1, currency:5});
  assert.deepEqual(dictionary(fields), exact(fields));
  assert.equal(dictionary(fields.map(h=>h==='unit_price'?'unit price amendment':h)), null);
});

test('both controls reject missing and duplicate required fields without guessing',()=>{
  for(const match of [exact,dictionary]) {
    assert.equal(match(fields.slice(1)), null);
    assert.equal(match([...fields,'quantity']), null);
  }
  assert.equal(dictionary([...fields,'Price Each']), null);
  assert.deepEqual(exact([...fields,'Price Each']), exact(fields));
  // Simulate an alias bank collision. One position cannot supply two fields.
  const overlapping=makeControls(['a','b'],{labels:['a','b'],bank:[['x'],['x']],normalize:x=>x});
  assert.equal(overlapping.dictionary(['x','unrelated']),null);
});

test('classic script evaluation compares three controls on identical fixtures',()=>{
  // No CommonJS exports in the browser. Exercise the public mapper interface.
  const context=vm.createContext({TextEncoder,performance});
  for(const file of ['mapper.js','engine.js','evaluation.js']) {
    const source=readFileSync(join(__dirname,'..','dist',file),'utf8');
    vm.runInContext(source,context,{filename:file});
  }
  const {summary,breakdown,auto}=context.MendEvaluation();
  assert.equal(auto.retryParity,100);
  for(const [name,correct,complete] of [['exact',207,21],['dictionary',621,63],['mendline',690,70]]) {
    assert.equal(auto[name].correctRows,correct);
    assert.equal(auto[name].complete,complete);
    assert.equal(auto[name].safeStops,30);
    assert.equal(auto[name].wrongRows,0);
  }
  assert.equal(summary.retryParity,100);
  for(const [name,correct,complete] of [['exact',174,18],['dictionary',522,54],['mendline',580,60]]) {
    const result=summary[name];
    assert.equal(result.feeds,100);
    assert.equal(result.positiveFeeds,70);
    assert.equal(result.expectedRows,690);
    assert.equal(result.correctRows,correct);
    assert.equal(result.complete,complete);
    assert.equal(result.wrongRows,0);
    assert.equal(result.safeStops,30);
    for(const [metric,total] of Object.entries(result)) {
      const sum=Object.values(breakdown).reduce((n,x)=>n+x[name][metric],0);
      assert.equal(sum,total,name+' / '+metric);
    }
    for(const group of ['competing-prices','missing-price']) assert.equal(breakdown[group][name].blocked,10);
    assert.equal(breakdown['ambiguous-dates'][name].safeStops,10);
  }
});
