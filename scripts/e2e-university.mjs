#!/usr/bin/env node
// A partner university's side, against a running local stack: what it may see and do, from its own scholarship to the
// award, and what must never reach it (unsent athletes, our notes, the athlete's fee, another university's papers).
// Like e2e:phones it plays Expo's push service on port 4998: PUSH_PROVIDER=expo and EXPO_PUSH_URL=http://localhost:4998.
// Usage: npm run e2e:university
import { SHARE_CONSENT_VERSION } from '@aci/contracts';
import { ApiError, env, Session, staff, TINY_PDF, TINY_PNG, waitFor } from './api-client.mjs';
import { check, finish, got, Phone, pushed } from './e2e-kit.mjs';

const refused = async (msg, code, fn) => {
  try {
    await fn();
    check(false, `${msg}: was allowed`);
  } catch (e) {
    check(e instanceof ApiError && e.body?.code === code, `${msg}: expected ${code}, got ${e.body?.code ?? e.message}`);
  }
};

const run = String(Date.now()).slice(-7);
const P = '/api/v1';
const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
const newUni = async (name) => {
  const u = await root.post(`${P}/universities`, { name: `${name} ${run}`, city: 'Bhopal' });
  return root.post(`${P}/universities/${u.id}/publish`, { version: u.updatedAt, soloReason: 'Made by the university test' });
};
const [uni, other] = [await newUni('Uni Test'), await newUni('Other Uni')];
/** The head of a university, with a confirmed email: only those get mail. */
async function headOf(n, u) {
  const s = await staff(root, n, ['UNIVERSITY_REP'], { universityId: u.id, universityAccess: ['HEAD'], email: `head${n}.${run}@example.com` });
  const code = await s.post(`${P}/auth/me/email/code`);
  s.user = await s.post(`${P}/auth/me/email/confirm`, { challengeId: code.challengeId, code: code.devCode });
  return s;
}
const [admin, head, rival] = await Promise.all([staff(root, 61, ['ADMIN']), headOf(62, uni), headOf(63, other)]);

/** An athlete with a checked profile. */
async function verifiedAthlete(n) {
  const a = new Session('athlete');
  await a.login(`+9196${run}${n}`);
  const file = (name, subType, png) => a.upload({ fileName: name, mimeType: png ? 'image/png' : 'application/pdf', bytes: png ? TINY_PNG : TINY_PDF, subType });
  const types = ['GOVT_ID', 'DOB_PROOF', 'ADDRESS_PROOF', 'MARKSHEET_10'];
  const [photo, ...ids] = await Promise.all([file('photo.png', 'PROFILE_PHOTO', true), ...types.map((t) => file(`${t}.pdf`, t))]);
  await a.put(`${P}/athletes/me/personal`, {
    firstName: 'Uma', lastName: `Uni${run}`, dateOfBirth: '2005-06-15', gender: 'FEMALE', nationality: 'Indian', profilePhotoDocumentId: photo,
    email: `uma.${run}${n}@example.com`, addressLine: '12 Stadium Road', city: 'Bhopal', state: 'Madhya Pradesh', zipCode: '462044',
  });
  await a.put(`${P}/athletes/me/academic`, { records: [{ level: 'HIGH_SCHOOL', institutionName: 'Govt HSS', yearOfPassing: 2021 }] });
  await a.put(`${P}/athletes/me/sports`, { primarySport: 'Athletics' });
  await a.put(`${P}/athletes/me/documents`, { documents: [{ type: 'PROFILE_PHOTO', documentId: photo }, ...types.map((type, i) => ({ type, documentId: ids[i] }))] });
  await a.put(`${P}/athletes/me/references`, { references: [{ position: 1, name: 'R. Sharma', designation: 'COACH', organization: 'Academy', phone: '+919812300000' }] });
  const { id } = (await a.post(`${P}/athletes/me/submit`)).profile;
  const { profile } = await admin.get(`${P}/athletes/${id}`);
  for (const d of profile.documents) {
    await admin.get(`${P}/documents/${d.documentId}/url`);
    await admin.patch(`${P}/athletes/${id}/documents/${d.id}`, { verificationStatus: 'VERIFIED', documentId: d.documentId });
  }
  await admin.post(`${P}/athletes/${id}/review`, { decision: 'VERIFIED', remarks: 'ok', version: profile.updatedAt });
  return Object.assign(a, { profileId: id, idFile: ids[0], dobFile: ids[1] });
}
const [uma, asha] = await Promise.all([verifiedAthlete(0), verifiedAthlete(1)]);
const letterOf = (who) => who.upload({ fileName: 'letter.pdf', mimeType: 'application/pdf', bytes: TINY_PDF, category: 'UNIVERSITY_LETTER' });

console.log('0. The university app on a phone');
const team = `${P}/auth/university-team`;
const clerkNo = `+9195${run}9`;
const { id: clerkId } = await head.post(team, { phone: clerkNo, fullName: 'Scholarship clerk', universityAccess: ['SCHOLARSHIPS'] });
const [hPhone, rPhone, cPhone] = [new Phone('Head'), new Phone('Rival'), new Phone('Clerk')];
const [reg] = await Promise.all([hPhone.signIn(head.user.phone), rPhone.signIn(rival.user.phone), cPhone.signIn(clerkNo)]);
check(reg.s === 200 && !reg.j.refreshNeeded && !reg.j.updateRequired && !reg.j.mayCheckIds, `registered, nothing to approve: ${reg.s} ${JSON.stringify(reg.j)}`);
check((await hPhone.register()).j.refreshNeeded === false, 'opening the app again asks for nothing');
check((await hPhone.register({ appVersion: '0.9.0' })).j.updateRequired === true, 'an old app is told to update');
const [reviewer, supporter] = [await staff(root, 64, ['REVIEWER']), await staff(root, 65, ['SUPPORT'])];
const [aPhone, vPhone, sPhone] = [new Phone('Admin'), new Phone('Verifier'), new Phone('Support')];
await Promise.all([aPhone.signIn(admin.user.phone), vPhone.signIn(reviewer.user.phone), sPhone.signIn(supporter.user.phone)]);
const onPhone = (p, title, msg) => waitFor(msg, () => got(p.push, title), { timeoutMs: 15_000 });

console.log('1. The university proposes a scholarship');
const terms = {
  universityId: uni.id, name: `Sports Seat ${run}`, scholarshipType: 'ATHLETIC', coverageType: 'FULL', durationYears: 3, academicYear: '2027-28', currency: 'INR',
  tuitionFullPerYear: 5_000_000, tuitionCoverageBps: 10000, roomPerYear: 1_000_000, roomBorneBy: 'UNIVERSITY', feeType: 'NONE', seatsTotal: 2, courses: ['BBA', ' bba ', 'B.Tech  Civil'],
};
await refused('a scholarship for another university', 'FORBIDDEN', () => rival.post(`${P}/programs`, terms));
await refused('promising our money', 'COMPANY_COST', () => head.post(`${P}/programs`, { ...terms, roomBorneBy: 'COMPANY' }));
await refused('leaving out who pays the room', 'COMPANY_COST', () => head.post(`${P}/programs`, { ...terms, roomBorneBy: undefined }));
const prog = await head.post(`${P}/programs`, { ...terms, feeType: 'FLAT', feeFlatInr: 99900 });
check(prog.status === 'DRAFT' && prog.courses.join() === 'BBA,B.Tech Civil', `a draft, each course once: ${prog.courses}`);
check(prog.fee.totalInr === 0, 'and no application fee for the athlete');
await refused('another university changing it', 'FORBIDDEN', () => rival.patch(`${P}/programs/${prog.id}`, { seatsTotal: 90 }));
await refused('the university publishing it', 'FORBIDDEN', () => head.post(`${P}/programs/${prog.id}/publish`, { version: prog.updatedAt }));
await head.post(`${P}/programs/${prog.id}/submit`);
await admin.post(`${P}/programs/${prog.id}/return`, { note: 'Please add the hostel rules' });
check((await head.get(`${P}/programs/${prog.id}`)).returnNote === 'Please add the hostel rules', 'the university reads why its own proposal came back');
await onPhone(hPhone, 'Sent back to you', 'push about the returned scholarship');
await head.patch(`${P}/programs/${prog.id}`, { description: 'Hostel closes at 10 pm.' });
await head.post(`${P}/programs/${prog.id}/submit`);
const now = () => admin.get(`${P}/programs/${prog.id}`);
await admin.post(`${P}/programs/${prog.id}/publish`, { version: (await now()).updatedAt });
await head.patch(`${P}/programs/${prog.id}`, { seatsTotal: 3 });
check((await uma.get(`${P}/catalog/programs/${prog.slug}`)).seatsTotal === 2, 'more seats wait for our approval');
await admin.post(`${P}/programs/${prog.id}/publish`, { version: (await now()).updatedAt });
check((await uma.get(`${P}/catalog/programs/${prog.slug}`)).seatsTotal === 3, 'and are open once approved');
const shown = [prog, await head.get(`${P}/programs/${prog.id}`), await head.get(`${P}/programs?pageSize=100`), await head.patch(`${P}/programs/${prog.id}`, {})];
check(!JSON.stringify(shown).includes('agencyFee'), 'the university is not shown our admin fee');
check((await admin.get(`${P}/programs/${prog.id}`)).agencyFee?.bps > 0, 'our own team is');
const two = await admin.post(`${P}/programs`, { ...terms, name: `Two sports ${run}`, eligibleSports: ['Football', 'Athletics'] });
await admin.post(`${P}/programs/${two.id}/submit`);
await root.post(`${P}/programs/${two.id}/publish`, { version: (await admin.get(`${P}/programs/${two.id}`)).updatedAt });
const reordered = await admin.patch(`${P}/programs/${two.id}`, { eligibleSports: ['Athletics', 'Football'] });
check(reordered.status === 'PUBLISHED' && !reordered.pendingChanges, 'the same sports in another order leave nothing to approve');
check((await admin.patch(`${P}/programs/${two.id}`, { eligibleSports: ['Athletics'] })).pendingChanges?.eligibleSports?.length === 1, 'taking a sport away does');
const ours = await admin.post(`${P}/programs`, { ...terms, name: `Ours ${run}` });
await admin.post(`${P}/programs/${ours.id}/submit`);
await root.post(`${P}/programs/${ours.id}/return`, { note: 'internal remark' });
check(!JSON.stringify([await head.get(`${P}/programs/${ours.id}`), await head.get(`${P}/programs?pageSize=100`)]).includes('internal remark'), 'our remarks on our own draft stay with us');

console.log('2. Applying, and what the university sees before we send it');
const consent = { version: (await uma.get(`${P}/applications/mine/consent?programId=${prog.id}`)).version, accepted: true };
await refused('applying without a course', 'COURSE_REQUIRED', () => uma.post(`${P}/applications/mine`, { programId: prog.id, consent }));
await refused('a course it does not cover', 'COURSE_NOT_OFFERED', () => uma.post(`${P}/applications/mine`, { programId: prog.id, consent, preferredCourse: 'Medicine' }));
const app = await uma.post(`${P}/applications/mine`, { programId: prog.id, consent, preferredCourse: 'b.tech civil' });
check((await admin.get(`${P}/applications/${app.id}`)).preferredCourse === 'B.Tech Civil', 'the course as the university wrote it');
const path = `${P}/applications/${app.id}`;
const unseen = async (when) => {
  await refused(`${when}: opening it`, 'NOT_FOUND', () => head.get(path));
  const list = await head.get(`${P}/applications`);
  const dash = await head.get(`${P}/awards/dashboard`);
  check(list.total === 0 && !Object.values(list.statusCounts).some(Boolean) && !Object.values(dash.pipeline).some(Boolean) && !dash.recentActivity.length, `${when}: no trace in the lists, counts or dashboard`);
  await refused(`${when}: the athlete's profile`, 'NOT_FOUND', () => head.get(`${P}/athletes/${uma.profileId}`));
};
await unseen('before the check');
await admin.post(`${path}/review`, { note: 'SECRET weak in maths' });
await admin.post(`${path}/notes`, { body: 'SECRET coach is a friend' });
await unseen('during the check');
await admin.post(`${path}/forward`, { note: 'SECRET push for this one' });

console.log('3. Sent: what it may read, and what not');
const seen = await head.get(path);
check(seen.athleteName.startsWith('Uma') && !seen.athletePhone && !seen.athleteEmail && !seen.whatsappNumber && seen.contactsShared === false, 'the athlete, but no phone or email before the award');
const private_ = /SECRET|agencyFee|agencyConsent|feeTotal|"notes"|paymentStatus|createdByStaff|agencyEnvelope/;
check(!private_.test(JSON.stringify(seen)), `no notes and no fee: ${JSON.stringify(seen).match(private_)?.[0]}`);
check((await head.get(`${P}/documents/${uma.dobFile}/url`)).url, 'the documents open');
await refused('the ID, which has the address on it, before the award', 'FORBIDDEN', () => head.get(`${P}/documents/${uma.idFile}/url`));
await onPhone(hPhone, 'New application', 'push about the application');
check(!got(rPhone.push, 'New application') && !got(cPhone.push, 'New application'), 'only the people who decide, only at this university');
const dossier = await hPhone.call('GET', `/athletes/${uma.profileId}`);
check(dossier.s === 200 && dossier.j.profile.dateOfBirth, 'the full profile on a phone, without an approval of ours');
const hidden = (p) => !p.phone && !p.email && !p.addressLine && !p.zipCode && !p.whatsappNumber && p.references.every((r) => !r.phone && !r.email) && !p.documents.some((d) => ['GOVT_ID', 'ADDRESS_PROOF'].includes(d.type));
check(hidden(dossier.j.profile) && dossier.j.profile.city === 'Bhopal' && dossier.j.profile.contactsShared === false, 'but no phone, email, address, reference contact or ID files before the award');
check((await head.get(`${P}/athletes?pageSize=100`)).items.filter((x) => x.userId === uma.user?.id || x.athleteCode === seen.athleteCode).every((x) => !x.phone && !x.email), 'nor in its list of athletes');
check((await hPhone.call('GET', `/documents/${uma.dobFile}/pages/1`)).s === 200, 'and its documents, page by page');
check((await cPhone.call('GET', `/athletes/${uma.profileId}`)).s === 403, 'not for a colleague without that duty');
check((await rPhone.call('GET', `/documents/${uma.idFile}/pages/1`)).s === 403, 'nor for another university');
await refused('another university opening it', 'NOT_FOUND', () => rival.get(path).catch((e) => { if (e.body?.code === 'FORBIDDEN') e.body.code = 'NOT_FOUND'; throw e; }));
await refused('another university opening a document', 'FORBIDDEN', () => rival.get(`${P}/documents/${uma.idFile}/url`));
await refused('a document of an athlete who was not sent', 'FORBIDDEN', () => head.get(`${P}/documents/${asha.idFile}/url`));

console.log('4. Deciding');
const adminLetter = await letterOf(admin);
await refused("somebody else's file as the letter", 'LETTER_REQUIRED', () => head.post(`${path}/university-decision`, { decision: 'APPROVED', documentId: adminLetter }));
await refused('and that file cannot be opened', 'FORBIDDEN', () => head.get(`${P}/documents/${adminLetter}/url`));
const letter = await letterOf(head);
check((await head.get(`${P}/documents/${letter}/url`)).url, 'it uploads and opens its own letter');
await refused('another university opening that letter', 'FORBIDDEN', () => rival.get(`${P}/documents/${letter}/url`));
const approve = () => head.post(`${path}/university-decision`, { decision: 'APPROVED', documentId: letter, note: 'Approved by the registrar' });
let rec = await approve();
await onPhone(aPhone, 'Approval to confirm', 'push to our team about the approval');
check(!got(vPhone.push, 'Approval to confirm') && !got(hPhone.push, 'Approval to confirm'), 'only to those who may confirm it');
const listed = async (approval) => (await head.get(`${P}/applications?status=FORWARDED_TO_UNIVERSITY&approval=${approval}&pageSize=100`)).items.some((a) => path.endsWith(a.id));
check((await listed('waiting')) && !(await listed('none')), 'an approved athlete no longer waits for its decision');
check((await head.get(`${P}/awards/dashboard?period=year`)).awaitingApproval === 1, 'and its first page counts that apart');
await refused('confirming its own approval', 'FORBIDDEN', () => head.post(`${path}/university-decision/confirm`, { recordedAt: rec.approvalRecordedAt }));
await admin.post(`${path}/university-decision/return`, { reason: 'The letter has no stamp' });
check((await head.get(path)).approvalReturnReason === 'The letter has no stamp', 'it reads why its approval came back');
rec = await approve();
check((await head.get(path)).approvalReturnReason === null, 'and the reason goes once it approves again');
await admin.post(`${path}/university-decision/confirm`, { recordedAt: (await admin.get(path)).approvalRecordedAt });
const awarded = await head.get(path);
check(awarded.status === 'AGREEMENTS_PENDING' && awarded.award && !private_.test(JSON.stringify(awarded)), 'awarded, still without the fee');
check((await head.get(`${P}/programs/${prog.id}`)).seatsLeft === 2, 'one of its seats is held');

const gone = (await head.get(`${P}/applications?status=EXPIRED&pageSize=100`)).items;
check(gone.every((a) => a.forwardedAt), 'of expired applications only those that were sent to it');

console.log('5. Papers');
const envelopes = await waitFor('two agreements', async () => {
  const e = (await uma.get(`${P}/esign/envelopes/mine`)).filter((x) => x.status === 'SENT');
  return e.length >= 2 ? e : null;
});
for (const e of envelopes) {
  await uma.post(`${P}/esign/envelopes/mine/${e.id}/session`, {});
  await uma.post(`${P}/esign/envelopes/mine/${e.id}/sign`, { typedName: `Uma Uni${run}`, agree: true });
}
const awardPath = `${P}/awards/${awarded.award.id}`;
const signedEarly = (await head.get(`${P}/esign/envelopes`)).items.find((x) => x.agreementType === 'SCHOLARSHIP_AWARD');
check(signedEarly && !signedEarly.signerEmail && !('signerPhone' in signedEarly), 'the agreement in its list, without the email or phone of the athlete');
check((await head.get(`${P}/esign/envelopes/${signedEarly.id}`)).content === null, 'its text, which names the address, waits for the fee');
if (signedEarly.signedDocumentId) await refused('its signed file before the fee is paid', 'FORBIDDEN', () => head.get(`${P}/documents/${signedEarly.signedDocumentId}/url`));
check(!(await head.get(path)).athletePhone && !(await head.get(awardPath)).whatsappNumber, 'signed but not paid: still no contact details');
await refused('confirming before it is signed and paid', 'INVALID_STATE', () => head.post(`${awardPath}/university-confirmation`, { status: 'CONFIRMED' }).catch((e) => { if (e.status === 409 || e.status === 400) e.body.code = 'INVALID_STATE'; throw e; }));
await admin.post(`${awardPath}/agency-fee`, { action: 'RECORD_OFFLINE', note: 'University test' });
await onPhone(hPhone, 'Scholarship signed', 'push about the signed scholarship');
const paid = await head.get(path);
check(paid.athletePhone && paid.athleteEmail && paid.contactsShared === true && (await head.get(awardPath)).whatsappNumber, 'awarded and paid: now the phone and email');
const after = (await head.get(`${P}/athletes/${uma.profileId}`)).profile;
check(after.phone && after.addressLine && after.references[0].phone && after.documents.some((d) => d.type === 'GOVT_ID'), 'and the full profile with the ID');
check((await head.get(`${P}/documents/${uma.idFile}/url`)).url, 'the ID opens now');
check(typeof (await head.get(`${P}/esign/envelopes/${signedEarly.id}`)).content?.body === 'string', 'and the text of the scholarship agreement');
const report = () => hPhone.call('POST', `/awards/${awarded.award.id}/university-confirmation`, { status: 'DISPUTED', note: 'Wrong course' });
await report();
await onPhone(aPhone, 'A university reports a problem', 'push to our team about the problem');
check(!got(vPhone.push, 'A university reports a problem') && !got(hPhone.push, 'A university reports a problem'), 'only to those who manage scholarships');
check((await admin.get(`${P}/awards?confirmation=DISPUTED&pageSize=100`)).items.some((x) => x.id === awarded.award.id), 'and it is on their list of problems');
await report();
const given = await hPhone.call('POST', `/awards/${awarded.award.id}/university-confirmation`, { status: 'CONFIRMED' });
check(given.s === 200 && (await admin.get(awardPath)).universityConfirmationStatus === 'CONFIRMED', `it confirms the scholarship on the phone: ${given.s} ${given.j.code ?? ''}`);
const papers = (await head.get(`${P}/esign/envelopes`)).items;
const [award, agency] = ['SCHOLARSHIP_AWARD', 'AGENCY'].map((t) => papers.find((x) => x.agreementType === t));
check(award?.signedDocumentId && (await head.get(`${P}/documents/${award.signedDocumentId}/url`)).url, 'the scholarship agreement opens');
check(agency?.status === 'SIGNED' && !agency.signedDocumentId, "of the athlete's agreement with us only that it is signed");
await refused('reading that agreement', 'FORBIDDEN', () => head.get(`${P}/esign/envelopes/${agency.id}`));
const agencyDoc = (await admin.get(`${P}/esign/envelopes/${agency.id}`)).signedDocumentId;
await refused('opening its file', 'FORBIDDEN', () => head.get(`${P}/documents/${agencyDoc}/url`));

console.log('6. An athlete without a listed scholarship');
const R = `${P}/applications/received-requests`;
const req = await asha.post(`${P}/applications/mine/university-requests`, { universityId: other.id, consent: { accepted: true, version: SHARE_CONSENT_VERSION } });
const staffPath = `${P}/applications/university-requests/${req.id}`;
await admin.patch(staffPath, { status: 'IN_REVIEW', staffNote: 'SECRET remark' });
check((await rival.get(R)).total === 0, 'nothing before we send it');
await refused('opening the summary early', 'NOT_FOUND', () => rival.get(`${R}/${req.id}/summary`));
await admin.patch(staffPath, { status: 'SENT', sentVia: 'PORTAL' });
await onPhone(rPhone, 'New athlete request', 'push about the request');
check(!got(hPhone.push, 'New athlete request'), 'not on the phones of another university');
const [listedReq] = (await rival.get(R)).items;
check(listedReq?.id === req.id && !/SECRET|phone|staffNote|sentBy/i.test(JSON.stringify(listedReq)), 'then it is there, without our notes or a phone number');
check((await head.get(R)).total === 0, 'only for the university the athlete chose');
await refused('another university answering', 'NOT_FOUND', () => head.post(`${R}/${req.id}/answer`, { interested: true }));
const pdf = await fetch(`${env.API_PUBLIC_URL ?? 'http://localhost:8080'}${R}/${req.id}/summary`, { headers: { authorization: `Bearer ${rival.token}`, 'x-aci-client': 'web' } });
check(pdf.ok && Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString() === '%PDF', 'the summary opens');
await rival.post(`${R}/${req.id}/answer`, { interested: true, note: 'We have one seat' });
await onPhone(vPhone, 'A university is interested', 'push to our team about the answer');
check(!got(sPhone.push, 'A university is interested') && !got(rPhone.push, 'A university is interested'), 'only to those who handle requests');
const answered = await admin.get(staffPath);
check(answered.status === 'INTERESTED' && answered.universityNote === 'We have one seat', 'our team gets the answer');
await refused('answering twice', 'INVALID_TRANSITION', () => rival.post(`${R}/${req.id}/answer`, { interested: false }));

console.log('6b. Our staff look at one university');
const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
const list = (who, p, u) => who.get(`${P}${p}${p.includes('?') ? '&' : '?'}pageSize=100${u ? `&universityId=${u.id}` : ''}`);
const env1 = (await list(admin, '/esign/envelopes', uni)).items;
for (const [p, ofUni, ofOther] of [
  ['/applications', (x) => x.id === app.id, () => false],
  ['/awards', (x) => x.id === awarded.award.id, () => false],
  ['/applications/university-requests', () => false, (x) => x.id === req.id],
  ['/esign/envelopes', (x) => x.referenceId === awarded.award.id, () => false],
  ['/programs', (x) => x.id === prog.id, () => false],
  ['/athletes?status=ALL', (x) => x.profileId === uma.profileId, (x) => x.profileId === asha.profileId],
]) {
  const [a, b] = await Promise.all([list(admin, p, uni), list(admin, p, other)]);
  check(a.items.some(ofUni) === (p !== '/applications/university-requests'), `${p}: what belongs to the first university`);
  check(b.items.some(ofOther) === ['/applications/university-requests', '/athletes?status=ALL'].includes(p), `${p}: what belongs to the second`);
  const idOf = (x) => x.id ?? x.profileId;
  check(!a.items.some((x) => b.items.some((y) => idOf(y) === idOf(x))), `${p}: nothing in both`);
  for (const r of [a, b]) if (r.statusCounts && p !== '/programs') check(sum(r.statusCounts) === r.total, `${p}: the counts on the tabs follow: ${sum(r.statusCounts)} of ${r.total}`);
}
check(env1.length === 2, `both agreements of the scholarship: ${env1.length}`);
const [d1, d2] = await Promise.all([uni, other].map((u) => admin.get(`${P}/awards/dashboard?period=all&universityId=${u.id}`)));
check(d1.totals.students === 1 && sum(d1.pipeline) === (await list(admin, '/applications', uni)).total && d2.totals.students === 0 && sum(d2.pipeline) === 0, 'the dashboard counts one university');
const [s1, s2] = await Promise.all([uni, other].map((u) => admin.get(`${P}/athletes/stats?universityId=${u.id}`)));
check(sum(s1.byStatus) === 1 && sum(s2.byStatus) === 1, `athlete numbers: ${JSON.stringify([s1.byStatus, s2.byStatus])}`);
const [f1, f2, fAll] = await Promise.all([admin.get(`${P}/finance/summary?universityId=${uni.id}`), admin.get(`${P}/finance/summary?universityId=${other.id}`), admin.get(`${P}/finance/summary`)]);
check(f1.totals.applicationFeesCollected === null && f2.totals.applicationFeesCollected === null && fAll.totals.applicationFeesCollected, 'fees only for all universities together');
check(JSON.stringify(f1.totals) !== JSON.stringify(f2.totals), 'the money of one university');
check((await list(admin, '/payments', other)).total === 0 && (await admin.get(`${P}/payments/summary?universityId=${other.id}`)).collectedInr === 0, 'no payments for a university without any');
check((await admin.get(`${P}/awards/tax-invoices?universityId=${other.id}`)).length === 0, 'nor invoices');
check((await list(admin, '/renewals', other)).total === 0, 'nor renewals');
// A university login must not reach another university this way.
for (const p of ['/applications', '/awards', '/esign/envelopes', '/renewals', '/athletes', '/programs']) {
  const [own, tried] = await Promise.all([list(rival, p), list(rival, p, uni)]);
  const ids = new Set(own.items.map((x) => x.id ?? x.profileId));
  check(tried.items.every((x) => ids.has(x.id ?? x.profileId)), `${p}: a university asking for another one sees nothing of it`);
  if (tried.statusCounts) check(JSON.stringify(tried.statusCounts) === JSON.stringify(own.statusCounts), `${p}: nor in the counts`);
}
const rd = await rival.get(`${P}/awards/dashboard?period=all&universityId=${uni.id}`);
check(rd.totals.students === 0 && sum(rd.pipeline) === 0, 'nor on its dashboard');
await refused('support asking who applied where', 'FORBIDDEN', () => supporter.get(`${P}/athletes?universityId=${uni.id}`));

console.log('7. The head and the staff of a university');
const T = team;
const add = (who, n, universityAccess) => who.post(T, { phone: `+9195${run}${n}`, fullName: `Colleague ${n}`, universityAccess });
await refused('making another head', 'VALIDATION_ERROR', () => add(head, 0, ['HEAD']).catch((e) => { if (e.status === 400) e.body.code = 'VALIDATION_ERROR'; throw e; }));
await refused('adding an athlete', 'NOT_AVAILABLE', () => head.post(T, { phone: `+9196${run}0`, fullName: 'Uma', universityAccess: [] }));
const [viewer, clerk, dean] = [await add(head, 1, []), await add(head, 2, ['APPLICATIONS']), await add(head, 3, ['SCHOLARSHIPS'])];
const signIn = async (n) => {
  const s = new Session(`colleague ${n}`);
  await s.login(`+9195${run}${n}`, 'staff');
  return s;
};
const [v, c, d] = await Promise.all([signIn(1), signIn(2), signIn(3)]);
check(v.user.universityId === uni.id && v.user.role === 'UNIVERSITY_REP', 'a colleague belongs to the same university');
const plain = (await v.get(`${P}/applications`)).items[0];
check(plain?.id === app.id && !plain.athletePhone && !plain.athleteEmail, 'view only: the application, without contact details');
check(!/\+91\d{10}/.test(JSON.stringify([await v.get(path), await v.get(`${P}/awards`)])), 'nor on its page or in the student list');
for (const [msg, fn] of [
  ['the profile', () => v.get(`${P}/athletes/${uma.profileId}`)],
  ['a document', () => v.get(`${P}/documents/${uma.idFile}/url`)],
  ['the agreement', () => v.get(`${P}/documents/${award.signedDocumentId}/url`)],
  ['deciding', () => v.post(`${path}/university-decision`, { decision: 'REJECTED' })],
  ['a scholarship', () => v.patch(`${P}/programs/${prog.id}`, { seatsTotal: 9 })],
  ['the public page', () => v.patch(`${P}/universities/${uni.id}/profile`, { tagline: 'x' })],
  ['the requests', () => v.get(R)],
  ['the team', () => v.get(T)],
  ['uploading a letter', () => letterOf(v)],
]) await refused(`view only: ${msg}`, 'FORBIDDEN', fn);
check((await c.get(`${P}/documents/${uma.idFile}/url`)).url && (await c.get(R)).total === 0, 'Applications: documents and requests');
await refused('Applications: a scholarship', 'FORBIDDEN', () => c.patch(`${P}/programs/${prog.id}`, { seatsTotal: 9 }));
await refused('Applications: the team', 'FORBIDDEN', () => c.get(T));
check((await d.patch(`${P}/programs/${prog.id}`, { seatsTotal: 4 })).pendingChanges?.seatsTotal === 4, 'Scholarships: proposes more seats');
await refused('Scholarships: deciding', 'FORBIDDEN', () => d.post(`${path}/university-decision`, { decision: 'REJECTED' }));
await refused('another university changing a colleague', 'NOT_FOUND', () => rival.post(`${T}/${viewer.id}/access`, { universityAccess: ['PAGE'] }));
await refused('the head removing itself', 'SELF_LOCKOUT', () => head.post(`${T}/${head.user.id}/remove`));
await head.post(`${T}/${viewer.id}/access`, { universityAccess: ['PAGE'] });
await refused('new access needs a new sign-in', 'SESSION_REVOKED', () => v.get(`${P}/programs`));
await head.post(`${T}/${clerk.id}/remove`);
await head.post(`${T}/${clerkId}/remove`);
check((await cPhone.call('GET', '/auth/me')).s === 401 && (await cPhone.renew()).s === 401, 'and so is their phone');
await refused('a removed colleague is out at once', 'SESSION_REVOKED', () => c.get(`${P}/applications`));
check((await head.get(T)).items.find((x) => x.id === dean.id)?.universityAccess.join() === 'SCHOLARSHIPS', 'the head sees who may do what');

console.log('8. Messages to the university');
const sentTo = async (key, recipient) => (await admin.get(`${P}/notifications/logs?templateKey=${key}&pageSize=100`)).items.find((x) => x.recipient === recipient);
const expected = [
  ['university_new_application', head.user.phone],
  ['university_new_application', head.user.email],
  ['university_approval_returned', head.user.email],
  ['university_item_returned', head.user.email],
  ['university_item_approved', head.user.email],
  ['university_new_request', rival.user.email],
];
for (const [key, to] of expected) {
  const m = await waitFor(`${key} to ${to}`, () => sentTo(key, to), { timeoutMs: 20_000 });
  check(!/Uma|Uni\d|SECRET/.test(`${m.subject} ${m.body}`), `${key}: without the name of the athlete or our notes`);
}
check(!(await sentTo('university_new_request', head.user.email)), 'only the university the athlete chose gets it');
check(pushed.filter((m) => m.to === aPhone.push && m.title === 'A university reports a problem').length === 1, 'told once, not for every change of the note');
finish();
