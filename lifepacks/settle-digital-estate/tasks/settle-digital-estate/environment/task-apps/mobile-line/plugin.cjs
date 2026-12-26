'use strict';
// The hooks that Core calls. The rules of the App are in src/.
module.exports = { ...require('./src/model.cjs'), ...require('./src/operations.cjs'), ...require('./src/events.cjs') };
