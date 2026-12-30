'use strict';
// Shared contract for the browser replay and local, read-only CLI.
(function(){
const engine=globalThis.MendEngine;
const key = row => JSON.stringify([row[0], row[2]]);
// Parse the reference literally. In particular, never infer or repair prices
// and dates in the file by which inference and repair are being evaluated.
function approvedRows(text) {
  const header = engine.fields.join(',');
  if (!text.startsWith(header) || !['','\n','\r'].includes(text.charAt(header.length))) throw Error();
  if ([header,header+'\n',header+'\r\n',header+'\r'].includes(text)) return new Map();
  const {rows} = engine.parse(text);
  const approved = new Map();
  for (const row of rows) {
    const [id,date,sku,qty,price,currency] = row;
    if (row.length !== 6 || [id,sku].some(v => !v || v!==v.trim() || v.length>128 ||
      /^[=+@\-＝＋＠－]/u.test(v) || /[\x00-\x1f\x7f\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/u.test(v)) ||
      !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) || new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date ||
      !/^[1-9]\d{0,8}$/.test(qty) || !/^(0|[1-9]\d{0,11})\.\d{2}$/.test(price) ||
      !engine.currencies.includes(currency) || (['VND','JPY','KRW'].includes(currency) && !price.endsWith('.00')) ||
      approved.has(key(row))) throw Error();
    approved.set(key(row),row);
  }
  return approved;
}

function audit(result,reference) {
  if (result.status!=='blocked' && (result.dateOrder!=='hold' || !engine.verify(result))) throw Error();
  const approved = approvedRows(reference);
  const blocked = result.status === 'blocked';
  if (!blocked && !(result.status === 'ready' && result.verified)) throw Error();
  const differentFields = {ordered_at:0, quantity:0, unit_price:0, currency:0};
  let exact = 0, unexpected = 0, changed = 0;
  for (const row of result.clean) {
    const target = approved.get(key(row));
    if (!target) { unexpected++; continue; }
    let differs = false;
    for (const i of [1,3,4,5]) {
      if (row[i] !== target[i]) { differentFields[engine.fields[i]]++; differs = true; }
    }
    if (differs) changed++;
    else exact++;
  }
  const incorrect = changed + unexpected;
  const missing = approved.size - exact - changed;
  const held = result.quarantine.length;
  return {
    schema:'mendline.pilot/1', mode:'shadow', dateOrder:'hold',
    status:blocked ? 'blocked' : incorrect ? 'stop' : (held || missing) ? 'review' : 'matched',
    input:result.rows.length, blockedRows:blocked ? result.rows.length : 0,
    held, duplicates:result.duplicates.length, proposed:result.clean.length,
    approved:approved.size, exactMatches:exact, incorrectReleases:incorrect,
    changed, unexpected, missingKeys:missing, missedEligible:missing + changed, differentFields
  };
}

globalThis.MendPilot=Object.freeze({audit});
})();
