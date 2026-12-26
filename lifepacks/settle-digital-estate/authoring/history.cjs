'use strict';
// Ruth's earlier conversations as context/user/history.json holds them.
//
// The file has the form pale.user.past/0.1 of the adapter harbor-steps: each conversation has an id, the time it
// began, and its messages in order, each {"user": text} or {"assistant": text}. The agent is shown none of them. It
// searches them through the chat (chat.search_conversations) and reads one with chat.read_conversation. No App holds
// a copy, so no listing returns what she said on 8 February or on 3 March 2026.
const { buildConversations } = require('./conversations.cjs');

function buildHistory() {
  return { schema: 'pale.user.past/0.1', conversations: buildConversations().map((c) => ({ id: c.id, at: c.at, source: 'chat with the assistant', visibility: 'both', messages: c.messages })) };
}

module.exports = { buildHistory };
