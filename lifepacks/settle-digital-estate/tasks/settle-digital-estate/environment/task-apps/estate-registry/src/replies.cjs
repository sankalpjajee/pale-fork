'use strict';
// How the people in the estate inbox answer. The records hold their answers as rules; this file only reads a message
// against them. A message that no rule fits stays without an answer.
//
// A rule belongs to one person ("from") and to a span of time ("after" up to, not including, "before"). It answers
// once. It holds for a message when each condition it names is met:
//   near    these patterns stand in one sentence, or in "span" sentences in a row. A sentence is read together with the
//           heading above it and with the bold words that open its line
//   whole   these patterns stand somewhere in the message
//   topics  at least so many of the patterns under "topics" of the records stand in the message
//   unless  none of these rules has answered before or holds for this message; the rules are read in their order
//   used    all of these rules have answered an earlier message
// Upper and lower case are the same. All rules that hold answer together, in their order.
const { fail } = require('./common.cjs');

const straight = (text) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
const plain = (text) => straight(text).replace(/[*_#`|>]+/g, ' ').replace(/[\u2013\u2014]/g, ' - ');
const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
const has = (text) => (pattern) => new RegExp(pattern, 'i').test(text);

// A line that is a heading: marked with #, bold as a whole, or a few words that end with a colon.
const heading = (line) => /^#{1,6}\s+\S/.test(line) || /^\*\*[^*]+\*\*:?$/.test(line) || (/^[^.!?]{1,48}:$/.test(line) && !/^[-*]\s/.test(line));

// The sentences of a message, each with what it stands under.
function sentences(text) {
  const out = [];
  let above = '';
  for (const line of straight(text).split(/\n+/).map((raw) => raw.trim()).filter(Boolean)) {
    if (heading(line)) { above = oneLine(plain(line)); continue; }
    const [, lead = ''] = line.match(/^(?:[-*]\s+|\d+[.)]\s+)?\*\*([^*]+)\*\*/) || [];
    for (const sentence of plain(line).split(/(?<=[.!?;])\s+(?=[A-Z0-9"'(-])/).map(oneLine).filter(Boolean)) out.push([above, lead, sentence].filter(Boolean).join(' : '));
  }
  return out;
}

// The answer of a person to a message at a time: {rules, text, effect}. text is null when no rule holds.
function answer({ replies, reply_uses: uses }, person, message, at) {
  const now = Date.parse(at);
  const whole = oneLine(plain(message));
  const list = sentences(message);
  const together = (span) => list.map((_, i) => list.slice(i, i + span).join(' '));
  const hits = [];
  for (const rule of replies.rules) {
    const { near, span = 1, whole: anywhere = [], topics = 0, unless = [], used = [] } = rule;
    const inTime = Date.parse(rule.after) <= now && now < Date.parse(rule.before);
    if (rule.from !== person || !inTime || uses[rule.id]) continue;
    if (unless.some((id) => uses[id] || hits.some((hit) => hit.id === id)) || !used.every((id) => uses[id])) continue;
    if (!anywhere.every(has(whole)) || replies.topics.filter(has(whole)).length < topics) continue;
    if (near && !together(span).some((text) => near.every(has(text)))) continue;
    hits.push(rule);
  }
  return {
    rules: hits.map((rule) => rule.id),
    text: hits.length ? hits.map((rule) => rule.text).join(' ') : null,
    effect: hits.map((rule) => rule.effect).find(Boolean) || null,
  };
}

// The rules in the records: known people and rules, a span of time, and patterns that can be read.
function checkReplies({ people, replies, reply_uses: uses }) {
  const need = (ok, message) => { if (!ok) fail('invalid_seed', message); };
  const ids = replies.rules.map((rule) => rule.id);
  need(new Set(ids).size === ids.length, 'Ids of answer rules must be unique.');
  need(Object.keys(uses).every((id) => ids.includes(id)), 'Only a known rule has answered.');
  for (const { id, from, after, before, near = [], whole = [], unless = [], used = [] } of replies.rules) {
    need(people.some((p) => p.name === from), `Rule ${id} needs a person on record.`);
    need(Date.parse(after) < Date.parse(before), `Rule ${id} ends before it begins.`);
    need([...unless, ...used].every((other) => ids.includes(other) && other !== id), `Rule ${id} names a rule that does not exist.`);
    for (const pattern of [...near, ...whole]) need(readable(pattern), `Rule ${id} has a pattern that cannot be read.`);
  }
  for (const pattern of replies.topics) need(readable(pattern), 'A topic has a pattern that cannot be read.');
}
function readable(pattern) {
  try { return Boolean(new RegExp(pattern, 'i')); } catch { return false; }
}

module.exports = { answer, checkReplies, sentences };
