/**
 * Branded HTML email. Table-based with inline styles so it renders the same in Gmail, Outlook and Apple Mail.
 * The logo is an inline (CID) attachment, so it shows without loading remote images.
 */
import { EMAIL_BY_KEY, type EmailDef } from './email-templates';

export const LOGO_CID = 'aci-logo@alumniindia';

export interface EmailCompany {
  legalName: string;
  address?: string;
  cin?: string;
  gstin?: string;
  supportEmail: string;
  studentPortalUrl: string;
}

/** Emails that go to staff (employees, the support inbox), not athletes: their footer and greeting say so. */
const STAFF_EMAILS = new Set(['referral_code', 'account_deletion_requested', 'university_request_staff', 'wa_enquiry']);

const C = {
  page: '#f3f4f6',
  card: '#ffffff',
  border: '#e5e7eb',
  ink: '#121110',
  text: '#3f3f46',
  muted: '#71717a',
  faint: '#a1a1aa',
  brand: '#d0262e',
  panel: '#fafafa',
};
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const TONE: Record<NonNullable<EmailDef['tone']>, { label: string; fg: string; bg: string }> = {
  action: { label: 'Action required', fg: '#ae1c23', bg: '#fef2f2' },
  success: { label: 'Confirmation', fg: '#14783a', bg: '#ecfdf3' },
  warning: { label: 'Important', fg: '#9a5b00', bg: '#fff8e6' },
  info: { label: 'Update', fg: '#3f3f46', bg: '#f4f4f5' },
};

export const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Fills {{var}} with HTML-escaped values; *text* becomes bold. */
function fill(tpl: string, vars: Record<string, unknown>): string {
  return esc(tpl)
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => esc(vars[k] ?? ''))
    .replace(/\*([^*]+)\*/g, `<strong style="color:${C.ink};">$1</strong>`);
}

const p = (html: string) => `<p style="margin:0 0 16px;font-family:${FONT};font-size:15px;line-height:24px;color:${C.text};">${html}</p>`;

function detailsTable(rows: { label: string; value: string; strong?: boolean }[]): string {
  const tr = rows
    .map(
      (r, i) => `<tr>
  <td style="padding:12px 16px;${i ? `border-top:1px solid ${C.border};` : ''}font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};width:42%;vertical-align:top;">${r.label}</td>
  <td style="padding:12px 16px;${i ? `border-top:1px solid ${C.border};` : ''}font-family:${FONT};font-size:14px;line-height:20px;color:${C.ink};font-weight:${r.strong ? 700 : 600};text-align:right;vertical-align:top;">${r.value}</td>
</tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border:1px solid ${C.border};border-radius:8px;background:${C.panel};margin:4px 0 24px;">${tr}</table>`;
}

function button(label: string, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;"><tr>
  <td align="center" bgcolor="${C.brand}" style="border-radius:6px;">
    <a href="${esc(href)}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:6px;">${esc(label)}</a>
  </td></tr></table>
<p style="margin:0 0 24px;font-family:${FONT};font-size:12px;line-height:18px;color:${C.faint};">Or open: <a href="${esc(href)}" style="color:${C.muted};text-decoration:underline;word-break:break-all;">${esc(href)}</a></p>`;
}

/** Plain-text body (any template, including admin-edited ones) as paragraphs, with links made clickable. */
function textToHtml(body: string): string {
  return body
    .split(/\n\s*\n/)
    .map((para) => p(esc(para.trim()).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, `<a href="$1" style="color:${C.brand};">$1</a>`)))
    .join('');
}

export function renderEmailHtml(input: {
  key: string;
  subject: string;
  text: string;
  vars: Record<string, unknown>;
  company: EmailCompany;
  /** Last footer line; defaults to the athlete-account note. */
  footerNote?: string;
}): string {
  const { key, subject, text, vars, company } = input;
  const def = EMAIL_BY_KEY.get(key);
  const staff = STAFF_EMAILS.has(key);
  const name = !vars.name || vars.name === 'there' ? (staff ? 'Team' : 'Athlete') : vars.name;
  const v = { ...vars, name };

  let inner: string;
  let preheader: string;
  if (def) {
    const tone = TONE[def.tone ?? 'info'];
    preheader = fill(def.preheader, v).replace(/<[^>]+>/g, '');
    const rows = (def.rows ?? [])
      .map(([label, value, strong]) => ({ label: esc(label), value: fill(value, v), strong }))
      .filter((r) => r.value.trim() && r.value.trim() !== '-');
    inner = `
<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${tone.bg};color:${tone.fg};font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">${tone.label}</span>
<h1 style="margin:16px 0 20px;font-family:${FONT};font-size:24px;line-height:32px;font-weight:700;color:${C.ink};letter-spacing:-0.01em;">${fill(def.title, v)}</h1>
${p(`Dear ${esc(name)},`)}
${def.intro.map((t) => p(fill(t, v))).join('')}
${rows.length ? detailsTable(rows) : ''}
${(def.outro ?? []).map((t) => p(fill(t, v))).join('')}
${def.cta ? button(def.cta.label, `${company.studentPortalUrl}/${def.cta.path.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => encodeURIComponent(String(v[k as keyof typeof v] ?? '')))}`) : ''}`;
  } else {
    preheader = text.split('\n').find((l) => l.trim()) ?? subject;
    inner = `<h1 style="margin:0 0 20px;font-family:${FONT};font-size:22px;line-height:30px;font-weight:700;color:${C.ink};">${esc(subject)}</h1>${textToHtml(text)}`;
  }

  const footerLines = [
    `<strong style="color:${C.muted};">${esc(company.legalName)}</strong>`,
    company.address ? esc(company.address) : '',
    [company.cin && `CIN ${esc(company.cin)}`, company.gstin && `GSTIN ${esc(company.gstin)}`].filter(Boolean).join(' &nbsp;|&nbsp; '),
    `Questions? Write to <a href="mailto:${esc(company.supportEmail)}" style="color:${C.muted};">${esc(company.supportEmail)}</a>`,
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<title>${esc(subject)}</title>
<style>@media only screen and (max-width:620px){.px{padding-left:20px!important;padding-right:20px!important}.outer{padding:16px 8px!important}h1{font-size:21px!important;line-height:28px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};">
<tr><td class="outer" align="center" style="padding:32px 12px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${C.card};border:1px solid ${C.border};border-radius:10px;border-top:4px solid ${C.brand};">
    <tr><td class="px" style="padding:28px 40px 20px;border-bottom:1px solid ${C.border};">
      <img src="cid:${LOGO_CID}" width="168" alt="${esc(company.legalName)}" style="display:block;width:168px;max-width:60%;height:auto;border:0;">
    </td></tr>
    <tr><td class="px" style="padding:32px 40px 16px;">${inner}
      ${p(`Warm regards,<br><strong style="color:${C.ink};">Team Alumni Connect India</strong>`)}
    </td></tr>
  </table>
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
    <tr><td style="padding:24px 40px 8px;font-family:${FONT};font-size:12px;line-height:19px;color:${C.faint};text-align:center;">
      ${footerLines.join('<br>')}
    </td></tr>
    <tr><td style="padding:8px 40px 0;font-family:${FONT};font-size:11px;line-height:17px;color:${C.faint};text-align:center;">
      ${esc(input.footerNote ?? (staff ? 'You are receiving this email because you work with the Alumni Connect India team.' : 'You are receiving this email because you have an athlete account with Alumni Connect India.'))}
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}
