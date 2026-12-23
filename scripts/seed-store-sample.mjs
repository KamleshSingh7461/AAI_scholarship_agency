#!/usr/bin/env node
// A sample university with invented athletes, for store screenshots and for trying the university app (local stack only:
// it signs in with the codes the API returns when AUTH_DEV_ECHO_OTP=true). Its head login is AUTH_REVIEW_UNIVERSITY_PHONE.
// Usage: node scripts/seed-store-sample.mjs
import { SHARE_CONSENT_VERSION } from '@aci/contracts';
import { env, Session, sleep, staff, TINY_PDF, TINY_PNG, waitFor } from './api-client.mjs';

const P = '/api/v1';
const NAME = 'Sample Sports University';
const headPhone = env.AUTH_REVIEW_UNIVERSITY_PHONE;
if (!headPhone) throw new Error('Set AUTH_REVIEW_UNIVERSITY_PHONE and AUTH_REVIEW_UNIVERSITY_CODE in .env first');

const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
if ((await root.get(`${P}/universities?q=${encodeURIComponent(NAME)}`)).total) {
  console.log(`${NAME} is there already`);
  process.exit(0);
}
const admin = await staff(root, 61, ['ADMIN']);
const publish = async (kind, id) => root.post(`${P}/${kind}/${id}/publish`, { version: (await root.get(`${P}/${kind}/${id}`)).updatedAt });

const uni = await admin.post(`${P}/universities`, {
  name: NAME, shortName: 'SSU', city: 'Pune', state: 'Maharashtra', website: 'https://example.com',
  tagline: 'Study and train on one campus', description: 'An invented university that shows how the app works.',
  sportsOffered: ['Athletics', 'Football', 'Badminton', 'Hockey'], facilities: ['Synthetic track', 'Football ground', 'Indoor hall', 'Hostel'],
});
await publish('universities', uni.id);
await root.post(`${P}/auth/users`, { phone: headPhone, fullName: 'Sample Registrar', role: 'UNIVERSITY_REP', universityId: uni.id, universityAccess: ['HEAD'] });

const program = async (name, bps, seatsTotal, courses) => {
  const p = await admin.post(`${P}/programs`, {
    universityId: uni.id, name, scholarshipType: 'ATHLETIC', coverageType: bps === 10000 ? 'FULL' : 'PARTIAL', durationYears: 3, academicYear: '2027-28', currency: 'INR',
    tuitionFullPerYear: 12_000_000, tuitionCoverageBps: bps, feeType: 'NONE', seatsTotal, courses,
  });
  await publish('programs', p.id);
  return p;
};
const half = await program('Half-fee sports scholarship', 5000, 20, ['BBA', 'B.Com', 'B.P.Ed']);
const full = await program('Full-fee sports scholarship', 10000, 5, ['BBA', 'B.Sc Sports Science']);

const run = String(Date.now()).slice(-7);
async function athlete(n, firstName, lastName, sport, gender) {
  const a = new Session(firstName);
  await a.login(`+9194${run}${n}`);
  const file = (subType, png) => a.upload({ fileName: `${subType}.${png ? 'png' : 'pdf'}`, mimeType: png ? 'image/png' : 'application/pdf', bytes: png ? TINY_PNG : TINY_PDF, subType });
  const types = ['GOVT_ID', 'DOB_PROOF', 'ADDRESS_PROOF', 'MARKSHEET_10'];
  const [photo, ...ids] = await Promise.all([file('PROFILE_PHOTO', true), ...types.map((t) => file(t))]);
  await a.put(`${P}/athletes/me/personal`, {
    firstName, lastName, dateOfBirth: '2008-06-15', gender, nationality: 'Indian', profilePhotoDocumentId: photo, email: `${firstName.toLowerCase()}.${run}@example.com`,
    addressLine: '1 Sample Road', city: 'Pune', state: 'Maharashtra', zipCode: '411001',
  });
  await a.put(`${P}/athletes/me/academic`, { records: [{ level: 'HIGH_SCHOOL', institutionName: 'Sample High School', yearOfPassing: 2024 }] });
  await a.put(`${P}/athletes/me/sports`, { primarySport: sport });
  await a.put(`${P}/athletes/me/documents`, { documents: [{ type: 'PROFILE_PHOTO', documentId: photo }, ...types.map((type, i) => ({ type, documentId: ids[i] }))] });
  await a.put(`${P}/athletes/me/references`, { references: [{ position: 1, name: 'Sample Coach', designation: 'COACH', organization: 'Sample Academy', phone: '+919812300000' }] });
  const { id } = (await a.post(`${P}/athletes/me/submit`)).profile;
  const { profile } = await admin.get(`${P}/athletes/${id}`);
  for (const d of profile.documents) {
    await admin.get(`${P}/documents/${d.documentId}/url`);
    await admin.patch(`${P}/athletes/${id}/documents/${d.id}`, { verificationStatus: 'VERIFIED', documentId: d.documentId });
  }
  await admin.post(`${P}/athletes/${id}/review`, { decision: 'VERIFIED', remarks: 'ok', version: profile.updatedAt });
  return a;
}
const apply = async (a, p, preferredCourse) => {
  const consent = { version: (await a.get(`${P}/applications/mine/consent?programId=${p.id}`)).version, accepted: true };
  const { id } = await a.post(`${P}/applications/mine`, { programId: p.id, consent, preferredCourse });
  await admin.post(`${P}/applications/${id}/review`, {});
  await admin.post(`${P}/applications/${id}/forward`, {});
  return id;
};
const people = [];
for (const [i, x] of [['Asha', 'Sample', 'Athletics', 'FEMALE'], ['Rohan', 'Sample', 'Football', 'MALE'], ['Meera', 'Sample', 'Badminton', 'FEMALE'], ['Kabir', 'Sample', 'Hockey', 'MALE'], ['Tara', 'Sample', 'Athletics', 'FEMALE'], ['Dev', 'Sample', 'Football', 'MALE']].entries()) {
  people.push(await athlete(i, ...x));
  await sleep(200);
}
const [asha, rohan, meera, kabir, tara, dev] = people;
await apply(asha, half, 'BBA');
await apply(rohan, half, 'B.Com');
await apply(meera, full, 'BBA');

// One student with a signed scholarship, one who still has to sign
const head = new Session('head');
await head.loginWithCode(headPhone, env.AUTH_REVIEW_UNIVERSITY_CODE, 'staff');
const award = async (a, p, course) => {
  const id = await apply(a, p, course);
  const letter = await head.upload({ fileName: 'letter.pdf', mimeType: 'application/pdf', bytes: TINY_PDF, category: 'UNIVERSITY_LETTER' });
  await head.post(`${P}/applications/${id}/university-decision`, { decision: 'APPROVED', documentId: letter });
  await admin.post(`${P}/applications/${id}/university-decision/confirm`, { recordedAt: (await admin.get(`${P}/applications/${id}`)).approvalRecordedAt });
  return (await admin.get(`${P}/applications/${id}`)).award.id;
};
const first = await award(kabir, half, 'B.P.Ed');
const envelopes = await waitFor('two agreements', async () => {
  const e = (await kabir.get(`${P}/esign/envelopes/mine`)).filter((x) => x.status === 'SENT');
  return e.length >= 2 ? e : null;
});
for (const e of envelopes) {
  await kabir.post(`${P}/esign/envelopes/mine/${e.id}/session`, {});
  await kabir.post(`${P}/esign/envelopes/mine/${e.id}/sign`, { typedName: 'Kabir Sample', agree: true });
}
await admin.post(`${P}/awards/${first}/agency-fee`, { action: 'RECORD_OFFLINE', note: 'Sample data' });
await award(tara, full, 'BBA');

const req = await dev.post(`${P}/applications/mine/university-requests`, { universityId: uni.id, consent: { accepted: true, version: SHARE_CONSENT_VERSION } }).catch((e) => console.log(`no request: ${e.message}`));
if (req) await admin.patch(`${P}/applications/university-requests/${req.id}`, { status: 'IN_REVIEW' }).then(() => admin.patch(`${P}/applications/university-requests/${req.id}`, { status: 'SENT', sentVia: 'PORTAL' }));
console.log(`${NAME} is ready. Head login: ${headPhone}`);
