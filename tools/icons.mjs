// Vector Tracer brand icon: crisp drafting-table Bezier curve with two anchor nodes.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax, aby = by - ay;
  const apx = px - ax, apy = py - ay;
  const denom = abx * abx + aby * aby;
  const t = denom ? Math.max(0, Math.min(1, (apx * abx + apy * aby) / denom)) : 0;
  const cx = ax + t * abx, cy = ay + t * aby;
  return Math.hypot(px - cx, py - cy);
}

function distToCubic(px, py, p0, p1, p2, p3, samples = 48) {
  let min = Infinity;
  let prevX = p0[0], prevY = p0[1];
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    const d = distToSegment(px, py, prevX, prevY, x, y);
    if (d < min) min = d;
    prevX = x;
    prevY = y;
  }
  return min;
}

function blend(bg, fg, a) {
  const t = Math.max(0, Math.min(1, a));
  return [
    Math.round(bg[0] + (fg[0] - bg[0]) * t),
    Math.round(bg[1] + (fg[1] - bg[1]) * t),
    Math.round(bg[2] + (fg[2] - bg[2]) * t)
  ];
}

const BG = [0x2f, 0x52, 0x41];       // Studio pine
const PAPER = [0xf4, 0xf2, 0xec];    // Warm drafting paper
const HANDLE = [0xa6, 0xc0, 0xb1];   // Soft sage guide line

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const p0 = [0.22, 0.72];
  const p1 = [0.26, 0.16];
  const p2 = [0.74, 0.84];
  const p3 = [0.78, 0.28];
  const curveW = 0.036;
  const guideW = 0.014;
  const aa = 1.6 / n;

  for (let y = 0; y < n; y++) {
    const py = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const px = (x + 0.5) / n;
      let col = BG;

      // Subtle tangent guide lines
      const dGuide1 = distToSegment(px, py, p0[0], p0[1], p1[0], p1[1]);
      const dGuide2 = distToSegment(px, py, p3[0], p3[1], p2[0], p2[1]);
      const dGuide = Math.min(dGuide1, dGuide2);
      if (dGuide < guideW + aa) {
        col = blend(col, HANDLE, (guideW + aa - dGuide) / (2 * aa));
      }

      // Main smooth cubic Bezier stroke
      const dCurve = distToCubic(px, py, p0, p1, p2, p3);
      if (dCurve < curveW + aa) {
        col = blend(col, PAPER, (curveW + aa - dCurve) / (2 * aa));
      }

      // Control handle circles (open rings at p1, p2)
      for (const h of [p1, p2]) {
        const d = Math.hypot(px - h[0], py - h[1]);
        if (d < 0.044 + aa) col = blend(col, BG, (0.044 + aa - d) / (2 * aa));
        const ring = Math.abs(d - 0.038);
        if (ring < 0.012 + aa) col = blend(col, PAPER, (0.012 + aa - ring) / (2 * aa));
      }

      // Anchor squares at p0 and p3
      for (const a of [p0, p3]) {
        const dx = Math.abs(px - a[0]), dy = Math.abs(py - a[1]);
        const dBox = Math.max(dx, dy);
        if (dBox < 0.068 + aa) col = blend(col, PAPER, (0.068 + aa - dBox) / (2 * aa));
        if (dBox < 0.036 + aa) col = blend(col, BG, (0.036 + aa - dBox) / (2 * aa));
      }

      const off = y * (n * 3 + 1) + 1 + x * 3;
      data[off] = col[0];
      data[off + 1] = col[1];
      data[off + 2] = col[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated Vector Tracer icons (180, 192, 512).');
