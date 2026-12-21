import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changed, fieldName, fieldValue, fromDmy, pictures, toDmy, toMinorTyped } from '../src/lib/catalogue.ts';

test('dates are typed as day, month, year', () => {
  assert.equal(fromDmy('31/05/2027'), '2027-05-31');
  assert.equal(fromDmy('1-6-2027'), '2027-06-01');
  assert.equal(fromDmy('31/02/2027'), null);
  assert.equal(fromDmy('2027-05-31'), null);
  // the last second of a day in India is still that day
  assert.equal(toDmy('2027-05-31T23:59:59+05:30'), '31/05/2027');
  assert.equal(toDmy(null), '');
});

test('amounts are typed in rupees', () => {
  assert.equal(toMinorTyped('1,50,000'), 15_000_000);
  assert.equal(toMinorTyped('99.50'), 9950);
  assert.equal(toMinorTyped(''), 0);
  assert.equal(toMinorTyped('12.345'), null);
  assert.equal(toMinorTyped('-5'), null);
});

test('only what changed is sent', () => {
  assert.deepEqual(changed({ a: 1, b: ['x'], c: null as string | null }, { a: 1, b: ['x', 'y'], c: null }), { b: ['x', 'y'] });
});

test('changes are shown in words', () => {
  assert.equal(fieldName('seatsTotal'), 'Seats');
  assert.equal(fieldName('academicYear'), 'Academic year');
  assert.equal(fieldValue('tuitionCoverageBps', 5000), '50%');
  assert.equal(fieldValue('city', ''), 'empty');
  assert.deepEqual(pictures('galleryUrls', ['/a', '/b']), ['/a', '/b']);
  assert.deepEqual(pictures('name', 'x'), []);
});
