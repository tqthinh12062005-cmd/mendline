'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
require('../dist/mapper.js');
require('../dist/engine.js');
const G = require('../dist/guard.js');
const E = globalThis.MendEngine;
const {clean,reference,subtotal} = G.sample;
const header = 'Order ID;Order date;SKU;Quantity;Unit price;Currency';
const pack = 'O-102;2026-12-13;B-04;2;1250;USD';
const original = header+'\n'+pack;
const pins = Object.fromEntries(E.fields.map((name,i)=>[name,i]));
const dual = csv => G.run(csv, reference, subtotal);
function held(r) {
  assert.equal(r.status,'blocked');
  assert.deepEqual(r.clean,[]);
  assert.ok(r.unitIssue);
  assert.ok(!r.verified);
  assert.throws(()=>E.verify(r),/Release blocked/);
}

for (const [target, labels] of [
  ['Unit price', ['Unit price per 100','Price per100pcs','price/100','unitPricePer100',
    'USD / 100 kg','Unit price / crate','Unit price per ream','Unit price (sleeves)',
    'Unit price per 12 EA','Unit Price ×12','Price per dozen','Price ‰','Đơn giá / 100 cái',
    'Precio por 100 unidades','Prix par boîte','Preis je Karton','Unit price (centavos)']],
  ['Quantity', ['Quantity (cartons)','Quantity [cases]','Qty cartons','QtyCtn','Quantity packed',
    'Qty x12','Số lượng (thùng)','Quantité en colis','Cantidad cajas','Menge (Kartons)',
    'Quantity (sachets)','Quantity / sleeve','Quantity kg','Qty (箱)']],
  ['Order date',['Order cancellation date','Cancellation date','OrderCancelDate','Ngày hủy đơn hàng']]
]) {
  test(target+' qualifiers are held before row repair, including pinned sources',()=>{
    for(const label of labels) {
      const csv=original.replace(target,label);
      for(const mapping of [undefined,pins]) {
        const r=E.run(csv,{mapping});
        held(r);
        assert.equal(r.trace.at(-1).status,'blocked',label);
        assert.deepEqual(r.issues,[r.unitIssue]);
      }
    }
  });
}

test('A correct total and exact approved numbers cannot establish a package size or event',()=>{
  for (const [field,replacement,reason] of [
    ['Quantity','Quantity (cartons)',/^Quantity basis unclear/],
    ['Order date','Order cancellation date',/^Order date basis unclear/],
    ['Unit price,','Unit price per 100,',/^Price basis unclear/],
    ['Unit price alt','Unit price alt per 100',/^Price basis unclear/]
  ]) {
    const csv = clean.replace(field,replacement);
    const report = E.run(csv,{controlTotal:subtotal});
    held(report);
    assert.equal(report.comparison.available,false);
    const r=dual(csv);
    assert.equal(r.status,'blocked');
    assert.match(r.reason,reason);
    assert.equal(r.reason,r.unitIssue);
    assert.equal(r.clean.length,0);
    assert.equal(r.subtotalMatched,false);
    assert.throws(()=>G.csv(r));
  }
});

const append = (csv,name,value) => csv.trim().split('\n').map((l,i)=>l+(l.includes(';')?';':',')+(i?value:name)).join('\n');
test('Inspect separate unit declarations, including blanks or mismatched columns',()=>{
  for (const [heading,value] of [
    ['UOM','CS'],['UoM',''],['Unit of measurement','BOX'],['Order unit','PACK'],
    ['Quantity units','CTN'],['Unit','EA%'],['ĐVT','Thùng'],['Price basis','100'],
    ['Price Unit','100'],['Price per','24'],['Price multiplier','12'],['Pricing UOM','kg']
  ]) {
    const csv=append(original,heading,value);
    held(E.run(csv,{mapping:pins}));
    const g=dual(append(clean,heading,value));
    assert.equal(g.status,'blocked',heading);
    assert.throws(()=>G.csv(g));
  }
  held(E.run(append(append(original,'UOM','EA'),'Unit code','BOX')));
});

test('Do not stop checking the UOM after the first 128 source records',()=>{
  const csv=[header+';UOM',...Array.from({length:129},(_,i)=>pack.replace('O-102','O-'+i)+(i===128?';BOX':';EA'))].join('\n');
  held(E.run(csv));
  assert.equal(E.run(csv.replace(/BOX$/,'EA')).clean.length,129);
});

test('Each-unit inputs remain valid, including explicit declarations in both paths',()=>{
  for (const [type,unit] of [['UOM','EA'],['UoM','pcs'],['ĐVT','cái'],['Price basis','1.00']]) {
    // A valid price basis is numeric and may itself compete for the price
    // field. It still needs a source pin if the model sees a tie.
    const ordinary = E.run(append(original,type,unit),type==='Price basis'?{mapping:pins}:{});
    assert.equal(ordinary.clean[0][4],'1250.00');
    assert.ok(E.verify(ordinary));
    const r=dual(append(clean,type,unit));
    assert.equal(r.status,'ready',type);
    assert.equal(r.matched,10);
  }
  const each=original.replace('Quantity','Quantity (pcs)').replace('Unit price','Price per piece');
  assert.equal(E.run(each,{mapping:pins}).clean[0][3],'2');
});

test('Release verifier reconstructs unit constraints from original columns and every UOM row',()=>{
  const copy = r=>JSON.parse(JSON.stringify(r));
  const a=E.run(original);
  const b=E.run(append(clean,'UOM','EA'),{controlTotal:subtotal});
  assert.ok(E.verify(copy(a)) && E.verify(copy(b)));
  for (const [r,index,label] of [[a,4,'Unit price per 100'], [a,1,'Order cancellation date'],
      [b,3,'Quantity (cartons)'],[b,5,'Alternative price per pack']]) {
    const edited=copy(r);
    edited.headers[index]=label;
    assert.throws(()=>E.verify(edited),/Release blocked/);
  }
  const edited=copy(b);
  edited.rows.at(-1)[7]='CASE';
  assert.throws(()=>E.verify(edited),/Release blocked/);
});

test('Exact regression CSVs produce no output directory in ordinary, strict, pinned and approval CLI modes',t=>{
  const cwd=join(__dirname,'..');
  const dir=fs.mkdtempSync(join(tmpdir(),'mendline-unit-test-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  for(const args of [
    ...[[],['--strict'],['--map','unit_price=5']].map(flags=>['cli/mendline.cjs','samples/price-per-100.csv',...flags]),
    ['cli/guard.cjs','samples/guard-cartons.csv','samples/guard-reference.csv','--subtotal',subtotal]
  ]) {
    const out=join(dir,'must-not-write');
    const run=spawnSync(process.execPath,[...args,'--out',out],{cwd,encoding:'utf8'});
    assert.equal(run.status,3,run.stdout+run.stderr);
    assert.match(run.stdout+run.stderr,/basis unclear/);
    assert.equal(fs.existsSync(out),false);
  }
});
