// The same core runs in a disposable worker or directly on hosts that restrict workers.
(function(){
  function execute({text, options}) {
    const start=performance.now();
    const output=MendEngine.run(text,options);
    return {...output, elapsed:performance.now()-start};
  }
  if (typeof importScripts === 'function') {
    importScripts('mapper.js','engine.js');
    self.onmessage=({data})=>{
      try { self.postMessage({result:execute(data)}); }
      catch(e) { self.postMessage({error:e.message}); }
    };
  } else {
    globalThis.MendRunner = function (input, signal) {
      return new Promise((resolve,reject)=>{
        let worker, timer, done=false;
        function finish(error,result) {
          if(done) return;
          done=true;
          clearTimeout(timer);
          signal.removeEventListener('abort', stop);
          worker?.terminate();
          error ? reject(error) : resolve(result);
        }
        function stop(){finish(new Error('Cancelled'))}
        function fallback(){
          if(done) return;
          try{finish(null,{...execute(input), mode:'Main thread'})}
          catch(e){finish(e)}
        }
        if(signal.aborted) return stop();
        signal.addEventListener('abort',stop,{once:true});
        if(typeof location==='undefined'||location.protocol==='file:') return fallback();
        try {
          worker=new Worker('runner.js');
          timer=setTimeout(()=>finish(new Error('Worker stopped after 15 seconds. Try splitting this file.')),15000);
          worker.onmessage=({data})=>data.error?finish(new Error(data.error)):finish(null,{...data.result,mode:'Web Worker'});
          worker.onerror=(e)=>{e.preventDefault();worker.terminate();fallback()};
          worker.postMessage(input);
        } catch { fallback() }
      });
    }
  }
})();
