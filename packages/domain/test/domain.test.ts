import { describe, expect, it } from 'vitest';
import {
  LONG_KANA_WEIGHT,
  MIN_GAP_MS,
  MIN_POSE_MS,
  MODES,
  applyReadSpeedFactor,
  gameRule,
  isGameOver,
  judgeGame,
  kanaBandItems,
  levelOf,
  levelRow,
  sentencesInRange,
  startGame,
  tickGame,
  type LevelRow,
  type ModeId,
  KANA,
  NUMBER_POSE_IDS,
  POSES,
  buildTimeline,
  compareLetters,
  confusions,
  DEFAULT_SPEED,
  getArea,
  isCircleGesture,
  isDiagonalSwipe,
  itemStats,
  kanaChartGroups,
  kanaFromSignals,
  pickFresh,
  freshness,
  pickSeries,
  READ_SPEEDS,
  withReadSpeed,
  poseFromAreas,
  toSignalLetters,
  validateSignalText,
  weakWeight,
  type Point,
} from '../src';

describe('原画とカナのデータ', () => {
  it('原画は17個（原姿＋16）', () => {
    expect(POSES).toHaveLength(17);
    expect(NUMBER_POSE_IDS).toHaveLength(16);
  });

  it('カナは46文字＋濁点・半濁点', () => {
    expect(KANA).toHaveLength(48);
  });

  it('カナの原画の並びに重複がない', () => {
    const keys = KANA.map((k) => k.signals.join(','));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('カナに0と原姿は使わない', () => {
    for (const k of KANA) {
      expect(k.signals).not.toContain('0');
      expect(k.signals).not.toContain('-');
    }
  });

  it('送信のエリアの組み合わせが原画どうしで重ならない', () => {
    const seen = new Map<string, string>();
    for (const p of POSES) {
      for (const [a, b] of p.areaSets) {
        const key = `${Math.min(a, b)},${Math.max(a, b)}`;
        expect(seen.get(key), `${key} が ${seen.get(key)} と ${p.id} で重複`).toBeUndefined();
        seen.set(key, p.id);
      }
    }
  });

  it('ジェスチャーの原画（0と11）以外は、エリアの組み合わせがある', () => {
    for (const p of POSES) {
      if (p.gesture) expect(p.areaSets).toHaveLength(0);
      else expect(p.areaSets.length).toBeGreaterThan(0);
    }
  });

  it('原画の並びからカナを探せる', () => {
    expect(kanaFromSignals(['9', '3'])).toBe('ア');
    expect(kanaFromSignals(['1', '逆2', '1'])).toBe('エ');
    expect(kanaFromSignals(['13'])).toBe('゛');
    expect(kanaFromSignals(['9'])).toBe('フ');
    expect(kanaFromSignals(['2', '2'])).toBeUndefined();
  });

  it('手旗早見表の並びは、早見表と同じ順で全文字を含む', () => {
    const groups = kanaChartGroups();
    expect(groups.map((g) => g.first)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14']);
    expect(groups.flatMap((g) => g.items).length).toBe(KANA.length);
    const order = (first: string) => groups.find((g) => g.first === first)!.items.map((k) => k.kana).join('');
    // 逆2 は 2 の後ろ、最初の原画だけの文字が先頭
    expect(order('1')).toBe('オスホエナヒヲサ');
    expect(order('7')).toBe('レチケムロ');
    expect(order('9')).toBe('フユネアヌマセ');
  });
});

describe('問題文を送る文字の並びに直す', () => {
  it('ひらがなをカタカナにする', () => {
    expect(toSignalLetters('てばた')).toEqual(['テ', 'ハ', '゛', 'タ']);
  });

  it('濁音・半濁音を分ける', () => {
    expect(toSignalLetters('ガパヴ')).toEqual(['カ', '゛', 'ハ', '゜', 'ウ', '゛']);
  });

  it('小さい文字を普通の大きさにする', () => {
    expect(toSignalLetters('きゃっぷ')).toEqual(['キ', 'ヤ', 'ツ', 'フ', '゜']);
  });

  it('送れない文字はエラーにする', () => {
    const r = validateSignalText('きゃんぷふぁいやー 1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.invalidChars).toEqual(['ー', ' ', '1']);
  });

  it('文字ごとの正誤を位置で比べる', () => {
    expect(compareLetters(['ア', 'イ', 'ウ'], ['ア', 'エ'])).toEqual([true, false, false]);
  });
});

describe('送信のエリア判定', () => {
  it('v0 と同じ区切りでエリアを返す', () => {
    const W = 400;
    expect(getArea(10, 10, W, W)).toBe(1);
    expect(getArea(390, 10, W, W)).toBe(4);
    expect(getArea(10, 200, W, W)).toBe(5);
    expect(getArea(150, 200, W, W)).toBe(6);
    expect(getArea(250, 200, W, W)).toBe(6);
    expect(getArea(390, 200, W, W)).toBe(8);
    expect(getArea(150, 390, W, W)).toBe(10);
    expect(getArea(390, 390, W, W)).toBe(12);
  });

  it('エリアの組み合わせから原画を探す（順不同）', () => {
    expect(poseFromAreas(10, 11)).toBe('-');
    expect(poseFromAreas(11, 10)).toBe('-');
    expect(poseFromAreas(3, 10)).toBe('2');
    expect(poseFromAreas(8, 8)).toBe('6');
    expect(poseFromAreas(4, 8)).toBe('6');
    expect(poseFromAreas(6, 6)).toBe('5');
    expect(poseFromAreas(1, 2)).toBeUndefined();
  });
});

describe('ジェスチャー判定', () => {
  const circle = (turns: number, r = 100): Point[] =>
    Array.from({ length: 40 }, (_, i) => {
      const a = (i / 39) * turns * 2 * Math.PI;
      return { x: 200 + r * Math.cos(a), y: 200 + r * Math.sin(a) };
    });

  it('ほぼ1周なら0', () => {
    expect(isCircleGesture(circle(0.9), 400)).toBe(true);
  });

  it('半周では0にならない', () => {
    expect(isCircleGesture(circle(0.5), 400)).toBe(false);
  });

  it('小さすぎる円は0にならない', () => {
    expect(isCircleGesture(circle(1, 20), 400)).toBe(false);
  });

  it('2本指の左上→右下スワイプは11', () => {
    const s = (t: number) => ({ start: { x: 0, y: 0 }, end: { x: 200, y: 200 }, endedAt: t });
    expect(isDiagonalSwipe(s(1000), s(1200), 400, 500)).toBe(true);
    expect(isDiagonalSwipe(s(1000), s(1800), 400, 500)).toBe(false);
    const short = { start: { x: 0, y: 0 }, end: { x: 50, y: 200 }, endedAt: 1000 };
    expect(isDiagonalSwipe(s(1000), short, 400, 500)).toBe(false);
  });
});

describe('読み取りのタイムライン', () => {
  it('文字ごとに原画を並べ、原姿で区切る', () => {
    const t = buildTimeline(['ア', 'ク'], DEFAULT_SPEED);
    expect(t.map((s) => s.pose)).toEqual(['9', '3', '-', '11', '-']);
    expect(t.map((s) => s.letterIndex)).toEqual([0, 0, 0, 1, 1]);
    expect(t[2]).toMatchObject({ isGap: true, ms: DEFAULT_SPEED.gapMs });
  });

  it('速さを選ぶと、原画と区切りの長さだけが変わる。普通は既定と同じ', () => {
    expect(READ_SPEEDS.map((r) => r.label)).toEqual(['ゆっくり', '普通', '速い']);
    expect(withReadSpeed(DEFAULT_SPEED, 'normal')).toEqual(DEFAULT_SPEED);
    const slow = withReadSpeed(DEFAULT_SPEED, 'slow');
    const fast = withReadSpeed(DEFAULT_SPEED, 'fast');
    expect(slow.poseMs).toBeGreaterThan(DEFAULT_SPEED.poseMs);
    expect(fast.poseMs).toBeLessThan(DEFAULT_SPEED.poseMs);
    expect(fast.holdMs).toBe(DEFAULT_SPEED.holdMs);
    expect(buildTimeline(['ア'], fast)[0].ms).toBe(fast.poseMs);
  });
});

describe('集計と苦手の重み', () => {
  const attempts = [
    { item: 'ア', answer: 'ア', correct: true, ms: 1000 },
    { item: 'ア', answer: 'ア', correct: true, ms: 2000 },
    { item: 'イ', answer: 'ナ', correct: false, ms: 3000 },
    { item: 'イ', answer: 'ナ', correct: false, ms: 3000 },
  ];

  it('文字ごとに集計する', () => {
    const s = itemStats(attempts);
    expect(s.get('ア')).toMatchObject({ n: 2, correct: 2, avgMs: 1500 });
    expect(s.get('イ')).toMatchObject({ n: 2, correct: 0, avgMs: undefined });
  });

  it('間違いが多い文字ほど重い。未出題も重め', () => {
    const s = itemStats(attempts);
    expect(weakWeight(s.get('イ'))).toBeGreaterThan(weakWeight(s.get('ア')));
    expect(weakWeight(undefined)).toBeGreaterThan(weakWeight(s.get('ア')));
  });

  it('取り違えを数える', () => {
    expect(confusions(attempts)).toEqual([{ expected: 'イ', actual: 'ナ', count: 2 }]);
  });

  it('同じものが続かないように選ぶ', () => {
    const series = pickSeries(['a', 'b', 'c'], 50);
    for (let i = 1; i < series.length; i++) expect(series[i]).not.toBe(series[i - 1]);
  });
});

describe('出題の頻度の調整', () => {
  /** 毎回同じ結果になる乱数 */
  const seeded = (seed: number) => () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const items = Array.from({ length: 16 }, (_, i) => String(i));

  it('直前は0、最近出たものは低く、しばらく出ていないものは高い', () => {
    expect(freshness(1, 16)).toBe(0);
    expect(freshness(3, 16)).toBeLessThan(freshness(6, 16));
    expect(freshness(6, 16)).toBeLessThan(1);
    expect(freshness(8, 16)).toBe(1);
    expect(freshness(20, 16)).toBeGreaterThan(1);
    expect(freshness(Infinity, 16)).toBe(10);
  });

  it('セットをまたいでも、直前と同じものは出ない', () => {
    for (let s = 1; s <= 200; s++) {
      const [first] = pickFresh(['a', 'b', 'c'], 1, { history: ['b', 'a'], rand: seeded(s) });
      expect(first).not.toBe('a');
    }
  });

  it('まだ出ていないものが出やすい', () => {
    const counts = new Map<string, number>();
    const history = items.filter((x) => x !== '7');
    for (let s = 1; s <= 2000; s++) {
      const [x] = pickFresh(items, 1, { history, rand: seeded(s) });
      counts.set(x, (counts.get(x) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    expect(top).toBe('7');
  });

  it('完全なランダムより、しばらく出ないものと、セット内の重複が減る', () => {
    const measure = (pick: (history: string[], rand: () => number) => string[]) => {
      const rand = seeded(42);
      const history: string[] = [];
      let dupInSet = 0;
      for (let set = 0; set < 300; set++) {
        const qs = pick(history, rand);
        dupInSet += qs.length - new Set(qs).size;
        history.push(...qs);
      }
      // ある問題が次に出るまでの最大の間隔
      const last = new Map<string, number>();
      let maxGap = 0;
      history.forEach((x, i) => {
        maxGap = Math.max(maxGap, i - (last.get(x) ?? -1));
        last.set(x, i);
      });
      return { dupInSet, maxGap };
    };
    const fresh = measure((history, rand) => pickFresh(items, 10, { history, rand }));
    const random = measure((_h, rand) => Array.from({ length: 10 }, () => items[Math.floor(rand() * items.length)]));
    // 300セット（3000問）で、間隔の最大は 157 → 49、セット内の重複は 724 → 94
    expect(fresh.maxGap).toBeLessThan(random.maxGap / 3);
    expect(fresh.dupInSet).toBeLessThan(random.dupInSet / 5);
  });

  it('unique なら同じセットに同じものを出さない', () => {
    const qs = pickFresh(['a', 'b', 'c', 'd'], 3, { unique: true, history: ['a'], rand: seeded(3) });
    expect(new Set(qs).size).toBe(3);
    expect(pickFresh(['a', 'b'], 5, { unique: true })).toHaveLength(2);
  });

  it('候補が1つでも止まらない', () => {
    expect(pickFresh(['a'], 3)).toEqual(['a', 'a', 'a']);
  });
});

describe('タイムアタック', () => {
  const rule = {
    startMs: 10_000,
    penaltyMs: 3_000,
    levelEvery: 2,
    levelUpBonusMs: 0,
    levels: [{ bonusMs: 2_000 }, { bonusMs: 1_000 }, { bonusMs: 500 }],
  };

  it('正解数でレベルが決まり、最後の行より先は最後の行のまま', () => {
    expect([0, 1, 2, 3, 4, 5, 100].map((c) => levelOf(rule, c))).toEqual([1, 1, 2, 2, 3, 3, 3]);
    expect(levelRow(rule, 3).bonusMs).toBe(500);
    expect(levelRow(rule, 9).bonusMs).toBe(500);
  });

  it('増える時間は答える時点のレベルの値', () => {
    // 正解1のとき（レベル1）に正解 → レベル2に上がるが、増えるのはレベル1の2秒
    let s = { remainingMs: 5_000, score: 1, correct: 1, answered: 1 };
    s = judgeGame(s, rule, true, 1);
    expect(s.remainingMs).toBe(7_000);
    expect(levelOf(rule, s.correct)).toBe(2);
    s = judgeGame(s, rule, true, 1);
    expect(s.remainingMs).toBe(8_000);
  });

  it('時間切れのあとに正解しても、時間は戻らない', () => {
    const s = judgeGame({ remainingMs: 0, score: 3, correct: 3, answered: 4 }, rule, true, 1);
    expect(s).toEqual({ remainingMs: 0, score: 3, correct: 3, answered: 5 });
  });

  it('レベルが上がる正解では、レベルアップの加算も足す（最後のレベルより先は足さない）', () => {
    const r = { ...rule, startMs: 60_000, levelUpBonusMs: 5_000 };
    // 正解1 → 2 でレベル2へ: 2秒 + 5秒
    let s = judgeGame({ remainingMs: 10_000, score: 1, correct: 1, answered: 1 }, r, true, 1);
    expect(s.remainingMs).toBe(17_000);
    // 正解2 → 3 はレベルが変わらない: 1秒だけ
    s = judgeGame(s, r, true, 1);
    expect(s.remainingMs).toBe(18_000);
    // 正解5 → 6 は最後のレベルより先なので足さない
    s = judgeGame({ remainingMs: 10_000, score: 5, correct: 5, answered: 5 }, r, true, 1);
    expect(s.remainingMs).toBe(10_500);
  });

  it('正解しても最初の持ち時間を超えない', () => {
    const s = judgeGame({ remainingMs: 9_500, score: 0, correct: 0, answered: 0 }, rule, true, 1);
    expect(s.remainingMs).toBe(10_000);
  });

  it('不正解で時間が減り、得点は入らない。0より下にならない', () => {
    const s = judgeGame(startGame(rule), rule, false, 4);
    expect(s).toEqual({ remainingMs: 7_000, score: 0, correct: 0, answered: 1 });
    const t = judgeGame(tickGame(s, 6_000), rule, false, 1);
    expect(t.remainingMs).toBe(0);
    expect(isGameOver(t)).toBe(true);
  });

  /**
   * カナ送信は、原画ごとの長押しと、原姿に戻す長押しが要る。
   * その範囲の出やすさで平均した、いちばん短い時間（考える時間は0とする）
   */
  const kanaSendFastestMs = (row: LevelRow) => {
    const { items, weightOf } = kanaBandItems(row.kanaBand);
    const len = new Map(KANA.map((k) => [k.kana, k.signals.length]));
    const total = items.reduce((s, k) => s + weightOf(k), 0);
    return items.reduce((s, k) => s + weightOf(k) * ((len.get(k) ?? 1) + 1) * DEFAULT_SPEED.holdMs, 0) / total;
  };

  /** 1問にかかるいちばん短い時間（全問正解で回し続ける） */
  const fastestMs = (mode: ModeId, row: LevelRow) => {
    if (mode.startsWith('sentence')) {
      const letters = row.letters?.min ?? 2;
      return letters * (mode.endsWith('read') ? 500 : 1_000);
    }
    if (mode === 'kana-send') return kanaSendFastestMs(row);
    return 800;
  };

  it.each(MODES.map((m) => m.id))('%s: どんなに速くても必ず終わる', (mode) => {
    const r = gameRule(mode);
    const last = r.levels[r.levels.length - 1];
    expect(last.bonusMs).toBeLessThan(fastestMs(mode, last));
    let s = startGame(r);
    let n = 0;
    while (!isGameOver(s) && n < 100_000) {
      const row = levelRow(r, levelOf(r, s.correct));
      // 答える前に時間が切れたら、そこで終わる（アプリと同じ）
      s = tickGame(s, fastestMs(mode, row));
      if (isGameOver(s)) break;
      s = judgeGame(s, r, true, 1);
      n++;
    }
    expect(isGameOver(s)).toBe(true);
    expect(n).toBeLessThan(10_000);
  });

  it('読み取りの表示速度に倍率を掛け、下限より短くしない', () => {
    const fast = withReadSpeed(DEFAULT_SPEED, 'fast');
    const s = applyReadSpeedFactor(fast, 0.6);
    expect(s.poseMs).toBe(Math.max(MIN_POSE_MS, Math.round(fast.poseMs * 0.6)));
    expect(s.gapMs).toBe(Math.max(MIN_GAP_MS, Math.round(fast.gapMs * 0.6)));
    expect(applyReadSpeedFactor({ ...fast, poseMs: 500, gapMs: 300 }, 0.5)).toMatchObject({
      poseMs: MIN_POSE_MS,
      gapMs: MIN_GAP_MS,
    });
    expect(applyReadSpeedFactor(fast, 1)).toBe(fast);
  });

  it('カナの範囲: short では3原画のカナが出ない。longMore は3原画を出やすくする', () => {
    const short = kanaBandItems('short');
    expect(short.items).not.toContain('エ');
    expect(short.items).toContain('ア');
    expect(short.items).toContain('゛');
    expect(kanaBandItems('all').items).toHaveLength(KANA.length);
    const more = kanaBandItems('longMore');
    expect(more.weightOf('エ')).toBe(LONG_KANA_WEIGHT);
    expect(more.weightOf('ア')).toBe(1);
  });

  it('文章の範囲: 範囲内の文字数だけ。なければ上を先に広げ、それでもなければ重複を許す', () => {
    const items = ['ab', 'abc', 'abcd', 'abcdefgh'];
    const len = (x: string) => x.length;
    expect(sentencesInRange(items, len, { min: 3, max: 4 })).toEqual(['abc', 'abcd']);
    // 3〜4 が使用済み → 上に1文字広げても 5 はない → 下にも広げて 2 が入る
    const used = (x: string) => x === 'abc' || x === 'abcd';
    expect(sentencesInRange(items, len, { min: 3, max: 4 }, used)).toEqual(['ab']);
    // 7〜 は 8文字が入る
    expect(sentencesInRange(items, len, { min: 7, max: 99 })).toEqual(['abcdefgh']);
    // 5〜6 はない → 上に広げて 8 が先に見つかる前に、下の 4 も同じ広げ方で入る
    expect(sentencesInRange(items, len, { min: 5, max: 6 })).toEqual(['abcd']);
    // 全部使用済みなら重複を許す
    expect(sentencesInRange(items, len, { min: 2, max: 2 }, () => true)).toEqual(['ab']);
  });
});
