/**
 * 原画（手旗の基本姿勢）の定義。
 *
 * 角度の決まり:
 * - 向きは「真上 = 0°」から時計回りの度数。
 * - 座標は「後ろ姿」（送る本人から見た向き）。90° が本人の右、270° が本人の左。
 *   正面の姿（読み取り）は左右を反転して描く。
 * - 右手 = 赤旗、左手 = 白旗。
 */

export type PoseId =
  | '-'
  | '0'
  | '1'
  | '2'
  | '逆2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | '11'
  | '12'
  | '13'
  | '14';

/** 腕1本の姿勢。各部位の向き（絶対角度） */
export interface ArmPose {
  /** 上腕（肩→肘） */
  upper: number;
  /** 前腕（肘→手） */
  fore: number;
  /** 旗竿（手→先端） */
  flag: number;
  /**
   * 旗竿の見かけの長さ（1 = 横から見た長さ）。省略時は 1。
   * 旗が見る人の手前や奥を向くと短く見えるのを表す（11 の振り下ろしの途中）
   */
  flagScale?: number;
  /** 腕（上腕と前腕）の見かけの長さ。省略時は 1。腕が手前や奥を向くと短く見えるのを表す */
  armScale?: number;
}

export interface BodyPose {
  right: ArmPose;
  left: ArmPose;
}

/** 送信で使う入力方法 */
export type Gesture = 'circle' | 'diagonal-swipe';

export interface PoseDef {
  id: PoseId;
  /** 表示用のラベル（原姿は「原姿」） */
  label: string;
  /** 止まった姿勢（動きのある原画では代表の姿勢） */
  pose: BodyPose;
  /** 動きのある原画のキーフレーム（1周分）。0と11 */
  motion?: BodyPose[];
  /**
   * 送信の判定に使うエリアの組み合わせ（後ろ姿の12エリア）。
   * 1つの原画に複数あってもよい。ジェスチャーで入力する原画は空。
   */
  areaSets: [number, number][];
  /** ジェスチャーで入力する原画 */
  gesture?: Gesture;
  /** 姿勢の説明（マニュアル用） */
  description: string;
}

const arm = (a: number, flag: number = a): ArmPose => ({ upper: a, fore: a, flag });
const bent = (upper: number, fore: number, flag: number = fore): ArmPose => ({ upper, fore, flag });

const DOWN_R = arm(172, 165);
const DOWN_L = arm(188, 195);

/*
 * 11 の動き: 両手をそろえ、左斜め上から右斜め下へまっすぐ振り下ろす。
 * 手の位置を体の中心を通る斜めの線に沿って動かす。腕は肘を曲げずに肩から手まで一直線にし、
 * 手前に来て短く見える分は腕の長さ（armScale）で表す（肘を曲げると不自然に回って見えるため）。
 * 寸法は描画（apps/web Figure）の人形と同じ。
 */
const RIG = { shoulderR: { x: 137, y: 92 }, shoulderL: { x: 103, y: 92 }, center: { x: 120, y: 92 }, upper: 30, fore: 27 };
const toRad = (d: number) => (d * Math.PI) / 180;
/** 点 from から to への向き（上が 0°、時計回り） */
const heading = (from: { x: number; y: number }, to: { x: number; y: number }) =>
  ((Math.atan2(to.x - from.x, -(to.y - from.y)) * 180) / Math.PI + 360) % 360;

/** 肩から target まで、まっすぐ伸ばした腕 */
function straightTo(shoulder: { x: number; y: number }, target: { x: number; y: number }, flag: number, flagScale: number): ArmPose {
  const a = heading(shoulder, target);
  const armScale = Math.min(1, Math.hypot(target.x - shoulder.x, target.y - shoulder.y) / (RIG.upper + RIG.fore));
  return { upper: a, fore: a, flag, flagScale, armScale };
}

/** 前のフレームとの差が 180° を超えないように角度をそろえる（補間で遠回りしない） */
function unwrap(prev: ArmPose, next: ArmPose): ArmPose {
  const near = (a: number, b: number) => a + ((((b - a) % 360) + 540) % 360) - 180;
  return { ...next, upper: near(prev.upper, next.upper), fore: near(prev.fore, next.fore), flag: near(prev.flag, next.flag) };
}

function swingDown(): BodyPose[] {
  const REACH = 42; // 体の中心から手までの距離（振り始めと振り終わり）
  const SPLIT = 3; // 赤と白の旗が重なりきらないように、手を線から少しずらす
  const axis = { x: Math.sin(toRad(315)), y: -Math.cos(toRad(315)) }; // 左斜め上
  const side = { x: -axis.y, y: axis.x };
  const STEPS = 20; // 手が肩の近くを通るところで腕の向きが速く変わるので細かく刻む
  const MIN_SCALE = 0.12;
  // 旗は斜めの線に沿ったまま振り下ろす。真ん中では見る人の手前を向くので短く見え、
  // そこで向きが左上から右下に入れ替わる（真ん中は向きだけ違う2フレーム）
  const keys: { t: number; flag: number }[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    if (t <= 0.5) keys.push({ t, flag: 315 });
    if (t >= 0.5) keys.push({ t, flag: 135 });
  }
  const frames: BodyPose[] = [];
  for (const { t, flag } of keys) {
    const d = REACH * (1 - 2 * t); // +REACH（左上）→ -REACH（右下）
    const hand = { x: RIG.center.x + axis.x * d, y: RIG.center.y + axis.y * d };
    const scale = Math.max(MIN_SCALE, Math.abs(1 - 2 * t));
    const prev = frames[frames.length - 1];
    const right = straightTo(RIG.shoulderR, { x: hand.x + side.x * SPLIT, y: hand.y + side.y * SPLIT }, flag, scale);
    const left = straightTo(RIG.shoulderL, { x: hand.x - side.x * SPLIT, y: hand.y - side.y * SPLIT }, flag, scale);
    frames.push(prev ? { right: unwrap(prev.right, right), left: unwrap(prev.left, left) } : { right, left });
  }
  const start = frames[0];
  const end = frames[frames.length - 1];
  // 構えて少し止まる → 振り下ろす → 振り終わりで止まる（次の周は構えから）
  return [start, start, start, ...frames, end, end, end];
}

const SWING_DOWN = swingDown();

export const POSES: readonly PoseDef[] = [
  {
    id: '-',
    label: '原姿',
    pose: { right: DOWN_R, left: DOWN_L },
    areaSets: [[10, 11]],
    description: '両手を下ろした基本の姿勢。字と字の区切りに戻る',
  },
  {
    id: '0',
    label: '0',
    pose: { right: bent(200, 270), left: DOWN_L },
    motion: [
      { right: arm(90), left: DOWN_L },
      { right: arm(0), left: DOWN_L },
      { right: arm(-90), left: DOWN_L },
      { right: arm(-180), left: DOWN_L },
      { right: arm(-270), left: DOWN_L },
    ],
    areaSets: [],
    gesture: 'circle',
    description: '右手（赤）で大きく円を描く',
  },
  {
    id: '1',
    label: '1',
    pose: { right: arm(90), left: arm(270) },
    areaSets: [[5, 8]],
    description: '両手を横に水平に上げる',
  },
  {
    id: '2',
    label: '2',
    pose: { right: arm(0), left: DOWN_L },
    areaSets: [[3, 10]],
    description: '右手（赤）を真上、左手（白）は下',
  },
  {
    id: '逆2',
    label: '逆2',
    pose: { right: DOWN_R, left: arm(360) },
    areaSets: [[2, 11]],
    description: '左手（白）を真上、右手（赤）は下',
  },
  {
    id: '3',
    label: '3',
    pose: { right: arm(135), left: arm(315) },
    areaSets: [[1, 12]],
    description: '左手（白）を左斜め上、右手（赤）を右斜め下',
  },
  {
    id: '4',
    label: '4',
    pose: { right: arm(45), left: arm(225) },
    areaSets: [[4, 9]],
    description: '右手（赤）を右斜め上、左手（白）を左斜め下',
  },
  {
    id: '5',
    label: '5',
    pose: { right: bent(25, 295), left: bent(335, 65) },
    areaSets: [[6, 6]],
    description: '両手を頭の上で曲げて、旗を交差させる',
  },
  {
    id: '6',
    label: '6',
    pose: { right: arm(90), left: bent(165, 90) },
    areaSets: [
      [8, 8],
      [4, 8],
    ],
    description: '右手（赤）を横に水平、左手（白）を胸の前で右へ水平',
  },
  {
    id: '7',
    label: '7',
    pose: { right: arm(0), left: arm(270) },
    areaSets: [[3, 5]],
    description: '右手（赤）を真上、左手（白）を横に水平',
  },
  {
    id: '8',
    label: '8',
    pose: { right: arm(90), left: DOWN_L },
    areaSets: [[8, 10]],
    description: '右手（赤）を横に水平、左手（白）は下',
  },
  {
    id: '9',
    label: '9',
    pose: { right: arm(90), left: bent(160, 132) },
    areaSets: [[8, 12]],
    description: '右手（赤）を横に水平、左手（白）を体の前から右斜め下',
  },
  {
    id: '10',
    label: '10',
    pose: { right: arm(45), left: arm(315) },
    areaSets: [[1, 4]],
    description: '両手を斜め上に上げる（Vの字）',
  },
  {
    id: '11',
    label: '11',
    pose: SWING_DOWN[0],
    motion: SWING_DOWN,
    areaSets: [],
    gesture: 'diagonal-swipe',
    description: '両手の旗をそろえて、左斜め上から右斜め下へまっすぐ振り下ろす',
  },
  {
    id: '12',
    label: '12',
    pose: { right: arm(5), left: arm(355) },
    areaSets: [[2, 3]],
    description: '両手を真上に上げる',
  },
  {
    id: '13',
    label: '13',
    pose: { right: arm(180, 150), left: arm(315) },
    areaSets: [[1, 11]],
    description: '左手（白）を左斜め上、右手（赤）は真下。濁点（゛）',
  },
  {
    id: '14',
    label: '14',
    pose: { right: arm(45), left: arm(180, 210) },
    areaSets: [[4, 10]],
    description: '右手（赤）を右斜め上、左手（白）は真下。半濁点（゜）',
  },
];

const POSE_MAP = new Map<string, PoseDef>(POSES.map((p) => [p.id, p]));

export function getPose(id: PoseId): PoseDef {
  const p = POSE_MAP.get(id);
  if (!p) throw new Error(`unknown pose: ${id}`);
  return p;
}

export function isPoseId(v: string): v is PoseId {
  return POSE_MAP.has(v);
}

/** 数字モードで出題する原画（原姿以外の16個） */
export const NUMBER_POSE_IDS: readonly PoseId[] = POSES.filter((p) => p.id !== '-').map((p) => p.id);
