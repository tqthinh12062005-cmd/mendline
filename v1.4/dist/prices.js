// Present totals as exact strings. Bar lengths are a visual aid only.
function priceSummary(report, input) {
  const c = report.comparison;
  const largest = Math.max(...c.candidates.map(x => Number(x.total)));
  const items = c.candidates.map(x=>{
    const selected = x.column === c.selected;
    const ratio = largest ? Number(x.total)/largest*100 : 0;
    return `<div class="quote ${selected?'chosen':''}">
      <div class="quote-line"><span>${selected?icon('check',17):''}${x.column+1} · ${esc(report.headers[x.column])}</span>
      <strong>${c.currency} ${x.total}</strong></div>
      <div class="quote-track"><i style="width:${ratio.toFixed(2)}%"></i></div>
      <div class="score">Model score ${x.score.toFixed(4)}${selected?' · Matches supplier subtotal':''}</div>
    </div>`;
  }).join('');
  const before = c.selected == null;
  return `<div class="quote-title">
      <button class="source" data-act="import">${icon('csv',18)}<span>${esc(input.name)}</span>${icon('chevron',16)}</button>
      <small>${before?'Difference between totals':'Verified subtotal'}</small>
      <h2>${before?c.currency+' '+c.difference:esc(c.controlTotal)}</h2>
      <div class="verified">${icon(before?'review':'shield')}${fmt(c.lines)} rows · ${before?'Export blocked':'Column '+(c.selected+1)+' selected'} · ${input.sample?'Sample data':'Your data'}</div>
    </div><div class="quote-chart">${items}</div>`;
}

function controlPanel(report, input, opts) {
  const c = report.comparison;
  if (!c?.available) return '';
  const fixture = input.sample && ['birch_prices.csv','birch_warehouse.csv'].includes(input.name);
  if (c.selected != null) {
    return `<div class="control-panel cleared" role="status"><div><h2>${icon('ready')} Only column ${c.selected+1} matches</h2>
    <p>The total agrees across ${fmt(c.lines)} rows. Offsetting errors can still pass. <a href="release.html">Verify approved lines</a></p></div>
    <div class="actions">${btn('trace','Inspect trace','trace','outline')}${btn('reset','Compare again','refresh','link')}</div></div>`;
  }
  const error = opts.controlTotal !== undefined;
  const message = fixture
    ? 'The sample supplier confirms USD 773.50 for these 10 lines. Try 773.51 to test a mismatch.'
    : 'Use a separately confirmed amount for all items before tax, freight or discounts.';
  return `<div class="control-panel">
    <div><h2><label for="controlAmount">Check the supplier subtotal</label></h2>
    <p>${message} ${fixture?'<a href="inspect.html#replay">Run seven checks</a> · <a href="release.html">Test offsetting errors</a>':''}</p>${error?`<p class="warn" role="alert">${esc(report.issues.join(' '))}</p>`:''}</div>
    <form id="matchPrice"><label class="amount"><span>${c.currency}</span><input id="controlAmount" placeholder="0.00" inputmode="decimal" autocomplete="off" maxlength="30" required value="${esc(opts.controlTotal?.split(' ')[1]??(fixture?'773.50':''))}"></label>
      <button class="primary" type="submit">${icon('shield')}Verify subtotal</button></form></div>`;
}
function compareSubmit(event) {
  event.preventDefault();
  if (active || !r.comparison?.available) return;
  const amount = $('#controlAmount').value.trim();
  if (!/^(?:0|[1-9]\d{0,26})\.\d{2}$/.test(amount)) {
    $('#controlAmount').setCustomValidity('Enter a nonnegative amount with two decimal places, such as 773.50.');
    $('#controlAmount').reportValidity();
    return;
  }
  const controlTotal = r.comparison.currency+' '+amount;
  run(source, {...options, controlTotal, injectFault:false}, 'ready');
}
