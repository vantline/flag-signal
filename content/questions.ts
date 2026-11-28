import data from './questions.json';
import { toSignalLetters } from '../packages/domain/src/text';

/** 問題文1件（content/questions.json の1行） */
export interface Question {
  id: string;
  text: string;
  /** 難易度 1〜3 */
  level: number;
  tags: string[];
}

export interface QuestionWithLetters extends Question {
  /** 送る文字の並び */
  letters: string[];
}

export interface QuestionFile {
  version: number;
  questions: Question[];
}

/**
 * 問題ファイルを検証して、送る文字の並びを付けて返す。
 * 送れない文字や id の重複があればエラーを投げる（ビルドを止める）。
 */
export function loadQuestions(file: QuestionFile = data as QuestionFile): QuestionWithLetters[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const out: QuestionWithLetters[] = [];
  for (const q of file.questions) {
    if (ids.has(q.id)) errors.push(`id が重複しています: ${q.id}`);
    ids.add(q.id);
    try {
      out.push({ ...q, letters: toSignalLetters(q.text) });
    } catch (e) {
      errors.push(`${q.id}: ${(e as Error).message}`);
    }
  }
  if (errors.length > 0) {
    throw new Error(`content/questions.json に問題があります\n- ${errors.join('\n- ')}`);
  }
  return out;
}
