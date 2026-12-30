'use strict';
// This replay uses the same local runner and sample as the order workspace.
// Expectations are independent of the model scores and selected plan.
(function () {
  const scenarios = [
    {subtotal:'773.51', column:null, label:'One cent over'},
    {subtotal:'773.50', column:5, label:'Supplier subtotal'},
    {subtotal:'975.00', column:6, label:'Alternative subtotal'},
    {subtotal:'773.50', column:5, label:'Transient model failure', retry:true}
  ];
  function check(report, spec, reference) {
    const calls = tool => report.trace.filter(x => x.tool===tool).map(x => x.status).join(',');
    if (calls('model.infer') !== (spec.retry ? 'retry,ok' : 'ok')) throw Error('Unexpected model call sequence');
    if (report.rows.length!==10 || !report.comparison?.available ||
        report.comparison.difference!=='201.50') throw Error('Unexpected input or price candidates');
    if (spec.column===null) {
      if (calls('subtotal.match')!=='blocked' || report.verified || report.clean.length ||
          report.comparison.selected!==null) throw Error('The unmatched amount must block release');
      return 'Blocked · no clean rows';
    }
    if (!report.verified || calls('plan.recheck')!=='ok' || calls('release.verify')!=='ok' ||
        report.comparison.selected!==spec.column-1 || report.mapping.unit_price!==spec.column-1 ||
        report.clean.length!==10 || report.quarantine.length || report.duplicates.length)
      throw Error('Replanning or verification failed');
    let cents=0n;
    for(const [i,row] of report.clean.entries()) {
      const expected=['BR-'+(100+i),'2026-12-19','MUG-'+(809+i),String(i+2),spec.column===5?'11.90':'15.00','USD'];
      if(JSON.stringify(row)!==JSON.stringify(expected)) throw Error('Unexpected data on order '+(i+1));
      cents+=BigInt(row[3])*BigInt(row[4].replace('.',''));
    }
    if (cents!==BigInt(spec.subtotal.replace('.',''))) throw Error('Recomputed subtotal disagrees');
    if (spec.retry && JSON.stringify(report.clean)!==JSON.stringify(reference)) throw Error('Retry changed the output');
    return spec.retry ? 'One retry · identical rows' : 'Column '+(report.mapping.unit_price+1)+' · 10 verified rows';
  }
  async function replay(execute,show) {
    const text=MendSamples.find(x=>x.name==='birch_prices.csv').text;
    const log=[];
    let reference;
    for (const spec of scenarios) {
      const options={controlTotal:'USD '+spec.subtotal,injectFault:!!spec.retry};
      const report=await execute({text,options});
      const decision=check(report,spec,reference);
      if (spec.column===5 && !spec.retry) reference=report.clean;
      const entry={...spec,decision,mode:report.mode,elapsedMs:report.elapsed,trace:report.trace,
        comparison:report.comparison,verified:report.verified,clean:report.clean};
      log.push(entry);
      show(entry);
    }
    // Verify two changed inputs and a separate shadow batch with an independent answer key.
    const wide=MendSamples.find(x=>x.name==='birch_warehouse.csv').text;
    const mixed=MendSamples.find(x=>x.name==='mixed_dates.csv').text;
    const extra=(report,scope,label,decision,details={})=>{
      const entry={scope,label,decision,mode:report.mode,elapsedMs:report.elapsed,trace:report.trace,
        verified:report.verified,...details};
      log.push(entry);
      show(entry);
    };
    const warehouse=await execute({text:wide,options:{controlTotal:'USD 773.50'}});
    check(warehouse,scenarios[1],reference);
    if(JSON.stringify(warehouse.comparison.metadataColumns)!=='[7]' ||
       JSON.stringify(warehouse.clean)!==JSON.stringify(reference)) throw Error('Metadata changed the order');
    extra(warehouse,'8 columns','Warehouse added','Same 10 verified rows',
      {input:wide,comparison:warehouse.comparison,clean:warehouse.clean});
    const dates=await execute({text:mixed,options:{}});
    if(!dates.verified || dates.dateOrder!=='hold' || dates.quarantine.length!==1 ||
       dates.quarantine[0].line!==3 || !dates.quarantine[0].reasons.some(x=>/Ambiguous date/.test(x)) ||
       JSON.stringify(dates.clean.map(row=>row[1]))!=='["2026-07-13","2026-07-05"]')
      throw Error('The ambiguous date was not isolated');
    extra(dates,'07/03/2026','Date order changes','1 date held · 2 cleared',
      {input:mixed,held:dates.quarantine,clean:dates.clean});
    const shadow=await execute({text:MendShadowSample.input,options:{}});
    const audit=MendPilot.audit(shadow,MendShadowSample.approved);
    if(audit.status!=='stop' || audit.exactMatches!==2 || audit.incorrectReleases!==1 ||
      audit.differentFields.unit_price!==1 || audit.held!==1 || audit.duplicates!==1)
      throw Error('Expected a price mismatch against approved orders');
    extra(shadow,'Shadow run','Approved orders','Stopped · 1 wrong price',
      {fixture:MendShadowSample,audit});
    return {sample:'birch_prices.csv',synthetic:true,input:text,checks:log};
  }
  if (typeof module!=='undefined' && module.exports) {module.exports={replay,check};return;}
  const byId=id=>document.getElementById(id);
  const button=byId('runReplay'),download=byId('saveReplay'),status=byId('replayStatus'),output=byId('replayOutput');
  let evidence;
  button.addEventListener('click', async ()=>{
    const controller=new AbortController();
    button.disabled=true; download.hidden=true; output.replaceChildren();
    status.textContent='Checking the sample on this device…';
    try {
      evidence=await replay(input=>MendRunner(input, controller.signal), entry=>{
        const line=document.createElement('details');
        const summary=document.createElement('summary');
        for (const label of [entry.scope||'USD '+entry.subtotal, entry.label, entry.decision]){
          const item=document.createElement('span');
          item.textContent=label;
          summary.append(item);
        }
        const trace=document.createElement('pre');
        trace.textContent=[entry.mode+' · '+entry.elapsedMs.toFixed(1)+' ms',
          ...entry.trace.map(s=>s.tool+'  ['+s.status+']  '+s.detail)].join('\n');
        if(entry.audit) trace.textContent+='\n\nIndependent check · proposed price USD 9.60, approved USD 6.90. No ERP write.\n'+JSON.stringify(entry.audit,null,2);
        if(entry.held) trace.textContent+='\n\nMX-2 has two possible readings. Ask for YYYY-MM-DD.';
        line.append(summary,trace); output.append(line);
      });
      status.textContent='7 checks passed. Select a result to inspect its trace.';
      download.hidden=false;
    } catch(e) { status.textContent='Replay stopped. '+e.message; }
    finally {button.disabled=false; button.textContent='Run 7 checks again';}
  });
  download.addEventListener('click',()=>{
    if(!evidence || download.hidden) return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(evidence,null,2)],{type:'application/json'}));
    a.download='Mendline-replay.json'; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  });
})();
