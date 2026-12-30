'use strict';
// Each fixture differs from a valid order line by exactly one header or
// currency choice. All rows and labels are synthetic, with no supplier data.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const dist = path.resolve(process.env.MENDLINE_DIST || path.join(__dirname, '../dist'));
require(path.join(dist, 'mapper.js'));
require(path.join(dist, 'engine.js'));
const E = globalThis.MendEngine;
const headers = ['Order ID', 'Order date', 'SKU', 'Quantity', 'Unit price', 'Currency'];

function source(field, label, currency = 'USD', pinned = false) {
  const index = E.fields.indexOf(field);
  assert.ok(index >= 0, 'Unknown field in fixture');
  const row = ['O-100', '2026-11-26', 'SP-123', '25', '1250', currency];
  const text = [headers.with(index, label), row].map(values => values.join(';')).join('\n');
  return E.run(text, pinned ? { mapping: { [field]: index } } : {});
}

function expectReview(report) {
  assert.deepEqual(report.clean, [], 'A conflicting or unconfirmed source was released');
  if (report.status === 'blocked') {
    assert.ok(report.issues.length, 'A blocked mapping needs an explanation');
  } else {
    assert.equal(report.verified, true);
    assert.equal(report.quarantine.length, 1);
    assert.ok(report.quarantine[0].reasons.length, 'A held line needs an explanation');
    assert.ok(E.verify(report));
  }
}

// Symbols can stand for several currencies. Respect the explicit currency
// field when the selected symbol is compatible and never infer a conversion.
for (const [label, conflict, compatible] of [
  ['Unit price (€)', 'USD', ['EUR']],
  ['Unit price ₫', 'USD', ['VND']],
  ['Unit price (฿)', 'USD', ['THB']],
  ['Unit price (£)', 'USD', ['GBP']],
  ['Unit price (¥)', 'USD', ['JPY', 'CNY']],
  ['Unit price ($)', 'EUR', ['CAD', 'USD']]
]) {
  for (const pinned of [false, true]) {
    test(label + ' conflicts with ' + conflict + (pinned ? ' even after a column pin' : ' in auto mode'), () => {
      expectReview(source('unit_price', label, conflict, pinned));
    });
  }
  for (const currency of compatible) {
    test(label + ' accepts the matching ' + currency + ' row without rescaling', () => {
      const report = source('unit_price', label, currency);
      assert.deepEqual(report.clean, [['O-100', '2026-11-26', 'SP-123', '25', '1250.00', currency]]);
      assert.equal(report.verified, true);
      assert.ok(E.verify(report));
    });
  }
}

// A field pin says which column to read. It cannot authorize changing
// hundreds or thousands into whole units without an upstream conversion.
for (const [field, label] of [
  ['unit_price', 'unitPriceInUSDCents'],
  ['quantity', 'Quantity in thousands'],
  ['quantity', 'Qty x 1000']
]) {
  for (const pinned of [false, true]) {
    test(label + ' declares a scale' + (pinned ? ' that a pin cannot waive' : ' requiring review'), () => {
      expectReview(source(field, label, 'USD', pinned));
    });
  }
}

for (const [field, label] of [
  ['quantity', 'Shipped Qty'],
  ['quantity', 'Qty Received'],
  ['quantity', 'Quantity per pallet'],
  ['ordered_at', 'Shipment Date'],
  ['ordered_at', 'Scheduled Date'],
  ['ordered_at', 'Date received'],
  ['unit_price', 'Unit price per pack']
]) {
  test(label + ' must not be silently substituted for ' + field, () => {
    expectReview(source(field, label));
  });
}

test('Unmapped shipping, pack and currency fields do not taint canonical order columns', () => {
  const text = [
    headers.concat(['Shipping date', 'Pack size', 'Tax (€)']).join(';'),
    'O-100;2026-11-26;SP-123;25;1250;USD;2026-12-01;5;7'
  ].join('\n');
  const report = E.run(text);
  assert.deepEqual(report.clean, [['O-100', '2026-11-26', 'SP-123', '25', '1250.00', 'USD']]);
  assert.ok(E.verify(report));
});
