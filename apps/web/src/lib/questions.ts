import { loadQuestions, type QuestionWithLetters } from '../../../../content/questions';

/**
 * 問題文の取得元（concept 10章）。
 * v1 はビルドに含めた content/questions.json から読む。
 * 将来メンテナンス画面を作ったら、ここを API から取る実装に差し替える。
 */
export interface QuestionSource {
  list(): Promise<QuestionWithLetters[]>;
}

export const fileQuestionSource: QuestionSource = {
  async list() {
    return loadQuestions();
  },
};

export type { QuestionWithLetters };
