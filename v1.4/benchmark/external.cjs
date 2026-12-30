'use strict';
// Adapted historical data. See docs/EXTERNAL.md for authors, sources and licensing.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
require('../dist/mapper.js');
require('../dist/engine.js');
const engine = globalThis.MendEngine;

const read = key => fs.readFileSync(path.join(__dirname, '../samples/external-' + key + '.csv'), 'utf8');
const samples = Object.freeze({uk: read('uk'), iowa: read('iowa')});
const hashes = {
  uk: 'c79893435ead3bd68c7f2c56af5249982b9820a0dc7db9bb1e35adf146609ca1',
  iowa: 'ae0a9f1a75bbe4deabcc6d96cf83cb396580dc44e256a60f5c3832d354915ae9'
};
function fixture(text, name) {
  const normalized = text.replace(/\r\n/g, '\n');
  assert.equal(createHash('sha256').update(normalized).digest('hex'), hashes[name],
    'Unexpected change in adapted ' + name + ' fixture');
  return normalized;
}
const minor = price => {
  assert.match(price, /^\d+\.\d\d$/);
  return BigInt(price.replace('.', ''));
};
const decimal = n => (n / 100n).toString() + '.' + (n % 100n).toString().padStart(2, '0');

// Test the unassisted mapper against a known source layout. The labels never
// reach the mapper. Each invoice sum checks preservation, not price authority.
function ukReplay(csv) {
  const expected = csv.trimEnd().split('\n').slice(1).map(line => {
    const [sku, price, date, id, n, iso] = line.split(',');
    return [id, date, sku, n, price, iso];
  });
  const r = engine.run(csv);
  assert.equal(r.verified, true);
  assert.equal(engine.verify(r), true);
  assert.deepEqual(r.clean, expected);
  assert.equal(r.clean.length, 96);
  const pence = {};
  for (const [id,,, n, price, iso] of r.clean) {
    assert.equal(iso, 'GBP');
    pence[id] = (pence[id] || 0) + Number(BigInt(n) * minor(price));
  }
  assert.deepEqual(pence, {
    '489434':50530, '489435':14580, '489436':63033, '489437':31075,
    '489438':228624, '489439':42630, '489440':5040, '489441':34434
  });
  return {
    source: 'https://doi.org/10.24432/C5CG6D',
    task: 'Unassisted mapping on a reordered and normalized historical layout',
    invoiceCount: Object.keys(pence).length, lines: expected.length,
    preserved: r.clean.length, invoicePence: pence,
    totalGBP: decimal(BigInt(Object.values(pence).reduce((a,b) => a+b, 0)))
  };
}

// Each Iowa record is a separate transaction line. Keep the published sale
// amount OUT of the input columns. Give it only to subtotal selection.
function iowaCase(row, reverse = false) {
  const [id, date, sku, n, cost, retail, sold] = row;
  const candidates = reverse ? [retail,cost] : [cost,retail];
  const supplier = 'Order ID,Order date,SKU,Quantity,Unit price,Unit price alt,Currency\n' +
    [id, date, sku, n, ...candidates, 'USD'].join(',') + '\n';
  const projections = candidates.map(price => decimal(BigInt(n) * minor(price)));
  const matching = projections.reduce((indexes,p,i) => p === sold ? indexes.concat(i) : indexes, []);
  const plain = engine.run(supplier);
  assert.equal(plain.status, 'blocked');
  assert.equal(plain.clean.length, 0);
  const r = engine.run(supplier, {controlTotal: 'USD ' + sold});
  assert.equal(r.comparison.available, true);
  assert.deepEqual(r.comparison.candidates.map(c => c.total), projections);
  if (matching.length === 1) {
    const price = candidates[matching[0]];
    assert.equal(price, retail);
    assert.equal(r.status, 'ready');
    assert.equal(engine.verify(r), true);
    assert.equal(r.comparison.selected, 4 + matching[0]);
    assert.deepEqual(r.clean, [[id,date,sku,n,price,'USD']]);
  } else {
    assert.equal(matching.length, 0);
    assert.equal(r.status, 'blocked');
    assert.equal(r.comparison.selected, null);
    assert.equal(r.clean.length, 0);
  }
  return {
    line: id, saleUSD: sold, costProjectionUSD: decimal(BigInt(n)*minor(cost)),
    retailProjectionUSD: decimal(BigInt(n)*minor(retail)),
    outcome: matching.length ? 'retail matches' : 'held, neither matches'
  };
}
function iowaReplay(csv) {
  const rows = csv.trimEnd().split('\n').slice(1).map(line => line.split(','));
  assert.equal(rows.length, 9);
  const cases = rows.map(row => {
    const outcome = iowaCase(row);
    // Reverse both candidates as a control. Do not add to the sample size.
    assert.deepEqual(iowaCase(row,true), outcome);
    return outcome;
  });
  const held = cases.filter(r => r.outcome.startsWith('held')).map(r => r.line);
  assert.deepEqual(held, ['INV-04183000098','INV-02904200001','INV-02566000014']);
  return {
    catalog: [1249,1250,1251,1252,1254].map(id => 'https://data.iowa.gov/catalog/dataset/' + id),
    task: 'One published line amount vs two per-bottle prices, adapted headings',
    lines: rows.length, heldWithoutTotal: rows.length,
    retailMatches: rows.length - held.length, heldNeither: held.length,
    invariantUnderPriceSwap: true, cases
  };
}
function measure(data = samples) {
  const uk = ukReplay(fixture(data.uk, 'uk'));
  const iowa = iowaReplay(fixture(data.iowa, 'iowa'));
  return {
    schema: 'mendline.external/1', license: 'CC BY 4.0',
    totalHistoricalLines: uk.lines + iowa.lines,
    scope: 'Adapted public rows. No independent order approvals, measured savings or customer trial.',
    sha256LF: {...hashes}, uk, iowa
  };
}
module.exports = {samples, measure, iowaCase};
if (require.main === module) console.log(JSON.stringify(measure(), null, 2));
