/*
 * Mendline's local seven-way column classifier. Trained on synthetic columns.
 * No network, user data persistence, external runtime or DOM dependency here.
 * To reproduce the model, see MODEL.md and train.cjs.
 */
(() => {
  'use strict';
  const model = 'Mendline / Schema-7 v1';
  const alias = {
    order_id: 'order id|ord id|order|order no|order num|order number|order key|order ref|order reference|order code|order identifier|order nbr|sales order|sales order number|purchase order|po|po no|po id|po number|po ref|id order|external order|client order id|transaction id|transaction no|txn id|txn ref|invoice id|invoice|invoice number|invoice no|invoice ref|receipt id|receipt no|confirmation id|confirmation number|booking ref|ref order|so no|so id|id commande|commande|bestellnummer|bestellnr|pedido|id pedido|numero pedido|ma don|ma don hang|so don hang',
    ordered_at: 'ordered at|ordered|order date|date|order time|order timestamp|ordered on|date ordered|date placed|placed on|placed at|placed|order dt|ord date|ord dt|order day|order created at|order created|transaction date|transaction time|txn date|txn time|invoice date|created|created on|created at|created date|creation date|purchase date|purchased on|purchased at|sale date|sales date|timestamp|date time|booking date|date commande|date achat|fecha|fecha pedido|datum|bestelldatum|ngay dat|ngay dat hang|ngay don hang|ngay mua',
    sku: 'sku|seller sku|merchant sku|stock keeping unit|item sku|product sku|sku code|sku id|sku number|stock code|stock no|stock id|stock number|stock item|product|product id|product code|product number|product ref|product no|item|item id|item no|item number|item code|item ref|item key|asin|part no|part number|part id|part code|article|article no|article code|article id|article number|catalog id|catalog code|model no|upc|barcode|ean|variant id|variant sku|ref produit|code article|artikelnummer|artikelnr|artikel|producto|codigo producto|ma san pham|ma hang',
    quantity: 'quantity|qty|qt|q ty|qnty|qnt|qty ordered|ordered qty|order qty|order quantity|quantity ordered|qty sold|qty shipped|shipped qty|sold qty|item qty|item count|quantity sold|count|cnt|units|units ordered|ordered units|units sold|unit count|number of units|num units|n units|pieces|pcs|piece count|amount units|volume units|qty pcs|quantite|qte|menge|anzahl|cantidad|cant|quantidade|so luong|sl',
    unit_price: 'unit price|unitprice|price|price unit|unit cost|unit amount|unit rate|item cost|item price|price per unit|price per item|per unit|each price|each cost|price each|price ea|unit sell price|sale price|sales price|retail price|net unit price|gross unit price|rate|cost per unit|unit value|unit net|net price|selling price|base price|list price|price per piece|amount each|cost each|price per pc|price usd|price eur|prix|prix unitaire|einzelpreis|preis|precio|precio unitario|don gia|gia ban',
    currency: 'currency|currency code|currency iso|currency iso code|currency id|code currency|currency type|price currency|order currency|unit currency|transaction currency|curr|curr code|cur|cur code|ccy|ccy code|iso currency|iso 4217|fx|fx code|money code|monetary unit|devise|wahrung|moneda|moeda|tien te|loai tien|ma tien te',
    other: 'id|no|number|reference|ref|name|line|line id|row|row id|customer|customer id|customer name|client id|account id|user id|payment id|tracking number|tracking no|shipment id|phone|postal code|zip|region|state|country|country code|city|address|tax|vat|tax rate|tax amount|sales tax|shipping|shipping cost|shipping fee|freight|handling fee|unit discount|discount|discount price|discount amount|discount rate|discount code|discount per unit|markdown|promo|coupon|coupon code|rebate|margin|amount|total amount|subtotal|order total|line total|line price|total price|net amount|gross amount|extended price|total|total cost|price total|order value|order amount|order price|price discount|discounted price|line amount|shipping price|tax price|item discount|unit rebate|order subtotal|line net|line gross|total unit price|promo price|savings|order due|dispatched at|date paid|ship timestamp|delivery timestamp|delivery time|date of birth|date shipped|order ship date|expiry date|revenue|cost|balance|fx rate|exchange rate|currency rate|shipping date|ship date|shipped at|delivery date|delivered at|due date|eta|updated at|last updated|payment date|paid at|birth date|product name|product description|description|product type|item name|item description|unit|uom|unit of measure|category|weight|stock|inventory|stock qty|available qty|status|order status|vendor|vendor id|notes|comments|email|source|channel|warehouse|batch|tag|tong tien|giam gia'
  };
  const labels = Object.freeze(Object.keys(alias));
  function normalize(header) {
    return String(header ?? '').slice(0,128).replace(/([a-z])([A-Z])/g,'$1 $2')
      .toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .replace(/đ/g,'d').replace(/#/g,' no ').replace(/[^a-z0-9]+/g,' ').trim();
  }
  function tokenize(h) {
    const key = h.replace(/ /g,'');
    const padded = '^'+key+'$';
    const grams = new Set();
    for(let i=0;i+2<padded.length;i++) grams.add(padded.slice(i,i+3));
    return {key, grams, words:new Set(h ? h.split(' ') : [])};
  }
  const bank = labels.map(label => Object.freeze(alias[label].split('|')));
  const refs = bank.map(list => list.map(tokenize));
  function dice(a,b) {
    let common=0;
    for(const v of a) if(b.has(v)) common++;
    return common * 2 / (a.size + b.size || 1);
  }
  function lexical(header) {
    const query = tokenize(normalize(header));
    const features=[];
    for(const group of refs) {
      let hit=0, grams=0, words=0;
      for(const r of group) {
        if(r.key===query.key){ hit=grams=words=1; break; }
        grams = Math.max(grams, dice(r.grams,query.grams));
        words = Math.max(words, dice(r.words,query.words));
      }
      features.push(hit,grams,words);
    }
    // Hard negatives often contain an exact target phrase plus a modifier.
    // Feed this to the classifier alongside lexical matches instead of skipping
    // those columns outright. Human overrides can still select any column.
    const decoy=/^(?:discount.*|tax.*|vat|promo.*|coupon|markdown|rebate|subtotal|total.*|extended|freight|shipping|ship|shipped|deliv.*|fulfill.*|return.*|refund.*|postage|handling|fees?|charges?|updated?|modified|expiry|expir.*|due|birth.*|dispatch.*|sent|payment|paid|arrival|arriv.*|customer|warehouse|supplier|vendor|partner|address|status|tracking|savings|balance|profit|margin)$/;
    const countShipped=/^(?:qty shipped|shipped qty)$/.test(normalize(header));
    features.push(Number(!countShipped && [...query.words].some(w=>decoy.test(w))));
    return features;
  }
  // Pattern evidence, not validation. Missing values do not dilute a profile.
  const currencies = new Set(('USD EUR JPY GBP AUD CAD CNY RMB CHF HKD NZD SGD KRW SEK NOK DKK CZK HUF PLN RON BGN RUB UAH MXN BRL CLP PEN ARS COP ZAR NGN GHS KES MAD EGP AED SAR ILS QAR TRY INR BDT PKR LKR NPR VND IDR THB TWD MYR PHP KHR LAK MMK $ € £ ¥ ₫ ₹').split(' '));
  function profile(values) {
    const p={date:0,currency:0,isoLike:0,count:0,decimal:0,money:0,digits:0,
      longNumber:0,mixed:0,orderPrefix:0,itemPrefix:0,freeText:0,percent:0};
    const seen=new Set();
    let n=0;
    for(const raw of values) {
      const v=String(raw??'').slice(0,128).trim().toUpperCase();
      if(!v || /^(?:N\/A|NULL|NONE|NAN|—|-)$/.test(v)) continue;
      n++; seen.add(v);
      p.date += /^(?:\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\b|\d{4}-\d\d-\d\dT|\d{1,2}[ -][A-Z]{3,9}[ -]\d{2,4}|[A-Z]{3,9} \d{1,2},? \d{4})/.test(v);
      p.currency += currencies.has(v);
      p.isoLike += /^[A-Z]{3}$/.test(v);
      p.count += /^\d{1,4}$/.test(v);
      p.decimal += /^[+-]?[\d, .']+[.,]\d{1,4}$/.test(v);
      p.money += /[$€£¥₫₹]|\d\s?[A-Z]{3}$|^[A-Z]{3}\s?\d+[.,]\d+$/.test(v);
      p.digits += /^\d+$/.test(v);
      p.longNumber += /^\d{5,}$/.test(v);
      p.mixed += /[A-Z]/.test(v) && /\d/.test(v);
      p.orderPrefix += /^(?:ORD(?:ER)?|PO|SO|INV|TXN|OD)[#_ /-]*\d/.test(v);
      p.itemPrefix += /^(?:SKU|PRD|ITEM|PDT|ART|PROD)[#_ /-]*[A-Z0-9]/.test(v);
      p.freeText += /[@: ]/.test(v);
      p.percent += v.includes('%');
    }
    for(const k of Object.keys(p)) p[k]/=(n||1);
    p.distinct=n>1 ? (seen.size-1)/(n-1) : 0;
    p.missing=1-n/(values.length||1);
    return p;
  }
  function vector(headerFeatures,p) { return [1,...headerFeatures,...Object.values(p)]; }
  function predict(x,W) {
    const logits = W.map(w=>w.reduce((sum,v,i)=>sum+v*x[i],0));
    const peak=Math.max(...logits);
    const exp=logits.map(z=>Math.exp(z-peak));
    const denom=exp.reduce((a,b)=>a+b,0);
    return exp.map(v=>v/denom);
  }
  const weights = [[-2.345984,0.986677,6.261566,5.271663,-1.071803,0.828637,-1.756469,-0.136008,-1.223509,-0.286385,-0.01858,-1.572795,-0.547703,-0.016014,-0.910066,0.179973,-0.058466,-1.333925,-1.617397,-0.645398,-0.883671,-0.462772,-1.07841,-0.585098,-0.256742,-0.367765,0.17435,-0.735809,-0.723855,0.760418,0.628698,1.094424,2.09983,-0.71637,-1.317666,-0.156759,0.668708,0.752769],[-1.267812,-0.541783,-0.396422,-1.158237,1.713816,4.371712,4.662675,-0.004748,-0.91167,-0.946832,-0.129833,-0.231608,-1.082123,-0.144913,0.553264,0.572336,-0.014928,-0.414793,-1.676835,-0.098454,-2.065913,0.426242,-3.191619,4.048101,0.285148,-0.263963,-0.877554,-0.379332,-1.023454,0.103018,1.004292,-0.088842,-0.388152,0.253176,0.802746,-0.225949,-0.253973,0.403803],[-0.542418,-0.155688,-0.780994,-0.19867,-0.008565,-1.540922,-0.134347,1.01653,6.044862,4.282964,-0.020608,-1.449283,-1.514146,-0.213012,-0.250982,0.038492,-0.126009,-1.173194,-1.443048,-0.28936,-1.669572,-0.168444,-0.374421,-1.40172,-0.565061,-0.417096,-1.210273,-0.784351,-1.045725,-0.566014,0.635981,2.158954,-1.296127,0.133788,-2.213645,-0.242779,-0.238923,-0.021901],[-0.697348,-0.026329,-1.409887,-1.589109,-0.11401,-1.792447,-1.420086,-0.046873,-1.264842,-1.336087,0.498555,5.589135,5.566099,-0.136369,-2.168662,-1.869191,-0.032189,-0.665164,-1.159455,-0.019291,0.494607,-0.368581,1.840521,-0.301593,-1.007605,-0.146233,1.738292,1.200189,0.161511,0.445607,-1.588193,-1.032877,-0.637291,-0.32694,0.979291,-0.296426,-0.319727,0.593377],[-1.221109,-0.011753,-0.690293,-0.730971,-0.031957,0.756872,-0.508214,-0.394447,0.236523,-0.224995,-0.18184,-0.436538,-0.506161,0.893892,6.100854,3.14271,-0.084462,0.625447,1.149879,-0.393644,-1.383897,-2.307535,-2.334491,-0.246723,-1.65312,0.281799,0.047723,2.305388,2.848507,0.349866,0.272301,-1.098804,-0.735998,-0.345604,0.771073,-0.250384,-0.751382,0.039714],[-1.55389,-0.026267,-1.115857,-1.89193,-0.177575,-0.383919,-1.444722,-0.007992,-1.210477,-0.905836,-0.006706,-0.985499,-1.000004,-0.048029,-1.809815,-0.76966,0.444416,5.694269,4.934974,-0.703195,-0.850094,0.68039,-0.207831,-0.339002,3.36756,0.886442,-0.139237,-0.645959,0.7199,-0.12419,-0.022688,-0.298487,0.653295,0.553706,-0.264395,-0.111772,-0.301883,-0.062383],[2.730092,-0.199812,-1.995202,0.194967,-0.291177,-2.379467,0.562527,-0.373448,-1.768514,-0.667794,-0.14321,-1.000996,-1.016571,-0.291105,-1.937229,-1.456882,-0.119081,-2.801948,-0.277257,2.289199,5.245342,1.957561,5.312996,-1.358451,-0.438538,0.032932,-0.043604,-0.958791,-1.022902,-0.883449,-1.001982,-0.837463,0.084425,0.365601,1.042766,1.232119,0.869085,-1.649123]]; // trained-weights
  function infer(headers,rows) {
    const scores=Object.fromEntries(labels.slice(0,-1).map(k=>[k,[]]));
    const other=[], profiles=[];
    const sample=rows.slice(0,128);
    headers.forEach((name,c)=>{
      const p=profile(sample.map(row=>row[c]));
      const probabilities=predict(vector(lexical(name),p),weights);
      labels.slice(0,-1).forEach((label,i)=>scores[label].push(probabilities[i]));
      other.push(probabilities.at(-1));
      profiles.push(p);
    });
    return {scores,other,profiles,model};
  }
  globalThis.MendMapper=Object.freeze({model,infer,labels,normalize,bank:Object.freeze(bank)});
  if(typeof module!=='undefined' && module.exports) {
    module.exports={infer,model,labels,bank,normalize,lexical,profile,vector,predict};
  }
})();
