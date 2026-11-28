import { describe, expect, it } from 'vitest';
import { loadQuestions } from './questions';

describe('content/questions.json', () => {
  it('すべての問題文が手旗で送れる', () => {
    expect(() => loadQuestions()).not.toThrow();
  });

  it('送れない文字があればエラーにする', () => {
    expect(() =>
      loadQuestions({ version: 1, questions: [{ id: 'x', text: 'らーめん', level: 1, tags: [] }] }),
    ).toThrow(/ー/);
  });

  it('id の重複をエラーにする', () => {
    const q = { id: 'x', text: 'あ', level: 1, tags: [] };
    expect(() => loadQuestions({ version: 1, questions: [q, q] })).toThrow(/重複/);
  });
});
