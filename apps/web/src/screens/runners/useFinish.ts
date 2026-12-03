import { useEffect, useRef, useState } from 'react';
import type { QuestionOutcome } from './types';

/**
 * 1問の終わり方をそろえる。正解ならすぐ次へ、不正解なら正しい答えを見せて「次へ」を待つ。
 * 一度決まったら二重に判定しない。
 *
 * 時間の計測は、問題を表示したときに始める。startOnMount を false にしたときは、
 * startClock() を呼んだとき（読み取りで、手旗を送り終えて原姿に戻ったとき）に始める。
 * 始まる前に答えたときは 0 秒とする。
 */
export function useFinish(
  {
    onDone,
    onJudged,
    onClockStart,
  }: { onDone: (o: QuestionOutcome) => void; onJudged: (o: QuestionOutcome) => void; onClockStart?: () => void },
  autoNextMs = 900,
  startOnMount = true,
) {
  const [outcome, setOutcome] = useState<QuestionOutcome | null>(null);
  const timer = useRef(0);
  const doneRef = useRef(false);
  const judgedRef = useRef(false);
  const startedAt = useRef<number | null>(startOnMount ? performance.now() : null);

  const onClockStartRef = useRef(onClockStart);
  onClockStartRef.current = onClockStart;

  useEffect(() => {
    if (startOnMount) onClockStartRef.current?.();
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const proceed = (o: QuestionOutcome) => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(o);
  };

  const finish = (o: Omit<QuestionOutcome, 'ms'> & { ms?: number }) => {
    if (judgedRef.current) return;
    judgedRef.current = true;
    const full: QuestionOutcome = { ...o, ms: o.ms ?? elapsed() };
    setOutcome(full);
    onJudged(full);
    if (full.correct) timer.current = window.setTimeout(() => proceed(full), autoNextMs);
  };

  const next = () => outcome && proceed(outcome);
  function elapsed() {
    return startedAt.current === null ? 0 : Math.max(0, Math.round(performance.now() - startedAt.current));
  }
  /** 計測を始める。2回目以降（もう一度再生したときなど）は何もしない */
  const startClock = () => {
    if (startedAt.current !== null || judgedRef.current) return;
    startedAt.current = performance.now();
    onClockStartRef.current?.();
  };

  return { outcome, finish, next, elapsed, startClock, finished: outcome !== null };
}
