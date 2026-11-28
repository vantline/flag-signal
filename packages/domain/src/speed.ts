import { getKana } from './kana';
import type { PoseId } from './poses';

/**
 * 速度設定（concept 9章）。速さに関わる数字はすべてここにまとめる。
 * v1 は全員 DEFAULT_SPEED。将来は記録から人ごとに計算して差し込む。
 */
export interface SpeedProfile {
  /** 読み取り: 原画1つを表示する時間 */
  poseMs: number;
  /** 読み取り: 字と字の区切り（原姿）の長さ */
  gapMs: number;
  /** 送信: 原画を確定するまでの長押し時間 */
  holdMs: number;
  /** 送信: ジェスチャーの判定時間（2本指の離すタイミングのずれ） */
  gestureMs: number;
}

export const DEFAULT_SPEED: SpeedProfile = {
  poseMs: 1200,
  gapMs: 800,
  holdMs: 400,
  gestureMs: 500,
};

export interface TimelineStep {
  pose: PoseId;
  ms: number;
  /** 何文字目か。区切りの原姿は直前の文字の番号 */
  letterIndex: number;
  isGap: boolean;
}

/** 読み取りで見せる原画の並び。文字ごとに原画を出し、最後に原姿で区切る */
export function buildTimeline(letters: readonly string[], speed: SpeedProfile): TimelineStep[] {
  const steps: TimelineStep[] = [];
  letters.forEach((letter, letterIndex) => {
    for (const pose of getKana(letter).signals) {
      steps.push({ pose, ms: speed.poseMs, letterIndex, isGap: false });
    }
    steps.push({ pose: '-', ms: speed.gapMs, letterIndex, isGap: true });
  });
  return steps;
}
