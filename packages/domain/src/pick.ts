/**
 * 出題の頻度の調整。完全なランダムだと同じものが続いたり、しばらく出ないものが
 * できたりするので、「最後に出てからどれだけ経ったか」で重みを変える。
 *
 * - 直前に出たものは出さない
 * - 最近出たものほど出にくい（全体の半分の数だけ経つまで、だんだん戻る）
 * - しばらく出ていないもの・まだ出ていないものは出やすい（経つほど強く、最大 STALE_BOOST 倍）
 *
 * 前のセットまでの出題（記録）も history として渡すので、セットをまたいでも効く。
 */

/** 最後に出てから経った問題数（1 = 直前）。出ていなければ Infinity */
export type Gap = number;

/** 出やすさの最大の倍率（しばらく出ていない・まだ出ていない） */
export const STALE_BOOST = 10;

/**
 * 経った問題数から出やすさの倍率を出す。n は候補の数。
 * - gap ≤ 1（直前）: 0
 * - gap < cool: 0 から 1 へだんだん戻す（最近出たものは出にくい）
 * - gap ≥ cool: (gap / cool)² で上げる（しばらく出ていない）。上限は STALE_BOOST
 */
export function freshness(gap: Gap, n: number): number {
  if (n <= 1) return 1;
  const cool = Math.max(2, Math.round(n / 2));
  if (gap <= 1) return 0;
  if (gap < cool) return ((gap - 1) / (cool - 1)) ** 2;
  if (!Number.isFinite(gap)) return STALE_BOOST;
  return Math.min(STALE_BOOST, (gap / cool) ** 2);
}

export interface FreshPickOptions<T> {
  /** 前のセットまでに出たもの（古い順）。記録から作る */
  history?: readonly T[];
  /** 苦手の重みなど、ほかの重み。freshness と掛け合わせる */
  weightOf?: (item: T) => number;
  /** セットの中で同じものを2回出さない（文章） */
  unique?: boolean;
  /** 同じものを判定するキー（既定は値そのもの） */
  keyOf?: (item: T) => unknown;
  rand?: () => number;
}

/** 出題の頻度を調整しながら count 個を選ぶ */
export function pickFresh<T>(items: readonly T[], count: number, opts: FreshPickOptions<T> = {}): T[] {
  const { weightOf = () => 1, unique = false, keyOf = (x: T) => x as unknown, rand = Math.random } = opts;
  const n = items.length;
  if (n === 0) return [];

  // 最後に出た位置。history の分は負の位置にする（古い記録は効かせすぎないよう、新しい方から 3n 個だけ見る）
  const lastAt = new Map<unknown, number>();
  const history = (opts.history ?? []).slice(-3 * n);
  history.forEach((x, i) => lastAt.set(keyOf(x), i - history.length));

  const out: T[] = [];
  const used = new Set<unknown>();
  const limit = unique ? Math.min(count, n) : count;
  for (let step = 0; step < limit; step++) {
    const candidates = unique ? items.filter((x) => !used.has(keyOf(x))) : items;
    const weights = candidates.map((x) => {
      const at = lastAt.get(keyOf(x));
      const gap = at === undefined ? Infinity : step - at;
      return freshness(gap, n) * weightOf(x);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    // すべて 0 になるとき（候補が少ないなど）は、重みなしで選ぶ
    const pick = total > 0 ? pickByWeight(candidates, weights, total, rand) : candidates[Math.floor(rand() * candidates.length)];
    out.push(pick);
    lastAt.set(keyOf(pick), step);
    used.add(keyOf(pick));
  }
  return out;
}

function pickByWeight<T>(items: readonly T[], weights: readonly number[], total: number, rand: () => number): T {
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  // 浮動小数の誤差で最後まで来たら、重みのある最後のものにする
  for (let i = items.length - 1; i >= 0; i--) if (weights[i] > 0) return items[i];
  return items[items.length - 1];
}
