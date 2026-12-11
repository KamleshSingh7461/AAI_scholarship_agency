import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * The build this server is running (Next.js writes one id per build to .next/BUILD_ID), for open tabs to notice a
 * new release (components/release-watch.tsx).
 */
export const dynamic = 'force-dynamic';

let release: Promise<string> | null = null;
const read = () =>
  (release ??= readFile(path.join(process.cwd(), '.next', 'BUILD_ID'), 'utf8')
    .then((s) => s.trim())
    .catch(() => (process.env.NODE_ENV === 'production' ? '' : 'dev')));

export async function GET() {
  return Response.json({ release: await read() }, { headers: { 'Cache-Control': 'no-store' } });
}
