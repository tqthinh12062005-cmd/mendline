#!/usr/bin/env node
'use strict';
// Run from an extracted Mendline build with Node.js 24. No install or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { resolve, join } = require('node:path');
const { tmpdir } = require('node:os');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');

const input = resolve(__dirname, 'samples/birch_prices.csv');
const cli = resolve(__dirname, 'cli/mendline.cjs');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = hash(fs.readFileSync(input));
const work = fs.mkdtempSync(join(tmpdir(), 'mendline-check-'));

function trial(total, column, retry = false) {
  const out = join(work, total + (retry ? '-retry' : ''));
  const args = [cli, input, '--subtotal', 'USD ' + total, '--strict', '--json', '--out', out];
  if (retry) args.push('--retry-test');
  const run = spawnSync(process.execPath, args, {cwd:work, encoding:'utf8', timeout:30000});
  if (run.error) throw run.error;
  assert.equal(run.status, column ? 0 : 3, run.stderr || run.stdout);
  const {directory, ...report} = JSON.parse(run.stdout);
  assert.equal(report.exitCode, run.status);
  assert.equal(report.source.sha256, fingerprint);
  assert.equal(report.source.rows, 10);
  assert.equal(report.comparison.currency, 'USD');
  assert.deepEqual(report.comparison.candidates.map(c => [c.column + 1, c.total]),
    [[5, '773.50'], [6, '975.00']]);
  assert.equal(report.comparison.difference, '201.50');
  assert.equal(report.plan.unit_price.pinned, false);
  const calls = report.trace.filter(s => s.tool === 'model.infer').map(s => s.status);
  assert.deepEqual(calls, retry ? ['retry','ok'] : ['ok']);
  if (!column) {
    assert.equal(report.status, 'blocked');
    assert.equal(report.verified, false);
    assert.equal(report.comparison.selected, null);
    assert.ok(report.trace.some(s => s.tool === 'subtotal.match' && s.status === 'blocked'));
    assert.deepEqual(fs.readdirSync(work), [], 'The rejected first run wrote files');
    console.log('USD ' + total + '    BLOCKED    Neither column matched. No files written.');
    return;
  }
  assert.equal(report.status, 'ready');
  assert.equal(report.verified, true);
  assert.equal(report.plan.unit_price.column, column);
  assert.equal(report.comparison.selected, column - 1);
  assert.equal(report.comparison.controlTotal, 'USD ' + total);
  assert.equal(directory, out);
  assert.deepEqual(JSON.parse(fs.readFileSync(join(out,'manifest.json'),'utf8')), report);
  assert.deepEqual(fs.readdirSync(out).sort(), ['clean.csv','manifest.json']);
  // Independent fixture oracle. Check every field, row order and cent of the export.
  const csv = fs.readFileSync(join(out,'clean.csv'), 'utf8');
  const price = column === 5 ? '11.90' : '15.00';
  const rows = Array.from({length:10}, (_,i) =>
    ['BR-'+(100+i), '2026-12-19', 'MUG-'+(809+i), i+2, price, 'USD'].join(','));
  assert.equal(csv, ['order_id,ordered_at,sku,quantity,unit_price,currency', ...rows, ''].join('\r\n'));
  assert.equal(report.files['clean.csv'].sha256, hash(csv));
  const cents = csv.split('\r\n').slice(1,-1).reduce((sum, line) => {
    const [,,,qty,unit] = line.split(',');
    return sum + BigInt(qty) * BigInt(unit.replace('.', ''));
  }, 0n);
  assert.equal(cents, BigInt(total.replace('.', '')));
  if (!retry) console.log('USD ' + total + '    VERIFIED   Column ' + column + ' at USD ' + price + ' each. 10 orders.');
  return csv;
}

try {
  console.log('Mendline  |  Birch synthetic orders  |  Same input, two plausible prices');
  trial('773.51', null);
  const original = trial('773.50', 5);
  trial('975.00', 6);
  assert.equal(trial('773.50', 5, true), original);
  console.log('PASS  |  USD 201.50 apart. One injected failure, one retry, identical CSV.');
} finally {
  fs.rmSync(work, {recursive:true, force:true, maxRetries:3});
}
