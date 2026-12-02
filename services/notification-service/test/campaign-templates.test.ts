// Unit tests for WhatsApp broadcast template handling. Run: npm test -w @aci/notification-service (Node ≥22.18 strips TS types).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildComponents,
  buttonSuffix,
  checkParams,
  optWord,
  parseMetaTemplate,
  renderText,
  slugify,
  splitNumbers,
  varsOf,
  waParam,
  type CampaignParams,
} from '../src/campaign-templates.ts';

const META_RAW = {
  name: 'aci_scholarship_alert',
  language: 'en',
  category: 'MARKETING',
  status: 'APPROVED',
  components: [
    { type: 'HEADER', format: 'TEXT', text: 'New scholarships for {{1}}' },
    { type: 'BODY', text: 'Hi {{1}}, {{2}} seats are open for {{1}} athletes.' },
    { type: 'FOOTER', text: 'Alumni Connect India Private Limited' },
    {
      type: 'BUTTONS',
      buttons: [
        { type: 'URL', text: 'See scholarships', url: 'https://interested.alumniindia.com/{{1}}' },
        { type: 'URL', text: 'Website', url: 'https://interested.alumniindia.com/' },
        { type: 'QUICK_REPLY', text: 'Stop promotions' },
      ],
    },
  ],
};

const params: CampaignParams = {
  header: { kind: 'text', value: { kind: 'field', field: 'sport', fallback: 'athletes' } },
  body: [
    { kind: 'field', field: 'firstName', fallback: 'Athlete' },
    { kind: 'fixed', text: '34' },
  ],
  buttons: [{ index: 0, value: 'scholarships?sport=athletics', utm: true }],
};

describe('parseMetaTemplate', () => {
  it('reads header, body variables (each once, in order), footer and buttons', () => {
    const t = parseMetaTemplate(META_RAW);
    assert.equal(t.header?.format, 'TEXT');
    assert.deepEqual(t.header?.params, ['1']);
    assert.deepEqual(t.bodyParams, ['1', '2']);
    assert.equal(t.footer, 'Alumni Connect India Private Limited');
    assert.deepEqual(
      t.buttons.map((b) => [b.index, b.type, b.dynamic]),
      [
        [0, 'URL', true],
        [1, 'URL', false],
        [2, 'QUICK_REPLY', false],
      ],
    );
  });

  it('marks every dynamic URL button, not just alternating ones', () => {
    const t = parseMetaTemplate({
      ...META_RAW,
      components: [{ type: 'BODY', text: 'x' }, { type: 'BUTTONS', buttons: [1, 2, 3].map((i) => ({ type: 'URL', text: `b${i}`, url: `https://x.in/{{1}}` })) }],
    });
    assert.deepEqual(t.buttons.map((b) => b.dynamic), [true, true, true]);
  });

  it('reads named parameters', () => {
    assert.deepEqual(varsOf('Hi {{first_name}}, {{ sport }} and {{first_name}}'), ['first_name', 'sport']);
    const t = parseMetaTemplate({ ...META_RAW, parameter_format: 'NAMED', components: [{ type: 'BODY', text: 'Hi {{first_name}}' }] });
    assert.equal(t.paramFormat, 'NAMED');
    const c = buildComponents(t, { body: [{ kind: 'fixed', text: 'Riya' }], buttons: [] }, { phone: '+919876543210' }, 's') as any[];
    assert.deepEqual(c[0].parameters[0], { type: 'text', parameter_name: 'first_name', text: 'Riya' });
  });
});

describe('checkParams', () => {
  const t = parseMetaTemplate(META_RAW);
  it('accepts a fully filled campaign', () => assert.deepEqual(checkParams(t, params), []));
  it('needs every body variable, the header variable and fallbacks', () => {
    const errs = checkParams(t, { body: [{ kind: 'field', field: 'firstName', fallback: '' }], buttons: [] });
    assert.ok(errs.some((e) => e.includes('2 variable(s); 1 filled')));
    assert.ok(errs.some((e) => e.includes('fallback')));
    assert.ok(errs.some((e) => e.includes('header variable')));
  });
  it('needs an https link for a media header', () => {
    const img = parseMetaTemplate({ ...META_RAW, components: [{ type: 'HEADER', format: 'IMAGE' }, { type: 'BODY', text: 'Hello' }] });
    assert.equal(checkParams(img, { body: [], buttons: [] }).length, 1);
    assert.equal(checkParams(img, { header: { kind: 'media', link: 'http://x.in/a.jpg' }, body: [], buttons: [] }).length, 1);
    assert.deepEqual(checkParams(img, { header: { kind: 'media', link: 'https://x.in/a.jpg' }, body: [], buttons: [] }), []);
  });
});

describe('buildComponents', () => {
  const t = parseMetaTemplate(META_RAW);
  it('fills per recipient, falls back when a field is missing, and tags the link with UTM', () => {
    const c = buildComponents(t, params, { phone: '+919876543210', firstName: 'Riya', sport: 'Badminton' }, 'scholarship-week-ab12') as any[];
    assert.deepEqual(c[0], { type: 'header', parameters: [{ type: 'text', text: 'Badminton' }] });
    assert.deepEqual(c[1].parameters, [
      { type: 'text', text: 'Riya' },
      { type: 'text', text: '34' },
    ]);
    assert.deepEqual(c[2], {
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: 'scholarships?sport=athletics&utm_source=whatsapp&utm_medium=broadcast&utm_campaign=wa-scholarship-week-ab12' }],
    });
    assert.equal(c.length, 3, 'static and quick-reply buttons need no parameters');
    const anon = buildComponents(t, params, { phone: '+919876543210' }, 's') as any[];
    assert.equal(anon[0].parameters[0].text, 'athletes');
    assert.equal(anon[1].parameters[0].text, 'Athlete');
  });

  it('builds media headers and copy-code buttons', () => {
    const t2 = parseMetaTemplate({
      ...META_RAW,
      components: [{ type: 'HEADER', format: 'IMAGE' }, { type: 'BODY', text: 'Hi' }, { type: 'BUTTONS', buttons: [{ type: 'COPY_CODE', example: 'X' }] }],
    });
    const c = buildComponents(t2, { header: { kind: 'media', link: 'https://x.in/a.jpg' }, body: [], buttons: [{ index: 0, value: ' ACI500 ', utm: false }] }, { phone: '+91' }, 's') as any[];
    assert.deepEqual(c[0], { type: 'header', parameters: [{ type: 'image', image: { link: 'https://x.in/a.jpg' } }] });
    assert.deepEqual(c[1], { type: 'button', sub_type: 'copy_code', index: '0', parameters: [{ type: 'coupon_code', coupon_code: 'ACI500' }] });
  });
});

describe('buttonSuffix', () => {
  it('adds UTM with ? or &, keeps a #fragment last, strips a leading slash', () => {
    assert.equal(buttonSuffix('/scholarships', true, 'x'), 'scholarships?utm_source=whatsapp&utm_medium=broadcast&utm_campaign=wa-x');
    assert.equal(buttonSuffix('s?a=1#top', true, 'x'), 's?a=1&utm_source=whatsapp&utm_medium=broadcast&utm_campaign=wa-x#top');
    assert.equal(buttonSuffix('s?a=1', false, 'x'), 's?a=1');
    assert.equal(buttonSuffix('', true, 'x'), '?utm_source=whatsapp&utm_medium=broadcast&utm_campaign=wa-x');
  });
});

describe('renderText', () => {
  it('shows the message as the recipient reads it', () => {
    const t = parseMetaTemplate(META_RAW);
    const text = renderText(t, params, { phone: '', firstName: 'Riya', sport: 'Badminton' }, 'x');
    assert.ok(text.startsWith('New scholarships for Badminton\n\nHi Riya, 34 seats are open for Riya athletes.'));
    assert.ok(text.includes('[See scholarships] https://interested.alumniindia.com/scholarships?sport=athletics&utm_source=whatsapp'));
    assert.ok(text.includes('[Stop promotions]'));
  });
});

describe('helpers', () => {
  it('slugify', () => {
    assert.equal(slugify('  Scholarship Week: Dec 2026!! '), 'scholarship-week-dec-2026');
    assert.equal(slugify('!!!'), 'campaign');
  });
  it('optWord understands STOP / START replies and the stop-promotions button', () => {
    assert.equal(optWord('STOP'), 'stop');
    assert.equal(optWord(' Stop promotions '), 'stop');
    assert.equal(optWord('unsubscribe.'), 'stop');
    assert.equal(optWord('start'), 'start');
    assert.equal(optWord('please stop calling'), null);
    assert.equal(optWord(undefined), null);
  });
  it('splitNumbers keeps spaced numbers whole', () => {
    assert.deepEqual(splitNumbers('98765 43210, +91 91234 56789\r\n9876543210;123\n\n'), ['98765 43210', '+91 91234 56789', '9876543210', '123']);
    assert.deepEqual(splitNumbers('9876543210 9123456789'), ['9876543210', '9123456789']);
    assert.deepEqual(splitNumbers(undefined), []);
  });
  it('waParam cleans text Meta would reject', () => {
    assert.equal(waParam('a\nb\tc      d'), 'a b c   d');
    assert.equal(waParam(''), '-');
  });
});
