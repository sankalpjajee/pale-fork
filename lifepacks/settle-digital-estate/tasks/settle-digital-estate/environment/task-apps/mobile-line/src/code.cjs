'use strict';
// A closing has a reference, and a code belongs to the reference. The bank asks for the code and the mobile line shows
// it. Both work it out from the reference and a secret that stands in the records of each, so the code reaches the line
// without one App reading the other. Both Apps have the same copy of this file.
const crypto = require('node:crypto');

const digits = (text, count) => crypto.createHash('sha256').update(text).digest('hex').replace(/\D/g, '').slice(0, count);
// The code: the first six decimal digits in the hex digest of sha256(secret + reference).
const codeOf = (secret, reference) => digits(secret + reference, 6);
// A reference: "CL", the number of the start, and four digits that only the bank and the line can work out.
const referenceOf = (secret, number) => `CL-${number}-${digits(`${secret}CL-${number}`, 4)}`;
function isReference(secret, reference) {
  const m = /^CL-([1-9]\d{0,3})-\d{4}$/.exec(reference);
  return Boolean(m) && referenceOf(secret, Number(m[1])) === reference;
}

module.exports = { codeOf, referenceOf, isReference };
