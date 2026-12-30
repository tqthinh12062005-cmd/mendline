/* Mendline | A second, optional gate for competing price columns.
 * The approved export is compared only after planning and subtotal verification.
 * It never supplies a mapping, score, fix or replacement value. */
(() => {
  'use strict';
  const engine = globalThis.MendEngine;
  const releases = new WeakSet();
  const key = row => JSON.stringify([row[0], row[2]]);
  const minor = value => BigInt(value.replace('.', ''));
  const issueLimit = 32;

  // A reference is an exact contract. No inference, trimming or repair here.
  function approvedIndex(text) {
    if (typeof text !== 'string') throw Error();
    const header = engine.fields.join(',');
    if (!text.startsWith(header) || !/[\n\r]/.test(text.charAt(header.length))) throw Error();
    const parsed = engine.parse(text);
    const approved = new Map();
    const invalidId = v => !v || v !== v.trim() || v.length > 128 ||
      /^[=+@\-＝＋＠－]/u.test(v) ||
      /[\x00-\x1f\x7f\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/u.test(v);
    for (const row of parsed.rows) {
      const [id,date,sku,qty,price,code] = row;
      if (row.length !== 6 || invalidId(id) || invalidId(sku) ||
          !/^[1-9]\d{3}-\d\d-\d\d$/.test(date) ||
          new Date(date+'T00:00:00Z').toISOString().slice(0,10) !== date ||
          !/^[1-9]\d{0,8}$/.test(qty) || !/^(0|[1-9]\d{0,11})\.\d{2}$/.test(price) ||
          !engine.currencies.includes(code) ||
          (['VND','JPY','KRW'].includes(code) && !price.endsWith('.00')) ||
          approved.has(key(row))) throw Error();
      approved.set(key(row), row);
    }
    return approved;
  }

  function run(supplierCsv, referenceCsv, subtotal) {
    const report = {
      schema:'mendline.guard/1', status:'blocked', reason:'', subtotalMatched:false,
      selectedColumn:null, input:0, approved:0, matched:0, changed:0, missing:0,
      unexpected:0, priceMismatches:0, issueCount:0, issues:[], clean:[]
    };
    const finish = reason => {
      report.reason = reason;
      Object.freeze(report.issues);
      Object.freeze(report.clean);
      return Object.freeze(report);
    };
    if (typeof subtotal !== 'string' || !/^[A-Z]{3} (?:0|[1-9]\d{0,26})\.\d{2}$/.test(subtotal))
      return finish('Supply one exact subtotal, such as USD 773.50.');
    let result;
    try {
      result = engine.run(supplierCsv, {controlTotal:subtotal, dateOrder:'hold'});
      report.input = result.rows.length;
      if (result.unitIssue) {
        report.unitIssue = result.unitIssue;
        return finish(result.unitIssue);
      }
      if (result.status !== 'ready' || !result.verified || !result.comparison?.available ||
          !Number.isInteger(result.comparison.selected) || result.comparison.controlTotal !== subtotal ||
          result.clean.length !== result.rows.length || !result.rows.length ||
          result.dateOrder !== 'hold' || result.duplicates.length || result.quarantine.length)
        return finish('No unique, fully verified subtotal match. Check both prices, dates, keys and currency.');
      report.subtotalMatched = true;
      report.selectedColumn = result.comparison.selected + 1;
    } catch {
      return finish('The supplier file could not be verified. Check the order CSV and model.');
    }

    let approved;
    try {
      approved = approvedIndex(referenceCsv);
      report.approved = approved.size;
    } catch {
      return finish('Invalid approved CSV. Check the six canonical fields, exact values and unique keys.');
    }

    const detail = (row, field, actual, expected, deltaCents = null) => {
      report.issueCount++;
      if (report.issues.length < issueLimit)
        report.issues.push(Object.freeze({orderId:row[0], sku:row[2], field, actual, expected, deltaCents}));
    };
    const seen = new Set();
    for (const row of result.clean) {
      const k = key(row);
      if (seen.has(k)) return finish('Repeated supplier key.');
      seen.add(k);
      const target = approved.get(k);
      if (!target) {
        report.unexpected++;
        detail(row, 'key', 'present', 'absent');
        continue;
      }
      let differs = false;
      for (const i of [1,3,4,5]) {
        if (row[i] === target[i]) continue;
        differs = true;
        let delta = null;
        if (i === 4) {
          report.priceMismatches++;
          if (row[3] === target[3] && row[5] === target[5])
            delta = String((minor(row[4]) - minor(target[4])) * BigInt(row[3]));
        }
        detail(row, engine.fields[i], row[i], target[i], delta);
      }
      if (differs) report.changed++;
      else report.matched++;
    }
    for (const [k, target] of approved) {
      if (seen.has(k)) continue;
      report.missing++;
      detail(target, 'key', 'absent', 'present');
    }
    if (report.matched !== report.input || report.matched !== report.approved || report.issueCount)
      return finish('The subtotal matches, but the order lines differ from the approved export. Entire batch held.');

    report.clean = result.clean.map(row => Object.freeze(row.slice()));
    report.status = 'ready';
    releases.add(report);
    return finish('Every order line matches the approved export.');
  }

  function csv(report) {
    if (!releases.has(report)) throw Error('Guarded export requires an exact match from this run.');
    return engine.csv(engine.fields, report.clean);
  }

  // Independently specified synthetic approval. Never derive it by reading
  // the supplier data or passing a supplier file through MendEngine.
  const reference = [
    'order_id,ordered_at,sku,quantity,unit_price,currency',
    'BR-100,2026-12-19,MUG-809,2,11.90,USD',
    'BR-101,2026-12-19,MUG-810,3,11.90,USD',
    'BR-102,2026-12-19,MUG-811,4,11.90,USD',
    'BR-103,2026-12-19,MUG-812,5,11.90,USD',
    'BR-104,2026-12-19,MUG-813,6,11.90,USD',
    'BR-105,2026-12-19,MUG-814,7,11.90,USD',
    'BR-106,2026-12-19,MUG-815,8,11.90,USD',
    'BR-107,2026-12-19,MUG-816,9,11.90,USD',
    'BR-108,2026-12-19,MUG-817,10,11.90,USD',
    'BR-109,2026-12-19,MUG-818,11,11.90,USD'
  ].join('\n') + '\n';
  const clean = 'Order ID,Order date,SKU,Quantity,Unit price,Unit price alt,Currency\n' +
    Array.from({length:10}, (_, i) =>
      ['BR-'+(100+i),'2026-12-19','MUG-'+(809+i),2+i,'11.90','15.00','USD'].join(',')
    ).join('\n') + '\n';
  const tampered = clean.replace(',2,11.90,',',2,11.93,').replace(',3,11.90,',',3,11.88,');
  const sample = Object.freeze({clean, tampered, reference, subtotal:'USD 773.50'});
  const api = Object.freeze({run, csv, sample});
  globalThis.MendGuard = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})();
