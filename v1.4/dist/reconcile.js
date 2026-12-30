/* Mendline | Check disjoint order lines across complete feeds from one key namespace.
 * No file is released alone. The only output is a fully verified, collision-free union. */
(() => {
  'use strict';
  const engine = globalThis.MendEngine;
  const limits = Object.freeze({files:16, rows:50000, bytes:20*1024*1024, details:32});
  const released = new WeakSet();

  function run(inputs) {
    const files = Array.isArray(inputs) ? inputs.length : 0;
    const report = {
      schema:'mendline.reconcile/1', status:'blocked', files, input:0, checked:0,
      unique:0, duplicates:0, conflicts:0, issues:[], clean:[]
    };
    const finish = reason => {
      report.reason = reason;
      Object.freeze(report.issues);
      Object.freeze(report.clean);
      return Object.freeze(report);
    };
    if (files < 2 || files > limits.files) return finish('Choose 2 to 16 complete supplier files.');
    const encoder = new TextEncoder();
    let bytes = 0;
    for (const text of inputs) {
      if (typeof text !== 'string' || text.length > engine.limits.bytes || !text.trim() ||
          /[\uD800-\uDFFF]/u.test(text))
        return finish('Supply valid UTF-8 CSV files up to 5 MiB each.');
      const length = encoder.encode(text).length;
      if (length > engine.limits.bytes) return finish('File exceeds 5 MiB.');
      bytes += length;
      if (bytes > limits.bytes) return finish('Combined sources exceed 20 MiB.');
    }
    const groups = new Map();
    for (let index = 0; index < files; index++) {
      const file = index + 1;
      let r;
      try {
        r = engine.run(inputs[index], {dateOrder:'hold'});
      } catch {
        return finish('File ' + file + ' failed to parse or verify. Entire batch held.');
      }
      report.input += r.rows.length;
      if (report.input > limits.rows) return finish('Combined sources exceed 50,000 data rows.');
      // Do not reconcile a subset. A held row might be the missing counterpart to a clean row.
      if (r.status !== 'ready' || !r.verified || r.dateOrder !== 'hold' ||
          !r.rows.length || r.clean.length !== r.rows.length || r.quarantine.length ||
          r.duplicates.length || r.sourceLines.length !== r.clean.length)
        return finish('File ' + file + ' needs review. Resolve its mapping, held rows or repeated keys first.');
      report.checked++;
      for (let i = 0; i < r.clean.length; i++) {
        const row = r.clean[i], line = r.sourceLines[i];
        // Same case-sensitive identity and canonical field order as MendEngine.
        const key = JSON.stringify([row[0],row[2]]);
        const first = groups.get(key);
        if (!first) {
          groups.set(key, {file, line, row});
          continue;
        }
        // Classify a key once. A later disagreement upgrades an otherwise identical group.
        if (first.issue?.kind === 'conflict') continue;
        const fields = engine.fields.filter((field,j) => first.row[j] !== row[j]);
        if (first.issue && !fields.length) continue;
        first.issue = Object.freeze({
          kind:fields.length ? 'conflict' : 'duplicate', orderId:row[0], sku:row[2],
          firstFile:first.file, firstLine:first.line, file, line, fields:Object.freeze(fields),
          before:Object.freeze(fields.map(f=>first.row[engine.fields.indexOf(f)])),
          after:Object.freeze(fields.map(f=>row[engine.fields.indexOf(f)]))
        });
      }
    }
    report.unique = groups.size;
    for (const {issue} of groups.values()) {
      if (!issue) continue;
      if (issue.kind === 'conflict') report.conflicts++;
      else report.duplicates++;
      if (report.issues.length < limits.details) report.issues.push(issue);
    }
    if (report.conflicts || report.duplicates || report.unique !== report.input)
      return finish('Repeated order ID and SKU across files. Resolve the overlap before exporting any rows.');
    report.clean = Array.from(groups.values(), group=>Object.freeze(group.row.slice()));
    report.status = 'ready';
    released.add(report);
    return finish('Every file passed verification. No order ID and SKU pair repeats across files.');
  }
  function csv(report) {
    if (!released.has(report)) throw Error('Reconcile all files in this runtime before exporting.');
    return engine.csv(engine.fields,report.clean);
  }
  // The second feed deliberately changes its delimiter, header order and decimal style.
  const base = 'Order ID,Order date,SKU,Quantity,Unit price,Currency\n' +
    'BR-100,2026-12-19,MUG-809,2,11.90,USD\nBR-101,2026-12-19,MUG-810,3,11.90,USD\n';
  const second = item => 'currency;sku;ordered_at;unit_price;order_id;quantity\n' +
    item + '\nUSD;MUG-812;2026-12-19;11,90;BR-103;5\n';
  const sample = Object.freeze({
    base, clean:second('USD;MUG-811;2026-12-19;11,90;BR-102;4'),
    duplicate:second('usd;MUG-810;2026-12-19;11,90;BR-101;03'),
    conflict:second('usd;MUG-810;2026-12-19;11,90;BR-101;8')
  });
  const api = Object.freeze({run,csv,limits,sample});
  globalThis.MendReconcile = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})();
