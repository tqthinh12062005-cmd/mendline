// Markup helpers keep imported text separate from the UI vocabulary.
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n).toLocaleString('en-US');
const icons={
  shield:'M12 3l8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6z M8.5 12l2.4 2.5L16 9',
  download:'M12 3v12m-5-5 5 5 5-5 M4 15v4q0 1 1 1h14q1 0 1-1v-4',
  upload:'M12 16V4m-5 5 5-5 5 5 M4 15v4q0 1 1 1h14q1 0 1-1v-4',
  code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  chevron:'M6 9l6 6 6-6',next:'M9 6l6 6-6 6',prev:'M15 6l-6 6 6 6',
  check:'M5 12l4 4 10-10',ready:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  review:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6m0 3v.1',
  duplicates:'M10 9h9q2 0 2 2v8q0 2-2 2h-8q-2 0-2-2v-8q0-2 1-2M15 6V5q0-2-2-2H5Q3 3 3 5v8q0 2 2 2h1',
  csv:'M6 2h8l5 5v13q0 2-2 2H6q-2 0-2-2V4q0-2 2-2zM14 2v6h5M8 12h7m-7 4h7m-4-4v4',
  table:'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1M3 10h18M10 10v10',
  refresh:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  bolt:'M14 2L4 14h7l-1 8 10-12h-7z',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0m-2 5 5 5',
  close:'M5 5l14 14M19 5L5 19',
  route:'M3 5h3a6 6 0 0 1 6 6v2a6 6 0 0 0 6 6h3M3 19h3a6 6 0 0 0 6-6v-2a6 6 0 0 1 6-6h3',
  trace:'M2 12h5l3-8 4 16 3-8h5',
  adjust:'M3 7h4m4 0h10m-18 10h9m4 0h5M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  layers:'M12 3l10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  book:'M12 6Q9 3 2 4v15q6-1 10 2 4-3 10-2V4q-7-1-10 2v15',
  beaker:'M8 3h8m-6 0v7L4 19q-.5 2 2 2h12q2 0 2-2l-6-9V3M8 14h8',
  save:'M3 4h14l4 4v13H3zM8 4v6h8V4M7 21v-7h10v7'
};
function icon(key,size=18){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[key]+'"/></svg>'}
document.querySelectorAll('[data-icon]').forEach(e=>e.outerHTML=icon(e.dataset.icon));
function btn(act,label,symbol='',cls='outline',other=''){
  return `<button class="${cls}" data-act="${act}" ${other}>${symbol?icon(symbol):''}${label}</button>`;
}
const groupKeys=['ready','review','duplicates'];
const groupNames=['Ready','Needs review','Duplicates'];
const names=['Order ID','Order date','SKU','Quantity','Unit price','Currency'];
function flowDrawing(counts) {
  // A topology view. Each branch represents a disposition, not its magnitude.
  let paths='',dots='';
  for(let i=0;i<49;i++){
    const t=i/48,y=(t-.5)*124, bend=17*Math.sin(6.28*t);
    const d=`M-6 ${105+y} C105 ${105+y+bend} 118 ${105-y*1.65} 222 ${105-y*.41} S297 ${105+y*.19} 338 105`;
    paths+=`<path d="${d}" stroke="url(#violet)" opacity="${.38+t*.5}" stroke-width="${i%4?.95:1.55}"/>`;
    if(i%7===0)dots+=`<circle r="2" fill="#e7dfff"><animateMotion path="${d}" dur="4.6s" begin="-${i*.19}s" repeatCount="indefinite"/></circle>`;
  }
  const colors=['#60e4bd','#ffc077','#aba4ff'];
  for(let k=0;k<3;k++) {
    const end=105+60*(k-1);
    for(let i=-6;i<=6;i++){
      const d=`M350 105 C455 ${105+i*4} 450 ${end-i*6} 562 ${end-i*1.1} S630 ${end+i*1.7} 710 ${end}`;
      paths+=`<path d="${d}" stroke="${colors[k]}" opacity="${counts[k]?(i===0?.98:.22):.06}" stroke-width="${i===0?1.7:1}"/>`;
      if(i===0&&counts[k])dots+=`<circle r="2.8" fill="white"><animateMotion path="${d}" begin="-${k+1.5}s" dur="3.8s" repeatCount="indefinite"/></circle>`;
    }
  }
  return `<svg aria-hidden="true" class="streams" viewBox="0 0 710 210" preserveAspectRatio="none" fill="none">
  <defs><linearGradient id="violet"><stop stop-color="#8a72ff" stop-opacity="0"/><stop offset=".4" stop-color="#9982ff"/><stop offset=".8" stop-color="#c7b6ff"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>${paths}<g class="dots">${dots}</g></svg>
  <button data-act="trace" class="core" aria-label="Inspect agent trace" title="Inspect agent trace"><svg width="46" height="46" viewBox="0 0 52 52" aria-hidden="true"><path d="M26 27L5 37l21 11 21-11z" fill="#8a7bff" stroke="#c5baff"/><path d="M26 17L5 27l21 11 21-11z" fill="#b0a3ff" stroke="#ddd4ff"/><path d="M26 6L5 16l21 11 21-11z" fill="white" stroke="white"/></svg></button>`;
}
function flow(r,source){
  const blocked=r.status==='blocked',counts=[r.clean.length,r.quarantine.length,r.duplicates.length];
  return `<div class="origin">
    <button title="Change data source" class="source" data-act="import">${icon('csv',19)}<span>${esc(source.name)}</span>${icon('chevron',16)}</button>
    <div class="volume">${fmt(r.rows.length)} <span>rows</span></div>
    <div class="verified">${blocked?icon('review')+'Mapping needed':icon('shield')+'Verified split'}<b>·</b>${source.sample?'Sample data':'Your data'}</div>
  </div>
  <div class="drawing">${flowDrawing(counts)}</div>
  <div class="routes">${blocked?btn('map','Review mapping','route','primary'):groupKeys.map((k,i)=>`<button data-act="group" data-group="${k}" class="${k}">${icon(k,19)}${groupNames[i]}<strong>${fmt(counts[i])}</strong></button>`).join('')}</div>`;
}
function escCell(value){return `<td title="${esc(value)}">${esc(value)}</td>`}
function dialogHead(t){
  return `<div class="dialogHead"><h2 id="modalTitle">${esc(t)}</h2>${btn('close','','close','icon','aria-label="Close"')}</div>`;
}
function dataTable(headers,body){
  return `<div class="scroll"><table><thead><tr>${headers.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}
