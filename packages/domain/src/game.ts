import { KANA } from './kana';
import type { ModeId } from './modes';
import type { SpeedProfile } from './speed';

/**
 * タイムアタック（docs/time-attack-difficulty.md）。持ち時間が0になるまでに、どれだけ正解できるかを競う。
 *
 * - 持ち時間は、問題を出し終えてから答えるまでの間だけ減る
 * - 正解すると、そのときのレベルの bonusMs だけ増える（最初の持ち時間を超えない）。まちがえると penaltyMs 減る
 * - レベルが上がる正解では、levelUpBonusMs も足す
 * - 正解数が増えるとレベルが上がり、増える時間が減って、問題が難しくなる。最後のレベルの増える時間は
 *   いちばん速い回答より短いので、どんなに速くても必ず終わる
 * - 得点は正解数。文章は、正解した文章の文字数（濁点・半濁点も1文字）
 */

/** ルールを大きく変えたら上げる。最高記録はバージョンごとに分けて残す */
export const GAME_RULE_VERSION = 2;

/** カナの出題範囲 */
export type KanaBand = 'short' | 'all' | 'longMore';

export interface LevelRow {
  /** 正解したときに増える時間 */
  bonusMs: number;
  /** 読み取りのみ: 原画と区切りの表示時間に掛ける倍率（1 = 選んだ速さのまま） */
  readSpeedFactor?: number;
  /** カナのみ: 出題の範囲 */
  kanaBand?: KanaBand;
  /** 文章のみ: 出題する文章の文字数の範囲（送る文字の並びに直したあとの数） */
  letters?: { min: number; max: number };
}

export interface GameRule {
  /** 最初の持ち時間。持ち時間はこれより増えない */
  startMs: number;
  /** 不正解で減る時間 */
  penaltyMs: number;
  /** 何問正解するごとにレベルが1つ上がるか */
  levelEvery: number;
  /** レベルが上がったときに、正解の加算に足す時間（最初の持ち時間は超えない） */
  levelUpBonusMs: number;
  /** レベル1から順に。最後の行より先は、最後の行のまま続く */
  levels: LevelRow[];
}

/** 文章の文字数の上限（「7〜」「8〜」の上限） */
const MAX_LETTERS = 99;

/** 秒の表から行を作る */
const rows = (bonusSec: number[], extra: (i: number) => Omit<LevelRow, 'bonusMs'> = () => ({})): LevelRow[] =>
  bonusSec.map((s, i) => ({ bonusMs: Math.round(s * 1000), ...extra(i) }));

const READ_FACTOR_10 = [1.0, 1.0, 0.9, 0.9, 0.8, 0.8, 0.7, 0.7, 0.6, 0.6];
const KANA_BAND_10: KanaBand[] = ['short', 'all', 'all', ...Array<KanaBand>(7).fill('longMore')];
const SENTENCE_LETTERS_7 = [
  { min: 2, max: 3 },
  { min: 3, max: 4 },
  { min: 4, max: 5 },
  { min: 5, max: 6 },
  { min: 6, max: 8 },
  { min: 7, max: MAX_LETTERS },
  { min: 8, max: MAX_LETTERS },
];

/** 数字はすべて仮。隊の子に遊んでもらって調整する */
export const GAME_RULES: Record<ModeId, GameRule> = {
  'number-read': {
    startMs: 30_000,
    penaltyMs: 3_000,
    levelEvery: 8,
    levelUpBonusMs: 5_000,
    // 数字読み取りは静止した姿を見せるので、表示倍率は今は効かない（表には仕様のとおり持たせておく）
    levels: rows([2, 1.8, 1.6, 1.4, 1.2, 1, 0.8, 0.6, 0.4, 0.2], (i) => ({ readSpeedFactor: READ_FACTOR_10[i] })),
  },
  'number-send': {
    startMs: 30_000,
    penaltyMs: 3_000,
    levelEvery: 8,
    levelUpBonusMs: 5_000,
    levels: rows([2, 1.8, 1.6, 1.4, 1.2, 1, 0.8, 0.6, 0.4, 0.2]),
  },
  'kana-read': {
    startMs: 30_000,
    penaltyMs: 3_000,
    levelEvery: 8,
    levelUpBonusMs: 5_000,
    // 最後の行は、いちばん速い回答（0.8秒）より短くする
    levels: rows([2, 1.8, 1.6, 1.4, 1.2, 1, 0.8, 0.6, 0.4, 0.2], (i) => ({
      kanaBand: KANA_BAND_10[i],
      readSpeedFactor: READ_FACTOR_10[i],
    })),
  },
  'kana-send': {
    startMs: 30_000,
    penaltyMs: 3_000,
    levelEvery: 8,
    levelUpBonusMs: 5_000,
    // 最後の行は、いちばん速い回答より短くする。カナ送信は原画と原姿の長押しが要るので、
    // 3原画が出やすい最後のレベルの平均（約1.23秒）より短ければよい
    levels: rows([3.5, 3.3, 2.9, 2.6, 2.3, 2, 1.8, 1.6, 1.4, 1.2], (i) => ({ kanaBand: KANA_BAND_10[i] })),
  },
  'sentence-read': {
    startMs: 60_000,
    penaltyMs: 5_000,
    levelEvery: 4,
    levelUpBonusMs: 10_000,
    levels: rows([15, 13, 11, 9, 7, 5, 3], (i) => ({
      letters: SENTENCE_LETTERS_7[i],
      readSpeedFactor: [1.0, 1.0, 0.9, 0.9, 0.8, 0.7, 0.6][i],
    })),
  },
  'sentence-send': {
    startMs: 60_000,
    penaltyMs: 10_000,
    levelEvery: 5,
    levelUpBonusMs: 10_000,
    levels: rows([18, 16, 14, 12, 10, 8, 5], (i) => ({ letters: SENTENCE_LETTERS_7[i] })),
  },
};

export function gameRule(mode: ModeId): GameRule {
  return GAME_RULES[mode];
}

/** 正解数からレベル（1始まり）を出す */
export function levelOf(rule: GameRule, correct: number): number {
  return Math.min(Math.floor(correct / rule.levelEvery), rule.levels.length - 1) + 1;
}

/** そのレベルの行 */
export function levelRow(rule: GameRule, level: number): LevelRow {
  return rule.levels[Math.min(Math.max(level, 1), rule.levels.length) - 1];
}

export interface GameState {
  remainingMs: number;
  score: number;
  /** 正解した問題の数（レベルはこれで決まる） */
  correct: number;
  /** 答えた問題の数 */
  answered: number;
}

export function startGame(rule: GameRule): GameState {
  return { remainingMs: rule.startMs, score: 0, correct: 0, answered: 0 };
}

/** 時間を進める（0 より下にはしない） */
export function tickGame(state: GameState, ms: number): GameState {
  return { ...state, remainingMs: Math.max(0, state.remainingMs - Math.max(0, ms)) };
}

/**
 * 1問の判定を反映する。points は正解したときの得点（文章なら文字数）。
 * 増える時間は、答える時点のレベル（正解する前の正解数）で決める
 */
export function judgeGame(state: GameState, rule: GameRule, correct: boolean, points: number): GameState {
  // 時間切れのあとに答えても、時間は戻らない
  if (isGameOver(state)) return { ...state, answered: state.answered + 1 };
  const before = levelOf(rule, state.correct);
  const levelUp = correct && levelOf(rule, state.correct + 1) > before ? rule.levelUpBonusMs : 0;
  const bonus = levelRow(rule, before).bonusMs + levelUp;
  return {
    remainingMs: correct
      ? Math.min(rule.startMs, state.remainingMs + bonus)
      : Math.max(0, state.remainingMs - rule.penaltyMs),
    score: state.score + (correct ? points : 0),
    correct: state.correct + (correct ? 1 : 0),
    answered: state.answered + 1,
  };
}

export function isGameOver(state: GameState): boolean {
  return state.remainingMs <= 0;
}

// --- 読み取りの表示速度 ---

/** 表示時間の下限。速い × 0.6 でも見えなくならないように */
export const MIN_POSE_MS = 450;
export const MIN_GAP_MS = 300;

/** 選んだ速さに、レベルの倍率を掛ける */
export function applyReadSpeedFactor(speed: SpeedProfile, factor = 1): SpeedProfile {
  if (factor === 1) return speed;
  return {
    ...speed,
    poseMs: Math.max(MIN_POSE_MS, Math.round(speed.poseMs * factor)),
    gapMs: Math.max(MIN_GAP_MS, Math.round(speed.gapMs * factor)),
  };
}

// --- カナの出題範囲 ---

/** longMore で、3原画のカナを出やすくする倍率 */
export const LONG_KANA_WEIGHT = 3;

/** その範囲で出すカナと、出やすさの重み（゛゜は1原画として数える） */
export function kanaBandItems(band: KanaBand = 'all'): { items: string[]; weightOf: (kana: string) => number } {
  const len = new Map(KANA.map((k) => [k.kana, k.signals.length]));
  const items = KANA.filter((k) => band !== 'short' || k.signals.length <= 2).map((k) => k.kana);
  const weightOf = band === 'longMore' ? (k: string) => ((len.get(k) ?? 0) >= 3 ? LONG_KANA_WEIGHT : 1) : () => 1;
  return { items, weightOf };
}

// --- 文章の出題範囲 ---

/**
 * 文字数の範囲に入る文章を返す。出せるものがなければ範囲を1文字ずつ広げる
 * （上に広げるのを先に試す）。それでもなければ、使った文章も含めて同じように探す
 */
export function sentencesInRange<T>(
  items: readonly T[],
  lengthOf: (item: T) => number,
  range: { min: number; max: number },
  used: (item: T) => boolean = () => false,
): T[] {
  if (items.length === 0) return [];
  const longest = Math.max(...items.map(lengthOf));
  const search = (ok: (item: T) => boolean) => {
    const inRange = (min: number, max: number) =>
      items.filter((x) => ok(x) && lengthOf(x) >= min && lengthOf(x) <= max);
    let found = inRange(range.min, range.max);
    for (let k = 1; found.length === 0 && (range.min - k >= 1 || range.max + k <= longest); k++) {
      found = inRange(range.min, range.max + k);
      if (found.length === 0) found = inRange(range.min - k, range.max + k);
    }
    return found;
  };
  const fresh = search((x) => !used(x));
  return fresh.length > 0 ? fresh : search(() => true);
}
