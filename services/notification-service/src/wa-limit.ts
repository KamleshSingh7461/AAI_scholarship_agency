// Meta's messaging limit: how many different people our WhatsApp number may message first in a moving 24-hour period.
// Pure functions only, so they can be unit tested without a database.

/** People per 24 hours for a Meta tier ("TIER_250", "TIER_2K", "TIER_UNLIMITED"): Infinity when unlimited, null when unknown. */
export function parseTier(tier: string | null | undefined): number | null {
  const t = String(tier ?? '').trim().toUpperCase();
  if (t === 'TIER_UNLIMITED') return Infinity;
  const m = /^TIER_(\d+)(K|M)?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === 'K' ? 1000 : m[2] === 'M' ? 1_000_000 : 1);
  return n > 0 ? n : null;
}

/** Part of the limit broadcasts and automations never use, so login codes and application updates still go out. */
export function reserveFor(limit: number): number {
  return Number.isFinite(limit) ? Math.min(1000, Math.max(25, Math.ceil(limit * 0.05))) : 0;
}

/** How many more people broadcasts and automations may message now. Infinity when the limit is unknown or unlimited. */
export function broadcastRoom(limit: number | null, used: number): number {
  if (limit === null || !Number.isFinite(limit)) return Infinity;
  return Math.max(0, limit - reserveFor(limit) - used);
}
