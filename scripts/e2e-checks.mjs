#!/usr/bin/env node
// ID checks from the staff app, against a running local stack: documents only as pictures, page by page, only on an
// approved phone, every opening recorded, and no decision on a file that was not opened or was replaced.
// Plays Expo's push service on port 4998, like e2e-phones.mjs, so run them one after the other.
// Usage: npm run e2e:checks
import { randomUUID } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { API, Session, staff, TINY_PNG, waitFor } from './api-client.mjs';
import { check, finish, got, Phone } from './e2e-kit.mjs';
import { loadRootEnv } from './lib.mjs';

const env = { ...loadRootEnv(), ...process.env };
const run = String(Date.now()).slice(-7);
const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
const [verifier] = [await staff(root, 41, ['REVIEWER']), await staff(root, 42, ['SUPPORT'])];
const [vNo, sNo] = ['+919999901041', '+919999901042'];
const [vPhone, sPhone] = [new Phone('Verifier phone'), new Phone('Support phone')];
await Promise.all([vPhone.signIn(vNo), sPhone.signIn(sNo)]);

console.log('1. An athlete sends a profile');
const pdf = async (title) => {
  const d = await PDFDocument.create();
  for (const n of [1, 2]) d.addPage([595, 842]).drawText(`${title}, page ${n}`, { x: 60, y: 700, size: 30 });
  return d.save();
};
const athlete = new Session('ATHLETE');
await athlete.login(`+9196${run}0`, 'student');
const types = ['GOVT_ID', 'DOB_PROOF', 'ADDRESS_PROOF', 'MARKSHEET_10'];
const send = async (type) => athlete.upload({ fileName: `${type}.pdf`, mimeType: 'application/pdf', bytes: await pdf(type), subType: type });
const photo = await athlete.upload({ fileName: 'photo.png', mimeType: 'image/png', bytes: TINY_PNG, subType: 'PROFILE_PHOTO' });
const ids = await Promise.all(types.map(send));
await athlete.put('/api/v1/athletes/me/personal', {
  firstName: 'Kiran', lastName: `Check${run}`, dateOfBirth: '2005-06-15', gender: 'FEMALE', nationality: 'Indian', profilePhotoDocumentId: photo,
  email: `kiran.${run}@example.com`, addressLine: '12 Stadium Road', city: 'Bhopal', state: 'Madhya Pradesh', zipCode: '462044',
});
await athlete.put('/api/v1/athletes/me/academic', { records: [{ level: 'HIGH_SCHOOL', institutionName: 'Govt HSS', yearOfPassing: 2021 }] });
await athlete.put('/api/v1/athletes/me/sports', { primarySport: 'Athletics' });
await athlete.put('/api/v1/athletes/me/documents', { documents: [{ type: 'PROFILE_PHOTO', documentId: photo }, ...types.map((type, i) => ({ type, documentId: ids[i] }))] });
await athlete.put('/api/v1/athletes/me/references', { references: [{ position: 1, name: 'R. Sharma', designation: 'COACH', organization: 'Academy', phone: '+919812300000' }] });
const profileId = (await athlete.post('/api/v1/athletes/me/submit')).profile.id;
await waitFor('push to the verifier', () => got(vPhone.push, 'Profile to check'), { timeoutMs: 15_000 });
check(!got(sPhone.push, 'Profile to check'), 'a support agent gets no message about it');

const page = async (who, id, n) => {
  const r = await fetch(`${API}/api/v1/documents/${id}/pages/${n}`, { headers: { authorization: `Bearer ${who.access ?? who.token}`, 'x-aci-client': 'mobile' } });
  const bytes = Buffer.from(await r.arrayBuffer());
  const json = r.headers.get('content-type')?.includes('json');
  return { s: r.status, code: json ? JSON.parse(bytes).code : null, type: r.headers.get('content-type'), pages: r.headers.get('x-pages'), cache: r.headers.get('cache-control'), bytes };
};
const activity = async () => (await root.get(`/api/v1/athletes/${profileId}/activity`)).items;
const openings = async (type) => (await activity()).filter((a) => a.action === 'OPENED' && a.documentType === type).length;

console.log('2. Only on an approved phone');
check((await page(vPhone, ids[0], 1)).code === 'PHONE_NOT_APPROVED', 'a phone that is not approved gets no page');
check((await page(sPhone, ids[0], 1)).code === 'FORBIDDEN', 'a support agent gets no page');
check((await openings('GOVT_ID')) === 0, 'a refused opening is not recorded as an opening');
await vPhone.call('POST', '/auth/me/phone/id-checks');
await root.post(`/api/v1/auth/phones/${vPhone.id}/id-checks`, { allow: true });
await vPhone.renew();

console.log('3. Pictures, never the file');
const profile = (await vPhone.call('GET', `/athletes/${profileId}`)).j.profile;
const row = (type) => profile.documents.find((d) => d.type === type);
const decide = (type, extra = {}) => vPhone.call('PATCH', `/athletes/${profileId}/documents/${row(type).id}`, { verificationStatus: 'VERIFIED', documentId: row(type).documentId, ...extra });
check((await vPhone.call('GET', `/athletes?status=SUBMITTED&review=NOT_CHECKED&q=Check${run}`)).j.items?.length === 1, 'the profile is in the list to check');
check((await decide('GOVT_ID')).j.code === 'DOCUMENT_NOT_OPENED', 'no decision before opening');
const [one, two, three] = [await page(vPhone, ids[0], 1), await page(vPhone, ids[0], 2), await page(vPhone, ids[0], 3)];
check(one.s === 200 && one.type === 'image/jpeg' && one.bytes[0] === 0xff && one.pages === '2', `page 1 is a picture: ${one.s} ${one.type} ${one.pages}`);
check(one.cache === 'no-store', `the picture may not be kept: ${one.cache}`);
check(two.s === 200 && !two.bytes.equals(one.bytes), 'page 2 is another picture');
check(three.s === 404 && (await page(vPhone, ids[0], 0)).s === 400, `there is no page 3 or 0: ${three.s}`);
check((await openings('GOVT_ID')) === 1, `turning pages is one opening: ${await openings('GOVT_ID')}`);
const url = await vPhone.call('GET', `/documents/${ids[0]}/url`);
check(url.s === 403 && url.j.code === 'VIEW_ONLY' && !url.j.url, `the phone gets no link to the file: ${url.s} ${url.j.code}`);
check(!!(await verifier.get(`/api/v1/documents/${ids[1]}/url`)).url, 'the web portal still opens files');
check((await page(vPhone, randomUUID(), 1)).s === 404, 'an unknown document');
check((await activity()).some((a) => a.action === 'PROFILE_OPENED'), 'opening the profile is recorded');

console.log('4. Decisions');
check((await decide('GOVT_ID')).s === 200, 'verified after opening');
check((await decide('ADDRESS_PROOF')).j.code === 'DOCUMENT_NOT_OPENED', 'another document still has to be opened');
await page(vPhone, ids[2], 1);
check((await decide('ADDRESS_PROOF', { verificationStatus: 'REJECTED', remarks: 'Not readable' })).s === 200, 'rejected with a reason');
const now = (await vPhone.call('GET', `/athletes/${profileId}`)).j.profile;
check((await vPhone.call('POST', `/athletes/${profileId}/review`, { decision: 'VERIFIED', version: now.updatedAt })).j.code === 'DOCUMENTS_UNVERIFIED', 'the profile cannot be verified with a rejected document');
check((await vPhone.call('POST', `/athletes/${profileId}/review`, { decision: 'CHANGES_REQUESTED', remarks: 'Address proof: not readable', version: now.updatedAt })).s < 300, 'sent back to the athlete');
await athlete.put('/api/v1/athletes/me/documents', { documents: [{ type: 'ADDRESS_PROOF', documentId: await send('ADDRESS_PROOF') }] });
check((await decide('ADDRESS_PROOF')).j.code === 'STALE', 'a file the athlete has replaced cannot be verified unseen');
finish();
