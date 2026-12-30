/* Controlled fixtures shared by the browser evaluation and Node benchmark. */
(() => {
'use strict';
// These controls see the headers only. The dictionary shares the classifier's
// exact, normalized aliases. Neither control can use values or fuzzy scores to
// break a tie. Only a one-to-one mapping of all required fields may pass.
function makeControls(fields, mapper) {
  const aliases = fields.map(field => {
    const label = mapper.labels.indexOf(field);
    if (label < 0) throw new Error('Missing dictionary field: ' + field);
    return new Set(mapper.bank[label].map(mapper.normalize));
  });
  function match(headers, normalized) {
    const columns = normalized ? headers.map(mapper.normalize) : headers;
    const mapping = {}, used = new Set();
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      const matches = [];
      columns.forEach((name, j) => {
        if (normalized ? aliases[i].has(name) : field === name) matches.push(j);
      });
      if (matches.length !== 1 || used.has(matches[0])) return null;
      mapping[field] = matches[0];
      used.add(matches[0]);
    }
    return mapping;
  }
  return {
    exact: headers => match(headers, false),
    dictionary: headers => match(headers, true)
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = {makeControls};
globalThis.MendEvaluation = function runEvaluation() {
const assert=(v,msg)=>{if(!v)throw new Error(msg||'Evaluation invariant failed')};
assert.equal=(a,b)=>assert(Object.is(a,b));
assert.deepEqual=(a,b,msg)=>assert(JSON.stringify(a)===JSON.stringify(b),msg);
const E=globalThis.MendEngine;
const contract=['order_id','ordered_at','sku','quantity','unit_price','currency'];
assert.deepEqual(E.fields,contract);
const vendors=[
  contract,contract,contract,
  ['Order #','Placed on','Item code','QTY','Price Each','CCY'],
  ['PO number','Purchase date','Stock code','Units sold','Unit cost','ISO currency'],
  ['Invoice ID','Invoice date','Part No','Pieces','Item Price','Curr'],
  ['Mã đơn hàng','Ngày đặt hàng','Mã hàng','Số lượng','Đơn giá','Tiền tệ'],
  ['Pedido','Fecha pedido','Código producto','Cantidad','Precio unitario','Moneda'],
  ['Bestellnummer','Bestelldatum','Artikelnummer','Menge','Einzelpreis','Währung'],
  ['Retail Order ID','Order Date Local','Stock Code ERP','Qty Export','Selling price EUR','Currency (ISO)']
];
const families=['standard','decimal-comma','date-evidence','distractors','conflicting-keys',
                'competing-prices','ambiguous-dates','mixed-dates','missing-price','invalid-cells'];
function pad(n){ return String(n).padStart(2,'0'); }
function shuffle(a,seed){
  for(let i=a.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=seed%(i+1);
    [a[i],a[j]]=[a[j],a[i]];
  }
}
function encode(headers,body,delimiter){
  const cell=v=>/[",;|\t\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v;
  return [headers,...body].map(row=>row.map(cell).join(delimiter)).join('\r\n')+'\r\n';
}
function fixture(group,vendor) {
  const headers=vendors[vendor].slice();
  const id=1+families.indexOf(group)*10+vendor;
  const delimiter=[',',';','|','\t'][Math.abs(id)%4];
  const expected={clean:[],sourceLines:[],held:[],duplicates:[]}, raw=[];
  const decoys=['Discount','Shipping date','Tax amount','Order status','Line total','Note'];
  if(group==='distractors'||group==='missing-price') headers.push(...decoys);
  if(group==='competing-prices') headers.push(headers[4]);
  const order=headers.map((_,i)=>i).filter(i=>!(group==='missing-price'&&i===4));
  shuffle(order,83293+id);
  // Construct the desired rows independently. They never pass through any
  // production parser, normalizer or mapping code until the trial begins.
  for(let r=0;r<12;r++){
    const line=r+2;
    let day=13+r, month=7, style='ISO', held=false, duplicate=false;
    if(group==='date-evidence') {
      style=vendor%2?'DMY':'MDY';
      day=r===0?21:1+(r%6);
    }
    if(group==='ambiguous-dates') {style='DMY'; day=1+r%6; held=true;}
    if(group==='mixed-dates') {
      style=r%2?'DMY':'MDY';
      if(r>=6) {day=1+r%6; held=true;}
    }
    if(group==='hidden-switch') {
      style='DMY';
      if(r===11){style='MDY'; day=3;}
    }
    const iso='2026-'+pad(month)+'-'+pad(day);
    const wireDate=style==='ISO'?iso:
      (style==='DMY'?pad(day)+'/'+pad(month):pad(month)+'/'+pad(day))+'/2026';
    const key='OR-'+(5000+id*20+r);
    const sku='BOX-'+(120+r%3);
    const qty=String(3+r), price=String(1000+vendor*13+r)+'.'+pad((r*7+3)%100);
    const goal=[key,iso,sku,qty,price,'EUR'];
    const amount=group==='decimal-comma'?'€'+price[0]+'.'+price.slice(1).replace('.',','):price;
    const row=[key,wireDate,sku,qty.padStart(3,'0'),amount,'eur'];
    if(group==='distractors'||group==='missing-price') {
      row.push('3.15','2026-11-'+pad(14+r),'1.27','on hold','2368.50','Dock "A", berth 3;\nBay | 2');
    }
    if(group==='competing-prices') row.push((55+r)+'.00');
    if(group==='conflicting-keys'){
      if(r===0||r===1) held=true;
      if(r===1) { row[0]=raw[0][0]; row[2]=raw[0][2]; }
      if(r===3) { row.splice(0,row.length,...raw[2]); duplicate=true; }
    }
    if(group==='invalid-cells'&&r<6){
      const bad=['=2+3','2026-02-29','','0','$34.99','XYZ'];
      row[r]=bad[r];
      held=true;
    }
    if(group==='competing-prices'||group==='missing-price') held=true;
    if(held) expected.held.push(line);
    else if(duplicate) expected.duplicates.push([line,line-1]);
    else {expected.clean.push(goal); expected.sourceLines.push(line);}
    raw.push(row);
  }
  return {group,vendor,expected,text:encode(order.map(c=>headers[c]),raw.map(row=>order.map(c=>row[c])),delimiter)};
}
// Successful controls pin all six positions. Engine inference still runs
// internally but cannot alter them. All three use the same downstream tools.
const controls=makeControls(contract,globalThis.MendMapper);
function controlResult(text,mapping,dateOrder){
  if(!mapping) return {status:'blocked',clean:[],sourceLines:[]};
  return E.run(text,{mapping,dateOrder});
}
function scores(){
  return {feeds:0,positiveFeeds:0,complete:0,noReleaseExpected:0,safeStops:0,
    emptyOnPositive:0,blocked:0,heldRows:0,duplicates:0,expectedRows:0,correctRows:0,
    wrongRows:0,wrongFeeds:0};
}
function measure(acc,pred,want){
  acc.feeds++;
  const stopped=pred.status==='blocked';
  if(stopped) acc.blocked++;
  else {
    assert(pred.verified&&E.verify(pred));
    acc.heldRows+=pred.quarantine.length;
    acc.duplicates+=pred.duplicates.length;
  }
  acc.expectedRows+=want.clean.length;
  const matched=new Set();
  let wrong=0;
  pred.clean.forEach((value,i)=>{
    const index=want.sourceLines.indexOf(pred.sourceLines[i]);
    if(index<0 || matched.has(index) || JSON.stringify(value)!==JSON.stringify(want.clean[index])) wrong++;
    else matched.add(index);
  });
  acc.correctRows+=matched.size;
  acc.wrongRows+=wrong;
  if(wrong) acc.wrongFeeds++;
  if(want.clean.length){
    acc.positiveFeeds++;
    if(!pred.clean.length) acc.emptyOnPositive++;
    if(!stopped && !wrong && matched.size===want.clean.length &&
       JSON.stringify(pred.quarantine.map(q=>q.line))===JSON.stringify(want.held) &&
       JSON.stringify(pred.duplicates.map(d=>[d.line,d.of]))===JSON.stringify(want.duplicates)) acc.complete++;
  } else {
    acc.noReleaseExpected++;
    if(!pred.clean.length) acc.safeStops++;
  }
}
const paired=()=>({exact:scores(),dictionary:scores(),mendline:scores()});
const summary={...paired(),retryParity:0};
const breakdown={},auto={...paired(),retryParity:0}, autoBreakdown={};
for(const group of families) {
  const local=breakdown[group]=paired(), inferred=autoBreakdown[group]=paired();
  for(let v=0;v<vendors.length;v++){
    const {text,expected}=fixture(group,v);
    const {headers}=E.parse(text);
    for(const [dateOrder,report,subset] of [[undefined,summary,local],['auto',auto,inferred]]) {
      const base=controlResult(text,controls.exact(headers),dateOrder);
      const dictionary=controlResult(text,controls.dictionary(headers),dateOrder);
      const opts=dateOrder?{dateOrder}:{};
      const full=E.run(text,opts), retry=E.run(text,{...opts,injectFault:true});
      for(const target of [subset,report]){
        measure(target.exact,base,expected);
        measure(target.dictionary,dictionary,expected);
        measure(target.mendline,full,expected);
      }
      const withoutTrace=({trace,...result})=>result;
      assert.equal(retry.trace.filter(e=>e.status==='retry'&&e.tool==='model.infer').length,1);
      assert.deepEqual(withoutTrace(retry),withoutTrace(full),group+' / vendor '+v);
      report.retryParity++;
    }
  }
}
// A separate limit probe. One internal US-style day is hidden in an otherwise
// day-first column. No header, syntax or other metadata signals this switch.
const hiddenSwitch=scores(), hiddenSwitchHold=scores(), consistentDatesHold=scores();
for(let v=0;v<vendors.length;v++){
  const f=fixture('hidden-switch',v);
  measure(hiddenSwitch,E.run(f.text,{dateOrder:'auto'}),f.expected);
  measure(hiddenSwitchHold,E.run(f.text),f.expected);
  // Counterweight: the same strict setting on an existing *consistent* feed.
  // No generator, ground-truth override or alternate normalization is used.
  const clean=fixture('date-evidence',v);
  measure(consistentDatesHold,E.run(clean.text),clean.expected);
}

return {summary, auto, hiddenSwitch, hiddenSwitchHold, consistentDatesAuto:autoBreakdown['date-evidence'].mendline, consistentDatesHold,breakdown};
};
})();
