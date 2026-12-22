const path = require('path');
const sharp = require(require.resolve('sharp', {
  paths: [path.resolve(__dirname, '../../../node_modules'), __dirname],
}));

const CAMPUS_BG = path.resolve(__dirname, '../assets/hero-campus.jpg');

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Renders a realistic upright Titanium iPhone 16 Pro frame containing a live screen capture
 * with authentic iOS status bar (Dynamic Island, 9:41, 4-bar cellular, Wi-Fi, Apple battery)
 * and bottom Home Indicator. Zero Android elements or floating occluding overlays.
 */
async function buildIosPhone(shotPath, screenW) {
  const meta = await sharp(shotPath).metadata();
  const screenH = Math.round(screenW * (2622 / 1206));
  const sbH = Math.max(24, Math.round(screenH * (59 / 874)));
  const botH = Math.max(14, Math.round(screenH * (34 / 874)));
  const bodyH = screenH - sbH - botH;
  const bez = Math.max(8, Math.round(screenW * 0.032));
  const sideBtn = Math.max(2, Math.round(screenW * 0.006));
  const fw = screenW + bez * 2;
  const fh = screenH + bez * 2;
  const rOuter = Math.round(fw * 0.148);
  const rInner = Math.max(6, rOuter - bez);

  // Sample top & bottom edge luminance so the status bar & home area blend natively
  const topPx = await sharp(shotPath).extract({ left: Math.round(meta.width / 2), top: 2, width: 1, height: 1 }).raw().toBuffer();
  const topLum = 0.299 * topPx[0] + 0.587 * topPx[1] + 0.114 * topPx[2];
  const ink = topLum < 155 ? '#ffffff' : '#121110';
  const inkSoft = topLum < 155 ? 'rgba(255,255,255,0.45)' : 'rgba(18,17,16,0.42)';

  const botPx = await sharp(shotPath).extract({ left: Math.round(meta.width / 2), top: meta.height - 2, width: 1, height: 1 }).raw().toBuffer();
  const botLum = 0.299 * botPx[0] + 0.587 * botPx[1] + 0.114 * botPx[2];
  const homeBarInk = botLum < 155 ? 'rgba(255,255,255,0.88)' : 'rgba(18,17,16,0.84)';

  // Extend the top 1px row seamlessly so status bars match each screen header without mirroring elements below it
  const topBg = await sharp(shotPath)
    .extract({ left: 0, top: 0, width: meta.width, height: 1 })
    .resize(screenW, sbH, { fit: 'fill' })
    .png()
    .toBuffer();

  const botSliceH = Math.min(meta.height, 2);
  const botBg = await sharp(shotPath)
    .extract({ left: 0, top: meta.height - botSliceH, width: meta.width, height: botSliceH })
    .resize(screenW, botH, { fit: 'fill' })
    .png()
    .toBuffer();

  // iOS status bar geometry synced to Dynamic Island height (matches native iPhone 16 Pro proportions)
  const diW = screenW * 0.288;
  const diH = sbH * 0.54;
  const diX = (screenW - diW) / 2;
  const diY = sbH * 0.23;
  const midY = diY + diH / 2;
  const fsTime = sbH * 0.39;

  // Right ear Apple cluster: Cellular (4 bars) + Wi-Fi + Apple Battery with right nub
  const iconH = fsTime * 0.78;
  const bw = Math.max(1.5, iconH * 0.23);
  const bgap = Math.max(1.2, bw * 0.65);
  const cellW = bw * 4 + bgap * 3;
  const wifiW = iconH * 1.32;
  const batW = iconH * 1.92;
  const batH = iconH * 0.92;
  const gap = Math.max(3, screenW * 0.015);
  const totalRightW = cellW + gap + wifiW + gap + batW + iconH * 0.2;
  const rightCenterX = diX + diW + (screenW - (diX + diW)) * 0.5;
  const startX = Math.max(diX + diW + gap, rightCenterX - totalRightW / 2);

  const cellBars = [0.38, 0.58, 0.79, 1.0]
    .map((pct, idx) => {
      const h = iconH * pct;
      const x = startX + idx * (bw + bgap);
      const y = midY + iconH / 2 - h;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${(bw / 2).toFixed(1)}" fill="${ink}"/>`;
    })
    .join('');

  const wx = startX + cellW + gap + wifiW / 2;
  const wy = midY + iconH * 0.42;
  const wStroke = Math.max(1.2, iconH * 0.145);
  const r1 = iconH * 0.54;
  const r2 = iconH * 0.94;
  const dArc = (r) => {
    const a = (43 * Math.PI) / 180;
    const dx = r * Math.sin(a);
    const dy = r * Math.cos(a);
    return `M ${(wx - dx).toFixed(1)} ${(wy - dy).toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(wx + dx).toFixed(1)} ${(wy - dy).toFixed(1)}`;
  };
  const wifiSvg = `
    <circle cx="${wx.toFixed(1)}" cy="${(wy - iconH * 0.12).toFixed(1)}" r="${(wStroke * 0.75).toFixed(1)}" fill="${ink}"/>
    <path d="${dArc(r1)}" fill="none" stroke="${ink}" stroke-width="${wStroke.toFixed(1)}" stroke-linecap="round"/>
    <path d="${dArc(r2)}" fill="none" stroke="${ink}" stroke-width="${wStroke.toFixed(1)}" stroke-linecap="round"/>
  `;

  const bx = startX + cellW + gap + wifiW + gap;
  const by = midY - batH / 2;
  const bPad = Math.max(1.2, batH * 0.14);
  const bStroke = Math.max(1.0, batH * 0.11);
  const bRx = batH * 0.30;
  const nubW = Math.max(1.2, batH * 0.15);
  const nubH = batH * 0.38;
  const batSvg = `
    <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${batW.toFixed(1)}" height="${batH.toFixed(1)}" rx="${bRx.toFixed(1)}" fill="none" stroke="${inkSoft}" stroke-width="${bStroke.toFixed(1)}"/>
    <rect x="${(bx + bPad).toFixed(1)}" y="${(by + bPad).toFixed(1)}" width="${(batW - bPad * 2).toFixed(1)}" height="${(batH - bPad * 2).toFixed(1)}" rx="${(bRx * 0.6).toFixed(1)}" fill="${ink}"/>
    <path d="M ${(bx + batW + bStroke * 0.6).toFixed(1)} ${(midY - nubH / 2).toFixed(1)} a ${nubW.toFixed(1)} ${(nubH / 2).toFixed(1)} 0 0 1 0 ${nubH.toFixed(1)} Z" fill="${inkSoft}"/>
  `;

  const lensX = diX + diW - diH * 0.48;
  const statusOverlay = Buffer.from(`<svg width="${screenW}" height="${sbH}" xmlns="http://www.w3.org/2000/svg">
    <text x="${(diX * 0.5).toFixed(1)}" y="${(midY + fsTime * 0.36).toFixed(1)}" text-anchor="middle" font-family="-apple-system, 'Segoe UI', Arial, sans-serif" font-weight="600" font-size="${fsTime.toFixed(1)}" letter-spacing="-0.4" fill="${ink}">9:41</text>
    <rect x="${diX.toFixed(1)}" y="${diY.toFixed(1)}" width="${diW.toFixed(1)}" height="${diH.toFixed(1)}" rx="${(diH / 2).toFixed(1)}" fill="#000000"/>
    <circle cx="${lensX.toFixed(1)}" cy="${midY.toFixed(1)}" r="${(diH * 0.25).toFixed(1)}" fill="#0c101b"/>
    <circle cx="${lensX.toFixed(1)}" cy="${midY.toFixed(1)}" r="${(diH * 0.11).toFixed(1)}" fill="#1c2640"/>
    ${cellBars}
    ${wifiSvg}
    ${batSvg}
  </svg>`);

  const hiW = screenW * 0.355;
  const hiH = Math.max(3, Math.round(botH * 0.145));
  const homeOverlay = Buffer.from(`<svg width="${screenW}" height="${botH}" xmlns="http://www.w3.org/2000/svg">
    <rect x="${((screenW - hiW) / 2).toFixed(1)}" y="${(botH * 0.56).toFixed(1)}" width="${hiW.toFixed(1)}" height="${hiH}" rx="${(hiH / 2).toFixed(1)}" fill="${homeBarInk}"/>
  </svg>`);

  const topStrip = await sharp(topBg).composite([{ input: statusOverlay, top: 0, left: 0 }]).png().toBuffer();
  const botStrip = await sharp(botBg).composite([{ input: homeOverlay, top: 0, left: 0 }]).png().toBuffer();
  const body = await sharp(shotPath).resize(screenW, bodyH, { fit: 'fill' }).png().toBuffer();

  const screenRaw = await sharp({
    create: { width: screenW, height: screenH, channels: 4, background: { r: 255, g: 253, b: 248, alpha: 1 } },
  })
    .composite([
      { input: topStrip, top: 0, left: 0 },
      { input: body, top: sbH, left: 0 },
      { input: botStrip, top: sbH + bodyH, left: 0 },
    ])
    .png()
    .toBuffer();

  const screenMask = Buffer.from(`<svg width="${screenW}" height="${screenH}"><rect width="${screenW}" height="${screenH}" rx="${rInner}" ry="${rInner}"/></svg>`);
  const screenClipped = await sharp(screenRaw).composite([{ input: screenMask, blend: 'dest-in' }]).png().toBuffer();

  const totalW = fw + sideBtn * 2;
  const bezelStroke = Math.max(2, Math.round(bez * 0.2));
  const frameSvg = Buffer.from(`<svg width="${totalW}" height="${fh}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="ti" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#5d5955"/>
        <stop offset="0.35" stop-color="#2e2b29"/>
        <stop offset="0.7" stop-color="#4e4a46"/>
        <stop offset="1" stop-color="#22201e"/>
      </linearGradient>
    </defs>
    <!-- Left hardware buttons (Action + Vol Up/Down) & Right Power button -->
    <rect x="0" y="${Math.round(fh * 0.165)}" width="${sideBtn * 2}" height="${Math.round(fh * 0.032)}" rx="${sideBtn}" fill="#3d3a36"/>
    <rect x="0" y="${Math.round(fh * 0.222)}" width="${sideBtn * 2}" height="${Math.round(fh * 0.068)}" rx="${sideBtn}" fill="#3d3a36"/>
    <rect x="0" y="${Math.round(fh * 0.305)}" width="${sideBtn * 2}" height="${Math.round(fh * 0.068)}" rx="${sideBtn}" fill="#3d3a36"/>
    <rect x="${totalW - sideBtn * 2}" y="${Math.round(fh * 0.255)}" width="${sideBtn * 2}" height="${Math.round(fh * 0.095)}" rx="${sideBtn}" fill="#3d3a36"/>
    <!-- Titanium chassis & crisp black screen lip -->
    <rect x="${sideBtn}" y="0" width="${fw}" height="${fh}" rx="${rOuter}" fill="#111010"/>
    <rect x="${sideBtn + bezelStroke / 2}" y="${bezelStroke / 2}" width="${fw - bezelStroke}" height="${fh - bezelStroke}" rx="${rOuter - bezelStroke / 2}" fill="none" stroke="url(#ti)" stroke-width="${bezelStroke}"/>
  </svg>`);

  const phone = await sharp(frameSvg)
    .composite([{ input: screenClipped, left: sideBtn + bez, top: bez }])
    .png()
    .toBuffer();

  return { buffer: phone, width: totalW, height: fh, rOuter, sideBtn, bez };
}

async function addDropShadow(phoneBuf, width, height, rOuter) {
  const pad = Math.round(width * 0.14);
  const shadow = await sharp(
    Buffer.from(`<svg width="${width + pad * 2}" height="${height + pad * 2}" xmlns="http://www.w3.org/2000/svg">
      <rect x="${pad + width * 0.03}" y="${pad + height * 0.025}" width="${width * 0.94}" height="${height}" rx="${rOuter}" fill="rgba(0,0,0,0.48)"/>
    </svg>`),
  )
    .blur(Math.max(18, Math.round(width * 0.035)))
    .png()
    .toBuffer();
  const shadowed = await sharp(shadow).composite([{ input: phoneBuf, left: pad, top: pad }]).png().toBuffer();
  return { buffer: shadowed, pad, totalW: width + pad * 2, totalH: height + pad * 2 };
}

async function duotoneBackdrop(W, H) {
  const photo = await sharp(CAMPUS_BG)
    .resize(W, H, { fit: 'cover' })
    .blur(Math.max(10, Math.round(W / 60)))
    .grayscale()
    .modulate({ brightness: 0.88 })
    .png()
    .toBuffer();
  const tint = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><rect width="${W}" height="${H}" fill="#a81e27"/></svg>`);
  return sharp(photo).composite([{ input: tint, blend: 'multiply' }]).png().toBuffer();
}

module.exports = { sharp, esc, buildIosPhone, addDropShadow, duotoneBackdrop };
