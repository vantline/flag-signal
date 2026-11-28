import {
  KANA,
  NUMBER_POSE_IDS,
  itemStats,
  median,
  pickSeries,
  weakWeight,
  type ModeDef,
  type PoseId,
} from '@flag-signal/domain';
import { loadAttempts, type AttemptKind, type AttemptRecord } from './db';
import { fileQuestionSource, type QuestionWithLetters } from './questions';

export type QuizItem =
  | { kind: 'pose'; pose: PoseId }
  | { kind: 'kana'; kana: string }
  | { kind: 'sentence'; q: QuestionWithLetters };

/** 読み取り／送信ごとに、文字ごとの苦手の重みを作る */
export function weightsFor(attempts: AttemptRecord[], kind: AttemptKind, direction: ModeDef['direction']) {
  const rel = attempts.filter((a) => a.kind === kind && a.mode.endsWith(direction));
  const stats = itemStats(rel);
  const med = median(rel.filter((a) => a.correct).map((a) => a.ms));
  return (item: string) => weakWeight(stats.get(item), med);
}

/** 1セット分の問題を作る。weak のときは苦手な文字を多めに出す */
export async function generateQuestions(mode: ModeDef, weak: boolean): Promise<QuizItem[]> {
  const attempts = weak ? await loadAttempts() : [];
  switch (mode.subject) {
    case 'number': {
      const w = weak ? weightsFor(attempts, 'pose', mode.direction) : undefined;
      // 送信の0はジェスチャーなので出題する。読み取りも同じく16個から
      return pickSeries(NUMBER_POSE_IDS, mode.setSize, w).map((pose) => ({ kind: 'pose', pose }));
    }
    case 'kana': {
      const w = weak ? weightsFor(attempts, 'kana', mode.direction) : undefined;
      return pickSeries(
        KANA.map((k) => k.kana),
        mode.setSize,
        w,
      ).map((kana) => ({ kind: 'kana', kana }));
    }
    case 'sentence': {
      const all = await fileQuestionSource.list();
      const w = weak ? weightsFor(attempts, 'kana', mode.direction) : undefined;
      const sentenceWeight = (q: QuestionWithLetters) =>
        w ? q.letters.reduce((s, l) => s + w(l), 0) / q.letters.length : 1;
      // 文章は同じセットの中で重複させない
      const picked: QuestionWithLetters[] = [];
      let pool = [...all];
      for (let i = 0; i < Math.min(mode.setSize, all.length); i++) {
        const [q] = pickSeries(pool, 1, sentenceWeight);
        picked.push(q);
        pool = pool.filter((x) => x !== q);
      }
      return picked.map((q) => ({ kind: 'sentence', q }));
    }
  }
}
