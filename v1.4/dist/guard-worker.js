'use strict';
importScripts('mapper.js','engine.js','guard.js');
onmessage = ({data}) => {
  const report=MendGuard.run(...data);
  const csv=report.status==='ready'?MendGuard.csv(report):null;
  const {clean,...summary}=report;
  postMessage({report:summary,csv});
};
