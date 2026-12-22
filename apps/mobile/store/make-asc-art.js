// Builds the App Store product-page header (3840x1646) and search-results image (1920x1280) from the icon and screenshots.
// Run from apps/mobile: node store/make-asc-art.js
const sharp = require('sharp');
const path = require('path');
const dir = __dirname;

async function phone(file, h) {
  const w = Math.round((h * 1206) / 2622);
  const r = Math.round(w * 0.12);
  const mask = Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" ry="${r}"/></svg>`);
  const shot = await sharp(path.join(dir, file)).resize(w, h).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const pad = Math.round(w * 0.035);
  const frame = Buffer.from(`<svg width="${w + pad * 2}" height="${h + pad * 2}"><rect width="${w + pad * 2}" height="${h + pad * 2}" rx="${r + pad}" fill="#121110"/></svg>`);
  return sharp(frame).composite([{ input: shot, left: pad, top: pad }]).png().toBuffer();
}

async function make(out, W, H, { title, sub, phoneH, phones, textX, iconSize, fs }) {
  const bg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#121110"/><stop offset="0.5" stop-color="#5a1216"/><stop offset="1" stop-color="#d0262e"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
    <circle cx="${W * 0.78}" cy="${H * 0.1}" r="${H * 0.55}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="${H * 0.06}"/>
    <circle cx="${W * 0.95}" cy="${H * 0.95}" r="${H * 0.35}" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="${H * 0.05}"/>
    <text x="${textX}" y="${H * 0.5}" font-family="Arial Black, Arial, Helvetica, sans-serif" font-weight="900" font-size="${H * fs}" fill="#fffdf8">${title[0]}</text>
    <text x="${textX}" y="${H * 0.5 + H * fs * 1.15}" font-family="Arial Black, Arial, Helvetica, sans-serif" font-weight="900" font-size="${H * fs}" fill="#f4c65a">${title[1]}</text>
    <text x="${textX}" y="${H * 0.5 + H * fs * 2.1}" font-family="Arial, Helvetica, sans-serif" font-size="${H * 0.042}" fill="rgba(255,253,248,0.85)">${sub}</text>
  </svg>`);
  const icon = await sharp(path.join(dir, 'play-icon-512.png')).resize(iconSize, iconSize).png().toBuffer();
  const iconMask = Buffer.from(`<svg width="${iconSize}" height="${iconSize}"><rect width="${iconSize}" height="${iconSize}" rx="${iconSize * 0.22}"/></svg>`);
  const iconR = await sharp(icon).composite([{ input: iconMask, blend: 'dest-in' }]).png().toBuffer();
  const layers = [{ input: iconR, left: textX, top: Math.round(H * 0.5 - H * fs - iconSize - H * 0.06) }];
  for (const p of phones) {
    const buf = await phone(p.file, phoneH);
    layers.push({ input: buf, left: p.x, top: p.y });
  }
  await sharp(bg).composite(layers).jpeg({ quality: 90 }).toFile(path.join(dir, out));
  console.log('wrote', out);
}

(async () => {
  // Header: wide banner, text left, three phones right.
  await make('asc-header-3840x1646.jpg', 3840, 1646, {
    title: ['YOUR SPORT CAN', 'PAY FOR YOUR DEGREE'],
    sub: 'Find and win sports scholarships at partner universities.',
    phoneH: 1300,
    textX: 260,
    iconSize: 220,
    fs: 0.068,
    phones: [
      { file: 'ios-63-2.png', x: 2080, y: 260 },
      { file: 'ios-63-1.png', x: 2700, y: 140 },
      { file: 'ios-63-4.png', x: 3320, y: 300 },
    ],
  });
  // Search results: 3:2, text left, two phones right.
  await make('asc-search-1920x1280.jpg', 1920, 1280, {
    title: ['SPORTS', 'SCHOLARSHIPS'],
    sub: 'Apply to partner universities from your phone.',
    phoneH: 1000,
    textX: 110,
    iconSize: 150,
    fs: 0.066,
    phones: [
      { file: 'ios-63-1.png', x: 1000, y: 150 },
      { file: 'ios-63-2.png', x: 1430, y: 230 },
    ],
  });
})();
