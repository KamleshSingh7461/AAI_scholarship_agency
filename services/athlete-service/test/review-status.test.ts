import assert from 'node:assert/strict';
import test from 'node:test';
import { countStates, reviewState } from '../src/review-status.ts';

const R = ['PROFILE_PHOTO', 'GOVT_ID'];
const d = (type: string, verificationStatus: string) => ({ type, verificationStatus });

test('review state follows the documents', () => {
  assert.equal(reviewState([d('PROFILE_PHOTO', 'PENDING'), d('GOVT_ID', 'PENDING')], R), 'NOT_CHECKED');
  assert.equal(reviewState([d('PROFILE_PHOTO', 'VERIFIED'), d('GOVT_ID', 'PENDING')], R), 'IN_PROGRESS');
  assert.equal(reviewState([d('PROFILE_PHOTO', 'VERIFIED'), d('GOVT_ID', 'VERIFIED')], R), 'READY');
  // An optional document still waiting does not hold the profile back; a rejected one does.
  assert.equal(reviewState([d('PROFILE_PHOTO', 'VERIFIED'), d('GOVT_ID', 'VERIFIED'), d('SPORTS_ID', 'PENDING')], R), 'READY');
  assert.equal(reviewState([d('PROFILE_PHOTO', 'VERIFIED'), d('GOVT_ID', 'VERIFIED'), d('SPORTS_ID', 'REJECTED')], R), 'SEND_BACK');
  assert.equal(reviewState([d('PROFILE_PHOTO', 'VERIFIED'), d('GOVT_ID', 'REJECTED')], R), 'SEND_BACK');
  // A mandatory document that is missing altogether is not verified.
  assert.equal(reviewState([d('PROFILE_PHOTO', 'VERIFIED')], R), 'IN_PROGRESS');
});

test('counts every state', () => {
  assert.deepEqual(countStates(['READY', 'READY', 'SEND_BACK']), { NOT_CHECKED: 0, IN_PROGRESS: 0, SEND_BACK: 1, READY: 2 });
});
