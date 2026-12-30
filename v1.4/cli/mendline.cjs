#!/usr/bin/env node
'use strict';

// The web worker and CLI execute the very same model and planning tools.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { parseArgs } = require('node:util');

const usage = `Mendline    Repair an order feed on this computer
Usage       node cli/mendline.cjs input.csv [options]

  --out DIR             Create a fresh directory (default <stem>.mendline)
  --date-order DMY|MDY|hold  Hold by default. Use DMY or MDY only with supplier confirmation
  --map FIELD=N         Pick a 1-based column. Repeat to set other fields
  --subtotal "USD 773.50"  Resolve two competing prices with a trusted batch subtotal
  --retry-test          Inject a transient failure to exercise recovery
  --strict              Withhold clean.csv if any row needs review
  --json                Write one JSON object on stdout, even on failure
  --help                Print this guide

Fields      order_id  ordered_at  sku  quantity  unit_price  currency
Exit        0 completed   1 error   2 usage   3 blocked   4 strict hold`;

function problem(message, code = 1) {
  const e = new Error(message);
  e.exitStatus = code;
  return e;
}

function parseInput(args) {
  let flags, files, tokens;
  try {
    ({ values: flags, positionals: files, tokens } = parseArgs({
      args, allowPositionals: true, strict: true, tokens: true,
      options: {
        out: {type: 'string'}, subtotal: {type: 'string'}, 'date-order': {type: 'string'},
        map: {type: 'string', multiple: true, default: []},
        strict: {type: 'boolean'}, 'retry-test': {type: 'boolean'},
        help: {type: 'boolean', short: 'h'}, json: {type: 'boolean'}
      }
    }));
  } catch (error) {
    throw problem(error.message, 2);
  }
  if (flags.help) return {help:true};
  for (const name of ['out','date-order','subtotal']) {
    if (tokens.filter(t => t.kind === 'option' && t.name === name).length > 1) {
      throw problem('Use --' + name + ' only once.', 2);
    }
  }
  if (files.length !== 1 || !files[0] || flags.out === '') {
    throw problem('Provide one input file and, if specified, a new output directory.', 2);
  }
  if (flags['date-order'] != null && !['MDY','DMY','hold'].includes(flags['date-order'])) {
    throw problem('Choose DMY, MDY or hold for --date-order.', 2);
  }
  const fields = {};
  for (const directive of flags.map) {
    const m = /^(order_id|ordered_at|sku|quantity|unit_price|currency)=([1-9]\d*)$/.exec(directive);
    if (!m || !Number.isSafeInteger(Number(m[2]))) throw problem('Use --map FIELD=N, e.g. --map quantity=4.', 2);
    const index = Number(m[2]) - 1;
    if (Object.hasOwn(fields,m[1]) || Object.values(fields).includes(index)) {
      throw problem('Each --map must use a different field and source column.', 2);
    }
    fields[m[1]] = index;
  }
  const input = path.resolve(files[0]);
  const {dir,name} = path.parse(input);
  return {
    input, dest: path.resolve(flags.out ?? path.join(dir,name + '.mendline')),
    controlTotal: flags.subtotal, dateOrder: flags['date-order'], strict: !!flags.strict,
    retryTest: !!flags['retry-test'], fields
  };
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Treat paths, headers and errors as untrusted text on terminal output.
const plain = value => String(value)
  .replace(/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/g, ' ')
  .slice(0,320);

function readOrderFile(file, limit) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const info = fs.fstatSync(fd);
    if (!info.isFile()) throw problem('Input must be a regular file.');
    if (info.size > limit) throw problem('Input exceeds the ' + limit + ' byte limit.');
    const buffer = Buffer.alloc(info.size + 1);
    let n = 0;
    while (n < buffer.length) {
      const count = fs.readSync(fd,buffer,n,buffer.length-n,null);
      if (!count) break;
      n += count;
    }
    if (n !== info.size) throw problem('Input changed during processing. Retry on a stable file.');
    const bytes = buffer.subarray(0,n);
    let text;
    try {
      text = new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    } catch {
      throw problem('Save the input as UTF-8 before importing.');
    }
    if (text.includes('\0')) throw problem('Binary input is unsupported. Save as a UTF-8 delimited file.');
    return {text, bytes:n, sha256:sha256(bytes)};
  } finally {
    fs.closeSync(fd);
  }
}

// mkdir without recursive mode reserves a new run. manifest.json is written
// last. Consumers must check its status before using any generated files.
function save(dest, outputs, manifest) {
  try {
    fs.mkdirSync(dest,{mode:0o700});
  } catch (error) {
    if (error.code === 'EEXIST') throw problem('Output already exists. Use --out with a new directory.');
    throw error;
  }
  const written = [];
  try {
    function store(name,content) {
      const filename = path.join(dest,name);
      const fd = fs.openSync(filename,'wx',0o600);
      written.push(filename);
      try { fs.writeFileSync(fd,content); }
      finally { fs.closeSync(fd); }
    }
    manifest.files = {};
    for (const [name,csv] of Object.entries(outputs)) {
      const bytes = Buffer.from(csv, 'utf8');
      store(name,bytes);
      manifest.files[name] = {bytes:bytes.length,sha256:sha256(bytes)};
    }
    store('manifest.json',JSON.stringify(manifest,null,2) + '\n');
  } catch (error) {
    // Only remove paths that this process created. Never recursively delete.
    for (const filename of written.reverse()) {
      try { fs.unlinkSync(filename); } catch { /* leave uncommitted output */ }
    }
    try { fs.rmdirSync(dest); } catch { /* leave unrelated files alone */ }
    throw error;
  }
}

function execute(options) {
  const mapperPath = require.resolve('../dist/mapper.js');
  const enginePath = require.resolve('../dist/engine.js');
  require(mapperPath);
  require(enginePath);
  const engine = globalThis.MendEngine;
  const input = readOrderFile(options.input,engine.limits.bytes);
  const result = engine.run(input.text,{
    mapping: options.fields, dateOrder: options.dateOrder ?? 'hold',
    injectFault: options.retryTest, controlTotal: options.controlTotal
  });
  const byField = fn => Object.fromEntries(engine.fields.map(f => [f,fn(f)]));
  const plan = byField(field => {
    const i = result.mapping[field];
    return {
      column: i >= 0 ? i + 1 : null,
      name: result.headers[i] ?? null,
      pinned: Object.hasOwn(options.fields,field),
      confidence: result.confidence[field], margin: result.margins[field]
    };
  });
  const report = {
    schema: 'mendline.run/1',
    model: globalThis.MendMapper.model,
    source: {sha256:input.sha256,bytes:input.bytes,rows:result.rows.length,delimiter:result.delimiter},
    code: {
      modelSha256:sha256(fs.readFileSync(mapperPath)),
      engineSha256:sha256(fs.readFileSync(enginePath)),
      cliSha256:sha256(fs.readFileSync(__filename))
    },
    policy: {
      strict:options.strict, retryTest:options.retryTest, dateOrder:options.dateOrder ?? 'hold',
      threshold:engine.threshold
    },
    plan, trace:result.trace, comparison:result.comparison
  };
  if (result.status === 'blocked') {
    return {...report, status:'blocked', exitCode:3, verified:false,
      issues:result.issues, unresolved:result.unresolved, headers:result.headers};
  }
  const counts = {
    input:result.rows.length, clean:result.clean.length, held:result.quarantine.length,
    duplicates:result.duplicates.length, edits:result.changes.length
  };
  if (result.status !== 'ready' || result.verified !== true ||
      counts.clean + counts.held + counts.duplicates !== counts.input) {
    throw problem('Run did not pass verification. No outputs written.');
  }

  const strictHold = options.strict && counts.held > 0;
  const outputs = {};
  if (!strictHold) outputs['clean.csv'] = engine.csv(engine.fields,result.clean);
  // A JSON array in the final CSV column preserves ragged records and
  // prevents untrusted values from opening as individual spreadsheet cells.
  if (counts.held) {
    outputs['quarantine.csv'] = engine.csv(['record','reasons','source_cells_json'],
      result.quarantine.map(q => [String(q.line),q.reasons.join(' | '),JSON.stringify(q.row)]));
  }
  if (counts.duplicates) {
    outputs['duplicates.csv'] = engine.csv(['record','kept_record'],
      result.duplicates.map(d => [String(d.line),String(d.of)]));
  }
  Object.assign(report, {
    dateEvidence:result.dateEvidence,
    status:strictHold ? 'strict_hold' : 'ready', exitCode:strictHold ? 4 : 0,
    verified:true, counts, dateOrder:result.dateOrder,
    acceptedSourceRecords:result.sourceLines
  });
  save(options.dest,outputs,report);
  return {...report, directory: options.dest};
}

function pretty(report) {
  if (report.status === 'error') return 'Mendline    ' + plain(report.message)
    + (report.exitCode === 2 ? '\n            Use --help for options.' : '');
  const lines = [
    'Mendline    ' + report.source.rows + ' records · SHA-256 ' + report.source.sha256.slice(0,16) + '…',
    'Model       ' + report.model + (report.policy.retryTest ? ' · retry test enabled' : ''),
    ''
  ];
  for (const step of report.trace) {
    lines.push('  ' + step.status.toUpperCase().padEnd(8) + plain(step.agent).padEnd(14)
      + ' ' + plain(step.tool).padEnd(24) + ' ' + Number(step.ms).toFixed(2).padStart(8) + ' ms');
  }
  lines.push('');
  if (report.comparison?.available) {
    const c = report.comparison;
    for (const item of c.candidates) lines.push('Projection  Column ' + (item.column+1) + ' · ' + c.currency + ' ' + item.total);
    if (c.selected != null) lines.push('Matched     ' + c.controlTotal + ' · Column ' + (c.selected+1));
  }
  if (report.status === 'blocked') {
    lines.push('BLOCKED     Nothing written. ' + report.issues.map(plain).join(' '));
    report.headers.forEach((h,i) => lines.push('            ' + (i+1) + '  ' + plain(h)));
    if (report.unresolved.length && report.headers.length >= 6) {
      lines.push('            Confirm a column with --map ' + report.unresolved[0] + '=N.');
    }
  } else {
    const c = report.counts;
    lines.push('Verified    ' + c.input + ' in = ' + c.clean + ' clean + ' + c.held + ' held + '
      + c.duplicates + (c.duplicates === 1 ? ' duplicate' : ' duplicates'));
    lines.push('Repairs     ' + c.edits + ' edited cells · date order ' + report.dateOrder);
    if (report.status === 'strict_hold') lines.push('STRICT      clean.csv withheld until all holds are resolved.');
    lines.push('Saved       ' + plain(path.relative(process.cwd(),report.directory) || report.directory));
  }
  return lines.join('\n');
}

const args = process.argv.slice(2);
const marker = args.indexOf('--');
const json = (marker < 0 ? args : args.slice(0,marker)).includes('--json');
let report;
try {
  const options = parseInput(args);
  if (options.help) report = {help:usage,exitCode:0};
  else report = execute(options);
} catch (error) {
  report = {status:'error', exitCode:error.exitStatus || 1, message:error.message, trace:error.trace ?? []};
}
process.exitCode = report.exitCode;
if (json) console.log(JSON.stringify(report));
else if (report.help) console.log(usage);
else if (report.exitCode) console.error(pretty(report));
else console.log(pretty(report));
