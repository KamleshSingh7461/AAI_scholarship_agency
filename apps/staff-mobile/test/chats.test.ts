import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replyLimit } from '../src/lib/chats.ts';

const now = Date.parse('2026-12-21T12:00:00Z');
const chat = (hoursAgo: number, more = {}) => ({ unanswered: 1, status: 'OPEN' as const, lastInboundAt: new Date(now - hoursAgo * 3_600_000).toISOString(), ...more });

test('the reply limit shows only in the last 2 hours, then says a template is needed', () => {
  assert.equal(replyLimit(chat(1), now), null);
  assert.equal(replyLimit(chat(22.5), now), '1 hour 30 minutes left');
  assert.equal(replyLimit(chat(23.5), now), '30 minutes left');
  assert.equal(replyLimit(chat(24), now), 'Only a template now');
});

test('answered and closed chats show no limit', () => {
  assert.equal(replyLimit(chat(30, { unanswered: 0 }), now), null);
  assert.equal(replyLimit(chat(30, { status: 'RESOLVED' }), now), null);
  assert.equal(replyLimit(chat(0, { lastInboundAt: null }), now), null);
});
