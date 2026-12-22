// App Store header (3840x1646) and search-results (1920x1280) images in the poster style,
// using authentic Titanium iPhone 16 Pro frames, iOS status bars, and zero pricing/free claims.
// usage: node banner.js [rawDir]
const path = require('path');
const { sharp, esc, buildIosPhone, addDropShadow, duotoneBackdrop } = require('./ios-art');

const dir = __dirname;
const rawDir = process.argv[2] ? path.resolve(process.argv[2]) : dir;

async function clipTo(buf, left, top, W, H) {
  const m = await sharp(buf).metadata();
  const sl = Math.max(0, -left);
  const st = Math.max(0, -top);
  const dl = Math.max(0, left);
  const dt = Math.max(0, top);
  const w = Math.min(m.width - sl, W - dl);
  const h = Math.min(m.height - st, H - dt);
  return {
    input: await sharp(buf).extract({ left: sl, top: st, width: w, height: h }).png().toBuffer(),
    left: dl,
    top: dt,
  };
}

async function make(out, W, H, { word, kicker, l1, l2, sub, textX = 0.06, textY = 0.25, titleSize = 96, subWidth = 1, phones }) {
  const duo = await duotoneBackdrop(W, H);
  const k = H / 1280;
  const tx = W * textX;
  const ty = H * textY;
  const tfs = titleSize * k;
  const deco = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a070a" stop-opacity="0.78"/><stop offset="0.55" stop-color="#2a070a" stop-opacity="0.12"/><stop offset="1" stop-color="#2a070a" stop-opacity="0"/></linearGradient>
      <radialGradient id="spot" cx="0.74" cy="0.6" r="0.45"><stop offset="0" stop-color="#ffd9b0" stop-opacity="0.35"/><stop offset="1" stop-color="#ffd9b0" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#l)"/>
    <rect width="${W}" height="${H}" fill="url(#spot)"/>
    <text x="${W * 0.72}" y="${H * 0.62}" text-anchor="middle" transform="rotate(-8 ${W * 0.72} ${H * 0.62})" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${H * 0.34}" fill="rgba(255,253,248,0.04)" stroke="rgba(255,253,248,0.22)" stroke-width="${4 * k}" letter-spacing="-6">${esc(word)}</text>
    <circle cx="${W * 0.72}" cy="${H * 0.62}" r="${H * 0.62}" fill="none" stroke="rgba(244,198,90,0.7)" stroke-width="${7 * k}" stroke-dasharray="${H * 1.2} ${H * 4}"/>
    <rect x="${tx}" y="${ty}" width="${60 * k}" height="${5 * k}" fill="#f4c65a"/>
    <text x="${tx + 82 * k}" y="${ty + 8 * k}" font-family="-apple-system, 'Segoe UI', Arial, sans-serif" font-weight="700" font-size="${23 * k * subWidth}" letter-spacing="${5 * k}" fill="#f4c65a">${esc(kicker)}</text>
    <text x="${tx}" y="${ty + tfs * 1.32}" font-family="Arial Black, -apple-system, Arial, sans-serif" font-weight="900" font-size="${tfs}" fill="#fffdf8" letter-spacing="-2">${esc(l1)}</text>
    <text x="${tx}" y="${ty + tfs * 2.45}" font-family="Arial Black, -apple-system, Arial, sans-serif" font-weight="900" font-size="${tfs}" fill="#f4c65a" letter-spacing="-2">${esc(l2)}</text>
    <text x="${tx}" y="${ty + tfs * 2.45 + 68 * k}" font-family="-apple-system, 'Segoe UI', Arial, sans-serif" font-size="${30 * k * subWidth}" fill="rgba(255,253,248,0.88)">${esc(sub)}</text>
  </svg>`);
  const layers = [{ input: deco }];
  for (const p of phones) {
    const shotPath = path.join(rawDir, p.file);
    const ph = await buildIosPhone(shotPath, Math.round(p.w * k));
    const sh = await addDropShadow(ph.buffer, ph.width, ph.height, ph.rOuter);
    const rot = await sharp(sh.buffer).rotate(p.tilt, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    layers.push(await clipTo(rot, Math.round(p.x * (W / 1920)), Math.round(p.y * k), W, H));
  }
  const pngPath = path.join(dir, out);
  await sharp(duo).composite(layers).png().toFile(pngPath);
  const jpgPath = pngPath.replace(/\.png$/, '.jpg');
  await sharp(pngPath).jpeg({ quality: 92 }).toFile(jpgPath);
  console.log('made', out, '&', path.basename(jpgPath));
}

(async () => {
  await make('asc-header-3840x1646.png', 3840, 1646, {
    word: 'SPORT',
    kicker: 'SPORTS SCHOLARSHIPS · INDIA',
    l1: 'Build your',
    l2: 'athlete pass',
    sub: 'Explore sports scholarships at partner universities.',
    textX: 0.145,
    textY: 0.34,
    titleSize: 78,
    subWidth: 0.92,
    phones: [
      { file: '2-scholarships.png', w: 300, x: 960, y: 310, tilt: -7 },
      { file: '4-universities.png', w: 300, x: 1410, y: 270, tilt: 7 },
      { file: '1-home.png', w: 335, x: 1175, y: 165, tilt: 0 },
    ],
  });
  await make('asc-search-1920x1280.png', 1920, 1280, {
    word: 'SPORT',
    kicker: 'SPORTS SCHOLARSHIPS · INDIA',
    l1: 'Sports',
    l2: 'scholarships',
    sub: 'Browse awards and apply from your phone.',
    textX: 0.085,
    textY: 0.27,
    titleSize: 90,
    phones: [
      { file: '4-universities.png', w: 335, x: 1265, y: 285, tilt: 6 },
      { file: '1-home.png', w: 375, x: 935, y: 165, tilt: -3 },
    ],
  });
  // WhatsApp Marketing IMAGE header (1.91:1 landscape, all 3 phones + headline safe from bubble crops)
  await make('wa-header-1600x840.png', 1600, 840, {
    word: 'SPORT',
    kicker: 'SPORTS SCHOLARSHIPS · INDIA',
    l1: 'Build your',
    l2: 'athlete pass',
    sub: 'Explore 45+ partner universities for 2027–28.',
    textX: 0.055,
    textY: 0.28,
    titleSize: 102,
    subWidth: 0.96,
    phones: [
      { file: '2-scholarships.png', w: 360, x: 910, y: 295, tilt: -7 },
      { file: '4-universities.png', w: 360, x: 1475, y: 265, tilt: 7 },
      { file: '1-home.png', w: 410, x: 1175, y: 155, tilt: 0 },
    ],
  });
})();
