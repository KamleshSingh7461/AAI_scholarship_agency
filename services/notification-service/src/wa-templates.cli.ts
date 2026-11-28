/**
 * Submits the WhatsApp templates in wa-templates.ts to Meta and reports their review status.
 * Runs inside the notification-service container (uses its env):
 *   node dist/wa-templates.cli.js status   # list our templates and their Meta status
 *   node dist/wa-templates.cli.js sync     # create the ones missing on Meta, then list
 * Needs META_WA_ACCESS_TOKEN, META_WA_WABA_ID, STUDENT_WEB_URL, ADMIN_WEB_URL (META_APP_ID optional).
 */
import { WA_FOOTER, WA_OTP_TEMPLATE, WA_TEMPLATES, type WaTemplateDef } from './wa-templates';

const env = process.env;
const V = env.META_WA_API_VERSION || 'v21.0';
const TOKEN = env.META_WA_ACCESS_TOKEN ?? '';
const WABA = env.META_WA_WABA_ID ?? '';
const LANG = env.META_WA_TEMPLATE_LANG || 'en';
const BASE = { student: (env.STUDENT_WEB_URL ?? '').replace(/\/$/, ''), admin: (env.ADMIN_WEB_URL ?? '').replace(/\/$/, '') };
const SITE = (env.PUBLIC_WEB_URL ?? '').replace(/\/$/, '');
const G = `https://graph.facebook.com/${V}`;

async function graph(method: 'GET' | 'POST', path: string, body?: unknown) {
  const res = await fetch(`${G}/${path}`, {
    method,
    headers: { authorization: `Bearer ${TOKEN}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Error(json?.error?.error_user_msg || json?.error?.message || `HTTP ${res.status}`);
  return json;
}

/** A one-page sample PDF for Meta's review of document-header templates. */
function samplePdf(): Buffer {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const stream = 'BT /F1 18 Tf 72 770 Td (Alumni Connect India - sample document) Tj ET';
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

let headerHandle: string | null = null;
/** Resumable Upload API: returns a handle Meta accepts as the example for a DOCUMENT header. */
async function documentHandle(): Promise<string> {
  if (headerHandle) return headerHandle;
  let appId = env.META_APP_ID;
  if (!appId) {
    const dbg = await graph('GET', `debug_token?input_token=${encodeURIComponent(TOKEN)}`);
    appId = dbg?.data?.app_id;
  }
  if (!appId) throw new Error('META_APP_ID is needed for document templates');
  const pdf = samplePdf();
  const session = await graph('POST', `${appId}/uploads?file_name=sample.pdf&file_length=${pdf.length}&file_type=application/pdf`);
  const res = await fetch(`${G}/${session.id}`, { method: 'POST', headers: { authorization: `OAuth ${TOKEN}`, file_offset: '0' }, body: new Uint8Array(pdf) });
  const json = (await res.json()) as any;
  if (!res.ok || !json.h) throw new Error(`sample upload failed: ${JSON.stringify(json).slice(0, 200)}`);
  headerHandle = json.h as string;
  return headerHandle;
}

async function components(t: WaTemplateDef) {
  const c: any[] = [];
  if (t.header && 'text' in t.header) c.push({ type: 'HEADER', format: 'TEXT', text: t.header.text });
  if (t.header && 'document' in t.header) c.push({ type: 'HEADER', format: 'DOCUMENT', example: { header_handle: [await documentHandle()] } });
  c.push({ type: 'BODY', text: t.body, ...(t.params.length ? { example: { body_text: [t.params.map((p) => t.samples[p] ?? 'Sample')] } } : {}) });
  c.push({ type: 'FOOTER', text: WA_FOOTER });
  const buttons: any[] = [];
  if (t.button) {
    const base = BASE[t.button.portal];
    buttons.push({ type: 'URL', text: t.button.text, url: `${base}/{{1}}`, example: [`${base}/${t.button.path}`] });
  }
  if (t.siteButton) {
    if (!SITE) throw new Error('PUBLIC_WEB_URL must be set');
    buttons.push({ type: 'URL', text: t.siteButton.text, url: `${SITE}/${t.siteButton.path}` });
  }
  if (buttons.length) c.push({ type: 'BUTTONS', buttons });
  return c;
}

async function existing(): Promise<Map<string, { status: string; category: string; reason?: string }>> {
  const map = new Map<string, { status: string; category: string; reason?: string }>();
  let next: string | null = `${WABA}/message_templates?fields=name,status,category,language,rejected_reason&limit=200`;
  while (next) {
    const page: any = await graph('GET', next);
    for (const t of page.data ?? []) if (t.language === LANG) map.set(t.name, { status: t.status, category: t.category, reason: t.rejected_reason });
    next = page.paging?.next ? page.paging.next.replace(`${G}/`, '') : null;
  }
  return map;
}

async function main() {
  const cmd = process.argv[2] ?? 'status';
  if (!TOKEN || !WABA) throw new Error('META_WA_ACCESS_TOKEN and META_WA_WABA_ID must be set');
  if (!BASE.student || !BASE.admin) throw new Error('STUDENT_WEB_URL and ADMIN_WEB_URL must be set');
  let have = await existing();
  if (cmd === 'sync') {
    for (const t of WA_TEMPLATES) {
      if (have.has(t.name)) continue;
      try {
        const r = await graph('POST', `${WABA}/message_templates`, { name: t.name, language: LANG, category: 'UTILITY', components: await components(t) });
        console.log(`submitted  ${t.name.padEnd(30)} ${r.status ?? ''} ${r.category ?? ''}`);
      } catch (err) {
        console.log(`FAILED     ${t.name.padEnd(30)} ${(err as Error).message}`);
      }
    }
    if (!have.has(WA_OTP_TEMPLATE.name)) {
      try {
        const r = await graph('POST', `${WABA}/message_templates`, {
          name: WA_OTP_TEMPLATE.name,
          language: LANG,
          category: 'AUTHENTICATION',
          components: [
            { type: 'BODY', add_security_recommendation: true },
            { type: 'FOOTER', code_expiration_minutes: WA_OTP_TEMPLATE.expiryMinutes },
            { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: WA_OTP_TEMPLATE.buttonText }] },
          ],
        });
        console.log(`submitted  ${WA_OTP_TEMPLATE.name.padEnd(30)} ${r.status ?? ''} ${r.category ?? ''}`);
      } catch (err) {
        console.log(`FAILED     ${WA_OTP_TEMPLATE.name.padEnd(30)} ${(err as Error).message}`);
      }
    }
    have = await existing();
  }
  console.log('\nTemplate                         Status       Category');
  for (const t of WA_TEMPLATES) {
    const h = have.get(t.name);
    console.log(`${t.name.padEnd(32)} ${(h?.status ?? 'NOT SUBMITTED').padEnd(12)} ${h?.category ?? ''}${h?.reason && h.reason !== 'NONE' ? `  (${h.reason})` : ''}`);
  }
  const o = have.get(WA_OTP_TEMPLATE.name);
  const inUse = env.META_WA_OTP_TEMPLATE === WA_OTP_TEMPLATE.name ? 'in use' : `not in use (META_WA_OTP_TEMPLATE=${env.META_WA_OTP_TEMPLATE ?? ''})`;
  console.log(`${WA_OTP_TEMPLATE.name.padEnd(32)} ${(o?.status ?? 'NOT SUBMITTED').padEnd(12)} ${o?.category ?? ''}  login code, ${inUse}`);
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
