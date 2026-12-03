import { useState } from 'react';
import {
  DEFAULT_SPEED,
  READ_SPEEDS,
  getMode,
  withReadSpeed,
  type ModeId,
  type PoseId,
  type ReadSpeedId,
  type SpeedProfile,
} from '@flag-signal/domain';
import { saveAttempts } from '../lib/db';
import { formatPercent, formatSec, newId } from '../lib/format';
import { generateQuestions, type QuizItem } from '../lib/generate';
import { navigate } from '../lib/router';
import { playSound, unlockAudio } from '../lib/sound';
import type { QuestionWithLetters } from '../lib/questions';
import { KanaReadRunner, NumberReadRunner, SentenceReadRunner } from './runners/ReadRunners';
import { KanaSendRunner, NumberSendRunner, SentenceSendRunner } from './runners/SendRunners';
import type { QuestionOutcome } from './runners/types';

type Phase = 'ready' | 'loading' | 'playing' | 'result';

/** 速さを選べるモード（カナと文章の読み取り） */
const SPEED_MODES: readonly ModeId[] = ['kana-read', 'sentence-read'];

/**
 * 選んだ速さを覚えておき、次も同じ速さで始める。カナと文章で別々に覚える。
 * 初めては「普通」（この端末のブラウザだけに残す）
 */
const speedKey = (modeId: ModeId) => `flag-signal.readSpeed.${modeId}`;
/** モードごとに分ける前の保存先。分けたあと最初の1回だけ使う */
const OLD_SPEED_KEY = 'flag-signal.readSpeed';
function loadReadSpeed(modeId: ModeId): ReadSpeedId {
  try {
    const v = localStorage.getItem(speedKey(modeId)) ?? localStorage.getItem(OLD_SPEED_KEY);
    if (READ_SPEEDS.some((r) => r.id === v)) return v as ReadSpeedId;
  } catch {
    // 読めない環境では普通にする
  }
  return 'normal';
}
function saveReadSpeed(modeId: ModeId, id: ReadSpeedId) {
  try {
    localStorage.setItem(speedKey(modeId), id);
  } catch {
    // 保存できなくても、この回は選んだ速さで進める
  }
}


const HOW_TO: Record<ModeId, string> = {
  'number-read': 'キャラの原画を見て、番号を答えよう',
  'kana-read': '原画の並びを見て、カナを答えよう',
  'sentence-read': '文章の原画を見て、カナで書き取ろう。字と字の間は原姿に戻るよ',
  'number-send': 'スマホを両手で持って、2本の親指で原画を送ろう',
  'kana-send': '原画を続けて送り、原姿に戻すと1文字確定',
  'sentence-send': '1文字ずつ送ろう。字と字の間は原姿に戻す',
};

export function Play({ mode: modeId }: { mode: ModeId }) {
  const mode = getMode(modeId);
  const [phase, setPhase] = useState<Phase>('ready');
  const [weak, setWeak] = useState(false);
  const [items, setItems] = useState<QuizItem[]>([]);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<QuestionOutcome[]>([]);
  const [sessionId, setSessionId] = useState('');
  const [readSpeed, setReadSpeed] = useState<ReadSpeedId>(() => loadReadSpeed(modeId));
  const canPickSpeed = SPEED_MODES.includes(modeId);
  const pickSpeed = (id: ReadSpeedId) => {
    setReadSpeed(id);
    saveReadSpeed(modeId, id);
  };
  const speed = canPickSpeed ? withReadSpeed(DEFAULT_SPEED, readSpeed) : DEFAULT_SPEED;

  const start = async () => {
    unlockAudio();
    setPhase('loading');
    const qs = await generateQuestions(mode, weak);
    setItems(qs);
    setIndex(0);
    setOutcomes([]);
    setSessionId(newId());
    setPhase('playing');
    playSound('question');
  };

  // 判定が決まった時点で保存する（○のあとすぐ画面を離れても記録が残るように）
  const onJudged = (o: QuestionOutcome) => {
    const ts = Date.now();
    void saveAttempts(o.records.map((r) => ({ ...r, ts, sessionId, mode: modeId, speed })));
  };

  const onDone = (o: QuestionOutcome) => {
    const all = [...outcomes, o];
    setOutcomes(all);
    if (index + 1 >= items.length) {
      setPhase('result');
    } else {
      setIndex(index + 1);
      playSound('question');
    }
  };

  const header = (
    <header className="play-header">
      <button className="icon-btn" onClick={() => navigate({ name: 'home' })} aria-label="メニューへ戻る">
        ‹
      </button>
      <h1>{mode.title}</h1>
      {phase === 'playing' ? (
        <span className="progress">
          {index + 1} / {items.length}
        </span>
      ) : (
        <span className="progress" />
      )}
    </header>
  );

  if (phase === 'ready' || phase === 'loading') {
    return (
      <div className="screen">
        {header}
        <div className="ready">
          <p className="how-to">{HOW_TO[modeId]}</p>
          <p className="set-info">{mode.setSize}問</p>
          {canPickSpeed && (
            <div className="speed-pick">
              <span>速さ</span>
              <div className="segmented" role="group" aria-label="速さ">
                {READ_SPEEDS.map((r) => (
                  <button key={r.id} aria-pressed={readSpeed === r.id} onClick={() => pickSpeed(r.id)}>
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="toggle">
            <input type="checkbox" checked={weak} onChange={(e) => setWeak(e.target.checked)} />
            <span>苦手を多めに出す</span>
          </label>
          <button className="btn primary big" onClick={start} disabled={phase === 'loading'}>
            スタート
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'result') {
    // 時間は正解した問題だけで集計する
    const corrects = outcomes.filter((o) => o.correct);
    const correct = corrects.length;
    const total = correct > 0 ? corrects.reduce((s, o) => s + o.ms, 0) : undefined;
    return (
      <div className="screen">
        {header}
        <div className="result">
          <p className="result-score">
            <strong>{correct}</strong> / {outcomes.length}
          </p>
          <dl className="result-stats">
            <div>
              <dt>正答率</dt>
              <dd>{formatPercent(correct / outcomes.length)}</dd>
            </div>
            <div>
              <dt>合計時間</dt>
              <dd>{formatSec(total)}</dd>
            </div>
            <div>
              <dt>1問の平均</dt>
              <dd>{total === undefined ? '-' : formatSec(total / correct)}</dd>
            </div>
          </dl>
          <ol className="result-list">
            {outcomes.map((o, i) => (
              <li key={i} className={o.correct ? 'ok' : 'ng'}>
                <span className="mark">{o.correct ? '○' : '×'}</span>
                <span className="label">{o.label}</span>
                <span className="time">{o.correct ? formatSec(o.ms) : '-'}</span>
              </li>
            ))}
          </ol>
          <div className="tool-row">
            <button className="btn primary" onClick={start}>
              もう一度
            </button>
            <button className="btn" onClick={() => navigate({ name: 'home' })}>
              メニューへ
            </button>
          </div>
        </div>
      </div>
    );
  }

  const item = items[index];
  const key = `${sessionId}-${index}`;
  return (
    <div className="screen playing">
      {header}
      {renderRunner(modeId, item, key, speed, onDone, onJudged)}
    </div>
  );
}

function renderRunner(
  modeId: ModeId,
  item: QuizItem,
  key: string,
  speed: SpeedProfile,
  onDone: (o: QuestionOutcome) => void,
  onJudged: (o: QuestionOutcome) => void,
) {
  const common = { speed, onDone, onJudged };
  const pose = item.kind === 'pose' ? (item.pose as PoseId) : undefined;
  const kana = item.kind === 'kana' ? item.kana : undefined;
  const q = item.kind === 'sentence' ? (item.q as QuestionWithLetters) : undefined;
  switch (modeId) {
    case 'number-read':
      return <NumberReadRunner key={key} {...common} question={pose!} />;
    case 'kana-read':
      return <KanaReadRunner key={key} {...common} question={kana!} />;
    case 'sentence-read':
      return <SentenceReadRunner key={key} {...common} question={q!} />;
    case 'number-send':
      return <NumberSendRunner key={key} {...common} question={pose!} />;
    case 'kana-send':
      return <KanaSendRunner key={key} {...common} question={kana!} />;
    case 'sentence-send':
      return <SentenceSendRunner key={key} {...common} question={q!} />;
  }
}
