#!/usr/bin/env node
// Aadhaar verification and the short registration form, end to end, including every way we could think of to get
// around the rules in docs/DIGILOCKER.md. Local only. Needs the services and scripts/mock-digilocker.mjs.
// WARNING: deletes every Aadhaar check in the local athlete database, so the stand-in's people can be used again.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { env, Session, TINY_PNG } from './api-client.mjs';
import { root } from './lib.mjs';

if ((env.APP_ENV ?? 'local') !== 'local') throw new Error('Local only');
const require = createRequire(import.meta.url);
const { PrismaClient } = require(join(root, 'services/athlete-service/src/generated/prisma'));
const db = new PrismaClient({ datasources: { db: { url: env.ATHLETE_DATABASE_URL } } });
const ME = '/api/v1/athletes/me';
const year = new Date().getFullYear();
let passed = 0;
const failures = [];
const check = (label, ok, detail = '') => {
  if (ok) passed++;
  else failures.push(label);
  console.log(`${ok ? '  ✔' : '  ✖ FAILED'} ${label}${ok ? '' : ` ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};
const refused = async (label, code, fn) => {
  try {
    const r = await fn();
    check(label, false, r);
  } catch (e) {
    check(`${label} → ${code}`, e.body?.code === code || (code === 'INVALID_INPUT' && e.status === 400 && Array.isArray(e.body?.message)), e.body ?? e.message);
  }
};
let n = Math.floor(Math.random() * 9_000_000);
const person = async (label) => {
  const s = new Session(label);
  await s.login(`+9198${String(10_000_000 + n++).slice(-8)}`);
  return s;
};
const start = (s, consentBy = 'SELF', guardianName, consent = true) => s.post(`${ME}/identity/digilocker/start`, { consent, consentBy, guardianName });
/** Goes to the stand-in, picks a person, and returns what DigiLocker sends back. */
const signIn = async (url, who) => {
  const r = await fetch(`${url}&person=${who}`, { redirect: 'manual' });
  const q = new URL(r.headers.get('location')).searchParams;
  return { state: q.get('state'), code: q.get('code') ?? 'none' };
};
const complete = (s, back) => s.post(`${ME}/identity/digilocker/complete`, back);
const verify = async (s, who, by, guardian) => complete(s, await signIn((await start(s, by, guardian)).url, who));
const photo = async (s) => s.put(`${ME}/documents`, { documents: [{ type: 'PROFILE_PHOTO', documentId: await s.upload({ fileName: 'me.png', mimeType: 'image/png', bytes: TINY_PNG, subType: 'PROFILE_PHOTO' }) }] });
const REST = { email: 'test@example.com', nationality: 'Indian', primarySport: 'Athletics', schoolName: 'Test School', reference: { name: 'Coach Test', designation: 'COACH', organization: 'Test Club', phone: '9812345670' } };
const keys = (r) => r.completeness.progress.remaining.map((x) => x.key);
const admin = new Session('admin');
await admin.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
const verifyProfile = async (id) => admin.post(`/api/v1/athletes/${id}/review`, { decision: 'VERIFIED', version: (await admin.get(`/api/v1/athletes/${id}`)).profile.updatedAt });
const decide = (id, decision, remarks) => admin.post(`/api/v1/athletes/${id}/identity/decision`, { decision, remarks });

await db.identityVerification.deleteMany({});

console.log('\nAdult, empty profile');
const a = await person('a');
let r = await a.get(ME);
check('starts low, with Aadhaar offered', r.completeness.progress.percent < 20 && r.verification.canStart, r.completeness.progress);
const p0 = r.completeness.progress.percent;
r = await verify(a, 'adult');
check('verified and filled in', r.profile.identity.status === 'VERIFIED' && r.profile.firstName === 'Ravi Prasad' && r.profile.lastName === 'Kumar' && r.profile.gender === 'MALE' && r.profile.city === 'Bhopal' && r.profile.zipCode === '462001', r.profile);
check('the self-declared DigiLocker name is ignored', !JSON.stringify(r).includes('Self Declared'));
check(`progress moved ${p0}% → ${r.completeness.progress.percent}%`, r.completeness.progress.percent > p0);
check('ID, age and address documents no longer asked for', !keys(r).some((k) => ['GOVT_ID', 'DOB_PROOF', 'ADDRESS_PROOF', 'name', 'dateOfBirth', 'gender', 'address'].includes(k)), keys(r));
await refused('submit while incomplete', 'PROFILE_INCOMPLETE', () => a.post(`${ME}/submit`));
await refused('verify twice', 'ALREADY_VERIFIED', () => start(a));
await refused('change name (short form)', 'IDENTITY_LOCKED', () => a.put(`${ME}/quick`, { firstName: 'Someone' }));
await refused('change date of birth (short form)', 'IDENTITY_LOCKED', () => a.put(`${ME}/quick`, { dateOfBirth: '2004-01-01' }));
await refused('change gender (short form)', 'IDENTITY_LOCKED', () => a.put(`${ME}/quick`, { gender: 'FEMALE' }));
const personal = { firstName: 'Ravi Prasad', lastName: 'Kumar', dateOfBirth: `${year - 20}-05-14`, gender: 'MALE', nationality: 'Indian', email: 'test@example.com', addressLine: '12 Lake Road', city: 'Bhopal', state: 'Madhya Pradesh', zipCode: '462001', country: 'India' };
await refused('change date of birth (full form)', 'IDENTITY_LOCKED', () => a.put(`${ME}/personal`, { ...personal, dateOfBirth: `${year - 18}-05-14` }));
check('full form still saves with the verified details', !!(await a.put(`${ME}/personal`, personal)));
await a.put(`${ME}/quick`, REST);
r = await photo(a);
check('complete', r.completeness.canSubmit && r.completeness.progress.percent < 100, r.completeness);
const both = await Promise.allSettled([a.post(`${ME}/submit`), a.post(`${ME}/submit`)]);
check('double submit counts once', both.filter((x) => x.status === 'fulfilled').length === 1);
r = await a.get(ME);
check('submitted = 100%', r.profile.status === 'SUBMITTED' && r.completeness.progress.percent === 100);
await refused('edit after submit', 'PROFILE_LOCKED', () => a.put(`${ME}/quick`, { schoolName: 'Other' }));

console.log('\nOne Aadhaar, one account, one use');
const b = await person('b');
await refused('same Aadhaar on a second account', 'IDENTITY_IN_USE', () => verify(b, 'adult'));
await refused('the same person through a second DigiLocker account', 'IDENTITY_IN_USE', () => verify(b, 'adult2'));
check('and nothing was filled in', !(await b.get(ME)).profile.firstName);
const back = await signIn((await start(b)).url, 'single');
const c = await person('c');
await refused("somebody else's return link", 'DIGILOCKER_WRONG_ACCOUNT', () => complete(c, back));
await refused('a return link after it was tried', 'DIGILOCKER_STATE_INVALID', () => complete(b, back));
await refused('a made-up state', 'DIGILOCKER_STATE_INVALID', () => complete(b, { state: 'x'.repeat(43), code: 'abcdef' }));
const s1 = await signIn((await start(b)).url, 'single');
const s2 = await signIn((await start(b)).url, 'single');
await refused('a code swapped between two sign-ins (PKCE)', 'DIGILOCKER_CODE_INVALID', () => complete(b, { state: s1.state, code: s2.code }));
const race = await Promise.all([start(b), start(c)]).then(async ([x, y]) => [await signIn(x.url, 'single'), await signIn(y.url, 'single')]);
const raced = await Promise.allSettled([complete(b, race[0]), complete(c, race[1])]);
check('two accounts racing with one Aadhaar: one wins', raced.filter((x) => x.status === 'fulfilled').length === 1 && raced.find((x) => x.status === 'rejected')?.reason.body?.code === 'IDENTITY_IN_USE', raced.map((x) => x.reason?.body));
const winner = raced[0].status === 'fulfilled' ? b : c;
r = await winner.put(`${ME}/quick`, REST);
r = await photo(winner);
check('a single-word name is complete', r.profile.lastName === null && r.completeness.canSubmit, r.completeness);

console.log('\nUnder 18');
const m = await person('m');
await refused('no consent tick', 'INVALID_INPUT', () => start(m, 'GUARDIAN', 'Harish Patel', false));
await refused('guardian without a name', 'GUARDIAN_REQUIRED', () => start(m, 'GUARDIAN'));
await refused('minor says "I am an adult"', 'GUARDIAN_CONSENT_REQUIRED', () => verify(m, 'minor', 'SELF'));
await refused('minor names themself as the guardian', 'GUARDIAN_CONSENT_REQUIRED', () => verify(m, 'minor', 'GUARDIAN', 'Meena Devi Patel'));
await refused("parent's own Aadhaar", 'AADHAAR_AGE', () => verify(m, 'parent', 'GUARDIAN', 'Harish Patel'));
check('nothing was saved by any of these', !(await m.get(ME)).profile.firstName && !(await m.get(ME)).profile.identity);
r = await verify(m, 'minor', 'GUARDIAN', 'Harish Patel');
check('verified with a guardian, whose number is still needed', r.profile.guardianName === 'Harish Patel' && keys(r).includes('guardian'), keys(r));
await m.put(`${ME}/quick`, REST);
await photo(m);
await refused('minor submits without the guardian number', 'PROFILE_INCOMPLETE', () => m.post(`${ME}/submit`));
await m.put(`${ME}/quick`, { guardianPhone: '9812345671' });
r = await m.post(`${ME}/submit`);
check('submits with it', r.profile.status === 'SUBMITTED');
await refused('staff verify the profile before checking the photo', 'DOCUMENTS_UNVERIFIED', () => verifyProfile(r.profile.id));
const [photoRow] = r.profile.documents;
await admin.get(`/api/v1/documents/${photoRow.documentId}/url`);
await admin.patch(`/api/v1/athletes/${r.profile.id}/documents/${photoRow.id}`, { verificationStatus: 'VERIFIED', documentId: photoRow.documentId });
await verifyProfile(r.profile.id);
check('staff verify the profile with the photo alone', (await m.get(ME)).profile.status === 'VERIFIED');

console.log('\nWhat DigiLocker can answer');
const d = await person('d');
await refused('Aadhaar not linked', 'AADHAAR_NOT_LINKED', () => verify(d, 'notlinked'));
await refused('Aadhaar not shared', 'AADHAAR_NOT_SHARED', () => verify(d, 'notshared'));
await refused('a reply with the wrong signature', 'DIGILOCKER_INTEGRITY', () => verify(d, 'tampered'));
check('nothing was saved', !(await d.get(ME)).profile.identity);

console.log('\nAadhaar with only a year of birth');
const y = await person('y');
r = await verify(y, 'yearonly');
check('verified, but the date and its proof are still asked for', r.profile.identity.status === 'VERIFIED' && !r.profile.dateOfBirth && keys(r).includes('dateOfBirth') && keys(r).includes('DOB_PROOF') && !keys(r).includes('GOVT_ID') && !keys(r).includes('ADDRESS_PROOF'), keys(r));
await refused('a date in another year', 'IDENTITY_LOCKED', () => y.put(`${ME}/quick`, { dateOfBirth: `${year - 20}-03-03` }));
r = await y.put(`${ME}/quick`, { ...REST, dateOfBirth: `${year - 21}-03-03` });
check('a date in that year is saved', r.profile.dateOfBirth.startsWith(`${year - 21}-03-03`));
r = await photo(y);
check('cannot submit without the proof', !r.completeness.canSubmit && keys(r).join() === 'DOB_PROOF', keys(r));
await y.put(`${ME}/documents`, { documents: [{ type: 'DOB_PROOF', documentId: await y.upload({ fileName: 'dob.png', mimeType: 'image/png', bytes: TINY_PNG, subType: 'DOB_PROOF' }) }] });
check('submits with it', (await y.post(`${ME}/submit`)).profile.status === 'SUBMITTED');
await decide(r.profile.id, 'RESET', 'Test: free this Aadhaar');
const y2 = await person('y2');
await y2.put(`${ME}/quick`, { dateOfBirth: `${year - 23}-03-03` });
r = await verify(y2, 'yearonly');
check('another year goes to review', r.profile.identity.status === 'REVIEW' && r.profile.identity.mismatch.join() === 'dateOfBirth');
r = await y2.post(`${ME}/identity/accept`);
check('accepting clears the wrong date and asks again', r.profile.identity.status === 'VERIFIED' && !r.profile.dateOfBirth && keys(r).includes('dateOfBirth'), r.profile);

console.log('\nExisting details that differ');
await db.identityVerification.deleteMany({});
const e = await person('e');
const typed = { firstName: 'Ravi', lastName: 'Prasad Kumar', dateOfBirth: `${year - 20}-05-15`, gender: 'MALE', addressLine: 'My own address', city: 'Indore', state: 'Madhya Pradesh', zipCode: '452001', country: 'India', ...REST };
await e.put(`${ME}/quick`, typed);
r = await verify(e, 'adult');
check('one wrong day goes to review, nothing overwritten', r.profile.identity.status === 'REVIEW' && r.profile.dateOfBirth.startsWith(typed.dateOfBirth) && r.profile.city === 'Indore' && !r.completeness.aadhaarVerified, r.profile);
check('documents are still asked for', keys(r).includes('GOVT_ID'));
r = await e.post(`${ME}/identity/accept`);
check('the athlete takes the Aadhaar date; the address stays theirs', r.profile.identity.status === 'VERIFIED' && r.profile.dateOfBirth.startsWith(`${year - 20}-05-14`) && r.profile.addressLine === 'My own address', r.profile);

const f = await person('f');
await f.put(`${ME}/quick`, { ...typed, firstName: 'Karan', lastName: 'Verma', gender: 'FEMALE', dateOfBirth: `${year - 22}-01-01` });
r = await verify(f, 'single');
check('another person entirely goes to staff', r.profile.identity.status === 'REVIEW' && !r.verification.canAcceptAadhaar);
await refused('the athlete cannot accept that', 'IDENTITY_NEEDS_STAFF', () => f.post(`${ME}/identity/accept`));
await refused('an athlete cannot use the staff decision', 'FORBIDDEN', () => f.post(`/api/v1/athletes/${r.profile.id}/identity/decision`, { decision: 'APPROVE' }));
await refused('staff reject without a reason', 'REMARKS_REQUIRED', () => decide(r.profile.id, 'REJECT'));
r = await decide(r.profile.id, 'REJECT', 'Not the same person');
r = await f.get(ME);
check('rejected: documents needed, details kept', r.profile.identity.status === 'REJECTED' && keys(r).includes('GOVT_ID') && r.profile.firstName === 'Karan');
await refused('rejected athlete tries again', 'IDENTITY_REJECTED', () => start(f));

console.log('\nStaff reject after submission');
await photo(e);
r = await e.post(`${ME}/submit`);
const list = await admin.get(`/api/v1/athletes?status=SUBMITTED&q=${r.profile.athleteCode}`);
check('staff list shows the mark', list.items[0]?.aadhaarVerified === true, list.items[0]);
await decide(r.profile.id, 'REJECT', 'Reported as false');
r = await e.get(ME);
check('goes back to the athlete for documents', r.profile.status === 'CHANGES_REQUESTED' && keys(r).includes('GOVT_ID') && !r.completeness.aadhaarVerified, r.profile.status);
const other = await person('other');
await refused('a rejected Aadhaar cannot move to a new account', 'IDENTITY_IN_USE', () => verify(other, 'adult'));
await decide(r.profile.id, 'RESET', 'Try again');
check('reset lets them start again', (await e.get(ME)).verification.canStart);

console.log('\nWithout Aadhaar (the old way)');
const g = await person('g');
const { country: _c, ...home } = typed;
await g.put(`${ME}/quick`, { ...home, country: 'India' });
r = await photo(g);
check('only the three documents are left', keys(r).sort().join() === 'ADDRESS_PROOF,DOB_PROOF,GOVT_ID', keys(r));
const doc = await g.upload({ fileName: 'id.png', mimeType: 'image/png', bytes: TINY_PNG, subType: 'GOVT_ID' });
await refused("somebody else's document", 'INVALID_DOCUMENTS', () => other.put(`${ME}/documents`, { documents: [{ type: 'GOVT_ID', documentId: doc }] }));
await g.put(`${ME}/documents`, { documents: ['GOVT_ID', 'DOB_PROOF', 'ADDRESS_PROOF'].map((type) => ({ type, documentId: doc })) });
r = await g.post(`${ME}/submit`);
check('submits', r.profile.status === 'SUBMITTED');

console.log('\nWhat is kept');
const rows = JSON.stringify(await db.identityVerification.findMany()) + JSON.stringify(await db.auditLog.findMany({ where: { action: { startsWith: 'identity.' } } }));
check('no Aadhaar digits, photo or DigiLocker id in the database', !/x{4,}\d{4}|bm90IGEg|digilockerid/i.test(rows));
const z = await person('z');
let limited = null;
for (let i = 0; i < 12 && !limited; i++) await start(z).catch((x) => (limited = x.body?.code));
check('more than 10 tries an hour are stopped', limited === 'RATE_LIMITED', limited);

await db.$disconnect();
console.log(`\n${passed} passed, ${failures.length} failed${failures.length ? `: ${failures.join(' | ')}` : ''}`);
process.exit(failures.length ? 1 : 0);
