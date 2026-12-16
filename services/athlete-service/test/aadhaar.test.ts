// Unit tests for the Aadhaar rules. All people are made up. Run: npm test -w @aci/athlete-service
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canonicalState, canSelfCorrect, compareWithProfile, namesMatch, parseDob, readAadhaarXml, splitName } from '../src/aadhaar.ts';

const xml = (poi: string, poa = 'co="S/O Test" house="12" street="Lake Road" loc="Shivaji Nagar" vtc="Bhopal" dist="Bhopal" state="Madhya Pradesh" pc="462001"') =>
  `<?xml version="1.0"?><Certificate><CertificateData><KycRes ret="Y"><UidData uid="xxxxxxxx1234"><Poi ${poi}/><Poa ${poa}/><Pht>AAAA</Pht></UidData></KycRes></CertificateData></Certificate>`;

describe('reading the e-Aadhaar XML', () => {
  it('takes name, date of birth, gender and address, and nothing else', () => {
    const r = readAadhaarXml(xml('name="RAVI KUMAR" dob="14-05-2006" gender="M"'));
    assert.deepEqual(r, {
      name: 'RAVI KUMAR',
      dob: '2006-05-14',
      gender: 'MALE',
      address: { addressLine: '12, Lake Road, Shivaji Nagar', city: 'Bhopal', state: 'Madhya Pradesh', zipCode: '462001' },
    });
    assert.ok(!JSON.stringify(r).includes('1234'));
  });
  it('refuses a year-only date of birth, a missing name and other XML', () => {
    assert.deepEqual(readAadhaarXml(xml('name="Ravi" dob="2006" gender="M"')), { error: 'DOB_INCOMPLETE' });
    assert.deepEqual(readAadhaarXml(xml('name="" dob="14-05-2006"')), { error: 'NAME_MISSING' });
    assert.deepEqual(readAadhaarXml('<Certificate type="PANCR"><Person name="X"/></Certificate>'), { error: 'NOT_AADHAAR' });
    assert.deepEqual(readAadhaarXml('not xml at all'), { error: 'NOT_AADHAAR' });
  });
  it('refuses XML that declares entities', () => {
    assert.deepEqual(readAadhaarXml('<!DOCTYPE x [<!ENTITY a "b">]>' + xml('name="&a;" dob="14-05-2006"')), { error: 'NOT_AADHAAR' });
  });
  it('drops an address it cannot trust instead of guessing', () => {
    const r = readAadhaarXml(xml('name="A B" dob="14/05/2006" gender="F"', 'vtc="Panaji" state="Nowhere" pc="12"'));
    assert.ok(!('error' in r));
    assert.deepEqual(r.address, { addressLine: 'Panaji', city: 'Panaji', state: null, zipCode: null });
  });
});

describe('dates and states', () => {
  it('reads the formats Aadhaar and DigiLocker use', () => {
    for (const s of ['14-05-2006', '14/05/2006', '14052006', '2006-05-14']) assert.equal(parseDob(s), '2006-05-14');
    for (const s of ['31-02-2006', '2006', '', '14-5-06']) assert.equal(parseDob(s), null);
  });
  it('uses our spelling of the state', () => {
    assert.equal(canonicalState('JAMMU & KASHMIR'), 'Jammu and Kashmir');
    assert.equal(canonicalState('Orissa'), 'Odisha');
    assert.equal(canonicalState('Ontario'), null);
  });
});

describe('name matching', () => {
  const same: [string, string][] = [
    ['Ravi Kumar', 'RAVI KUMAR'],
    ['Kumar Ravi', 'Ravi Kumar'],
    ['Ravi K', 'Ravi Kumar'],
    ['Ravi Kumar', 'Ravi Prasad Kumar'],
    ['Priyanka Sharma', 'Priynka Sharma'],
    ['Vijaya Lakshmi', 'Vijayalakshmi'],
    ['Mr. Ravi Kumar', 'Ravi Kumar'],
  ];
  const other: [string, string][] = [
    ['Ravi Kumar', 'Rani Kumar'],
    ['Ravi Kumar', 'Suresh Kumar'],
    ['Ravi Kumar', 'Ravi Sharma'],
    ['R K', 'Ravi Kumar'],
    ['', 'Ravi Kumar'],
  ];
  for (const [a, b] of same) it(`${a} = ${b}`, () => assert.equal(namesMatch(a, b), true));
  for (const [a, b] of other) it(`${a || '(empty)'} is not ${b}`, () => assert.equal(namesMatch(a, b), false));
  it('splits a name, and keeps a single name single', () => {
    assert.deepEqual(splitName('RAVI PRASAD KUMAR'), { firstName: 'Ravi Prasad', lastName: 'Kumar' });
    assert.deepEqual(splitName('Suresh'), { firstName: 'Suresh', lastName: null });
  });
});

describe('comparing with the profile', () => {
  const a = { name: 'Ravi Kumar', dob: '2006-05-14', gender: 'MALE' as const };
  const p = { firstName: 'Ravi', lastName: 'Kumar', dateOfBirth: new Date('2006-05-14'), gender: 'MALE' };
  it('accepts a match and an empty profile', () => {
    assert.deepEqual(compareWithProfile(p, a), []);
    assert.deepEqual(compareWithProfile({ firstName: null, lastName: null, dateOfBirth: null, gender: null }, a), []);
  });
  it('reports each difference', () => {
    assert.deepEqual(compareWithProfile({ ...p, dateOfBirth: new Date('2006-05-15') }, a), ['dateOfBirth']);
    assert.deepEqual(compareWithProfile({ ...p, firstName: 'Amit', gender: 'FEMALE' }, a), ['name', 'gender']);
  });
  it('respects Other and Prefer not to say', () => {
    assert.deepEqual(compareWithProfile({ ...p, gender: 'PREFER_NOT_TO_SAY' }, a), []);
  });
  it('lets the athlete correct one slip, never a different person', () => {
    assert.equal(canSelfCorrect(['dateOfBirth']), true);
    assert.equal(canSelfCorrect(['name']), true);
    assert.equal(canSelfCorrect(['name', 'dateOfBirth']), false);
    assert.equal(canSelfCorrect([]), false);
  });
});
