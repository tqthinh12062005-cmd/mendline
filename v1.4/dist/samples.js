/* Deterministic synthetic orders. No customer information. */
(function () {
  const header = 'Order Ref;Order Date;Item Code;Qty;Unit Price;Currency;Location';
  const rows = Array.from({length:120}, (_,i) => {
    const day = String(28 - i%26).padStart(2,'0');
    const sku = ['LMP','WVE','ARC','FLX','SOL','KIN','BAY'][i%7]+'-'+(210+i*13%722);
    const price = ['€48,50','€125,00','€72,90','€14,20','€89,00','€37,40'][i%6];
    return ['HB-'+(8041+i),day+'/12/2026',sku,['03','12','02','01','04','06'][i%6],price,'eur',['Porto','Berlin','Rome','Paris'][i%4]];
  });
  rows[4][3]='-2'; rows[14][1]='31/11/2026'; rows[39][4]='1,234';
  rows[59]=[...rows[8]]; rows[90]=[...rows[25]];
  rows[94]=[...rows[80]]; rows[94][3]='15';
  const ambiguous='order_id,ordered_at,sku,quantity,unit_price,currency\n'+
    Array.from({length:8},(_,i)=>['NW-'+(2300+i),'0'+(i+1)+'/12/2026','TX-'+(55+i),i+1,'24.50','USD'].join(',')).join('\n');
  const drift = 'Order ID,Order date,SKU,Quantity,Unit price,Unit price alt,Currency\n'+
    Array.from({length:10},(_,i)=>['BR-'+(100+i),'2026-12-19','MUG-'+(809+i),i+2,'11.90','15.00','USD'].join(',')).join('\n');
  globalThis.MendShadowSample=Object.freeze({
    input:"Order ID,Order date,SKU,Quantity,Unit price,Currency\nPX-101,2026-12-20,A-101,03,15,usd\nPX-102,2026-12-20,B-102,1,9.60,USD\nPX-103,03/04/2026,C-103,4,5.00,USD\nPX-104,2026-12-22,D-104,2,11.30,USD\nPX-101,2026-12-20,A-101,03,15,usd\n",
    approved:"order_id,ordered_at,sku,quantity,unit_price,currency\nPX-101,2026-12-20,A-101,3,15.00,USD\nPX-102,2026-12-20,B-102,1,6.90,USD\nPX-103,2026-04-03,C-103,4,5.00,USD\nPX-104,2026-12-22,D-104,2,11.30,USD\n"
  });
  globalThis.MendSamples=[
    {name:'harbor_orders.csv',label:'Mixed supplier data',datePolicy:'DMY',detail:'Confirmed day-first dates, European prices, repeated orders and conflicting quantities.',text:[header,...rows.map(r=>r.join(';'))].join('\n')},
    {name:'northwind_dates.csv',label:'Ambiguous dates',detail:'Choose a date order and compare the release counts.',text:ambiguous},
    {name:'birch_prices.csv',label:'Competing prices',detail:'Two similar price columns need a source decision.',text:drift},
    {name:'cedar_cents.csv',label:'Cents or dollars?',detail:'A price of 1250 cents could turn into a 100× error. Inspect the hold.',text:'Order ID,Order date,SKU,Quantity,Unit price (cents),Currency\nCD-101,2026-12-18,INK-72,2,1250,USD\nCD-102,2026-12-19,PEN-33,3,460,USD'},
    {name:'birch_warehouse.csv',label:'Two prices and a warehouse',detail:'Check the subtotal with an extra logistics column.',text:drift.split('\n').map((row,i)=>row+(i?',A1':',Warehouse')).join('\n')+'\n'},
    {name:'mixed_dates.csv',label:'A hidden date switch',detail:'The second line switches conventions. An apparent day-first pattern can be wrong.',text:'order_id,ordered_at,sku,quantity,unit_price,currency\nMX-1,13/07/2026,A-11,1,12.00,USD\nMX-2,07/03/2026,A-12,2,10.00,USD\nMX-3,2026-07-05,A-13,1,16.00,USD'}
  ];
})();
