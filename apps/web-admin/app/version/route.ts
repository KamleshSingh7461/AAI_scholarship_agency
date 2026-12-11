/** The release this server is running, for open tabs to compare with their own (components/release-watch.tsx). */
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ release: process.env.NEXT_PUBLIC_RELEASE ?? '' }, { headers: { 'Cache-Control': 'no-store' } });
}
