/* Mendline | Intake, assignment, repair and verification tools.
 * Classic script, no dynamic evaluation, network or storage. */
(() => {
  'use strict';

  const fields = Object.freeze(['order_id', 'ordered_at', 'sku', 'quantity', 'unit_price', 'currency']);
  const limits = Object.freeze({ bytes: 5 * 1024 * 1024, rows: 25000, columns: 64, cell: 8192 });
  const currencies = Object.freeze('USD EUR GBP CAD AUD JPY VND THB SGD NZD HKD INR CNY CHF KRW PHP MYR IDR MXN BRL ZAR SEK NOK DKK PLN AED TWD TRY ILS CZK'.split(' '));
  const whole = new Set(['JPY', 'VND', 'KRW']);
  const threshold = Object.freeze({ score: 0.70, margin: 0.18 });
  const now = () => globalThis.performance?.now() ?? Date.now();
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const unique = values => new Set(values).size === values.length;
  const asFields = fn => Object.fromEntries(fields.map((f, i) => [f, fn(f, i)]));

  // The header alone determines the dialect. Commas in decimal amounts
  // elsewhere in the file must never outvote the true separator.
  function sniff(text) {
    const options = new Map([[',', 0], [';', 0], ['\t', 0], ['|', 0]]);
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') i++;
        else quoted = !quoted;
      } else if (!quoted) {
        if (ch === '\n' || ch === '\r') break;
        if (options.has(ch)) options.set(ch, options.get(ch) + 1);
      }
    }
    const sorted = [...options].sort((a, b) => b[1] - a[1]);
    assert(sorted[0][1] > 0, 'Expected a header with comma, semicolon, tab or pipe delimiters.');
    assert(sorted[0][1] > sorted[1][1], 'Ambiguous delimiter in the header. Quote any punctuation inside names.');
    return sorted[0][0];
  }

  function parse(text) {
    assert(typeof text === 'string' && text.length, 'Choose a non-empty CSV file.');
    assert(text.length <= limits.bytes && new TextEncoder().encode(text).length <= limits.bytes, 'File exceeds the 5 MiB limit.');
    assert(text.trim(), 'Choose a non-empty CSV file.');
    assert(!/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFD]/u.test(text), 'Expected UTF-8 text without binary data or replacement characters.');
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const delimiter = sniff(text), records = [];
    let row = [], value = '', quoted = false, closed = false;
    function endCell() {
      assert(row.length < limits.columns, 'More than 64 columns in record ' + (records.length + 1) + '.');
      row.push(value);
      value = '';
      closed = false;
    }
    function endRecord() {
      endCell();
      assert(records.length <= limits.rows, 'More than 25,000 data records. Split the file first.');
      records.push(row);
      row = [];
    }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch !== '"') value += ch;
        else if (text[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === delimiter) endCell();
      else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        endRecord();
      } else if (closed) throw new Error('Unexpected character after quote in record ' + (records.length + 1) + '.');
      else if (ch === '"') {
        assert(value === '', 'Unexpected quote in record ' + (records.length + 1) + '.');
        quoted = true;
      } else value += ch;
      assert(value.length <= limits.cell, 'Cell exceeds 8,192 characters in record ' + (records.length + 1) + '.');
    }
    assert(!quoted, 'Unclosed quoted field at the end of the file.');
    if (closed || value || row.length) endRecord();
    const headers = records.shift().map(h => h.trim());
    assert(headers.every(h => h && h.length <= 256), 'Each header must be non-empty and at most 256 characters.');
    assert(records.length, 'Header found, but there are no data records.');
    return { headers, delimiter, rows: records };
  }

  // Rectangular maximum-weight matching. State = the subset of six target
  // fields already assigned. Each input column can be skipped or used once.
  // A constrained rerun excluding the chosen edge measures each decision's
  // regret against the best complete alternative, including column swaps.
  function optimize(scores, width, pins, skip = -1, excluded = -1) {
    const size = 1 << fields.length;
    const dp = new Array(size).fill(null);
    const initial = { score: 0, cols: fields.map(() => -1) };
    const used = new Set();
    let mask = 0;
    fields.forEach((f, i) => {
      if (!Object.hasOwn(pins, f)) return;
      const col = pins[f];
      assert(Number.isInteger(col) && col >= 0 && col < width, 'Invalid source index for ' + f + '.');
      assert(!used.has(col), 'Choose a separate source column for each field.');
      mask |= 1 << i;
      used.add(col);
      initial.cols[i] = col;
      initial.score += scores[f][col];
    });
    dp[mask] = initial;
    for (let col = 0; col < width; col++) {
      if (used.has(col)) continue;
      // Adding a bit raises the state index, so a descending scan cannot
      // reuse a column that was just assigned in this iteration.
      for (let state = size - 2; state >= 0; state--) {
        const old = dp[state];
        if (!old) continue;
        for (let i = 0; i < fields.length; i++) {
          if ((state & (1 << i)) || (i === skip && col === excluded)) continue;
          const next = state | (1 << i), score = old.score + scores[fields[i]][col];
          if (dp[next] && dp[next].score >= score - 1e-12) continue;
          const cols = old.cols.slice();
          cols[i] = col;
          dp[next] = { cols, score };
        }
      }
    }
    return dp[size - 1];
  }

  function plan(scores, width, pins = {}) {
    assert(pins && typeof pins === 'object' && Object.keys(pins).every(f => fields.includes(f)), 'Unknown target in mapping.');
    for (const f of fields) {
      const vector = scores?.[f];
      assert(Array.isArray(vector) && vector.length === width &&
        Array.from(vector).every(v => Number.isFinite(v) && v >= 0 && v <= 1), 'Invalid model output for ' + f + '.');
    }
    const best = optimize(scores, width, pins);
    const mapping = asFields((f, i) => best ? best.cols[i] : (pins[f] ?? -1));
    const confidence = asFields(f => scores[f][mapping[f]] ?? 0);
    const issues = [], unresolved = [];
    if (!best) issues.push('Provide at least six columns, one for each required field.');
    const margins = asFields((f, i) => {
      if (!best || Object.hasOwn(pins, f)) return null;
      const other = optimize(scores, width, pins, i, mapping[f]);
      const margin = other ? Math.max(0, best.score - other.score) : null;
      const low = confidence[f] < threshold.score;
      if (low || (margin !== null && margin + 1e-12 < threshold.margin)) {
        issues.push(f + (low ? ' needs a confirmed source.' : ' has competing source columns.'));
        unresolved.push(f);
      }
      return margin;
    });
    return { mapping, confidence, issues, unresolved, margins };
  }

  function validDate(y, m, d) {
    if (y < 1000 || y > 9999 || m < 1 || m > 12 || d < 1) return false;
    const leap = !(y % 4) && (!!(y % 100) || !(y % 400));
    return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }
  const iso = (y, m, d) => [y, String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-');
  function dates(value) {
    const first = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(value);
    if (first) {
      const [y, m, d] = [+first[1], +first[3], +first[4]];
      return validDate(y, m, d) ? { iso: iso(y, m, d) } : {};
    }
    const last = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4})$/.exec(value);
    if (!last) return {};
    const [a, b, y] = [+last[1], +last[3], +last[4]];
    return {
      DMY: validDate(y, b, a) ? iso(y, b, a) : null,
      MDY: validDate(y, a, b) ? iso(y, a, b) : null
    };
  }
  function evidence(parsed, map, request, contract) {
    assert(['auto', 'hold', 'DMY', 'MDY'].includes(request), 'Date order must be auto, hold, DMY or MDY.');
    // A rejected row must never disambiguate a different order. Count all
    // identifiable siblings, even malformed ones. Only standalone, otherwise
    // valid anchors may vote. Contrary signals can still veto inference.
    let DMY = 0, MDY = 0, ambiguous = 0, excludedAnchors = 0;
    let seenDay = false, seenMonth = false;
    const keys = new Map();
    for (const row of parsed.rows) {
      const key = keyOf(row[map.order_id]?.trim(), row[map.sku]?.trim());
      keys.set(key, (keys.get(key) || 0) + 1);
    }
    for (const row of parsed.rows) {
      if (row.length !== parsed.headers.length) continue;
      const pair = dates(row[map.ordered_at].trim());
      if (pair.DMY && pair.MDY && pair.DMY !== pair.MDY) ambiguous++;
      if (!!pair.DMY === !!pair.MDY) continue;
      if (pair.DMY) seenDay = true;
      else seenMonth = true;
      const anchor = project(row, parsed.headers.length, map, 'hold', contract);
      if (anchor.reasons.length || keys.get(anchor.key) !== 1) { excludedAnchors++; continue; }
      if (pair.DMY) DMY++;
      else MDY++;
    }
    const detected = seenDay && seenMonth ? 'mixed' : DMY ? 'DMY' : MDY ? 'MDY' : 'unknown';
    return { DMY, MDY, ambiguous, excludedAnchors, detected, dateOrder: request === 'auto' ? detected : request };
  }
  function normalizeDate(value, order) {
    const pair = dates(value);
    if (pair.iso) return pair.iso;
    if (order === 'DMY' || order === 'MDY') return pair[order] || null;
    // The hold policy deliberately ignores evidence from neighboring rows.
    // Mixed or absent evidence in auto mode uses the same per-row decision.
    if (pair.DMY && pair.MDY && pair.DMY !== pair.MDY) return 'ambiguous';
    return pair.DMY || pair.MDY || null;
  }

  // Parse monetary strings lexically to avoid rounding binary floats.
  const symbols = new Map([['$', 'USD CAD AUD SGD NZD HKD MXN'], ['€', 'EUR'], ['£', 'GBP'],
    ['¥', 'JPY CNY'], ['₫', 'VND'], ['฿', 'THB'], ['₹', 'INR'], ['₩', 'KRW'], ['₱', 'PHP']]);
  function money(raw, code) {
    let value = raw;
    const token = /^(?:[A-Za-z]{3}|[$€£¥₫฿₹₩₱])|(?:[A-Za-z]{3}|[$€£¥₫฿₹₩₱])$/u.exec(value);
    if (token) {
      const match = token[0].toUpperCase();
      const compatible = symbols.has(match) ? symbols.get(match).split(' ').includes(code) : code === match;
      if (!compatible) return 'conflict';
      value = value.replace(token[0], '').trim();
    }
    value = value.replace(/[\u00a0\u202f]/g, ' ');
    if (!/^[0-9][0-9., ]*$/.test(value)) return null;
    let frac = '00';
    const decimals = /[.,](\d{1,2})$/.exec(value);
    if (decimals) {
      frac = decimals[1].padEnd(2, '0');
      value = value.slice(0, -decimals[0].length);
      if (value.includes(decimals[0][0])) return null;
    } else if (/^\d{1,3}[.,]\d{3}$/.test(value)) return 'ambiguous';
    if (/^\d{1,3}([., ])\d{3}(?:\1\d{3})*$/.test(value)) value = value.replace(/[., ]/g, '');
    if (!/^\d+$/.test(value)) return null;
    value = value.replace(/^0+(?=\d)/, '');
    if (value.length > 12 || (whole.has(code) && frac !== '00')) return null;
    return value + '.' + frac;
  }

  const formula = /^[\s\u200B-\u200F\u2060]*[=+@\-＝＋＠－]/u;
  const validId = v => !!v && v.length <= 128 && !formula.test(v) && !/[\x00-\x1f\x7f\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/u.test(v);
  const keyOf = (id, sku) => JSON.stringify([id, sku]);
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

  // A field can have a strong type match but describe a different transaction.
  // Pins confirm a source; they never convert units or exchange currencies.
  const words = label => String(label || '')
    .normalize('NFKD').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const scaledUnits = h => /\b(?:hundreds?|thousands?|millions?|billions?|dozens?|nghin|ngan|trieu|x ?[1-9]0+|10+ ?x|10+k)\b/.test(h);
  function priceContract(label, quantityLabel) {
    const h = words(label);
    const codes = new Set(h.toUpperCase().split(' ').filter(t => currencies.includes(t)));
    const scaled = /\b(?:cents?|centimes?|pence|pennies|minor units?|micros?|mills?|thousands?|nghin|ngan|trieu)\b/.test(h) || String(label).includes('¢');
    const markers = [...String(label).normalize('NFKC').matchAll(/\p{Sc}/gu)].map(m => m[0]);
    const quantityScaled = scaledUnits(words(String(quantityLabel).replace(/[×*]/g, ' x ')));
    return {scaled: scaled || scaledUnits(h), codes, markers, quantityScaled};
  }
  // Contract of the six-field output: each price is in major currency units
  // for ONE item, and the quantity is a count of those same items. A high
  // classification score, column pin or balanced total cannot prove a scale.
  const itemUnit = /^(?:each|eaches|ea|unit|units|item|items|pc|pcs|pce|piece|pieces|cai|chiec|san pham|don vi|unidad|unidades|unite|unites|stuck)$/;
  const uomHeader = /^(?:(?:qty|quantity|order|ordered|sales|purchase|base|billing|pricing|selling|price|item|product|line) )?(?:u ?o ?m|u ?of ?m|unit of meas(?:ure(?:ment)?)?|measur(?:ing|ement) unit|unit code|dvt|d v t|don vi(?: tinh)?|unite de mesure|unidad de medida|mengeneinheit)(?: code|id)?$/;
  const basisHeader = /^(?:price basis|pricing basis|price per|price scaling|unit multiplier|price scale|quantity scale|price unit factor|pricing unit quantity|price base quantity|price basis quantity|price unit quantity|pricing quantity|quantity per price|order price unit|price denominator|price factor|price divisor|price multiplier|per quantity|per qty|peinh|so luong tinh gia)$/;
  function unitColumn(label, isMapped) {
    const h = words(label);
    // Price Unit can be the price itself or a separate SAP-style divisor.
    // A second field with that label cannot be assumed to be decoration.
    if (basisHeader.test(h) || (!isMapped && h === 'price unit')) return 'basis';
    if (!isMapped && /^(?:(?:qty|quantity|order|base|sales|purchase|pricing|measure|selling|item) )?units$/.test(h)) return 'unit';
    if (uomHeader.test(h) || /^(?:(?:qty|quantity|order|base|sales|purchase|pricing|measure|selling|item) )?unit$/.test(h)) return 'unit';
    return '';
  }

  // Use an allowlist for the actual cells. Removing punctuation here would
  // mistakenly turn e.g. EA% into EA. Only normalize case and accents.
  function validBasis(value, kind) {
    if (!value || value.length > 48) return false;
    const v = value.trim().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .replace(/Đ/g,'D').toLowerCase().replace(/đ/g,'d').replace(/ +/g,' ');
    return itemUnit.test(v) || (kind === 'basis' && /^1(?:[.,]0+)?$/.test(v));
  }

  const nonItems = /\b(?:cartons?|ctns?|cartons?qty|qtycartons?|casepacks?|reams?|sleeves?|boxes|box|bx|cases?|cs|packs?|packets?|packages?|pkgs?|pks?|multipacks?|pallets?|pals?|bundles?|bags?|sets?|pairs?|trays?|lots?|crates?|bottles?|rolls?|sacks?|dz|doz|dzns?|thung|hop|kien|goi|chuc|ta|bo|cap|lo|cajas?|bultos?|paquetes?|docenas?|colis|boites?|caisses?|douzaines?|kartons?|kartone?|kisten?|packungen?|dutzend|cartoes|caixas?|confezioni|kg|kgs|kilograms?|grams?|g|mg|kilos?|tonnes?|tons?|lbs?|pounds?|oz|ounces?|lb|l|ml|lit(?:er|re)s?|gal|gallons?|m|cm|mm|met(?:er|re)s?|ft|feet|yards?|hours?|hrs?|days?|weight|volume|net weight)\b/;
  const nonOrder = /\b(?:cancel(?:led|ed|lations?|ation|ling|ing)?|void(?:ed)?|refund(?:ed|s)?|returns?|returned|rejected|rejection|reversed|huy|tra lai|hoan tra|annul(?:e|ee|ation)|cancelacion|cancelado|storno|stornierung)\b/;
  const nonOrderDate = /\b(?:promised|requested|estimated|expected|packed|fulfilled|arrival|expiry|delivered|dispatched|ship|shipped|shipment|shipping|scheduled|received|delivery|due|updated|modified|paid|payment|giao|livraison|entrega)\b/;
  const nonOrderCount = /\b(?:backorders?|backordered|remaining|inventory|stock|shipped|shipment|received|delivered|fulfilled|packed|outstanding|available|da giao|ton kho)\b/;
  const nonUnitPrice = /\b(?:line total|order total|subtotal|extended price|total price|line amount|line price|price total|total cost|centavos?|centimos?|minor currency units?|paise|paisa|pennys?|basis points?|bps|phan tram|tram)\b/;

  function unsafeBasis(label, price) {
    const raw = label.normalize('NFKC');
    const h = words(raw.replace(/[×*]/g,' x ').replace(/[/⁄∕]/g,' per ')
      .replace(/([a-zA-Z])(\d)/g,'$1 $2').replace(/(\d)([a-zA-Z])/g,'$1 $2'));
    if (nonItems.test(h) || scaledUnits(h) || /[%‰‱箱包盒打吨公斤千克]/.test(raw)) return true;
    // Unknown annotated bases must be resolved before export. A currency
    // still has to agree with the source cell at projection time.
    for (const tag of raw.matchAll(/\(([^()]*)\)|\[([^\[\]]*)\]/g)) {
      const annotation = (tag[1] ?? tag[2]).trim();
      if (price && (symbols.has(annotation) || currencies.includes(annotation.toUpperCase()))) continue;
      if (!validBasis(annotation,'unit')) return true;
    }
    if (nonOrder.test(h) || (price ? nonUnitPrice.test(h) : nonOrderCount.test(h))) return true;
    // Numeric multipliers are not conversion instructions. Preserve an
    // explicitly numbered source (Unit price 1/2 in separate columns).
    if (/\d/.test(h) && !(price && /^(?:unit price|price|unit cost) [12]$/.test(h) &&
        !/[×*/⁄∕]/.test(raw))) return true;
    // Reject novel denominators, including e.g. /ream and per sleeve.
    const denominator = /\b(?:per|por|par|je|pro|cho|moi|for|x)\b(?: (.*))?$/.exec(h);
    if (!denominator) return false;
    const suffix = (denominator[1] || '').split(' ');
    if (currencies.includes(suffix.at(-1).toUpperCase())) suffix.pop();
    return !price || !itemUnit.test(suffix.join(' '));
  }

  function basisIssue({headers, rows, mapping}, compare) {
    const q = headers[mapping.quantity] || '', d = words(headers[mapping.ordered_at]);
    if (unsafeBasis(q, false))
      return 'Quantity basis unclear in column ' + (mapping.quantity + 1) + '. Confirm individual items with the supplier and normalize upstream.';
    if (nonOrder.test(d) || nonOrderDate.test(d))
      return 'Order date basis unclear in column ' + (mapping.ordered_at + 1) + '. Supply the date the order was placed.';
    const mapped = new Set(Object.values(mapping));
    for (let i = 0; i < headers.length; i++) {
      const label = headers[i];
      const kind = unitColumn(label, mapped.has(i));
      if (kind) {
        if (mapped.has(i) || rows.some(row => !validBasis(row[i],kind)))
          return 'Unit declaration unclear in column ' + (i+1) + '. Confirm one item per price and normalize the entire file upstream.';
        continue;
      }
      // A subtotal compares both price sources, including the losing one.
      if (i !== mapping.unit_price && !(compare && /\b(?:price|cost|amount|rate|prix|preis|precio|gia)\b/.test(words(label)))) continue;
      if (unsafeBasis(label,true) || priceContract(label,q).scaled)
        return 'Price basis unclear in column ' + (i+1) + '. Supply a major-currency price for one item. Verify the conversion upstream.';
    }
    return '';
  }

  function reviewSemantics(parsed, assignment, compare) {
    const unitIssue = basisIssue({...parsed,mapping:assignment.mapping}, compare || assignment.unresolved.includes('unit_price'));
    if (unitIssue) {
      assignment.unitIssue = unitIssue;
      assignment.issues = [unitIssue];
    }
    return assignment;
  }

  function project(row, width, map, order, contract) {
    const reasons = [];
    if (row.length !== width) {
      // Even a structurally broken row is evidence against publishing a
      // sibling when both key positions are present and identifiable.
      const id = row[map.order_id]?.trim(), sku = row[map.sku]?.trim();
      const key = validId(id) && validId(sku) ? keyOf(id, sku) : null;
      return { key, reasons: ['Expected ' + width + ' columns, found ' + row.length + '.'] };
    }
    const [id, rawDate, sku, rawQty, rawPrice, rawCode] = fields.map(f => row[map[f]].trim());
    const key = validId(id) && validId(sku) ? keyOf(id, sku) : null;
    if (!validId(id)) reasons.push('Missing or unsafe order ID');
    if (!validId(sku)) reasons.push('Missing or unsafe SKU');
    const date = normalizeDate(rawDate, order);
    if (!date) reasons.push('Invalid order date');
    if (date === 'ambiguous') reasons.push('Ambiguous date · choose DMY or MDY');
    const qty = /^(\d+)(?:[.,]0{1,2})?$/.exec(rawQty)?.[1]?.replace(/^0+(?=\d)/, '');
    if (!qty || qty === '0' || qty.length > 9) reasons.push('Quantity must be a positive integer up to 999999999');
    const code = rawCode.toUpperCase();
    if (!currencies.includes(code)) reasons.push('Missing or unsupported currency');
    if (contract.quantityScaled) reasons.push('Quantity header declares scaled units. Convert upstream to individual units.');
    if (contract.scaled) reasons.push('Unit price header declares scaled units. Convert upstream to major currency units.');
    if (contract.markers.some(marker => !symbols.get(marker)?.split(' ').includes(code)) ||
        contract.codes.size > 1 || (contract.codes.size === 1 && !contract.codes.has(code)))
      reasons.push('Unit price header conflicts with currency');
    const price = money(rawPrice, code);
    if (!price) reasons.push('Invalid unit price');
    if (price === 'conflict') reasons.push('Unit price conflicts with currency');
    if (price === 'ambiguous') reasons.push('Ambiguous price separator');
    return { key, reasons, values: [id, date, sku, qty, price, code] };
  }

  function reconcile(parsed, mapping, projected) {
    const groups = new Map(), conflicts = new Set();
    projected.forEach(({ key, reasons, values }, i) => {
      if (!key) return;
      if (!groups.has(key)) groups.set(key, i);
      else {
        const first = projected[groups.get(key)];
        if (first.reasons.length || reasons.length || !same(first.values, values)) conflicts.add(key);
      }
    });
    const clean = [], sourceLines = [], quarantine = [], duplicates = [], changes = [];
    projected.forEach(({ key, values, reasons }, i) => {
      const row = parsed.rows[i], line = i + 2;
      if (conflicts.has(key)) reasons.push('Conflict on order ID + SKU');
      if (reasons.length) quarantine.push({ line, row, reasons });
      else if (groups.get(key) !== i) duplicates.push({ line, of: groups.get(key) + 2, row });
      else {
        clean.push(values);
        sourceLines.push(line);
        fields.forEach((field, j) => {
          const before = row[mapping[field]], after = values[j];
          if (before !== after) changes.push({ line, field, before, after });
        });
      }
    });
    return { clean, sourceLines, quarantine, duplicates, changes };
  }

  // Release gate: reconstruct expected values from source and validate the
  // emitted representation using separate syntax, calendar and range checks.
  // This is deliberately callable on deserialized reports, too.
  function verify(result) {
    const { rows, headers, mapping, clean, sourceLines, quarantine, duplicates, changes, dateOrder } = result;
    const check = (condition, message) => assert(condition, 'Release blocked: ' + message);
    check(result.status === 'ready', 'no complete plan');
    check(['unknown', 'mixed', 'hold', 'DMY', 'MDY'].includes(dateOrder), 'invalid date order');
    const indices = fields.map(f => mapping[f]);
    check(unique(indices) && indices.every(i => Number.isInteger(i) && i >= 0 && i < headers.length), 'invalid field assignment');
    const basis = basisIssue(result, !!result.comparison);
    check(!basis, basis);
    check(clean.length === sourceLines.length, 'missing source links');
    check(clean.length + quarantine.length + duplicates.length === rows.length, 'row imbalance');
    const contract = priceContract(headers[mapping.unit_price], headers[mapping.quantity]);
    const visited = new Set(), accepted = new Map(), keys = new Set(), held = new Set();
    let changeIndex = 0;
    function source(line) {
      check(Number.isInteger(line) && line >= 2 && line < rows.length + 2 && !visited.has(line), 'reused or invalid source link');
      visited.add(line);
      return rows[line - 2];
    }
    clean.forEach((cells, i) => {
      const line = sourceLines[i], raw = source(line);
      const [id, date, sku, qty, amount, currency] = cells;
      check(cells.length === 6 && cells.every(v => typeof v === 'string' && v === v.trim() && !formula.test(v)), 'invalid output cells');
      check(validId(id) && validId(sku) && !keys.has(keyOf(id, sku)), 'unsafe or repeated line identity');
      const time = Date.parse(date + 'T00:00:00Z');
      check(/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) && Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date, 'date outside calendar');
      check(/^[1-9]\d{0,8}$/.test(qty), 'quantity outside contract');
      check(/^(?:0|[1-9]\d{0,11})\.\d{2}$/.test(amount) && currencies.includes(currency) &&
        (!whole.has(currency) || amount.endsWith('.00')), 'money outside contract');
      const predicted = project(raw, headers.length, mapping, dateOrder, contract);
      check(!predicted.reasons.length && same(predicted.values, cells), 'source mismatch');
      keys.add(keyOf(id, sku));
      accepted.set(line, cells);
      cells.forEach((after, j) => {
        const field = fields[j], before = raw[indices[j]];
        if (before !== after) {
          const edit = changes[changeIndex++];
          check(edit && edit.line === line && edit.field === field &&
            edit.before === before && edit.after === after, 'change log mismatch');
        }
      });
    });
    for (const { line, of, row } of duplicates) {
      const raw = source(line);
      const replay = project(raw, headers.length, mapping, dateOrder, contract);
      check(of < line && same(raw, row) && accepted.has(of) && !replay.reasons.length &&
        same(replay.values, accepted.get(of)), 'invalid duplicate link');
    }
    for (const { line, row, reasons } of quarantine) {
      const raw = source(line);
      check(reasons.length > 0 && same(raw, row), 'unexplained or changed hold');
      const id = raw[mapping.order_id]?.trim(), sku = raw[mapping.sku]?.trim();
      if (validId(id) && validId(sku)) held.add(keyOf(id, sku));
    }
    for (const key of held) check(!keys.has(key), 'held key also released');
    check(visited.size === rows.length, 'missing source records');
    check(changes.length === changeIndex, 'change log mismatch');
    if (Array.isArray(result.trace) && result.trace.some(t => t?.tool === 'subtotal.match' && t.status === 'ok'))
      check(result.comparison?.available, 'missing subtotal comparison');
    if (result.comparison) {
      const {comparison} = result;
      check(Array.isArray(comparison.candidates) && comparison.candidates.length === 2 &&
        comparison.candidates.every(c => c && Number.isInteger(c.column)), 'invalid alternatives');
      const order = ['DMY', 'MDY'].includes(result.dateOrder) ? result.dateOrder : 'hold';
      // Reclassify the original input. The audit must not trust a score that
      // was edited to make a third candidate look like harmless metadata.
      const {scores} = globalThis.MendMapper.infer(headers, rows);
      check(same(scores.unit_price, result.scores?.unit_price || []), 'price scores changed');
      const replay = projectPrices({...result, scores}, order);
      check(comparison.available === true && replay.available &&
        Array.isArray(comparison.metadataColumns ?? []) &&
        same(replay.metadataColumns ?? [], comparison.metadataColumns ?? []) &&
        replay.currency === comparison.currency &&
        replay.difference === comparison.difference && replay.candidates.every((expected,i) => {
          const actual = comparison.candidates[i];
          return expected.column === actual.column && expected.total === actual.total && expected.score === actual.score;
        }), 'alternative price evidence mismatch');
      const decision = matchTotal(comparison, comparison.controlTotal);
      check(!decision.issues.length && decision.column === mapping.unit_price &&
        comparison.selected === decision.column && clean.length === rows.length &&
        comparison.lines === clean.length && comparison.controlTotal === clean[0][5] + ' ' + decimal(subtotal(clean)),
        'supplier subtotal or selected source mismatch');
    }
    return true;
  }

  function csv(headers, rows) {
    function cell(value) {
      let text = String(value ?? '');
      // Spreadsheet safety also applies to untrusted quarantine data and
      // header names. Quoting alone does not neutralize a formula.
      if (formula.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
      return /[",;|\t\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
    }
    return [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  // Compare two *complete* projections without publishing either one. All
  // arithmetic uses hundredths of a major currency unit, including whole-only
  // currencies (whose fractional digits must both be zero).
  const decimal = units => (units / 100n) + '.' + String(units % 100n).padStart(2, '0');
  function subtotal(clean) {
    let sum = 0n;
    for (const row of clean) {
      assert(row[5] === clean[0][5], 'A subtotal requires one currency.');
      sum += BigInt(row[3]) * BigInt(row[4].replace('.', ''));
    }
    return sum;
  }
  function comparePrices(base, options) {
    const {headers, margins, unresolved} = base;
    const skip = reason => ({available:false, reason});
    if (headers.length < 7 || headers.length > limits.columns || !same(unresolved, ['unit_price']) ||
        margins.unit_price === null || margins.unit_price >= threshold.margin)
      return skip('A subtotal requires two competing prices and five resolved fields.');
    const order = !options.dateOrder || options.dateOrder === 'auto' ? 'hold' : options.dateOrder;
    assert(['hold','DMY','MDY'].includes(order), 'Invalid date order.');
    return projectPrices(base, order);
  }

  // A weak price score alone never makes a column safe to ignore. Only
  // known metadata names with non-monetary cells can leave the projection.
  const metadataName = /^(?:warehouse|region|location|zone|branch|store|site|bin|aisle|route|department|city|state|country|province|channel|vendor|supplier|customer|batch|category|tags?|notes?|comments?|metadata)(?: (?:name|id|code|ref))?(?: ?[0-9]+)?$/;
  function metadataOnly(label, column, rows, scores) {
    if (!metadataName.test(words(label)) || /[^A-Za-z0-9 _-]/.test(label)) return false;
    if (fields.some(f => scores[f][column] >= threshold.score)) return false;
    // Check all rows, including rows beyond the model's 128-row sample.
    return rows.every(row => {
      const value = row[column]?.trim() ?? '';
      return !value || (validId(value) && !/[\p{Sc}¢%]|\d[.,]\d|[.,]\d+$/u.test(value) &&
        !value.toUpperCase().split(/[^A-Z]+/).some(token => currencies.includes(token)));
    });
  }
  // Narrower than general mapping. Explicit price names may have a source
  // qualifier and a currency. Unrecognized units and modifiers need review.
  const priceName = /^(?:(?:alt|alternate|alternative|primary|secondary) )?(?:unit price|unitprice|price|price unit|unit cost|unit amount|unit rate|item cost|item price|price per (?:unit|item|piece|pc)|each price|each cost|price each|price ea|unit sell price|sale price|sales price|retail price|net unit price|gross unit price|cost per unit|unit value|unit net|net price|selling price|base price|list price|amount each|cost each|prix|prix unitaire|einzelpreis|preis|precio|precio unitario|don gia|gia ban)(?: (?:alt|alternate|alternative|primary|secondary|a|b|1|2))?$/;
  function explicitPrice(label) {
    if (/[^\p{Script=Latin}0-9\p{Sc} ()_-]/u.test(label)) return false;
    const tokens = words(label).split(' ');
    if (currencies.includes(tokens.at(-1).toUpperCase())) tokens.pop();
    return priceName.test(tokens.join(' '));
  }

  function projectPrices(base, order) {
    const {headers, rows, mapping, scores} = base;
    const skip = reason => ({available:false, reason});
    if (headers.length < 7 || headers.length > limits.columns) return skip('Two complete options required.');
    const occupied = new Set(fields.filter(f => f !== 'unit_price').map(f => mapping[f]));
    const choices = [], metadataColumns = [];
    for (let i = 0; i < headers.length; i++) {
      if (occupied.has(i)) {
        if (scores.unit_price[i] >= threshold.score || explicitPrice(headers[i]))
          return skip('A non-price source also looks like a price. Check the mapping.');
        continue;
      }
      if (unitColumn(headers[i], true) || metadataOnly(headers[i], i, rows, scores)) {
        metadataColumns.push(i);
      } else if (scores.unit_price[i] >= threshold.score && explicitPrice(headers[i])) {
        choices.push(i);
      } else {
        return skip('Column ' + (i + 1) + ' needs review. Only explicit prices and recognized non-monetary metadata qualify.');
      }
    }
    if (choices.length !== 2 || !choices.includes(mapping.unit_price))
      return skip('A subtotal requires exactly two plausible unit prices.');
    const candidates = [];
    for (const column of choices) {
      const candidate = {...mapping, unit_price:column};
      const contract = priceContract(headers[column], headers[candidate.quantity]);
      const values = rows.map(row => project(row, headers.length, candidate, order, contract));
      const out = reconcile(base, candidate, values);
      if (out.clean.length !== rows.length)
        return skip('Every original row must pass both interpretations, without duplicates or inferred dates.');
      if (out.clean.some(row => row[5] !== out.clean[0][5]))
        return skip('Split the file into single-currency feeds first.');
      // Projections have no selection evidence of their own.
      verify({headers, rows, ...out, mapping:candidate, dateOrder:order, status:'ready'});
      candidates.push({column, score:scores.unit_price[column], total:decimal(subtotal(out.clean))});
    }
    const [a,b] = candidates.map(c => BigInt(c.total.replace('.', '')));
    return {available:true, currency:rows[0][mapping.currency].trim().toUpperCase(), candidates,
      difference:decimal(a > b ? a - b : b - a), lines:rows.length, selected:null,
      ...(metadataColumns.length ? {metadataColumns} : {})};
  }

  function matchTotal(comparison, control) {
    const blocked = reason => ({issues:[reason]});
    if (!comparison.available) return blocked(comparison.reason);
    if (typeof control !== 'string' || !/^[A-Z]{3} (?:0|[1-9]\d{0,26})\.\d{2}$/.test(control))
      return blocked('Use an ISO code and an exact subtotal, for example USD 773.50.');
    const [currency, amount] = control.split(' ');
    if (currency !== comparison.currency) return blocked('Supplier and order currencies differ.');
    const matches = comparison.candidates.filter(c => c.total === amount);
    if (matches.length !== 1) return blocked(matches.length ?
      'Both prices match the subtotal. Confirm the source with the supplier.' :
      'Neither price matches. Check the pre-tax subtotal and order lines.');
    return {column:matches[0].column, issues:[]};
  }

  function run(text, options = {}) {
    const trace = [];
    function tool(agent, name, execute, describe) {
      for (let attempt = 0; ; attempt++) {
        const start = now();
        const log = (status, detail) => trace.push({ agent, tool: name, status, detail, ms: +(now() - start).toFixed(3) });
        try {
          if (options.injectFault && name === 'model.infer' && attempt === 0) {
            const error = new Error('Injected transient failure. Retrying once.');
            error.transient = true;
            throw error;
          }
          const result = execute();
          log(result.issues?.length ? 'blocked' : 'ok', describe(result));
          return result;
        } catch (error) {
          if (error.transient && attempt === 0 && name === 'model.infer') {
            log('retry', error.message);
            continue;
          }
          log('blocked', error.message);
          error.trace = trace;
          throw error;
        }
      }
    }

    const parsed = tool('Intake', 'parse.csv', () => parse(text),
      p => p.rows.length + ' records · ' + p.headers.length + ' columns · ' + (p.delimiter === '\t' ? 'tab' : p.delimiter) + ' delimiter');
    const model = tool('Mapper', 'model.infer', () => {
      assert(globalThis.MendMapper?.infer, 'Mapping model unavailable.');
      return globalThis.MendMapper.infer(parsed.headers, parsed.rows);
    }, () => 'Scored ' + (fields.length * parsed.headers.length) + ' field–column pairs');
    const assignment = tool('Mapper', 'plan.assign', () => reviewSemantics(parsed, plan(model.scores, parsed.headers.length, options.mapping), options.controlTotal !== undefined),
      p => p.issues.length ? p.issues.join(' ') : 'Six unique sources · ' + Object.keys(options.mapping || {}).length + ' pinned');
    const base = {
      ...parsed, ...assignment, trace, scores: model.scores, model: model.model || 'unknown',
      verified: false, status: 'blocked', clean: [], sourceLines: [], quarantine: [], changes: [], duplicates: [], dateOrder: 'unknown'
    };
    const controlled = options.controlTotal !== undefined;
    if (base.unitIssue) {
      if (controlled || assignment.unresolved.includes('unit_price'))
        base.comparison = {available:false, reason:base.unitIssue};
      return base;
    }
    if (controlled || assignment.unresolved.includes('unit_price')) {
      const comparison = tool('Reconciler', 'price.compare', () => comparePrices(base, options),
        c => c.available ? c.currency + ' ' + c.candidates.map(x => x.total).join(' vs ') + ' · same ' + c.lines + ' lines' : c.reason);
      base.comparison = comparison;
      if (controlled) {
        const decision = tool('Reconciler','subtotal.match',() => matchTotal(comparison, options.controlTotal),
          d => d.issues[0] || 'Only column ' + (d.column + 1) + ' matches the supplied subtotal.');
        if (decision.issues.length) {
          base.issues = decision.issues;
          return base;
        }
        const pins = {...options.mapping, unit_price:decision.column};
        const confirmed = tool('Mapper','plan.recheck', () =>
          reviewSemantics(parsed, plan(model.scores, parsed.headers.length, pins), true),
          p => p.issues.join(' ') || 'Rechecked the other five assignments.');
        const stable = fields.every(f => f === 'unit_price' || confirmed.mapping[f] === assignment.mapping[f]);
        if (!stable || confirmed.issues.length) {
          base.issues = ['The remaining assignments changed. Confirm the mapping with the supplier.'];
          return base;
        }
        comparison.selected = decision.column;
        comparison.controlTotal = options.controlTotal;
        Object.assign(base, confirmed);
      }
    }
    if (base.issues.length) return base;

    const { mapping } = base;
    const contract = priceContract(parsed.headers[mapping.unit_price], parsed.headers[mapping.quantity]);
    const dateEvidence = tool('Repair', 'date.evidence', () => evidence(parsed, mapping, options.dateOrder ?? 'hold', contract),
      d => d.DMY + ' DMY · ' + d.MDY + ' MDY · ' + d.ambiguous + ' ambiguous · ' + d.excludedAnchors + ' anchors excluded · order ' + d.dateOrder);
    const projected = tool('Repair', 'rows.normalize',
      () => parsed.rows.map(row => project(row, parsed.headers.length, mapping, dateEvidence.dateOrder, contract)),
      p => p.filter(v => !v.reasons.length).length + ' records passed field checks');
    const output = tool('Repair', 'keys.reconcile', () => reconcile(parsed, mapping, projected),
      o => o.clean.length + ' ready · ' + o.quarantine.length + ' held · ' + o.duplicates.length + ' duplicates');
    const report = { ...base, ...output, status: 'ready', dateOrder: dateEvidence.dateOrder, dateEvidence };
    report.verified = tool('Verifier', 'release.verify', () => verify(report),
      () => parsed.rows.length + ' source records accounted for · ' + output.changes.length + ' changes checked');
    return report;
  }

  globalThis.MendEngine = Object.freeze({ fields, limits, currencies, threshold, parse, plan, verify, csv, run });
})();
