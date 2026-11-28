import { useEffect, useRef, useState } from 'react';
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
export function NumberSendRunner({ question, speed, onDone, onJudged }: RunnerProps<PoseId>) {
  const { outcome, finish, next, elapsed } = useFinish({ onDone, onJudged });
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
export function KanaSendRunner({ question, speed, onDone, onJudged }: RunnerProps<string>) {
  const { outcome, finish, next, elapsed } = useFinish({ onDone, onJudged });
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
          <button className="btn" onClick={() => setHint(true)} disabled={hint}>
            ヒント
          </button>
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

/** 文章送信: 文章を1文字ずつ送る。間違えたらその文字をやり直す */
export function SentenceSendRunner({ question, speed, onDone, onJudged }: RunnerProps<QuestionWithLetters>) {
  const { outcome, finish, next, elapsed } = useFinish({ onDone, onJudged }, 1500);
  const letters = question.letters;
  const [index, setIndex] = useState(0);
  const [marks, setMarks] = useState<('ok' | 'ng' | undefined)[]>([]);
  const [flash, setFlash] = useState<{ key: number; result: 'ok' | 'ng' } | null>(null);
  const [showHint, setShowHint] = useState(false);
  const state = useRef({ index: 0, mistakes: 0, letterStart: 0, firstWrong: '' as string, letterInputs: [] as string[], records: [] as AttemptDraft[], totalMistakes: 0 });

  const input = useLetterInput((signals, kana) => {
    const s = state.current;
    if (outcome || s.index >= letters.length) return;
    const expected = letters[s.index];
    const now = elapsed();
    s.letterInputs.push(...signals, '-');
    if (kana === expected) {
      const clean = s.mistakes === 0;
      s.records.push({
        kind: 'kana',
        item: expected,
        answer: clean ? expected : s.firstWrong,
        correct: clean,
        ms: now - s.letterStart,
        inputs: s.letterInputs,
        revealed: showHint,
      });
      const done = s.index;
      setMarks((m) => {
        const c = [...m];
        c[done] = clean ? 'ok' : 'ng';
        return c;
      });
      s.index++;
      s.mistakes = 0;
      s.firstWrong = '';
      s.letterInputs = [];
      s.letterStart = now;
      setIndex(s.index);
      setShowHint(false);
      if (s.index >= letters.length) {
        const correct = s.totalMistakes === 0;
        finish({
          correct,
          ms: now,
          label: question.text,
          records: [
            { kind: 'sentence', item: letters.join(''), answer: letters.join(''), correct, ms: now },
            ...s.records,
          ],
        });
      } else {
        setFlash({ key: Date.now(), result: 'ok' });
      }
    } else {
      if (s.mistakes === 0) s.firstWrong = kana ?? '?';
      s.mistakes++;
      s.totalMistakes++;
      setShowHint(true);
      setFlash({ key: Date.now(), result: 'ng' });
    }
  });

  return (
    <div className="runner">
      <div className="letters target-letters">
        {letters.map((l, i) => (
          <span key={i} className={`letter ${marks[i] ?? ''} ${i === index && !outcome ? 'current' : ''}`}>
            {l}
          </span>
        ))}
      </div>
      <BufferRow buffer={input.buffer} />
      <div className="pad-wrap">
        <SendPad speed={speed} onPose={input.onPose} disabled={!!outcome} shownPose={input.shown} />
        {outcome ? (
          <Judgement result={outcome.correct ? 'ok' : 'ng'} />
        ) : (
          flash && <SmallFlash key={flash.key} result={flash.result} />
        )}
      </div>
      {!outcome && (
        <div className="tool-row">
          <button className="btn" onClick={input.clear}>
            やり直し
          </button>
          <button className="btn" onClick={() => setShowHint(true)} disabled={showHint}>
            ヒント
          </button>
        </div>
      )}
      {!outcome && showHint && index < letters.length && <Expected signals={getKana(letters[index]).signals} />}
      {outcome && !outcome.correct && (
        <>
          <p className="help">まちがえた文字があったよ（赤い文字）</p>
          <button className="btn primary next-btn" onClick={next}>
            次へ
          </button>
        </>
      )}
    </div>
  );
}

/** 文章送信の1文字ごとの○× */
function SmallFlash({ result }: { result: 'ok' | 'ng' }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setVisible(false), 600);
    return () => window.clearTimeout(t);
  }, []);
  if (!visible) return null;
  return <Judgement result={result} />;
}
