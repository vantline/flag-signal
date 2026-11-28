import {
  KANA,
  NUMBER_POSE_IDS,
  itemStats,
  median,
  pickFresh,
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

/**
 * このモード（例: カナ読み取り）で前に出た問題を古い順に並べる。
 * 文章モードの1文字ずつの記録は、カナモードの出題には数えない
 */
function historyFor(attempts: AttemptRecord[], mode: ModeDef, kind: AttemptKind): string[] {
  return attempts.filter((a) => a.mode === mode.id && a.kind === kind).map((a) => a.item);
}

/**
 * 1セット分の問題を作る。同じものが続かず、しばらく出ていないものが出やすいよう、
 * 前のセットまでの記録も見て頻度を調整する。weak のときは苦手な文字も多めに出す
 */
export async function generateQuestions(mode: ModeDef, weak: boolean): Promise<QuizItem[]> {
  const attempts = await loadAttempts();
  switch (mode.subject) {
    case 'number': {
      const w = weak ? weightsFor(attempts, 'pose', mode.direction) : undefined;
      // 送信の0はジェスチャーなので出題する。読み取りも同じく16個から
      return pickFresh(NUMBER_POSE_IDS, mode.setSize, {
        history: historyFor(attempts, mode, 'pose') as PoseId[],
        weightOf: w,
      }).map((pose) => ({ kind: 'pose', pose }));
    }
    case 'kana': {
      const w = weak ? weightsFor(attempts, 'kana', mode.direction) : undefined;
      return pickFresh(
        KANA.map((k) => k.kana),
        mode.setSize,
        { history: historyFor(attempts, mode, 'kana'), weightOf: w },
      ).map((kana) => ({ kind: 'kana', kana }));
    }
    case 'sentence': {
      const all = await fileQuestionSource.list();
      const w = weak ? weightsFor(attempts, 'kana', mode.direction) : undefined;
      const sentenceWeight = (q: QuestionWithLetters) =>
        w ? q.letters.reduce((s, l) => s + w(l), 0) / q.letters.length : 1;
      // 文章は記録に文字の並びで残るので、それで同じ文章を見分ける。同じセットの中では重複させない
      const byKey = new Map(all.map((q) => [q.letters.join(''), q]));
      const history = historyFor(attempts, mode, 'sentence').flatMap((k) => byKey.get(k) ?? []);
      return pickFresh(all, mode.setSize, {
        history,
        weightOf: sentenceWeight,
        unique: true,
        keyOf: (q) => q.letters.join(''),
      }).map((q) => ({ kind: 'sentence', q }));
    }
  }
}
