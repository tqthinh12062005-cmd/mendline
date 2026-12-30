'use strict';
const dialog=$('#modal'), fields=MendEngine.fields, pageSize=8;
let r, source, options, tab='ready', page=0, query='', abort, active=false, history=[], toastTimer;
let visibleRows=[], previous, currentRunWhen, runNo=0;
function notify(s){clearTimeout(toastTimer);$('#toast').textContent=s;toastTimer=setTimeout(()=>$('#toast').textContent='',3800)}
function popup(title,body,wide=false){
  dialog.className=wide?'wide':'';
  dialog.innerHTML=dialogHead(title)+'<div class="body">'+body+'</div>';
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
const badge=n=>'<span class="badge">'+fmt(n)+'</span>';
const option=(act,title,body,ico,other='')=>btn(act,`<span>${title}<small>${body}</small></span>`,ico,'option outline',other);
const count=(run)=>[run.clean.length,run.quarantine.length,run.duplicates.length];
const ms=x=>x<.01?'&lt;0.01 ms':x.toFixed(x>100?0:2)+' ms';
const stamp=()=>new Date().toISOString();
function sample(i){return {...MendSamples[i],sample:true}}
function presentError(message){
  $('#banner').hidden=false;$('#banner').innerHTML=icon('review',15)+' '+esc(message)+' '+(r?'The last successful analysis remains visible. ':'')+btn('import','Choose another CSV','','link');
  window.scrollTo({top:0,behavior:'smooth'});
}
async function run(next,opts={},focus='ready',after){
  opts={dateOrder:next.datePolicy??'hold',...opts};
  abort?.abort();
  const controller=abort=new AbortController();
  dialog.close();$('#banner').hidden=true;active=true;
  $('#export').disabled=true;$('#flow').setAttribute('aria-busy','true');
  $('#toast').textContent='Checking order lines…';clearTimeout(toastTimer);
  try {
    const report=await MendRunner({text:next.text,options:opts},controller.signal);
    if(controller!==abort) return;
    previous=next===source && r? count(r):null;
    r=report;source=next;options=opts;tab=r.status==='blocked'?'original':(!r.clean.length&&r.quarantine.length?'review':focus);
    page=0;query='';runNo++;
    currentRunWhen=stamp();
    history.unshift({when:currentRunWhen,name:next.name,number:runNo,counts:count(r),size:r.rows.length,options:next.sample?opts:{...opts,controlTotal:undefined},elapsed:r.elapsed,blocked:!r.verified,mode:r.mode, sample:next.sample?MendSamples.findIndex(s=>s.name===next.name):-1, trace:next.sample?r.trace:r.trace.map(({tool,status,ms})=>({tool,status,ms}))});
    history=history.slice(0,30);
    render();$('#toast').textContent='';
    if(after==='trace') showTrace();
    else if(previous&&after==='compare')notify(`Ready rows changed from ${fmt(previous[0])} to ${fmt(r.clean.length)}. ${r.verified?'Verification passed.':'Check the mapping.'}`);
  } catch(e){
    if(controller!==abort)return;
    $('#toast').textContent='';presentError(e.message);
  } finally {
    if(controller===abort){
      active=false;$('#flow').removeAttribute('aria-busy');
      $('#export').disabled=!r?.verified;
    }
  }
}
function render(){
  const duel=!!r.comparison?.available;
  $('#caseLink').hidden=!source.sample || duel;
  $('#flow').classList.toggle('duel',duel);
  $('#flow').setAttribute('aria-label',duel?'Competing prices':'Row routing');
  $('#flow').innerHTML=duel?priceSummary(r,source):flow(r,source);
  $('#subtotal').innerHTML=controlPanel(r,source,options);
  $('#matchPrice')?.addEventListener('submit',compareSubmit);
  $('#controlAmount')?.addEventListener('input',e=>e.target.setCustomValidity(''));
  $('#results').innerHTML=`<section class="panel"><div id="tabs" class="tabs"></div><div class="ribbon">
    <label class="search">${icon('search',17)}<input id="query" type="search" autocomplete="off" aria-label="Search rows" placeholder="Search rows" value="${esc(query)}"></label>
    ${btn('map','Field mapping','adjust','link')}</div>
    <div id="prompt"></div><div id="table"></div></section>${agentPanel()}`;
  $('#query').addEventListener('input',e=>{query=e.target.value;page=0;drawRows()});
  drawTabs();
}
function drawTabs(){
  const labels=[...groupNames,'Original'], keys=[...groupKeys,'original'], sizes=[...count(r),r.rows.length];
  $('#tabs').innerHTML=keys.map((k,i)=>r.verified||k==='original'?btn('group',labels[i]+(i===3?'':badge(sizes[i])),'',tab===k?'on':'',`data-group="${k}" aria-pressed="${tab===k}"`):'').join('');
  let dateNotice='';
  if(r.verified && r.dateEvidence.ambiguous){
    const held=r.dateOrder==='hold';
    const reason=held?(source.name==='mixed_dates.csv'&&source.sample?
      'MX-2 could mean July 3 or March 7. Request ISO dates for this mixed feed.':
      'Ambiguous dates held. Confirm a single supplier convention or request ISO dates.'):
      (source.datePolicy===r.dateOrder?'Sample policy':'Selected policy')+' · '+(r.dateOrder==='DMY'?'Day / month / year':'Month / day / year');
    dateNotice=`<div class="notice">${reason} ${btn('map',held?'Review dates':'Change policy','adjust','link')}</div>`;
  }
  $('#prompt').innerHTML= r.verified ? dateNotice:`<div class="notice">${esc(r.issues.join(' '))} Export is blocked. ${btn('map','Review sources','','link')}</div>`;
  if(r.comparison?.available&&!r.verified)$('#prompt').innerHTML='';
  drawRows();
}
function listed(){
  switch(tab) {
    case 'ready':return r.clean.map((row,i)=>({line:r.sourceLines[i],row}));
    case 'review':return r.quarantine;
    case 'duplicates':return r.duplicates;
    default:return r.rows.map((row,i)=>({line:i+2,row}));
  }
}
function drawRows(){
  const q=query.trim().toLowerCase(), ready=tab==='ready', original=tab==='original';
  const rows=listed().filter(x=>!q||[...x.row,...x.reasons||[],x.line].some(v=>String(v).toLowerCase().includes(q)));
  const n=rows.length,start=pageSize*page,pages=Math.ceil(n/pageSize);
  visibleRows=rows.slice(start,start+pageSize);
  let headers=ready?[...names]:original?['Line',...r.headers]:['Line','Order ID','SKU',tab==='review'?'Reason':'Duplicate of'];
  const body=visibleRows.map(({line,row,reasons,of},i)=>{
    let values=ready?row:original?[line,...row]:[line,row[r.mapping.order_id],row[r.mapping.sku],reasons?reasons.join(' · '):'Line '+of];
    const cells=values.map((v,j)=>j===0?`<td>${btn('row',esc(v),'','link',`data-index="${i}" aria-label="Inspect source line ${line}"`)}</td>`:
      (j===3&&reasons?`<td class="reason">${esc(v)}</td>`:escCell(v))).join('');
    return `<tr class="action" data-act="row" data-index="${i}">${cells}</tr>`;
  }).join('');
  $('#table').innerHTML=n?dataTable(headers,body)+`<div class="pagebar"><span>${fmt(start+1)}–${fmt(Math.min(n,start+pageSize))} of ${fmt(n)} rows</span><div class="row">
    ${btn('prev','','prev','outline icon',`aria-label="Previous page" ${page===0?'disabled':''}`)}${page+1} / ${pages}${btn('next','','next','outline icon',`aria-label="Next page" ${page+1>=pages?'disabled':''}`)}</div></div>`:
    `<div class="empty">${q?'No rows match your search.':tab==='ready'?'No rows cleared the verification gate.':tab==='review'?'No rows need review.':'No duplicate lines found.'}</div>`;
}
function agentPanel(){
  const retry=r.trace.some(t=>t.status==='retry');
  const steps=[
    ['csv','Intake',fmt(r.rows.length)+' rows · '+r.headers.length+' columns'],
    ['route','Field mapping',r.verified?'6 fields assigned'+(retry?' after retry':''):r.comparison?.available?'Two price plans tested':'Source decision needed'],
    ['bolt','Repair',fmt(r.changes.length)+' cell edits'],
    ['shield','Verification',fmt(r.rows.length)+' rows accounted for']
  ];
  return `<aside class="panel agent"><div class="panelHead">${icon('trace',21)}<h2>Agent run</h2><span class="push"></span><span class="stat">${ms(r.elapsed)}</span></div>
  <div class="traceList">${steps.map(([ico,title,detail],i)=>{
    const skip=!r.verified&&i>1,warn=!r.verified&&i===1;
    return `<div class="step"><div class="node ${i===3&&!skip?'good':warn?'warn':''}">${icon(ico)}</div>
      <div><b>${title}</b><div class="detail">${skip?'Waiting for mapping':detail}</div></div>
      <div class="state ${warn?'warn':''}">${skip?'':icon(warn?'review':'check',17)}</div></div>`;
  }).join('')}</div>
  <div class="panelFoot">${btn('trace','View run trace','trace','outline small')}${btn('retry','Test retry','beaker','link')}</div></aside>`;
}
function showRow(j){
  const {line,row}=visibleRows[j],raw=r.rows[line-2],i=r.sourceLines.indexOf(line);
  const held=r.quarantine.find(x=>x.line===line),dup=r.duplicates.find(x=>x.line===line);
  const summary=held?esc(held.reasons.join(' · ')):dup?'Matches the verified record at line '+dup.of+'. This copy is excluded from clean.csv.':r.verified?'Ready for export. Changed values are highlighted.':'No release until the mapping is resolved.';
  const body=r.headers.map((h,k)=>{
    const f=fields.findIndex(f=>r.mapping[f]===k),before=raw[k],after=f<0?'Excluded':i<0?'On hold':r.clean[i][f];
    return `<tr>${escCell(h)}${escCell(before)}${escCell(names[f]||'—')}<td class="${i>=0&&f>=0&&before!==after?'change':''}"><span>${esc(dup&&f>=0?'Duplicate':after)}</span></td></tr>`;
  }).join('');
  popup('Source line '+line,`<div class="${held?'notice':'box'}">${summary}</div>`+dataTable(['Source','Before','Target','After'],body)+(raw.length>r.headers.length?'<p>Extra values · '+esc(raw.slice(r.headers.length).join(' | '))+'</p>':'')+
    '<small>Line numbers count CSV records, including the header. Values reflect the current field mapping.</small>'+btn('map','Edit field mapping','adjust'),true);
}
function showTrace(){
  const retry=r.trace.some(t=>t.status==='retry');
  popup('Run trace',`<div class="split"><b>${esc(source.name)}</b><span class="muted">${r.mode} · ${ms(r.elapsed)}</span></div>
    ${retry?'<div class="notice">Retry test enabled. The first model call failed intentionally. The next call used the same input.</div>':''}
    ${dataTable(['Tool','Result','Evidence','Time'],r.trace.map(t=>`<tr><td><code>${esc(t.tool)}</code></td><td class="${t.status==='ok'?'':'warn'}">${esc(t.status)}</td>${escCell(t.detail)}<td>${ms(t.ms)}</td></tr>`).join(''))}
    <small>Times cover engine execution on this device. Worker startup and display time are excluded.</small>
    <div class="actions">${btn('retry','Run with one failure','beaker','primary')}${btn('normal','Run normally','refresh')}${btn('audit','Audit JSON','download')}</div>`,true);
}
function chooseInput(){
  popup('Import orders',`<div id="drop" class="drop">${btn('file','Choose a CSV','upload','primary')}<small>or drop a UTF-8 file here · 5 MiB or 25,000 rows maximum</small></div>
    <details><summary class="action">Paste CSV text</summary><textarea id="paste" aria-label="CSV text" placeholder="order_id,ordered_at,sku,quantity,unit_price,currency"></textarea>${btn('paste','Analyze text','bolt','primary')}</details>
    <div class="split"><h3>Try a sample</h3>${btn('contract','Data contract','book','link')}</div>${MendSamples.map((s,i)=>option('sample',s.label,esc(s.detail),'csv',`data-index="${i}"`)).join('')}
    <small>Automatic analysis starts when you choose a file. Data stays in this tab.</small>`);
  const drop=$('#drop');
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('hover')};
  drop.ondragleave=()=>drop.classList.remove('hover');
  drop.ondrop=e=>{e.preventDefault();openFile(e.dataTransfer.files[0])};
}
async function openFile(file){
  if(!file)return;
  dialog.close();
  try{
    if(file.size>MendEngine.limits.bytes) throw new Error('This file exceeds 5 MiB. Split the feed before importing.');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    run({name:file.name,text});
  }catch(e){presentError(e.message)}
}
$('#upload').onchange=e=>{openFile(e.target.files[0]);e.target.value=''};
function showMap(){
  let map=options.mapping||{};
  const mappings=fields.map((f,i)=>{
    const pinned=Object.hasOwn(map,f),k=r.mapping[f],issue=r.unresolved.includes(f);
    const list=r.headers.map((h,j)=>`<option value="${j}" ${map[f]===j?'selected':''}>${j+1} · ${esc(h)} (${(r.scores[f][j]*100).toFixed(1)}%)</option>`).join('');
    return `<label for="f${i}" class="${issue?'warn':''}">${names[i]}</label><select class="${issue?'requires':''}" id="f${i}"><option value="">${f==='unit_price'&&r.comparison?.selected!=null?'Auto · Recheck both prices':'Auto · '+esc(r.headers[k]||'Missing')}</option>${list}</select>
    <small>${pinned?'Pinned':f==='unit_price'&&r.comparison?.selected!=null?'Subtotal':k<0?'Missing':(r.confidence[f]*100).toFixed(1)+'% · '+(r.margins[f]??0).toFixed(3)}</small>`;
  }).join('');
  popup('Field mapping',`<p>The model scores each source column. The planner tests a second assignment without each chosen match. A small score gap means the choice needs review.</p>
    ${r.issues.length?`<div class="notice">${esc(r.issues.join(' '))} ${r.unitIssue?'Correct the supplier file before retrying.':'Select a numbered column to confirm its meaning.'}</div>`:''}
    ${options.controlTotal!==undefined?'<label class="notice"><input type="checkbox" id="clearCheck"> Remove the subtotal check for this manual decision. Only proceed if the supplier has confirmed the mapping separately.</label>':''}
    <div class="mapping"><strong>Target</strong><strong>Source column</strong><small>Score · gap</small>${mappings}</div>
    <div class="split"><label for="dateOrder">Date order</label><select id="dateOrder">${[['hold','Hold ambiguous dates'],['DMY','Day / month / year'],['MDY','Month / day / year']].map(([v,t])=>`<option value="${v}" ${options.dateOrder===v?'selected':''}>${t}</option>`).join('')}</select></div>
    <small>${r.dateEvidence?`Date evidence · ${r.dateEvidence.DMY} day-first · ${r.dateEvidence.MDY} month-first · ${r.dateEvidence.ambiguous} ambiguous. `:''}A manual selection bypasses the model threshold for that field. Use a confirmed supplier rule. For mixed conventions, keep dates on hold and request YYYY-MM-DD.</small>
    <div id="mapError" class="warn" role="alert"></div>
    <div class="actions">${btn('apply','Apply and verify','check','primary')}${btn('reset','Reset to defaults','refresh')}</div>`,true);
}
function apply(){
  const mapping={};
  fields.forEach((f,i)=>{let v=$('#f'+i).value;if(v!=='')mapping[f]=Number(v)});
  const indices=Object.values(mapping);
  if(new Set(indices).size!==indices.length){$('#mapError').textContent='Select a different source for each target.';return}
  if(options.controlTotal!==undefined && !$('#clearCheck')?.checked){
    $('#mapError').textContent='Confirm removal of the batch subtotal before using a manual mapping.';return;
  }
  run(source,{mapping,dateOrder:$('#dateOrder').value},'ready','compare');
}
function download(name,text,mime='text/csv;charset=utf-8'){
  const url=URL.createObjectURL(new Blob([text],{type:mime}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),20000);
}
function exportDialog(){
  if(!r.verified)return;
  popup('Export results',`<p>This workspace verifies structure and consistency. It does not compare individual lines with approved prices. Use the <a href="release.html" target="_blank" rel="noopener">release check</a> for that step.</p>
    ${r.clean.length?option('clean','Clean orders · '+fmt(r.clean.length),'Candidate output for review. No independent line approval.','download'):'<div class="notice">All rows are on hold. No clean file is available.</div>'}
    ${r.quarantine.length?option('held','Needs review · '+fmt(r.quarantine.length),'Source lines, original fields and reasons for each hold.','download'):''}
    ${r.duplicates.length?option('dups','Duplicates · '+fmt(r.duplicates.length),'Links each copy to its surviving line.','download'):''}
    ${option('audit','Audit JSON','Full input, field decisions, tool trace and '+fmt(r.changes.length)+' cell edits.','code')}
    <small>Exports may contain sensitive data. Formula-like cells in CSVs get a leading apostrophe. Import identifiers as text to keep leading zeros.</small>`);
}
function exportFile(type){
  if(!r||active)return;
  const stem=source.name.replace(/\.[^.]+$/,'').replace(/[^a-z0-9_-]+/gi,'-').slice(0,76)||'orders';
  if(r.verified)MendEngine.verify(r);
  if(type==='audit')return download(stem+'-audit.json',JSON.stringify({schema:'mendline/orders-v1',when:currentRunWhen,source:source.name,options,report:r},null,2),'application/json');
  if(!r.verified)return;
  if(type==='clean'&&r.clean.length)return download(stem+'-clean.csv',MendEngine.csv(fields,r.clean));
  const held=type==='held',set=held?r.quarantine:r.duplicates;
  if(!set.length)return;
  const width=set.reduce((n,x)=>Math.max(n,x.row.length),r.headers.length);
  const headers=Array.from({length:width},(_,i)=>r.headers[i]||'extra_'+(i+1));
  download(stem+(held?'-review.csv':'-duplicates.csv'),MendEngine.csv(['source_line',held?'reasons':'duplicate_of',...headers],set.map(x=>[x.line,held?x.reasons.join(' | '):x.of,...Array.from({length:width},(_,i)=>x.row[i]??'')])));
}
function showHistory(){
  popup('Run history',`<p>Last 30 analyses in this tab. Sample runs can be replayed. File contents are excluded from history.</p>
    ${history.map((h,i)=>option('past','#'+h.number+' · '+esc(h.name),new Date(h.when).toLocaleTimeString()+' · '+(h.blocked?'Mapping blocked':h.counts.map((n,i)=>n+[" ready"," held",""][i]).join(" · ")+' duplicates')+' · '+ms(h.elapsed),'clock',`data-index="${i}"`)).join('')||
    '<div class="empty">History cleared.</div>'}${btn('clear','Clear history','','outline')}`);
}
function past(i){
  const h=history[i];
  popup('Run '+h.number,`<h3>${esc(h.name)}</h3><small>${esc(h.when)} · ${h.mode} · ${ms(h.elapsed)}</small><pre class="box">${esc(JSON.stringify(h.options,null,2))}</pre>`+
    dataTable(['Tool','Result','Time'],h.trace.map(t=>`<tr>${escCell(t.tool)}${escCell(t.status)}<td>${ms(t.ms)}</td></tr>`).join(''))+
    (h.sample>=0?btn('replay','Replay sample','refresh','primary',`data-index="${i}"`):'<small>Reimport the original file to run it again.</small>'));
}
function guide(){
  popup('How it works',`<p>Mendline repairs order-line CSVs on this device. It never changes a source file. You decide which verified results to export.</p>
  <h3>Try a decision under uncertainty</h3>
  <ol><li>Open <b>Competing prices</b>. Two plausible columns block the entire release.</li>
  <li>Try <b>773.51</b> to see a one-cent mismatch. Then enter the sample supplier’s subtotal of <b>773.50</b> and click <b>Verify subtotal</b>.</li>
  <li>Inspect the ten cleared lines. Use <b>Test retry</b> to see recovery from one injected inference failure.</li></ol>
  ${btn('sample','Try competing prices','route','primary','data-index="2"')}
  <p>For feeds with 7–64 columns, five settled fields, exactly two strong price choices and only recognized nonfinancial metadata, the agent checks both alternatives against every line. It can use an independent, single-currency subtotal to resolve a unique match. Ties, duplicates, failed rows or an unconfirmed date convention prevent a match. A supplier can still send the wrong subtotal.</p>
  <h3>What the agent does</h3>
  <p>A classifier trained on 6,730 synthetic columns combines header similarity and cell patterns. The planner maximizes the combined score across six distinct sources. It blocks scores below 0.70 and competing plans less than 0.18 apart.</p>
  <p>Deterministic tools normalize selected values, reconcile keys and retain a change log. A separate verifier checks row accounting and recomputes each accepted projection before release. It cannot establish supplier intent.</p>
  <h3>What if 1250 means 12.50?</h3>
  <p>Both values look like valid prices. A unit label such as cents overrides a high model score. Mendline holds those lines until the supplier supplies major currency units. An operator pin cannot waive this check.</p>
  ${btn('sample','Try the cents example','csv','outline','data-index="3"')}
  <h3>When to intervene</h3>
  <p>Open an order ID for before-and-after values. Review unfamiliar mappings. New uploads hold ambiguous dates by default. Set DMY or MDY in Field mapping only when the supplier confirms one convention for the entire batch.</p>
  <div class="actions">${btn('contract','Data contract','book')}${btn('code','Source and tests','code')}${btn('privacy','Privacy','shield')}</div>`,true);
}
function contract(){
  popup('Order-line contract',`<p>UTF-8 with a header. Use commas, semicolons, tabs or pipes. Maximum 5 MiB, 25,000 data rows, 64 columns and 8,192 characters per cell.</p>
    ${dataTable(['Field','Accepted values'],['Case-sensitive text, up to 128 characters.','Numeric year first or last. Use YYYY-MM-DD for clarity.','Case-sensitive item code, up to 128 characters.','Positive integer, up to 999,999,999.','Major currency units only. Price codes in the header must match the row. Nonnegative, up to two decimal places. JPY, KRW and VND require whole amounts.','One of the supported three-letter codes below.'].map((t,i)=>'<tr>'+escCell(fields[i])+escCell(t)+'</tr>').join(''))}
    <small>${MendEngine.currencies.join(' · ')}</small>
    <div class="notice">One order ID and SKU pair must identify a single line. Equal normalized values collapse to the first line. Conflicts hold the entire key. Additional columns are excluded from the clean file.</div>
    ${btn('template','Download sample CSV','download')}`);
}
function privacy(){popup('On-device processing',`<p>The model, planner and verifier run locally. No CSV rows go to an API. There are no tracking scripts or remote model calls.</p><p>This tab keeps the current data in memory and up to 30 run summaries, including filenames. Refresh to clear the session. Files you download remain on your device.</p>${btn('clear','Clear run history','','outline')}`)}
function code(){
  popup('Source and tests',`<p>Inspect the browser engine, model trainer, command-line runner, sample feeds, tests and evaluation. The same JavaScript handles browser and batch jobs.</p>
    <a class="button primary" href="https://mendline-orders.pairedravioli32.chatgpt.site/Mendline-v1.4-Source.zip" download>${icon('download')} Download v1.4 source</a>
    <a href="inspect.html" target="_blank" rel="noopener">Explore the architecture and evidence</a>
    <a class="button outline" href="https://github.com/tqthinh12062005-cmd/mendline" target="_blank" rel="noopener noreferrer">GitHub repository</a>
    <pre class="box">node --test tests/*.cjs cli/*.test.cjs policies/*.test.cjs mapper/*.test.cjs
node benchmark/run.cjs
node cli/mendline.cjs samples/harbor_orders.csv --date-order DMY --retry-test</pre>
    <small>The ZIP contains the current release. Run from the extracted folder using Node.js 24. No dependencies to install.</small>
    <p><b>Model check</b> · 69 of 80 top labels matched the intended field on a synthetic unfamiliar-header exercise. The model can still misidentify a column. Check each new supplier’s mapping before export.</p>
    <small>Built with OpenAI Codex assistance. Synthetic demo files. The separate public replay uses an adapted UCI sample. Inter by The Inter Project Authors, SIL Open Font License 1.1.</small>`,true);
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');if(!el||el.disabled)return;
  const {act,index,group}=el.dataset;
  try{
    switch(act){
      case 'home':dialog.close();window.scrollTo({top:0,behavior:'smooth'});break;
      case 'close':dialog.close();break;
      case 'group':tab=group;page=0;query='';$('#query').value='';drawTabs();if(el.closest('.routes'))$('#tabs').scrollIntoView({block:'nearest'});break;
      case 'row':showRow(+index);break;
      case 'prev':page--;drawRows();break;
      case 'next':page++;drawRows();break;
      case 'sample':run(sample(+index));break;
      case 'import':chooseInput();break;
      case 'file':$('#upload').click();break;
      case 'paste':run({text:$('#paste').value,name:'pasted_orders.csv'});break;
      case 'map':showMap();break;
      case 'apply':apply();break;
      case 'reset':run(source,{},'ready','compare');break;
      case 'trace':showTrace();break;
      case 'retry':case 'normal':run(source,{...options,injectFault:act==='retry'},tab,'trace');break;
      case 'export':exportDialog();break;
      case 'audit':case 'held':case 'clean':case 'dups':exportFile(act);break;
      case 'template':download(MendSamples[0].name,MendSamples[0].text);break;
      case 'history':showHistory();break;
      case 'clear':history=[];dialog.close();notify('Run history cleared.');break;
      case 'past':past(+index);break;
      case 'replay':run(sample(history[index].sample),history[index].options);break;
      case 'contract':contract();break;
      case "video":popup("Mendline · Technical walkthrough",'<video style="width:100%;border-radius:12px" aria-label="Mendline workflow with English subtitles" src="https://mendline-orders.pairedravioli32.chatgpt.site/Mendline-v1.4-Demo.mp4" controls playsinline autoplay><track kind="captions" label="English" srclang="en" src="Mendline-English.vtt"></video><p>See offsetting errors at 0:00, the original workflow at 0:28, unit checks at 1:44, multiple files at 1:58 and a pilot at 2:23.</p><a href="https://youtu.be/UoWja2XZfSM" target="_blank" rel="noopener noreferrer">Original walkthrough on YouTube</a>',true);break;
      case "bench":bench();break;
      case "benchrun":runBench();break;
      case "benchfile":if(lastBench)download("Mendline-evaluation.json",JSON.stringify(lastBench,null,2),"application/json");break;
      case 'guide':guide();break;
      case 'privacy':privacy();break;
      case 'code':code();break;
    }
  }catch(err){dialog.close();presentError(err.message)}
});
dialog.addEventListener('click',e=>{if(e.target===dialog&&e.target===e.currentTarget)dialog.close()});
// Only named, bundled fixtures can be linked. Never read user data from a URL.
const demoByHash={'#prices':2,'#dates':1,'#cents':3,'#wide':4,'#mixed':5};
run(sample(demoByHash[location.hash]??0));
window.addEventListener('hashchange',()=>{
  if(Object.hasOwn(demoByHash,location.hash))run(sample(demoByHash[location.hash]));
  else if(location.hash==='#benchmark')bench();
  else if(location.hash==='#source')code();
  else if(location.hash==='#demo')document.querySelector('[data-act="video"]').click();
  else if(!location.hash)run(sample(0));
});

let lastBench;
function bench(){
  popup('Reproduce the benchmark',`<p>Run 100 synthetic feeds on this device. Compare three ways to match columns. The dictionary uses the same known aliases as the model. Each method uses identical repair tools after mapping.</p>
    <div id="benchOutput"><div class="box"><b>10 layouts × 10 scenarios</b><p>Reordered fields, local prices, date conventions, invalid values, duplicates and competing prices. Three layouts use canonical names. Many aliases were seen during training.</p></div></div>
    <div class="actions">${btn('benchrun','Run 100 feeds','bolt','primary','id="benchClick"')}${btn('benchfile','Save evidence','download','outline','id="saveEval" disabled')}</div>
    <small>Synthetic regression tests measure only the specified fixtures. Results on new suppliers can differ. The engine does not read your current file during this test.</small>`,true);
  if(lastBench)benchResults(lastBench);
}
function runBench(){
  $('#benchClick').disabled=true;$('#saveEval').disabled=true;
  const box=$('#benchOutput');box.textContent='Running the exact-name baseline, mapping model and fault-injection checks…';
  setTimeout(()=>{
    try{
      const start=performance.now();
      const result=MendEvaluation();
      lastBench={...result,elapsed:performance.now()-start};
      if(box.isConnected)benchResults(lastBench);
    }catch(e){box.textContent=e.message}
    if(box.isConnected)$('#benchClick').disabled=false;
  },60);
}
function benchResults(data){
  const {summary:{exact,dictionary,mendline:m,retryParity},hiddenSwitch:h,hiddenSwitchHold:hh,consistentDatesHold:ch}=data;
  const bar=(title,x,cls='')=>`<div class="evalrow"><div class="split"><strong>${title}</strong><span>${x.correctRows} / ${x.expectedRows}</span></div><div class="meter ${cls}"><div style="width:${100*x.correctRows/x.expectedRows}%"></div></div></div>`;
  $('#benchOutput').innerHTML=`<div style="display:grid;gap:13px"><div class="split"><h3>Correct rows · default hold</h3><small>${ms(data.elapsed)} · this device</small></div>
    ${bar('Mendline',m)}${bar('Alias dictionary',dictionary,'alias')}${bar('Exact headers',exact,'base')}
    <p>Mendline recovered ${m.correctRows-dictionary.correctRows} more rows than the dictionary. ${m.complete} of ${m.positiveFeeds} eligible feeds matched completely. ${m.safeStops} of ${m.noReleaseExpected} no-release cases stopped as expected. ${retryParity} of ${m.feeds} runs gave identical results after a forced retry.</p>
    <div class="notice"><strong>Separate test · hidden date switch</strong><br>
    In the main benchmark, optional inference recovered ${data.auto.mendline.correctRows} / ${m.expectedRows} rows. With a hidden change in convention, it misread ${h.wrongRows} of ${h.expectedRows} dates. Holding ambiguous dates reduced those errors to ${hh.wrongRows} and sent ${hh.heldRows} rows to review. On consistent feeds this conservative setting also held ${ch.heldRows} of ${ch.expectedRows} valid rows.</div>
    <details><summary class="action">Inspect scenarios</summary>${dataTable(['Scenario','Correct / eligible','Held','Blocked feeds'],Object.entries(data.breakdown).map(([k,{mendline:x}])=>'<tr>'+[k,x.correctRows+' / '+x.expectedRows,x.heldRows,x.blocked].map(escCell).join('')+'</tr>').join(''))}</details></div>`;
  $('#saveEval').disabled=false;
}
dialog.addEventListener("close",()=>dialog.querySelector("video")?.pause());

if(location.hash==='#benchmark')bench();
if(location.hash==='#source')code();
if(location.hash==='#demo')document.querySelector('[data-act="video"]').click();
