'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {infer,labels}=require('./mapper.js');
const values=[['ORD-55','2026-04-03','PS-82','4','22.88','GBP'],['ORD-56','2026-04-04','PS-82','11','17.50','GBP']];
const required=labels.slice(0,-1);
test('six canonical locations and finite class distributions',()=>{
  const result=infer(required,values);
  for(const [i,k] of required.entries()) {
    assert(result.scores[k][i]>.90,k);
    const probabilities=[...Object.values(result.scores),result.other].map(arr=>arr[i]);
    assert(probabilities.every(p=>p>=0 && p<=1));
    assert(Math.abs(probabilities.reduce((a,b)=>a+b,0)-1)<1e-9);
  }
});
test('Vietnamese aliases, English aliases and locale amounts',()=>{
  const rows=[['HD-104','29/06/2026','A-26','7','€11,90','EUR']];
  for(const names of [
    ['Mã đơn hàng','Ngày đặt hàng','Mã sản phẩm','Số lượng','Đơn giá','Tiền tệ'],
    ['Order #','Purchased On','StockKeepingUnit','Units','priceEach','ccy']]) {
    const result=infer(names,rows);
    required.forEach((label,i)=>assert(result.scores[label][i]>.8,names[i]));
  }
});
test('real price beats numeric lookalikes; two valid candidates surface a tie',()=>{
  const head=['discount','line total','tax amount','unit price','unit price alt','shipping price'];
  const result=infer(head,[['0.03','4.78','0.67','1.89','1.59','3.50']]);
  const probs=result.scores.unit_price;
  for(const i of [0,1,2,5]) assert(probs[i]<.3,head[i]);
  assert(probs[3]>.85 && probs[4]>.85 && Math.abs(probs[3]-probs[4])<.1);
});
test('profile evidence changes a prediction with identical lexical input',()=>{
  const asDate=infer(['x'],[['2026-06-08'],['2026-06-09']]);
  const asCurrency=infer(['x'],[['JPY'],['GBP']]);
  assert(asDate.scores.ordered_at[0]>asCurrency.scores.ordered_at[0]);
  assert(asDate.scores.currency[0]<asCurrency.scores.currency[0]);
});
test('header order is immaterial; inputs unchanged',()=>{
  const reversed=values.map(r=>r.slice().reverse());
  const before=JSON.stringify(reversed);
  const a=infer(required,values);
  const b=infer(required.slice().reverse(),reversed);
  for(const key of required) assert.deepEqual(a.scores[key],b.scores[key].reverse());
  assert.equal(JSON.stringify(reversed),before);
});
test('bounded sampling, empty input, duplicate names, missing cells and untrusted header strings',()=>{
  const head=['__proto__','constructor','<script>', 'x'.repeat(20000),'',''];
  const empty=infer(head,[]);
  assert.equal(empty.other.length,head.length);
  assert(empty.other.every(Number.isFinite));
  const v=Array.from({length:128},()=>['A'.repeat(512), null,1,'','']);
  assert.deepEqual(infer(head,v),infer(head,[...v,...values]));
  assert.deepEqual(infer([],[]).profiles,[]);
});
