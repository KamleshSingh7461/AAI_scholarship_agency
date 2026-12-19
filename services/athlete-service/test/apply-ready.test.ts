// Who may apply, and what the short form asks. All people are made up. Run: npm test -w @aci/athlete-service
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { applyReadiness, type ApplyProfile } from '../src/apply-ready.ts';

const years = (n: number) => new Date(Date.UTC(new Date().getUTCFullYear() - n, 0, 1));
const full: ApplyProfile = {
  status: 'DRAFT', firstName: 'Ravi', lastName: 'Kumar', dateOfBirth: years(19), city: 'Bhopal', currentClass: 'CLASS_12', profilePhotoDocumentId: 'x',
  guardianName: null, guardianPhone: null, sports: { primarySport: 'Hockey', rankingLevel: 'STATE' },
};
const keys = (p: ApplyProfile) => applyReadiness(p).remaining.map((r) => r.key);

it('an empty profile cannot apply and is asked for the seven things', () => {
  const empty: ApplyProfile = { ...full, firstName: null, lastName: null, dateOfBirth: null, city: null, currentClass: null, profilePhotoDocumentId: null, sports: null };
  assert.deepEqual(keys(empty), ['name', 'dateOfBirth', 'sport', 'level', 'class', 'city', 'PROFILE_PHOTO']);
  assert.equal(applyReadiness(empty).ready, false);
});
it('the short form is enough, without documents or a reference', () => assert.deepEqual(applyReadiness(full), { ready: true, remaining: [] }));
it('under 18 needs a parent or guardian with a number', () => {
  const minor = { ...full, dateOfBirth: years(15) };
  assert.deepEqual(keys(minor), ['guardian']);
  assert.deepEqual(keys({ ...minor, guardianName: 'Asha Kumar' }), ['guardian']);
  assert.equal(applyReadiness({ ...minor, guardianName: 'Asha Kumar', guardianPhone: '+919999900000' }).ready, true);
});
it('one name is enough only when Aadhaar confirmed it', () => {
  assert.deepEqual(keys({ ...full, lastName: null }), ['name']);
  assert.deepEqual(keys({ ...full, lastName: null, identity: { status: 'VERIFIED' } }), []);
});
it('a profile submitted before class and level were asked can still apply; a rejected one cannot', () => {
  const old = { ...full, currentClass: null, sports: { primarySport: 'Hockey', rankingLevel: null } };
  assert.equal(applyReadiness({ ...old, status: 'VERIFIED' }).ready, true);
  assert.equal(applyReadiness({ ...old, status: 'CHANGES_REQUESTED' }).ready, false);
  assert.equal(applyReadiness({ ...full, status: 'REJECTED' }).ready, false);
});
