import { useEffect, useRef, useState } from 'react';
import type { QuestionOutcome } from './types';

/**
 * 1問の終わり方をそろえる。正解ならすぐ次へ、不正解なら正しい答えを見せて「次へ」を待つ。
 * 一度決まったら二重に判定しない。
 */
export function useFinish(
  { onDone, onJudged }: { onDone: (o: QuestionOutcome) => void; onJudged: (o: QuestionOutcome) => void },
  autoNextMs = 900,
) {
  const [outcome, setOutcome] = useState<QuestionOutcome | null>(null);
  const timer = useRef(0);
  const doneRef = useRef(false);
  const judgedRef = useRef(false);
  const startedAt = useRef(performance.now());

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const proceed = (o: QuestionOutcome) => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(o);
  };

  const finish = (o: Omit<QuestionOutcome, 'ms'> & { ms?: number }) => {
    if (judgedRef.current) return;
    judgedRef.current = true;
    const full: QuestionOutcome = { ...o, ms: o.ms ?? Math.round(performance.now() - startedAt.current) };
    setOutcome(full);
    onJudged(full);
    if (full.correct) timer.current = window.setTimeout(() => proceed(full), autoNextMs);
  };

  const next = () => outcome && proceed(outcome);
  const elapsed = () => Math.round(performance.now() - startedAt.current);

  return { outcome, finish, next, elapsed, finished: outcome !== null };
}
