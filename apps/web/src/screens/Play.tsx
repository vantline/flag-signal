import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SPEED,
  READ_SPEEDS,
  gameRule,
  getMode,
  isGameOver,
  judgeGame,
  startGame,
  tickGame,
  withReadSpeed,
  type GameState,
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

/** 練習（決まった問題数）か、タイムアタック（持ち時間がなくなるまで） */
type PlayKind = 'practice' | 'game';

/** 速さを選べるモード（カナと文章の読み取り） */
const SPEED_MODES: readonly ModeId[] = ['kana-read', 'sentence-read'];

/**
 * 小さな設定はこの端末のブラウザだけに残す。読めない・書けない環境でも練習は止めない
 */
function loadSetting(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function saveSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 保存できなくても、この回は選んだ設定で進める
  }
}

/**
 * 選んだ速さを覚えておき、次も同じ速さで始める。カナと文章で別々に覚える。初めては「普通」
 */
const speedKey = (modeId: ModeId) => `flag-signal.readSpeed.${modeId}`;
/** モードごとに分ける前の保存先。分けたあと最初の1回だけ使う */
const OLD_SPEED_KEY = 'flag-signal.readSpeed';
function loadReadSpeed(modeId: ModeId): ReadSpeedId {
  const v = loadSetting(speedKey(modeId)) ?? loadSetting(OLD_SPEED_KEY);
  return READ_SPEEDS.some((r) => r.id === v) ? (v as ReadSpeedId) : 'normal';
}

/** 練習とタイムアタックのどちらを選んだかも、モードごとに覚える。初めては練習 */
const kindKey = (modeId: ModeId) => `flag-signal.playKind.${modeId}`;
function loadKind(modeId: ModeId): PlayKind {
  return loadSetting(kindKey(modeId)) === 'game' ? 'game' : 'practice';
}

/** タイムアタックの最高記録（モードごと） */
const bestKey = (modeId: ModeId) => `flag-signal.best.${modeId}`;
function loadBest(modeId: ModeId): number {
  const n = Number(loadSetting(bestKey(modeId)));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const HOW_TO: Record<ModeId, string> = {
  'number-read': 'キャラの原画を見て、番号を答えよう',
  'kana-read': '原画の並びを見て、カナを答えよう',
  'sentence-read': '文章の原画を見て、カナで書き取ろう。字と字の間は原姿に戻るよ',
  'number-send': 'スマホを両手で持って、2本の親指で原画を送ろう',
  'kana-send': '原画を続けて送り、原姿に戻すと1文字確定',
  'sentence-send': '1文字ずつ送ろう。字と字の間は原姿に戻す',
};

const sec = (ms: number) => `${Math.round(ms / 1000)}秒`;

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
    saveSetting(speedKey(modeId), id);
  };
  const speed = canPickSpeed ? withReadSpeed(DEFAULT_SPEED, readSpeed) : DEFAULT_SPEED;

  // --- タイムアタック ---
  const [kind, setKind] = useState<PlayKind>(() => loadKind(modeId));
  const pickKind = (k: PlayKind) => {
    setKind(k);
    saveSetting(kindKey(modeId), k);
  };
  const rule = gameRule(modeId);
  const [game, setGame] = useState<GameState>(() => startGame(rule));
  const [best, setBest] = useState(() => loadBest(modeId));
  const [newRecord, setNewRecord] = useState(false);
  /** 正解・不正解で増減した秒数を一瞬見せる */
  const [delta, setDelta] = useState<{ ms: number; key: number } | null>(null);
  const gameRef = useRef(game);
  /** 持ち時間が減っている最中か（問題を出し終えてから答えるまで） */
  const running = useRef(false);
  const lastTick = useRef(0);
  const ended = useRef(false);
  const fetching = useRef(false);
  const isGame = kind === 'game';

  const updateGame = (g: GameState) => {
    gameRef.current = g;
    setGame(g);
  };

  /** 減っている分の時間を持ち時間に反映する */
  const tick = () => {
    if (!running.current) return;
    const now = performance.now();
    updateGame(tickGame(gameRef.current, now - lastTick.current));
    lastTick.current = now;
  };

  const endGame = () => {
    if (ended.current) return;
    ended.current = true;
    running.current = false;
    const score = gameRef.current.score;
    const prev = loadBest(modeId);
    setNewRecord(score > prev);
    if (score > prev) {
      saveSetting(bestKey(modeId), String(score));
      setBest(score);
    }
    setPhase('result');
  };

  useEffect(() => {
    if (phase !== 'playing' || !isGame) return;
    const id = window.setInterval(() => {
      if (ended.current || !running.current) return;
      tick();
      if (isGameOver(gameRef.current)) endGame();
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isGame]);

  const onClockStart = () => {
    if (!isGame || ended.current || running.current) return;
    running.current = true;
    lastTick.current = performance.now();
  };

  const start = async () => {
    unlockAudio();
    setPhase('loading');
    const qs = await generateQuestions(mode, weak);
    setItems(qs);
    setIndex(0);
    setOutcomes([]);
    setSessionId(newId());
    updateGame(startGame(rule));
    running.current = false;
    ended.current = false;
    fetching.current = false;
    setNewRecord(false);
    setDelta(null);
    setPhase('playing');
    playSound('question');
  };

  // 判定が決まった時点で保存する（○のあとすぐ画面を離れても記録が残るように）
  const onJudged = (o: QuestionOutcome) => {
    const ts = Date.now();
    void saveAttempts(
      o.records.map((r) => ({ ...r, ts, sessionId, mode: modeId, speed, ...(isGame ? { game: true } : {}) })),
    );
    if (!isGame || ended.current) return;
    tick();
    running.current = false;
    const item = items[index];
    const points = item?.kind === 'sentence' ? (item.q as QuestionWithLetters).letters.length : 1;
    const g = judgeGame(gameRef.current, rule, o.correct, points);
    updateGame(g);
    setDelta({ ms: o.correct ? rule.bonusMs : -rule.penaltyMs, key: ts });
    // 時間切れでも、○×を少し見せてから終える
    if (isGameOver(g)) window.setTimeout(endGame, 1000);
  };

  const onDone = (o: QuestionOutcome) => {
    const all = [...outcomes, o];
    setOutcomes(all);
    if (isGame) {
      if (ended.current) return;
      // 問題が足りなくなる前に、次の分を作っておく
      if (index + 3 >= items.length && !fetching.current) {
        fetching.current = true;
        void generateQuestions(mode, weak).then((qs) => {
          setItems((prev) => [...prev, ...qs]);
          fetching.current = false;
        });
      }
      setIndex(index + 1);
      playSound('question');
      return;
    }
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
        <span className="progress">{isGame ? `${game.score}点` : `${index + 1} / ${items.length}`}</span>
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
          <div className="segmented kind-pick" role="group" aria-label="遊び方">
            <button aria-pressed={!isGame} onClick={() => pickKind('practice')}>
              練習（{mode.setSize}問）
            </button>
            <button aria-pressed={isGame} onClick={() => pickKind('game')}>
              タイムアタック
            </button>
          </div>
          <p className="how-to">{HOW_TO[modeId]}</p>
          {isGame ? (
            <div className="game-info">
              <p className="game-rule">
                持ち時間 {sec(rule.startMs)}。正解で +{sec(rule.bonusMs)}、まちがえると −{sec(rule.penaltyMs)}。
                <br />
                0秒になったら終わり。
                {mode.subject === 'sentence' ? '得点は正解した文章の文字数' : '得点は正解の数'}
              </p>
              <p className="game-best">
                最高記録 <strong>{best > 0 ? `${best}点` : 'まだなし'}</strong>
              </p>
            </div>
          ) : (
            <p className="set-info">{mode.setSize}問</p>
          )}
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
          {isGame ? (
            <>
              <p className="result-score">
                <strong>{game.score}</strong> 点
              </p>
              <p className={`game-best${newRecord ? ' new' : ''}`}>
                {newRecord ? '新記録！' : `最高記録 ${best}点`}
              </p>
            </>
          ) : (
            <p className="result-score">
              <strong>{correct}</strong> / {outcomes.length}
            </p>
          )}
          <dl className="result-stats">
            <div>
              <dt>{isGame ? '正解数' : '正答率'}</dt>
              <dd>{isGame ? `${correct} / ${outcomes.length}` : formatPercent(correct / outcomes.length)}</dd>
            </div>
            <div>
              <dt>{isGame ? '正答率' : '合計時間'}</dt>
              <dd>{isGame ? formatPercent(correct / outcomes.length) : formatSec(total)}</dd>
            </div>
            <div>
              <dt>1問の平均</dt>
              <dd>{total === undefined ? '-' : formatSec(total / correct)}</dd>
            </div>
          </dl>
          {outcomes.length > 0 && (
            <ol className="result-list">
              {outcomes.map((o, i) => (
                <li key={i} className={o.correct ? 'ok' : 'ng'}>
                  <span className="mark">{o.correct ? '○' : '×'}</span>
                  <span className="label">{o.label}</span>
                  <span className="time">{o.correct ? formatSec(o.ms) : '-'}</span>
                </li>
              ))}
            </ol>
          )}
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
      {isGame && <GameBar remainingMs={game.remainingMs} fullMs={rule.startMs} delta={delta} />}
      {item ? (
        renderRunner(modeId, item, key, speed, onDone, onJudged, onClockStart)
      ) : (
        <p className="note">問題を準備中…</p>
      )}
    </div>
  );
}

/** タイムアタックの残り時間。棒は最初の持ち時間を満タンとする */
function GameBar({
  remainingMs,
  fullMs,
  delta,
}: {
  remainingMs: number;
  fullMs: number;
  delta: { ms: number; key: number } | null;
}) {
  const ratio = Math.min(1, remainingMs / fullMs);
  const low = remainingMs <= 5000;
  return (
    <div className={`game-bar${low ? ' low' : ''}`} role="timer" aria-label={`残り${Math.ceil(remainingMs / 1000)}秒`}>
      <span className="game-time">
        <strong>{(remainingMs / 1000).toFixed(1)}</strong>秒
      </span>
      <span className="game-meter">
        <span className="game-meter-fill" style={{ width: `${ratio * 100}%` }} />
      </span>
      {delta && (
        <span key={delta.key} className={`game-delta ${delta.ms > 0 ? 'up' : 'down'}`}>
          {delta.ms > 0 ? '+' : '−'}
          {Math.round(Math.abs(delta.ms) / 1000)}秒
        </span>
      )}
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
  onClockStart: () => void,
) {
  const common = { speed, onDone, onJudged, onClockStart };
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
