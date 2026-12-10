// Unit tests for the WhatsApp auto-reply menu. Run: npm test -w @aci/notification-service (no network, nothing is sent).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ANSWER_BUTTONS,
  BOT_COMMANDS,
  BOT_DEFAULTS,
  BOT_FIELDS,
  BOT_TOPICS,
  LIMITS,
  asText,
  buttonsMessage,
  classify,
  cleanTexts,
  conversationalAutomation,
  fill,
  firstName,
  mergeTexts,
  nextOpening,
  openAnswer,
  supportOpen,
  welcomeMessage,
  type BotInput,
  type OpenProgram,
} from '../src/bot-menu.ts';
import { parseInbound, replyIdOf, WEBSITE_WA_TEXT } from '../src/inbox.util.ts';

const vars = { name: 'Aarav', site: 'https://interested.alumniindia.com', signup: 'https://athlete.example/login?signup=1', login: 'https://athlete.example/login', intake: '2027–28', hours: BOT_DEFAULTS.hours };
const msg = (body: string, o: Partial<BotInput> = {}): BotInput => ({ kind: 'text', body, first: false, idleHours: 1, misses: 0, ...o });

describe('reading what the person sent', () => {
  it('greets a first message, including the website’s pre-filled one', () => {
    assert.deepEqual(classify(msg('Hello, I am interested in a cricket scholarship for my son, please tell me more about it', { first: true })), { kind: 'welcome' });
    assert.deepEqual(classify(msg(WEBSITE_WA_TEXT, { first: true })), { kind: 'welcome' });
    assert.deepEqual(classify(msg('hi')), { kind: 'welcome' });
    assert.deepEqual(classify(msg('MENU')), { kind: 'welcome' });
    assert.deepEqual(classify(msg('0')), { kind: 'welcome' });
  });
  it('opens the topic of a tapped row or button', () => {
    assert.deepEqual(classify(msg('Fees & membership', { kind: 'interactive', replyId: 'aci_bot:fees' })), { kind: 'answer', topic: 'fees' });
    assert.deepEqual(classify(msg('Main menu', { kind: 'interactive', replyId: 'aci_bot:menu' })), { kind: 'welcome' });
    assert.equal(classify(msg('Talk to our team', { kind: 'interactive', replyId: 'aci_bot:team' })).kind, 'handover');
  });
  it('understands numbers, commands, ice breakers and topic names', () => {
    assert.deepEqual(classify(msg('2')), { kind: 'answer', topic: 'open' });
    assert.equal(classify(msg('7')).kind, 'handover');
    assert.deepEqual(classify(msg('/fees')), { kind: 'answer', topic: 'fees' });
    assert.deepEqual(classify(msg('/scholarships')), { kind: 'answer', topic: 'open' });
    assert.equal(classify(msg('/team')).kind, 'handover');
    assert.deepEqual(classify(msg('/whatever')), { kind: 'welcome' });
    assert.deepEqual(classify(msg('How do sports scholarships work?', { first: true })), { kind: 'answer', topic: 'how' });
    assert.deepEqual(classify(msg('How much does it cost?', { first: true })), { kind: 'answer', topic: 'fees' });
    assert.equal(classify(msg('I want to talk to your team', { first: true })).kind, 'handover');
    assert.deepEqual(classify(msg('register free')), { kind: 'answer', topic: 'register' });
  });
  it('hands over when asked for a person in a few words', () => {
    for (const t of ['agent', 'Help', 'talk to a human', 'please call me', 'customer care', 'I need support', 'I want to speak to someone', 'Can I talk to your counsellor please?'])
      assert.equal(classify(msg(t)).kind, 'handover', t);
  });
  it('answers short questions by keyword', () => {
    assert.deepEqual(classify(msg('what are the fees?')), { kind: 'answer', topic: 'fees' });
    assert.deepEqual(classify(msg('which documents are required')), { kind: 'answer', topic: 'docs' });
    assert.deepEqual(classify(msg('how to sign up')), { kind: 'answer', topic: 'register' });
    assert.deepEqual(classify(msg('my application status')), { kind: 'answer', topic: 'status' });
    assert.deepEqual(classify(msg('football scholarships available?')), { kind: 'answer', topic: 'open' });
  });
  it('says sorry once, then hands a second unrecognised message to the team', () => {
    const q = 'My son plays at district level and is 16 years old, will he be eligible next year?';
    assert.deepEqual(classify(msg(q)), { kind: 'fallback' });
    assert.equal(classify(msg(q, { misses: 1 })).kind, 'handover');
    // After a long silence the person gets the welcome instead of "sorry"
    assert.deepEqual(classify(msg(q, { idleHours: 13 })), { kind: 'welcome' });
  });
  it('lets photos, documents and voice notes go to the team; ignores reactions and thanks', () => {
    for (const kind of ['image', 'document', 'audio', 'video', 'location', 'contacts']) assert.equal(classify(msg('', { kind })).kind, 'handover', kind);
    assert.equal(classify(msg('Reacted 👍', { kind: 'reaction' })).kind, 'none');
    assert.equal(classify(msg('thank you')).kind, 'none');
    assert.equal(classify(msg('ok')).kind, 'none');
  });
  it('greets Meta’s welcome event', () => {
    const p = parseInbound({ id: 'wamid.1', from: '919800000000', type: 'request_welcome', timestamp: '1765000000' });
    assert.equal(p.kind, 'request_welcome');
    assert.deepEqual(classify(msg(p.body, { kind: p.kind, first: true })), { kind: 'welcome' });
  });
  it('reads the id of a tapped row or button from Meta’s webhook', () => {
    assert.equal(replyIdOf({ type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'aci_bot:docs', title: 'Documents needed' } } }), 'aci_bot:docs');
    assert.equal(replyIdOf({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'aci_bot:menu', title: 'Main menu' } } }), 'aci_bot:menu');
    assert.equal(replyIdOf({ type: 'text', text: { body: 'hi' } }), null);
  });
  it('follows edited labels and ice breakers', () => {
    const texts = mergeTexts({ 'label.fees': 'Cost', 'ice.2': 'Show me open scholarships' });
    assert.deepEqual(classify(msg('cost'), texts), { kind: 'answer', topic: 'fees' });
    assert.deepEqual(classify(msg('Show me open scholarships'), texts), { kind: 'answer', topic: 'open' });
  });
});

describe('filling in texts', () => {
  it('greets by first name, or leaves the name out', () => {
    assert.equal(fill('Hi {name} 👋', vars), 'Hi Aarav 👋');
    assert.equal(fill('Hi {name} 👋', { ...vars, name: '' }), 'Hi 👋');
    assert.equal(fill('Thanks {name}! See {site}/pricing {unknown}', { ...vars, name: '' }), 'Thanks! See https://interested.alumniindia.com/pricing {unknown}');
  });
  it('takes a usable first name from the WhatsApp profile', () => {
    assert.equal(firstName('aarav sharma'), 'Aarav');
    assert.equal(firstName('🏏🏏'), '');
    assert.equal(firstName('+91 98200'), '');
    assert.equal(firstName(null), '');
  });
  it('fills every default answer without leftover placeholders', () => {
    for (const k of ['welcome', 'how', 'open.none', 'register', 'fees', 'docs', 'status', 'handover.open', 'fallback', 'stop', 'start']) {
      const t = fill(BOT_DEFAULTS[k], vars);
      assert.doesNotMatch(t, /\{\w+\}/, k);
      assert.ok(t.length <= LIMITS.body, `${k} is ${t.length} characters`);
    }
    assert.doesNotMatch(fill(BOT_DEFAULTS['handover.closed'], { ...vars, next: 'tomorrow from 10:00 AM' }), /\{\w+\}/);
  });
  it('states the business’s real fee: 6% + 18% GST, ₹995 membership', () => {
    assert.match(BOT_DEFAULTS.fees, /6% of the total scholarship value \+ 18% GST/);
    assert.match(BOT_DEFAULTS.fees, /₹24,000 \+ ₹4,320 GST = ₹28,320/); // 6% of ₹4,00,000, then 18% GST
    assert.match(BOT_DEFAULTS.fees, /₹995 a year/);
  });
});

describe('support hours (Monday–Saturday 10:00–18:00 IST)', () => {
  // 2026-12-09 is a Wednesday. IST = UTC + 5:30.
  it('is open on a weekday afternoon and closed at night and on Sunday', () => {
    assert.equal(supportOpen(new Date('2026-12-09T06:00:00Z')), true); // Wed 11:30 IST
    assert.equal(supportOpen(new Date('2026-12-09T13:00:00Z')), false); // Wed 18:30 IST
    assert.equal(supportOpen(new Date('2026-12-13T06:00:00Z')), false); // Sun 11:30 IST
    assert.equal(supportOpen(new Date('2026-12-12T06:00:00Z')), true); // Sat 11:30 IST
  });
  it('says when the team is back', () => {
    assert.equal(nextOpening(new Date('2026-12-09T01:00:00Z')), 'today from 10:00 AM'); // Wed 06:30 IST
    assert.equal(nextOpening(new Date('2026-12-09T15:00:00Z')), 'tomorrow from 10:00 AM'); // Wed 20:30 IST
    assert.equal(nextOpening(new Date('2026-12-12T14:00:00Z')), 'on Monday from 10:00 AM'); // Sat 19:30 IST
    assert.equal(nextOpening(new Date('2026-12-13T06:00:00Z')), 'tomorrow from 10:00 AM'); // Sun
  });
});

describe('open scholarships from the catalogue', () => {
  const p = (university: string, name: string, sports: string[], closesAt: string | null, seatsLeft = 3): OpenProgram => ({ university, name, eligibleSports: sports, closesAt, seatsLeft });
  it('says partner universities are being added when nothing is open', () => {
    const t = openAnswer([], BOT_DEFAULTS, vars);
    assert.match(t, /Partner universities are being added/);
    assert.match(t, /2027–28/);
    assert.match(openAnswer([p('LPU', 'Full', ['Football'], null, 0)], BOT_DEFAULTS, vars), /being added/);
  });
  it('lists what is open, closing soonest first', () => {
    const t = openAnswer(
      [p('LPU', 'Sports Excellence', ['Football', 'Athletics'], '2027-03-31T00:00:00Z'), p('Amity', 'Cricket Merit', ['Cricket'], '2027-01-31T00:00:00Z'), p('LPU', 'Hockey', ['Hockey'], null)],
      BOT_DEFAULTS,
      vars,
    );
    assert.match(t, /3 scholarships at 2 universities/);
    assert.match(t, /Sports: Athletics, Cricket, Football, Hockey/);
    assert.ok(t.indexOf('Amity') < t.indexOf('Sports Excellence'));
    assert.match(t, /closes 31 Jan 2027/);
    assert.match(t, /https:\/\/interested\.alumniindia\.com\/scholarships/);
  });
  it('stays within one WhatsApp message when many are open', () => {
    const many = Array.from({ length: 40 }, (_, i) => p(`A very long university name number ${i}`, `A long scholarship programme name ${i}`, ['Aquatics (Swimming, Diving and Water Polo)', 'Athletics', 'Badminton', 'Basketball'], '2027-01-01T00:00:00Z'));
    const t = openAnswer(many, BOT_DEFAULTS, vars);
    assert.ok(t.length <= LIMITS.body, `${t.length}`);
    assert.match(t, /40 scholarships/);
  });
});

describe('WhatsApp messages', () => {
  it('builds a list of the seven topics within Meta’s limits', () => {
    const w = welcomeMessage(BOT_DEFAULTS, vars);
    const rows = (w.action.sections as { rows: { id: string; title: string; description: string }[] }[])[0].rows;
    assert.equal(w.type, 'list');
    assert.equal(rows.length, BOT_TOPICS.length);
    assert.deepEqual(rows.map((r) => r.id), BOT_TOPICS.map((t) => `aci_bot:${t}`));
    for (const r of rows) {
      assert.ok(r.title.length <= LIMITS.rowTitle && r.title.length <= LIMITS.button, r.title);
      assert.ok(r.description.length <= LIMITS.rowDescription, r.description);
    }
    assert.ok((w.action.button as string).length <= LIMITS.button);
    assert.ok(w.footer!.text.length <= LIMITS.footer);
    assert.match(asText(w), /7\. Talk to our team/);
  });
  it('gives every answer at most three buttons with unique ids', () => {
    for (const [topic, buttons] of Object.entries(ANSWER_BUTTONS)) {
      const m = buttonsMessage('x', buttons, BOT_DEFAULTS);
      const b = m.action.buttons as { reply: { id: string; title: string } }[];
      assert.ok(b.length >= 1 && b.length <= 3, topic);
      assert.equal(new Set(b.map((x) => x.reply.id)).size, b.length);
      for (const x of b) assert.ok(x.reply.title.length <= LIMITS.button, x.reply.title);
    }
    assert.equal(asText(buttonsMessage('Body', ['menu', 'team'], BOT_DEFAULTS)), 'Body\n\n[Main menu] [Talk to our team]');
  });
  it('sets ice breakers and commands within Meta’s limits', () => {
    const c = conversationalAutomation(BOT_DEFAULTS);
    assert.equal(c.enable_welcome_message, true);
    assert.equal(c.prompts.length, 4);
    for (const p of c.prompts) assert.ok(p.length <= LIMITS.iceBreaker);
    assert.ok(c.commands.length <= 30);
    for (const cmd of BOT_COMMANDS) assert.ok(cmd.name.length <= 32 && /^[a-z]+$/.test(cmd.name) && cmd.description.length <= 256);
  });
});

describe('editing texts', () => {
  it('keeps only changes, and rejects text over WhatsApp’s limits', () => {
    const { texts, errors } = cleanTexts({ fees: BOT_DEFAULTS.fees, 'label.fees': 'Fees', 'label.how': 'This label is far too long for a button', unknown: 'x', welcome: '  ' });
    assert.deepEqual(Object.keys(texts).sort(), ['label.fees', 'label.how']);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /at most 20 characters/);
  });
  it('falls back to the defaults for blank or unknown saved values', () => {
    const t = mergeTexts({ fees: '', 'label.fees': 'Cost', bogus: 'x' });
    assert.equal(t.fees, BOT_DEFAULTS.fees);
    assert.equal(t['label.fees'], 'Cost');
    assert.equal('bogus' in t, false);
  });
  it('describes every editable default', () => {
    const fieldKeys = new Set(BOT_FIELDS.map((f) => f.key));
    for (const k of Object.keys(BOT_DEFAULTS)) assert.ok(fieldKeys.has(k), k);
    for (const f of BOT_FIELDS) assert.ok(BOT_DEFAULTS[f.key].length <= f.max, `${f.key} default is over its limit`);
  });
});
