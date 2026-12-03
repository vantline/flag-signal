import Dexie, { type Table } from 'dexie';
import type { ModeId, SpeedProfile } from '@flag-signal/domain';

/**
 * 1問ごとの記録（concept 12.2）。分析・苦手判定・速度の調整はここから計算する。
 *
 * kind:
 * - pose: 原画1つ（数字モード）
 * - kana: カナ1文字（カナモード、文章モードの1文字ずつ）
 * - sentence: 文章1つ（文章モード）
 */
export type AttemptKind = 'pose' | 'kana' | 'sentence';

export interface AttemptRecord {
  id?: number;
  ts: number;
  sessionId: string;
  mode: ModeId;
  kind: AttemptKind;
  /** 出題 */
  item: string;
  /** 回答（未回答・答えを見た場合は空） */
  answer: string;
  correct: boolean;
  /** 回答時間（ミリ秒） */
  ms: number;
  /** 送信で入力した原画の並び */
  inputs?: string[];
  /** 答えやヒントを見た */
  revealed?: boolean;
  /** タイムアタックで答えた */
  game?: boolean;
  /** タイムアタックで答えたときのレベル */
  level?: number;
  speed: SpeedProfile;
}

class FlagSignalDB extends Dexie {
  attempts!: Table<AttemptRecord, number>;

  constructor() {
    super('flag-signal');
    this.version(1).stores({
      attempts: '++id, ts, sessionId, mode, kind, item',
    });
  }
}

export const db = new FlagSignalDB();

/**
 * 記録を保存する。プライベートブラウズなどで IndexedDB が使えなくても、
 * 練習は止めない（保存されないだけ）。
 */
export async function saveAttempts(records: AttemptRecord[]): Promise<void> {
  if (records.length === 0) return;
  try {
    await db.attempts.bulkAdd(records);
  } catch (e) {
    console.warn('記録を保存できませんでした', e);
  }
}

export async function loadAttempts(): Promise<AttemptRecord[]> {
  try {
    return await db.attempts.toArray();
  } catch (e) {
    console.warn('記録を読み込めませんでした', e);
    return [];
  }
}

export async function clearAttempts(): Promise<void> {
  await db.attempts.clear();
}
