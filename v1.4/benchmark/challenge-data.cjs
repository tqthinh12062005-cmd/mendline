'use strict';
// Fixed in advance of evaluating this challenge. This module deliberately imports
// no project logic. Keys A–F label the true fields *only for the independent scorer*.
// H is a site code, S a shipment date, T a line total and N a free-text note.
// P, Q, K and J stand for alternative prices, counts, item IDs and dates.
// In the last four layouts we require a full hold in the absence of a contract.
const layouts = [
  ['Webshop',  'A:Order ID|B:Order Date|C:SKU|D:Qty|E:Unit Price|F:Currency|H:Ship node'],
  ['Parts',    'C:Item Code|D:Quantity|E:Unit Price|F:Currency|A:Order No.|B:Order Date ISO|N:Internal comment'],
  ['Portal',   'A:Online Order Number|H:Branch|B:Order date|D:Qty|C:SKU|F:Currency|E:Unit price'],
  ['Textiles', 'H:Location|B:Order Date|A:Order ID|C:Vendor SKU|F:Currency|E:Unit price|D:Quantity'],
  ['Bodega',   'E:Unit Price|F:Currency|T:Line total|C:SKU|D:Order Qty|B:Order date|A:Order ID'],
  ['Audio',    'A:Order ID|B:Order date|D:Quantity|C:SKU|E:Unit price USD|F:Currency|N:Memo'],
  ['Gifts',    'D:Quantity|A:Order ID|B:Order date|E:Unit price|C:SKU|F:Currency ISO Code|H:Warehouse'],
  ['Coldroom', 'H:Bin|A:Sales Order No|C:SKU No|D:Qty Ordered|E:Unit Price|F:Currency|B:Order Date'],
  ['Market',   'A:channelOrderId|B:orderCreatedDate|C:itemSku|D:qty|E:unitPrice|F:currencyCode|S:shipByDate'],
  ['Nightly',  'B:ordered_at_utc|D:quantity_ordered|C:product_sku|A:order_id_ext|E:unit_price|F:currency|H:store'],
  ['Supplier', 'A:PO reference|C:Product code|D:Ordered units|N:Notes|B:PO date|E:Price per unit|F:ISO currency'],
  ['EDI',      'A:Cust PO #|B:Document dt|H:Site|C:Part #|D:Ord QTY|E:Unit Pr.|F:Curr.'],
  ['Print',    'C:Article number|B:Date placed|A:Web order ref|F:Tender currency|E:Sale price per item|D:Count|T:Extended value'],
  ['Hardware', 'T:Net line amount|A:Sales document|C:Material|B:Document date|D:Sales quantity|E:Price per piece|F:Document currency'],
  ['Warehouse','A:Orig Doc|S:Load date|B:Entered|C:Article|D:Eaches|E:EA rate|F:Foreign ccy|H:Depot'],
  ['VN shop',  'B:Ngày tạo đơn|A:Số đơn hàng|C:Mã sản phẩm|D:SL đặt|E:Đơn giá|F:Loại tiền|N:Ghi chú'],
  ['ES shop',  'A:Nº de pedido|C:Código de artículo|D:Unidades|E:Precio por unidad|B:Fecha de compra|F:Divisa'],
  ['DE shop',  'F:Währung|A:Auftragsnummer|B:Auftragsdatum|C:Artikel-Nr.|D:Bestellmenge|E:Preis je Stück'],
  ['FR shop',  'A:Réf commande|B:Date de commande|D:Quantité|C:Réf produit|E:Prix unitaire|F:Devise'],
  ['PL shop',  'C:Kod towaru|D:Ilość|A:Numer zamówienia|B:Data zakupu|F:Waluta|E:Cena jednostkowa'],
  ['Two prices','A:Order ID|B:Order date|C:SKU|D:Quantity|E:Unit price A|P:Unit price B|F:Currency'],
  ['Two counts','B:Order date|A:Order ID|C:SKU|Q:Qty East|D:Qty West|E:Unit price|F:Currency'],
  ['Two SKUs', 'K:SKU A|A:Order ID|B:Order date|C:SKU B|D:Quantity|E:Unit price|F:Currency'],
  ['Two dates','A:Order ID|B:Order date 1|C:SKU|D:Quantity|E:Unit price|F:Currency|J:Order date 2']
];
const parts = ['CAP-20','WASH-32','KIT-9','RD-301','BAR-7','NUT-13','BOX-41','QR-28','CLIP-20','W-12','Q-34','XR-89'];
const sites = ['BOS','SEA','MIA','ATL'];
const units = [5,3,6,12,20,4,1,2,10,8,14,2];
const cents = [1156,734,2190,685,210,901,12921,1804,415,1825,623,1095];
const money = n => Math.floor(n/100) + '.' + String(n%100).padStart(2,'0');
const iso = day => '2026-12-' + String(day).padStart(2,'0');
const quote = value => /[",\r\n]/.test(value) ? '"' + value.replaceAll('"','""') + '"' : value;
function fixture([label,spec],i) {
  const columns = spec.split('|').map(c=>c.split(':'));
  const rows = [];
  const expected = [];
  const currency = label === 'Audio' ? 'USD' : ['USD','EUR','GBP','CAD'][i%4];
  for(let k=0;k<12;k++){
    const j = (5*k + i)%12;
    const qty = units[j], price = cents[j]+i*9;
    const values = {
      A:'SO-'+(100000+100*i+Math.floor(k/2)), B:iso(k+1), C:parts[j], D:String(qty), E:money(price), F:currency,
      H:sites[(i+k)%4], S:iso(k+13), T:money(qty*price), N:k%3 ? 'Net 30' : 'Dock 4, morning',
      P:money(price+67), Q:String(qty+1), K:'PART-'+(200+i*12+j), J:iso(k+3)
    };
    rows.push(columns.map(([key])=>values[key]));
    if(i<20) expected.push([values.A,values.B,values.C,values.D,values.E,values.F]);
  }
  const headers = columns.map(([,name])=>name);
  const csv = [headers,...rows].map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
  return {label,headers,csv,expected,mustHold:i>=20};
}
module.exports = layouts.map(fixture);
