import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import { currentClassLabel, LEVEL_OPTIONS } from '@aci/contracts';
import { LOGO_PNG_BASE64 } from './brand-logo';
import type { AthleteBrief } from './clients';

const A4 = { w: 595.28, h: 841.89 };
const M = 48;
const INK = rgb(0.07, 0.07, 0.07);
const GREY = rgb(0.4, 0.4, 0.42);
const RED = rgb(0.82, 0.15, 0.18);

/** The PDF's built-in fonts have Latin letters only. A value in another script would come out empty, so say so instead. */
function latin(v: string): string {
  const out = v
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—•·]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
  return out || (v.trim() ? '(ask us for this answer)' : '');
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of latin(text).split(' ')) {
    // A very long unbroken word is cut rather than running off the page.
    while (word.length > 1 && font.widthOfTextAtSize(word, size) > width) {
      let n = word.length;
      while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
      if (line) lines.push(line);
      line = '';
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * One page about an athlete for a university: only what the athlete agreed to share (name, age, contact details, photo,
 * city, class and sports record). ID documents, address and date of birth are left out on purpose.
 */
export async function renderAthleteSummary(
  a: AthleteBrief,
  universityName: string,
  photo: { mimeType: string; contentBase64: string } | null,
  company: string,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Athlete ${a.athleteCode}`);
  doc.setAuthor(latin(company));
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([A4.w, A4.h]);
  const draw = (s: string, x: number, y: number, font = regular, size = 10, color = INK) => page.drawText(latin(s), { x, y, size, font, color });

  const logo = await doc.embedPng(Buffer.from(LOGO_PNG_BASE64, 'base64'));
  const lw = 150;
  const lh = (logo.height / logo.width) * lw;
  let y = A4.h - M;
  page.drawImage(logo, { x: M, y: y - lh, width: lw, height: lh });
  const title = 'Athlete summary';
  draw(title, A4.w - M - bold.widthOfTextAtSize(title, 13), y - 14, bold, 13);
  y -= lh + 14;
  page.drawRectangle({ x: M, y, width: A4.w - 2 * M, height: 2.5, color: RED });
  y -= 18;

  // Photo on the right. A file the PDF cannot hold (e.g. WebP) is left out rather than failing the page.
  const top = y;
  const box = { w: 120, h: 150 };
  if (photo) {
    const bytes = Buffer.from(photo.contentBase64, 'base64');
    const img = await (photo.mimeType === 'image/png' ? doc.embedPng(bytes) : doc.embedJpg(bytes)).catch(() => null);
    if (img) {
      const k = Math.min(box.w / img.width, box.h / img.height);
      page.drawImage(img, { x: A4.w - M - img.width * k, y: top - img.height * k, width: img.width * k, height: img.height * k });
    }
  }
  const left = A4.w - 2 * M - box.w - 24;
  y -= 20;
  for (const l of wrap(a.fullName, bold, 22, left).slice(0, 3)) {
    draw(l, M, y, bold, 22);
    y -= 26;
  }
  draw([a.sport, a.age !== null ? `${a.age} years` : null].filter(Boolean).join(', '), M, y, regular, 12, GREY);
  y -= 18;
  draw(`Athlete ID ${a.athleteCode}`, M, y, regular, 10, GREY);
  y -= 24;
  for (const l of wrap(`Applying to: ${universityName}`, bold, 11, left).slice(0, 3)) {
    draw(l, M, y, bold, 11);
    y -= 15;
  }
  y = Math.min(y, top - box.h) - 24;

  const section = (heading: string, rows: [string, string | null | undefined][]) => {
    const have = rows.filter((r): r is [string, string] => !!r[1]?.trim());
    if (!have.length) return;
    draw(heading, M, y, bold, 12, RED);
    y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: A4.w - M, y }, thickness: 0.6, color: rgb(0.8, 0.8, 0.8) });
    y -= 17;
    for (const [k, v] of have) {
      draw(k, M, y, regular, 10, GREY);
      // Long answers are cut so that everything stays on one page
      const all = wrap(v, regular, 10.5, A4.w - 2 * M - 150);
      const lines = all.length > 8 ? [...all.slice(0, 7), `${all[7]} ...`] : all;
      lines.forEach((l, i) => draw(l, M + 150, y - i * 14, regular, 10.5));
      y -= lines.length * 14 + 5;
    }
    y -= 14;
  };
  const m = a.medals;
  section('Sports record', [
    ['Sport', a.sport],
    ['Highest level', LEVEL_OPTIONS.find((l) => l.value === a.level)?.label],
    ['Ranking', [a.ranking, a.ageGroup].filter(Boolean).join(', ')],
    ['Medals', m.gold + m.silver + m.bronze ? `${m.gold} gold, ${m.silver} silver, ${m.bronze} bronze` : null],
    ['Best performance', a.bestPerformance],
    ['International', a.international],
    ['Club or academy', a.club],
    ['Years of training', a.yearsOfTraining ? String(a.yearsOfTraining) : null],
  ]);
  section('Education and city', [
    ['Class', currentClassLabel(a.currentClass)],
    ['City', [a.city, a.state].filter(Boolean).join(', ')],
  ]);
  // No phone or email: the university reaches the athlete through us until a scholarship is awarded.
  section('Contact', [['How to reach the athlete', `Through ${company}`]]);
  wrap(`Shared by ${company} with consent, only for this application. Our team has checked the athlete's documents.`, regular, 8.5, A4.w - 2 * M).forEach((l, i) => draw(l, M, M - i * 11, regular, 8.5, GREY));
  return doc.save();
}
