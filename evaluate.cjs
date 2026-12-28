'use strict';
// This fixed synthetic stress set is outside the fit loop. Same domain and
// author: these are regression signals, not a claim of production accuracy.
const {infer,normalize,bank,labels}=require('./mapper.js');
const {generatedNames}=require('./train.cjs');
const assert=require('node:assert/strict');
const heldOut=[
  'Wholesale Order Ref|Ticket Number|Order Identifier ID|Local PO Code|Checkout Reference|Transaction Key|Shop Order No|Client Order Name',
  'Web Order Placed|Time of Sale|Store Purchase Date|Date of Checkout|Date Order Entered|Recorded When|Order Time UTC|Created Local',
  'Vendor Part No|Style Identifier|Material ID|Goods SKU|Article Key|Supplier Item Ref|Variant Number|Warehouse Product Code',
  'Piece Quantity|Basket Units|Items Sold|Qtt|Purchased Qty|Order Volume|Pcs Bought|Units in Order',
  'Unit Retail|Each EUR|Single Item Price|Net Unit Cost|Line Rate|Price Per Article|Sell Price USD|Unit Value Local',
  'Local Currency|ISO Payment Code|Sales CCY|Charge Currency|Invoice FX|Settlement Currency|Money Symbol|Tender Type',
  'Order delivery time|First arrival|ETA destination|Date promised|Order modified timestamp|Fulfillment date|Updated in ERP|Invoice payment date',
  'Less discount|Total invoiced|Unit tax gross|Extra charge|Total after discount|Net shipping|Handling per unit|Retail margin rate',
  'Client order status|Product tracking number|Source warehouse|Location code|Shipment key|Fulfillment ID|Customer account|Batch code',
  'Carton weight|Units returned|Customer points|Package size|Stock available|Promo quantity|Remaining inventory|Line position'
].map(s=>s.split('|'));
const n=heldOut[0].length;
const seen=new Set([...generatedNames,...bank.flat().map(h=>normalize(h).replace(/ /g,''))]);
const expected=heldOut.map((row,i)=>labels[Math.min(i,6)]);
const errors=[];
let matched=0,accepted=0,correct=0,rejectedNegatives=0;
for(let i=0;i<n;i++) {
  const headers=heldOut.map(row=>row[i]);
  for(const h of headers) {
    const key=normalize(h).replace(/ /g,'');
    assert(!seen.has(key),'Repeated or trained header: '+h);
    seen.add(key);
  }
  const rows=Array.from({length:19},(_,r)=>[
    ['AZ','CLK','RC','TX','OX','BK','SKY','ZY'][i]+'-'+(7382+r),
    (r+1)+'/04/2026',
    'LK-'+(3407+r%5)+'-XL', String(1+(r%6)),
    (i%2===0?'€':'')+(7+r)+(i%2===0?',99':'.95'),
    ['EUR','INR','CAD','GBP','THB','PLN','HKD','JPY'][i],
    '2026-08-'+(10+r),(3+r)+'.91','BX-'+(32+r),String(r+2)
  ]);
  rows[4][i%6]='';
  rows[13][(i+1)%6]='?';
  const {scores,other}=infer(headers,rows);
  const matrix=[...Object.values(scores),other];
  headers.forEach((h,j)=>{
    const p=matrix.map(row=>row[j]);
    const top=p.indexOf(Math.max(...p)), truth=expected[j];
    if(labels[top]===truth) matched++;
    else errors.push({header:h,expected:truth,predicted:labels[top],score:p[top].toFixed(3)});
    if(top!==6 && p[top]>=.70) {
      accepted++;
      if(labels[top]===truth) correct++;
    } else if(truth==='other') rejectedNegatives++;
  });
}
console.log(JSON.stringify({
  top1:matched,total:n*heldOut.length,aboveThreshold:accepted,
  correctAboveThreshold:correct,targets:n*6,
  decoysExcluded:rejectedNegatives,decoys:n*4,errors
},null,2));
