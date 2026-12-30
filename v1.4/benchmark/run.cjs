'use strict';
require('../dist/mapper.js');
require('../dist/engine.js');
require('../dist/evaluation.js');
const {breakdown, ...result} = MendEvaluation();
// Each policy must have seen the same source feeds before printing a comparison.
const {exact, dictionary, mendline} = result.summary;
for (const control of [exact, dictionary]) {
  if (control.feeds !== mendline.feeds || control.expectedRows !== mendline.expectedRows) {
    throw new Error('Unpaired evaluation. Refusing to report results.');
  }
}
if (process.argv.includes('--details')) result.breakdown = breakdown;
console.log(JSON.stringify(result, null, 2));
