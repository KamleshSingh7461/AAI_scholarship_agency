/**
 * Submits the WhatsApp templates in wa-templates.ts to Meta and reports their review status. The same is available
 * to super admins in the admin panel (Settings → WhatsApp); this is the command-line fallback.
 * Runs inside the notification-service container (uses its env):
 *   node dist/wa-templates.cli.js status   # list our templates and their Meta status
 *   node dist/wa-templates.cli.js sync     # create the ones missing on Meta, then list
 * Needs META_WA_ACCESS_TOKEN, META_WA_WABA_ID, STUDENT_WEB_URL, ADMIN_WEB_URL (META_APP_ID optional).
 */
import { MetaGraph } from './meta-graph';
import { WA_OTP_TEMPLATE, WA_TEMPLATES } from './wa-templates';

const env = process.env;
const meta = new MetaGraph({
  token: env.META_WA_ACCESS_TOKEN ?? '',
  wabaId: env.META_WA_WABA_ID ?? '',
  phoneNumberId: env.META_WA_PHONE_NUMBER_ID,
  appId: env.META_APP_ID,
  version: env.META_WA_API_VERSION || 'v21.0',
  lang: env.META_WA_TEMPLATE_LANG || 'en',
  studentWebUrl: env.STUDENT_WEB_URL ?? '',
  adminWebUrl: env.ADMIN_WEB_URL ?? '',
  universityWebUrl: env.UNIVERSITY_WEB_URL || env.ADMIN_WEB_URL || '',
  publicWebUrl: env.PUBLIC_WEB_URL ?? '',
});

async function main() {
  const cmd = process.argv[2] ?? 'status';
  if (!meta.configured) throw new Error('META_WA_ACCESS_TOKEN and META_WA_WABA_ID must be set');
  if (!env.STUDENT_WEB_URL || !env.ADMIN_WEB_URL) throw new Error('STUDENT_WEB_URL and ADMIN_WEB_URL must be set');
  let have = await meta.templates();
  if (cmd === 'sync') {
    for (const name of [...WA_TEMPLATES.map((t) => t.name), WA_OTP_TEMPLATE.name]) {
      if (have.has(name)) continue;
      try {
        const r = await meta.submit(name);
        console.log(`submitted  ${name.padEnd(30)} ${r.status ?? ''} ${r.category ?? ''}`);
      } catch (err) {
        console.log(`FAILED     ${name.padEnd(30)} ${(err as Error).message}`);
      }
    }
    have = await meta.templates();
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
