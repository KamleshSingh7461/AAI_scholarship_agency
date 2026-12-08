import { preview } from './inbox.util';
import type { PrismaService } from './prisma.service';

/**
 * The platform sent a WhatsApp message (notification, broadcast, automation, staff test): show it on the person's
 * inbox chat, like WhatsApp does, creating the chat if there is none. A chat nobody has written in yet is created
 * as RESOLVED, so it stays out of the "Active" list until the person replies. Never throws.
 */
export async function noteOutbound(prisma: PrismaService, o: { phone: string; body: string; at?: Date; userId?: string | null }): Promise<void> {
  try {
    if (!/^\+\d{8,15}$/.test(o.phone)) return;
    const at = o.at ?? new Date();
    const text = preview(o.body);
    const c = await prisma.waConversation.findUnique({ where: { phone: o.phone } });
    if (!c) {
      const contact = await prisma.waContact.findUnique({ where: { phone: o.phone }, select: { name: true, userId: true } });
      await prisma.waConversation
        .create({
          data: {
            phone: o.phone,
            profileName: contact?.name ?? null,
            userId: o.userId ?? contact?.userId ?? null,
            status: 'RESOLVED',
            source: 'platform',
            lastMessageAt: at,
            lastMessagePreview: text,
            lastDirection: 'OUT',
          },
        })
        .catch(() => null); // created by a parallel send
      return;
    }
    if (at < c.lastMessageAt) return;
    await prisma.waConversation.update({
      where: { id: c.id },
      data: { lastMessageAt: at, lastMessagePreview: text, lastDirection: 'OUT', ...(c.userId ? {} : { userId: o.userId ?? null }) },
    });
  } catch {
    // The inbox view is secondary: a failure here must never affect sending.
  }
}
