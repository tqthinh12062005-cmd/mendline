'use strict';
(() => {
const input = `InvoiceNo,InvoiceDate,StockCode,Quantity,UnitPrice,Currency
536365,2010-12-01,85123A,6,2.55,GBP
536365,2010-12-01,71053,6,3.39,GBP
536365,2010-12-01,84406B,8,2.75,GBP
536365,2010-12-01,84029G,6,3.39,GBP
536365,2010-12-01,84029E,6,3.39,GBP
536365,2010-12-01,22752,2,7.65,GBP
536365,2010-12-01,21730,6,4.25,GBP
536366,2010-12-01,22633,6,1.85,GBP
536366,2010-12-01,22632,6,1.85,GBP
536367,2010-12-01,84879,32,1.69,GBP
536367,2010-12-01,22745,6,2.10,GBP
536367,2010-12-01,22748,6,2.10,GBP
536367,2010-12-01,22749,8,3.75,GBP
536367,2010-12-01,22310,6,1.65,GBP
536367,2010-12-01,84969,6,4.25,GBP
536367,2010-12-01,22623,3,4.95,GBP
536367,2010-12-01,22622,2,9.95,GBP
536367,2010-12-01,21754,3,5.95,GBP
536367,2010-12-01,21755,3,5.95,GBP
536367,2010-12-01,21777,4,7.95,GBP
536367,2010-12-01,48187,4,7.95,GBP
536368,2010-12-01,22960,6,4.25,GBP
536368,2010-12-01,22913,3,4.95,GBP
536368,2010-12-01,22912,3,4.95,GBP
536368,2010-12-01,22914,3,4.95,GBP
536369,2010-12-01,21756,3,5.95,GBP
`;
const report = document.getElementById('retailResult');
document.getElementById('retail13').onclick = () => {
  try {
    const r=MendEngine.run(input);
    const want=input.trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
    const sums={};
    for(const [id,,,q,p] of r.clean)sums[id]=(sums[id]||0)+Number(q)*Number(p.replace('.',''));
    const valid=r.verified&&MendEngine.verify(r)&&r.clean.length===26&&JSON.stringify(r.clean)===JSON.stringify(want)&&
      JSON.stringify(sums)===JSON.stringify({'536365':13912,'536366':2220,'536367':27873,'536368':7005,'536369':1785});
    report.textContent=valid?'26 / 26 rows preserved · 5 / 5 totals agree · GBP '+(Object.values(sums).reduce((a,b)=>a+b,0)/100).toFixed(2):'Review needed. At least one expected value differs.';
  }catch{report.textContent='Unable to verify the extract. Run node benchmark/retail.cjs in the source ZIP.'}
};
const inputs=['volume13','before13','after13','rate13'].map(id=>document.getElementById(id));
const result=document.getElementById('impact13'),initial=result.textContent;
for(const el of inputs)el.oninput=()=>{
  if(inputs.some(x=>!x.value||!x.validity.valid)){result.textContent=initial;return}
  const [v,m,a,c]=inputs.map(x=>x.valueAsNumber),h=v*(m-a)/60;
  result.textContent='Your scenario · '+Math.abs(h).toLocaleString('en-US',{maximumFractionDigits:2})+' hours '+(h>=0?'saved':'added')+' per month · '+Math.abs(h*c).toLocaleString('en-US',{style:'currency',currency:'USD'})+(h>=0?' potential labor savings':' additional labor cost')+' before other costs.';
};
})();
