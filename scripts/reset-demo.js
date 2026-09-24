const { createSeedState } = require('../src/seed');

const state = createSeedState();
console.log(`TRACE demo state initialized: ${state.cases.length} cases in ${state.dataset.name}.`);
console.log('The running server keeps its state in memory; use the Reset demo state button or POST /api/reset while it is running.');
