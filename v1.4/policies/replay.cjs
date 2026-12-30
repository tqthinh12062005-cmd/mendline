#!/usr/bin/env node
'use strict';
// Reuse a trusted supplier decision only on a matching, stable feed.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { parseArgs } = require('node:util');
const { isDeepStrictEqual: same } = require('node:util');
const mapper = require.resolve('../dist/mapper.js');
const engine = require.resolve('../dist/engine.js');
const cli = require.resolve('../cli/mendline.cjs');
require(mapper);
require(engine);
const E = globalThis.MendEngine;
const M = globalThis.MendMapper;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const help = 'node policies/replay.cjs --manifest trusted/manifest.json --previous prior.csv --out fresh new.csv';
function guard(pass, message) {
  if (!pass) throw Object.assign(new Error(message), { code: 'DRIFT' });
}

// Bound the read and provide immutable bytes to the child. Reopening the
// supplier's path after preflight could otherwise process a different file.
function read(file, max) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    guard(stat.isFile() && stat.size > 0 && stat.size <= max, 'File type or size outside policy.');
    const buffer = Buffer.alloc(stat.size + 1);
    let n = 0;
    while (n < buffer.length) {
      const count = fs.readSync(fd, buffer, n, buffer.length - n, null);
      if (!count) break;
      n += count;
    }
    guard(n === stat.size, 'Input changed during read.');
    const bytes = buffer.subarray(0, n);
    return { bytes, text: new TextDecoder('utf8', { fatal: true }).decode(bytes) };
  } finally { fs.closeSync(fd); }
}

function approve(manifest, previous, incoming) {
  const prior = manifest;
  guard(!prior?.comparison, 'A supplier subtotal is specific to one batch. Supply a new control total.');
  guard(prior?.schema === 'mendline.run/1' && prior.status === 'ready' &&
    prior.exitCode === 0 && prior.verified === true && prior.counts?.held === 0 &&
    prior.counts.clean > 0 && prior.policy?.retryTest === false,
    'Use a verified, completed, non-test baseline without held records.');
  guard(prior.model === M.model && prior.code?.modelSha256 === sha(fs.readFileSync(mapper)) &&
    prior.code.engineSha256 === sha(fs.readFileSync(engine)) &&
    prior.code.cliSha256 === sha(fs.readFileSync(cli)) && same(prior.policy.threshold, E.threshold),
    'Code, model or thresholds changed. Review a fresh baseline.');
  guard(prior.source?.sha256 === sha(previous.bytes) && prior.source.bytes === previous.bytes.length,
    'The supplied previous CSV does not match the trusted run.');
  // Only dates permitted by this CLI can be carried over. Inference is an
  // engine-only comparison mode and never establishes a supplier policy.
  const dateOrder = prior.policy.dateOrder;
  guard(['hold','DMY','MDY'].includes(dateOrder) && prior.dateOrder === dateOrder,
    'Invalid prior date policy. Review a baseline using hold, DMY or MDY.');
  const baseline = E.parse(previous.text);
  const next = E.parse(incoming.text);
  guard(same(baseline.headers, next.headers) && baseline.delimiter === next.delimiter &&
    prior.source.delimiter === baseline.delimiter && prior.source.rows === baseline.rows.length,
    'Header names, order, column count, delimiter or baseline metadata changed.');
  const normalized = next.headers.map(h => h.normalize('NFKC').toLowerCase().replace(/\s+/gu,' '));
  guard(new Set(normalized).size === normalized.length, 'Duplicate header names cannot be replayed safely.');
  const pins = {};
  guard(prior.plan && Object.keys(prior.plan).length === E.fields.length, 'Expected a six-field plan.');
  for (const field of E.fields) {
    const choice = prior.plan[field];
    guard(typeof choice?.pinned === 'boolean' && Number.isInteger(choice.column) &&
      choice.column >= 1 && choice.column <= baseline.headers.length &&
      choice.name === baseline.headers[choice.column - 1], 'Invalid baseline column for ' + field + '.');
    if (choice.pinned) pins[field] = choice.column - 1;
  }

  // Recompute the previous run to check the supplied policy and its results.
  const before = E.run(previous.text, {mapping:pins, dateOrder});
  guard(before.verified && !before.quarantine.length && before.clean.length &&
    prior.counts.clean === before.clean.length && prior.counts.input === before.rows.length &&
    prior.counts.edits === before.changes.length && prior.counts.duplicates === before.duplicates.length &&
    same(prior.acceptedSourceRecords, before.sourceLines) && same(prior.dateEvidence, before.dateEvidence) &&
    prior.dateOrder === before.dateOrder && prior.files?.['clean.csv']?.sha256 === sha(E.csv(E.fields,before.clean)),
    'Baseline output cannot be reproduced.');

  const after = E.run(incoming.text, {mapping:pins, dateOrder});
  guard(after.verified, 'Current model requires a new column decision.');
  for (const field of E.fields) {
    const col = before.mapping[field];
    const oldChoice = prior.plan[field];
    guard(oldChoice.column === col + 1 && oldChoice.confidence === before.confidence[field] &&
      oldChoice.margin === before.margins[field] && after.mapping[field] === col,
      'Assignment changed for ' + field + '.');
    const oldScores = before.scores[field], newScores = after.scores[field];
    guard(Math.min(oldScores[col], newScores[col]) >= E.threshold.score,
      'Insufficient model support for ' + field + '.');
    for (let j = 0; j < newScores.length; j++) {
      guard(Math.abs(newScores[j] - oldScores[j]) <= 0.20, 'Score drift for ' + field + '.');
      if (j !== col && newScores[j] >= newScores[col] - E.threshold.margin) {
        guard(oldScores[j] >= oldScores[col] - E.threshold.margin,
          'New competing column for ' + field + '.');
      }
    }
  }
  const profiles = file => M.infer(file.headers,file.rows).profiles;
  const left = profiles(baseline), right = profiles(next);
  for (const field of E.fields) {
    const col = before.mapping[field];
    for (const key of ['date','currency','digits','decimal','money','mixed','missing','percent']) {
      guard(Math.abs(left[col][key] - right[col][key]) <= 0.35,
        'Value profile drift for ' + field + ' (' + key + ').');
    }
  }
  return {pins, dateOrder};
}

function main(argv) {
  if (argv.length === 1 && argv[0] === '--help') { console.log(help); return 0; }
  let parsed;
  try {
    parsed = parseArgs({args:argv, allowPositionals:true, tokens:true,
      options:{manifest:{type:'string'},previous:{type:'string'},out:{type:'string'}}});
  } catch { console.error(help); return 2; }
  const {values,positionals,tokens} = parsed;
  if (positionals.length !== 1 || !positionals[0] || !values.manifest || !values.previous || !values.out ||
      tokens.filter(t=>t.kind==='option').length !== 3) {
    console.error(help);
    return 2;
  }
  const manifest = JSON.parse(read(values.manifest,1024*1024).text);
  const previous = read(values.previous,E.limits.bytes);
  const current = read(positionals[0],E.limits.bytes);
  const {pins,dateOrder} = approve(manifest,previous,current);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),'mendline-'));
  const snapshot = path.join(directory,'incoming.csv');
  try {
    fs.writeFileSync(snapshot,current.bytes,{mode:0o600,flag:'wx'});
    const args = [cli,'--json','--strict','--date-order',dateOrder,'--out',path.resolve(values.out)];
    for (const [field,index] of Object.entries(pins)) args.push('--map',field+'='+(index+1));
    args.push(snapshot);
    const child = spawnSync(process.execPath,args,{encoding:'utf8',shell:false,maxBuffer:2*1024*1024});
    if (child.error) throw child.error;
    if (child.status === null) throw new Error('CLI interrupted. Inspect the output directory.');
    const report = JSON.parse(child.stdout);
    if (report.exitCode !== child.status) throw new Error('CLI status mismatch.');
    console.log(JSON.stringify({status:report.status, exitCode:child.status, dateOrder,
      pins:Object.keys(pins), counts:report.counts, message:report.message,
      baselineSha256:manifest.source.sha256, inputSha256:sha(current.bytes)}));
    return child.status;
  } finally {
    try { fs.unlinkSync(snapshot); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    fs.rmdirSync(directory);
  }
}
try { process.exitCode = main(process.argv.slice(2)); }
catch (err) {
  const blocked = err.code === 'DRIFT';
  process.exitCode = blocked ? 3 : 1;
  console.log(JSON.stringify({status:blocked?'blocked':'error', exitCode:process.exitCode, message:err.message}));
}
