import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ALL_AREAS,
  areaRect,
  getArea,
  isCircleGesture,
  isDiagonalSwipe,
  poseFromAreas,
  type Point,
  type PoseId,
  type SpeedProfile,
  type Swipe,
} from '@flag-signal/domain';
import { Figure } from './Figure';

/**
 * 送信パッド（concept 8.1）。後ろ姿のキャラに12エリアを重ね、
 * 2本の親指で同時に長押しすると原画が確定する。
 *
 * - 判定するのは押した位置の組み合わせだけ（どっちの指かは見ない）
 * - 0: 1本の指で円を描く（allowCircle のときだけ）
 * - 11: 2本の指で同時に左上→右下へスワイプ
 * - マウスでは、エリアを2回クリックすると組み合わせになる（PCでの確認用）
 */
interface Props {
  speed: SpeedProfile;
  onPose: (pose: PoseId) => void;
  allowCircle?: boolean;
  disabled?: boolean;
  /** 直前に確定した原画（キャラの姿勢に反映する） */
  shownPose?: PoseId;
}

interface Tracked {
  start: Point;
  cur: Point;
  area: number;
  areaSince: number;
  path: Point[];
  solo: boolean;
  pointerType: string;
}

export function SendPad({ speed, onPose, allowCircle = false, disabled = false, shownPose = '-' }: Props) {
  const padRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Tracked>());
  const lastKey = useRef<string | null>(null);
  const recentSwipes = useRef<Swipe[]>([]);
  const pendingMouseArea = useRef<number | null>(null);
  const [activeAreas, setActiveAreas] = useState<number[]>([]);
  const [pending, setPending] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  const onPoseRef = useRef(onPose);
  onPoseRef.current = onPose;

  const emit = useCallback((pose: PoseId) => {
    setFlash((f) => f + 1);
    onPoseRef.current(pose);
  }, []);

  const refreshActive = () => setActiveAreas([...pointers.current.values()].map((p) => p.area));

  const localPoint = (e: React.PointerEvent): { p: Point; size: number } => {
    const r = padRef.current!.getBoundingClientRect();
    return { p: { x: e.clientX - r.left, y: e.clientY - r.top }, size: r.width };
  };

  // 2本指の長押しを見張る
  useEffect(() => {
    if (disabled) return;
    const id = window.setInterval(() => {
      const ps = [...pointers.current.values()];
      if (ps.length !== 2) return;
      const now = performance.now();
      if (ps.some((p) => now - p.areaSince < speed.holdMs)) return;
      const [a, b] = ps.map((p) => p.area).sort((x, y) => x - y);
      const key = `${a},${b}`;
      if (key === lastKey.current) return;
      const pose = poseFromAreas(a, b);
      if (pose) {
        lastKey.current = key;
        emit(pose);
      }
    }, 40);
    return () => window.clearInterval(id);
  }, [disabled, speed.holdMs, emit]);

  useEffect(() => {
    if (disabled) {
      pointers.current.clear();
      pendingMouseArea.current = null;
      setPending(null);
      setActiveAreas([]);
    }
  }, [disabled]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    try {
      padRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // キャプチャできなくても判定は続けられる
    }
    const { p, size } = localPoint(e);
    const area = getArea(p.x, p.y, size, size);
    const others = pointers.current;
    for (const o of others.values()) o.solo = false;
    others.set(e.pointerId, {
      start: p,
      cur: p,
      area,
      areaSince: performance.now(),
      path: [p],
      solo: others.size === 0,
      pointerType: e.pointerType,
    });
    refreshActive();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const t = pointers.current.get(e.pointerId);
    if (!t) return;
    const { p, size } = localPoint(e);
    t.cur = p;
    t.path.push(p);
    const area = getArea(Math.min(Math.max(p.x, 0), size - 1), Math.min(Math.max(p.y, 0), size - 1), size, size);
    if (area !== t.area) {
      t.area = area;
      t.areaSince = performance.now();
      refreshActive();
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const t = pointers.current.get(e.pointerId);
    if (!t) return;
    pointers.current.delete(e.pointerId);
    const size = padRef.current!.getBoundingClientRect().width;
    const now = performance.now();

    // 0: 1本指で円
    if (allowCircle && t.solo && isCircleGesture(t.path, size)) {
      emit('0');
    } else {
      // 11: 2本指の斜めスワイプ
      const swipe: Swipe = { start: t.start, end: t.cur, endedAt: now };
      const partner = recentSwipes.current.find((s) => isDiagonalSwipe(s, swipe, size, speed.gestureMs));
      if (partner) {
        recentSwipes.current = [];
        emit('11');
      } else {
        recentSwipes.current = [...recentSwipes.current.filter((s) => now - s.endedAt <= speed.gestureMs), swipe];
      }
      // マウス: 2回のクリックで組み合わせ。Shift を押しながら斜めにドラッグすると 11
      if (t.pointerType === 'mouse') {
        const moved = Math.hypot(t.cur.x - t.start.x, t.cur.y - t.start.y);
        if (e.shiftKey && t.cur.x - t.start.x >= size / 3 && t.cur.y - t.start.y >= size / 3) {
          emit('11');
        } else if (moved < 10) {
          if (pendingMouseArea.current === null) {
            pendingMouseArea.current = t.area;
            setPending(t.area);
          } else {
            const pose = poseFromAreas(pendingMouseArea.current, t.area);
            pendingMouseArea.current = null;
            setPending(null);
            if (pose) emit(pose);
          }
        }
      }
    }
    if (pointers.current.size === 0) lastKey.current = null;
    refreshActive();
  };

  return (
    <div
      ref={padRef}
      className={`send-pad ${disabled ? 'is-disabled' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg className="send-pad-grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {ALL_AREAS.map((a) => {
          const r = areaRect(a);
          const on = activeAreas.includes(a) || pending === a;
          return (
            <rect
              key={a}
              x={r.x * 100}
              y={r.y * 100}
              width={r.w * 100}
              height={r.h * 100}
              className={on ? 'area on' : 'area'}
            />
          );
        })}
      </svg>
      <Figure key={flash} className="send-pad-figure" pose={shownPose} view="back" bare />
      <span className="send-pad-hint">2本の親指で長押し</span>
    </div>
  );
}
