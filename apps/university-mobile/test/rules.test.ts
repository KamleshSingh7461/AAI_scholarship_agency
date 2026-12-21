import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areasFor, mayUseApp, pushPath, tabsFor } from '../src/lib/rules.ts';

const rep = (...universityAccess: string[]) => ({ role: 'UNIVERSITY_REP', roles: ['UNIVERSITY_REP'], universityId: 'u1', universityAccess });

test('only logins that belong to a university may use the app', () => {
  assert.equal(mayUseApp(rep()), true);
  assert.equal(mayUseApp({ ...rep(), universityId: null }), false);
  for (const role of ['SUPER_ADMIN', 'ADMIN', 'REVIEWER', 'SUPPORT', 'EMPLOYEE', 'ATHLETE']) assert.equal(mayUseApp({ role, roles: [role], universityId: 'u1' }), false, role);
  assert.equal(mayUseApp(null), false);
});

test('the tabs follow the duties', () => {
  assert.deepEqual(tabsFor(rep('HEAD')), ['/applications', '/requests', '/students']);
  assert.deepEqual(tabsFor(rep('APPLICATIONS')), ['/applications', '/requests', '/students']);
  for (const d of [[], ['SCHOLARSHIPS'], ['PAGE'], ['STUDENTS']]) assert.deepEqual(tabsFor(rep(...d)), ['/applications', '/students', '/scholarships']);
});

test('only the head sees the team, and signed papers need the Students duty', () => {
  const paths = (...d: string[]) => areasFor(rep(...d)).map((a) => a.path);
  assert.ok(paths('HEAD').includes('/team') && paths('HEAD').includes('/paperwork'));
  assert.ok(!paths('APPLICATIONS', 'STUDENTS', 'SCHOLARSHIPS', 'PAGE').includes('/team'));
  assert.ok(!paths('APPLICATIONS').includes('/paperwork') && paths('STUDENTS').includes('/paperwork'));
});

test('a push message opens only screens of this app', () => {
  assert.equal(pushPath('/requests'), '/requests');
  for (const p of ['/checks', '/team', 'https://example.com', undefined]) assert.equal(pushPath(p), '/');
});
