import { useRef, useState } from 'react';
import { getKana, getPose, kanaFromSignals, type PoseId } from '@flag-signal/domain';
import { MiniPose } from '../../components/Figure';
import { SendPad } from '../../components/SendPad';
import { Judgement } from '../../components/QuizParts';
import type { QuestionWithLetters } from '../../lib/questions';
import type { AttemptDraft, RunnerProps } from './types';
import { useFinish } from './useFinish';

/** 1文字の入力中の原画（原姿で確定するまで） */
const MAX_BUFFER = 4;

function Expected({ signals }: { signals: PoseId[] }) {
  return (
    <div className="expected">
      <span className="expected-label">正しくは</span>
      <div className="mini-row">
        {signals.map((s, i) => (
          <MiniPose key={i} pose={s} view="back" />
        ))}
      </div>
    </div>
  );
}

/** 数字送信: 番号を見て、その原画を送る */
export function NumberSendRunner({ question, speed, onDone, onJudged, onClockStart }: RunnerProps<PoseId>) {
  const { outcome, finish, next, elapsed } = useFinish({ onDone, onJudged, onClockStart });
  const [shown, setShown] = useState<PoseId>('-');
  const label = getPose(question).label;

  const onPose = (p: PoseId) => {
    setShown(p);
    if (p === '-' || outcome) return;
    const correct = p === question;
    const ms = elapsed();
    finish({ correct, ms, label, records: [{ kind: 'pose', item: question, answer: p, correct, ms, inputs: [p] }] });
  };

  return (
    <div className="runner">
      <div className="target">
        <span className="target-label">{label}</span>
        <span className="target-sub">を送ろう</span>
      </div>
      <div className="pad-wrap">
        <SendPad speed={speed} onPose={onPose} allowCircle disabled={!!outcome} shownPose={shown} />
        <Judgement result={outcome ? (outcome.correct ? 'ok' : 'ng') : null} />
      </div>
      {outcome && !outcome.correct && (
        <>
          <Expected signals={[question]} />
          <button className="btn primary next-btn" onClick={next}>
            次へ
          </button>
        </>
      )}
      {!outcome && (
        <p className="help">
          {question === '0' ? '1本の指で大きく円を描く' : question === '11' ? '2本の指で左上から右下へ同時にスワイプ' : '2本の親指で長押し'}
        </p>
      )}
    </div>
  );
}

/** 入力中の原画の並びを持ち、原姿で1文字確定する */
function useLetterInput(onCommit: (signals: PoseId[], kana: string | undefined) => void) {
  const [buffer, setBuffer] = useState<PoseId[]>([]);
  const [shown, setShown] = useState<PoseId>('-');
  const bufRef = useRef<PoseId[]>([]);

  const onPose = (p: PoseId) => {
    setShown(p);
    if (p === '-') {
      if (bufRef.current.length === 0) return;
      const signals = bufRef.current;
      bufRef.current = [];
      setBuffer([]);
      onCommit(signals, kanaFromSignals(signals));
      return;
    }
    if (p === '0') return;
    const nextBuf = [...bufRef.current, p].slice(-MAX_BUFFER);
    bufRef.current = nextBuf;
    setBuffer(nextBuf);
  };
  const clear = () => {
    bufRef.current = [];
    setBuffer([]);
  };
  return { buffer, shown, onPose, clear };
}

function BufferRow({ buffer }: { buffer: PoseId[] }) {
  return (
    <div className="mini-row buffer">
      {buffer.length === 0 ? (
        <span className="placeholder">原画を送ったら、原姿に戻して確定</span>
      ) : (
        buffer.map((s, i) => <MiniPose key={i} pose={s} view="back" />)
      )}
    </div>
  );
}

/** カナ送信: カナを見て、原画を続けて送り、原姿で確定する */
export function KanaSendRunner({ question, speed, onDone, onJudged, onClockStart, noHint }: RunnerProps<string>) {
  const { outcome, finish, next, elapsed } = useFinish({ onDone, onJudged, onClockStart });
  const [hint, setHint] = useState(false);
  const input = useLetterInput((signals, kana) => {
    if (outcome) return;
    const correct = kana === question;
    const ms = elapsed();
    finish({
      correct,
      ms,
      label: question,
      records: [{ kind: 'kana', item: question, answer: kana ?? '?', correct, ms, inputs: signals, revealed: hint }],
    });
  });

  return (
    <div className="runner">
      <div className="target">
        <span className="target-label">{question}</span>
        <span className="target-sub">を送ろう</span>
      </div>
      <BufferRow buffer={input.buffer} />
      <div className="pad-wrap">
        <SendPad speed={speed} onPose={input.onPose} disabled={!!outcome} shownPose={input.shown} />
        <Judgement result={outcome ? (outcome.correct ? 'ok' : 'ng') : null} />
      </div>
      {!outcome && (
        <div className="tool-row">
          <button className="btn" onClick={input.clear}>
            やり直し
          </button>
          {!noHint && (
            <button className="btn" onClick={() => setHint(true)} disabled={hint}>
              ヒント
            </button>
          )}
        </div>
      )}
      {(hint || (outcome && !outcome.correct)) && <Expected signals={getKana(question).signals} />}
      {outcome && !outcome.correct && (
        <button className="btn primary next-btn" onClick={next}>
          次へ
        </button>
      )}
    </div>
  );
}

/**
 * 文章送信: 文章を1文字ずつ送る。原姿で1文字確定すると、その文字の下に●を付けて次の文字へ進む。
 * 1文字ごとの○×は出さず、最後の文字を送り終えたときにまとめて判定する。
 */
export function SentenceSendRunner({
  question,
  speed,
  onDone,
  onJudged,
  onClockStart,
  noHint,
}: RunnerProps<QuestionWithLetters>) {
  const { outcome, finish, next, elapsed } = useFinish({ onDone, onJudged, onClockStart }, 1500);
  const letters = question.letters;
  /** 送った文字（原画の並びから読んだカナ。読めなければ ?） */
  const [sent, setSent] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const state = useRef({ letterStart: 0, records: [] as AttemptDraft[], answers: [] as string[] });
  const index = sent.length;

  const input = useLetterInput((signals, kana) => {
    const s = state.current;
    if (outcome || s.answers.length >= letters.length) return;
    const i = s.answers.length;
    const expected = letters[i];
    const answer = kana ?? '?';
    const now = elapsed();
    s.records.push({
      kind: 'kana',
      item: expected,
      answer,
      correct: answer === expected,
      ms: now - s.letterStart,
      inputs: [...signals, '-'],
      revealed: showHint,
    });
    s.answers.push(answer);
    s.letterStart = now;
    setSent([...s.answers]);
    setShowHint(false);
    if (s.answers.length >= letters.length) {
      const correct = s.answers.every((a, j) => a === letters[j]);
      finish({
        correct,
        ms: now,
        label: question.text,
        records: [
          { kind: 'sentence', item: letters.join(''), answer: s.answers.join(''), correct, ms: now },
          ...s.records,
        ],
      });
    }
  });

  /** 1文字目から送り直す。送った文字と、送りかけの原画を消す（かかった時間は最初から数え続ける） */
  const restart = () => {
    state.current = { letterStart: elapsed(), records: [], answers: [] };
    input.clear();
    setSent([]);
    setShowHint(false);
  };

  return (
    <div className="runner">
      <div className="letters target-letters">
        {letters.map((l, i) => {
          const done = i < sent.length;
          const ok = sent[i] === l;
          // 送る前の文字にも「●」の高さを取っておき、送ったら見せる
          const cls = outcome ? (ok ? 'ok' : 'ng') : done ? 'sent' : i === index ? 'current' : '';
          return (
            <span key={i} className={`letter ${cls}`}>
              {l}
              {outcome ? (
                !ok && <small>{sent[i]}</small>
              ) : (
                <small className={`sent-mark${done ? ' on' : ''}`} aria-label={done ? '送信済み' : undefined}>
                  ●
                </small>
              )}
            </span>
          );
        })}
      </div>
      <BufferRow buffer={input.buffer} />
      <div className="pad-wrap">
        <SendPad speed={speed} onPose={input.onPose} disabled={!!outcome} shownPose={input.shown} />
        <Judgement result={outcome ? (outcome.correct ? 'ok' : 'ng') : null} />
      </div>
      {!outcome && (
        <div className="tool-row">
          <button className="btn" onClick={restart} disabled={sent.length === 0 && input.buffer.length === 0}>
            最初から送り直す
          </button>
          {!noHint && (
            <button className="btn" onClick={() => setShowHint(true)} disabled={showHint}>
              ヒント
            </button>
          )}
        </div>
      )}
      {!outcome && showHint && index < letters.length && <Expected signals={getKana(letters[index]).signals} />}
      {outcome && !outcome.correct && (
        <>
          <p className="help">まちがえた文字があったよ（赤い文字。下は送った文字）</p>
          <button className="btn primary next-btn" onClick={next}>
            次へ
          </button>
        </>
      )}
    </div>
  );
}
