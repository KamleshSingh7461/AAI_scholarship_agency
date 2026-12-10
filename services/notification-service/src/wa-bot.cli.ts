/**
 * Sets the WhatsApp number's conversational components on Meta: the ice breakers shown before someone's first
 * message, the /commands, and the welcome-message event the auto-reply menu answers. Texts are the defaults in
 * bot-menu.ts with a super admin's edits from the database on top. Same as "Push to WhatsApp" in Admin → WhatsApp →
 * Auto-reply. Runs inside the notification-service container (uses its env):
 *   node dist/wa-bot.cli.js status   # what Meta has now, and what we would send
 *   node dist/wa-bot.cli.js push     # send ours to Meta, then show what Meta has
 * Needs META_WA_ACCESS_TOKEN, META_WA_PHONE_NUMBER_ID and NOTIFICATION_DATABASE_URL.
 */
import { MetaGraph } from './meta-graph';
import { conversationalAutomation, mergeTexts } from './bot-menu';
import { PrismaClient } from './generated/prisma';

const env = process.env;

async function main() {
  const cmd = process.argv[2] ?? 'status';
  if (!['status', 'push'].includes(cmd)) throw new Error('Usage: node dist/wa-bot.cli.js status|push');
  if (!env.META_WA_ACCESS_TOKEN || !env.META_WA_PHONE_NUMBER_ID) throw new Error('META_WA_ACCESS_TOKEN and META_WA_PHONE_NUMBER_ID must be set');
  const meta = new MetaGraph({
    token: env.META_WA_ACCESS_TOKEN,
    wabaId: env.META_WA_WABA_ID ?? '',
    phoneNumberId: env.META_WA_PHONE_NUMBER_ID,
    version: env.META_WA_API_VERSION || 'v21.0',
    lang: env.META_WA_TEMPLATE_LANG || 'en',
    studentWebUrl: env.STUDENT_WEB_URL ?? '',
    adminWebUrl: env.ADMIN_WEB_URL ?? '',
    publicWebUrl: env.PUBLIC_WEB_URL ?? '',
  });
  const prisma = new PrismaClient(env.NOTIFICATION_DATABASE_URL ? { datasources: { db: { url: env.NOTIFICATION_DATABASE_URL } } } : undefined);
  try {
    const row = await prisma.waBotSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
    const ours = conversationalAutomation(mergeTexts(row?.texts));
    if (cmd === 'push') {
      await meta.setConversationalAutomation(ours);
      await prisma.waBotSettings.upsert({ where: { id: 'default' }, create: { id: 'default', pushedAt: new Date() }, update: { pushedAt: new Date() } }).catch(() => null);
      console.log('Pushed to Meta.');
    } else console.log('Ours:', JSON.stringify(ours, null, 2));
    console.log('On Meta:', JSON.stringify(await meta.conversationalAutomation(), null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
