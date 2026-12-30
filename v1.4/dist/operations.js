/* Counts only for a pilot. No input keys, file names or customer values are returned. */
(() => {
  'use strict';
  function simulate(source, approval) {
    if (typeof source !== 'string' || typeof approval !== 'string' ||
        !source.trim() || !approval.trim() || source.trim() === approval.trim())
      throw Error('Use an independently prepared reference.');
    const assessed = MendEngine.run(source, {dateOrder:'hold'});
    const pilot = MendPilot.audit(assessed,approval);
    if (!pilot.approved || !pilot.input) throw Error('An empty file cannot validate an import.');
    return {...pilot,coverage: pilot.exactMatches / pilot.approved};
  }
  function check({operation, sources}) {
    if (operation === 'pilot') return {report:simulate(...sources), csv:null};
    if (operation !== 'batch') throw Error('Unknown operation');
    const result = MendReconcile.run(sources);
    const {clean, ...report} = result;
    return {report, csv:result.status==='ready' ? MendReconcile.csv(result) : null};
  }
  const record=(result,manual,assisted)=>{
    if (result?.schema !== 'mendline.pilot/1' || !result.approved ||
        ![manual,assisted].every(x=>Number.isFinite(x)&&x>0&&x<=1440))
      throw Error('Enter both measured times in minutes.');
    return {schema:'mendline.trial/1',source:'local comparison, operator-entered minutes',
      ...Object.fromEntries(['status','approved','input','exactMatches','proposed','incorrectReleases','held','duplicates','missingKeys','blockedRows','differentFields','coverage'].map(k=>[k,result[k]])),
      manualMinutes:manual,assistedMinutes:assisted,minuteDifference:Math.round((manual-assisted)*100)/100,
      decision:result.incorrectReleases ? 'stop' : result.status==='matched' ? 'compare more independent files' : 'review'};
  };
  globalThis.MendOps=Object.freeze({check,record});
})();
