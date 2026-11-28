/** 練習モード（出題の種類 × 読み取り／送信） */
export type Subject = 'number' | 'kana' | 'sentence';
export type Direction = 'read' | 'send';
export type ModeId = `${Subject}-${Direction}`;

export interface ModeDef {
  id: ModeId;
  subject: Subject;
  direction: Direction;
  title: string;
  /** 1セットの問題数 */
  setSize: number;
}

export const MODES: readonly ModeDef[] = [
  { id: 'number-read', subject: 'number', direction: 'read', title: '数字読み取り', setSize: 10 },
  { id: 'kana-read', subject: 'kana', direction: 'read', title: 'カナ読み取り', setSize: 10 },
  { id: 'sentence-read', subject: 'sentence', direction: 'read', title: '文章読み取り', setSize: 3 },
  { id: 'number-send', subject: 'number', direction: 'send', title: '数字送信', setSize: 10 },
  { id: 'kana-send', subject: 'kana', direction: 'send', title: 'カナ送信', setSize: 10 },
  { id: 'sentence-send', subject: 'sentence', direction: 'send', title: '文章送信', setSize: 3 },
];

export function getMode(id: ModeId): ModeDef {
  const m = MODES.find((x) => x.id === id);
  if (!m) throw new Error(`unknown mode: ${id}`);
  return m;
}
