'use strict';
// Operator contract for these fixtures: ordered units and transaction price in
// major currency units, not pack sizes, minor units, or fulfillment quantities.
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const dist = path.resolve(process.env.MENDLINE_DIST || path.join(__dirname, '../dist'));
require(path.join(dist, 'mapper.js'));
require(path.join(dist, 'engine.js'));
const E = globalThis.MendEngine;
const headers = ['Order ID','Order date','SKU','Quantity','Unit price','Currency'];
const canonical = ['O-102','2026-12-13','B-04','2','12.50','USD'];
function one(i, header, value, opts={}, extras=[]) {
  const h = headers.slice(), r = canonical.slice();
  h[i] = header;
  r[i] = value;
  for (const [key,val] of extras) { h.push(key); r.push(val); }
  return E.run(h.join(';')+'\n'+r.join(';'), opts);
}
const hazards=[
  [4,'Unit price (cents)','1250'],
  [4,'unitPriceInCents','1250',{mapping:{unit_price:4}}],
  [4,'Unit price (EUR)','12.50'],
  [4,'Unit price (EUR)','12.50',{mapping:{unit_price:4}}],
  [3,'Quantity Cancelled','2'],
  [3,'Backorder Qty','2'],
  [3,'Qty per box','2'],
  [1,'Date promised','2026-12-30'],
  [1,'Packed on','2026-12-16'],
  [4,'Order total','25.00']
];
for (const [i,header,value,opts] of hazards) {
  test(header + (opts?' (pinned)':'') + ' cannot silently substitute for ' + E.fields[i],()=>{
    const r=one(i,header,value,opts);
    assert.deepEqual(r.clean, [], JSON.stringify({score:r.confidence[E.fields[i]], released:r.clean}));
    if (r.status==='blocked') assert.ok(r.issues.length);
    else assert.equal(r.quarantine.length,1);
  });
}
test('Vietnamese thousands marker is not a whole VND amount',()=>{
  const r=E.run('Mã đơn;Ngày đặt;Mã hàng;Số lượng;Đơn giá (nghìn đồng);Tiền tệ\nDH-31;2026-12-13;SP-04;2;125;VND');
  assert.deepEqual(r.clean,[]);
});
test('Explicit matching ISO price code is valid',()=>{
  assert.deepEqual(one(4,'Unit Price (USD)','12.50').clean,[canonical]);
});
test('Unit price and the extended amount should remain distinct',()=>{
  assert.deepEqual(one(4,'Unit price','12.50',{},[['Order total','25.00']]).clean,[canonical]);
});
test('Same key with conflicting valid quantities holds both records',()=>{
  const r=E.run([headers.join(';'),canonical.join(';'),canonical.with(3,'3').join(';')].join('\n'));
  assert.deepEqual(r.clean,[]);
  assert.equal(r.quarantine.length,2);
});
test('Two delimiters tied in header stop intake',()=>{
  assert.throws(()=>E.run('Order ID,Date,SKU,Quantity;Unit Price;Currency;Warehouse\nO-102,2026-12-13,B-04,2;12.50;USD;A'),/delimiter/);
});
test('Vietnamese units in whole VND remain whole',()=>{
  const r=E.run('Mã đơn;Ngày đặt;Mã hàng;Số lượng;Đơn giá (VND);Tiền tệ\nDH-31;2026-12-13;SP-04;2;125000;VND');
  assert.deepEqual(r.clean,[['DH-31','2026-12-13','SP-04','2','125000.00','VND']]);
});
