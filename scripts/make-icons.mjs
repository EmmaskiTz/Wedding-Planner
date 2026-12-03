// Draws the app icon (two gold rings on navy) as PNG and SVG into public/.
// No dependencies: a tiny supersampled rasteriser and a PNG writer.
// Run: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const NAVY = [0x13, 0x23, 0x3f];
const GOLD = [0xc9, 0xa6, 0x6b];
const LIGHT = [0xe2, 0xc4, 0x8f];

// Shapes in a 100 x 100 space. Rings: centre, radius, stroke width.
const rings = [
  { cx: 41, cy: 54, r: 17, w: 4.2, color: GOLD },
  { cx: 59, cy: 54, r: 17, w: 4.2, color: LIGHT },
];
const frame = { inset: 9, w: 1.2, color: GOLD };
const diamond = { cx: 50, cy: 27, s: 4.5, color: LIGHT };

function colourAt(x, y) {
  let c = NAVY;
  const f = frame.inset;
  const inFrame = (x >= f && x <= 100 - f && y >= f && y <= 100 - f);
  const inInner = (x >= f + frame.w && x <= 100 - f - frame.w && y >= f + frame.w && y <= 100 - f - frame.w);
  if (inFrame && !inInner) c = frame.color;
  if (Math.abs(x - diamond.cx) + Math.abs(y - diamond.cy) <= diamond.s) c = diamond.color;
  for (const ring of rings) {
    const d = Math.hypot(x - ring.cx, y - ring.cy);
    if (Math.abs(d - ring.r) <= ring.w / 2) c = ring.color;
  }
  // Interlock: the left ring passes over the right one at its lower crossing.
  const a = rings[0];
  const d0 = Math.hypot(x - a.cx, y - a.cy);
  if (Math.abs(d0 - a.r) <= a.w / 2 && y > 54) c = a.color;
  return c;
}

function png(size) {
  const ss = 4;
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const c = colourAt(((px + (sx + 0.5) / ss) / size) * 100, ((py + (sy + 0.5) / ss) / size) * 100);
        r += c[0]; g += c[1]; b += c[2];
      }
      const o = py * (size * 3 + 1) + 1 + px * 3;
      raw[o] = r / (ss * ss); raw[o + 1] = g / (ss * ss); raw[o + 2] = b / (ss * ss);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect width="100" height="100" rx="22" fill="${hex(NAVY)}"/>
<rect x="${frame.inset + frame.w / 2}" y="${frame.inset + frame.w / 2}" width="${100 - 2 * frame.inset - frame.w}" height="${100 - 2 * frame.inset - frame.w}" rx="14" fill="none" stroke="${hex(GOLD)}" stroke-width="${frame.w}"/>
<path d="M50 ${diamond.cy - diamond.s}L${50 + diamond.s} ${diamond.cy}L50 ${diamond.cy + diamond.s}L${50 - diamond.s} ${diamond.cy}Z" fill="${hex(LIGHT)}"/>
<circle cx="${rings[1].cx}" cy="${rings[1].cy}" r="${rings[1].r}" fill="none" stroke="${hex(LIGHT)}" stroke-width="${rings[1].w}"/>
<circle cx="${rings[0].cx}" cy="${rings[0].cy}" r="${rings[0].r}" fill="none" stroke="${hex(GOLD)}" stroke-width="${rings[0].w}"/>
</svg>
`;

writeFileSync('public/icon-192.png', png(192));
writeFileSync('public/icon-512.png', png(512));
writeFileSync('public/icon.svg', svg);
console.log('icons written to public/');
