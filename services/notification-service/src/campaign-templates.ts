/**
 * WhatsApp broadcast campaigns: reading a Meta template's variables and buttons, checking how a campaign fills them,
 * and building the per-recipient components Meta needs. Pure functions (no I/O) so they can be unit tested.
 */
import type { WaTemplateDef } from './wa-templates';

/** Meta rejects parameters with new lines, tabs, more than 4 spaces in a row, or empty text. */
export function waParam(v: unknown): string {
  const s = String(v ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {4,}/g, '   ')
    .trim();
  return (s || '-').slice(0, 900);
}


export type HeaderFormat = 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';

/** A Meta template reduced to what a campaign needs to fill. */
export interface CampaignTemplate {
  name: string;
  language: string;
  category: string;
  status: string;
  /** NAMED templates use {{first_name}}; POSITIONAL use {{1}} */
  paramFormat: 'POSITIONAL' | 'NAMED';
  header: { format: HeaderFormat; text: string | null; params: string[] } | null;
  body: string;
  bodyParams: string[];
  footer: string | null;
  /** sample: for a dynamic URL button, the page from the template's example (e.g. "login?signup=1"), used as the default link */
  buttons: { index: number; type: string; text: string; url: string | null; dynamic: boolean; sample?: string | null }[];
  /** True when the server is not connected to Meta and this is a local sample, never sent to Meta */
  localSample?: boolean;
}

/** Fields of the recipient a variable can be filled with. */
export const FIELDS = ['firstName', 'fullName', 'sport', 'city', 'state', 'scholarshipCount', 'topScholarship', 'stepsLeft'] as const;
export type Field = (typeof FIELDS)[number];
export const FIELD_LABEL: Record<Field, string> = {
  firstName: 'First name',
  fullName: 'Full name',
  sport: 'Sport',
  city: 'City',
  state: 'State',
  scholarshipCount: 'Open scholarships that fit them',
  topScholarship: 'Best-fitting scholarship',
  stepsLeft: 'Profile steps left',
};
/** Fields that need the open scholarships looked up */
export const MATCH_FIELDS: readonly Field[] = ['scholarshipCount', 'topScholarship'];

export type Source = { kind: 'fixed'; text: string } | { kind: 'field'; field: Field; fallback: string };

export interface CampaignParams {
  header?: { kind: 'text'; value: Source } | { kind: 'media'; link: string };
  /** One per template body variable, in the template's order */
  body: Source[];
  /** Dynamic URL buttons: the part after the template's base URL. Copy-code buttons: the code. */
  buttons: { index: number; value: string; utm: boolean }[];
}

export interface Recipient {
  phone: string;
  userId?: string | null;
  firstName?: string | null;
  fullName?: string | null;
  sport?: string | null;
  city?: string | null;
  state?: string | null;
  gender?: string | null;
  /** YYYY-MM-DD */
  dateOfBirth?: string | null;
  /** Profile stage (athletes only) */
  stage?: string | null;
  stepsLeft?: number | null;
  /** Filled by matchPrograms; null when nothing fits (so the fallback text is used) */
  scholarshipCount?: number | null;
  topScholarship?: string | null;
}

/** An open scholarship programme with who may apply (from the university service). */
export interface OpenProgram {
  name: string;
  university: string;
  eligibleSports: string[];
  /** ANY | MALE | FEMALE */
  genderEligibility: string;
  minAge: number | null;
  maxAge: number | null;
  seatsLeft: number;
}

/** Age in whole years on `now`, or null without a valid date of birth. */
export function ageOn(dob: string | null | undefined, now = new Date()): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}/.test(dob)) return null;
  const [y, m, d] = dob.slice(0, 10).split('-').map(Number);
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d)) age--;
  return age;
}

/**
 * Open programmes this person can apply to: sport listed (or the programme takes any sport), gender allowed and age
 * within range. Whatever we do not know about the person (no sport yet, no date of birth) does not rule a programme
 * out, so people who have not filled their profile see everything that is open.
 */
export function matchPrograms(r: Recipient, programs: OpenProgram[], now = new Date()): { count: number; top: string | null } {
  const sport = r.sport?.trim().toLowerCase();
  const age = ageOn(r.dateOfBirth, now);
  const fits = programs.filter((p) => {
    if (p.seatsLeft <= 0) return false;
    if (sport && p.eligibleSports.length && !p.eligibleSports.some((s) => s.trim().toLowerCase() === sport)) return false;
    if (p.genderEligibility !== 'ANY' && (r.gender === 'MALE' || r.gender === 'FEMALE') && p.genderEligibility !== r.gender) return false;
    if (age !== null && p.minAge !== null && age < p.minAge) return false;
    if (age !== null && p.maxAge !== null && age > p.maxAge) return false;
    return true;
  });
  const best = [...fits].sort((a, b) => b.seatsLeft - a.seatsLeft)[0];
  return { count: fits.length, top: best ? `${best.name} (${best.university})` : null };
}

/** Whether filling these params needs the open scholarships looked up. */
export function usesMatchFields(p: CampaignParams | undefined): boolean {
  const srcs = [...(p?.body ?? []), ...(p?.header?.kind === 'text' ? [p.header.value] : [])];
  return srcs.some((s) => s?.kind === 'field' && MATCH_FIELDS.includes(s.field));
}

/** Tags are short labels: trimmed, single spaces, lower case, at most 40 characters. */
export function normalizeTag(t: unknown): string | null {
  const s = String(t ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N} _:.\-]/gu, '')
    .slice(0, 40)
    .trim();
  return s || null;
}

export function normalizeTags(list: unknown): string[] {
  return Array.isArray(list) ? [...new Set(list.map(normalizeTag).filter((x): x is string => !!x))].slice(0, 30) : [];
}

const VAR = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;
/** Non-global copy for .test() (a /g regex keeps state between calls) */
const HAS_VAR = /\{\{\s*[A-Za-z0-9_]+\s*\}\}/;

/** Variable keys in the order they first appear: ['1', '2'] or ['first_name', 'sport']. */
export function varsOf(text: string | null | undefined): string[] {
  const out: string[] = [];
  for (const m of (text ?? '').matchAll(VAR)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/** Turns one template as Meta's Graph API returns it (with `components`) into a CampaignTemplate. */
export function parseMetaTemplate(raw: any): CampaignTemplate {
  const comps: any[] = Array.isArray(raw?.components) ? raw.components : [];
  const h = comps.find((c) => c.type === 'HEADER');
  const b = comps.find((c) => c.type === 'BODY');
  const f = comps.find((c) => c.type === 'FOOTER');
  const btns: any[] = comps.find((c) => c.type === 'BUTTONS')?.buttons ?? [];
  return {
    name: String(raw?.name ?? ''),
    language: String(raw?.language ?? ''),
    category: String(raw?.category ?? ''),
    status: String(raw?.status ?? ''),
    paramFormat: raw?.parameter_format === 'NAMED' ? 'NAMED' : 'POSITIONAL',
    header: h ? { format: (h.format ?? 'TEXT') as HeaderFormat, text: h.text ?? null, params: varsOf(h.text) } : null,
    body: String(b?.text ?? ''),
    bodyParams: varsOf(b?.text),
    footer: f?.text ?? null,
    buttons: btns.map((x, index) => ({
      index,
      type: String(x.type ?? ''),
      text: String(x.text ?? ''),
      url: x.url ?? null,
      dynamic: (x.type === 'URL' && HAS_VAR.test(String(x.url ?? ''))) || x.type === 'COPY_CODE',
      sample: x.type === 'URL' ? urlSample(String(x.url ?? ''), Array.isArray(x.example) ? String(x.example[0] ?? '') : '') : null,
    })),
  };
}

/** The variable part of a URL button's example: "https://a.b/{{1}}" with example "https://a.b/login?signup=1" gives "login?signup=1". */
export function urlSample(url: string, example: string): string | null {
  const at = url.search(/\{\{/);
  if (at < 0 || !example || !example.startsWith(url.slice(0, at))) return null;
  return example.slice(at) || null;
}

/** One of our template definitions as Meta would return it once approved. */
export function defToTemplate(d: WaTemplateDef, lang: string, baseUrl: string, footer: string, status = 'LOCAL_SAMPLE'): CampaignTemplate {
  const base = baseUrl.replace(/\/$/, '');
  const buttons: CampaignTemplate['buttons'] = [];
  if (d.button) buttons.push({ index: buttons.length, type: 'URL', text: d.button.text, url: `${base}/{{1}}`, dynamic: true, sample: d.button.path });
  if (d.quickReply) buttons.push({ index: buttons.length, type: 'QUICK_REPLY', text: d.quickReply, url: null, dynamic: false });
  return {
    name: d.name,
    language: lang,
    category: d.category ?? 'UTILITY',
    status,
    paramFormat: 'POSITIONAL',
    header: d.header && 'text' in d.header ? { format: 'TEXT', text: d.header.text, params: varsOf(d.header.text) } : null,
    body: d.body,
    bodyParams: varsOf(d.body),
    footer,
    buttons,
    localSample: status === 'LOCAL_SAMPLE' || undefined,
  };
}

/** Our own notification templates shown as campaign templates when the server is not connected to Meta (local dev). */
export function localSampleTemplates(defs: WaTemplateDef[], lang: string, publicUrl: string, footer: string, marketing: WaTemplateDef[] = [], studentUrl = publicUrl): CampaignTemplate[] {
  const site = publicUrl.replace(/\/$/, '');
  const sample: CampaignTemplate = {
    name: 'aci_scholarship_alert',
    language: lang,
    category: 'MARKETING',
    status: 'LOCAL_SAMPLE',
    paramFormat: 'POSITIONAL',
    header: { format: 'TEXT', text: 'New scholarships for {{1}}', params: ['1'] },
    body: 'Hi {{1}}, new sports scholarships are open at our partner universities. Apply free from your phone before seats fill up.\n\nReply STOP to stop these messages.',
    bodyParams: ['1'],
    footer,
    buttons: [{ index: 0, type: 'URL', text: 'See scholarships', url: `${site}/{{1}}`, dynamic: true }],
    localSample: true,
  };
  return [
    ...marketing.map((d) => defToTemplate(d, lang, studentUrl, footer)),
    sample,
    ...defs.slice(0, 3).map((d) => ({
      name: d.name,
      language: lang,
      category: 'UTILITY',
      status: 'LOCAL_SAMPLE',
      paramFormat: 'POSITIONAL' as const,
      header: d.header && 'text' in d.header ? { format: 'TEXT' as const, text: d.header.text, params: [] } : null,
      body: d.body,
      bodyParams: varsOf(d.body),
      footer,
      buttons: d.button ? [{ index: 0, type: 'URL', text: d.button.text, url: `${site}/{{1}}`, dynamic: true }] : [],
      localSample: true,
    })),
  ];
}

/** Problems with how a campaign fills a template; empty when it can be sent. */
export function checkParams(t: CampaignTemplate, p: CampaignParams | undefined): string[] {
  const errs: string[] = [];
  if (!p || !Array.isArray(p.body)) return ['Fill in the message variables'];
  if (p.body.length !== t.bodyParams.length) errs.push(`The message has ${t.bodyParams.length} variable(s); ${p.body.length} filled`);
  p.body.forEach((s, i) => errs.push(...checkSource(s, `Message variable ${i + 1}`)));
  if (t.header?.format === 'TEXT' && t.header.params.length) {
    if (p.header?.kind !== 'text') errs.push('Fill in the header variable');
    else errs.push(...checkSource(p.header.value, 'Header variable'));
  }
  if (t.header && ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(t.header.format)) {
    if (p.header?.kind !== 'media' || !/^https:\/\/\S+$/.test(p.header.link)) errs.push(`The template needs a ${t.header.format.toLowerCase()}: give a public https link to it`);
  }
  for (const b of t.buttons.filter((x) => x.dynamic)) {
    const v = p.buttons?.find((x) => x.index === b.index);
    if (b.type === 'COPY_CODE' && !v?.value?.trim()) errs.push(`Give the code for the "${b.text}" button`);
    if (v && v.value.length > 1500) errs.push(`The "${b.text}" link is too long`);
  }
  return errs;
}

function checkSource(s: Source | undefined, label: string): string[] {
  if (!s) return [`${label} is empty`];
  if (s.kind === 'fixed') return s.text?.trim() ? [] : [`${label} is empty`];
  if (s.kind === 'field') return (FIELDS as readonly string[]).includes(s.field) ? (s.fallback?.trim() ? [] : [`${label} needs a fallback for people without a ${FIELD_LABEL[s.field].toLowerCase()}`]) : [`${label}: unknown field`];
  return [`${label} is not valid`];
}

export function valueOf(s: Source, r: Recipient): string {
  if (s.kind === 'fixed') return s.text;
  const v = r[s.field];
  return v && String(v).trim() ? String(v).trim() : s.fallback;
}

/** Automations' slugs start with "auto-" and are tagged utm_medium=automation; campaigns are "broadcast". */
export const utmQuery = (slug: string) => `utm_source=whatsapp&utm_medium=${slug.startsWith('auto-') ? 'automation' : 'broadcast'}&utm_campaign=wa-${slug}`;

/** The dynamic part of a URL button for this campaign, with the UTM tags added when asked. */
export function buttonSuffix(value: string, utm: boolean, slug: string): string {
  const v = value.trim().replace(/^\/+/, '');
  if (!utm) return v;
  const [path, hash] = v.split('#');
  return `${path}${path.includes('?') ? '&' : '?'}${utmQuery(slug)}${hash !== undefined ? `#${hash}` : ''}`;
}

const param = (t: CampaignTemplate, key: string, text: string) =>
  t.paramFormat === 'NAMED' ? { type: 'text', parameter_name: key, text: waParam(text) } : { type: 'text', text: waParam(text) };

/** The `components` array Meta needs to send this template to one recipient. */
export function buildComponents(t: CampaignTemplate, p: CampaignParams, r: Recipient, slug: string): unknown[] {
  const out: unknown[] = [];
  if (t.header?.format === 'TEXT' && t.header.params.length && p.header?.kind === 'text')
    out.push({ type: 'header', parameters: [param(t, t.header.params[0], valueOf(p.header.value, r))] });
  if (t.header && ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(t.header.format) && p.header?.kind === 'media') {
    const kind = t.header.format.toLowerCase();
    out.push({ type: 'header', parameters: [{ type: kind, [kind]: { link: p.header.link } }] });
  }
  if (t.bodyParams.length) out.push({ type: 'body', parameters: t.bodyParams.map((k, i) => param(t, k, valueOf(p.body[i], r))) });
  for (const b of t.buttons.filter((x) => x.dynamic)) {
    const v = p.buttons?.find((x) => x.index === b.index);
    if (b.type === 'COPY_CODE') out.push({ type: 'button', sub_type: 'copy_code', index: String(b.index), parameters: [{ type: 'coupon_code', coupon_code: (v?.value ?? '').trim() }] });
    else out.push({ type: 'button', sub_type: 'url', index: String(b.index), parameters: [{ type: 'text', text: buttonSuffix(v?.value ?? '', v?.utm ?? true, slug) }] });
  }
  return out;
}

/** The message as the recipient reads it (for the message log and previews). */
export function renderText(t: CampaignTemplate, p: CampaignParams, r: Recipient, slug: string): string {
  const fill = (text: string, keys: string[], sources: (Source | undefined)[]) =>
    text.replace(VAR, (m, k: string) => {
      const i = keys.indexOf(k);
      const s = sources[i];
      return s ? valueOf(s, r) : m;
    });
  const header =
    t.header?.format === 'TEXT' && t.header.text
      ? fill(t.header.text, t.header.params, [p.header?.kind === 'text' ? p.header.value : undefined])
      : t.header
        ? `[${t.header.format.toLowerCase()}]`
        : null;
  const body = fill(t.body, t.bodyParams, p.body);
  const links = t.buttons
    .map((b) => {
      const v = p.buttons?.find((x) => x.index === b.index);
      if (b.type === 'URL' && b.url) return `[${b.text}] ${b.dynamic ? b.url.replace(VAR, buttonSuffix(v?.value ?? '', v?.utm ?? true, slug)) : b.url}`;
      if (b.type === 'COPY_CODE') return `[${b.text}] ${v?.value ?? ''}`;
      return `[${b.text}]`;
    })
    .join('\n');
  return [header, body, t.footer, links].filter(Boolean).join('\n\n');
}

/** A URL-safe slug for utm_campaign. */
export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'campaign'
  );
}

/** Words in an inbound WhatsApp reply that mean "stop sending me broadcasts" / "start again". */
/**
 * Splits pasted numbers: one per line or separated by commas/semicolons, so "98765 43210" stays one number.
 * A line of several space-separated numbers (more digits than one number can have) is split on spaces too.
 */
export function splitNumbers(text: string | null | undefined): string[] {
  return (text ?? '')
    .split(/[\r\n,;]+/)
    .flatMap((line) => {
      const t = line.trim();
      if (!t) return [];
      return t.replace(/\D/g, '').length > 13 ? t.split(/\s+/) : [t];
    })
    .filter(Boolean);
}

export function optWord(text: string | null | undefined): 'stop' | 'start' | null {
  const t = (text ?? '').trim().toLowerCase().replace(/[^a-z ]/g, '');
  if (['stop', 'unsubscribe', 'stop promotions', 'stop messages', 'opt out', 'optout'].includes(t)) return 'stop';
  if (['start', 'subscribe', 'resume promotions', 'opt in', 'optin'].includes(t)) return 'start';
  return null;
}
