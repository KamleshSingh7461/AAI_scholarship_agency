#!/usr/bin/env node
// The sample university for the store reviewers (scripts/store-sample.sql, load it first): the reviewer can use the app,
// nobody else sees the sample by accident, and it can never go public or award anything.
// Usage: node scripts/e2e-store-sample.mjs   Load the SQL again afterwards: this test decides the applications.
import { SAMPLE_UNIVERSITY_ID as ID } from '@aci/contracts';
import { ApiError, env, Session, sleep, staff, TINY_PDF } from './api-client.mjs';
import { check, finish } from './e2e-kit.mjs';

const P = '/api/v1';
const refused = async (msg, code, fn) => {
  try { await fn(); check(false, `${msg}: was allowed`); } catch (e) { check(e instanceof ApiError && e.body?.code === code, `${msg}: ${e.body?.code ?? e.message}`); }
};
const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
const admin = await staff(root, 61, ['ADMIN']);
const rep = new Session('reviewer');
await rep.loginWithCode(env.AUTH_REVIEW_UNIVERSITY_PHONE, env.AUTH_REVIEW_UNIVERSITY_CODE, 'staff');

console.log('1. The reviewer');
const apps = await rep.get(`${P}/applications`);
check(apps.total === 3 && apps.items.every((a) => a.athleteName.endsWith(' Sample')), `three invented applications: ${apps.total}`);
const dash = await rep.get(`${P}/awards/dashboard`);
check(dash.pipeline.FORWARDED_TO_UNIVERSITY === 3, 'and they wait on its first page');
check((await rep.get(`${P}/applications/received-requests`)).total === 1, 'one athlete asks to join');
const one = await rep.get(`${P}/applications/${apps.items[0].id}`);
const { profile } = await rep.get(`${P}/athletes/${one.athleteProfileId}`);
check(profile.lastName === 'Sample' && profile.sports?.primarySport, 'the profile opens');
check((await rep.get(`${P}/programs`)).total === 2 && (await rep.get(`${P}/universities/${ID}`)).name, 'its scholarships and page open');
await refused('making more logins', 'FORBIDDEN', () => rep.get(`${P}/auth/university-team`));

console.log('2. The public');
const visitor = new Session('visitor');
const [unis, progs, stats] = await Promise.all([visitor.get(`${P}/catalog/universities`), visitor.get(`${P}/catalog/programs?pageSize=100`), visitor.get(`${P}/catalog/stats`)]);
check(!unis.some((u) => u.id === ID) && stats.universities === unis.length, 'not in the list of universities, nor in the count');
check(!progs.items.some((p) => p.university?.id === ID), 'nor its scholarships');
for (const p of ['universities/store-sample', `universities/${ID}`, 'programs/store-sample-1']) await refused(`its address ${p}`, 'NOT_FOUND', () => visitor.get(`${P}/catalog/${p}`));

console.log('3. Our staff');
const has = (o) => JSON.stringify(o).includes(ID);
for (const p of ['applications?pageSize=100', 'applications/university-requests?pageSize=100', 'awards', 'awards/dashboard', 'renewals']) check(!has(await admin.get(`${P}/${p}`)), `${p} leaves it out`);
const before = await admin.get(`${P}/applications`);
const kpis = await admin.get(`${P}/applications/kpis`);
check(kpis.status.FORWARDED_TO_UNIVERSITY === (before.statusCounts.FORWARDED_TO_UNIVERSITY ?? 0), 'the figures agree with the list');
check((await admin.get(`${P}/applications?universityId=${ID}`)).total === 3, 'picked on purpose, it is there');

console.log('4. What a reviewer may press');
const letter = await rep.upload({ fileName: 'letter.pdf', mimeType: 'application/pdf', bytes: TINY_PDF, category: 'UNIVERSITY_LETTER' });
await rep.post(`${P}/applications/${apps.items[0].id}/university-decision`, { decision: 'APPROVED', documentId: letter });
await rep.post(`${P}/applications/${apps.items[1].id}/university-decision`, { decision: 'REJECTED', note: 'Seats are full this year' });
check(true, 'approving and rejecting work');
const at = (await admin.get(`${P}/applications/${apps.items[0].id}`)).approvalRecordedAt;
await refused('our staff confirming that approval', 'SAMPLE', () => admin.post(`${P}/applications/${apps.items[0].id}/university-decision/confirm`, { recordedAt: at }));
const p = await rep.post(`${P}/programs`, { name: 'Reviewer scholarship', scholarshipType: 'ATHLETIC', coverageType: 'PARTIAL', durationYears: 3, academicYear: '2027-28', currency: 'INR', tuitionFullPerYear: 10_000_000, tuitionCoverageBps: 5000, feeType: 'NONE', seatsTotal: 2, universityId: ID });
await rep.post(`${P}/programs/${p.id}/submit`);
await refused('publishing its scholarship', 'UNIVERSITY_INACTIVE', async () => root.post(`${P}/programs/${p.id}/publish`, { version: (await root.get(`${P}/programs/${p.id}`)).updatedAt }));
await refused('publishing the university', 'SAMPLE', async () => root.post(`${P}/universities/${ID}/publish`, { version: (await root.get(`${P}/universities/${ID}`)).updatedAt }));
await sleep(3000);
check(!(await visitor.get(`${P}/catalog/universities`)).some((u) => u.id === ID), 'and the public still sees nothing');
finish();
