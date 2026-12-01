// Captures app screens from the local web preview at exact device pixel sizes using Chrome DevTools Protocol (no extra deps).
// usage: node capture.js <outDir> <cssWidth> <cssHeight> <scale> <prefix>
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [outDir, W, H, S, prefix] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], process.argv[6]];
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://localhost:8082';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const prof = path.join(outDir, 'chrome-profile');
  const chrome = process.env.NOSPAWN ? { kill() {} } : spawn(CHROME, ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${prof}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let ws;
  for (let i = 0; i < 120; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9334/json/list')).json();
      const page = list.find((t) => t.type === 'page');
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch {}
    await sleep(500);
  }
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

  // Local-only: drop demo universities (slug demo-*) from catalog responses so they never appear in screenshots.
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/v1/catalog/*', requestStage: 'Response' }] });
  const isDemo = (o) => o && typeof o === 'object' && ((o.slug || '').startsWith('demo-') || (o.university && (o.university.slug || '').startsWith('demo-')));
  const strip = (v) => (Array.isArray(v) ? v.filter((x) => !isDemo(x)).map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strip(x)])) : v);
  ws.addEventListener('message', async (e) => {
    const m = JSON.parse(e.data);
    if (m.method !== 'Fetch.requestPaused') return;
    const { requestId, responseStatusCode, responseHeaders } = m.params;
    try {
      const body = await send('Fetch.getResponseBody', { requestId });
      let txt = body.result.base64Encoded ? Buffer.from(body.result.body, 'base64').toString('utf8') : body.result.body;
      let json = JSON.parse(txt);
      json = strip(json);
      if (m.params.request.url.includes('/catalog/stats')) Object.assign(json, { universities: 1, openPrograms: 3, seatsLeft: 34, availableValueInr: 130500000 });
      if (json && json.items && typeof json.total === 'number') json.total = json.items.length;
      txt = JSON.stringify(json);
      await send('Fetch.fulfillRequest', { requestId, responseCode: responseStatusCode || 200, responseHeaders: (responseHeaders || []).filter((h) => !/content-length|content-encoding/i.test(h.name)), body: Buffer.from(txt).toString('base64') });
    } catch {
      await send('Fetch.continueRequest', { requestId });
    }
  });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: S, mobile: true });
  await send('Page.enable');
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(4000);
  await evalJs("localStorage.setItem('aci.onboarded.v1','1'); 'ok'");
  const shoot = async (name) => {
    await sleep(2500);
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(outDir, `${prefix}-${name}.png`), Buffer.from(r.result.data, 'base64'));
    console.log('shot', name);
  };
  const tab = (label) => evalJs(`(async()=>{const t=[...document.querySelectorAll('[role=tab]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)}&&e.getBoundingClientRect().height>0); if(t){t.click(); await new Promise(r=>setTimeout(r,2500));} return !!t})()`);

  await send('Page.navigate', { url: BASE + '/' });
  await sleep(9000);
  await shoot('1-home');
  await tab('Scholarships');
  await shoot('2-scholarships');
  await send('Page.navigate', { url: BASE + '/programme/1ff78265-1b19-44f2-aa7e-2228389da3df' });
  await sleep(7000);
  await shoot('3-scholarship');
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(7000);
  await tab('Universities');
  await shoot('4-universities');
  await send('Page.navigate', { url: BASE + '/university/lpu-jalandhar' });
  await sleep(7000);
  await shoot('5-university');
  ws.close();
  chrome.kill();
})();
