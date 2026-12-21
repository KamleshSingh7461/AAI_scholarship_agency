// App Store & Play Store screenshots: kicker + headline + full upright Titanium iPhone 16 Pro frame
// with authentic iOS 18 status bar (Dynamic Island, 9:41, 4-bar cellular, Wi-Fi, Apple battery) & Home Indicator.
// usage: node frame2.js <ios|android> <outPrefix> <W> <H> [rawDir]
const path = require('path');
const { sharp, esc, buildIosPhone, addDropShadow, duotoneBackdrop } = require('../ios-art');

const [kind, outPrefix, W, H, rawDirArg] = [
  process.argv[2],
  process.argv[3],
  +process.argv[4],
  +process.argv[5],
  process.argv[6],
];
const dir = __dirname;
const rawDir = rawDirArg ? path.resolve(rawDirArg) : dir;

const SLIDES = [
  {
    shot: '1-home',
    kicker: 'ATHLETE PASS',
    l1: 'Build your',
    l2: 'athlete pass',
    sub: 'Set your sport, level and age in four taps.',
    word: 'ATHLETE',
  },
  {
    shot: '2-scholarships',
    kicker: 'DISCOVER',
    l1: 'Search awards',
    l2: 'by your sport',
    sub: 'Filter open scholarships, seats and deadlines.',
    word: 'SPORT',
  },
  {
    shot: '3-scholarship-top',
    kicker: 'AWARD DETAILS',
    l1: 'See what every',
    l2: 'award covers',
    sub: 'Track value, seats left and closing dates.',
    word: 'AWARD',
  },
  {
    shot: '4-universities',
    kicker: 'PARTNER NETWORK',
    l1: 'Explore verified',
    l2: 'partner campuses',
    sub: 'Browse sports offered across partner universities.',
    word: 'CAMPUS',
  },
  {
    shot: '5-university-ies',
    kicker: 'DIRECT APPLY',
    l1: 'Apply straight to',
    l2: 'partner universities',
    sub: 'Submit one short athlete form from your phone.',
    word: 'APPLY',
  },
];

async function androidPhone(shotFile, screenW, screenH) {
  const meta = await sharp(shotFile).metadata();
  const bez = Math.round(screenW * 0.028);
  const fw = screenW + bez * 2;
  const fh = screenH + bez * 2;
  const rOuter = Math.round(fw * 0.08);
  const rInner = rOuter - bez;
  const sbH = Math.round(screenH * 0.035);
  const px = await sharp(shotFile).extract({ left: Math.round(meta.width / 2), top: 4, width: 1, height: 1 }).raw().toBuffer();
  const ink = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2] < 150 ? '#ffffff' : '#121110';
  const fsb = Math.round(sbH * 0.5);
  const sb = Buffer.from(`<svg width="${screenW}" height="${sbH}" xmlns="http://www.w3.org/2000/svg"><rect width="${screenW}" height="${sbH}" fill="rgb(${px[0]},${px[1]},${px[2]})"/>
    <text x="${screenW * 0.05}" y="${sbH * 0.7}" font-family="Arial, sans-serif" font-weight="700" font-size="${fsb}" fill="${ink}">9:41</text>
    <g fill="${ink}"><rect x="${screenW * 0.8}" y="${sbH * 0.38}" width="${fsb * 0.25}" height="${fsb * 0.5}" rx="1"/><rect x="${screenW * 0.8 + fsb * 0.35}" y="${sbH * 0.3}" width="${fsb * 0.25}" height="${fsb * 0.6}" rx="1"/><rect x="${screenW * 0.8 + fsb * 0.7}" y="${sbH * 0.22}" width="${fsb * 0.25}" height="${fsb * 0.7}" rx="1"/>
    <rect x="${screenW * 0.875}" y="${sbH * 0.28}" width="${fsb * 1.6}" height="${fsb * 0.76}" rx="${fsb * 0.2}" fill="none" stroke="${ink}" stroke-width="2"/><rect x="${screenW * 0.875 + 3}" y="${sbH * 0.28 + 3}" width="${fsb * 1.6 - 6}" height="${fsb * 0.76 - 6}" rx="${fsb * 0.12}"/></g></svg>`);
  const body = await sharp(shotFile).resize(screenW, screenH - sbH, { fit: 'fill' }).png().toBuffer();
  const raw = await sharp({ create: { width: screenW, height: screenH, channels: 4, background: '#fffdf8' } })
    .composite([{ input: sb, top: 0, left: 0 }, { input: body, top: sbH, left: 0 }])
    .png()
    .toBuffer();
  const mask = Buffer.from(`<svg width="${screenW}" height="${screenH}"><rect width="${screenW}" height="${screenH}" rx="${rInner}"/></svg>`);
  const screen = await sharp(raw).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const frame = Buffer.from(`<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${fw}" height="${fh}" rx="${rOuter}" fill="#151413"/>
    <rect x="2" y="2" width="${fw - 4}" height="${fh - 4}" rx="${rOuter - 2}" fill="none" stroke="#4a4744" stroke-width="4"/></svg>`);
  const camL = Buffer.from(`<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg"><circle cx="${fw / 2}" cy="${bez + sbH * 0.5}" r="${sbH * 0.32}" fill="#000"/></svg>`);
  const buf = await sharp(frame).composite([{ input: screen, left: bez, top: bez }, { input: camL, left: 0, top: 0 }]).png().toBuffer();
  return addDropShadow(buf, fw, fh, rOuter);
}

(async () => {
  for (const [i, s] of SLIDES.entries()) {
    const shotFile = path.join(rawDir, rawDirArg ? `${s.shot}.png` : `${kind}-${s.shot}.png`);
    const screenW = Math.round(W * 0.72);

    const kfs = Math.round(W * 0.025);
    const fs1 = Math.round(W * 0.072);
    const subFs = Math.round(W * 0.032);
    const top = Math.round(H * 0.055);

    const duo = await duotoneBackdrop(W, H);
    const deco = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="spot" cx="0.5" cy="0.62" r="0.52"><stop offset="0" stop-color="#ffd9b0" stop-opacity="0.32"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
        <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c0609" stop-opacity="0.72"/><stop offset="0.35" stop-color="#2c0609" stop-opacity="0.18"/><stop offset="1" stop-color="#2c0609" stop-opacity="0.35"/></linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#shade)"/>
      <text x="${W * 0.5}" y="${H * 0.32}" text-anchor="middle" transform="rotate(-7 ${W * 0.5} ${H * 0.32})" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${H * 0.125}" fill="rgba(255,253,248,0.035)" stroke="rgba(255,253,248,0.18)" stroke-width="2.5" letter-spacing="-3">${esc(s.word)}</text>
      <circle cx="${W * 0.5}" cy="${H * 0.62}" r="${W * 0.5}" fill="url(#spot)"/>
      <circle cx="${W * 0.5}" cy="${H * 0.62}" r="${W * 0.56}" fill="none" stroke="rgba(244,198,90,0.65)" stroke-width="${Math.max(4, Math.round(W * 0.005))}" stroke-dasharray="${W * 1.15} ${W * 3}"/>
      <circle cx="${W * 0.5}" cy="${H * 0.62}" r="${W * 0.64}" fill="none" stroke="rgba(255,253,248,0.10)" stroke-width="2"/>
      <rect x="${W * 0.08}" y="${top}" width="${W * 0.055}" height="${Math.max(3, Math.round(H * 0.0025))}" fill="#f4c65a"/>
      <text x="${W * 0.155}" y="${top + kfs * 0.42}" font-family="-apple-system, 'Segoe UI', Arial, sans-serif" font-weight="700" font-size="${kfs}" letter-spacing="${kfs * 0.22}" fill="#f4c65a">${esc(s.kicker)}</text>
      <text x="${W * 0.08}" y="${top + fs1 * 1.48}" font-family="Arial Black, -apple-system, Arial, sans-serif" font-weight="900" font-size="${fs1}" fill="#fffdf8" letter-spacing="-1">${esc(s.l1)}</text>
      <text x="${W * 0.08}" y="${top + fs1 * 2.55}" font-family="Arial Black, -apple-system, Arial, sans-serif" font-weight="900" font-size="${fs1}" fill="#f4c65a" letter-spacing="-1">${esc(s.l2)}</text>
      <text x="${W * 0.08}" y="${top + fs1 * 2.55 + subFs * 1.9}" font-family="-apple-system, 'Segoe UI', Arial, sans-serif" font-weight="500" font-size="${subFs}" fill="rgba(255,253,248,0.88)">${esc(s.sub)}</text>
    </svg>`);

    let shadowed;
    if (kind === 'ios') {
      const ph = await buildIosPhone(shotFile, screenW);
      shadowed = await addDropShadow(ph.buffer, ph.width, ph.height, ph.rOuter);
    } else {
      const meta = await sharp(shotFile).metadata();
      shadowed = await androidPhone(shotFile, screenW, Math.round(screenW * (meta.height / meta.width)));
    }

    const phoneTop = Math.round(H * 0.258 - shadowed.pad);
    const phoneLeft = Math.round((W - shadowed.totalW) / 2);

    // Clip safely to canvas bounds
    const srcLeft = Math.max(0, -phoneLeft);
    const srcTop = Math.max(0, -phoneTop);
    const dstLeft = Math.max(0, phoneLeft);
    const dstTop = Math.max(0, phoneTop);
    const cropW = Math.min(shadowed.totalW - srcLeft, W - dstLeft);
    const cropH = Math.min(shadowed.totalH - srcTop, H - dstTop);
    const clippedPhone = await sharp(shadowed.buffer)
      .extract({ left: srcLeft, top: srcTop, width: cropW, height: cropH })
      .png()
      .toBuffer();

    const out = path.resolve(dir, `${outPrefix}-${i + 1}.png`);
    await sharp(duo)
      .composite([
        { input: deco, top: 0, left: 0 },
        { input: clippedPhone, top: dstTop, left: dstLeft },
      ])
      .png()
      .toFile(out);
    console.log('made', out);
  }
})();
