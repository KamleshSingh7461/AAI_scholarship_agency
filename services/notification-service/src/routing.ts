/**
 * WhatsApp enquiry routing, the parts with no database: who gets the next enquiry (round robin), and the staff
 * emails' subject, threading ids and text.
 */

export interface RotationMember {
  userId: string;
  name: string;
  inRotation: boolean;
  available: boolean;
  lastAssignedAt: Date | null;
  /** From the staff account; members without one cannot be sent enquiries */
  email: string | null;
}

/**
 * The next person to get an enquiry: among members in the rotation, marked available and with an email address,
 * the one who was given an enquiry least recently (never given one goes first). Ties by name, so the order is stable.
 */
export function pickNext<T extends RotationMember>(members: T[]): T | null {
  const eligible = members.filter((m) => m.inRotation && m.available && !!m.email);
  eligible.sort((a, b) => {
    const ta = a.lastAssignedAt?.getTime() ?? -Infinity;
    const tb = b.lastAssignedAt?.getTime() ?? -Infinity;
    return ta !== tb ? ta - tb : a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId);
  });
  return eligible[0] ?? null;
}

/** Whether a chat that already has an assignee stays with them: yes unless they are a rotation member who is away. */
export function keepAssignee(member: Pick<RotationMember, 'inRotation' | 'available'> | null | undefined): boolean {
  return !member || !member.inRotation || member.available;
}

export const enquiryRef = (refNo: number) => `WA-${refNo}`;

const lastDigits = (phone: string) => `…${phone.replace(/\D/g, '').slice(-4)}`;

/** The same subject on every email of the enquiry, so mail apps keep them in one thread. */
export function enquirySubject(refNo: number, name: string | null, phone: string): string {
  const who = name?.trim() ? `${name.trim().slice(0, 60)} (${lastDigits(phone)})` : lastDigits(phone);
  return `[${enquiryRef(refNo)}] WhatsApp enquiry: ${who}`;
}

/** The domain of our From address, for Message-IDs. */
export function mailDomain(from: string): string {
  const m = /@([a-z0-9.-]+\.[a-z]{2,})/i.exec(from);
  return m ? m[1].toLowerCase() : 'alumniindia.com';
}

export function threadMessageId(conversationId: string, domain: string, now: Date): string {
  return `<wa-${conversationId}-${now.getTime().toString(36)}@${domain}>`;
}

const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;
export const MAX_CC = 10;

/** Cleans a list of addresses (comma, semicolon or newline separated). Returns the bad ones too, to show the admin. */
export function parseEmails(raw: string | string[] | null | undefined): { emails: string[]; invalid: string[] } {
  const parts = (Array.isArray(raw) ? raw : String(raw ?? '').split(/[,;\n]/)).map((s) => String(s ?? '').trim().toLowerCase()).filter(Boolean);
  const emails = [...new Set(parts.filter((e) => EMAIL_RE.test(e)))];
  return { emails, invalid: parts.filter((e) => !EMAIL_RE.test(e)) };
}

export interface EnquiryMessage {
  at: Date;
  body: string;
  /** IN (the person) | OUT (us) */
  direction: string;
  auto?: boolean;
  sentByName?: string | null;
}

export type EnquiryEmailKind = 'new' | 'followup' | 'reassigned' | 'unassigned' | 'moved';

export interface EnquiryEmailInput {
  kind: EnquiryEmailKind;
  refNo: number;
  name: string | null;
  phone: string;
  /** Who the chat is assigned to now */
  assigneeName: string | null;
  /** new: why the bot handed over; reassigned / moved: who changed it */
  reason?: string | null;
  byName?: string | null;
  outsideHours?: boolean;
  messages: EnquiryMessage[];
  link: string;
  /** Matched athlete account */
  athleteName?: string | null;
}

const IST = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const when = (d: Date) => IST.format(d).replace(/\b(am|pm)\b/, (x) => x.toUpperCase());

const MAX_MESSAGES = 12;
const MAX_BODY = 700;

/** Plain text of a staff email about an enquiry (the HTML is built from it). */
/** What an enquiry email says; the plain text and the designed email are both made from it. */
export function enquiryParts(e: EnquiryEmailInput) {
  const ref = enquiryRef(e.refNo);
  const who = e.name?.trim() || 'Someone';
  const lines: string[] = [];
  switch (e.kind) {
    case 'new':
      lines.push(`${who} (${e.phone}) wants to talk to the team on WhatsApp, and the chat has been assigned to ${e.assigneeName ?? 'you'}.`);
      if (e.reason) lines.push(`Why: ${e.reason}.`);
      if (e.outsideHours) lines.push('It came in outside support hours; the person was told we reply from the next working morning.');
      break;
    case 'unassigned':
      lines.push(`${who} (${e.phone}) wants to talk to the team on WhatsApp, but nobody in the enquiry rotation is available, so the chat is not assigned yet.`);
      if (e.reason) lines.push(`Why: ${e.reason}.`);
      lines.push('Please pick it up in the inbox, or ask a super admin to mark someone available.');
      break;
    case 'followup':
      lines.push(`${who} wrote again on WhatsApp (${ref}).`);
      break;
    case 'reassigned':
      lines.push(`${e.byName ?? 'A colleague'} assigned the WhatsApp chat with ${who} (${e.phone}) to ${e.assigneeName ?? 'you'}.`);
      break;
    case 'moved':
      lines.push(`The WhatsApp chat with ${who} (${ref}) is now with ${e.assigneeName ?? 'someone else'}${e.byName ? ` (changed by ${e.byName})` : ''}. You do not need to reply to it.`);
      break;
  }
  if (e.athleteName) lines.push(`Matched athlete account: ${e.athleteName}.`);

  const shown = e.kind === 'moved' ? [] : e.messages.slice(-MAX_MESSAGES);
  const more = e.messages.length > shown.length ? ` (last ${shown.length} of ${e.messages.length})` : '';
  const title = {
    new: `${who} wants to talk to us`,
    unassigned: `${who} is waiting, and nobody is assigned`,
    followup: `${who} wrote again`,
    reassigned: `The chat with ${who} is now with ${e.assigneeName ?? 'you'}`,
    moved: `The chat with ${who} has moved`,
  }[e.kind];
  return {
    title,
    intro: lines,
    heading: `${e.kind === 'followup' ? 'New messages' : 'Latest messages'}${more}`,
    messages: shown.map((m) => ({
      when: when(m.at),
      incoming: m.direction === 'IN',
      from: m.direction === 'IN' ? who : m.auto ? 'Auto-reply' : (m.sentByName ?? 'Us'),
      body: m.body.length > MAX_BODY ? `${m.body.slice(0, MAX_BODY)}…` : m.body,
    })),
    link: e.kind === 'moved' ? null : e.link,
    note: `Replies to this email are not sent to the person on WhatsApp. Answer in the inbox; it keeps everything in one place. Reference ${ref}.`,
  };
}

export function enquiryEmailText(e: EnquiryEmailInput): string {
  const { intro, heading, messages, link, note } = enquiryParts(e);
  return [
    ...intro,
    messages.length ? `${heading}:\n\n${messages.map((m) => `${m.when} · ${m.from}:\n${m.body}`).join('\n\n')}` : '',
    link ? `Open the chat and reply: ${link}` : '',
    note,
  ]
    .filter(Boolean)
    .join('\n\n');
}
