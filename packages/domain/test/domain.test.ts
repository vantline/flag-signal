import { describe, expect, it } from 'vitest';
import {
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
  pickSeries,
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
    // 手旗早見表.drawio の並び（逆2 は 2 の手前、最初の原画だけの文字が先頭）
    expect(order('1')).toBe('エオスホナヒヲサ');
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
