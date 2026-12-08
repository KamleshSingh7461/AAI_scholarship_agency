// Unit tests for the WhatsApp inbox helpers. Run: npm test -w @aci/notification-service (no network, nothing is sent).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fromWebsite, nextStatus, normalizeShortcut, parseInbound, preview, WEBSITE_WA_TEXT, windowClosesAt, windowOpen } from '../src/inbox.util.ts';

const now = new Date('2026-12-08T12:00:00Z');

describe('24-hour window', () => {
  it('is open within 24 hours of the last inbound message', () => {
    assert.equal(windowOpen(new Date('2026-12-07T12:00:01Z'), now), true);
    assert.equal(windowOpen('2026-12-08T11:59:00Z', now), true);
  });
  it('is closed after 24 hours, or when the person never wrote', () => {
    assert.equal(windowOpen(new Date('2026-12-07T12:00:00Z'), now), false);
    assert.equal(windowOpen(null, now), false);
    assert.equal(windowOpen('not a date', now), false);
  });
  it('says when it closes', () => {
    assert.equal(windowClosesAt('2026-12-08T10:00:00Z', now)?.toISOString(), '2026-12-09T10:00:00.000Z');
    assert.equal(windowClosesAt('2026-12-01T10:00:00Z', now), null);
  });
});

describe('website chats', () => {
  it('recognises the pre-filled message and edited versions of it', () => {
    assert.equal(fromWebsite(WEBSITE_WA_TEXT), true);
    assert.equal(fromWebsite('hi i saw this on your website'), true);
    assert.equal(fromWebsite('Hello, I want to talk to a person'), true);
  });
  it('leaves ordinary messages alone', () => {
    assert.equal(fromWebsite('Hi, what is the fee?'), false);
    assert.equal(fromWebsite(''), false);
    assert.equal(fromWebsite(null), false);
  });
});

describe('parseInbound', () => {
  it('reads text with time, id and the quoted message', () => {
    const p = parseInbound({ id: 'wamid.1', from: '919800000000', timestamp: '1765195200', type: 'text', text: { body: 'Hello' }, context: { id: 'wamid.0' } }, now);
    assert.equal(p.kind, 'text');
    assert.equal(p.body, 'Hello');
    assert.equal(p.providerMessageId, 'wamid.1');
    assert.equal(p.replyToProviderId, 'wamid.0');
    assert.equal(p.at.toISOString(), new Date(1765195200 * 1000).toISOString());
  });
  it('keeps media ids and gives attachments readable text', () => {
    const img = parseInbound({ id: 'a', type: 'image', image: { id: 'm1', mime_type: 'image/jpeg', caption: 'My certificate' } }, now);
    assert.deepEqual([img.kind, img.body, img.mediaId, img.mediaMime], ['image', 'My certificate', 'm1', 'image/jpeg']);
    const doc = parseInbound({ id: 'b', type: 'document', document: { id: 'm2', mime_type: 'application/pdf', filename: 'marksheet.pdf' } }, now);
    assert.deepEqual([doc.body, doc.fileName], ['Document: marksheet.pdf', 'marksheet.pdf']);
    assert.equal(parseInbound({ type: 'audio', audio: { id: 'm3', voice: true } }, now).body, 'Voice message');
  });
  it('handles buttons, locations, reactions and unknown types', () => {
    assert.equal(parseInbound({ type: 'button', button: { text: 'Stop promotions' } }, now).body, 'Stop promotions');
    assert.equal(parseInbound({ type: 'interactive', interactive: { button_reply: { title: 'Yes' } } }, now).body, 'Yes');
    assert.match(parseInbound({ type: 'location', location: { latitude: 19.2, longitude: 72.8, name: 'Kandivali' } }, now).body, /Kandivali[\s\S]*maps\.google\.com\/\?q=19\.2,72\.8/);
    const r = parseInbound({ type: 'reaction', reaction: { message_id: 'wamid.9', emoji: '👍' } }, now);
    assert.deepEqual([r.kind, r.body, r.replyToProviderId], ['reaction', 'Reacted 👍', 'wamid.9']);
    assert.equal(parseInbound({ type: 'order' }, now).kind, 'unsupported');
    assert.equal(parseInbound({ type: 'text', text: { body: 'x' } }, now).at, now);
  });
});

describe('ticks and small helpers', () => {
  it('never moves ticks backwards, but failed always shows', () => {
    assert.equal(nextStatus('read', 'delivered'), 'read');
    assert.equal(nextStatus('sent', 'delivered'), 'delivered');
    assert.equal(nextStatus('queued', 'sent'), 'sent');
    assert.equal(nextStatus('read', 'failed'), 'failed');
    assert.equal(nextStatus(null, 'sent'), 'sent');
  });
  it('previews on one line', () => {
    assert.equal(preview('a\n\nb   c'), 'a b c');
    assert.equal(preview('x'.repeat(100), 10), `${'x'.repeat(9)}…`);
  });
  it('normalises quick-reply shortcuts', () => {
    assert.equal(normalizeShortcut('/Fees Info'), 'fees-info');
    assert.equal(normalizeShortcut('  '), null);
  });
});

describe('website button text', () => {
  it('matches the text the website pre-fills (packages/web-shared/src/company.ts)', async () => {
    const { readFile } = await import('node:fs/promises');
    const src = await readFile(new URL('../../../packages/web-shared/src/company.ts', import.meta.url), 'utf8');
    assert.ok(src.includes(`'${WEBSITE_WA_TEXT}'`), 'WEBSITE_WA_TEXT differs between the website and the inbox');
  });
});
