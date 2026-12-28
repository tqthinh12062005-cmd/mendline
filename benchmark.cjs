'use strict';
require('./mapper.js');
require('./engine.js');
require('./evaluation.js');
const {breakdown, ...result} = MendEvaluation();
if(process.argv.includes('--details')) result.breakdown = breakdown;
console.log(JSON.stringify(result,null,2));
