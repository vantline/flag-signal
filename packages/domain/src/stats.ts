/**
 * 記録の集計と、苦手な文字を多めに出すための重み付け。
 */

export interface AttemptLike {
  item: string;
  answer: string;
  correct: boolean;
  ms: number;
}

export interface ItemStat {
  item: string;
  n: number;
  correct: number;
  /** 正解したときの平均回答時間（ミリ秒）。正解がなければ undefined */
  avgMs?: number;
  /** 少ない回数でも極端にならないよう補正した正答率 */
  smoothedAccuracy: number;
}

export function itemStats(attempts: readonly AttemptLike[]): Map<string, ItemStat> {
  const acc = new Map<string, { n: number; correct: number; msSum: number }>();
  for (const a of attempts) {
    const s = acc.get(a.item) ?? { n: 0, correct: 0, msSum: 0 };
    s.n++;
    if (a.correct) {
      s.correct++;
      s.msSum += a.ms;
    }
    acc.set(a.item, s);
  }
  const out = new Map<string, ItemStat>();
  for (const [item, s] of acc) {
    out.set(item, {
      item,
      n: s.n,
      correct: s.correct,
      avgMs: s.correct > 0 ? s.msSum / s.correct : undefined,
      smoothedAccuracy: (s.correct + 1) / (s.n + 2),
    });
  }
  return out;
}

/**
 * 出題の重み。まだ出ていない文字・間違いが多い文字・遅い文字ほど重くする。
 * medianMs は全体の正解時の回答時間の中央値。
 */
export function weakWeight(stat: ItemStat | undefined, medianMs?: number): number {
  if (!stat) return 2;
  let w = 0.5 + (1 - stat.smoothedAccuracy) * 4;
  if (medianMs && stat.avgMs && stat.avgMs > medianMs) {
    w += Math.min(1.5, stat.avgMs / medianMs - 1);
  }
  return w;
}

export function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** 重みに従ってランダムに1つ選ぶ */
export function pickWeighted<T>(items: readonly T[], weights: readonly number[], rand: () => number = Math.random): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}

/** 直前と同じものが続かないように、count 個を選ぶ */
export function pickSeries<T>(
  items: readonly T[],
  count: number,
  weightOf: (item: T) => number = () => 1,
  rand: () => number = Math.random,
): T[] {
  const out: T[] = [];
  for (let i = 0; i < count; i++) {
    const prev = out[out.length - 1];
    const candidates = items.length > 1 ? items.filter((x) => x !== prev) : items;
    out.push(pickWeighted(candidates, candidates.map(weightOf), rand));
  }
  return out;
}

export interface Confusion {
  expected: string;
  actual: string;
  count: number;
}

/** 取り違えの多い組み合わせ */
export function confusions(attempts: readonly AttemptLike[], limit = 10): Confusion[] {
  const m = new Map<string, Confusion>();
  for (const a of attempts) {
    if (a.correct || !a.answer) continue;
    const key = `${a.item}\u0000${a.answer}`;
    const c = m.get(key) ?? { expected: a.item, actual: a.answer, count: 0 };
    c.count++;
    m.set(key, c);
  }
  return [...m.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}
