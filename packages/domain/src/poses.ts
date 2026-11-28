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
    pose: { right: arm(315), left: arm(315) },
    motion: [
      { right: arm(315), left: arm(315) },
      { right: bent(200, 250), left: bent(160, 110) },
      { right: arm(135), left: arm(135) },
      { right: bent(200, 250), left: bent(160, 110) },
      { right: arm(315), left: arm(315) },
    ],
    areaSets: [],
    gesture: 'diagonal-swipe',
    description: '両手をそろえて、左斜め上から右斜め下へ振る',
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
