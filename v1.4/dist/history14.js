/* Adapted subsets, CC BY 4.0. D. Chen (2012), UCI Online Retail II, and
   Iowa Department of Revenue (2012–15, 2017). See docs/EXTERNAL.md. */
(()=>{
 'use strict';
 const uk="StockCode,Price,InvoiceDate,Invoice,Quantity,Currency\n85048,6.95,2009-12-01,489434,12,GBP\n79323P,6.75,2009-12-01,489434,12,GBP\n79323W,6.75,2009-12-01,489434,12,GBP\n22041,2.10,2009-12-01,489434,48,GBP\n21232,1.25,2009-12-01,489434,24,GBP\n22064,1.65,2009-12-01,489434,24,GBP\n21871,1.25,2009-12-01,489434,24,GBP\n21523,5.95,2009-12-01,489434,10,GBP\n22350,2.55,2009-12-01,489435,12,GBP\n22349,3.75,2009-12-01,489435,12,GBP\n22195,1.65,2009-12-01,489435,24,GBP\n22353,2.55,2009-12-01,489435,12,GBP\n48173C,5.95,2009-12-01,489436,10,GBP\n21755,5.45,2009-12-01,489436,18,GBP\n21754,5.95,2009-12-01,489436,3,GBP\n84879,1.69,2009-12-01,489436,16,GBP\n22119,6.95,2009-12-01,489436,3,GBP\n22142,1.45,2009-12-01,489436,12,GBP\n22296,1.65,2009-12-01,489436,12,GBP\n22295,1.65,2009-12-01,489436,12,GBP\n22109,3.39,2009-12-01,489436,16,GBP\n22107,3.75,2009-12-01,489436,4,GBP\n22194,8.50,2009-12-01,489436,2,GBP\n35004B,4.65,2009-12-01,489436,12,GBP\n82582,2.10,2009-12-01,489436,12,GBP\n21181,2.10,2009-12-01,489436,12,GBP\n21756,5.95,2009-12-01,489436,3,GBP\n21333,2.95,2009-12-01,489436,6,GBP\n84596F,1.25,2009-12-01,489436,8,GBP\n84596L,1.25,2009-12-01,489436,8,GBP\n22111,4.25,2009-12-01,489436,24,GBP\n22143,2.10,2009-12-01,489437,6,GBP\n22145,2.10,2009-12-01,489437,6,GBP\n22130,0.85,2009-12-01,489437,12,GBP\n21364,6.75,2009-12-01,489437,2,GBP\n21360,9.95,2009-12-01,489437,1,GBP\n21351,6.75,2009-12-01,489437,2,GBP\n21352,6.75,2009-12-01,489437,2,GBP\n35400,8.95,2009-12-01,489437,2,GBP\n20695,4.25,2009-12-01,489437,3,GBP\n37370,1.25,2009-12-01,489437,12,GBP\n10002,0.85,2009-12-01,489437,12,GBP\n84507B,2.55,2009-12-01,489437,6,GBP\n20703,4.25,2009-12-01,489437,3,GBP\n21987,0.65,2009-12-01,489437,12,GBP\n21989,0.85,2009-12-01,489437,12,GBP\n84970S,0.85,2009-12-01,489437,12,GBP\n20971,1.25,2009-12-01,489437,12,GBP\n22271,2.95,2009-12-01,489437,6,GBP\n22272,2.95,2009-12-01,489437,6,GBP\n22274,2.95,2009-12-01,489437,6,GBP\n21912,3.75,2009-12-01,489437,4,GBP\n22111,4.95,2009-12-01,489437,3,GBP\n22112,4.95,2009-12-01,489437,3,GBP\n21329,0.98,2009-12-01,489438,28,GBP\n21252,1.69,2009-12-01,489438,30,GBP\n21100,1.15,2009-12-01,489438,30,GBP\n21033,2.00,2009-12-01,489438,30,GBP\n20711,1.30,2009-12-01,489438,60,GBP\n21410,2.50,2009-12-01,489438,32,GBP\n21411,2.50,2009-12-01,489438,32,GBP\n84031A,3.00,2009-12-01,489438,56,GBP\n84031B,3.00,2009-12-01,489438,56,GBP\n84032A,1.90,2009-12-01,489438,60,GBP\n84032B,1.90,2009-12-01,489438,56,GBP\n84519A,2.15,2009-12-01,489438,56,GBP\n84519B,2.40,2009-12-01,489438,60,GBP\n85132A,6.38,2009-12-01,489438,60,GBP\n85132C,6.40,2009-12-01,489438,60,GBP\n85183A,2.40,2009-12-01,489438,60,GBP\n85183B,2.40,2009-12-01,489438,60,GBP\n22065,1.45,2009-12-01,489439,12,GBP\n22138,4.95,2009-12-01,489439,9,GBP\n22139,4.95,2009-12-01,489439,9,GBP\n22352,2.55,2009-12-01,489439,12,GBP\n85014A,5.95,2009-12-01,489439,3,GBP\n85014B,5.95,2009-12-01,489439,3,GBP\n16161P,0.42,2009-12-01,489439,25,GBP\n16169N,0.42,2009-12-01,489439,25,GBP\n21491,1.95,2009-12-01,489439,6,GBP\n22333,1.65,2009-12-01,489439,8,GBP\n85216,0.65,2009-12-01,489439,12,GBP\n21493,0.85,2009-12-01,489439,12,GBP\n22130,0.85,2009-12-01,489439,24,GBP\n22064,1.65,2009-12-01,489439,12,GBP\n21731,1.65,2009-12-01,489439,24,GBP\n85232B,4.95,2009-12-01,489439,6,GBP\n84691,0.85,2009-12-01,489439,12,GBP\n20749,7.95,2009-12-01,489439,2,GBP\nPOST,18.00,2009-12-01,489439,3,GBP\n22350,2.55,2009-12-01,489440,8,GBP\n22349,3.75,2009-12-01,489440,8,GBP\n22321,0.72,2009-12-01,489441,12,GBP\n22138,4.25,2009-12-01,489441,6,GBP\n84029E,2.95,2009-12-01,489441,36,GBP\n22111,4.25,2009-12-01,489441,48,GBP\n";
 const us="Invoice/Item Number,Date,Item Number,Bottles Sold,State Bottle Cost,State Bottle Retail,Sale (Dollars)\nS08102400013,2012-10-03,35916,24,3.31,4.96,119.04\nINV-04183000098,2017-04-05,43991,1,6.96,10.44,125.28\nS04167100031,2012-02-20,35316,12,3.37,5.05,60.60\nS11597500006,2013-04-11,36903,48,1.13,1.70,81.60\nINV-02904200001,2017-01-25,11776,1,5.23,7.85,94.20\nINV-02566000014,2017-01-05,36971,1,14.00,21.00,119.88\nS11087500015,2013-03-13,15626,3,13.90,20.85,62.55\nS22496800024,2014-11-20,77740,3,8.25,12.38,37.14\nS28743300016,2015-10-28,10552,2,5.94,8.91,17.82\n";
 function replay(){
   const result=MendEngine.run(uk);
   const expected=uk.trimEnd().split('\n').slice(1).map(row=>{
     const [sku,price,date,id,n,currency]=row.split(',');
     return [id,date,sku,n,price,currency];
   });
   if(!result.verified||!MendEngine.verify(result)||JSON.stringify(result.clean)!==JSON.stringify(expected)) throw Error();
   const rows=us.trimEnd().split('\n').slice(1).map(row=>{
     const [id,date,sku,n,cost,retail,sale]=row.split(',');
     function project(prices){
       const csv='Order ID,Order date,SKU,Quantity,Unit price,Unit price alt,Currency\n'+[id,date,sku,n,...prices,'USD'].join(',')+'\n';
       if(MendEngine.run(csv).status!=='blocked')throw Error();
       const plan=MendEngine.run(csv,{controlTotal:'USD '+sale});
       if(!plan.comparison?.available)throw Error();
       const release=plan.status==='ready';
       if(release&&(!MendEngine.verify(plan)||plan.clean[0][4]!==retail))throw Error();
       if(!release&&plan.clean.length)throw Error();
       return {release,totals:plan.comparison.candidates.map(x=>x.total)};
     }
     const f=project([cost,retail]),r=project([retail,cost]);
     if(f.release!==r.release||f.totals[0]!==r.totals[1]||f.totals[1]!==r.totals[0])throw Error();
     return [id,...f.totals,sale,f.release?'Retail matches':'Hold'];
   });
   return {uk:result.clean.length,rows,matched:rows.filter(a=>a[4]==='Retail matches').length};
 }
 if(typeof module==='object'&&module.exports){module.exports={replay,uk,us};return}
 const go=document.getElementById('historicRun'),status=document.getElementById('historicStatus');
 go.onclick=()=>{
  const tbody=document.getElementById('historicBody'),view=document.getElementById('historicResults');
  tbody.replaceChildren();view.hidden=true;
  try{
   const {uk,rows,matched}=replay();
   for(const row of rows){
    const tr=document.createElement('tr');
    for(const v of row){const cell=document.createElement('td');cell.textContent=v;tr.append(cell)}
    tbody.append(tr);
   }
   status.textContent=uk+' UK lines preserved. Iowa · '+matched+' matched retail and '+(rows.length-matched)+' were held. Reversing the prices produced the same decisions.';
   view.hidden=false;
  }catch{status.textContent='The replay did not match its controls. No result certified.'}
 };
})();
