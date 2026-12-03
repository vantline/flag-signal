import type { SpeedProfile } from '@flag-signal/domain';
import type { AttemptRecord } from '../../lib/db';

/** 記録のうち、各問題の画面が決める部分 */
export type AttemptDraft = Omit<AttemptRecord, 'id' | 'ts' | 'sessionId' | 'mode' | 'speed'>;

export interface QuestionOutcome {
  correct: boolean;
  ms: number;
  /** 結果画面に出す問題の表記 */
  label: string;
  records: AttemptDraft[];
}

export interface RunnerProps<Q> {
  question: Q;
  speed: SpeedProfile;
  /** 判定が決まった時点で呼ぶ（記録の保存用） */
  onJudged: (outcome: QuestionOutcome) => void;
  /** 次の問題へ進むときに呼ぶ */
  onDone: (outcome: QuestionOutcome) => void;
  /** 時間の計測を始めたときに呼ぶ（タイムアタックの持ち時間を減らし始める） */
  onClockStart?: () => void;
  /** ヒントを出さない（タイムアタック） */
  noHint?: boolean;
}
