'use strict';
// Adapted from D. Chen (2015), Online Retail, CC BY 4.0. See docs/RETAIL.md.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
require('../dist/mapper.js');require('../dist/engine.js');
const E=globalThis.MendEngine;
function measure(csv){
  const r=E.run(csv);
  const expected=csv.trim().split(/\r?\n/).slice(1).map(l=>l.split(','));
  assert.equal(expected.length,26);
  assert.equal(r.verified,true);assert.equal(E.verify(r),true);
  assert.deepEqual(r.clean,expected);
  const totals={};
  for(const [id,,sku,n,p,cur] of r.clean) {
    assert.equal(cur,'GBP');assert.ok(sku);
    totals[id]=(totals[id]||0)+Number(n)*Number(p.replace('.',''));
  }
  assert.deepEqual(totals,{'536365':13912,'536366':2220,'536367':27873,'536368':7005,'536369':1785});
  return {source:'https://doi.org/10.24432/C5BW33',license:'CC BY 4.0',mode:'schema mapping on adapted historical rows',released:r.clean.length,held:r.quarantine.length,invoicePence:totals,totalPence:Object.values(totals).reduce((a,b)=>a+b,0)};
}
const sample=fs.readFileSync(path.resolve(__dirname,'../samples/retail-26.csv'),'utf8');
module.exports={sample,measure};
if(require.main===module)console.log(JSON.stringify(measure(sample),null,2));
