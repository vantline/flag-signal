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

const NONE = [0, 0, 0, 0];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1];

/*
 * ドット絵のスカウト（正面向き）。両手で旗を上げる。
 * 正面から見ているので、本人の右手の赤は見る側の左、左手の白は右に来る。
 */
const SPRITE = [
  'RRRRT............TWWWW',
  'RRRRT............TWWWW',
  'RRRRT............TWWWW',
  'rrrrT............Twwww',
  '....T..HHHHHHHH..T....',
  '....T.HHHHHHHHHH.T....',
  '....T.HSSSSSSSSH.T....',
  '....S.SSESSSSESS.S....',
  // 目は縦2マス、口は1本の横線、ほっぺは口の両わき（口の端が目に見えないように）
  '....TGSSESSSSESSGT....',
  '....TG.CSMMMMSC.GT....',
  '....TG..SSSSSS..GT....',
  '.....GGgYYYYYYgGG.....',
  '.......GGYYYYGG.......',
  '.......GGGYYGGG.......',
  '.......GGGGGGGG.......',
  '.......gGGGGGGg.......',
  '.......BBBBBBBB.......',
  '.......PPPPPPPP.......',
  '.......PPP..PPP.......',
  '.......PPP..PPP.......',
  '.......PPP..PPP.......',
  '......OOOO..OOOO......',
];
const PALETTE = {
  R: hex('#ff3b3b'), // 赤旗
  r: hex('#b81e24'), // 赤旗の影
  W: hex('#ffffff'), // 白旗
  w: hex('#c8cde0'), // 白旗の影
  T: hex('#d08a48'), // 竿
  H: hex('#6b4226'), // 髪
  S: hex('#f6cfa6'), // 肌
  E: hex('#1b1f4a'), // 目
  M: hex('#b8503a'), // 口（笑顔）
  C: hex('#f2a08a'), // ほっぺ
  G: hex('#4fae5e'), // 制服
  g: hex('#3a8a49'), // 制服の影
  Y: hex('#ffc533'), // ネッカチーフ
  B: hex('#7a5a36'), // ベルト
  P: hex('#6d7fa3'), // ズボン
  O: hex('#8a5a32'), // 靴
};
const BG = hex('#1b1f4a'); // 夜空の紺
const SHADOW = hex('#11143a'); // 足元の影
const STAR = hex('#ffd84d');
const STAR_DIM = hex('#8f95c9');

// 画面全体を CANVAS×CANVAS マスとして、中央に SPRITE を置く
const CANVAS = 28;
const OFFSET = (CANVAS - SPRITE.length) / 2;
const STARS = [
  [2, 11, STAR], [25, 9, STAR_DIM], [24, 19, STAR], [3, 22, STAR_DIM], [13, 1, STAR_DIM], [22, 26, STAR_DIM],
];

/** u, v は 0〜1。scale を小さくすると絵が中央に縮む（マスカブルアイコンの安全域用） */
function scene(u, v, scale) {
  const x = (u - 0.5) / scale + 0.5;
  const y = (v - 0.5) / scale + 0.5;
  const cx = Math.floor(x * CANVAS);
  const cy = Math.floor(y * CANVAS);
  const sx = cx - OFFSET;
  const sy = cy - OFFSET;
  const ch = SPRITE[sy]?.[sx];
  if (ch && ch !== '.') return PALETTE[ch];
  // 足元の影
  if (sy === SPRITE.length && sx >= 5 && sx <= 16) return SHADOW;
  for (const [px, py, color] of STARS) if (cx === px && cy === py) return color;
  return BG;
}

const rounded = (u, v, r) => {
  const dx = Math.max(r - u, 0, u - (1 - r));
  const dy = Math.max(r - v, 0, v - (1 - r));
  return dx * dx + dy * dy <= r * r;
};

const icon = (scale, round) => (u, v) => {
  if (round && !rounded(u, v, 0.18)) return NONE;
  return scene(u, v, scale);
};

writeFileSync(join(outDir, 'icon-192.png'), png(192, icon(1, true)));
writeFileSync(join(outDir, 'icon-512.png'), png(512, icon(1, true)));
// マスカブル: 端末が円や角丸で切り抜くので、絵を中央の安全域（直径 80%）に収める
writeFileSync(join(outDir, 'icon-maskable-512.png'), png(512, icon(0.7, false)));
// iPhone は自分で角を丸めるので四角のまま
writeFileSync(join(outDir, 'apple-touch-icon.png'), png(180, icon(1, false)));
writeFileSync(join(outDir, 'favicon.png'), png(64, icon(1, true)));
console.log('icons written to', outDir);
