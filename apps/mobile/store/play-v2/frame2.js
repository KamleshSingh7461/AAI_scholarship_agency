// Premium store screenshots: kicker + bold headline, large tilted phone bleeding off the bottom, studio light, shadow,
// and a floating callout card. usage: node frame2.js <android|ios> <outPrefix> <W> <H>
const sharp = require(require.resolve('sharp', { paths: ['C:/Users/kamle/OneDrive/Desktop/AAI_scholarship_agency/.claude/worktrees/sad-booth-77b01e/node_modules'] }));
const path = require('path');
const [kind, outPrefix, W, H] = [process.argv[2], process.argv[3], +process.argv[4], +process.argv[5]];
const dir = __dirname;
const SLIDES = [
  { shot: '1-home', kicker: 'SPORTS SCHOLARSHIPS', l1: 'Your sport can', l2: 'pay for your degree', chip: ['₹97 L', 'in scholarships on offer'], side: 'right', tilt: -4, word: 'SCHOLARSHIP' },
  { shot: '2-scholarships', kicker: 'DISCOVER', l1: 'Find the right', l2: 'scholarship, fast', chip: ['30 sports', 'filter in one tap'], side: 'left', tilt: 4, word: 'SPORT' },
  { shot: '3-scholarship', kicker: 'NO SURPRISES', l1: 'See exactly', l2: 'what you get', chip: ['Free to apply', 'pay only if approved'], side: 'right', tilt: -4, word: 'VALUE' },
  { shot: '4-universities', kicker: 'PARTNERS', l1: 'Top universities,', l2: 'one place', chip: ['Verified', 'partner universities'], side: 'left', tilt: 4, word: 'CAMPUS' },
  { shot: '5-university', kicker: 'APPLY', l1: 'Apply in minutes,', l2: 'from your phone', chip: ['One-time code', 'no passwords'], side: 'right', tilt: -4, word: 'APPLY' },
];
const esc = (t) => t.replace(/&/g, '&amp;');
async function headLayer(s) {
  const kfs = Math.round(W * 0.024), fs1 = Math.round(W * 0.076), top = Math.round(H * 0.07);
  return Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <rect x="${W * 0.08}" y="${top}" width="${W * 0.06}" height="${H * 0.003}" fill="#f4c65a"/>
    <text x="${W * 0.16}" y="${top + kfs * 0.45}" font-family="Arial, sans-serif" font-weight="700" font-size="${kfs}" letter-spacing="${kfs * 0.25}" fill="#f4c65a">${esc(s.kicker)}</text>
    <text x="${W * 0.08}" y="${top + fs1 * 1.55}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fs1}" fill="#fffdf8" letter-spacing="-1">${esc(s.l1)}</text>
    <text x="${W * 0.08}" y="${top + fs1 * 2.7}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fs1}" fill="#f4c65a" letter-spacing="-1">${esc(s.l2)}</text>
  </svg>`);
}

async function phoneImage(shotFile, screenW, screenH) {
  const meta = await sharp(shotFile).metadata();
  const bez = Math.round(screenW * 0.028);
  const fw = screenW + bez * 2, fh = screenH + bez * 2;
  const rOuter = kind === 'ios' ? Math.round(fw * 0.14) : kind === 'duo' ? Math.round(fw * 0.055) : Math.round(fw * 0.08);
  const rInner = rOuter - bez;
  const sbH = Math.round(screenH * (kind === 'duo' ? 0.03 : 0.035));
  const px = await sharp(shotFile).extract({ left: Math.round(meta.width / 2), top: 4, width: 1, height: 1 }).raw().toBuffer();
  const ink = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2] < 150 ? '#ffffff' : '#121110';
  const fsb = Math.round(sbH * 0.5);
  const sb = Buffer.from(`<svg width="${screenW}" height="${sbH}" xmlns="http://www.w3.org/2000/svg"><rect width="${screenW}" height="${sbH}" fill="rgb(${px[0]},${px[1]},${px[2]})"/>
    <text x="${kind === 'ios' ? screenW * 0.13 : screenW * 0.05}" y="${sbH * 0.7}" font-family="Arial, sans-serif" font-weight="700" font-size="${fsb}" fill="${ink}">9:41</text>
    <g fill="${ink}"><rect x="${screenW * 0.8}" y="${sbH * 0.38}" width="${fsb * 0.25}" height="${fsb * 0.5}" rx="1"/><rect x="${screenW * 0.8 + fsb * 0.35}" y="${sbH * 0.3}" width="${fsb * 0.25}" height="${fsb * 0.6}" rx="1"/><rect x="${screenW * 0.8 + fsb * 0.7}" y="${sbH * 0.22}" width="${fsb * 0.25}" height="${fsb * 0.7}" rx="1"/>
    <rect x="${screenW * 0.875}" y="${sbH * 0.28}" width="${fsb * 1.6}" height="${fsb * 0.76}" rx="${fsb * 0.2}" fill="none" stroke="${ink}" stroke-width="2"/><rect x="${screenW * 0.875 + 3}" y="${sbH * 0.28 + 3}" width="${fsb * 1.6 - 6}" height="${fsb * 0.76 - 6}" rx="${fsb * 0.12}"/></g></svg>`);
  const body = await sharp(shotFile).resize(screenW, screenH - sbH, { fit: 'fill' }).png().toBuffer();
  const raw = await sharp({ create: { width: screenW, height: screenH, channels: 4, background: '#fffdf8' } }).composite([{ input: sb, top: 0, left: 0 }, { input: body, top: sbH, left: 0 }]).png().toBuffer();
  const mask = Buffer.from(`<svg width="${screenW}" height="${screenH}"><rect width="${screenW}" height="${screenH}" rx="${rInner}"/></svg>`);
  const screen = await sharp(raw).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const cam = kind === 'duo'
    ? `<circle cx="${fw * 0.75}" cy="${bez + sbH * 0.5}" r="${sbH * 0.3}" fill="#000"/><rect x="${fw / 2 - 1.5}" y="${bez}" width="3" height="${screenH}" fill="rgba(0,0,0,0.07)"/>`
    : kind === 'ios'
    ? `<rect x="${fw / 2 - screenW * 0.15}" y="${bez + screenH * 0.009}" width="${screenW * 0.3}" height="${screenW * 0.08}" rx="${screenW * 0.04}" fill="#000"/>`
    : `<circle cx="${fw / 2}" cy="${bez + sbH * 0.5}" r="${sbH * 0.32}" fill="#000"/>`;
  const frame = Buffer.from(`<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${fw}" height="${fh}" rx="${rOuter}" fill="#151413"/>
    <rect x="2" y="2" width="${fw - 4}" height="${fh - 4}" rx="${rOuter - 2}" fill="none" stroke="#4a4744" stroke-width="4"/></svg>`);
  const camL = Buffer.from(`<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg">${cam}</svg>`);
  return { buf: await sharp(frame).composite([{ input: screen, left: bez, top: bez }, { input: camL, left: 0, top: 0 }]).png().toBuffer(), fw, fh, rOuter };
}

(async () => {
  for (const [i, s] of SLIDES.entries()) {
    const shotFile = path.join(dir, `${kind}-${s.shot}.png`);
    const meta = await sharp(shotFile).metadata();
    const screenW = Math.round(W * 0.74);
    const screenH = Math.round(screenW * (meta.height / meta.width));
    const ph = await phoneImage(shotFile, screenW, screenH);
    // shadow + tilt
    const pad = 120;
    const shadow = Buffer.from(`<svg width="${ph.fw + pad * 2}" height="${ph.fh + pad * 2}" xmlns="http://www.w3.org/2000/svg"><rect x="${pad + 20}" y="${pad + 40}" width="${ph.fw - 40}" height="${ph.fh}" rx="${ph.rOuter}" fill="rgba(0,0,0,0.45)"/></svg>`);
    const shadowBlur = await sharp(shadow).blur(40).png().toBuffer();
    const withShadow = await sharp(shadowBlur).composite([{ input: ph.buf, left: pad, top: pad }]).png().toBuffer();
    const tilted = await sharp(withShadow).rotate(s.tilt, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    const tMeta = await sharp(tilted).metadata();

    const kfs = Math.round(W * 0.024), fs1 = Math.round(W * 0.076);
    const top = Math.round(H * 0.07);
    const bg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="glow" cx="${s.side === 'right' ? 0.85 : 0.15}" cy="0.55" r="0.75"><stop offset="0" stop-color="#c42a33"/><stop offset="1" stop-color="#7a141b"/></radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#glow)"/>
      ${Array.from({ length: 7 }, (_, k) => `<line x1="${-200 + k * 260}" y1="${H}" x2="${400 + k * 260}" y2="${H * 0.25}" stroke="rgba(255,253,248,0.045)" stroke-width="2"/>`).join('')}
      <rect x="${W * 0.08}" y="${top}" width="${W * 0.06}" height="${H * 0.003}" fill="#f4c65a"/>
      <text x="${W * 0.08 + W * 0.08}" y="${top + kfs * 0.45}" font-family="Arial, sans-serif" font-weight="700" font-size="${kfs}" letter-spacing="${kfs * 0.25}" fill="#f4c65a">${esc(s.kicker)}</text>
      <text x="${W * 0.08}" y="${top + fs1 * 1.55}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fs1}" fill="#fffdf8" letter-spacing="-1">${esc(s.l1)}</text>
      <text x="${W * 0.08}" y="${top + fs1 * 2.7}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fs1}" fill="#f4c65a" letter-spacing="-1">${esc(s.l2)}</text>
    </svg>`);
    // callout chip
    const cw = Math.round(W * 0.46), chH = Math.round(W * 0.133), cfs1 = Math.round(W * 0.039), cfs2 = Math.round(W * 0.0222);
    const chip = Buffer.from(`<svg width="${cw + 40}" height="${chH + 50}" xmlns="http://www.w3.org/2000/svg">
      <defs><filter id="s" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity="0.3"/></filter></defs>
      <rect x="20" y="10" width="${cw}" height="${chH}" rx="${chH * 0.28}" fill="#fffdf8" filter="url(#s)"/>
      <circle cx="${20 + chH * 0.5}" cy="${10 + chH * 0.5}" r="${chH * 0.27}" fill="#e3f4e8"/>
      <path d="M${20 + chH * 0.37} ${10 + chH * 0.5} l${chH * 0.1} ${chH * 0.1} l${chH * 0.18} -${chH * 0.2}" stroke="#16913c" stroke-width="${chH * 0.06}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="${20 + chH * 0.95}" y="${10 + chH * 0.47}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${cfs1}" fill="#121110">${esc(s.chip[0])}</text>
      <text x="${20 + chH * 0.95}" y="${10 + chH * 0.78}" font-family="Arial, sans-serif" font-size="${cfs2}" fill="#6b6356">${esc(s.chip[1])}</text>
    </svg>`);
    const phoneTop = Math.round(H * 0.25);
    const phoneLeft = Math.round((W - tMeta.width) / 2);
    const chipTop = Math.round(H * 0.55);
    const chipLeft = s.side === 'right' ? W - cw - 40 - Math.round(W * 0.03) : Math.round(W * 0.0);
    const out = path.join(dir, `${outPrefix}-${i + 1}.png`);
    // ---- photo duotone base + giant outlined word + gold arc + spotlight
    const photo = await sharp(path.join(dir, 'bgphoto.jpg')).resize(W, H, { fit: 'cover' }).blur(18).grayscale().modulate({ brightness: 0.9 }).png().toBuffer();
    const tint = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><rect width="${W}" height="${H}" fill="#b3212b"/></svg>`);
    const duo = await sharp(photo).composite([{ input: tint, blend: 'multiply' }]).png().toBuffer();
    const deco = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="spot" cx="${s.side === 'right' ? 0.62 : 0.38}" cy="0.62" r="0.5"><stop offset="0" stop-color="#ffd9b0" stop-opacity="0.35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
        <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a0a0e" stop-opacity="0.55"/><stop offset="0.35" stop-color="#3a0a0e" stop-opacity="0"/></linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#shade)"/>
      <text x="${W * 0.5}" y="${H * 0.33}" text-anchor="middle" transform="rotate(-8 ${W * 0.5} ${H * 0.33})" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${H * 0.13}" fill="rgba(255,253,248,0.05)" stroke="rgba(255,253,248,0.28)" stroke-width="3" letter-spacing="-3">${s.word}</text>
      <circle cx="${s.side === 'right' ? W * 0.62 : W * 0.38}" cy="${H * 0.66}" r="${W * 0.46}" fill="url(#spot)"/>
      <circle cx="${s.side === 'right' ? W * 0.62 : W * 0.38}" cy="${H * 0.66}" r="${W * 0.5}" fill="none" stroke="rgba(244,198,90,0.8)" stroke-width="7" stroke-dasharray="${W * 1.1} ${W * 3}"/>
      <circle cx="${s.side === 'right' ? W * 0.62 : W * 0.38}" cy="${H * 0.66}" r="${W * 0.58}" fill="none" stroke="rgba(255,253,248,0.12)" stroke-width="2"/>
    </svg>`);
    const head = await sharp(bg).png().toBuffer();
    const base = await sharp(duo).composite([{ input: deco }, { input: await headLayer(s), top: 0, left: 0 }]).png().toBuffer();
    const comp = await sharp(base).composite([
      { input: await sharp(tilted).extract({ left: Math.max(0, -phoneLeft), top: 0, width: Math.min(tMeta.width - Math.max(0, -phoneLeft), W - Math.max(0, phoneLeft)), height: Math.min(tMeta.height, H - phoneTop) }).png().toBuffer(), left: Math.max(0, phoneLeft), top: phoneTop },
      { input: chip, left: Math.max(0, chipLeft), top: chipTop },
    ]).png().toBuffer();
    await sharp(comp).png().toFile(out);
    console.log('made', out);
  }
})();
