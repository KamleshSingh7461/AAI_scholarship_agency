#!/usr/bin/env node
// Only for looking at the app in a desktop browser: the gateway refuses other origins, so the browser calls this instead.
//   TARGET=http://localhost:8080 PORT=8799 node scripts/web-dev-proxy.mjs
import http from 'node:http';

const TARGET = process.env.TARGET || 'http://localhost:8080';
const PORT = Number(process.env.PORT || 8799);
const PASS = ['authorization', 'content-type', 'x-aci-client', 'accept'];

http
  .createServer(async (req, res) => {
    const origin = req.headers.origin ?? '';
    const cors = /^http:\/\/localhost(:\d+)?$/.test(origin)
      ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE', 'access-control-allow-headers': PASS.join(), 'access-control-expose-headers': 'x-pages', vary: 'Origin' }
      : {};
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
    try {
      // Sent on as text (the app only sends JSON): with a binary body, Node's fetch fails on a 401 answer.
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = Object.fromEntries(PASS.filter((k) => req.headers[k]).map((k) => [k, req.headers[k]]));
      const up = await fetch(TARGET + req.url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks).toString() : undefined });
      res.writeHead(up.status, { ...cors, ...(up.headers.get('x-pages') ? { 'x-pages': up.headers.get('x-pages') } : {}), 'content-type': up.headers.get('content-type') ?? 'application/json' });
      res.end(Buffer.from(await up.arrayBuffer()));
    } catch (e) {
      res.writeHead(502, cors).end(e.message);
    }
  })
  .listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT} -> ${TARGET}`));
