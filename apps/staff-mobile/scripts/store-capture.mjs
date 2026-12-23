#!/usr/bin/env node
// Walks through the staff or university app's local web preview in headless Chrome and saves raw store screenshots.
// Needs the local stack, scripts/web-dev-proxy.mjs, the app's preview, and scripts/seed-store-sample.mjs (invented people only).
// Usage: node apps/staff-mobile/scripts/store-capture.mjs <university|staff> <outDir>
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadRootEnv } from '../../../scripts/lib.mjs';
import { sleep } from '../../../scripts/api-client.mjs';

const [app, out] = process.argv.slice(2);
const uni = app === 'university';
const env = { ...loadRootEnv(), ...process.env };
const BASE = `http://localhost:${uni ? 8084 : 8083}`;
const PORT = uni ? 9341 : 9342;
mkdirSync(out, { recursive: true });
const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'store-'))}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const problems = [];
try {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    page = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
    if (!page) await sleep(300);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  let codeRequest;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) return waiting.get(m.id)?.(m.result);
    if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Network.responseReceived' && m.params.type !== 'Preflight' && m.params.response.url.endsWith('/auth/otp/request')) codeRequest = m.params.requestId;
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) problems.push(`${m.params.response.status} ${m.params.response.url}`);
  };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  const text = () => js('document.body.innerText');
  const until = async (what, seconds = 20) => {
    for (let i = 0; i < seconds * 4; i++) {
      if ((await text())?.includes(what)) return sleep(700);
      await sleep(250);
    }
    throw new Error(`"${what}" did not appear. On screen: ${(await text())?.slice(0, 500)}`);
  };
  // The deepest visible element with this text, on top of everything else
  const click = async (label) => {
    const at = await js(`(()=>{const v=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&e.textContent.trim()===${JSON.stringify(label)});for(const e of v.reverse()){e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;const h=document.elementFromPoint(x,y);if(b.width&&h&&(h===e||h.contains(e)||e.contains(h)))return {x,y}}return null})()`);
    if (!at) throw new Error(`nothing to press called "${label}". On screen: ${(await text())?.slice(0, 500)}`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    await sleep(900);
  };
  const type = async (label, value) => {
    const found = await js(`(()=>{const e=[...document.querySelectorAll('input,textarea')].find(e=>(e.getAttribute('aria-label')===${JSON.stringify(label)}||e.placeholder===${JSON.stringify(label)})&&e.getBoundingClientRect().width);if(!e)return false;e.focus();e.select();return true})()`);
    if (!found) throw new Error(`no field "${label}"`);
    await send('Input.insertText', { text: value });
  };
  const shoot = async (name) => {
    await js("document.activeElement?.blur(); [...document.querySelectorAll('*')].forEach(e=>{if(e.scrollTop)e.scrollTop=0})");
    await sleep(900);
    writeFileSync(path.join(out, `${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    console.log(`shot ${name}`);
  };
  const no = async (...words) => { const t = await text(); for (const w of words) if (t.toLowerCase().includes(w)) problems.push(`"${w}" is on screen: ${t.slice(0, 120)}`); };
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Network.enable')]);
  await send('Emulation.setDeviceMetricsOverride', { width: 440, height: 956, deviceScaleFactor: 3, mobile: true });
  await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 14 } });
  await send('Page.navigate', { url: BASE });
  await until('Send code', 60);
  if (uni) {
    await type('98765 43210', env.AUTH_REVIEW_UNIVERSITY_PHONE);
    await click('Send code');
    await sleep(1500);
    if ((await text()).includes('Please wait')) { await sleep(31_000); await click('Send code'); await sleep(1500); }
    await send('Input.insertText', { text: env.AUTH_REVIEW_UNIVERSITY_CODE });
    await until('Waiting for you');
    await shoot('1-home');
    await click('Applications');
    await until('Asha Sample');
    await shoot('2-applications');
    await click('Asha Sample');
    await until('Approve');
    await no('admin fee', '6%', '+9194');
    await shoot('3-application');
    await js('history.back()');
    await until('Meera Sample');
    await click('Students');
    await until('Kabir Sample');
    await shoot('4-students');
    await click('Kabir Sample');
    await until('Together per year');
    await no('admin fee', 'agency');
    await shoot('5-student');
    await js('history.back()');
    await sleep(900);
    await click('More');
    await until('Signed papers');
    await no('seats and agreements');
    await shoot('6-more');
    await click('Scholarships');
    await until('Half-fee sports scholarship');
    await shoot('7-scholarships');
    if (process.env.CREATE) {
      await click("New scholarship");
      await until('How much of the tuition is covered');
      await no('admin fee', 'seats come from');
      await shoot('8-new-scholarship');
      await type('Half-Fee Athletic Scholarship', 'Sports excellence scholarship');
      await type('2027-28', '2027-28');
      await type('Seats', '4');
      await type('Full tuition per year', '100000');
      await click('Another share');
      await type('Share of the tuition, in percent', '75');
      await until('₹75,000');
      await click('Full');
      await until('₹1,00,000');
      await click('Save as draft');
      await until('Not public yet');
      await no('admin fee', 'allocation');
      await click('Send for approval');
      await until('Waiting for approval');
      console.log('made a scholarship and sent it for approval');
    }
  } else {
    // The staff code is the one the API returns locally (AUTH_DEV_ECHO_OTP)
    await type('98765 43210', env.SEED_SUPER_ADMIN_PHONE);
    await click('Send code');
    await sleep(1500);
    if ((await text()).includes('Please wait')) { await sleep(31_000); await click('Send code'); await sleep(1500); }
    await send('Input.insertText', { text: JSON.parse((await send('Network.getResponseBody', { requestId: codeRequest })).body).devCode });
    await until('Needs attention');
    await click('More');
    await until('Approvals');
    await shoot('1-more');
    await click('Universities and scholarships');
    await until('New university');
    await type('Search', 'Sample Sports');
    await sleep(1500);
    await until('Sample Sports University');
    await click('Sample Sports University');
    await until('Add a scholarship');
    await no('seats per year', 'agreement');
    await shoot('2-university');
    await js('history.back()');
    await until('New university');
    await click('Scholarships');
    await until('New scholarship');
    await type('Search', 'Sports excellence');
    await sleep(1500);
    await until('Waits for approval');
    await click('Sports excellence scholarship');
    await until('Waiting for approval');
    await no('allocation');
    await shoot('3-approval');
    await click('Publish');
    await until('Publish now');
    await no('allocation');
    await click('Publish now');
    await until('Public');
    if ((await text()).includes('Waiting for approval')) problems.push('it was not published');
    console.log('published without a seat allocation');
  }
  ws.close();
} finally {
  chrome.kill();
}
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'no errors on any screen');
if (problems.length) process.exitCode = 1;
