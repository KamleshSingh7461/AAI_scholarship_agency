/**
 * Branded HTML email. Table-based with inline styles so it renders the same in Gmail, Outlook and Apple Mail.
 * The logo is an inline (CID) attachment, so it shows without loading remote images.
 */
import { EMAIL_BY_KEY, type EmailDef } from './email-templates';
import { enquiryParts, type EnquiryEmailInput } from './routing';

export const LOGO_CID = 'aci-logo@alumniindia';

export interface EmailCompany {
  legalName: string;
  address?: string;
  cin?: string;
  gstin?: string;
  supportEmail: string;
  studentPortalUrl: string;
  adminPortalUrl: string;
  publicSiteUrl: string;
}

/** Emails to the people of a partner university */
export const UNIVERSITY_EMAILS = ['university_new_application', 'university_approval_returned', 'university_new_request', 'university_item_approved', 'university_item_returned'];

/** Emails that go to staff (employees, the support inbox), not athletes: their footer and greeting say so. */
const STAFF_EMAILS = new Set(['otp', 'referral_code', 'account_deletion_requested', 'university_request_staff', 'wa_enquiry', ...UNIVERSITY_EMAILS]);

const C = {
  page: '#ffffff',
  card: '#ffffff',
  line: '#e3e6eb',
  ink: '#13213a',
  text: '#3b4558',
  muted: '#667085',
  brand: '#d0262e',
  soft: '#f6f7f9',
};
/** Archivo is the website's font; mail apps that do not load fonts (Gmail, Outlook) use Helvetica or Arial, which are close to it. */
const FONT = "Archivo, 'Helvetica Neue', Helvetica, Arial, sans-serif";

type Tone = NonNullable<EmailDef['tone']>;
/** What stands at the right of the logo when the email has no label of its own. */
const LABEL: Record<Tone, string> = { award: 'Scholarship award', action: 'Action required', warning: 'Important', success: 'Confirmation', info: 'Update' };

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
    .replace(/\*([^*]+)\*/g, `<strong style="font-weight:600;color:${C.ink};">$1</strong>`);
}

const p = (html: string) => `<p style="margin:0 0 14px;font-family:${FONT};font-size:16px;line-height:25px;color:${C.text};">${html}</p>`;
const heading = (s: string) => `<h2 style="margin:0 0 12px;font-family:${FONT};font-size:16px;line-height:24px;font-weight:600;color:${C.ink};">${s}</h2>`;
const table = (style: string, rows: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${style}">${rows}</table>`;

const titleRow = (title: string) => `<tr><td class="px" style="padding:28px 36px 0;">
  <h1 style="margin:0;font-family:${FONT};font-size:28px;line-height:36px;font-weight:600;letter-spacing:-0.01em;color:${C.ink};">${title}</h1>
</td></tr>`;

/** The one email that celebrates: the award and its value on navy, across the full width. */
const awardRow = (title: string, label: string, value: string) => `<tr><td class="px" bgcolor="${C.ink}" style="padding:32px 36px 30px;background:${C.ink};">
  <h1 style="margin:0 0 20px;font-family:${FONT};font-size:32px;line-height:40px;font-weight:600;letter-spacing:-0.01em;color:#ffffff;">${title}</h1>
  <p style="margin:0 0 4px;font-family:${FONT};font-size:14px;line-height:20px;color:#b8c1d1;">${label}</p>
  <p class="big" style="margin:0;font-family:${FONT};font-size:48px;line-height:54px;font-weight:600;letter-spacing:-0.02em;color:#ffffff;">${value}</p>
</td></tr><tr><td height="14" style="height:14px;font-size:0;line-height:0;">&nbsp;</td></tr>`;

/** The one thing to see first: an amount or a date as on a statement, a code on a quiet panel. */
function highlight(label: string, value: string, code?: boolean): string {
  const small = `<p style="margin:0 0 4px;font-family:${FONT};font-size:14px;line-height:20px;color:${C.muted};">${label}</p>`;
  const cell = code ? `bgcolor="${C.soft}" style="padding:14px 20px 16px;background:${C.soft};border-radius:6px;"` : 'style="padding:0;"';
  return table(
    'margin:4px 0 20px;',
    `<tr><td ${cell}>${small}<p class="big" style="margin:0;font-family:${FONT};font-size:${code ? 36 : 40}px;line-height:46px;font-weight:600;letter-spacing:${code ? '0.12em' : '-0.02em'};color:${C.ink};word-break:break-word;">${value}</p></td></tr>`,
  );
}

function detailsTable(rows: { label: string; value: string; strong?: boolean }[]): string {
  const cell = (i: number) => `padding:10px 0;border-top:1px solid ${C.line};${i === rows.length - 1 ? `border-bottom:1px solid ${C.line};` : ''}font-family:${FONT};font-size:15px;line-height:22px;vertical-align:top;`;
  return table(
    'margin:2px 0 22px;',
    rows
      .map((r, i) =>
        // A link gets the full width: next to its label it would break in the middle
        /^https?:/.test(r.value)
          ? `<tr><td colspan="2" style="${cell(i)}color:${C.muted};">${r.label}<br><a href="${r.value}" style="color:${C.ink};text-decoration:underline;word-break:break-word;">${r.value.replace(/^https?:\/\//, '')}</a></td></tr>`
          : `<tr>
  <td width="38%" style="${cell(i)}padding-right:16px;color:${C.muted};">${r.label}</td>
  <td align="right" style="${cell(i)}text-align:right;color:${r.strong ? C.brand : C.ink};font-weight:${r.strong ? 600 : 400};word-break:break-word;">${r.value}</td>
</tr>`,
      )
      .join(''),
  );
}

function steps(list: string[]): string {
  const cell = `padding:0 0 8px;font-family:${FONT};font-size:16px;line-height:25px;vertical-align:top;`;
  return heading('What happens next') + table('margin:0 0 12px;', list.map((t, i) => `<tr><td width="28" style="${cell}width:28px;color:${C.brand};font-weight:600;">${i + 1}.</td><td style="${cell}color:${C.text};">${t}</td></tr>`).join(''));
}

const attached = (text: string) =>
  table('margin:0 0 20px;', `<tr><td bgcolor="${C.soft}" style="padding:16px 20px;background:${C.soft};border-radius:6px;font-family:${FONT};font-size:15px;line-height:22px;color:${C.ink};"><strong style="font-weight:600;">${text}</strong><br><span style="font-size:14px;color:${C.muted};">PDF, attached to this email</span></td></tr>`);

/** Outlook on Windows draws the button from the VML part, everybody else from the link. */
function button(label: string, href: string): string {
  const h = esc(href);
  const l = esc(label);
  return `<table role="presentation" class="full" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px;"><tr><td>
  <!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${h}" style="height:48px;v-text-anchor:middle;width:240px;" arcsize="10%" stroke="f" fillcolor="${C.brand}"><w:anchorlock/><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${l}</center></v:roundrect><![endif]-->
  <!--[if !mso]><!--><a class="btn" href="${h}" target="_blank" style="display:inline-block;padding:13px 28px;background:${C.brand};border-radius:5px;font-family:${FONT};font-size:16px;font-weight:600;line-height:22px;color:#ffffff;text-decoration:none;text-align:center;">${l}</a><!--<![endif]-->
</td></tr></table>`;
}

/** The latest WhatsApp messages as a plain record; ours are on the grey panel. */
const chat = (list: ReturnType<typeof enquiryParts>['messages']) =>
  table(
    'margin:0 0 20px;',
    list
      .map(
        (m) => `<tr><td ${m.incoming ? '' : `bgcolor="${C.soft}" `}style="padding:14px 16px;border-top:1px solid ${C.line};${m.incoming ? '' : `background:${C.soft};`}font-family:${FONT};">
  <p style="margin:0 0 4px;font-size:13px;line-height:19px;color:${C.muted};"><strong style="font-weight:600;color:${C.ink};">${esc(m.from)}</strong> &nbsp;${esc(m.when)}</p>
  <p style="margin:0;font-size:16px;line-height:25px;color:${C.text};word-break:break-word;">${esc(m.body).replace(/\n/g, '<br>')}</p></td></tr>`,
      )
      .join(''),
  );

/** Plain-text body (any template, including admin-edited ones) as paragraphs, with links made clickable. */
function textToHtml(body: string): string {
  return body
    .split(/\n\s*\n/)
    .map((para) => p(esc(para.trim()).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, `<a href="$1" style="color:${C.brand};word-break:break-all;">$1</a>`)))
    .join('');
}

export function renderEmailHtml(input: {
  key: string;
  subject: string;
  text: string;
  vars: Record<string, unknown>;
  company: EmailCompany;
  /** A WhatsApp enquiry: drawn as a chat instead of from the text */
  enquiry?: EnquiryEmailInput;
  /** Last footer line; defaults to the athlete-account note. */
  footerNote?: string;
}): string {
  const { key, subject, text, vars, company } = input;
  const def = EMAIL_BY_KEY.get(key);
  const staff = STAFF_EMAILS.has(key);
  const name = !vars.name || vars.name === 'there' ? (staff ? 'Team' : 'Athlete') : vars.name;
  const v: Record<string, unknown> = { ...vars, name };
  const link = (c: NonNullable<EmailDef['cta']>) =>
    `${c.portal === 'admin' ? company.adminPortalUrl : company.studentPortalUrl}/${c.path.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => encodeURIComponent(String(v[k] ?? '')))}`;

  let top: string;
  let label = LABEL.info;
  let inner: string;
  let preheader: string;
  if (def) {
    preheader = fill(def.preheader, v).replace(/<[^>]+>/g, '');
    const rows = (def.rows ?? [])
      .map(([label, value, strong]) => ({ label: esc(label), value: fill(value, v), strong }))
      .filter((r) => r.value.trim() && r.value.trim() !== '-');
    const tone = def.tone ?? 'info';
    label = def.label ?? LABEL[tone];
    const big = def.highlight && { label: fill(def.highlight[0], v), value: fill(def.highlight[1], v), code: def.highlight[2] };
    const onNavy = tone === 'award' && big;
    top = onNavy ? awardRow(fill(def.title, v), onNavy.label, onNavy.value) : titleRow(fill(def.title, v));
    inner = [
      def.greeting === false ? '' : p(`Dear ${esc(name)},`),
      ...def.intro.map((t) => p(fill(t, v))),
      big && !onNavy ? highlight(big.label, big.value, big.code) : '',
      rows.length ? detailsTable(rows) : '',
      def.attached ? attached(fill(def.attached, v)) : '',
      def.steps ? steps(def.steps.map((t) => fill(t, v))) : '',
      ...(def.outro ?? []).map((t) => p(fill(t, v))),
      def.cta ? button(def.cta.label, link(def.cta)) : '',
    ].join('\n');
  } else if (input.enquiry) {
    const e = enquiryParts(input.enquiry);
    preheader = e.intro[0];
    label = 'WhatsApp enquiry';
    top = titleRow(esc(e.title));
    inner = [
      ...e.intro.map((t) => p(esc(t))),
      e.messages.length ? heading(esc(e.heading)) + chat(e.messages) : '',
      e.link ? button('Open the chat and reply', e.link) : '',
      `<p style="margin:0 0 16px;font-family:${FONT};font-size:14px;line-height:22px;color:${C.muted};">${esc(e.note)}</p>`,
    ].join('\n');
  } else {
    preheader = text.split('\n').find((l) => l.trim()) ?? subject;
    top = titleRow(esc(subject));
    inner = textToHtml(text);
  }

  const a = (href: string, text: string) => `<a href="${esc(href)}" style="color:${C.ink};text-decoration:underline;">${esc(text)}</a>`;
  const legal = [
    `<strong style="font-weight:600;color:${C.ink};">${esc(company.legalName)}</strong>`,
    company.address ? esc(company.address) : '',
    [company.cin && `CIN ${esc(company.cin)}`, company.gstin && `GSTIN ${esc(company.gstin)}`].filter(Boolean).join(' &nbsp;|&nbsp; '),
  ].filter(Boolean);
  const note = input.footerNote ?? (staff ? 'You are receiving this email because you work with the Alumni Connect India team.' : 'You are receiving this email because you have an athlete account with Alumni Connect India.');
  const gap = ' &nbsp;&nbsp;&nbsp; ';

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
<!--[if !mso]><!--><link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600&display=swap" rel="stylesheet"><!--<![endif]-->
<style>@media only screen and (max-width:660px){.px{padding-left:24px!important;padding-right:24px!important}.outer{padding:0!important}.card{border:0!important}h1{font-size:25px!important;line-height:32px!important}.big{font-size:34px!important;line-height:42px!important}.full{width:100%!important}.btn{display:block!important}}</style></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page};">
<tr><td class="outer" align="center" style="padding:8px 8px 16px;">
  <table class="card" role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:640px;background:${C.card};border:1px solid ${C.line};">
    <tr><td class="px" style="padding:20px 36px 18px;border-bottom:1px solid ${C.line};">
      ${table('', `<tr><td width="200" style="width:200px;"><a href="${esc(company.publicSiteUrl)}" target="_blank" style="text-decoration:none;color:${C.ink};font-family:${FONT};font-size:17px;font-weight:600;"><img src="cid:${LOGO_CID}" width="176" alt="Alumni Connect India" style="display:block;width:176px;height:auto;border:0;"></a></td>
      <td align="right" valign="middle" style="font-family:${FONT};font-size:13px;line-height:18px;color:${C.muted};text-align:right;">${esc(label)}</td></tr>`)}
    </td></tr>
    ${top}
    <tr><td class="px" style="padding:14px 36px 8px;">${inner}
      ${input.enquiry || key === 'otp' ? '' : p(`Warm regards,<br><span style="color:${C.ink};">Team Alumni Connect India</span>`)}
    </td></tr>
    <tr><td class="px" style="padding:18px 36px 20px;border-top:1px solid ${C.line};font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};">
      <p style="margin:0 0 10px;">${a(company.publicSiteUrl, 'Website')}${gap}${staff ? a(company.adminPortalUrl, 'Portal') : a(company.studentPortalUrl, 'Athlete portal')}${gap}${a(`mailto:${company.supportEmail}`, 'Contact us')}</p>
      ${legal.join('<br>')}
      <p style="margin:10px 0 0;">${esc(note)}</p>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}
