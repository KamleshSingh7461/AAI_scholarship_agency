#!/usr/bin/env node
// Checks, against a running local stack, that the server itself refuses each role what it may not do.
//   1. every endpoint × every role, against the table below (written by hand from the agreed role table, not from the code)
//   2. ID checks, the two-person rule, staff accounts and email logins
// An endpoint that is not in the table fails the run, so a new one cannot be added without deciding who may use it.
// Usage: npm run e2e:roles
import { randomUUID } from 'node:crypto';
import { API, ApiError, env, Session, staff, TINY_PDF, TINY_PNG } from './api-client.mjs';

let passed = 0;
const failures = [];
const check = (cond, msg) => {
  if (cond) passed++;
  else failures.push(msg);
};
const section = (t) => console.log(`\n${t}`);
/** The call must be refused with this code. */
const refused = async (msg, code, fn) => {
  try {
    await fn();
    check(false, `${msg}: was allowed`);
  } catch (e) {
    check(e instanceof ApiError && e.body?.code === code, `${msg}: expected ${code}, got ${e.body?.code ?? e.message}`);
  }
};
/** Codes to one address are at least 10 seconds apart. */
async function waitCode(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e.status !== 429) throw e;
    await new Promise((r) => setTimeout(r, (e.body.retryAfterSeconds + 1) * 1000));
    return fn();
  }
}

function finish(crash) {
  if (crash) failures.push(`stopped early: ${crash.message}`);
  if (failures.length) {
    console.log(`\n\x1b[31m${failures.length} failed\x1b[0m, ${passed} passed`);
    for (const f of failures.slice(0, 60)) console.log(`  ✖ ${f}`);
    process.exit(1);
  }
  console.log(`\n\x1b[32mAll ${passed} checks passed.\x1b[0m`);
}
process.on('uncaughtException', finish);

const run = String(Date.now()).slice(-7);
const root = new Session('SUPER_ADMIN');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
const newUniversity = (who, name = `Role Test ${run}`) => who.post('/api/v1/universities', { name, city: 'Pune' });
const repUni = await newUniversity(root, `Rep Test ${run}`);
const otherUni = await newUniversity(root, `Other Test ${run}`);

const [admin, reviewer, finance, support, catalogue, rep, employee, both] = await Promise.all([
  staff(root, 1, ['ADMIN']),
  staff(root, 2, ['REVIEWER']),
  staff(root, 3, ['FINANCE']),
  staff(root, 4, ['SUPPORT']),
  staff(root, 5, ['CATALOGUE_EDITOR']),
  staff(root, 6, ['UNIVERSITY_REP'], { universityId: repUni.id }),
  staff(root, 7, ['EMPLOYEE']),
  staff(root, 8, ['SUPPORT', 'REVIEWER']),
]);
const athlete = new Session('ATHLETE');
await athlete.login(`+9197${run}0`, 'student');

// ---------------------------------------------------------------- 1. endpoints × roles
const A = 'ADMIN', V = 'REVIEWER', F = 'FINANCE', S = 'SUPPORT', C = 'CATALOGUE_EDITOR', U = 'UNIVERSITY_REP', E = 'EMPLOYEE', X = 'ATHLETE';
const SUPER = [];
const ANYONE = 'anyone'; // no login needed, or open to every signed-in person and limited to their own records inside
const TABLE = [
  [ANYONE, 'GET /auth/.well-known/jwks.json', 'GET /auth/roles', 'GET /auth/me', 'PATCH /auth/me', '* /auth/me/*', 'POST /auth/otp/*', 'POST /auth/refresh', 'POST /auth/logout', 'GET /auth/card-photo'],
  [[A], 'GET /auth/users', 'POST /auth/users', 'PATCH /auth/users/{id}', 'POST /auth/users/{id}/sessions/revoke', 'GET /auth/phones', 'POST /auth/phones/{id}/id-checks', 'POST /auth/phones/{id}/sign-out', 'GET /auth/audit'],
  [[X], '* /athletes/me', '* /athletes/me/*', '* /applications/mine', '* /applications/mine/*', 'GET /awards/mine', '* /renewals/mine', 'POST /renewals/{yearId}/registration', '* /esign/envelopes/mine', '* /esign/envelopes/mine/*', '* /marketing/membership', '* /marketing/membership/*', 'GET /marketing/rewards/me', 'GET /marketing/rewards/me/*'],
  [[A, V, F, S, U], 'GET /athletes', 'GET /athletes/stats', 'GET /athletes/{id}/basics'],
  [[A, V, U], 'GET /athletes/{id}'],
  [[A, V], 'GET /athletes/kpis', 'GET /athletes/{id}/activity', 'POST /athletes/{id}/review', 'POST /athletes/{id}/identity/decision', 'PATCH /athletes/{id}/documents/{docId}'],
  [[A, V, F, C, U], 'GET /universities', 'GET /universities/inventory', 'GET /universities/{id}', 'GET /programs', 'GET /programs/{id}', 'GET /universities/{id}/allocations'],
  [[A, V, F, U], 'GET /universities/{id}/agreements'],
  [[A, C], 'POST /universities', 'PATCH /universities/{id}'],
  // A university proposes for itself only; checked with real records in e2e-university.
  [[A, C, U], 'PATCH /universities/{id}/profile', 'POST /universities/{id}/submit', 'POST /programs', 'PATCH /programs/{id}', 'POST /programs/{id}/submit'],
  [[U], '* /auth/university-team', '* /auth/university-team/{id}/*', 'GET /applications/received-requests', '* /applications/received-requests/{id}/*'],
  [[A], 'POST /universities/{id}/publish', 'POST /universities/{id}/return', 'POST /programs/{id}/publish', 'POST /programs/{id}/return', 'POST /programs/{id}/close', 'POST /programs/{id}/archive'],
  [[A], 'POST /universities/{id}/agreements', 'POST /universities/{id}/allocations', 'PATCH /agreements/{id}', 'PATCH /allocations/{id}', 'POST /allocations/{id}/close'],
  [ANYONE, 'GET /catalog/*', 'GET /media/{id}'],
  [[A, V], 'GET /applications/university-requests', 'GET /applications/university-requests/kpis', 'GET /applications/university-requests/{id}', 'PATCH /applications/university-requests/{id}', '* /applications/university-requests/{id}/*'],
  [[A, V, F, U], 'GET /applications', 'GET /applications/{id}', 'GET /awards', 'GET /awards/dashboard', 'GET /awards/{id}', 'GET /renewals'],
  [[A, V], 'GET /applications/kpis', 'POST /applications/{id}/notes', 'POST /applications/{id}/review', 'POST /applications/{id}/forward', 'POST /applications/{id}/reject', 'POST /awards/{id}/remind'],
  [[A], 'POST /applications', 'POST /applications/{id}/withdraw', 'POST /applications/{id}/university-decision/confirm', 'POST /applications/{id}/university-decision/return'],
  [[A, U], 'POST /applications/{id}/university-decision'],
  [[A], 'POST /awards/{id}/suspend', 'POST /awards/{id}/reinstate', 'POST /awards/{id}/revoke', 'POST /awards/{id}/resend-agreements'],
  [[A, F, U], 'POST /awards/{id}/university-confirmation'],
  [[A, F], 'POST /awards/{id}/agency-fee', 'GET /awards/tax-invoices', 'POST /awards/tax-invoices/issue/{awardId}'],
  [SUPER, 'POST /awards/lifecycle/run'],
  [[A, F], 'GET /payments', 'GET /payments/summary', 'GET /payments/{id}/details', 'POST /payments/{id}/refund', 'GET /payments/refunds/waiting', 'POST /payments/refunds/{refundId}/approve', 'POST /payments/refunds/{refundId}/refuse', '* /finance/*', '* /reports', '* /reports/*'],
  [ANYONE, 'POST /payments/webhooks/{provider}', 'POST /payments/payu/callback', 'GET /payments/mine', 'GET /payments/{id}', 'GET /payments/{id}/receipt', 'POST /payments/{id}/verify', '* /payments/mock/*'],
  [ANYONE, 'POST /esign/webhooks/docusign'],
  [[A, V, F, U], 'GET /esign/envelopes', 'GET /esign/envelopes/{id}'],
  [[A, V], 'POST /esign/envelopes/{id}/remind', 'GET /documents/admin/stats'],
  [[A], 'POST /esign/envelopes/{id}/sync', 'GET /esign/templates', 'POST /esign/templates', 'POST /esign/templates/{id}/activate'],
  // Checked file by file in part 2.
  [ANYONE, 'POST /documents/uploads', 'POST /documents/{id}/complete', 'GET /documents', 'GET /documents/{id}', 'DELETE /documents/{id}', 'GET /documents/{id}/url', 'GET /documents/{id}/pages/{n}'],
  [ANYONE, 'GET /notifications/mine'],
  [[A, V, F, S, C], '* /notifications/reminders', '* /notifications/reminders/*'],
  [[A], 'GET /notifications/templates', 'PUT /notifications/templates/{id}'],
  [[A, V, F], 'GET /notifications/logs', 'GET /notifications/logs/summary'],
  [[A, V], 'POST /notifications/send'],
  [[A], 'POST /notifications/whatsapp/inbox/quick-replies', 'PUT /notifications/whatsapp/inbox/quick-replies/{qid}', 'DELETE /notifications/whatsapp/inbox/quick-replies/{qid}'],
  [[A, S], '* /notifications/whatsapp/inbox', '* /notifications/whatsapp/inbox/*'],
  [[A, S], '* /notifications/whatsapp/availability'],
  [SUPER, '* /notifications/whatsapp/*'],
  [ANYONE, 'GET /marketing/referral/{code}', 'POST /marketing/ingest', 'POST /marketing/identify', 'GET /marketing/r/{code}'],
  [[A, V, F, S, C, E], 'GET /marketing/my-referrals', 'GET /marketing/my-referrals/has'],
  [SUPER, '* /marketing/*'],
];
const rules = TABLE.flatMap(([who, ...routes]) =>
  routes.map((r) => {
    const [method, path] = r.split(' ');
    const rx = new RegExp(`^${path.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`);
    return { who, test: (m, p) => (method === '*' || method === m) && rx.test(p) };
  }),
);

section('1. Every endpoint, every role');
const services = Object.entries(env)
  .filter(([k]) => /^[A-Z]+_SERVICE_URL$/.test(k))
  .map(([, v]) => v);
const endpoints = (
  await Promise.all(
    services.map(async (url) => {
      const res = await fetch(`${url}/docs-json`);
      if (!res.ok) throw new Error(`${url}/docs-json answered ${res.status}: is the service running with APP_ENV=local?`);
      return Object.entries((await res.json()).paths).flatMap(([path, methods]) => Object.keys(methods).map((m) => ({ method: m.toUpperCase(), path })));
    }),
  )
)
  .flat()
  .filter((e) => e.path.startsWith('/api/v1/'));
check(endpoints.length > 150, `only ${endpoints.length} endpoints found`);

const people = { [A]: admin, [V]: reviewer, [F]: finance, [S]: support, [C]: catalogue, [U]: rep, [E]: employee, [X]: athlete };
const calls = [];
for (const { method, path } of endpoints) {
  const short = path.replace('/api/v1', '');
  const rule = rules.find((r) => r.test(method, short));
  if (!rule) {
    check(false, `${method} ${short} is not in the table: decide who may use it`);
    continue;
  }
  if (rule.who === ANYONE) continue;
  // Random ids and empty bodies: an allowed person gets "not found" or "bad request", so nothing real is changed.
  const url = API + path.replace(/\{\w+\}/g, () => randomUUID());
  for (const [role, who] of [...Object.entries(people), ['nobody', null]]) calls.push({ method, short, url, role, who, may: rule.who.includes(role) });
}
const total = calls.length;
const worker = async () => {
  for (let c = calls.pop(); c; c = calls.pop()) {
    const res = await fetch(c.url, {
      method: c.method,
      headers: { 'content-type': 'application/json', 'x-aci-client': 'web', ...(c.who ? { authorization: `Bearer ${c.who.token}` } : {}) },
      body: c.method === 'GET' ? undefined : '{}',
    });
    const code = (await res.json().catch(() => null))?.code;
    if (!c.who) check(res.status === 401, `${c.method} ${c.short} without a login: ${res.status}`);
    // A rep may still be refused inside, for a university that is not theirs.
    else if (c.may) check(res.status !== 401 && res.status < 500 && (c.role === U || !(res.status === 403 && code === 'FORBIDDEN')), `${c.role} should reach ${c.method} ${c.short}: ${res.status} ${code}`);
    else check(res.status === 403 && code === 'FORBIDDEN', `${c.role} must be refused ${c.method} ${c.short}: ${res.status} ${code}`);
  }
};
await Promise.all(Array.from({ length: 12 }, worker));
console.log(`  ${endpoints.length} endpoints, ${total} calls`);

// ---------------------------------------------------------------- 2. an athlete with files
section('2. ID documents');
const file = (who, fileName, subType, category) => {
  const png = fileName.endsWith('png');
  return who.upload({ fileName, mimeType: png ? 'image/png' : 'application/pdf', bytes: png ? TINY_PNG : TINY_PDF, subType, category });
};
const types = ['GOVT_ID', 'DOB_PROOF', 'ADDRESS_PROOF', 'MARKSHEET_10'];
const [photo, ...ids] = await Promise.all([file(athlete, 'photo.png', 'PROFILE_PHOTO'), ...types.map((t) => file(athlete, `${t}.pdf`, t))]);
const personal = {
  firstName: 'Asha',
  lastName: `Role${run}`,
  dateOfBirth: '2005-06-15',
  gender: 'FEMALE',
  nationality: 'Indian',
  profilePhotoDocumentId: photo,
  email: `asha.${run}@example.com`,
  addressLine: '12 Stadium Road',
  city: 'Bhopal',
  state: 'Madhya Pradesh',
  zipCode: '462044',
};
await athlete.put('/api/v1/athletes/me/personal', personal);
await athlete.put('/api/v1/athletes/me/academic', { records: [{ level: 'HIGH_SCHOOL', institutionName: 'Govt HSS', yearOfPassing: 2021 }] });
await athlete.put('/api/v1/athletes/me/sports', { primarySport: 'Athletics' });
await athlete.put('/api/v1/athletes/me/documents', { documents: [{ type: 'PROFILE_PHOTO', documentId: photo }, ...types.map((type, i) => ({ type, documentId: ids[i] }))] });
await athlete.put('/api/v1/athletes/me/references', { references: [{ position: 1, name: 'R. Sharma', designation: 'COACH', organization: 'Academy', phone: '+919812300000' }] });
const profileId = (await athlete.post('/api/v1/athletes/me/submit')).profile.id;
const dossier = async (who = reviewer) => (await who.get(`/api/v1/athletes/${profileId}`)).profile;
const open = (who, id) => who.get(`/api/v1/documents/${id}/url`);

for (const who of [finance, support, catalogue, employee, rep]) {
  await refused(`${who.label} opening an ID`, 'FORBIDDEN', () => open(who, ids[0]));
  await refused(`${who.label} reading an ID's details`, 'FORBIDDEN', () => who.get(`/api/v1/documents/${ids[0]}`));
}
for (const who of [finance, support, catalogue]) {
  const list = await who.get(`/api/v1/documents?ownerUserId=${athlete.user.id}`);
  check(list.total === 0, `${who.label} sees ${list.total} personal files in the list`);
}
check((await reviewer.get(`/api/v1/documents?ownerUserId=${athlete.user.id}`)).total >= 5, 'a verifier sees the files');
for (const who of [finance, support]) {
  const one = await who.get(`/api/v1/athletes/${profileId}/basics`);
  const listed = (await who.get(`/api/v1/athletes?q=Role${run}`)).items[0];
  for (const x of [one, listed]) check(x?.primarySport && !['addressLine', 'dateOfBirth', 'guardian', 'email'].some((k) => k in x), `${who.label} gets only the basics`);
}
for (const who of [finance, support, rep]) check(!('review' in (await who.get('/api/v1/athletes/stats'))), `${who.label} is not told how far the document checks are`);
const report = await admin.post('/api/v1/reports/generate', { type: 'SCHOLARSHIP_LIST', format: 'xlsx', filters: {} });
await refused('a verifier opening a finance report through documents', 'FORBIDDEN', () => open(reviewer, report.documentId));
check(!!(await open(finance, report.documentId)).url, 'finance opens a report');

const decide = (who, d, extra = {}) => who.patch(`/api/v1/athletes/${profileId}/documents/${d.id}`, { verificationStatus: 'VERIFIED', documentId: d.documentId, ...extra });
let p = await dossier();
const doc = (type) => p.documents.find((d) => d.type === type);
await refused('verifying a file without opening it', 'DOCUMENT_NOT_OPENED', () => decide(reviewer, doc('GOVT_ID')));
await open(admin, doc('GOVT_ID').documentId);
await refused('verifying a file only a colleague opened', 'DOCUMENT_NOT_OPENED', () => decide(reviewer, doc('GOVT_ID')));
await refused('verifying another file', 'STALE', () => decide(reviewer, doc('GOVT_ID'), { documentId: ids[1] }));
for (const d of p.documents) {
  await open(reviewer, d.documentId);
  await decide(reviewer, d);
}
const race = await Promise.allSettled([
  reviewer.post(`/api/v1/athletes/${profileId}/review`, { decision: 'CHANGES_REQUESTED', remarks: 'Fix the name', version: p.updatedAt }),
  admin.post(`/api/v1/athletes/${profileId}/review`, { decision: 'VERIFIED', version: p.updatedAt }),
]);
const lost = race.filter((r) => r.status === 'rejected');
check(lost.length === 1 && lost[0].reason.body?.code === 'STALE', `two verifiers at once: ${race.map((r) => r.reason?.body?.code ?? 'ok')}`);
p = await dossier();
if (p.status !== 'CHANGES_REQUESTED') await reviewer.post(`/api/v1/athletes/${profileId}/review`, { decision: 'CHANGES_REQUESTED', remarks: 'Fix the name', version: p.updatedAt });

const status = async (t) => (await dossier()).documents.find((d) => d.type === t).verificationStatus;
await athlete.put('/api/v1/athletes/me/personal', { ...personal, city: 'Indore' });
check((await status('GOVT_ID')) === 'VERIFIED', 'another city leaves the ID verified');
await athlete.put('/api/v1/athletes/me/personal', { ...personal, dateOfBirth: '2007-06-15' });
check((await status('GOVT_ID')) === 'PENDING' && (await status('DOB_PROOF')) === 'PENDING' && (await status('MARKSHEET_10')) === 'VERIFIED', 'a new birth date sends the ID papers back');
p = await dossier();
const old = doc('GOVT_ID');
await athlete.put('/api/v1/athletes/me/documents', { documents: [{ type: 'GOVT_ID', documentId: await file(athlete, 'new-id.pdf', 'GOVT_ID') }] });
await refused('verifying a file the athlete has replaced', 'STALE', () => decide(reviewer, old));
await athlete.post('/api/v1/athletes/me/submit');
p = await dossier();
for (const d of p.documents) {
  await open(both, d.documentId);
  await decide(both, d);
}
await both.post(`/api/v1/athletes/${profileId}/review`, { decision: 'VERIFIED', version: p.updatedAt });
check((await dossier()).status === 'VERIFIED', 'someone who is support and verifier can check a profile');
check(Array.isArray((await both.get('/api/v1/notifications/whatsapp/inbox')).items), 'and use the inbox');
await refused('but not manage staff', 'FORBIDDEN', () => both.get('/api/v1/auth/users'));

// ---------------------------------------------------------------- 3. publishing
section('3. Two people to publish');
const uni = await newUniversity(catalogue);
const uniNow = (who = catalogue) => who.get(`/api/v1/universities/${uni.id}`);
const publicPage = () => root.req('GET', `/api/v1/catalog/universities/${uni.slug}`, undefined, { expect: [404] });
check(uni.status === 'DRAFT' && (await publicPage()).statusCode === 404, 'a new university is not public');
await catalogue.post(`/api/v1/universities/${uni.id}/submit`);
await refused('an editor publishing', 'FORBIDDEN', async () => catalogue.post(`/api/v1/universities/${uni.id}/publish`, { version: (await uniNow()).updatedAt }));
check((await admin.req('PATCH', `/api/v1/universities/${uni.id}`, { status: 'ACTIVE' }, { expect: [400] })).statusCode === 400, 'status cannot be set to public directly');
const seen = (await uniNow(admin)).updatedAt;
await catalogue.patch(`/api/v1/universities/${uni.id}`, { description: 'Changed after the admin looked' });
await refused('publishing something that changed since', 'STALE', () => admin.post(`/api/v1/universities/${uni.id}/publish`, { version: seen }));
await admin.post(`/api/v1/universities/${uni.id}/publish`, { version: (await uniNow()).updatedAt });
check((await publicPage()).name === uni.name, 'published by a second person');

await catalogue.patch(`/api/v1/universities/${uni.id}`, { tagline: 'New line' });
check(!(await publicPage()).tagline && (await uniNow()).pendingChanges?.tagline === 'New line', 'an edit to a public page waits');
await admin.patch(`/api/v1/universities/${uni.id}`, { tagline: 'Admin line' });
await refused('an admin publishing their own edit', 'SECOND_PERSON_REQUIRED', async () => admin.post(`/api/v1/universities/${uni.id}/publish`, { version: (await uniNow()).updatedAt }));
await root.post(`/api/v1/universities/${uni.id}/publish`, { version: (await uniNow()).updatedAt });
check((await publicPage()).tagline === 'Admin line', 'and appears once approved');
await rep.patch(`/api/v1/universities/${repUni.id}/profile`, { tagline: 'Ours' });
await refused("a rep editing another university's page", 'FORBIDDEN', () => rep.patch(`/api/v1/universities/${uni.id}/profile`, { tagline: 'x' }));

const own = await newUniversity(root, `Solo ${run}`);
await refused('a super admin alone without a reason', 'SOLO_REASON_REQUIRED', () => root.post(`/api/v1/universities/${own.id}/publish`, { version: own.updatedAt }));
check((await root.post(`/api/v1/universities/${own.id}/publish`, { version: own.updatedAt, soloReason: 'Nobody else is on duty today' })).status === 'ACTIVE', 'a super admin alone with a reason');

const terms = { name: `Role test ${run}`, scholarshipType: 'ATHLETIC', coverageType: 'FULL', durationYears: 3, academicYear: '2026-27', currency: 'INR', tuitionFullPerYear: 5_000_000, tuitionCoverageBps: 10000, feeType: 'NONE', seatsTotal: 5 };
const prog = await catalogue.post('/api/v1/programs', { ...terms, universityId: uni.id });
const progNow = () => admin.get(`/api/v1/programs/${prog.id}`);
const publishProg = async (who, extra = {}) => who.post(`/api/v1/programs/${prog.id}/publish`, { version: (await progNow()).updatedAt, ...extra });
await refused('a scholarship without an allocation or reason', 'ALLOCATION_REQUIRED', () => publishProg(admin));
await publishProg(admin, { noAllocationReason: 'Agreement is being signed this week' });
const live = async () => (await athlete.get(`/api/v1/catalog/programs/${prog.slug}`)).seatsTotal;
await admin.patch(`/api/v1/programs/${prog.id}`, { seatsTotal: 50 });
check((await live()) === 5, 'an edit to a published scholarship waits');
await refused('the same admin approving it', 'SECOND_PERSON_REQUIRED', () => publishProg(admin));
const alloc = await root.post(`/api/v1/universities/${otherUni.id}/allocations`, { academicYear: '2026-27', totalSeats: 500, rolloverPolicy: 'FORFEIT' });
await refused("another university's allocation", 'WRONG_UNIVERSITY', () => admin.patch(`/api/v1/programs/${prog.id}`, { allocationId: alloc.id }));
await publishProg(root);
check((await live()) === 50, 'and applies once approved');

// ---------------------------------------------------------------- 4. awards
section('4. Two people to award');
const listedProgram = (await athlete.get('/api/v1/catalog/programs?sport=Athletics&pageSize=50')).items.find((x) => x.isOpen && x.seatsLeft > 0 && x.id !== prog.id);
const offline = { athleteUserId: athlete.user.id, programId: listedProgram.id, waiveFee: true, universityApproved: true, note: 'Approved by the board' };
await refused('recording an award for an athlete without a letter', 'LETTER_REQUIRED', () => admin.post('/api/v1/applications', offline));
const made = await admin.post('/api/v1/applications', { ...offline, universityApprovalDocumentId: await file(admin, 'letter2.pdf', undefined, 'UNIVERSITY_LETTER') });
check(made.approvalRecordedAt && !made.award, 'an award recorded for an athlete also waits');
check(!/approv/i.test(JSON.stringify((await athlete.get(`/api/v1/applications/mine/${made.id}`)).history)), 'and the athlete cannot read about it yet');

const consent = await athlete.get(`/api/v1/applications/mine/consent?programId=${prog.id}`);
const app = await athlete.post('/api/v1/applications/mine', { programId: prog.id, consent: { version: consent.version, accepted: true } });
await reviewer.post(`/api/v1/applications/${app.id}/review`);
await reviewer.post(`/api/v1/applications/${app.id}/forward`);
const decision = `/api/v1/applications/${app.id}/university-decision`;
await refused('an approval without a letter', 'LETTER_REQUIRED', () => admin.post(decision, { decision: 'APPROVED' }));
await refused('an athlete file instead of the letter', 'LETTER_REQUIRED', () => admin.post(decision, { decision: 'APPROVED', documentId: ids[0] }));
await refused('a rep deciding for another university', 'FORBIDDEN', () => rep.post(decision, { decision: 'APPROVED' }));
const letter = await file(admin, 'letter.pdf', undefined, 'UNIVERSITY_LETTER');
let rec = await admin.post(decision, { decision: 'APPROVED', documentId: letter });
check(rec.status === 'FORWARDED_TO_UNIVERSITY', 'nothing is awarded yet');
const mine = await athlete.get(`/api/v1/applications/mine/${app.id}`);
check(!Object.keys(mine).some((k) => k.startsWith('approval')), 'the athlete is not told before it is confirmed');
await refused('the same admin confirming', 'SECOND_PERSON_REQUIRED', () => admin.post(`${decision}/confirm`, { recordedAt: rec.approvalRecordedAt }));
await root.post(`${decision}/return`, { reason: 'Letter is unreadable' });
await refused('confirming after it was sent back', 'NOTHING_WAITING', () => root.post(`${decision}/confirm`, { recordedAt: rec.approvalRecordedAt }));
rec = await admin.post(decision, { decision: 'APPROVED', documentId: letter });
const twice = await Promise.allSettled([1, 2].map(() => root.post(`${decision}/confirm`, { recordedAt: rec.approvalRecordedAt })));
check(twice.filter((r) => r.status === 'fulfilled').length === 1, `confirming twice at once: ${twice.map((r) => r.reason?.body?.code ?? 'ok')}`);
const done = await root.get(`/api/v1/applications/${app.id}`);
check(done.status === 'AGREEMENTS_PENDING' && !!done.award && done.universityApprovalDocumentId === letter, 'awarded after the second person');
check((await progNow()).seatsReserved === 1, 'exactly one seat is held');

// ---------------------------------------------------------------- 5. staff accounts
section('5. Staff accounts and logins');
const users = '/api/v1/auth/users';
const admin2 = await staff(root, 9, ['ADMIN']);
await refused("an admin changing another admin's email", 'FORBIDDEN', () => admin.patch(`${users}/${admin2.user.id}`, { email: `x${run}@example.com` }));
await refused('an admin disabling another admin', 'FORBIDDEN', () => admin.patch(`${users}/${admin2.user.id}`, { status: 'DISABLED' }));
await refused('an admin signing out the super admin', 'FORBIDDEN', () => admin.post(`${users}/${root.user.id}/sessions/revoke`));
await refused('an admin making an admin', 'FORBIDDEN_ROLE', () => admin.patch(`${users}/${support.user.id}`, { roles: ['ADMIN'] }));
await refused('an athlete account becoming staff', 'ATHLETE_ACCOUNT', () => root.patch(`${users}/${athlete.user.id}`, { roles: ['REVIEWER'] }));
await refused('admin combined with another role', 'ROLE_NOT_COMBINABLE', () => root.patch(`${users}/${support.user.id}`, { roles: ['ADMIN', 'SUPPORT'] }));
const listed = await admin.get(`${users}?kind=staff&pageSize=100`);
check(listed.items.every((u) => u.role !== 'ATHLETE') && listed.items.some((u) => u.id === employee.user.id), 'the staff list has all staff and no athletes');
check((await admin.get(`${users}?role=REVIEWER&pageSize=100`)).items.some((u) => u.id === both.user.id), 'filtering finds a second role');

const mail = `support.${run}@example.com`;
await refused('staff setting their own email', 'EMAIL_BY_ADMIN', () => support.patch('/api/v1/auth/me', { email: mail }));
await admin.patch(`${users}/${support.user.id}`, { email: mail });
check((await support.req('GET', '/api/v1/auth/me', undefined, { expect: [401] })).statusCode === 401, 'a changed email signs the person out');
const mailCode = () => root.req('POST', '/api/v1/auth/otp/request', { email: mail, channel: 'EMAIL', audience: 'staff' });
check(!(await mailCode()).devCode, 'an unconfirmed email cannot log in');
const again = await staff(root, 4, ['SUPPORT']);
const first = await waitCode(() => again.post('/api/v1/auth/me/email/code'));
const verify = (c) => new Session('x').post('/api/v1/auth/otp/verify', { challengeId: c.challengeId, code: c.devCode });
await refused('using a confirmation code to log in', 'OTP_INVALID', () => verify(first));
const second = await waitCode(() => again.post('/api/v1/auth/me/email/code'));
check((await again.post('/api/v1/auth/me/email/confirm', { challengeId: second.challengeId, code: second.devCode })).emailConfirmed, 'the person confirms it with a code');
const login = await waitCode(mailCode);
check(!!login.devCode, 'then it works as a login');
await admin.patch(`${users}/${support.user.id}`, { status: 'DISABLED' });
await refused('a code asked for before the account was disabled', 'OTP_INVALID', () => verify(login));
await refused('a disabled person using their open session', 'SESSION_REVOKED', () => again.get('/api/v1/auth/me'));

finish();
