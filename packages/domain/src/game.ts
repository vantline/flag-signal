import type { ModeId, Subject } from './modes';

/**
 * タイムアタック。持ち時間が0になるまでに、どれだけ正解できるかを競う。
 *
 * - 持ち時間は、問題を出し終えてから答えるまでの間だけ減る
 * - 正解すると bonusMs 増え、まちがえると penaltyMs 減る
 * - 得点は正解数。文章は、正解した文章の文字数（濁点・半濁点も1文字）
 */
export interface GameRule {
  /** 最初の持ち時間 */
  startMs: number;
  /** 正解で増える時間 */
  bonusMs: number;
  /** 不正解で減る時間 */
  penaltyMs: number;
}

/** 秒数は仮。あとで調整する */
export const GAME_RULES: Record<Subject, GameRule> = {
  number: { startMs: 30_000, bonusMs: 3_000, penaltyMs: 5_000 },
  kana: { startMs: 30_000, bonusMs: 4_000, penaltyMs: 5_000 },
  sentence: { startMs: 60_000, bonusMs: 15_000, penaltyMs: 10_000 },
};

export function gameRule(mode: ModeId): GameRule {
  return GAME_RULES[mode.split('-')[0] as Subject];
}

export interface GameState {
  remainingMs: number;
  score: number;
  /** 正解した問題の数 */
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

/** 1問の判定を反映する。points は正解したときの得点（文章なら文字数） */
export function judgeGame(state: GameState, rule: GameRule, correct: boolean, points: number): GameState {
  return {
    remainingMs: Math.max(0, state.remainingMs + (correct ? rule.bonusMs : -rule.penaltyMs)),
    score: state.score + (correct ? points : 0),
    correct: state.correct + (correct ? 1 : 0),
    answered: state.answered + 1,
  };
}

export function isGameOver(state: GameState): boolean {
  return state.remainingMs <= 0;
}
