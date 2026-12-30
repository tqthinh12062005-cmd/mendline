'use strict';
(() => {
const byId = id=>document.getElementById(id);
const show = (id, value) => {byId(id).textContent=value};
const base=MendGuard.sample;
const examples={...base,scale:base.clean.replace('Unit price,','Unit price per 100,').replaceAll(',11.90,',',1190.00,'),cartons:base.clean.replace('Quantity,','Quantity (cartons),')};
let mode,serial=0,worker,timer,output,counts;
function stop(){
  ++serial;
  worker?.terminate(); worker=null; clearTimeout(timer);
  output=null;counts=null;byId('unit14').hidden=true;
  byId('save13').disabled=true;byId('evidence13').disabled=true;
  byId('rows13').replaceChildren();byId('differences13').hidden=true;
  for(const id of ['subtotal13','count13'])show(id,'—');
  for(const id of ['plan13','compare13','release13'])show(id,'');
  byId('decision13').dataset.status='';
  show('decision13','Waiting');show('reason13','Select two files and enter a subtotal');
  show('details13','Your files stay in this tab. Changing an input clears the last result.');
  return serial;
}
function failed(message){
  stop();show('decision13','Held');byId('decision13').dataset.status='blocked';
  show('reason13','No export created');show('details13',message);
}
function render({report:r,csv},total){
  const ready=r.status==='ready' && !!csv;
  output=ready?csv:null;
  counts={...r}; delete counts.issues;delete counts.clean;
  counts.mode=mode==='custom'?'local files':'synthetic sample';
  show('subtotal13',total);
  show('plan13',r.subtotalMatched?'Column '+r.selectedColumn+' matches':'No verified match');
  show('count13',r.approved?r.matched+' / '+r.approved:'—');
  show('compare13',!r.approved?'Reference not verified':r.issueCount?r.issueCount+' differences':'All six fields agree');
  show('decision13',ready?'Ready':'Held');byId('decision13').dataset.status=ready?'ready':'blocked';
  show('release13',ready?r.input+' verified rows':'No rows released');
  show('reason13',ready?'Every approved line matches':r.priceMismatches===2&&mode==='tampered'?'Two price errors cancel out':'Review the batch');
  show('details13',r.reason+(r.issueCount>r.issues.length?' Showing the first '+r.issues.length+' differences.':''));
  if(r.unitIssue){
    show('reason13','Confirm the unit before calculating');
    show('plan13','Price selection stopped');show('compare13','Approval not applied');
    if(mode==='scale'||mode==='cartons'){
      const scaled=mode==='scale';byId('unit14').hidden=false;
      show('label14',scaled?'Unit price per 100 · $1,190.00':'Quantity (cartons)');
      show('expected14',scaled?'Price for one item':'Count of individual items');
      show('details13',scaled?'The price covers 100 items. Confirm the basis before converting. Mendline will not divide a supplier price automatically.':'A carton can contain many items. Matching the number would not verify the unit. Ask the supplier for item counts.');
    }
  }
  for(const item of r.issues){
    const row=document.createElement('tr');
    const delta=item.deltaCents;
    for(const value of [item.orderId,item.sku,item.field.replaceAll('_',' '),item.actual,item.expected,
      delta==null?'—':(BigInt(delta)>0n?'+':'')+delta+(total.startsWith('USD ')?'¢':' hundredths of '+total.slice(0,3))]){
      const cell=document.createElement('td');cell.textContent=value;row.append(cell);
    }
    byId('rows13').append(row);
  }
  byId('differences13').hidden=!r.issues.length;
  byId('save13').disabled=!ready;
  byId('evidence13').disabled=false;
}
function calculate(args,token){
  if(token!==serial)return;
  show('decision13','Checking');show('reason13','Checking both prices and every approved line');show('details13','');
  const finish=data=>{
    if(token!==serial)return;
    clearTimeout(timer);worker?.terminate();worker=null;render(data,args[2]);
  };
  if(location.protocol==='file:'||typeof Worker==='undefined'){
    try{
      const report=MendGuard.run(...args);
      finish({report,csv:report.status==='ready'?MendGuard.csv(report):null});
    }catch{failed('Could not verify these files locally.')}
    return;
  }
  try{
    worker=new Worker('guard-worker.js');
    worker.onmessage=({data})=>finish(data);
    worker.onerror=()=>{if(token===serial)failed('The local verifier could not run. Use the offline files or CLI.')};
    timer=setTimeout(()=>{if(token===serial)failed('The verifier exceeded 15 seconds. Try the CLI on the complete files.')},15000);
    worker.postMessage(args);
  }catch{failed('Worker unavailable. Open the offline package or use the CLI.')}
}
function select(which){
  mode=which;
  const token=stop(), custom=mode==='custom';
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(mode===b.dataset.mode));
  byId('files').hidden=!custom; byId('next13').hidden=custom;
  byId('files').reset();
  show('dataset13',custom?'Local files':'Synthetic sample');
  show('next13',mode==='clean'?'Try offsetting errors':'Try corrected order');
  if(!custom)calculate([examples[mode],examples.reference,examples.subtotal],token);
}
async function read(file){
  if(!file||file.size>5242880)throw Error('Choose both UTF-8 files. Each must be 5 MiB or smaller.');
  return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
}
byId('files').addEventListener('input',stop);
byId('files').addEventListener('change',stop);
byId('files').onsubmit=async e=>{
  e.preventDefault();
  const token=stop();
  const total=byId('total').value.trim().toUpperCase();
  try{
    const pair=await Promise.all(['supplier','approval'].map(id=>read(byId(id).files[0])));
    calculate([...pair,total],token);
  }catch{if(token===serial)failed('Check that each file contains UTF-8 text and is at most 5 MiB.')}
};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>select(b.dataset.mode);
byId('next13').onclick=()=>select(mode==='clean'?'tampered':'clean');
function save(name,value){
  if(!value)return;
  const el=document.createElement('a');
  el.href=URL.createObjectURL(new Blob([value],{type:name.endsWith('.csv')?'text/csv':'application/json'}));
  el.download=name;document.body.append(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(el.href),30000);
}
byId('save13').onclick=()=>save('mendline-verified.csv',output);
byId('evidence13').onclick=()=>{if(counts)save('mendline-summary.json',JSON.stringify(counts,null,2))};
for(const [id,key] of Object.entries({ref13:'reference',template:'reference',input13:'tampered',clean13:'clean'}))
  byId(id).onclick=()=>save('guard-'+key+'.csv',examples[key]);
const load=()=>select(['scale','cartons','clean','tampered','custom'].includes(location.hash.slice(1))?location.hash.slice(1):'tampered');
addEventListener('hashchange',load);load();
})();
