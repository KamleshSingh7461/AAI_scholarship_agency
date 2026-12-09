// Unit tests for "manage as this university" (super admin acting for a university). Run: npm test -w @aci/nest-common
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpException } from '@nestjs/common';
import { actorRoleOf, applyActAsUniversity } from '../src/auth/act-as.ts';

const UNI = '3f1c2a5e-8b7d-4c1e-9a2b-1234567890ab';
const superAdmin = { id: 'u-super', role: 'SUPER_ADMIN', phone: '+919999900001', sessionId: 's1' } as const;
const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpException).getStatus();
  }
  return 0;
};

describe('applyActAsUniversity', () => {
  it('leaves a request without the header as it is', () => {
    assert.equal(applyActAsUniversity({ ...superAdmin }, undefined).role, 'SUPER_ADMIN');
    assert.equal(applyActAsUniversity({ ...superAdmin }, '').role, 'SUPER_ADMIN');
  });

  it("runs a super admin's request as that university's rep, keeping their own id and session", () => {
    const u = applyActAsUniversity({ ...superAdmin }, UNI);
    assert.equal(u.role, 'UNIVERSITY_REP');
    assert.equal(u.universityId, UNI);
    assert.equal(u.id, 'u-super');
    assert.equal(u.sessionId, 's1');
    assert.deepEqual(u.actingFor, { universityId: UNI, realRole: 'SUPER_ADMIN' });
    assert.equal(applyActAsUniversity({ ...superAdmin }, [UNI, 'x']).universityId, UNI);
  });

  it('refuses every other role, including admins and reps of another university', () => {
    for (const role of ['ADMIN', 'FINANCE', 'REVIEWER', 'UNIVERSITY_REP', 'ATHLETE', 'EMPLOYEE'] as const) {
      assert.equal(status(() => applyActAsUniversity({ ...superAdmin, role, universityId: 'other' }, UNI)), 403, role);
    }
  });

  it('refuses a malformed university id', () => {
    assert.equal(status(() => applyActAsUniversity({ ...superAdmin }, 'not-a-uuid')), 400);
    assert.equal(status(() => applyActAsUniversity({ ...superAdmin }, `${UNI}' OR 1=1`)), 400);
  });
});

describe('actorRoleOf', () => {
  it('records who acted and for which university', () => {
    assert.equal(actorRoleOf(applyActAsUniversity({ ...superAdmin }, UNI)), `SUPER_ADMIN@UNIVERSITY:${UNI}`);
    assert.equal(actorRoleOf({ ...superAdmin }), 'SUPER_ADMIN');
    assert.equal(actorRoleOf({ ...superAdmin, role: 'UNIVERSITY_REP', universityId: UNI }), 'UNIVERSITY_REP');
    assert.equal(actorRoleOf(undefined), 'SYSTEM');
  });
});
