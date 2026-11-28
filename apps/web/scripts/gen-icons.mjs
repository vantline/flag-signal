// アプリアイコン（PNG）を生成する。依存なしで動くよう、PNG を自前で書き出す。
// 使い方: npm run icons -w @flag-signal/web
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const png = (size, pixel) => {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      // 4x4 のスーパーサンプリングで縁をなめらかにする
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < 4; sy++)
        for (let sx = 0; sx < 4; sx++) {
          const [pr, pg, pb, pa] = pixel((x + (sx + 0.5) / 4) / size, (y + (sy + 0.5) / 4) / size);
          r += pr * pa; g += pg * pa; b += pb * pa; a += pa;
        }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = a ? Math.round(r / a) : 0;
      raw[o + 1] = a ? Math.round(g / a) : 0;
      raw[o + 2] = a ? Math.round(b / a) : 0;
      raw[o + 3] = Math.round((a / 16) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

const GREEN = [47, 107, 69, 1];
const RED = [224, 38, 43, 1];
const WHITE = [255, 255, 255, 1];
const POLE = [120, 80, 40, 1];
const NONE = [0, 0, 0, 0];

// 交差した2本の旗（赤と白）。u, v は 0〜1
function flags(u, v, scale) {
  const c = 0.5;
  const x = (u - c) / scale + c;
  const y = (v - c) / scale + c;
  // 竿: 左下→右上（赤）、右下→左上（白）
  const onPole = (x0, y0, x1, y1) => {
    const dx = x1 - x0, dy = y1 - y0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - (x0 + t * dx), y - (y0 + t * dy)) < 0.022;
  };
  if (x > 0.62 && x < 0.86 && y > 0.14 && y < 0.36) return RED;
  if (x > 0.14 && x < 0.38 && y > 0.14 && y < 0.36) {
    const border = x < 0.155 || x > 0.365 || y < 0.155 || y > 0.345;
    return border ? [200, 200, 200, 1] : WHITE;
  }
  if (onPole(0.24, 0.86, 0.64, 0.16)) return POLE;
  if (onPole(0.76, 0.86, 0.36, 0.16)) return POLE;
  return null;
}

const rounded = (u, v, r) => {
  const dx = Math.max(r - u, 0, u - (1 - r));
  const dy = Math.max(r - v, 0, v - (1 - r));
  return dx * dx + dy * dy <= r * r;
};

const icon = (scale, round) => (u, v) => {
  if (round && !rounded(u, v, 0.18)) return NONE;
  return flags(u, v, scale) ?? GREEN;
};

writeFileSync(join(outDir, 'icon-192.png'), png(192, icon(1, true)));
writeFileSync(join(outDir, 'icon-512.png'), png(512, icon(1, true)));
writeFileSync(join(outDir, 'icon-maskable-512.png'), png(512, icon(0.72, false)));
writeFileSync(join(outDir, 'apple-touch-icon.png'), png(180, icon(0.9, false)));
writeFileSync(join(outDir, 'favicon.png'), png(64, icon(1, true)));
console.log('icons written to', outDir);
