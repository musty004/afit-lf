// Picture cards drawn in the browser: the claim ticket, the WhatsApp status card and the QR tag sticker.
// Drawn on a canvas, so what people see on screen is exactly the image they save or share. Works offline.
import QRCode from 'qrcode';
import { formatDate } from './format';

const C = {
  night: '#0c1524', surface: '#132036', raised: '#1a2a45', line: '#273a58', ink: '#e9eff8', muted: '#93a3ba',
  yellow: '#f4c430', found: '#46d39a', lost: '#ff9f5a', returned: '#5fd0e3', cell: '#111b2c',
};
const SANS = '"Overpass Variable", system-ui, sans-serif';
const MONO = '"Overpass Mono Variable", ui-monospace, monospace';

// ---------------------------------------------------------------------------
// QR codes
// ---------------------------------------------------------------------------
export function qrMatrix(text: string) {
  const q = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = q.modules.size;
  const data = q.modules.data;
  return { size, dark: (x: number, y: number) => data[y * size + x] === 1 };
}

/** An SVG path for a QR code, one unit per module, with a quiet zone of `quiet` modules. */
export function qrSvg(text: string, quiet = 2): { viewBox: string; d: string } {
  const m = qrMatrix(text);
  let d = '';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.dark(x, y)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  const n = m.size + quiet * 2;
  return { viewBox: `0 0 ${n} ${n}`, d };
}

function drawQR(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, radius = 18) {
  const m = qrMatrix(text);
  const quiet = 2;
  const cell = px / (m.size + quiet * 2);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(x, y, px, px, radius); ctx.fill();
  ctx.fillStyle = C.night;
  for (let yy = 0; yy < m.size; yy++) {
    for (let xx = 0; xx < m.size; xx++) {
      if (m.dark(xx, yy)) ctx.fillRect(Math.floor(x + (xx + quiet) * cell), Math.floor(y + (yy + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
    }
  }
}

// ---------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------
async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load(`800 60px ${SANS}`), document.fonts.load(`600 40px ${SANS}`), document.fonts.load(`400 30px ${SANS}`),
      document.fonts.load(`600 60px ${MONO}`),
    ]);
  } catch { /* fall back to system fonts */ }
}

function canvas(w: number, h: number) {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  const ctx = el.getContext('2d')!;
  ctx.textBaseline = 'alphabetic';
  return { el, ctx };
}

function font(ctx: CanvasRenderingContext2D, weight: number, size: number, mono = false) {
  ctx.font = `${weight} ${size}px ${mono ? MONO : SANS}`;
}

/** Splits text into at most maxLines lines that fit maxWidth, adding an ellipsis when cut. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) { line = test; continue; }
    if (line) lines.push(line);
    line = w;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length > maxLines) lines.length = maxLines;
  const used = lines.join(' ').split(/\s+/).length;
  if (used < words.length || ctx.measureText(lines[lines.length - 1] ?? '').width > maxWidth) {
    let last = lines[lines.length - 1] ?? '';
    while (last && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
    lines[lines.length - 1] = last.trimEnd() + '…';
  }
  return lines;
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') {
  ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(s, x, y); ctx.textAlign = 'left';
}

function mark(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = C.yellow;
  ctx.beginPath(); ctx.roundRect(x, y, s, s, s * 0.25); ctx.fill();
  ctx.strokeStyle = C.night; ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.08;
  ctx.beginPath(); ctx.arc(x + s * 0.45, y + s * 0.45, s * 0.21, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = s * 0.09;
  ctx.beginPath(); ctx.moveTo(x + s * 0.61, y + s * 0.61); ctx.lineTo(x + s * 0.775, y + s * 0.775); ctx.stroke();
  ctx.fillStyle = C.night;
  ctx.beginPath(); ctx.arc(x + s * 0.45, y + s * 0.45, s * 0.08, 0, Math.PI * 2); ctx.fill();
}

/** Split-flap cells, like the claim board. */
function flaps(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, w: number, h: number, gap: number) {
  font(ctx, 600, Math.round(h * 0.62), true);
  [...s].forEach((ch, i) => {
    const cx = x + i * (w + gap);
    ctx.fillStyle = C.cell;
    ctx.beginPath(); ctx.roundRect(cx, y, w, h, 8); ctx.fill();
    text(ctx, ch, cx + w / 2, y + h * 0.72, C.yellow, 'center');
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(cx, y + h / 2, w, 2);
  });
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('/') && !src.startsWith('data:') && !src.startsWith(location.origin)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, r: number) {
  const iw = img.naturalWidth || img.width || w;
  const ih = img.naturalHeight || img.height || h;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale, dh = ih * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function stamp(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(-0.21);
  font(ctx, 800, size);
  const w = ctx.measureText('Returned').width + size * 0.9;
  const h = size * 1.5;
  ctx.fillStyle = 'rgba(12,21,36,0.78)';
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 14); ctx.fill();
  ctx.strokeStyle = C.returned; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 14); ctx.stroke();
  text(ctx, 'Returned', 0, size * 0.36, C.returned, 'center');
  ctx.restore();
}

const toBlob = (el: HTMLCanvasElement) =>
  new Promise<Blob>((res, rej) => el.toBlob((b) => (b ? res(b) : rej(new Error('Could not create the image'))), 'image/png'));

const host = () => location.host.replace(/^www\./, '');

// ---------------------------------------------------------------------------
// Claim ticket: shown after posting. The QR opens the public post (never the private link).
// ---------------------------------------------------------------------------
export interface TicketData { kind: 'lost' | 'found'; refCode: string; title: string; place: string | null; date: string }

export async function drawTicket(t: TicketData): Promise<Blob> {
  await fontsReady();
  const { el, ctx } = canvas(1080, 1520);
  ctx.fillStyle = C.night; ctx.fillRect(0, 0, 1080, 1520);
  ctx.fillStyle = C.surface;
  ctx.beginPath(); ctx.roundRect(60, 60, 960, 1400, 44); ctx.fill();

  mark(ctx, 110, 108, 76);
  font(ctx, 800, 34); text(ctx, 'AFIT Lost & Found Hub', 206, 158, C.ink);
  font(ctx, 600, 28); text(ctx, 'Claim ticket', 970, 158, C.yellow, 'right');

  const place = t.place ?? 'on campus';
  font(ctx, 600, 28); text(ctx, 'From', 110, 280, C.muted);
  font(ctx, 800, 56);
  const from = wrap(ctx, `${t.kind === 'lost' ? 'Lost' : 'Found'} at ${place}`, 860, 2);
  from.forEach((l, i) => text(ctx, l, 110, 345 + i * 64, C.ink));
  const toY = 345 + from.length * 64 + 50;
  font(ctx, 600, 28); text(ctx, 'To', 110, toY, C.muted);
  font(ctx, 800, 56); text(ctx, 'Back to its owner', 110, toY + 66, C.yellow);

  const refY = toY + 140;
  font(ctx, 600, 28); text(ctx, 'Reference', 110, refY, C.muted);
  flaps(ctx, t.refCode, 110, refY + 26, 100, 132, 12);

  const dy = refY + 236;
  font(ctx, 600, 28); text(ctx, 'Item', 110, dy, C.muted); text(ctx, 'Date', 650, dy, C.muted);
  font(ctx, 700, 38);
  wrap(ctx, t.title, 500, 2).forEach((l, i) => text(ctx, l, 110, dy + 52 + i * 46, C.ink));
  text(ctx, formatDate(t.date), 650, dy + 52, C.ink);
  font(ctx, 600, 28); text(ctx, 'Status', 650, dy + 120, C.muted);
  font(ctx, 700, 34); text(ctx, 'Waiting for review', 650, dy + 166, C.ink);

  // Perforation with punched notches
  const py = 1110;
  ctx.strokeStyle = C.line; ctx.lineWidth = 4; ctx.setLineDash([16, 14]);
  ctx.beginPath(); ctx.moveTo(110, py); ctx.lineTo(970, py); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = C.night;
  ctx.beginPath(); ctx.arc(60, py, 34, 0, Math.PI * 2); ctx.arc(1020, py, 34, 0, Math.PI * 2); ctx.fill();

  drawQR(ctx, `${location.origin}/item/${t.refCode}`, 110, py + 50, 250);
  font(ctx, 800, 40); text(ctx, 'Scan to open the post', 400, py + 110, C.ink);
  font(ctx, 400, 30);
  wrap(ctx, 'It goes live once a moderator approves it. Keep this ticket; your private link is separate.', 560, 3)
    .forEach((l, i) => text(ctx, l, 400, py + 162 + i * 40, C.muted));
  font(ctx, 600, 26, true); text(ctx, `${host()}/item/${t.refCode}`, 400, py + 290, C.yellow);
  return toBlob(el);
}

// ---------------------------------------------------------------------------
// WhatsApp status card for a public post (1080 × 1920).
// ---------------------------------------------------------------------------
export interface ShareCardData {
  kind: 'lost' | 'found'; status: string; refCode: string; title: string; place: string | null; date: string; image: string;
}

export async function drawShareCard(d: ShareCardData): Promise<Blob> {
  await fontsReady();
  const img = await loadImage(d.image);
  const { el, ctx } = canvas(1080, 1920);
  ctx.fillStyle = C.night; ctx.fillRect(0, 0, 1080, 1920);

  mark(ctx, 60, 70, 72);
  font(ctx, 800, 34); text(ctx, 'AFIT Lost & Found Hub', 152, 118, C.ink);

  const returned = d.status === 'returned';
  font(ctx, 800, 92);
  text(ctx, returned ? 'Back with its owner' : d.kind === 'found' ? 'Found on campus' : 'Lost on campus', 60, 270,
    returned ? C.returned : d.kind === 'found' ? C.found : C.lost);

  ctx.fillStyle = C.raised;
  ctx.beginPath(); ctx.roundRect(60, 320, 960, 720, 40); ctx.fill();
  if (img) cover(ctx, img, 60, 320, 960, 720, 40);
  if (returned) stamp(ctx, 540, 680, 84);

  font(ctx, 800, 68);
  const title = wrap(ctx, d.title, 960, 2);
  title.forEach((l, i) => text(ctx, l, 60, 1140 + i * 78, C.ink));
  let y = 1140 + title.length * 78 + 10;
  font(ctx, 400, 38);
  text(ctx, `${d.kind === 'found' ? 'Found at' : 'Lost at'} ${d.place ?? 'campus'}`, 60, y, C.muted);
  text(ctx, formatDate(d.date), 60, y + 54, C.muted);
  y += 110;
  flaps(ctx, d.refCode, 60, y, 86, 114, 10);

  ctx.fillStyle = C.surface;
  ctx.beginPath(); ctx.roundRect(60, 1610, 960, 250, 36); ctx.fill();
  drawQR(ctx, `${location.origin}/item/${d.refCode}`, 90, 1635, 200, 14);
  font(ctx, 800, 46);
  text(ctx, returned ? 'Honest finders exist' : d.kind === 'found' ? 'Is this yours?' : 'Seen this?', 330, 1712, C.ink);
  font(ctx, 400, 30);
  wrap(ctx, returned ? 'Lost something? Check the hub first.' : d.kind === 'found'
    ? 'Scan the code and tap “This is mine”. Free, no account.'
    : 'Scan the code and tap “I found this”. Free, no account.', 650, 2)
    .forEach((l, i) => text(ctx, l, 330, 1764 + i * 40, C.muted));
  font(ctx, 600, 24, true); text(ctx, `${host()}/item/${d.refCode}`, 330, 1840, C.yellow);
  return toBlob(el);
}

// ---------------------------------------------------------------------------
// QR tag sticker (600 × 780, prints at about 5 cm wide).
// ---------------------------------------------------------------------------
async function renderSticker(code: string, target: string): Promise<HTMLCanvasElement> {
  await fontsReady();
  const { el, ctx } = canvas(600, 780);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(4, 4, 592, 772, 44); ctx.fill();
  ctx.strokeStyle = '#c9d2de'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(4, 4, 592, 772, 44); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(4, 4, 592, 772, 44); ctx.clip();
  ctx.fillStyle = C.yellow; ctx.fillRect(4, 4, 592, 170);
  ctx.restore();
  font(ctx, 800, 58); text(ctx, 'Found this?', 300, 88, C.night, 'center');
  font(ctx, 700, 40); text(ctx, 'Scan me', 300, 144, C.night, 'center');
  drawQR(ctx, target, 100, 196, 400, 0);
  font(ctx, 400, 24); text(ctx, 'It goes back to its owner through', 300, 640, '#33425a', 'center');
  font(ctx, 800, 32); text(ctx, 'AFIT Lost & Found Hub', 300, 684, C.night, 'center');
  font(ctx, 600, 28, true); text(ctx, code, 300, 734, '#56647b', 'center');
  return el;
}

/** target: where the QR points. Defaults to the tag's scan page. */
export async function drawSticker(code: string, target = `${location.origin}/t/${code}`): Promise<Blob> {
  return toBlob(await renderSticker(code, target));
}

// ---------------------------------------------------------------------------
// A4 PDF sheet of nine stickers, about 5 cm wide each. Written by hand (a JPEG image placed nine
// times), so no PDF library is needed and it works offline.
// ---------------------------------------------------------------------------
export async function drawStickerSheetPdf(code: string): Promise<Blob> {
  const sticker = await renderSticker(code, `${location.origin}/t/${code}`);
  const flat = document.createElement('canvas');
  flat.width = sticker.width; flat.height = sticker.height;
  const fctx = flat.getContext('2d')!;
  fctx.fillStyle = '#ffffff'; fctx.fillRect(0, 0, flat.width, flat.height);
  fctx.drawImage(sticker, 0, 0);
  const jpeg = new Uint8Array(await (await new Promise<Blob>((res, rej) => flat.toBlob((b) => (b ? res(b) : rej(new Error('Could not create the sheet'))), 'image/jpeg', 0.92))).arrayBuffer());

  const pageW = 595.28, pageH = 841.89, mm = 2.8346;
  const w = 50 * mm, h = w * (flat.height / flat.width), gap = 8 * mm;
  const x0 = (pageW - (3 * w + 2 * gap)) / 2, top = 18 * mm;
  let content = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const x = x0 + c * (w + gap), y = pageH - top - (r + 1) * h - r * gap;
    content += `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im1 Do Q\n`;
  }
  content += `BT /F1 10 Tf 0.35 0.35 0.35 rg ${x0.toFixed(2)} ${(top / 2).toFixed(2)} Td (Cut along the outline. Clear tape over each sticker keeps it waterproof. Tag ${code}) Tj ET\n`;

  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array | string) => { const bytes = typeof b === 'string' ? enc.encode(b) : b; parts.push(bytes); length += bytes.length; };
  const obj = (n: number, body: string | (() => void)) => { offsets[n] = length; push(`${n} 0 obj\n`); if (typeof body === 'string') push(body); else body(); push('\nendobj\n'); };

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im1 4 0 R >> /Font << /F1 6 0 R >> >> /Contents 5 0 R >>`);
  obj(4, () => { push(`<< /Type /XObject /Subtype /Image /Width ${flat.width} /Height ${flat.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); push(jpeg); push('\nendstream'); });
  obj(5, `<< /Length ${enc.encode(content).length} >>\nstream\n${content}endstream`);
  obj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const xref = length;
  push(`xref\n0 7\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}
