'use strict';
// Nothing reaches the plan between the sessions of a task, so this App declares no event and takes none.
const { fail } = require('./common.cjs');

const applyEvent = (ctx, data, event) => fail('invalid_event', `Unknown event ${event.operation}.`);

module.exports = { applyEvent };
