import type { PoseId } from './poses';

/** 手旗で送る1文字（カナ46文字＋濁点・半濁点） */
export interface KanaDef {
  kana: string;
  signals: PoseId[];
}

/**
 * カナと原画の対応表。
 * v0（legacy/game02.html）の定義を引き継ぐ。正解の元は「手旗早見表.drawio」。
 */
export const KANA: readonly KanaDef[] = [
  { kana: 'ア', signals: ['9', '3'] },
  { kana: 'イ', signals: ['3', '2'] },
  { kana: 'ウ', signals: ['6', '9'] },
  { kana: 'エ', signals: ['1', '逆2', '1'] },
  { kana: 'オ', signals: ['1', '2', '3'] },
  { kana: 'カ', signals: ['8', '3'] },
  { kana: 'キ', signals: ['6', '2'] },
  { kana: 'ク', signals: ['11'] },
  { kana: 'ケ', signals: ['7', '3'] },
  { kana: 'コ', signals: ['8', '1'] },
  { kana: 'サ', signals: ['1', '12'] },
  { kana: 'シ', signals: ['5', '7'] },
  { kana: 'ス', signals: ['1', '2', '5'] },
  { kana: 'セ', signals: ['9', '7'] },
  { kana: 'ソ', signals: ['5', '3'] },
  { kana: 'タ', signals: ['11', '5'] },
  { kana: 'チ', signals: ['7', '逆2'] },
  { kana: 'ツ', signals: ['12', '3'] },
  { kana: 'テ', signals: ['6', '3'] },
  { kana: 'ト', signals: ['2', '5'] },
  { kana: 'ナ', signals: ['1', '3'] },
  { kana: 'ニ', signals: ['6'] },
  { kana: 'ヌ', signals: ['9', '4'] },
  { kana: 'ネ', signals: ['9', '2', '1'] },
  { kana: 'ノ', signals: ['3'] },
  { kana: 'ハ', signals: ['10'] },
  { kana: 'ヒ', signals: ['1', '7'] },
  { kana: 'フ', signals: ['9'] },
  { kana: 'ヘ', signals: ['4'] },
  { kana: 'ホ', signals: ['1', '2', '10'] },
  { kana: 'マ', signals: ['9', '5'] },
  { kana: 'ミ', signals: ['6', '1'] },
  { kana: 'ム', signals: ['7', '5'] },
  { kana: 'メ', signals: ['3', '5'] },
  { kana: 'モ', signals: ['6', '7'] },
  { kana: 'ヤ', signals: ['8', '4'] },
  { kana: 'ユ', signals: ['9', '1'] },
  { kana: 'ヨ', signals: ['8', '6'] },
  { kana: 'ラ', signals: ['5', '9'] },
  { kana: 'リ', signals: ['12'] },
  { kana: 'ル', signals: ['3', '7'] },
  { kana: 'レ', signals: ['7'] },
  { kana: 'ロ', signals: ['7', '8'] },
  { kana: 'ワ', signals: ['2', '9'] },
  { kana: 'ヲ', signals: ['1', '9'] },
  { kana: 'ン', signals: ['5', '1'] },
  { kana: '゛', signals: ['13'] },
  { kana: '゜', signals: ['14'] },
];

const KANA_MAP = new Map(KANA.map((k) => [k.kana, k]));

export function getKana(kana: string): KanaDef {
  const k = KANA_MAP.get(kana);
  if (!k) throw new Error(`unknown kana: ${kana}`);
  return k;
}

export function isKana(v: string): boolean {
  return KANA_MAP.has(v);
}

/** 入力された原画の並びから1文字を探す。見つからなければ undefined */
export function kanaFromSignals(signals: readonly PoseId[]): string | undefined {
  const found = KANA.find(
    (k) => k.signals.length === signals.length && k.signals.every((s, i) => s === signals[i]),
  );
  return found?.kana;
}

/** 手旗早見表の1グループ（最初の原画が同じ文字のまとまり） */
export interface ChartGroup {
  first: PoseId;
  items: KanaDef[];
}

/** 早見表の並び順で使う原画の順位。逆2 は 2 の手前に置く */
const chartRank = (p: PoseId) => (p === '逆2' ? 1.5 : Number(p));

/**
 * 手旗早見表の並び。最初の原画ごとにまとめ、グループ内は原画の並びの辞書順
 * （最初の原画だけの文字が先頭）。手旗早見表.drawio と同じ順になる
 */
export function kanaChartGroups(): ChartGroup[] {
  const groups = new Map<PoseId, KanaDef[]>();
  for (const k of KANA) {
    const list = groups.get(k.signals[0]) ?? [];
    list.push(k);
    groups.set(k.signals[0], list);
  }
  const compare = (a: KanaDef, b: KanaDef) => {
    for (let i = 0; i < Math.max(a.signals.length, b.signals.length); i++) {
      if (a.signals[i] === undefined) return -1;
      if (b.signals[i] === undefined) return 1;
      const d = chartRank(a.signals[i]) - chartRank(b.signals[i]);
      if (d !== 0) return d;
    }
    return 0;
  };
  return [...groups.entries()]
    .sort(([a], [b]) => chartRank(a) - chartRank(b))
    .map(([first, items]) => ({ first, items: items.sort(compare) }));
}

/** 五十音表の並び（キーボードと分析のヒートマップ用）。空欄は null */
export const GOJUON_ROWS: readonly (string | null)[][] = [
  ['ア', 'イ', 'ウ', 'エ', 'オ'],
  ['カ', 'キ', 'ク', 'ケ', 'コ'],
  ['サ', 'シ', 'ス', 'セ', 'ソ'],
  ['タ', 'チ', 'ツ', 'テ', 'ト'],
  ['ナ', 'ニ', 'ヌ', 'ネ', 'ノ'],
  ['ハ', 'ヒ', 'フ', 'ヘ', 'ホ'],
  ['マ', 'ミ', 'ム', 'メ', 'モ'],
  ['ヤ', null, 'ユ', null, 'ヨ'],
  ['ラ', 'リ', 'ル', 'レ', 'ロ'],
  ['ワ', null, 'ヲ', null, 'ン'],
  ['゛', '゜', null, null, null],
];
