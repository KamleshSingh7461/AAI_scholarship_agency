/**
 * The WhatsApp auto-reply menu ("bot") with no I/O, so it can be unit tested: the default texts (a super admin can
 * change each one in Admin → WhatsApp → Auto-reply; the defaults stay here), how a message from a person is read
 * (menu taps, typed words, ice breakers, commands), support hours, and the WhatsApp interactive messages Meta expects.
 * Content comes from the public website: home page FAQs, /pricing, /about, the guides and COMPANY in
 * packages/web-shared/src/company.ts. Keep them in step when those change.
 * Only type imports here: the tests load this file directly with node --test.
 */

/** Topics in the menu, in order. "team" hands the chat over to a person. */
export const BOT_TOPICS = ['how', 'open', 'register', 'fees', 'docs', 'status', 'team'] as const;
export type BotTopic = (typeof BOT_TOPICS)[number];
export type AnswerTopic = Exclude<BotTopic, 'team'>;

/** Ids on our list rows and reply buttons: aci_bot:<topic> or aci_bot:menu */
export const BOT_ID = 'aci_bot:';
/** Shown as the sender of the bot's messages in the staff inbox */
export const BOT_NAME = 'Auto-reply';
/** Tag on chats the bot handed to the team */
export const NEEDS_REPLY_TAG = 'needs-reply';
/** An unrecognised message after this much silence gets the welcome again instead of "sorry" */
export const WELCOME_AGAIN_AFTER_H = 12;
/** Loop guard: at most this many bot messages per chat per hour */
export const MAX_BOT_MESSAGES_PER_HOUR = 10;

/** WhatsApp's limits for interactive messages */
export const LIMITS = { body: 1024, footer: 60, button: 20, rowTitle: 24, rowDescription: 72, iceBreaker: 80 } as const;

export type BotTexts = Record<string, string>;

export interface BotField {
  key: string;
  label: string;
  group: 'Menu' | 'Answers' | 'Team' | 'Other' | 'Ice breakers';
  max: number;
  multiline?: boolean;
  help?: string;
}

const HOURS = 'Monday to Saturday, 10:00 AM to 6:00 PM IST (except public holidays)';

export const BOT_DEFAULTS: BotTexts = {
  intake: '2027–28',
  hours: HOURS,

  welcome:
    'Hi {name} 👋 Welcome to *Alumni Connect India*.\n' +
    'We help student-athletes win sports scholarships at partner universities across India, supported by the School Games Federation of India (SGFI).\n' +
    'Registering and applying are *free*. Pick a topic below 👇',
  'welcome.footer': 'Type MENU any time to see this again',
  'welcome.button': 'Choose a topic',

  'label.how': 'How it works',
  'label.open': 'Open scholarships',
  'label.register': 'Register free',
  'label.fees': 'Fees & membership',
  'label.docs': 'Documents needed',
  'label.status': 'My application',
  'label.team': 'Talk to our team',
  'label.menu': 'Main menu',

  'desc.how': 'From athlete card to signed scholarship',
  'desc.open': 'Universities and sports open now',
  'desc.register': 'Build your athlete card in 1 minute',
  'desc.fees': 'Free to apply · 6% admin fee only if selected',
  'desc.docs': 'What to keep ready before you apply',
  'desc.status': 'Status, documents, agreements, payments',
  'desc.team': 'Chat with a person here on WhatsApp',

  how:
    '*How it works* 🏅\n' +
    '1️⃣ *Build your athlete card*: sport, level, age and mobile number. One minute, free.\n' +
    '2️⃣ *An advisor contacts you* on WhatsApp to help complete your profile and documents. Free.\n' +
    '3️⃣ *Universities see your profile.* We verify it and recommend you; the university makes the final decision. No one can promise you a seat.\n' +
    '4️⃣ *Selected? Sign online.* Accept the offer, pay the one-time admin fee and sign your agreements online. Yearly renewals are free.\n\n' +
    'Depending on the programme, a scholarship can cover part or all of your tuition, plus hostel, food or kit.\n' +
    'Full guide: {site}/guides/how-to-get-a-sports-scholarship-in-india',

  'open.some':
    '*Open now for the {intake} intake* 🎓\n' +
    '{count} at {universities}.\n' +
    'Sports: {sports}\n\n' +
    '{list}\n\n' +
    'See what each one covers and who can apply: {site}/scholarships\n' +
    'Find yours in 30 seconds: {site}/start',
  'open.none':
    '*Scholarships for the {intake} intake* 🎓\n' +
    'Partner universities are being added now. Register free today and you can apply the day a scholarship for your sport opens. We will tell you here on WhatsApp.\n' +
    'Universities: {site}/universities',

  register:
    '*Build your free athlete card* ✍️\n' +
    'Tap the link, enter your mobile number and the code we send on WhatsApp or SMS. No password needed:\n' +
    '👉 {signup}\n\n' +
    'Then add your sport, level and age. Under 18? You can still apply; we will ask for a parent or guardian’s details.\n' +
    'Already registered? Log in: {login}',

  fees:
    '*What you pay* 💰\n' +
    '• Account, profile and applications: *free*.\n' +
    '• *Admin fee, only if a university selects you:* 6% of the total scholarship value + 18% GST, paid once online. Example: ₹4,00,000 scholarship → ₹24,000 + ₹4,320 GST = ₹28,320.\n' +
    '• Yearly renewals: free.\n' +
    '• *Membership (optional):* ₹995 a year, GST included. Your profile is shown first and you can apply to as many universities as you like. You do not need it to apply.\n' +
    'Details: {site}/pricing',

  docs:
    '*Documents to keep ready* 📄\n' +
    '• Recent photo and a government photo ID (Aadhaar, passport, PAN, voter ID or driving licence)\n' +
    '• Date-of-birth and address proof\n' +
    '• Sports certificates (district, state, national or international), coach’s letter, medical fitness certificate\n' +
    '• Class 10 and Class 12 marksheets\n' +
    '• Under 18: a parent or guardian’s photo ID\n\n' +
    'Scan in colour, all four corners visible, one document per file (PDF, JPG or PNG).\n' +
    'Full checklist: {site}/guides/sports-scholarship-documents-checklist',

  status:
    '*Your application* 📋\n' +
    'Log in with your mobile number (the code comes on WhatsApp or SMS): {login}\n' +
    '• *My applications*: the status of each one\n' +
    '• *Documents*: what is uploaded and what is missing\n' +
    '• *Agreements & payments*: offers to sign, admin fee, invoices, yearly renewals\n' +
    'Something not right? Tap *Talk to our team*.',

  'handover.open':
    'Thanks {name}! 🙌 A member of our team will reply here shortly.\n' +
    'We are available {hours}.\n' +
    'To help us, send your *name, sport, city* and your question in one message.',
  'handover.closed':
    'Thanks {name}! 🙌 Our team is offline right now. We are available {hours}.\n' +
    'We will reply here {next}. Send your *name, sport, city* and your question and it will be waiting for us.',

  fallback: 'Sorry, I am an automated assistant and can only help with the topics in the menu. Pick one below, or tap *Talk to our team* to reach a person.',

  stop: 'Done. You will not get promotional messages from us any more; you will still get updates about your account and applications. Reply START to turn them back on.',
  start: 'Welcome back! You will get scholarship news and offers from us again.',

  'ice.1': 'How do sports scholarships work?',
  'ice.2': 'Which scholarships are open now?',
  'ice.3': 'How much does it cost?',
  'ice.4': 'I want to talk to your team',
};

/** What each ice breaker answers (the person's tap arrives as that text). */
export const ICE_BREAKER_TOPIC: Record<string, BotTopic> = { 'ice.1': 'how', 'ice.2': 'open', 'ice.3': 'fees', 'ice.4': 'team' };

/** Meta "commands" (typed after /), each with the topic it opens. Names are fixed; descriptions show in WhatsApp. */
export const BOT_COMMANDS: { name: string; description: string; topic: BotTopic | 'menu' }[] = [
  { name: 'menu', description: 'Show all topics', topic: 'menu' },
  { name: 'scholarships', description: 'Scholarships open now', topic: 'open' },
  { name: 'register', description: 'Build your free athlete card', topic: 'register' },
  { name: 'fees', description: 'Admin fee and membership', topic: 'fees' },
  { name: 'status', description: 'Check my application', topic: 'status' },
  { name: 'team', description: 'Talk to a person', topic: 'team' },
];

/** The buttons under each answer (WhatsApp allows three). */
export const ANSWER_BUTTONS: Record<AnswerTopic | 'fallback', (BotTopic | 'menu')[]> = {
  how: ['register', 'open', 'team'],
  open: ['register', 'how', 'team'],
  register: ['docs', 'menu', 'team'],
  fees: ['register', 'menu', 'team'],
  docs: ['register', 'menu', 'team'],
  status: ['team', 'menu'],
  fallback: ['menu', 'team'],
};

const answerHelp = 'Placeholders: {site}, {signup}, {login}, {intake}, {hours}';
export const BOT_FIELDS: BotField[] = [
  { key: 'welcome', label: 'Welcome message', group: 'Menu', max: LIMITS.body, multiline: true, help: 'Sent with the topic list. {name} is the first name on their WhatsApp profile (left out when there is none).' },
  { key: 'welcome.footer', label: 'Welcome footer', group: 'Menu', max: LIMITS.footer },
  { key: 'welcome.button', label: 'Button that opens the list', group: 'Menu', max: LIMITS.button },
  ...BOT_TOPICS.flatMap((t): BotField[] => [
    { key: `label.${t}`, label: `Topic ${BOT_TOPICS.indexOf(t) + 1}: name`, group: 'Menu', max: LIMITS.button, help: 'Used in the list and on buttons' },
    { key: `desc.${t}`, label: `Topic ${BOT_TOPICS.indexOf(t) + 1}: description`, group: 'Menu', max: LIMITS.rowDescription },
  ]),
  { key: 'label.menu', label: '"Main menu" button', group: 'Menu', max: LIMITS.button },
  { key: 'how', label: 'How it works', group: 'Answers', max: LIMITS.body, multiline: true, help: answerHelp },
  {
    key: 'open.some',
    label: 'Open scholarships (some open)',
    group: 'Answers',
    max: LIMITS.body,
    multiline: true,
    help: 'Filled from the live catalogue: {count} ("3 scholarships"), {universities} ("2 universities"), {sports}, {list} (up to 5, closing soonest first). Also ' + answerHelp.slice(14),
  },
  { key: 'open.none', label: 'Open scholarships (none open)', group: 'Answers', max: LIMITS.body, multiline: true, help: answerHelp },
  { key: 'register', label: 'Register free', group: 'Answers', max: LIMITS.body, multiline: true, help: answerHelp },
  { key: 'fees', label: 'Fees & membership', group: 'Answers', max: LIMITS.body, multiline: true, help: answerHelp },
  { key: 'docs', label: 'Documents needed', group: 'Answers', max: LIMITS.body, multiline: true, help: answerHelp },
  { key: 'status', label: 'My application', group: 'Answers', max: LIMITS.body, multiline: true, help: answerHelp },
  { key: 'handover.open', label: 'Talk to our team (during hours)', group: 'Team', max: LIMITS.body, multiline: true, help: 'The bot stops replying in the chat after this. {name}, {hours}' },
  { key: 'handover.closed', label: 'Talk to our team (outside hours)', group: 'Team', max: LIMITS.body, multiline: true, help: '{next} is "tomorrow from 10:00 AM", "on Monday from 10:00 AM" etc. Also {name}, {hours}' },
  { key: 'hours', label: 'Support hours', group: 'Team', max: 200, help: 'Shown as {hours}. When the team is "offline" is worked out from Monday–Saturday, 10:00–18:00 IST.' },
  { key: 'fallback', label: 'Not understood', group: 'Other', max: LIMITS.body, multiline: true, help: 'A second message in a row the bot does not understand goes to the team.' },
  { key: 'stop', label: 'Reply to STOP', group: 'Other', max: LIMITS.body, multiline: true },
  { key: 'start', label: 'Reply to START', group: 'Other', max: LIMITS.body, multiline: true },
  { key: 'intake', label: 'Intake year', group: 'Other', max: 20, help: 'Shown as {intake}' },
  ...[1, 2, 3, 4].map((n): BotField => ({ key: `ice.${n}`, label: `Ice breaker ${n}`, group: 'Ice breakers', max: LIMITS.iceBreaker, help: `Answers "${BOT_DEFAULTS[`label.${ICE_BREAKER_TOPIC[`ice.${n}`]}`]}". Push to WhatsApp after changing.` })),
];

/** Defaults with a super admin's changes on top (unknown keys and blank values ignored). */
export function mergeTexts(saved: unknown): BotTexts {
  const out: BotTexts = { ...BOT_DEFAULTS };
  if (saved && typeof saved === 'object')
    for (const [k, v] of Object.entries(saved as Record<string, unknown>)) if (k in BOT_DEFAULTS && typeof v === 'string' && v.trim()) out[k] = v;
  return out;
}

/** Checks edited texts against WhatsApp's limits; returns only the ones that differ from the defaults, and the errors. */
export function cleanTexts(input: unknown): { texts: BotTexts; errors: string[] } {
  const texts: BotTexts = {};
  const errors: string[] = [];
  const byKey = new Map(BOT_FIELDS.map((f) => [f.key, f]));
  if (input && typeof input === 'object')
    for (const [k, raw] of Object.entries(input as Record<string, unknown>)) {
      const f = byKey.get(k);
      if (!f || typeof raw !== 'string') continue;
      const v = raw.replace(/\r\n/g, '\n').trim();
      if (!v || v === BOT_DEFAULTS[k]) continue;
      if (!f.multiline && v.includes('\n')) errors.push(`${f.label}: keep it on one line`);
      if (v.length > f.max) errors.push(`${f.label}: at most ${f.max} characters (now ${v.length})`);
      texts[k] = v;
    }
  return { texts, errors };
}

// ------------------------------------------------------------------ filling in

export interface BotVars {
  /** First name from the WhatsApp profile, or '' */
  name: string;
  site: string;
  signup: string;
  login: string;
  [key: string]: string;
}

/** A first name fit to greet with: letters only, else none. */
export function firstName(profileName: string | null | undefined): string {
  const w = (profileName ?? '').trim().split(/\s+/)[0] ?? '';
  const clean = w.replace(/[^\p{L}'-]/gu, '');
  return clean.length >= 2 && clean.length <= 20 ? clean[0].toUpperCase() + clean.slice(1) : '';
}

/** Replaces {placeholders}. An empty {name} takes the space before it along ("Hi {name} 👋" → "Hi 👋"). */
export function fill(text: string, vars: Record<string, string>): string {
  return text
    .replace(/ ?\{name\}/g, (m) => (vars.name ? `${m.startsWith(' ') ? ' ' : ''}${vars.name}` : ''))
    .replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
}

const cap = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// ------------------------------------------------------------------ support hours (IST)

const IST_MS = 330 * 60_000;
export const SUPPORT = { fromHour: 10, untilHour: 18, /** 0 = Sunday */ closedDays: [0] } as const;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function supportOpen(now = new Date()): boolean {
  const ist = new Date(now.getTime() + IST_MS);
  const h = ist.getUTCHours();
  return !(SUPPORT.closedDays as readonly number[]).includes(ist.getUTCDay()) && h >= SUPPORT.fromHour && h < SUPPORT.untilHour;
}

/** When the team is back, as words: "today from 10:00 AM", "tomorrow from 10:00 AM", "on Monday from 10:00 AM". */
export function nextOpening(now = new Date()): string {
  const ist = new Date(now.getTime() + IST_MS);
  const from = `${SUPPORT.fromHour > 12 ? SUPPORT.fromHour - 12 : SUPPORT.fromHour}:00 ${SUPPORT.fromHour >= 12 ? 'PM' : 'AM'}`;
  const closed = (d: number) => (SUPPORT.closedDays as readonly number[]).includes(d);
  let day = ist.getUTCDay();
  if (!closed(day) && ist.getUTCHours() < SUPPORT.fromHour) return `today from ${from}`;
  for (let i = 1; i <= 7; i++) {
    day = (day + 1) % 7;
    if (!closed(day)) return i === 1 ? `tomorrow from ${from}` : `on ${DAYS[day]} from ${from}`;
  }
  return `from ${from}`;
}

// ------------------------------------------------------------------ reading what the person sent

export type BotAction =
  | { kind: 'welcome' }
  | { kind: 'answer'; topic: AnswerTopic }
  | { kind: 'handover'; reason: string }
  | { kind: 'fallback' }
  | { kind: 'none'; reason: string };

export interface BotInput {
  /** Kind as stored by the inbox (text, interactive, button, image, request_welcome, …) */
  kind: string;
  body: string;
  /** Id of the list row / reply button tapped */
  replyId?: string | null;
  /** True when the bot has not written in this chat yet (or not since staff resolved it) */
  first: boolean;
  /** Hours since the bot last wrote here (Infinity when never) */
  idleHours: number;
  /** Messages in a row the bot did not understand */
  misses: number;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}/ ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const GREETINGS = new Set(['hi', 'hii', 'hiii', 'hello', 'helo', 'hlo', 'hey', 'heyy', 'namaste', 'namaskar', 'menu', 'main menu', 'start over', 'restart', 'good morning', 'good afternoon', 'good evening', 'hi there', 'hello there', '0']);
const THANKS = new Set(['thanks', 'thank you', 'thankyou', 'thank u', 'thanks a lot', 'thx', 'ok', 'okay', 'ok thanks', 'okay thanks', 'ok thank you', 'k', 'great', 'cool', 'fine', 'noted', 'sure']);
const AGENT = /\b(agent|human|person|support|help|team|call|talk|speak|representative|executive|advisor|adviser|counsell?or|someone|staff|customer care)\b/;
const KEYWORDS: [RegExp, AnswerTopic][] = [
  [/\b(fee|fees|cost|costs|price|pricing|charges?|membership|pay|payment|gst|money|free)\b/, 'fees'],
  [/\b(documents?|docs?|certificates?|marksheets?|papers)\b/, 'docs'],
  [/\b(register|registration|sign ?up|join|enrol|enroll|athlete card|create account)\b/, 'register'],
  [/\b(status|my application|applications?|log ?in|login|portal)\b/, 'status'],
  [/\b(scholarships?|universit(y|ies)|colleges?|open|sports? list|seats?)\b/, 'open'],
  [/\b(how it works|how does it work|process|steps|how to apply|procedure)\b/, 'how'],
];

/** Things a person sends for a person to look at: straight to the team. */
const MEDIA_TO_TEAM: Record<string, string> = {
  image: 'Sent a photo',
  video: 'Sent a video',
  audio: 'Sent a voice message',
  document: 'Sent a document',
  location: 'Shared a location',
  contacts: 'Shared a contact',
};

/** Which topic a tapped row / button / command / typed text points at, if any. */
function topicOf(raw: string, texts: BotTexts): BotTopic | 'menu' | null {
  const t = norm(raw);
  if (!t) return null;
  const cmd = t.match(/^\/(\w+)/)?.[1];
  if (cmd) return BOT_COMMANDS.find((c) => c.name === cmd)?.topic ?? 'menu';
  if (/^[1-7]$/.test(t)) return BOT_TOPICS[Number(t) - 1];
  for (const [k, topic] of Object.entries(ICE_BREAKER_TOPIC)) if (norm(texts[k] ?? '') === t) return topic;
  for (const topic of BOT_TOPICS) if (norm(texts[`label.${topic}`] ?? '') === t) return topic;
  if (norm(texts['label.menu'] ?? '') === t) return 'menu';
  return null;
}

/** What the bot does with one message from the person. Opt-out words (STOP / START) are handled before this. */
export function classify(input: BotInput, texts: BotTexts = BOT_DEFAULTS): BotAction {
  const kind = input.kind;
  if (kind === 'reaction') return { kind: 'none', reason: 'reaction' };
  if (kind === 'request_welcome') return { kind: 'welcome' };
  if (MEDIA_TO_TEAM[kind]) return { kind: 'handover', reason: MEDIA_TO_TEAM[kind] };

  const id = input.replyId ?? '';
  const tapped = id.startsWith(BOT_ID) ? id.slice(BOT_ID.length) : null;
  const target = tapped ? ((BOT_TOPICS as readonly string[]).includes(tapped) ? (tapped as BotTopic) : 'menu') : topicOf(input.body, texts);
  if (target === 'menu') return { kind: 'welcome' };
  if (target === 'team') return { kind: 'handover', reason: tapped ? 'Tapped "Talk to our team"' : 'Asked for the team' };
  if (target) return { kind: 'answer', topic: target };

  const t = norm(input.body);
  const words = t ? t.split(' ').length : 0;
  if (GREETINGS.has(t)) return { kind: 'welcome' };
  // Short messages asking for a person (the website's longer pre-filled "talk to a person" text gets the menu)
  if (words && words <= 8 && AGENT.test(t)) return { kind: 'handover', reason: 'Asked for the team' };
  if (THANKS.has(t) && !input.first) return { kind: 'none', reason: 'thanks' };
  if (words && words <= 8) for (const [re, topic] of KEYWORDS) if (re.test(t)) return { kind: 'answer', topic };

  if (input.first || input.idleHours >= WELCOME_AGAIN_AFTER_H) return { kind: 'welcome' };
  if (input.misses >= 1) return { kind: 'handover', reason: 'Wrote a question the menu could not answer' };
  return { kind: 'fallback' };
}

// ------------------------------------------------------------------ open scholarships

export interface OpenProgram {
  name: string;
  university: string;
  eligibleSports: string[];
  seatsLeft: number;
  closesAt: string | Date | null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const shortDate = (d: string | Date) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

/** The "Open scholarships" answer from the live catalogue. */
export function openAnswer(programs: OpenProgram[] | null, texts: BotTexts, vars: Record<string, string>): string {
  const open = (programs ?? []).filter((p) => p.seatsLeft > 0);
  if (!open.length) return fill(texts['open.none'], vars);
  const unis = new Set(open.map((p) => p.university));
  const sports = [...new Set(open.flatMap((p) => p.eligibleSports))].sort();
  const sorted = [...open].sort((a, b) => (a.closesAt ? new Date(a.closesAt).getTime() : Infinity) - (b.closesAt ? new Date(b.closesAt).getTime() : Infinity));
  const line = (p: OpenProgram) => {
    const sp = p.eligibleSports.length > 3 ? `${p.eligibleSports.slice(0, 3).join(', ')} +${p.eligibleSports.length - 3}` : p.eligibleSports.join(', ');
    return `• *${p.university}*: ${p.name}${sp ? ` (${sp})` : ''}${p.closesAt ? ` · closes ${shortDate(p.closesAt)}` : ''}`;
  };
  const base = {
    ...vars,
    count: plural(open.length, 'scholarship', 'scholarships'),
    universities: plural(unis.size, 'university', 'universities'),
    sports: sports.length > 8 ? `${sports.slice(0, 8).join(', ')} and ${sports.length - 8} more` : sports.join(', ') || 'several',
  };
  // As many programmes as fit in one WhatsApp message (at most 5)
  let lines = sorted.slice(0, 5).map(line);
  let text = fill(texts['open.some'], { ...base, list: lines.join('\n') });
  while (text.length > LIMITS.body && lines.length > 1) {
    lines = lines.slice(0, -1);
    text = fill(texts['open.some'], { ...base, list: `${lines.join('\n')}\n…and ${open.length - lines.length} more` });
  }
  return cap(text, LIMITS.body);
}

// ------------------------------------------------------------------ WhatsApp interactive messages

export interface InteractiveMessage {
  type: 'list' | 'button';
  header?: { type: 'text'; text: string };
  body: { text: string };
  footer?: { text: string };
  action: Record<string, unknown>;
}

const label = (texts: BotTexts, id: BotTopic | 'menu') => cap(texts[`label.${id}`] || BOT_DEFAULTS[`label.${id}`], LIMITS.button);

/** The welcome: text plus the list of topics. */
export function welcomeMessage(texts: BotTexts, vars: Record<string, string>): InteractiveMessage {
  return {
    type: 'list',
    header: { type: 'text', text: 'Alumni Connect India' },
    body: { text: cap(fill(texts.welcome, vars), LIMITS.body) },
    footer: { text: cap(texts['welcome.footer'], LIMITS.footer) },
    action: {
      button: cap(texts['welcome.button'], LIMITS.button),
      sections: [
        {
          title: 'Topics',
          rows: BOT_TOPICS.map((t) => ({ id: `${BOT_ID}${t}`, title: label(texts, t), description: cap(texts[`desc.${t}`] ?? '', LIMITS.rowDescription) })),
        },
      ],
    },
  };
}

/** An answer (or the "not understood" reply) with its reply buttons. */
export function buttonsMessage(text: string, buttons: (BotTopic | 'menu')[], texts: BotTexts): InteractiveMessage {
  return {
    type: 'button',
    body: { text: cap(text, LIMITS.body) },
    action: { buttons: buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: `${BOT_ID}${b}`, title: label(texts, b) } })) },
  };
}

/** How an interactive message reads as plain text: for the staff inbox, and for providers without interactive messages. */
export function asText(m: InteractiveMessage): string {
  const body = m.body.text;
  if (m.type === 'list') {
    const rows = ((m.action.sections as { rows: { title: string }[] }[])[0]?.rows ?? []).map((r, i) => `${i + 1}. ${r.title}`);
    return `${body}\n\n${rows.join('\n')}\n\n${m.footer?.text ?? ''}`.trim();
  }
  const buttons = (m.action.buttons as { reply: { title: string } }[]).map((b) => `[${b.reply.title}]`).join(' ');
  return `${body}\n\n${buttons}`;
}

/** Meta's conversational components for the number: ice breakers, commands and the welcome-message event. */
export function conversationalAutomation(texts: BotTexts) {
  return {
    enable_welcome_message: true,
    prompts: [1, 2, 3, 4].map((n) => cap(texts[`ice.${n}`], LIMITS.iceBreaker)).filter(Boolean),
    commands: BOT_COMMANDS.map((c) => ({ command_name: c.name, command_description: c.description })),
  };
}
