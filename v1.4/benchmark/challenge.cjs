'use strict';
// Frozen, separately authored synthetic challenge. Print the full report to stdout.
// No customer data, external services, feedback into training or fixture selection.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const fixtures = require('./challenge-data.cjs');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fixtureHash = hash(JSON.stringify(fixtures));
assert.equal(fixtureHash, 'd0f5cb40090abeec4f134ae3591db9a6519e3b9a1a39e4d436f5835101c5aa2a', 'Frozen fixtures have changed.');
const modelHash = hash(fs.readFileSync(require.resolve('../dist/mapper.js')));
assert.equal(hash(fs.readFileSync(require.resolve('../mapper/mapper.js'))),modelHash,'Inconsistent model copies.');
const model = require('../dist/mapper.js');
require('../dist/engine.js');
const engine = globalThis.MendEngine;
const {makeControls} = require('../dist/evaluation.js');
const {generatedNames} = require('../mapper/train.cjs');
const fields = ['order_id','ordered_at','sku','quantity','unit_price','currency'];
assert.deepEqual(engine.fields,fields);
const key = h => model.normalize(h).replaceAll(' ','');
const seen = new Set([...generatedNames, ...model.bank.flat().map(key)]);
// Add the six labels responsible for the full gap on the original 100-feed suite.
const previous = ['Retail Order ID','Order Date Local','Stock Code ERP','Qty Export','Selling price EUR','Currency (ISO)'];
const extended = {...model,bank:model.bank.map((list,i)=>{
  const j=fields.indexOf(model.labels[i]);
  return j<0 ? list : [...list,previous[j]];
})};
const {exact,dictionary} = makeControls(fields,model);
const augmented = makeControls(fields,extended).dictionary;
// Additional untuned, header-only baseline. Require a unique best source for
// each field, minimum 0.70 Dice overlap and 0.10 lead over the next column.
function trigrams(name){
  const s='^'+key(name)+'$';
  return new Set([...s].slice(0,-2).map((_,i)=>s.slice(i,i+3)));
}
function dice(a,b){
  let hits=0;
  for (const gram of a) if (b.has(gram)) hits++;
  return (2*hits)/(a.size+b.size||1);
}
const grams = fields.map(f=>extended.bank[model.labels.indexOf(f)].map(trigrams));
function fuzzy(headers){
  const cols=headers.map(trigrams);
  const mapping={},used=new Set();
  for (let i=0;i<fields.length;i++){
    const ranked=cols.map((c,j)=>({j,s:Math.max(...grams[i].map(a=>dice(a,c)))})).sort((a,b)=>b.s-a.s);
    const best=ranked[0];
    if(best.s<0.70 || best.s-ranked[1].s<0.10 || used.has(best.j))return null;
    used.add(best.j);
    mapping[fields[i]]=best.j;
  }
  return mapping;
}
function score(expected,clean,sourceLines){
  assert.equal(clean.length,sourceLines.length);
  const matched=new Set();
  for(let i=0;i<clean.length;i++){
    const n=sourceLines[i]-2;
    if (Number.isInteger(n) && n>=0 && n<expected.length && JSON.stringify(clean[i])===JSON.stringify(expected[n])) matched.add(n);
  }
  return {correct:matched.size,incorrect:clean.length-matched.size};
}
function run(){
  const methods={exact,dictionary,augmented,fuzzy,mendline:null};
  const summary=Object.fromEntries(Object.keys(methods).map(m=>[m,{correct:0,incorrect:0,complete:0,fullHoldsOnAmbiguous:0}]));
  const layouts=fixtures.map(({label,headers,csv,expected,mustHold})=>{
    const input=engine.parse(csv);
    assert.deepEqual(input.headers,headers);
    assert.equal(input.rows.length,12);
    const unseen=headers.filter(h=>!seen.has(key(h)));
    const results={};
    for(const [name,match] of Object.entries(methods)){
      const mapping=match?.(headers);
      const result=match && !mapping ? {status:'unmapped',clean:[],sourceLines:[]} :
        engine.run(csv,match ? {mapping} : {});
      if(!['blocked','unmapped'].includes(result.status)) assert(result.verified && engine.verify(result));
      const stats=score(expected,result.clean,result.sourceLines);
      const complete=!mustHold && stats.correct===expected.length && stats.incorrect===0;
      const aggregate=summary[name];
      aggregate.correct+=stats.correct;
      aggregate.incorrect+=stats.incorrect;
      aggregate.complete+=Number(complete);
      aggregate.fullHoldsOnAmbiguous+=Number(mustHold && result.clean.length===0);
      results[name]={...stats,status:result.status};
    }
    return {label,headers,unseen,mustHold,results};
  });
  return {
    schema:'mendline.challenge/1',data:'synthetic',fixtureHash,modelHash,
    feeds:fixtures.length,rows:fixtures.length*12,eligibleRows:fixtures.reduce((sum,f)=>sum+f.expected.length,0),
    mustHoldFeeds:layouts.filter(x=>x.mustHold).length,
    distinctUnseenHeaders:new Set(layouts.flatMap(x=>x.unseen.map(key))).size,
    layoutsWithUnseen:layouts.filter(x=>x.unseen.length).length,
    summary,layouts
  };
}
if(require.main===module)console.log(JSON.stringify(run(),null,2));
module.exports={run,score,fuzzy};
