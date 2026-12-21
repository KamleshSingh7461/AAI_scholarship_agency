#!/usr/bin/env node
// What the staff app needs to help athletes: finding one, saying what is missing, and handling a university request,
// against a running local stack.
// Usage: npm run e2e:requests
import { SHARE_CONSENT_VERSION } from '@aci/contracts';
import { Session, staff, TINY_PNG, waitFor } from './api-client.mjs';
import { check, finish, got, Phone, pushed } from './e2e-kit.mjs';
import { loadRootEnv } from './lib.mjs';

const env = { ...loadRootEnv(), ...process.env };
const REQUESTS = '/applications/university-requests';
const run = String(Date.now()).slice(-7);
const word = [...run].map((d) => 'abcdefghij'[d]).join('');

const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
await staff(root, 41, ['REVIEWER']);
await staff(root, 42, ['SUPPORT']);
const [support, reviewer] = [new Phone('Support phone'), new Phone('Verifier phone')];
await support.signIn('+919999901042');
await reviewer.signIn('+919999901041');

const athlete = new Session('athlete');
await athlete.login(`+91960${run}`);
await athlete.get('/api/v1/athletes/me');
await athlete.put('/api/v1/athletes/me/quick', { firstName: 'Meena', lastName: word, dateOfBirth: '2006-02-03', primarySport: 'Hockey', rankingLevel: 'STATE', currentClass: 'CLASS_12', city: 'Bhopal' });

console.log('1. Finding an athlete');
const find = async (q, phone = support, status = 'ALL') => (await phone.call('GET', `/athletes?status=${status}&q=${encodeURIComponent(q)}`)).j.items;
const [found] = await find(`meena ${word}`);
check(found?.fullName === `Meena ${word}`, 'first and last name together');
check((await find(`960${run.slice(0, 2)} ${run.slice(2)}`))[0]?.profileId === found.profileId, 'a number typed with a space');
check((await find(`Somebody ${word}`)).length === 0, 'one wrong word finds nobody');
check((await support.call('GET', `/athletes?q=${word}`)).j.items.length === 0, 'without ALL the unfinished profile stays out, as before');
check((await support.call('GET', '/athletes?status=EVERYBODY')).s === 400, 'an unknown status is refused');

console.log('2. What support sees');
const basics = await support.call('GET', `/athletes/${found.profileId}/basics`);
check(basics.j.missing?.includes('Government ID'), `what is missing: ${basics.j.missing}`);
const private_ = ['dateOfBirth', 'addressLine', 'guardian', 'email', 'gender', 'profilePhotoDocumentId'];
check(private_.every((k) => !(k in basics.j) && !(k in found)), 'no birth date, address, guardian, email or documents');
check(Array.isArray(basics.j.documents) && basics.j.documents.every((d) => Object.keys(d).join() === 'type,status'), 'of the documents only the kind and the state');
check((await support.call('GET', `/athletes/${found.profileId}`)).s === 403, 'the full profile is refused');

console.log('3. A university request on the phone');
const photo = await athlete.upload({ fileName: 'p.png', mimeType: 'image/png', bytes: TINY_PNG, subType: 'PROFILE_PHOTO' });
await athlete.put('/api/v1/athletes/me/documents', { documents: [{ type: 'PROFILE_PHOTO', documentId: photo }] });
const uni = (await athlete.get('/api/v1/catalog/universities')).find((u) => !u.openPrograms);
const { id } = await athlete.post('/api/v1/applications/mine/university-requests', { universityId: uni.id, consent: { accepted: true, version: SHARE_CONSENT_VERSION } });
await waitFor('push about the new request', () => got(reviewer.push, 'New university request'), { timeoutMs: 15_000 });
check(!got(support.push, 'New university request'), 'only the verifier is told about a new request');
const path = `${REQUESTS}/${id}`;
check((await support.call('GET', path)).s === 403, 'support cannot open requests');
const one = await reviewer.call('GET', path);
const [listed] = (await reviewer.call('GET', `${REQUESTS}?q=${word}`)).j.items;
check(one.s === 200 && JSON.stringify(one.j) === JSON.stringify(listed), 'one request is the same as in the list');
check(one.j.profile?.missing.includes('Government ID'), 'with what is missing');
check((await reviewer.call('GET', `${REQUESTS}/00000000-0000-4000-8000-000000000000`)).s === 404, 'an unknown request is not found');
check((await reviewer.call('PATCH', path, { status: 'IN_REVIEW', staffNote: 'Called the coach' })).j.status === 'IN_REVIEW', 'start checking, with a note');
check((await reviewer.call('PATCH', path, { status: 'SENT', sentTo: 'Sports office', sentVia: 'EMAIL' })).j.code === 'ATHLETE_NOT_VERIFIED', 'not to the university before the profile is verified');
check((await reviewer.call('PATCH', path, { status: 'NOT_SELECTED' })).j.status === 'NOT_SELECTED', 'not selected');
check((await reviewer.call('PATCH', path, { status: 'IN_REVIEW' })).j.staffNote === 'Called the coach', 'opened again, the note is still there');

console.log('4. Starting a chat');
const start = (phone) => support.call('POST', '/notifications/whatsapp/inbox/start', { phone });
const chat = (await start(`960${run}`)).j;
check(chat.phone === `+91960${run}`, `a chat with a number that never wrote: ${chat.phone}`);
check(chat.profileName === `Meena ${word}`, `shown with the athlete's name: ${chat.profileName}`);
check((await start(`+91 960${run}`)).j.id === chat.id, 'the same chat the second time');
const reply = await support.call('POST', `/notifications/whatsapp/inbox/${chat.id}/reply`, { body: 'Hello' });
check(reply.s === 400, 'a normal message is refused: they have not written yet');
check((await support.call('GET', `/notifications/whatsapp/inbox/${chat.id}/athlete`)).j.profileId === found.profileId, 'the chat knows the athlete');

console.log('5. An application on the phone');
const [program] = (await root.get('/api/v1/programs?status=PUBLISHED&pageSize=50')).items.filter((p) => p.value?.annualValue > 0);
const { id: appId } = await root.post('/api/v1/applications', { athleteUserId: found.userId, programId: program.id, waiveFee: true });
const app = `/applications/${appId}`;
const figures = async () => (await reviewer.call('GET', '/applications/kpis')).j;
const before = await figures();
check((await support.call('GET', app)).s === 403 && (await support.call('GET', '/applications/kpis')).s === 403, 'support cannot open applications');
check((await reviewer.call('GET', `/applications?status=SUBMITTED&q=${word}`)).j.items[0]?.id === appId, 'found by name among the new ones');
check((await reviewer.call('POST', `${app}/review`, {})).s === 200, 'the verifier starts the check');
const now = await figures();
check(now.status.SUBMITTED === before.status.SUBMITTED - 1 && now.status.UNDER_REVIEW === before.status.UNDER_REVIEW + 1, 'and the figures follow');
check((await reviewer.call('POST', `${app}/forward`, {})).j.code === 'ATHLETE_NOT_VERIFIED', 'not to the university before the profile is verified');
check((await reviewer.call('POST', `${app}/notes`, { body: 'Waiting for the marksheet' })).s === 201, 'a note for the team');
check((await reviewer.call('POST', `${app}/reject`, { reason: 'x' })).s === 400, 'a rejection needs a reason');
check((await reviewer.call('POST', `${app}/reject`, { reason: 'Not eligible this year' })).s === 200, 'rejected with a reason');
const done = (await reviewer.call('GET', app)).j;
check(done.status === 'REJECTED' && done.notes.length === 1 && done.history.at(-1).note === 'Not eligible this year', 'the note and the reason are kept');
check((await figures()).decidedWeek.mine === before.decidedWeek.mine + 1, 'counted as decided by this person');
for (const p of ['/awards', '/esign/envelopes', '/renewals', '/universities']) check((await reviewer.call('GET', `${p}?pageSize=5`)).s === 200 && (await support.call('GET', `${p}?pageSize=5`)).s === 403, `${p}: verifiers yes, support no`);
console.log('6. The athlete applies for a scholarship');
check(!got(reviewer.push, 'New application'), 'no push for an application that staff enter');
const own = (await root.get('/api/v1/programs?status=PUBLISHED&pageSize=50')).items.find((p) => p.id !== program.id && p.value?.annualValue > 0);
const terms = await athlete.get(`/api/v1/applications/mine/consent?programId=${own.id}`);
await athlete.post('/api/v1/applications/mine', { programId: own.id, preferredCourse: own.courses[0], consent: { version: terms.version, accepted: true } });
await waitFor('push about the new application', () => got(reviewer.push, 'New application'), { timeoutMs: 15_000 });
check(!got(support.push, 'New application'), 'only the verifier is told about a new application');
check(pushed.every((m) => !/Meena|\d{4}/.test(m.title + m.body)), 'without a name');
finish();
