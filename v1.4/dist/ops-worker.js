'use strict';
importScripts('mapper.js','engine.js','pilot.js','reconcile.js','operations.js');
onmessage=({data})=>{
  try { postMessage(MendOps.check(data)); }
  catch { postMessage({error:true}); }
};
