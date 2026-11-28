/**
 * 動きのある原画（0と11）のジェスチャー判定。
 * 座標は送信パッド上のピクセル。
 */

export interface Point {
  x: number;
  y: number;
}

/**
 * 0: 1本の指で円を描いたか。
 * 軌跡の外接矩形の中心まわりに、合計 minDegrees 以上回っていれば円とみなす。
 */
export function isCircleGesture(path: readonly Point[], padSize: number, minDegrees = 300): boolean {
  if (path.length < 8) return false;
  const xs = path.map((p) => p.x);
  const ys = path.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  // 小さすぎる円は誤タッチとみなす
  if (maxX - minX < padSize * 0.2 || maxY - minY < padSize * 0.2) return false;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let total = 0;
  let prev = Math.atan2(path[0].y - cy, path[0].x - cx);
  for (let i = 1; i < path.length; i++) {
    const a = Math.atan2(path[i].y - cy, path[i].x - cx);
    let d = a - prev;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    total += d;
    prev = a;
  }
  return Math.abs((total * 180) / Math.PI) >= minDegrees;
}

export interface Swipe {
  start: Point;
  end: Point;
  /** 指を離した時刻（ミリ秒） */
  endedAt: number;
}

/**
 * 11: 2本の指で同時に左上→右下へスワイプしたか（v0 と同じ条件）。
 * 両方の指が横・縦ともにパッドの 1/3 以上動き、離した時刻の差が withinMs 以内。
 */
export function isDiagonalSwipe(a: Swipe, b: Swipe, padSize: number, withinMs: number): boolean {
  const moved = (s: Swipe) => s.end.x - s.start.x >= padSize / 3 && s.end.y - s.start.y >= padSize / 3;
  return moved(a) && moved(b) && Math.abs(a.endedAt - b.endedAt) <= withinMs;
}
