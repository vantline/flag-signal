import { useEffect } from 'react';
import { GOJUON_ROWS, NUMBER_POSE_IDS, getPose, type PoseId } from '@flag-signal/domain';
import { playSound, vibrate } from '../lib/sound';

/** ○×の表示と効果音 */
export function Judgement({ result }: { result: 'ok' | 'ng' | null }) {
  useEffect(() => {
    if (result === 'ok') playSound('correct');
    if (result === 'ng') {
      playSound('wrong');
      vibrate(120);
    }
  }, [result]);
  if (!result) return null;
  return (
    <div className={`judgement ${result}`} role="img" aria-live="assertive" aria-label={result === 'ok' ? '正解' : '不正解'}>
      <JudgementMark result={result} />
    </div>
  );
}

/**
 * ○× のマーク。文字だとフォントで太さや大きさが変わるので線で描く。
 * ○と×を同じ大きさにそろえ、白いふちを付けてキャラの絵に重なっても見やすくする
 */
function JudgementMark({ result }: { result: 'ok' | 'ng' }) {
  const shape =
    result === 'ok' ? (
      <circle cx="100" cy="100" r="62" />
    ) : (
      <path d="M52 52 L148 148 M148 52 L52 148" />
    );
  return (
    <svg viewBox="0 0 200 200" aria-hidden>
      <g className="judgement-edge">{shape}</g>
      <g className="judgement-line">{shape}</g>
    </svg>
  );
}

/** 数字読み取りの回答ボタン（16個） */
export function NumberPad({
  onPick,
  disabled,
  marks,
}: {
  onPick: (p: PoseId) => void;
  disabled?: boolean;
  marks?: Partial<Record<PoseId, 'ok' | 'ng'>>;
}) {
  return (
    <div className="number-pad">
      {NUMBER_POSE_IDS.map((id) => (
        <button key={id} className={`key ${marks?.[id] ?? ''}`} disabled={disabled} onClick={() => onPick(id)}>
          {getPose(id).label}
        </button>
      ))}
    </div>
  );
}

/** カナのキーボード（五十音表の並び＋゛゜） */
export function KanaKeyboard({
  onKey,
  disabled,
  marks,
  extra,
}: {
  onKey: (k: string) => void;
  disabled?: boolean;
  marks?: Record<string, 'ok' | 'ng'>;
  /** 最後の行の空いているところに置くボタン（消す・回答など） */
  extra?: React.ReactNode;
}) {
  // 縦に「アイウエオ」、横は五十音表と同じく右から「アカサタナ…ワ」と並べる（10列×5段）。濁点・半濁点は下の段
  const columns = GOJUON_ROWS.slice(0, 10).reverse();
  const marks2 = (k: string) => marks?.[k] ?? '';
  const key = (k: string) => (
    <button key={k} className={`key ${marks2(k)}`} disabled={disabled} onClick={() => onKey(k)}>
      {k}
    </button>
  );
  return (
    <div className="kana-keyboard">
      <div className="kana-grid">
        {[0, 1, 2, 3, 4].map((r) =>
          columns.map((col, c) => {
            const k = col[r];
            return k ? key(k) : <span key={`${r}-${c}`} />;
          }),
        )}
      </div>
      <div className="kana-bottom">
        {key('゛')}
        {key('゜')}
        {extra}
      </div>
    </div>
  );
}
