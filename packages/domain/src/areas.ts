import { POSES, type PoseId } from './poses';

/**
 * 送信パッドの12エリア（後ろ姿で見た位置）。v0 と同じ区切り。
 *
 * ┌──┬──┬──┬──┐
 * │ 1│ 2│ 3│ 4│
 * ├──┼──┴──┼──┤
 * │ 5│  6  │ 8│
 * ├──┼──┬──┼──┤
 * │ 9│10│11│12│
 * └──┴──┴──┴──┘
 *
 * 横は4等分、縦は 1/4・1/2・1/4 に分ける。
 */
export function getArea(x: number, y: number, w: number, h: number): number {
  const col = Math.min(3, Math.max(0, Math.floor((x / w) * 4)));
  let area = col + 1;
  const ry = y / h;
  if (ry >= 0.75) area += 8;
  else if (ry >= 0.25) area += 4;
  if (area === 7) area = 6;
  return area;
}

/** エリアの組み合わせから原画を探す（順番は問わない） */
export function poseFromAreas(a: number, b: number): PoseId | undefined {
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  const found = POSES.find((p) => p.areaSets.some(([x, y]) => x === lo && y === hi));
  return found?.id;
}

/** マニュアル表示用。エリアの矩形（0〜1の比率） */
export function areaRect(area: number): { x: number; y: number; w: number; h: number } {
  const row = area <= 4 ? 0 : area <= 8 ? 1 : 2;
  const y = [0, 0.25, 0.75][row];
  const h = [0.25, 0.5, 0.25][row];
  if (row === 1) {
    if (area === 5) return { x: 0, y, w: 0.25, h };
    if (area === 6) return { x: 0.25, y, w: 0.5, h };
    return { x: 0.75, y, w: 0.25, h };
  }
  const col = (area - 1) % 4;
  return { x: col * 0.25, y, w: 0.25, h };
}

export const ALL_AREAS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12] as const;
