// Frames screenshots in a phone mockup with a headline. usage: node frame.js <android|ios> <outPrefix> <W> <H>
const sharp = require(require.resolve('sharp', { paths: ['C:/Users/kamle/OneDrive/Desktop/AAI_scholarship_agency/.claude/worktrees/sad-booth-77b01e/node_modules'] }));
const path = require('path');
const [kind, outPrefix, W, H] = [process.argv[2], process.argv[3], +process.argv[4], +process.argv[5]];
const dir = __dirname;
const CAPS = [
  ['1-home', 'Sports scholarships,', 'all in one app', 'Live seats, values and deadlines'],
  ['2-scholarships', 'Find the right', 'scholarship', 'Filter by sport and see what is covered'],
  ['3-scholarship', 'Know exactly', 'what you get', 'Value, seats and deadline at a glance'],
  ['4-universities', 'Explore partner', 'universities', 'Campus, sports and open programmes'],
  ['5-university', 'Apply free,', 'from your phone', 'Pay only after a university approves you'],
];
const esc = (t) => t.replace(/&/g, '&amp;');

(async () => {
  for (const [name, l1, l2, sub] of CAPS) {
    const shot = path.join(dir, `${kind}-${name}.png`);
    const meta = await sharp(shot).metadata();
    const capH = Math.round(H * 0.25);
    const screenH = Math.round(H - capH - H * 0.06);
    const screenW = Math.round(screenH * (meta.width / meta.height));
    const bez = Math.round(screenW * 0.025);
    const fw = screenW + bez * 2, fh = screenH + bez * 2;
    const rOuter = kind === 'ios' ? Math.round(fw * 0.13) : Math.round(fw * 0.07);
    const rInner = rOuter - bez;
    const mask = Buffer.from(`<svg width="${screenW}" height="${screenH}"><rect width="${screenW}" height="${screenH}" rx="${rInner}"/></svg>`);
    const sbH = Math.round(screenH * 0.04);
    const px = await sharp(shot).extract({ left: Math.round(meta.width / 2), top: 4, width: 1, height: 1 }).raw().toBuffer();
    const lum = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2];
    const ink = lum < 150 ? '#ffffff' : '#121110';
    const fsb = Math.round(sbH * 0.48);
    const sb = Buffer.from(`<svg width="${screenW}" height="${sbH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${screenW}" height="${sbH}" fill="rgb(${px[0]},${px[1]},${px[2]})"/>
      <text x="${kind === 'ios' ? screenW * 0.14 : screenW * 0.06}" y="${sbH * 0.68}" font-family="Arial, sans-serif" font-weight="700" font-size="${fsb}" fill="${ink}">9:41</text>
      <g fill="${ink}">
        <rect x="${screenW * 0.80}" y="${sbH * 0.36}" width="${fsb * 0.25}" height="${fsb * 0.55}" rx="1"/>
        <rect x="${screenW * 0.80 + fsb * 0.35}" y="${sbH * 0.28}" width="${fsb * 0.25}" height="${fsb * 0.63}" rx="1"/>
        <rect x="${screenW * 0.80 + fsb * 0.7}" y="${sbH * 0.2}" width="${fsb * 0.25}" height="${fsb * 0.71}" rx="1"/>
        <rect x="${screenW * 0.875}" y="${sbH * 0.26}" width="${fsb * 1.6}" height="${fsb * 0.78}" rx="${fsb * 0.2}" fill="none" stroke="${ink}" stroke-width="2"/>
        <rect x="${screenW * 0.875 + 3}" y="${sbH * 0.26 + 3}" width="${fsb * 1.6 - 6}" height="${fsb * 0.78 - 6}" rx="${fsb * 0.12}"/>
      </g>
    </svg>`);
    const body = await sharp(shot).resize(screenW, screenH - sbH, { fit: 'fill' }).png().toBuffer();
    const rawScreen = await sharp({ create: { width: screenW, height: screenH, channels: 4, background: '#fffdf8' } }).composite([{ input: sb, top: 0, left: 0 }, { input: body, top: sbH, left: 0 }]).png().toBuffer();
    const screen = await sharp(rawScreen).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
    const cam =
      kind === 'ios'
        ? `<rect x="${fw / 2 - screenW * 0.16}" y="${bez + screenH * 0.012}" width="${screenW * 0.32}" height="${screenW * 0.085}" rx="${screenW * 0.0425}" fill="#000"/>`
        : `<circle cx="${fw / 2}" cy="${bez + screenH * 0.02}" r="${screenW * 0.022}" fill="#000"/>`;
    const frame = Buffer.from(`<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${fw}" height="${fh}" rx="${rOuter}" fill="#121110"/>
      <rect x="1.5" y="1.5" width="${fw - 3}" height="${fh - 3}" rx="${rOuter - 1}" fill="none" stroke="#3a3836" stroke-width="3"/>
    </svg>`);
    const camLayer = Buffer.from(`<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg">${cam}</svg>`);
    const phone = await sharp(frame).composite([{ input: screen, left: bez, top: bez }, { input: camLayer, left: 0, top: 0 }]).png().toBuffer();
    const fs1 = Math.round(H * 0.042), fs2 = Math.round(H * 0.017);
    const bg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${W}" height="${H}" fill="#9b1c24"/>
      <text x="${W / 2}" y="${capH * 0.42}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fs1}" fill="#fffdf8">${esc(l1)}</text>
      <text x="${W / 2}" y="${capH * 0.42 + fs1 * 1.12}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fs1}" fill="#f4c65a">${esc(l2)}</text>
      <text x="${W / 2}" y="${capH * 0.42 + fs1 * 1.12 + fs2 * 2.1}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${fs2}" fill="rgba(255,253,248,0.85)">${esc(sub)}</text>
    </svg>`);
    const out = path.join(dir, `${outPrefix}-${name.split('-')[0]}.png`);
    await sharp(bg).composite([{ input: phone, left: Math.round((W - fw) / 2), top: capH }]).png().toFile(out);
    console.log('framed', out);
  }
})();
