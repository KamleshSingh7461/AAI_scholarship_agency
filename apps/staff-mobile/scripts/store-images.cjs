// Store images from the raw screenshots of store-capture.mjs: Google Play phone pictures, App Store 6.9" pictures, the
// Play icon and the Play feature graphic. No phone model or price is shown.
// Usage: node apps/staff-mobile/scripts/store-images.cjs <university|staff> <rawDir>
const path = require('node:path');
const { mkdirSync } = require('node:fs');
const sharp = require('sharp');

const [app, raw] = process.argv.slice(2);
const root = path.resolve(__dirname, '../..');
const out = path.join(root, `${app}-mobile`, 'store');
const NAVY = '#13213a';
const APPS = {
  university: {
    title: ['ACI University'],
    line: ['Applications, students and scholarships', 'for partner universities'],
    slides: [
      ['1-home', 'See what needs', 'you today'],
      ['2-applications', 'Every application', 'in one list'],
      ['3-application', 'Approve or reject', 'from your phone'],
      ['7-scholarships', 'Manage your', 'scholarships'],
      ['4-students', 'Follow your', 'students'],
    ],
  },
  staff: {
    title: ['ACI Staff'],
    line: ['For the Alumni Connect India team'],
    slides: [
      ['1-more', 'The day’s work', 'in one place'],
      ['2-university', 'Partner', 'universities'],
      ['3-approval', 'Approve what', 'goes public'],
    ],
  },
}[app];
const svg = (w, h, body) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
const words = (x, y, size, t, fill, weight = 800) => `<text x="${x}" y="${y}" font-family="Archivo, Arial, sans-serif" font-weight="${weight}" font-size="${size}" fill="${fill}">${t}</text>`;

async function slide([shot, a, b], W, H, file) {
  const size = Math.round(W * 0.082);
  const x = Math.round(W * 0.08);
  const y = Math.round(H * 0.045) + size;
  const top = y + Math.round(size * 1.9);
  const w = Math.round(W * 0.84);
  const h = H - top; // The picture runs off the bottom edge
  const full = Math.round((w * 956) / 440);
  const r = Math.round(w * 0.06);
  const picture = await sharp(path.join(raw, `${shot}.png`)).resize(w, full).extract({ left: 0, top: 0, width: w, height: Math.min(h, full) }).png().toBuffer();
  const round = await sharp(picture).composite([{ input: svg(w, Math.min(h, full), `<rect width="${w}" height="${full + r}" rx="${r}"/>`), blend: 'dest-in' }]).png().toBuffer();
  await sharp({ create: { width: W, height: H, channels: 3, background: NAVY } })
    .composite([
      { input: svg(W, H, `${words(x, y, size, a, '#ffffff')}${words(x, y + size * 1.12, size, b, '#ffffff')}<rect x="${x - 6}" y="${top - 6}" width="${w + 12}" height="${H}" rx="${r + 6}" fill="#33435f"/>`), left: 0, top: 0 },
      { input: round, left: x, top },
    ])
    .png()
    .toFile(path.join(out, file));
}

(async () => {
  mkdirSync(out, { recursive: true });
  const icon = path.join(root, `${app}-mobile`, 'assets', 'app-icon.png');
  await Promise.all(APPS.slides.flatMap((s, i) => [slide(s, 1080, 1920, `phone-${i + 1}.png`), slide(s, 1320, 2868, `iphone-6.9-${i + 1}.png`)]));
  await sharp(icon).resize(512, 512).flatten({ background: '#ffffff' }).png().toFile(path.join(out, 'play-icon-512.png'));
  const mark = await sharp(path.join(root, 'staff-mobile/assets/wordmark-white.png')).resize({ width: 330 }).png().toBuffer();
  const body = words(64, 270, 78, APPS.title[0], '#ffffff') + APPS.line.map((l, i) => words(64, 330 + i * 40, 30, l, '#c9d3e3', 500)).join('');
  const shot = await sharp(path.join(raw, `${APPS.slides[app === 'university' ? 1 : 0][0]}.png`)).resize(280).extract({ left: 0, top: 0, width: 280, height: 440 }).png().toBuffer();
  const card = await sharp(shot).composite([{ input: svg(280, 440, '<rect width="280" height="480" rx="20"/>'), blend: 'dest-in' }]).png().toBuffer();
  await sharp({ create: { width: 1024, height: 500, channels: 3, background: NAVY } })
    .composite([{ input: svg(1024, 500, body), left: 0, top: 0 }, { input: mark, left: 64, top: 64 }, { input: card, left: 690, top: 60 }])
    .png()
    .toFile(path.join(out, 'feature-graphic-1024x500.png'));
  console.log(`made ${APPS.slides.length * 2 + 2} images in ${out}`);
})();
