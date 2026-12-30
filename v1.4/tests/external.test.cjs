'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { samples, measure, iowaCase } = require('../benchmark/external.cjs');

test('external replay reproduces both public samples, including the three unresolved line amounts', () => {
  const report = measure();
  assert.deepEqual(report, require('../proof/external.json'));
  assert.equal(report.uk.totalGBP, '4699.46');
  assert.equal(report.iowa.retailMatches, 6);
  assert.equal(report.iowa.heldNeither, 3);
  assert.equal(report.totalHistoricalLines, 105);
});

test('a one-cent edit on either historical sample invalidates its proof', () => {
  assert.throws(() => measure({...samples, uk:samples.uk.replace('6.95','6.96')}), /adapted uk fixture/);
  assert.throws(() => measure({...samples, iowa:samples.iowa.replace('119.04','119.05')}), /adapted iowa fixture/);
});

test('counterfactual only, one cent beyond the published amount holds both price orders', () => {
  const line = samples.iowa.split('\n')[1].split(',');
  assert.equal(iowaCase(line).outcome, 'retail matches');
  line[6] = '119.05';
  for (const reverse of [true, false]) assert.equal(iowaCase(line, reverse).outcome, 'held, neither matches');
});
