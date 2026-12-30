'use strict';
(()=>{
const $=id=>document.getElementById(id);
const put=(id,v)=>{$(id).textContent=v};
const demo={"raw": "Order ID,Order date,SKU,Quantity,Unit price,Currency\nPX-101,2026-12-20,A-101,03,15,usd\nPX-102,2026-12-20,B-102,1,9.60,USD\nPX-103,03/04/2026,C-103,4,5.00,USD\nPX-104,2026-12-22,D-104,2,11.30,USD\nPX-101,2026-12-20,A-101,03,15,usd\n", "ok": "Order ID,Order date,SKU,Quantity,Unit price,Currency\nPX-101,2026-12-20,A-101,03,15,usd\nPX-102,2026-12-20,B-102,1,6.90,USD\nPX-103,2026-04-03,C-103,4,5.00,USD\nPX-104,2026-12-22,D-104,2,11.30,USD\n", "approved": "order_id,ordered_at,sku,quantity,unit_price,currency\nPX-101,2026-12-20,A-101,3,15.00,USD\nPX-102,2026-12-20,B-102,1,6.90,USD\nPX-103,2026-04-03,C-103,4,5.00,USD\nPX-104,2026-12-22,D-104,2,11.30,USD\n"};
const save=(name,value)=>{
 const a=document.createElement('a'),isCSV=name.endsWith('.csv');
 if(!value)return;
 a.href=URL.createObjectURL(new Blob([isCSV?value:JSON.stringify(value,null,2)],{type:isCSV?'text/csv':'application/json'}));
 a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
let pilot,mode,run=0,worker,timer,report,csv;
function reset(){
 ++run;clearTimeout(timer);worker?.terminate();worker=null;report=null;csv=null;
 $('export').disabled=$('counts').disabled=true;
 $('differences13').hidden=$('timer').hidden=true;$('rows13').replaceChildren();$('timer').reset();
 for(const id of ['aDesc','bDesc','meaning','timerStatus'])put(id,'');
 put('a','—');put('b','—');put('decision','Waiting');$('decision').dataset.status='';
 put('reason','Choose files to begin');put('details13','Changing a file clears the previous result.');
 return run;
}
function failed(msg){
 reset();put('decision','Held');$('decision').dataset.status='blocked';put('reason','Nothing exported');put('details13',msg);
}
function show(result){
 if(!result?.report||result.error)return failed('Check the input files, dates, approval format and unique order keys.');
 report=result.report;csv=result.csv;
 const r=report,ok=pilot?r.status==='matched':r.status==='ready'&&!!csv;
 $('decision').dataset.status=ok?'ready':'blocked';
 $('counts').disabled=false;
 if(pilot){
   put('a',r.exactMatches+' / '+r.approved);put('aDesc',r.missingKeys+' missing from proposals');
   put('b',r.incorrectReleases);put('bDesc',r.proposed+' proposed · '+r.duplicates+' copies');
   put('decision',({stop:'Stop',review:'Review',matched:'Matched',blocked:'Held'})[r.status]);put('meaning','No order export');
   put('reason',({stop:'A proposed order is wrong',review:'Review unresolved orders',matched:'Proposals match the reference',blocked:'The agent withheld this file'})[r.status]);
   put('details13','Changed lines '+r.changed+' · unexpected '+r.unexpected+' · held '+(r.held+r.blockedRows)+' · price differences '+r.differentFields.unit_price+'. '+(r.incorrectReleases?'Stop the trial and inspect the source.':'Review the audit with an operator before any real use.'));
   $('timer').hidden=mode!=='local';
 }else{
   put('a',r.checked+' / '+r.files);put('aDesc',r.input+' lines inspected');
   put('b',r.checked===r.files?r.conflicts+r.duplicates:'—');put('bDesc',r.checked===r.files?r.conflicts+' conflicting · '+r.duplicates+' repeated':'Check incomplete');
   put('decision',ok?'Ready':'Held');put('meaning',ok?r.unique+' verified lines':'No rows released');
   put('reason',ok?'No overlapping orders':r.conflicts?'One key, different values':r.duplicates?'Repeated lines across files':'File check incomplete');
   put('details13',r.reason+(r.issues.length<r.conflicts+r.duplicates?' First 32 affected keys shown.':''));
   for(const d of r.issues){
    const tr=document.createElement('tr');
    for(const val of [d.orderId,d.sku,d.firstFile+' and '+d.file,d.fields.join(', ')||'Duplicate',d.before.join(' · ')||'Same',d.after.join(' · ')||'Same']){
     const cell=document.createElement('td');cell.textContent=val;tr.append(cell);
    }
    $('rows13').append(tr);
   }
   $('differences13').hidden=!r.issues.length;$('export').disabled=!ok;
 }
}
function check(sources,t){
 if(t!==run)return;
 const req={operation:pilot?'pilot':'batch',sources};put('decision','Checking');put('reason','Verifying the complete batch');put('details13','');
 try{
  if(location.protocol==='file:'||typeof Worker==='undefined'){show(MendOps.check(req));return}
  worker=new Worker('ops-worker.js');
  worker.onmessage=({data})=>{if(t!==run)return;clearTimeout(timer);worker.terminate();worker=null;show(data)};
  worker.onerror=()=>{if(t===run)failed('Worker unavailable. Use the offline package or CLI.')};
  timer=setTimeout(()=>{if(t===run)failed('Processing exceeded 30 seconds. Use the CLI on the complete batch.')},30000);
  worker.postMessage(req);
 }catch{failed('Check that the source and approval follow the documented formats.')}
}
function choose(id){
 mode=id;const t=reset();$('files').reset();$('files').hidden=id!=='local';$('try').hidden=id==='local';
 for(const b of $('cases').children)b.setAttribute('aria-pressed',String(id===b.dataset.mode));
 put('dataType',id==='local'?'Local files':'Synthetic example');
 put('try',pilot?id==='mistake'?'Try matching files':'Try a price error':id==='clean'?'Try a conflict':'Try distinct orders');
 if(id!=='local'){
  const s=MendReconcile.sample;
  check(pilot?[id==='mistake'?demo.raw:demo.ok,demo.approved]:[s.base,s[id]],t);
 }
}
function init(){
 pilot=location.hash==='#pilot';
 put('context',pilot?'Read-only pilot':'Cross-file reconciliation');put('headline',pilot?'Would this import be correct?':'One order, two shipments?');
 put('intro',pilot?'Compare what the agent would release against independently approved lines. One wrong proposal stops the trial.':'Two supplier files pass on their own. Together they claim the same order and SKU, once with three items and once with eight.');
 put('other',pilot?'Check multiple files':'Run a pilot');$('other').href=pilot?'#batch':'#pilot';
 document.title='Mendline · '+(pilot?'Read-only pilot':'Multiple files');
 put('keyA',pilot?'Exact matches':'Files verified');put('keyB',pilot?'Wrong proposals':'Overlapping keys');
 $('reference').hidden=!pilot;$('approval').required=pilot;$('sources').multiple=!pilot;
 put('label',pilot?'Supplier CSV':'Supplier CSVs');$('export').hidden=pilot;
 put('contract',pilot?'Provide separate CSVs up to 5 MiB each. The reference header must be order_id,ordered_at,sku,quantity,unit_price,currency with ISO dates and prices to two decimals.':'Choose 2–16 single-price files together, using a shared order namespace. Each file ≤ 5 MiB and 25,000 lines. Total ≤ 20 MiB and 50,000 lines.');
 put('limit',pilot?'For single-price feeds. The agent sees only the proposed file. Each approved line is identified by order ID and SKU. The read-only result cannot release orders. The sample uses synthetic values and never counts as a business trial.':'Use one supplier and a shared key space. Each order and SKU pair must be unique across all feeds. Correct split shipments upstream. This verifies structure and overlap. Use Line approval for two competing price columns and an independent approved file.');
 $('cases').replaceChildren();
 const cases=pilot?{mistake:'Wrong price',match:'Matching orders',local:'Your files'}:{conflict:'Quantity conflict',duplicate:'Same line twice',clean:'Distinct orders',local:'Your files'};
 for(const [id,label] of Object.entries(cases)){const b=document.createElement('button');b.dataset.mode=id;b.textContent=label;b.onclick=()=>choose(id);$('cases').append(b)}
 choose(pilot?'mistake':'conflict');
}
$('try').onclick=()=>choose(pilot?mode==='mistake'?'match':'mistake':mode==='clean'?'conflict':'clean');
$('files').onchange=reset;
$('files').onsubmit=async e=>{
 e.preventDefault();const t=reset();const list=[...$('sources').files];if(pilot)list.push($('approval').files[0]);
 if(list.length<2||list.length>(pilot?2:16)||list.some(f=>!f||f.size>5242880)||list.reduce((n,f)=>n+f.size,0)>20971520)return failed('Check the number and size of your CSV files.');
 try{check(await Promise.all(list.map(async f=>new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()))),t)}
 catch{if(t===run)failed('Choose valid UTF-8 files.')}
};
$('export').onclick=()=>{if(csv&&!pilot)save('mendline-merged.csv',csv)};
$('counts').onclick=()=>{if(report){const {issues,...counts}=report;save('mendline-counts.json',{...counts,example:mode!=='local'})}};
$('timer').onsubmit=e=>{
 e.preventDefault();if(!pilot||mode!=='local'||!report)return;
 const receipt=MendOps.record(report,$('manual').valueAsNumber,$('assisted').valueAsNumber);
 save('mendline-pilot-record.json',receipt);
 put('timerStatus','Manual minus assisted time · '+receipt.minuteDifference+' minutes. '+(receipt.decision==='stop'?'A wrong proposal invalidates any savings claim.':'Repeat on independent batches.'));
};
addEventListener('hashchange',init);init();
})();
