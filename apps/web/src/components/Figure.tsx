import { useEffect, useRef, useState } from 'react';
import { getPose, type ArmPose, type BodyPose, type PoseId } from '@flag-signal/domain';

/**
 * 手旗を持つキャラ（仮の人形）。パーツを角度で回してポーズを作る。
 * 絵は後で AI で作ったキャラに差し替える（concept 7.1）。描画は drawBody に閉じている。
 *
 * - view="front": 正面の姿（読み取り）。左右を反転して描く
 * - view="back": 後ろ姿（送信）。domain の角度そのまま
 */
export type FigureView = 'front' | 'back';

interface Props {
  pose: PoseId;
  view: FigureView;
  /** 0 と 11 の動きを繰り返し再生する */
  animateMotion?: boolean;
  /** 動き1周の長さ（原画に motionMs があればそちらを使う） */
  motionMs?: number;
  /** 値が変わると動きを最初から再生し直す（1回だけの動きのもう一度用） */
  replayKey?: number;
  /** ポーズが変わるときのなめらかな移り変わり */
  tweenMs?: number;
  className?: string;
  /** 送信パッドに重ねるときは背景や影を描かない */
  bare?: boolean;
  title?: string;
}

const SHOULDER_Y = 92;
const SHOULDER_R = { x: 137, y: SHOULDER_Y };
const SHOULDER_L = { x: 103, y: SHOULDER_Y };
const UPPER = 30;
const FORE = 27;
const POLE = 42;
const FLAG_W = 22;
const FLAG_H = 17;
/**
 * 表示範囲。人形は 0〜240 の座標で描くが、腕と旗竿をまっすぐ上や横に伸ばすと
 * 上は y=-7、横は x=4〜236 まで届くので、上と左右に余白を取る（中心 x=120 は変えない）
 */
const VIEW_BOX = '-12 -20 264 264';

const rad = (deg: number) => (deg * Math.PI) / 180;
const dir = (deg: number) => ({ x: Math.sin(rad(deg)), y: -Math.cos(rad(deg)) });

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function lerpArm(a: ArmPose, b: ArmPose, t: number): ArmPose {
  return {
    upper: lerp(a.upper, b.upper, t),
    fore: lerp(a.fore, b.fore, t),
    flag: lerp(a.flag, b.flag, t),
    flagScale: lerp(a.flagScale ?? 1, b.flagScale ?? 1, t),
    armScale: lerp(a.armScale ?? 1, b.armScale ?? 1, t),
    flagSide: t < 0.5 ? a.flagSide : b.flagSide,
    flagWidth: lerp(a.flagWidth ?? 1, b.flagWidth ?? 1, t),
  };
}

/** 角度の差が 180° を超えないように b をそろえる（遠回りしない） */
function nearestArm(from: ArmPose, to: ArmPose): ArmPose {
  const near = (a: number, b: number) => {
    const d = ((((b - a) % 360) + 540) % 360) - 180;
    return a + d;
  };
  return { ...to, upper: near(from.upper, to.upper), fore: near(from.fore, to.fore), flag: near(from.flag, to.flag) };
}

function lerpBody(a: BodyPose, b: BodyPose, t: number): BodyPose {
  return { right: lerpArm(a.right, b.right, t), left: lerpArm(a.left, b.left, t) };
}

function Arm({ shoulder, arm, color, outward }: { shoulder: { x: number; y: number }; arm: ArmPose; color: string; outward: 1 | -1 }) {
  // 手前や奥を向いた腕は短く見える
  const armScale = arm.armScale ?? 1;
  const u = dir(arm.upper);
  const elbow = { x: shoulder.x + u.x * UPPER * armScale, y: shoulder.y + u.y * UPPER * armScale };
  const f = dir(arm.fore);
  const hand = { x: elbow.x + f.x * FORE * armScale, y: elbow.y + f.y * FORE * armScale };
  const p = dir(arm.flag);
  // 手前や奥を向いた旗は短く見える（竿と、竿に沿った布の長さだけ縮める）
  const scale = arm.flagScale ?? 1;
  const tip = { x: hand.x + p.x * POLE * scale, y: hand.y + p.y * POLE * scale };
  // 旗の布: 竿の先端から竿に沿って FLAG_H、竿と直角に FLAG_W
  const side = outward * (arm.flagSide ?? 1);
  const perp = { x: -p.y * side, y: p.x * side };
  const a = tip;
  const b = { x: tip.x - p.x * FLAG_H * scale, y: tip.y - p.y * FLAG_H * scale };
  // 下げた旗は布を細く垂らす（flagWidth）
  const w = FLAG_W * (arm.flagWidth ?? 1);
  const c = { x: b.x + perp.x * w, y: b.y + perp.y * w };
  const d = { x: a.x + perp.x * w, y: a.y + perp.y * w };
  const isWhite = color === 'white';
  return (
    <g>
      <line x1={hand.x} y1={hand.y} x2={tip.x} y2={tip.y} stroke="#8a5a2b" strokeWidth={2.6} strokeLinecap="round" />
      <polygon
        points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`}
        fill={isWhite ? '#ffffff' : '#e0262b'}
        stroke={isWhite ? '#9a9a9a' : '#a8141a'}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <polyline
        points={`${shoulder.x},${shoulder.y} ${elbow.x},${elbow.y} ${hand.x},${hand.y}`}
        fill="none"
        stroke="var(--fig-sleeve, #4f7b53)"
        strokeWidth={10}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={hand.x} cy={hand.y} r={5} fill="var(--fig-skin, #f2c9a0)" />
    </g>
  );
}

function drawBody(pose: BodyPose, view: FigureView) {
  const back = view === 'back';
  // 腕と旗は体の前にある。正面の姿では体の手前に、後ろ姿では体の向こう側（体に隠れる側）に描く。
  // 赤と白が重なるときは、正面では赤が手前、後ろ姿では白が手前に見える（後に描いた方が手前）
  const white = <Arm shoulder={SHOULDER_L} arm={pose.left} color="white" outward={-1} />;
  const red = <Arm shoulder={SHOULDER_R} arm={pose.right} color="red" outward={1} />;
  const arms = back ? (
    <>
      {red}
      {white}
    </>
  ) : (
    <>
      {white}
      {red}
    </>
  );
  const figure = (
    <g>
      {back && arms}
      {/* 脚 */}
      <rect x={105} y={160} width={13} height={56} rx={6} fill="#3d4a5c" />
      <rect x={122} y={160} width={13} height={56} rx={6} fill="#3d4a5c" />
      <rect x={101} y={210} width={19} height={9} rx={4} fill="#2b2b2b" />
      <rect x={120} y={210} width={19} height={9} rx={4} fill="#2b2b2b" />
      {/* 胴体（制服） */}
      <rect x={100} y={84} width={40} height={82} rx={12} fill="#6b8f5e" />
      <rect x={100} y={150} width={40} height={8} fill="#5a4630" />
      {/* ネッカチーフ（後ろ姿では背中に三角が見える） */}
      {back ? (
        <polygon points="104,86 136,86 120,118" fill="#f2b632" stroke="#c98d12" strokeWidth={1} />
      ) : (
        <>
          <polygon points="108,86 132,86 120,96" fill="#f2b632" />
          <rect x={116} y={94} width={8} height={22} rx={3} fill="#f2b632" />
          <circle cx={120} cy={97} r={3.5} fill="#8a5a2b" />
        </>
      )}
      {/* 頭 */}
      <rect x={114} y={70} width={12} height={12} fill="var(--fig-skin, #f2c9a0)" />
      <circle cx={120} cy={56} r={19} fill="var(--fig-skin, #f2c9a0)" />
      {back ? (
        <path d="M101,56 a19,19 0 0 1 38,0 v4 a19,16 0 0 1 -38,0 z" fill="#3a2a1e" />
      ) : (
        <>
          <path d="M101,52 a19,19 0 0 1 38,0 q-10,-6 -19,-4 q-9,-2 -19,4 z" fill="#3a2a1e" />
          <circle cx={113} cy={58} r={2.2} fill="#2b2b2b" />
          <circle cx={127} cy={58} r={2.2} fill="#2b2b2b" />
          <path d="M114,66 q6,4 12,0" stroke="#a5532e" strokeWidth={1.8} fill="none" strokeLinecap="round" />
        </>
      )}
      {!back && arms}
    </g>
  );
  // 正面の姿は左右反転（本人の右手＝赤が、見る人から見て左に来る）
  return back ? figure : <g transform="translate(240,0) scale(-1,1)">{figure}</g>;
}

export function Figure({
  pose,
  view,
  animateMotion = true,
  motionMs: motionMsProp = 1000,
  replayKey = 0,
  tweenMs = 140,
  className,
  bare,
  title,
}: Props) {
  const def = getPose(pose);
  // 動きのある原画は、動きの最初の姿勢から表示する（代表の姿勢が一瞬見えないように）
  const initial = animateMotion && def.motion ? def.motion[0] : def.pose;
  const [body, setBody] = useState<BodyPose>(initial);
  const current = useRef<BodyPose>(initial);
  const motionMs = def.motionMs ?? motionMsProp;

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const from = current.current;
    const target = def.pose;
    const motion = animateMotion ? def.motion : undefined;
    // 移り変わりの行き先。角度は近い側にそろえる（1回転して戻った腕が逆向きに1周しないように）
    const goalRaw = motion ? motion[0] : target;
    const to: BodyPose = { right: nearestArm(from.right, goalRaw.right), left: nearestArm(from.left, goalRaw.left) };
    const once = !!def.motionOnce;

    const tick = (now: number) => {
      // rAF の時刻は start より少し前になることがあるので 0 に切り上げる
      const t = Math.max(0, now - start);
      let next: BodyPose;
      let running = true;
      if (tweenMs > 0 && t < tweenMs) {
        const k = t / tweenMs;
        next = lerpBody(from, to, k * (2 - k));
      } else if (motion) {
        const segs = motion.length - 1;
        const elapsed = t - tweenMs;
        // 1回だけの動きは最後の姿勢で止める。繰り返す動きは周回する
        const progress = once ? Math.min(1, elapsed / motionMs) : (elapsed % motionMs) / motionMs;
        if (once && progress >= 1) running = false;
        const phase = progress * segs;
        const i = Math.min(Math.floor(phase), segs - 1);
        next = lerpBody(motion[i], motion[i + 1], phase - i);
      } else {
        next = to;
        running = false;
      }
      current.current = next;
      setBody(next);
      if (running) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [def, animateMotion, motionMs, tweenMs, replayKey]);

  return (
    <svg className={className} viewBox={VIEW_BOX} role="img" aria-label={title ?? `手旗 ${def.label}`}>
      {!bare && <ellipse cx={120} cy={219} rx={44} ry={6} fill="rgba(0,0,0,0.12)" />}
      {drawBody(body, view)}
    </svg>
  );
}

/** 小さな原画（ヒントや入力の履歴に使う） */
export function MiniPose({ pose, view, highlight }: { pose: PoseId; view: FigureView; highlight?: 'ok' | 'ng' }) {
  return (
    <div className={`mini-pose ${highlight ?? ''}`}>
      <Figure pose={pose} view={view} animateMotion={false} tweenMs={0} />
      <span>{getPose(pose).label}</span>
    </div>
  );
}
