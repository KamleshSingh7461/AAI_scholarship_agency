import assert from 'node:assert/strict';
import test from 'node:test';
import { athleteNeeds, needsText } from '../src/athlete-needs.ts';

const r = (key: string, label: string) => ({ key, label });

test('documents are named first, then the rest', () => {
  assert.deepEqual(athleteNeeds({ status: 'DRAFT', remaining: [r('gender', 'Gender'), r('GOVT_ID', 'Government ID')], documents: [] }), ['Government ID', 'Gender']);
});
test('a locked profile is never asked', () => {
  for (const status of ['SUBMITTED', 'VERIFIED', 'REJECTED']) {
    assert.deepEqual(athleteNeeds({ status, remaining: [r('GOVT_ID', 'Government ID')], documents: [{ type: 'GOVT_ID', verificationStatus: 'REJECTED' }] }), []);
  }
});
test('rejected documents are asked for again once the profile is open', () => {
  const documents = [{ type: 'ADDRESS_PROOF', verificationStatus: 'REJECTED' }, { type: 'GOVT_ID', verificationStatus: 'VERIFIED' }];
  assert.deepEqual(athleteNeeds({ status: 'CHANGES_REQUESTED', remaining: [], documents }), ['Address proof (upload again)']);
});
test('complete but not submitted', () => {
  assert.deepEqual(athleteNeeds({ status: 'DRAFT', remaining: [], documents: [] }), ['Press Submit on your profile']);
});
test('long lists are cut', () => {
  assert.equal(needsText(['a', 'b']), 'a, b');
  assert.equal(needsText(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']), 'a, b, c, d, e, f and 2 more');
});
