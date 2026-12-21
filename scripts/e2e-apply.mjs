// Apply-first flow, end to end, against the LOCAL stack only (npm run dev). All people are made up.
// Run: node scripts/e2e-apply.mjs
import assert from 'node:assert/strict';
import { API as BASE } from './api-client.mjs';
const API = `${BASE}/api/v1`;
const VER = '2026-12-19';
let n = 0; const ok = (m) => console.log(`ok ${++n} ${m}`);
const call = async (method, path, body, token) => {
  const r = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { s: r.status, j };
};
const login = async (phone, audience = 'student') => {
  let c = await call('POST', '/auth/otp/request', { phone, channel: 'WHATSAPP', audience });
  if (c.s === 429 && c.j.retryAfterSeconds <= 60) {
    await new Promise((r) => setTimeout(r, (c.j.retryAfterSeconds + 1) * 1000));
    c = await call('POST', '/auth/otp/request', { phone, channel: 'WHATSAPP', audience });
  }
  assert.ok(c.j.devCode, JSON.stringify(c.j));
  const v = await call('POST', '/auth/otp/verify', { challengeId: c.j.challengeId, code: c.j.devCode });
  assert.ok(v.j.accessToken, JSON.stringify(v.j));
  return v.j;
};
const rnd = () => '+9190' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const upload = async (token, subType) => {
  const i = await call('POST', '/documents/uploads', { fileName: 'p.png', mimeType: 'image/png', sizeBytes: PNG.length, category: 'ATHLETE_DOCUMENT', subType }, token);
  assert.ok(i.j.upload, JSON.stringify(i.j));
  const f = new FormData(); for (const [k, v] of Object.entries(i.j.upload.fields)) f.append(k, v); f.append('file', new Blob([PNG], { type: 'image/png' }), 'p.png');
  const u = await fetch(i.j.upload.url, { method: 'POST', body: f }); assert.ok(u.ok, 'upload ' + u.status);
  const d = await call('POST', `/documents/${i.j.document.id}/complete`, {}, token); assert.ok(d.s < 300, JSON.stringify(d.j));
  return d.j.id;
};
const unis = (await call('GET', '/catalog/universities')).j;
const plain = unis.filter((u) => !u.openPrograms);
const withProg = unis.find((u) => u.slug === 'ies-bhopal');
const REQ = '/applications/mine/university-requests';
const yes = { accepted: true, version: VER };
const staff = (await login('+919999900001', 'staff')).accessToken;

// --- adult
const phone = rnd(); const a = await login(phone); const t = a.accessToken;
assert.equal(a.isNewUser, true);
await call('GET', '/athletes/me', null, t);
let r = await call('POST', REQ, { universityId: plain[0].id, consent: yes }, t);
assert.equal(r.j.code, 'PROFILE_INCOMPLETE'); ok('an empty profile cannot apply');
r = await call('PUT', '/athletes/me/quick', { firstName: 'Test', lastName: 'Adult', dateOfBirth: '2006-02-03', primarySport: 'Hockey', rankingLevel: 'STATE', currentClass: 'CLASS_12', city: 'Bhopal' }, t);
assert.deepEqual(r.j.completeness.apply.remaining.map((x) => x.key), ['PROFILE_PHOTO']);
const photo = await upload(t, 'PROFILE_PHOTO');
r = await call('PUT', '/athletes/me/documents', { documents: [{ type: 'PROFILE_PHOTO', documentId: photo }] }, t);
assert.equal(r.j.completeness.apply.ready, true); assert.equal(r.j.profile.status, 'DRAFT'); ok('the short form makes the athlete ready, and the profile stays open');
assert.equal((await call('POST', REQ, { universityId: plain[0].id }, t)).s, 400); ok('no consent, no application');
assert.equal((await call('POST', REQ, { universityId: plain[0].id, consent: { accepted: false, version: VER } }, t)).s, 400);
assert.equal((await call('POST', REQ, { universityId: plain[0].id, consent: { accepted: true, version: 'old' } }, t)).j.code, 'CONSENT_OUTDATED'); ok('old consent wording is refused');
r = await call('POST', REQ, { universityId: plain[0].id, consent: yes }, t); assert.equal(r.s, 201, JSON.stringify(r.j)); const id = r.j.id;
assert.equal((await call('POST', REQ, { universityId: plain[0].id, consent: yes }, t)).j.id, id); ok('applies; a second tap does not make a second one');
// --- staff outcomes
const up = (b, i = id) => call('PATCH', `/applications/university-requests/${i}`, b, staff);
assert.equal((await up({ status: 'WITHDRAWN' })).s, 400);
assert.equal((await up({ status: 'INTERESTED' })).s, 409); ok('"interested" cannot be recorded before the request was sent');
const sent = { status: 'SENT', sentTo: 'Test Sports Office', sentVia: 'EMAIL' };
assert.equal((await up(sent)).j.code, 'ATHLETE_NOT_VERIFIED'); ok('it cannot go to the university before the profile is verified');
// --- documents and reference after applying
const doc = await upload(t, 'GOVT_ID');
await call('PUT', '/athletes/me/documents', { documents: ['GOVT_ID', 'DOB_PROOF', 'ADDRESS_PROOF'].map((type) => ({ type, documentId: doc })) }, t);
r = await call('PUT', '/athletes/me/quick', { gender: 'MALE', nationality: 'Indian', email: 'test.adult@example.com', addressLine: '1 Test Road', state: 'Madhya Pradesh', zipCode: '462001', schoolName: 'Test School', reference: { name: 'Test Coach', designation: 'COACH', organization: 'Test Club', phone: '9000022222' } }, t);
assert.equal(r.j.completeness.canSubmit, true, JSON.stringify(r.j.completeness ?? r.j));
r = await call('POST', '/athletes/me/submit', {}, t); assert.equal(r.j.profile.status, 'SUBMITTED'); ok('documents and the reference can be added after applying, then submitted');
const pid = r.j.profile.id;
for (const d of r.j.profile.documents) {
  await call('GET', `/documents/${d.documentId}/url`, null, staff);
  await call('PATCH', `/athletes/${pid}/documents/${d.id}`, { verificationStatus: 'VERIFIED', documentId: d.documentId }, staff);
}
const { updatedAt: version } = (await call('GET', `/athletes/${pid}`, null, staff)).j.profile;
r = await call('POST', `/athletes/${pid}/review`, { decision: 'VERIFIED', version }, staff); assert.equal(r.j.status, 'VERIFIED', JSON.stringify(r.j).slice(0, 200));
assert.equal((await up({ status: 'SENT' })).j.code, 'SENT_TO_REQUIRED');
assert.equal((await up(sent)).j.status, 'SENT'); ok('after staff verify, it is sent, with who received it');
assert.equal((await up({ status: 'INTERESTED' })).j.status, 'INTERESTED');
assert.equal((await up({ status: 'IN_REVIEW' })).s, 409); ok('staff record "interested"; steps cannot go backwards');
assert.equal((await call('POST', `/applications/university-requests/${id}/convert`, { programId: '00000000-0000-4000-8000-000000000000' }, t)).s, 403); ok('an athlete cannot convert');
r = await call('POST', `${REQ}/${id}/withdraw`, {}, t); assert.equal(r.j.status, 'WITHDRAWN');
assert.equal((await up({ status: 'NOT_SELECTED' })).j.code, 'WITHDRAWN'); ok('an interested one can be withdrawn; staff cannot overwrite it');
// --- convert at a university with programmes
const progs = (await call('GET', `/programs?universityId=${withProg.id}&status=PUBLISHED&pageSize=100`, null, staff)).j.items;
r = await call('POST', REQ, { universityId: withProg.id, consent: yes }, t); assert.equal(r.s, 201, JSON.stringify(r.j)); const id2 = r.j.id;
const conv = (p, i = id2) => call('POST', `/applications/university-requests/${i}/convert`, { programId: p }, staff);
assert.equal((await conv(progs[0].id)).s, 409); ok('cannot convert before "interested"');
assert.equal((await up(sent, id2)).j.status, 'SENT'); assert.equal((await up({ status: 'INTERESTED' }, id2)).j.status, 'INTERESTED');
const other = (await call('GET', '/programs?status=PUBLISHED&pageSize=100', null, staff)).j.items.find((p) => p.universityId !== withProg.id && p.university?.id !== withProg.id);
if (other) { assert.equal((await conv(other.id)).j.code, 'WRONG_UNIVERSITY'); ok("another university's scholarship is refused"); }
const both = await Promise.all([conv(progs[0].id), conv(progs[0].id)]); const good = both.filter((x) => x.s === 200);
assert.ok(good.length >= 1, JSON.stringify(both)); const appId = good[0].j.applicationId;
let mine = (await call('GET', '/applications/mine?pageSize=50', null, t)).j.items; assert.equal(mine.length, 1); assert.equal(mine[0].id, appId);
r = (await call('GET', REQ, null, t)).j.items.find((x) => x.id === id2); assert.equal(r.status, 'CONVERTED'); assert.equal(r.applicationId, appId); assert.equal(r.staffNote, undefined);
ok('converting twice at once makes one application, and the athlete sees the link');
// --- the application then follows the normal path
const st = await call('GET', `/applications/${appId}`, null, staff); assert.equal(st.j.status, 'SUBMITTED', JSON.stringify(st.j).slice(0, 200));
r = await call('POST', `/applications/${appId}/review`, {}, staff); assert.equal(r.j.status, 'UNDER_REVIEW', JSON.stringify(r.j));
// --- the short form had no course and no fee terms: the athlete gives both before it goes to the university
assert.equal(mine[0].toConfirm, true, JSON.stringify(mine[0]).slice(0, 300));
assert.equal((await call('POST', `/applications/${appId}/forward`, {}, staff)).j.code, 'ATHLETE_NOT_CONFIRMED'); ok('it cannot go to the university before the athlete confirms');
const terms = (await call('GET', `/applications/mine/${appId}/confirm`, null, t)).j;
assert.ok(terms.version && terms.estimatedFee > 0 && Array.isArray(terms.courses), JSON.stringify(terms).slice(0, 300));
const stranger = (await login(rnd())).accessToken; assert.equal((await call("GET", `/applications/mine/${appId}/confirm`, null, stranger)).s, 404); ok("the athlete sees the fee terms; another athlete cannot");
const confirm = (body, who = t) => call('POST', `/applications/mine/${appId}/confirm`, body, who);
const course = terms.courses[0] ?? 'B.P.Ed.';
assert.equal((await confirm({ preferredCourse: course, consent: { version: terms.version, accepted: false } })).s, 400);
assert.equal((await confirm({ preferredCourse: course, consent: { version: 'old', accepted: true } })).j.code, 'CONSENT_OUTDATED');
if (terms.courses.length) assert.equal((await confirm({ preferredCourse: 'Not a course here', consent: { version: terms.version, accepted: true } })).j.code, 'COURSE_NOT_OFFERED');
ok('the fee terms must be accepted, in the version shown, with a course the scholarship has');
const done = await Promise.all([confirm({ preferredCourse: course, consent: { version: terms.version, accepted: true } }), confirm({ preferredCourse: course, consent: { version: terms.version, accepted: true } })]);
assert.ok(done.every((x) => x.s === 200), JSON.stringify(done.map((x) => x.j)).slice(0, 300)); assert.equal(done[0].j.toConfirm, false);
const full = (await call('GET', `/applications/${appId}`, null, staff)).j;
assert.equal(full.preferredCourse, course); assert.equal(full.agencyConsent.acceptedBy, 'ATHLETE'); assert.equal(full.agencyConsent.feeBps, terms.feeBps);
assert.equal(full.history.filter((h) => h.note?.startsWith('Course:')).length, 1); ok('confirming twice at once records the course and the consent once');
r = await call('POST', `/applications/${appId}/forward`, {}, staff); assert.equal(r.j.status, 'FORWARDED_TO_UNIVERSITY', JSON.stringify(r.j)); ok('the application is forwarded to the university');
assert.equal((await confirm({ preferredCourse: course, consent: { version: terms.version, accepted: true } })).s, 200); ok('a late second tap is not an error');
// --- scholarship directly with the short form only; minor; free limits
const b = (await login(rnd())).accessToken;
await call('PUT', '/athletes/me/quick', { firstName: 'Test', lastName: 'Young', dateOfBirth: '2010-02-03', primarySport: 'Hockey', rankingLevel: 'NONE', currentClass: 'CLASS_10', city: 'Pune' }, b);
const ph = await upload(b, 'PROFILE_PHOTO'); await call('PUT', '/athletes/me/documents', { documents: [{ type: 'PROFILE_PHOTO', documentId: ph }] }, b);
assert.equal((await call('POST', REQ, { universityId: plain[1].id, consent: yes }, b)).j.code, 'PROFILE_INCOMPLETE');
await call('PUT', '/athletes/me/quick', { guardianName: 'Test Parent', guardianPhone: '9000033333' }, b);
assert.equal((await call('POST', REQ, { universityId: plain[1].id, consent: yes }, b)).j.code, 'GUARDIAN_CONSENT_REQUIRED');
assert.equal((await call('POST', REQ, { universityId: plain[1].id, consent: { ...yes, guardianName: 'Test Parent' } }, b)).s, 201); ok('under 18 needs a parent on the profile and their agreement');
const lim = (await call('GET', '/marketing/membership', null, b)).j.limits; let blocked = null, k = 2;
while (!blocked && k < 12) { const x = await call('POST', REQ, { universityId: plain[k].id, consent: { ...yes, guardianName: 'Test Parent' } }, b); if (x.s !== 201) blocked = x.j; else k++; }
assert.equal(blocked?.code, 'MEMBERSHIP_REQUIRED', JSON.stringify(blocked)); ok(`free limit holds after ${k - 1} universities (limits ${JSON.stringify(lim)})`);
const first = (await call('GET', REQ, null, b)).j.items.find((x) => x.universityId === plain[1].id);
assert.equal((await up({ status: 'NOT_SELECTED' }, first.id)).j.status, 'NOT_SELECTED');
assert.equal((await call('POST', REQ, { universityId: plain[k].id, consent: { ...yes, guardianName: 'Test Parent' } }, b)).s, 201); ok('"not selected" frees the place');
