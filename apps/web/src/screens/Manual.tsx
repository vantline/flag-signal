import { useMemo, useState } from 'react';
import {
  ALL_AREAS,
  DEFAULT_SPEED,
  GOJUON_ROWS,
  POSES,
  areaRect,
  buildTimeline,
  getKana,
  getPose,
  type PoseId,
} from '@flag-signal/domain';
import { Figure, type FigureView } from '../components/Figure';
import { useSignalSequence } from '../components/SignalPlayer';
import { navigate } from '../lib/router';

type Tab = 'poses' | 'kana';

export function Manual() {
  const [tab, setTab] = useState<Tab>('poses');
  const [view, setView] = useState<FigureView>('front');
  const [pose, setPose] = useState<PoseId | null>(null);
  const [kana, setKana] = useState<string | null>(null);

  return (
    <div className="screen">
      <header className="play-header">
        <button className="icon-btn" onClick={() => navigate({ name: 'home' })} aria-label="メニューへ戻る">
          ‹
        </button>
        <h1>マニュアル</h1>
        <span className="progress" />
      </header>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'poses'} onClick={() => setTab('poses')}>
          原画
        </button>
        <button role="tab" aria-selected={tab === 'kana'} onClick={() => setTab('kana')}>
          カナ表
        </button>
      </div>

      {tab === 'poses' && (
        <>
          <div className="segmented">
            <button aria-pressed={view === 'front'} onClick={() => setView('front')}>
              正面（読み取り）
            </button>
            <button aria-pressed={view === 'back'} onClick={() => setView('back')}>
              後ろ姿（送信）
            </button>
          </div>
          <div className="pose-grid">
            {POSES.map((p) => (
              <button key={p.id} className="pose-card" onClick={() => setPose(p.id)}>
                <Figure pose={p.id} view={view} animateMotion={false} tweenMs={0} />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
          <p className="note">赤い旗は右手、白い旗は左手。タップすると詳しく見られる</p>
        </>
      )}

      {tab === 'kana' && (
        <div className="kana-table">
          {GOJUON_ROWS.flat().map((k, i) =>
            k ? (
              <button key={i} className="kana-cell" onClick={() => setKana(k)}>
                <strong>{k}</strong>
                <small>{getKana(k).signals.map((s) => getPose(s).label).join('・')}</small>
              </button>
            ) : (
              <span key={i} />
            ),
          )}
        </div>
      )}

      {pose && <PoseDetail pose={pose} onClose={() => setPose(null)} />}
      {kana && <KanaDetail kana={kana} onClose={() => setKana(null)} />}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="閉じる">
            ×
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

/** 後ろ姿の下に、送信で押すエリアを敷く。その原画で押すエリアに色を付ける */
function AreaGuide({ pose, children }: { pose: PoseId; children: React.ReactNode }) {
  const targets = new Set(getPose(pose).areaSets.flat());
  return (
    <div className="area-guide">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {ALL_AREAS.map((a) => {
          const r = areaRect(a);
          return (
            <rect
              key={a}
              x={r.x * 100}
              y={r.y * 100}
              width={r.w * 100}
              height={r.h * 100}
              className={targets.has(a) ? 'area on' : 'area'}
            />
          );
        })}
      </svg>
      {children}
    </div>
  );
}

function PoseDetail({ pose, onClose }: { pose: PoseId; onClose: () => void }) {
  const def = getPose(pose);
  // 1回だけの動き（11）は、もう一度ボタンで再生し直す
  const [replay, setReplay] = useState(0);
  return (
    <Modal title={def.id === '-' ? '原姿' : `原画 ${def.label}`} onClose={onClose}>
      <p className="detail-desc">{def.description}</p>
      <div className="detail-figures">
        <figure>
          <Figure pose={pose} view="front" motionMs={1400} replayKey={replay} />
          <figcaption>正面（読み取り）</figcaption>
        </figure>
        <figure>
          <AreaGuide pose={pose}>
            <Figure pose={pose} view="back" motionMs={1400} replayKey={replay} bare />
          </AreaGuide>
          <figcaption>後ろ姿（送信）</figcaption>
        </figure>
      </div>
      {def.motionOnce && (
        <div className="tool-row">
          <button className="btn" onClick={() => setReplay((r) => r + 1)}>
            もう一度
          </button>
        </div>
      )}
      <p className="detail-howto">
        {def.gesture === 'circle'
          ? '送信: 1本の指で大きく円を描く'
          : def.gesture === 'diagonal-swipe'
            ? '送信: 2本の指で左上から右下へ同時にスワイプ'
            : `送信: 色の付いたエリアを2本の親指で長押し${def.areaSets.length > 1 ? '（どちらの押し方でもよい）' : ''}`}
      </p>
    </Modal>
  );
}

export function KanaDetail({ kana, onClose }: { kana: string; onClose: () => void }) {
  const timeline = useMemo(() => buildTimeline([kana], DEFAULT_SPEED), [kana]);
  const [playKey, setPlayKey] = useState(1);
  // 正面と後ろ姿を同じタイミングで動かす。後ろ姿は、今の原画で押すエリアに色が付く
  const { pose, stepMs } = useSignalSequence(timeline, playKey);
  return (
    <Modal title={`「${kana}」の送り方`} onClose={onClose}>
      <div className="detail-figures">
        <figure>
          <Figure pose={pose} view="front" motionMs={stepMs} />
          <figcaption>正面（読み取り）</figcaption>
        </figure>
        <figure>
          <AreaGuide pose={pose}>
            <Figure pose={pose} view="back" motionMs={stepMs} bare />
          </AreaGuide>
          <figcaption>後ろ姿（送信）</figcaption>
        </figure>
      </div>
      <p className="detail-now" aria-live="polite">
        {pose === '-' ? '原姿' : `原画 ${getPose(pose).label}`}
      </p>
      <p className="detail-desc">
        {getKana(kana)
          .signals.map((s) => getPose(s).label)
          .join(' → ')}{' '}
        → 原姿
      </p>
      <button className="btn" onClick={() => setPlayKey((k) => k + 1)}>
        もう一度
      </button>
    </Modal>
  );
}
