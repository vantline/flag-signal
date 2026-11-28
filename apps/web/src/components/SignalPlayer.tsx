import { useEffect, useRef, useState } from 'react';
import type { PoseId, TimelineStep } from '@flag-signal/domain';
import { Figure } from './Figure';

interface Props {
  timeline: TimelineStep[];
  /** 値が変わるたびに最初から再生する */
  playKey: number;
  onEnd?: () => void;
  className?: string;
}

/** 読み取り用。原画の並びを順番に正面の姿で見せる */
export function SignalPlayer({ timeline, playKey, onEnd, className }: Props) {
  const [pose, setPose] = useState<PoseId>('-');
  const [stepMs, setStepMs] = useState(1000);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    if (playKey === 0) return;
    let i = 0;
    let timer = 0;
    const step = () => {
      if (i >= timeline.length) {
        setPose('-');
        onEndRef.current?.();
        return;
      }
      const s = timeline[i++];
      setPose(s.pose);
      setStepMs(s.ms);
      timer = window.setTimeout(step, s.ms);
    };
    // 最初は原姿から少し間を置いて始める
    setPose('-');
    timer = window.setTimeout(step, 500);
    return () => window.clearTimeout(timer);
  }, [playKey, timeline]);

  return <Figure className={className} pose={pose} view="front" motionMs={stepMs} />;
}
