// The message a university point of contact gets when ACI hands the account over. Run: npm test -w @aci/notification-service
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { ctaHref, EMAIL_BY_KEY } from '../src/email-templates.ts';
import { DEFAULT_TEMPLATES, render } from '../src/templates.ts';

describe('university_access', () => {
  it('has an email and a WhatsApp default, naming the university and how to sign in', () => {
    const email = DEFAULT_TEMPLATES.find((t) => t.key === 'university_access' && t.channel === 'EMAIL')!;
    const wa = DEFAULT_TEMPLATES.find((t) => t.key === 'university_access' && t.channel === 'WHATSAPP')!;
    const vars = { brand: 'Alumni Connect India', name: 'Meera', universityName: 'IES University', universityPortalUrl: 'https://university.alumniindia.com', loginWith: 'your email address m@ies.edu' };
    assert.match(render(email.subject!, vars), /IES University/);
    assert.match(render(email.body, vars), /https:\/\/university\.alumniindia\.com\/login with your email address m@ies\.edu/);
    assert.match(render(wa.body, vars), /IES University.*https:\/\/university\.alumniindia\.com\/login/);
  });

  it('opens the university portal, not the athlete portal', () => {
    const def = EMAIL_BY_KEY.get('university_access')!;
    assert.equal(ctaHref(def.cta!, 'https://athlete.example', { universityPortalUrl: 'https://university.alumniindia.com' }), 'https://university.alumniindia.com/login');
    // wa-templates.ts re-exports without file extensions, so it is checked as text here.
    const wa = readFileSync(new URL('../src/wa-templates.ts', import.meta.url), 'utf8');
    assert.match(wa, /key: 'university_access',[\s\S]*?button: \{ text: 'Open university portal', portal: 'university', path: 'login' \}/);
  });

  it('keeps athlete-portal buttons as they were', () => {
    assert.equal(ctaHref({ path: 'login?ref={{code}}' }, 'https://athlete.example', { code: 'A B' }), 'https://athlete.example/login?ref=A%20B');
  });
});
