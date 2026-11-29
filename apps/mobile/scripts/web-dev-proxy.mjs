#!/usr/bin/env node
/**
 * Local-only helper for previewing the app in a desktop browser (`expo start --web`).
 * The gateway only allows CORS from the real websites, so the web preview calls this proxy instead
 * (set EXPO_PUBLIC_WEB_API_URL=http://localhost:8788 in apps/mobile/.env.local). Phones are unaffected:
 * native apps are not subject to CORS and keep using the real API URL.
 *
 *   node apps/mobile/scripts/web-dev-proxy.mjs            # forwards to https://api.interested.alumniindia.com
 *   TARGET=http://localhost:8080 node apps/mobile/scripts/web-dev-proxy.mjs
 */
import http from 'node:http';

const TARGET = (process.env.TARGET || 'https://api.interested.alumniindia.com').replace(/\/+$/, '');
const PORT = Number(process.env.PORT || 8788);
const ALLOWED = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const cors = (origin) =>
  origin && ALLOWED.test(origin)
    ? {
        'access-control-allow-origin': origin,
        'access-control-allow-credentials': 'true',
        'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'access-control-allow-headers': 'authorization,content-type,x-aci-client,accept',
        vary: 'Origin',
      }
    : {};

http
  .createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors(origin));
      return res.end();
    }
    if (!req.url?.startsWith('/api/')) {
      res.writeHead(404, cors(origin));
      return res.end('Only /api/* is proxied');
    }
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = {};
      for (const k of ['authorization', 'content-type', 'x-aci-client', 'accept']) if (req.headers[k]) headers[k] = req.headers[k];
      const upstream = await fetch(`${TARGET}${req.url}`, {
        method: req.method,
        headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
        redirect: 'manual',
      });
      const out = { ...cors(origin) };
      for (const k of ['content-type', 'location', 'cache-control']) {
        const v = upstream.headers.get(k);
        if (v) out[k] = v;
      }
      res.writeHead(upstream.status, out);
      res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (e) {
      res.writeHead(502, { ...cors(origin), 'content-type': 'application/json' });
      res.end(JSON.stringify({ statusCode: 502, message: `Proxy could not reach ${TARGET}: ${e.message}` }));
    }
  })
  .listen(PORT, () => console.log(`web dev proxy: http://localhost:${PORT}/api/* -> ${TARGET}`));
