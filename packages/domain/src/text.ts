import { isKana } from './kana';

/**
 * 問題文を「送る文字の並び」に直す（concept 6.3）。
 *
 * 1. ひらがな → カタカナ
 * 2. 濁音・半濁音 → 元の文字＋゛／゜
 * 3. 小さい文字 → 普通の大きさの文字
 * 4. それ以外の文字（ー、数字、記号、空白など）はエラー
 */

const SMALL_TO_LARGE: Record<string, string> = {
  ァ: 'ア',
  ィ: 'イ',
  ゥ: 'ウ',
  ェ: 'エ',
  ォ: 'オ',
  ッ: 'ツ',
  ャ: 'ヤ',
  ュ: 'ユ',
  ョ: 'ヨ',
  ヮ: 'ワ',
  ヵ: 'カ',
  ヶ: 'ケ',
};

const COMBINING_DAKUTEN = '゙';
const COMBINING_HANDAKUTEN = '゚';

export class SignalTextError extends Error {
  constructor(
    public readonly text: string,
    public readonly invalidChars: string[],
  ) {
    super(`手旗で送れない文字があります: 「${invalidChars.join('」「')}」（${text}）`);
    this.name = 'SignalTextError';
  }
}

function hiraganaToKatakana(text: string): string {
  return text.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
}

/** 文字を送る並びに直す。送れない文字があれば SignalTextError を投げる */
export function toSignalLetters(text: string): string[] {
  const decomposed = hiraganaToKatakana(text).normalize('NFD');
  const letters: string[] = [];
  const invalid: string[] = [];
  for (const ch of decomposed) {
    let c = ch;
    if (c === COMBINING_DAKUTEN) c = '゛';
    else if (c === COMBINING_HANDAKUTEN) c = '゜';
    else if (SMALL_TO_LARGE[c]) c = SMALL_TO_LARGE[c];
    if (isKana(c)) letters.push(c);
    else invalid.push(ch);
  }
  if (invalid.length > 0) throw new SignalTextError(text, [...new Set(invalid)]);
  return letters;
}

/** エラーを投げずに判定する */
export function validateSignalText(text: string): { ok: true; letters: string[] } | { ok: false; error: SignalTextError } {
  try {
    return { ok: true, letters: toSignalLetters(text) };
  } catch (e) {
    if (e instanceof SignalTextError) return { ok: false, error: e };
    throw e;
  }
}

/** 文字ごとの正誤（位置で比べる） */
export function compareLetters(expected: readonly string[], actual: readonly string[]): boolean[] {
  return expected.map((c, i) => actual[i] === c);
}
