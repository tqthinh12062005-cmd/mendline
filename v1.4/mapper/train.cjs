// node train.cjs [--write] (tested with Node 24, no third-party packages).
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const generatedNames = new Set();
function recordHeader(header) {
  generatedNames.add(normalize(header).replace(/ /g, ""));
  return lexical(header);
}
const modelPath = path.join(__dirname,'mapper.js');
const {bank,normalize,lexical,profile,vector,predict,labels}=require(modelPath);
let state=23016;
function random() {
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return state/4294967296;
}
const choose=a=>a[Math.floor(random()*a.length)];
const pick=n=>Math.floor(random()*n);
const junk=['','N/A','null','missing','?','invalid','—','???','tbd'];
const unknown=['x','extra','unknown','a','data','value','field','misc','z'];
function synthetic(label) {
  const k=pick(8);
  const source=choose(['SEA','NX','VM','KM','FT','BK']);
  const codes=choose([['USD'],['EUR','EUR','USD'],['VND','IDR','PHP','THB'],['CHF','JPY','INR','BRL'],['CAD','USD']]);
  const currency=choose(codes);
  const v=i=>{
    const n=1+pick(30), id=380120+i, item=pick(8)+10;
    switch(label) {
      case 0:return ['ORD-'+id,'PO'+id,'SO-'+id,'INV/'+id,source+'-'+id,id,id,i+3][k];
      case 1:return ['2026-02-'+n,n+'/12/26','03/'+n+'/2026','2026-09-12T11:20:34Z',n+'.09.2026',n+' Mar 2026','Sep '+n+', 2026',20260200+n][k];
      case 2:return ['SKU-'+item,'ITEM-'+item,'AX-0'+item,'PART/'+item,source+'-'+item,2304090+item,'BAG-'+source+'-'+item,'Z'+id][k];
      case 3:return [n,n,n,1,n,n,n+' pcs',n+'.0'][k];
      case 4:return [n+'.95',n+',50',n+'.12','$'+n+'.98','€ '+n+',00',n*10000,n,currency+' '+n+'.90'][k];
      case 5:return [currency,currency.toLowerCase(),choose(codes),choose(codes),choose(codes),currency,choose(['€','$','£']),currency][k];
      default:return ['Yes',n+'%','North '+n,source,'','abcd','a'+n+'@test.com','Product '+n][k];
    }
  };
  return v;
}
function example(label) {
  let header=choose(bank[label]), type=label;
  // Background fields deliberately overlap target types, including monetary totals.
  if(label===6 && random()<.68) type=pick(6);
  const f=random();
  if(f<.04) header=choose(unknown);
  else if(f<.18 && header.length>4) {
    const i=pick(header.length);
    header=header.slice(0,i)+header.slice(i+1);
  } else if(f<.37) header=choose(['source','sf','store','uk','north','csv','v2'])+' '+header;
  else if(f<.48) header=header+' '+choose(['export','v3','raw','eu','db']);
  if(random()<.055) type=pick(7);
  const values=[], generator=synthetic(type);
  const n=choose([1,3,8,12,16,32,64,128]);
  const noise=choose([0,0,.04,.09,.20,.40]);
  for(let i=0; i<n; i++) values.push(random()<noise?choose(junk):generator(i));
  if(random()<.07) values.fill('');
  return [vector(recordHeader(header),profile(values)),label];
}
function trainingSet() {
  const rows=[];
  for(let y=0;y<7;y++)
    for(let n=0;n<(y===6?1600:640);n++) rows.push(example(y));
  // A blank field name with little supporting evidence is usually irrelevant.
  for(let i=0;i<450;i++) {
    const generator=synthetic(choose([0,2,3,4,6,6,6]));
    rows.push([vector(recordHeader(choose(unknown)),profile(Array.from({length:8},(_,j)=>generator(j)))),6]);
  }
  // Dirty sources also have plausible *wrong* columns: shipment timestamps,
  // tax amounts, customer IDs and totals. Match both their names and values.
  for(let i=0;i<840;i++) {
    const type=choose([0,1,4]);
    const prefix=choose(type===4 ? ['shipping','discount','total','tax','promo','freight','rebate','coupon','vat','refund','charge'] :
      type===1 ? ['delivered','dispatch','due','ship','shipped','updated','payment','birth','paid','return','modified'] :
        ['customer','vendor','supplier','payment','tracking','warehouse']);
    const base=choose(type===4?['price','amount','cost','unit price','rate']:
      type===1?['date','timestamp','time','at']:['id','number','code','ref']);
    const header=random()<.8?prefix+' '+base:base+' '+prefix;
    const gen=synthetic(type);
    rows.push([vector(recordHeader(header),profile(Array.from({length:12},(_,j)=>gen(j)))),6]);
  }
  return rows;
}
function fit(data) {
  const d=data[0][0].length;
  const matrix=()=>Array.from({length:labels.length},()=>Array(d).fill(0));
  const W=matrix(), moment=matrix(), scale=matrix();
  const size=64, epochs=52;
  let step=0;
  for(let epoch=0;epoch<epochs;epoch++) {
    for(let i=data.length-1;i>0;i--) {
      const j=pick(i+1);
      [data[i],data[j]]=[data[j],data[i]];
    }
    for(let left=0;left<data.length;left+=size) {
      step++;
      const gradient=matrix();
      const right=Math.min(left+size,data.length);
      for(let k=left;k<right;k++) {
        const [x,y]=data[k], prob=predict(x,W);
        for(let c=0;c<W.length;c++) {
          const delta=prob[c]-Number(c===y);
          for(let j=0;j<d;j++) gradient[c][j]+=delta*x[j];
        }
      }
      const rate=.055*(1-.92*epoch/epochs)*Math.sqrt(1-.999**step)/(1-.9**step);
      for(let c=0;c<W.length;c++) for(let j=0;j<d;j++) {
        const g=gradient[c][j]/(right-left)+(j===0 ? 0 : .00006*W[c][j]);
        moment[c][j]=.9*moment[c][j]+.1*g;
        scale[c][j]=.999*scale[c][j]+.001*g*g;
        W[c][j]-=rate*moment[c][j]/(Math.sqrt(scale[c][j])+1e-8);
      }
    }
  }
  return W.map(row=>row.map(v=>Number(v.toFixed(6))));
}
if(require.main===module){
const rows=trainingSet();
const W=fit(rows);
const orig=fs.readFileSync(modelPath,'utf8');
const write=orig.replace(/^  const weights = .*; \/\/ trained-weights$/m,'  const weights = '+JSON.stringify(W)+'; // trained-weights');
console.log('Synthetic training columns:',rows.length,'features:',W[0].length,'classes:',labels.length);
if(process.argv.includes('--write')) fs.writeFileSync(modelPath, write);
else if(write!==orig) throw Error('Weights differ from the embedded model.');
else console.log('Reproducible weights match exactly.');
} else {
  // Recreate the exact train vocabulary for leakage checks in evaluate.cjs.
  trainingSet();
  module.exports={generatedNames};
}
