#!/usr/bin/env node
/**
 * A stand-in DigiLocker for local testing: the authorize, token, e-Aadhaar and revoke endpoints of the
 * "Requester - Meri Pehchaan API Specification" v2.4, with made-up people. Never used on a server: athlete-service
 * refuses any address outside .gov.in when APP_ENV=production.
 *
 *   node scripts/mock-digilocker.mjs        (port 4999, or MOCK_DIGILOCKER_PORT)
 *   DIGILOCKER_BASE_URL=http://localhost:4999 DIGILOCKER_CLIENT_ID=local-test DIGILOCKER_CLIENT_SECRET=local-test-secret
 */
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

const PORT = Number(process.env.MOCK_DIGILOCKER_PORT ?? 4999);
const CLIENT_ID = process.env.DIGILOCKER_CLIENT_ID || 'local-test';
const SECRET = process.env.DIGILOCKER_CLIENT_SECRET || 'local-test-secret';

const year = new Date().getFullYear();
const POA = 'co="" house="12" street="Lake Road" lm="Near Stadium" loc="Shivaji Nagar" vtc="Bhopal" subdist="Huzur" dist="Bhopal" state="Madhya Pradesh" country="India" pc="462001" po="TT Nagar"';
const PEOPLE = {
  adult: { name: 'RAVI PRASAD KUMAR', dob: `14-05-${year - 20}`, gender: 'M' },
  // The same Aadhaar as `adult`, through a second DigiLocker account
  adult2: { name: 'Ravi Prasad Kumar', dob: `14-05-${year - 20}`, gender: 'M' },
  minor: { name: 'Meena Devi Patel', dob: `02-03-${year - 15}`, gender: 'F' },
  single: { name: 'Suresh', dob: `21-07-${year - 19}`, gender: 'M' },
  parent: { name: 'Harish Patel', dob: `09-09-${year - 48}`, gender: 'M' },
  yearonly: { name: 'Anita Rao', dob: String(year - 21), gender: 'F' },
  notlinked: { name: 'Not Linked', status: 404, error: 'aadhaar_not_linked' },
  notshared: { name: 'Not Shared', status: 403, error: 'insufficient_scope' },
  tampered: { name: 'Tampered Reply', dob: `14-05-${year - 20}`, gender: 'M', badHmac: true },
};
const uuid = (k) => createHash('sha256').update(k).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
const codes = new Map();
const tokens = new Map();

const json = (res, status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
const body = async (req) => {
  let s = '';
  for await (const c of req) s += c;
  return new URLSearchParams(s);
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  const path = u.pathname.replace('/public/oauth2', '');

  if (path === '/1/authorize') {
    const q = u.searchParams;
    const bad = ['client_id', 'redirect_uri', 'state', 'code_challenge', 'purpose', 'service_name'].filter((k) => !q.get(k));
    if (bad.length || q.get('client_id') !== CLIENT_ID || q.get('code_challenge_method') !== 'S256' || q.get('response_type') !== 'code') return json(res, 400, { error: 'invalid_request', missing: bad });
    const pick = q.get('person');
    const back = new URL(q.get('redirect_uri'));
    back.searchParams.set('state', q.get('state'));
    if (pick === 'deny') {
      back.searchParams.set('error', 'access_denied');
      back.searchParams.set('error_description', 'User denied the request');
      return res.writeHead(302, { location: back.href }).end();
    }
    if (PEOPLE[pick]) {
      const code = randomBytes(20).toString('hex');
      codes.set(code, { person: pick, challenge: q.get('code_challenge'), redirect: q.get('redirect_uri') });
      back.searchParams.set('code', code);
      return res.writeHead(302, { location: back.href }).end();
    }
    const links = [...Object.entries(PEOPLE).map(([k, p]) => [k, `${p.name}${p.dob ? ` (${p.dob})` : ''}`]), ['deny', 'Deny']];
    res.writeHead(200, { 'content-type': 'text/html' });
    return res.end(
      `<title>Local stand-in for DigiLocker</title><body style="font:16px sans-serif;max-width:32rem;margin:3rem auto"><h1>Local stand-in for DigiLocker</h1><p>Test only. ${esc(q.get('service_name'))}: ${esc(q.get('purpose'))}</p><ul>${links
        .map(([k, l]) => `<li style="margin:.6rem 0"><a href="${esc(`${u.pathname}${u.search}&person=${k}`)}">${esc(l)}</a></li>`)
        .join('')}</ul>`,
    );
  }

  if (path === '/1/token' && req.method === 'POST') {
    const b = await body(req);
    const c = codes.get(b.get('code'));
    codes.delete(b.get('code'));
    if (b.get('client_id') !== CLIENT_ID || b.get('client_secret') !== SECRET) return json(res, 400, { error: 'invalid_client' });
    const challenge = createHash('sha256').update(b.get('code_verifier') ?? '').digest('base64url');
    if (!c || c.challenge !== challenge || c.redirect !== b.get('redirect_uri')) return json(res, 400, { error: 'invalid_grant' });
    const t = randomBytes(20).toString('hex');
    tokens.set(t, c.person);
    const p = PEOPLE[c.person];
    // The account name is deliberately wrong: only the e-Aadhaar XML may be trusted.
    // The two published specifications spell the account id differently; one person gets the other spelling.
    const idField = c.person === 'single' ? 'digilocker_id' : 'digilockerid';
    return json(res, 200, { access_token: t, expires_in: 3600, token_type: 'Bearer', scope: 'files.issueddocs', [idField]: uuid(c.person), name: 'Self Declared', dob: '01011990', gender: p.gender, eaadhaar: 'Y' });
  }

  if (path === '/3/xml/eaadhaar') {
    const p = PEOPLE[tokens.get((req.headers.authorization ?? '').replace('Bearer ', ''))];
    if (!p) return json(res, 401, { error: 'invalid_token' });
    if (p.status) return json(res, p.status, { error: p.error });
    const xml = `<?xml version="1.0" encoding="UTF-8"?><Certificate><CertificateData><KycRes ret="Y"><UidData uid="xxxxxxxx0000"><Poi dob="${p.dob}" gender="${p.gender}" name="${p.name}"/><Poa ${POA}/><Pht>bm90IGEgcGhvdG8=</Pht></UidData></KycRes></CertificateData></Certificate>`;
    const hmac = createHmac('sha256', p.badHmac ? 'someone-else' : SECRET).update(xml).digest('base64');
    return res.writeHead(200, { 'content-type': 'application/xml', hmac }).end(xml);
  }

  if (path === '/1/revoke' && req.method === 'POST') {
    const b = await body(req);
    console.log(`revoked: ${tokens.delete(b.get('token'))}`);
    return json(res, 200, {});
  }
  return json(res, 404, { error: 'not_found' });
}).listen(PORT, '127.0.0.1', () => console.log(`Local stand-in for DigiLocker on http://localhost:${PORT}`));
