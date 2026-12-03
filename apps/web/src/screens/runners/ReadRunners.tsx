import { useMemo, useState } from 'react';
import { buildTimeline, compareLetters, getKana, getPose, type PoseId } from '@flag-signal/domain';
import { Figure, MiniPose } from '../../components/Figure';
import { SignalPlayer } from '../../components/SignalPlayer';
import { Judgement, KanaKeyboard, NumberPad } from '../../components/QuizParts';
import type { QuestionWithLetters } from '../../lib/questions';
import type { RunnerProps } from './types';
import { useFinish } from './useFinish';

function NextButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="btn primary next-btn" onClick={onClick}>
      次へ
    </button>
  );
}

/** 数字読み取り: 正面の姿を見て、番号を選ぶ */
export function NumberReadRunner({ question, onDone, onJudged, onClockStart }: RunnerProps<PoseId>) {
  const { outcome, finish, next, elapsed } = useFinish({ onDone, onJudged, onClockStart });
  const [picked, setPicked] = useState<PoseId | null>(null);
  const label = getPose(question).label;

  const pick = (p: PoseId) => {
    if (picked) return;
    setPicked(p);
    const correct = p === question;
    const ms = elapsed();
    finish({ correct, ms, label, records: [{ kind: 'pose', item: question, answer: p, correct, ms }] });
  };

  return (
    <div className="runner">
      <div className="stage">
        <Figure className="stage-figure" pose={question} view="front" />
        <Judgement result={outcome ? (outcome.correct ? 'ok' : 'ng') : null} />
      </div>
      <p className="prompt">この原画の番号は？</p>
      <NumberPad
        onPick={pick}
        disabled={!!picked}
        marks={picked ? { [question]: 'ok', ...(picked !== question ? { [picked]: 'ng' } : {}) } : undefined}
      />
      {outcome && !outcome.correct && <NextButton onClick={next} />}
    </div>
  );
}

/** カナ読み取り: 原画の並びを見て、カナを選ぶ */
export function KanaReadRunner({ question, speed, onDone, onJudged, onClockStart, noHint }: RunnerProps<string>) {
  // 時間は、原画を送り終えて原姿に戻ったときから測る
  const { outcome, finish, next, elapsed, startClock } = useFinish({ onDone, onJudged, onClockStart }, 900, false);
  const timeline = useMemo(() => buildTimeline([question], speed), [question, speed]);
  const [playKey, setPlayKey] = useState(1);
  const [hint, setHint] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  const answer = (k: string | null) => {
    if (outcome) return;
    setPicked(k);
    const correct = k === question;
    const ms = elapsed();
    finish({
      correct,
      ms,
      label: question,
      records: [{ kind: 'kana', item: question, answer: k ?? '', correct, ms, revealed: hint || k === null }],
    });
    if (k === null) setHint(true);
  };

  return (
    <div className="runner">
      <div className="stage">
        <SignalPlayer className="stage-figure" timeline={timeline} playKey={playKey} onReturn={startClock} />
        <Judgement result={outcome ? (outcome.correct ? 'ok' : 'ng') : null} />
      </div>
      <div className="tool-row">
        <button className="btn" onClick={() => setPlayKey((k) => k + 1)}>
          もう一度
        </button>
        {!noHint && (
          <button className="btn" onClick={() => setHint(true)} disabled={hint}>
            ヒント
          </button>
        )}
        <button className="btn" onClick={() => answer(null)} disabled={!!outcome}>
          答え
        </button>
      </div>
      {hint && (
        <div className="mini-row">
          {getKana(question).signals.map((s, i) => (
            <MiniPose key={i} pose={s} view="front" />
          ))}
        </div>
      )}
      <KanaKeyboard
        onKey={answer}
        disabled={!!outcome}
        marks={outcome ? { [question]: 'ok', ...(picked && picked !== question ? { [picked]: 'ng' } : {}) } : undefined}
      />
      {outcome && !outcome.correct && <NextButton onClick={next} />}
    </div>
  );
}

/** 文章読み取り: 文章の原画を見て、カナで書き取る */
export function SentenceReadRunner({ question, speed, onDone, onJudged, onClockStart }: RunnerProps<QuestionWithLetters>) {
  // 時間は、最後の文字を送り終えて原姿に戻ったときから測る
  const { outcome, finish, next, elapsed, startClock } = useFinish({ onDone, onJudged, onClockStart }, 1500, false);
  const timeline = useMemo(() => buildTimeline(question.letters, speed), [question, speed]);
  const [playKey, setPlayKey] = useState(1);
  const [typed, setTyped] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const result = outcome ? compareLetters(question.letters, typed) : null;

  const submit = (reveal = false) => {
    if (outcome) return;
    const marks = compareLetters(question.letters, typed);
    const correct = !reveal && typed.length === question.letters.length && marks.every(Boolean);
    const ms = elapsed();
    const perLetter = Math.round(ms / question.letters.length);
    if (reveal) setRevealed(true);
    finish({
      correct,
      ms,
      label: question.text,
      records: [
        {
          kind: 'sentence',
          item: question.letters.join(''),
          answer: typed.join(''),
          correct,
          ms,
          revealed: reveal,
        },
        ...question.letters.map((l, i) => ({
          kind: 'kana' as const,
          item: l,
          answer: typed[i] ?? '',
          correct: !reveal && marks[i],
          ms: perLetter,
          revealed: reveal,
        })),
      ],
    });
  };

  return (
    <div className="runner">
      <div className="stage">
        <SignalPlayer className="stage-figure" timeline={timeline} playKey={playKey} onReturn={startClock} />
        <Judgement result={outcome ? (outcome.correct ? 'ok' : 'ng') : null} />
      </div>
      <div className="tool-row">
        <button className="btn" onClick={() => setPlayKey((k) => k + 1)}>
          もう一度
        </button>
        <button className="btn" onClick={() => submit(true)} disabled={!!outcome}>
          答え
        </button>
      </div>
      <div className="typed" aria-live="polite">
        {outcome ? (
          <div className="letters">
            {question.letters.map((l, i) => (
              <span key={i} className={`letter ${result![i] ? 'ok' : 'ng'}`}>
                {l}
                {!result![i] && <small>{typed[i] ?? '・'}</small>}
              </span>
            ))}
          </div>
        ) : (
          <div className="letters">
            {typed.length === 0 && <span className="placeholder">見えた文字を入力</span>}
            {typed.map((l, i) => (
              <span key={i} className="letter">
                {l}
              </span>
            ))}
          </div>
        )}
        {(revealed || (outcome && !outcome.correct)) && <p className="answer-text">答え: {question.text}</p>}
      </div>
      {!outcome && (
        <KanaKeyboard
          onKey={(k) => setTyped((t) => [...t, k])}
          extra={
            <>
              <button className="key wide" onClick={() => setTyped((t) => t.slice(0, -1))}>
                消す
              </button>
              <button className="key wide primary" onClick={() => submit()} disabled={typed.length === 0}>
                回答
              </button>
            </>
          }
        />
      )}
      {outcome && !outcome.correct && <NextButton onClick={next} />}
    </div>
  );
}
