// App Store header (3840x1646) and search-results (1920x1280) images in the poster style, with new-design iPhone screens.
const sharp = require(require.resolve('sharp', { paths: ['C:/Users/kamle/OneDrive/Desktop/AAI_scholarship_agency/.claude/worktrees/sad-booth-77b01e/node_modules'] }));
const path = require('path');
const dir = __dirname;
const esc = (t) => t.replace(/&/g, '&amp;');

async function iphone(file, screenW) {
  const meta = await sharp(path.join(dir, file)).metadata();
  const screenH = Math.round(screenW * (meta.height / meta.width));
  const bez = Math.round(screenW * 0.03);
  const fw = screenW + bez * 2, fh = screenH + bez * 2;
  const rOuter = Math.round(fw * 0.15), rInner = rOuter - bez;
  const sbH = Math.round(screenH * 0.04);
  const px = await sharp(path.join(dir, file)).extract({ left: Math.round(meta.width / 2), top: 4, width: 1, height: 1 }).raw().toBuffer();
  const ink = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2] < 150 ? '#ffffff' : '#121110';
  const fsb = Math.round(sbH * 0.5);
  const sb = Buffer.from(`<svg width="${screenW}" height="${sbH}" xmlns="http://www.w3.org/2000/svg"><rect width="${screenW}" height="${sbH}" fill="rgb(${px[0]},${px[1]},${px[2]})"/>
    <text x="${screenW * 0.13}" y="${sbH * 0.72}" font-family="Arial, sans-serif" font-weight="700" font-size="${fsb}" fill="${ink}">9:41</text>
    <rect x="${screenW * 0.8}" y="${sbH * 0.32}" width="${fsb * 1.6}" height="${fsb * 0.78}" rx="${fsb * 0.22}" fill="${ink}"/></svg>`);
  const body = await sharp(path.join(dir, file)).resize(screenW, screenH - sbH, { fit: 'fill' }).png().toBuffer();
  const raw = await sharp({ create: { width: screenW, height: screenH, channels: 4, background: '#fffdf8' } }).composite([{ input: sb, top: 0, left: 0 }, { input: body, top: sbH, left: 0 }]).png().toBuffer();
  const mask = Buffer.from(`<svg width="${screenW}" height="${screenH}"><rect width="${screenW}" height="${screenH}" rx="${rInner}"/></svg>`);
  const screen = await sharp(raw).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const frame = Buffer.from(`<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg"><rect width="${fw}" height="${fh}" rx="${rOuter}" fill="#151413"/><rect x="3" y="3" width="${fw - 6}" height="${fh - 6}" rx="${rOuter - 3}" fill="none" stroke="#55514d" stroke-width="5"/></svg>`);
  const island = Buffer.from(`<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg"><rect x="${fw / 2 - screenW * 0.15}" y="${bez + sbH * 0.18}" width="${screenW * 0.3}" height="${sbH * 0.68}" rx="${sbH * 0.34}" fill="#000"/></svg>`);
  const phone = await sharp(frame).composite([{ input: screen, left: bez, top: bez }, { input: island, left: 0, top: 0 }]).png().toBuffer();
  const pad = Math.round(fw * 0.25);
  const shadow = await sharp(Buffer.from(`<svg width="${fw + pad * 2}" height="${fh + pad * 2}" xmlns="http://www.w3.org/2000/svg"><rect x="${pad + fw * 0.04}" y="${pad + fh * 0.04}" width="${fw * 0.92}" height="${fh}" rx="${rOuter}" fill="rgba(0,0,0,0.5)"/></svg>`)).blur(Math.max(20, fw * 0.06)).png().toBuffer();
  return sharp(shadow).composite([{ input: phone, left: pad, top: pad }]).png().toBuffer();
}

async function clipTo(buf, left, top, W, H) {
  const m = await sharp(buf).metadata();
  const sl = Math.max(0, -left), st = Math.max(0, -top);
  const w = Math.min(m.width - sl, W - Math.max(0, left)), h = Math.min(m.height - st, H - Math.max(0, top));
  return { input: await sharp(buf).extract({ left: sl, top: st, width: w, height: h }).png().toBuffer(), left: Math.max(0, left), top: Math.max(0, top) };
}

async function make(out, W, H, { word, kicker, l1, l2, sub, phones }) {
  const photo = await sharp(path.join(dir, 'bgphoto.jpg')).resize(W, H, { fit: 'cover' }).blur(Math.round(W / 140)).grayscale().png().toBuffer();
  const tint = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><rect width="${W}" height="${H}" fill="#b3212b"/></svg>`);
  const duo = await sharp(photo).composite([{ input: tint, blend: 'multiply' }]).png().toBuffer();
  const k = H / 1280;
  const deco = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a070a" stop-opacity="0.75"/><stop offset="0.55" stop-color="#2a070a" stop-opacity="0.1"/><stop offset="1" stop-color="#2a070a" stop-opacity="0"/></linearGradient>
      <radialGradient id="spot" cx="0.74" cy="0.6" r="0.45"><stop offset="0" stop-color="#ffd9b0" stop-opacity="0.35"/><stop offset="1" stop-color="#ffd9b0" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#l)"/>
    <rect width="${W}" height="${H}" fill="url(#spot)"/>
    <text x="${W * 0.74}" y="${H * 0.62}" text-anchor="middle" transform="rotate(-8 ${W * 0.74} ${H * 0.62})" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${H * 0.34}" fill="rgba(255,253,248,0.04)" stroke="rgba(255,253,248,0.22)" stroke-width="${4 * k}" letter-spacing="-6">${word}</text>
    <circle cx="${W * 0.74}" cy="${H * 0.62}" r="${H * 0.62}" fill="none" stroke="rgba(244,198,90,0.7)" stroke-width="${7 * k}" stroke-dasharray="${H * 1.2} ${H * 4}"/>
    <rect x="${W * 0.06}" y="${H * 0.25}" width="${70 * k}" height="${5 * k}" fill="#f4c65a"/>
    <text x="${W * 0.06 + 95 * k}" y="${H * 0.25 + 9 * k}" font-family="Arial, sans-serif" font-weight="700" font-size="${26 * k}" letter-spacing="${7 * k}" fill="#f4c65a">${esc(kicker)}</text>
    <text x="${W * 0.06}" y="${H * 0.25 + 130 * k}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${98 * k}" fill="#fffdf8" letter-spacing="-2">${esc(l1)}</text>
    <text x="${W * 0.06}" y="${H * 0.25 + 245 * k}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${98 * k}" fill="#f4c65a" letter-spacing="-2">${esc(l2)}</text>
    <text x="${W * 0.06}" y="${H * 0.25 + 320 * k}" font-family="Arial, sans-serif" font-size="${36 * k}" fill="rgba(255,253,248,0.85)">${esc(sub)}</text>
  </svg>`);
  const layers = [{ input: deco }];
  for (const p of phones) {
    const img = await iphone(p.file, Math.round(p.w * k));
    const rot = await sharp(img).rotate(p.tilt, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    layers.push(await clipTo(rot, Math.round(p.x * (W / 1920)), Math.round(p.y * k), W, H));
  }
  await sharp(duo).composite(layers).png().toFile(path.join(dir, out));
  console.log('made', out);
}

(async () => {
  const shared = { word: 'SPORT', kicker: 'SPORTS SCHOLARSHIPS · INDIA', l1: 'Your sport can', l2: 'pay for your degree', sub: 'Find, apply and track scholarships, free.' };
  await make('asc-header-3840x1646.png', 3840, 1646, {
    ...shared,
    phones: [
      { file: 'ios-2-scholarships.png', w: 330, x: 980, y: 300, tilt: -8 },
      { file: 'ios-3-scholarship.png', w: 330, x: 1530, y: 260, tilt: 8 },
      { file: 'ios-1-home.png', w: 370, x: 1230, y: 150, tilt: 0 },
    ],
  });
  await make('asc-search-1920x1280.png', 1920, 1280, {
    ...shared,
    l1: 'Sports',
    l2: 'scholarships',
    sub: 'Apply free from your phone.',
    phones: [
      { file: 'ios-3-scholarship.png', w: 360, x: 1290, y: 300, tilt: 7 },
      { file: 'ios-1-home.png', w: 400, x: 940, y: 170, tilt: -3 },
    ],
  });
})();
