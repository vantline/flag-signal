import { useEffect, useMemo, useState } from 'react';
import {
  GOJUON_ROWS,
  MODES,
  NUMBER_POSE_IDS,
  confusions,
  getPose,
  itemStats,
  median,
  weakWeight,
  type Direction,
  type ItemStat,
} from '@flag-signal/domain';
import { clearAttempts, loadAttempts, type AttemptRecord } from '../lib/db';
import { formatPercent, formatSec } from '../lib/format';
import { navigate } from '../lib/router';

/** 正答率から色を決める（赤→黄→緑）。記録がなければ灰色 */
function heatColor(stat: ItemStat | undefined): string {
  if (!stat) return 'var(--heat-none)';
  const acc = stat.correct / stat.n;
  const hue = Math.round(acc * 120);
  return `hsl(${hue} 70% 82%)`;
}

const TIME_BUCKETS = [
  { label: '〜1秒', max: 1000 },
  { label: '1〜2秒', max: 2000 },
  { label: '2〜3秒', max: 3000 },
  { label: '3〜5秒', max: 5000 },
  { label: '5秒〜', max: Infinity },
];

export function Stats() {
  const [attempts, setAttempts] = useState<AttemptRecord[] | null>(null);
  const [direction, setDirection] = useState<Direction>('read');

  useEffect(() => {
    void loadAttempts().then(setAttempts);
  }, []);

  const data = useMemo(() => {
    if (!attempts) return null;
    const dirAttempts = attempts.filter((a) => a.mode.endsWith(direction));
    const kana = dirAttempts.filter((a) => a.kind === 'kana');
    const pose = dirAttempts.filter((a) => a.kind === 'pose');
    const kanaStats = itemStats(kana);
    const poseStats = itemStats(pose);
    const letterLike = [...kana, ...pose];
    const med = median(letterLike.filter((a) => a.correct).map((a) => a.ms));
    const weak = [...kanaStats.values(), ...poseStats.values()]
      .filter((s) => s.n >= 2)
      .map((s) => ({ s, w: weakWeight(s, med), isPose: poseStats.has(s.item) && !kanaStats.has(s.item) }))
      .sort((a, b) => b.w - a.w)
      .slice(0, 5);
    const buckets = TIME_BUCKETS.map((b, i) => ({
      label: b.label,
      count: letterLike.filter((a) => a.correct && a.ms < b.max && (i === 0 || a.ms >= TIME_BUCKETS[i - 1].max)).length,
    }));
    const modes = MODES.filter((m) => m.direction === direction).map((m) => {
      const rows = attempts.filter((a) => a.mode === m.id && a.kind === (m.subject === 'number' ? 'pose' : m.subject));
      const correct = rows.filter((r) => r.correct);
      return {
        mode: m,
        n: rows.length,
        accuracy: rows.length ? correct.length / rows.length : undefined,
        avgMs: correct.length ? correct.reduce((s, r) => s + r.ms, 0) / correct.length : undefined,
      };
    });
    return {
      kanaStats,
      poseStats,
      weak,
      buckets,
      modes,
      confusions: confusions(letterLike, 6),
    };
  }, [attempts, direction]);

  const reset = async () => {
    if (!window.confirm('この端末の記録をすべて消します。元に戻せません。よろしいですか？')) return;
    await clearAttempts();
    setAttempts([]);
  };

  const maxBucket = data ? Math.max(1, ...data.buckets.map((b) => b.count)) : 1;

  return (
    <div className="screen">
      <header className="play-header">
        <button className="icon-btn" onClick={() => navigate({ name: 'home' })} aria-label="メニューへ戻る">
          ‹
        </button>
        <h1>記録・分析</h1>
        <span className="progress" />
      </header>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={direction === 'read'} onClick={() => setDirection('read')}>
          読み取り
        </button>
        <button role="tab" aria-selected={direction === 'send'} onClick={() => setDirection('send')}>
          送信
        </button>
      </div>

      {!data ? (
        <p className="note">読み込み中…</p>
      ) : (
        <div className="stats">
          <section>
            <h2>モードごとの成績</h2>
            <table className="stats-table">
              <thead>
                <tr>
                  <th>モード</th>
                  <th>回数</th>
                  <th>正答率</th>
                  <th>平均時間</th>
                </tr>
              </thead>
              <tbody>
                {data.modes.map((m) => (
                  <tr key={m.mode.id}>
                    <td>{m.mode.title}</td>
                    <td>{m.n}</td>
                    <td>{formatPercent(m.accuracy)}</td>
                    <td>{formatSec(m.avgMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <h2>カナごとの正答率</h2>
            <div className="heatmap kana">
              {GOJUON_ROWS.flat().map((k, i) => {
                if (!k) return <span key={i} />;
                const s = data.kanaStats.get(k);
                return (
                  <div key={i} className="heat-cell" style={{ background: heatColor(s) }}>
                    <strong>{k}</strong>
                    <small>{s ? formatPercent(s.correct / s.n) : '-'}</small>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <h2>原画（数字）ごとの正答率</h2>
            <div className="heatmap pose">
              {NUMBER_POSE_IDS.map((id) => {
                const s = data.poseStats.get(id);
                return (
                  <div key={id} className="heat-cell" style={{ background: heatColor(s) }}>
                    <strong>{getPose(id).label}</strong>
                    <small>{s ? formatPercent(s.correct / s.n) : '-'}</small>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <h2>苦手トップ5</h2>
            {data.weak.length === 0 ? (
              <p className="note">まだ記録が少ないよ（2回以上出た文字から表示）</p>
            ) : (
              <ol className="weak-list">
                {data.weak.map(({ s, isPose }) => (
                  <li key={s.item}>
                    <strong>{isPose ? `原画 ${getPose(s.item as never).label}` : s.item}</strong>
                    <span>
                      正答率 {formatPercent(s.correct / s.n)}（{s.correct}/{s.n}）・ 平均 {formatSec(s.avgMs)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section>
            <h2>まちがえやすい組み合わせ</h2>
            {data.confusions.length === 0 ? (
              <p className="note">まだないよ</p>
            ) : (
              <ul className="confusion-list">
                {data.confusions.map((c) => (
                  <li key={`${c.expected}-${c.actual}`}>
                    <strong>{c.expected}</strong> を <strong>{c.actual}</strong> とまちがえた
                    <span className="count">{c.count}回</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2>回答時間の分布（正解のみ）</h2>
            <div className="histogram">
              {data.buckets.map((b) => (
                <div key={b.label} className="bar-row">
                  <span className="bar-label">{b.label}</span>
                  <span className="bar">
                    <span className="bar-fill" style={{ width: `${(b.count / maxBucket) * 100}%` }} />
                  </span>
                  <span className="bar-count">{b.count}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <p className="note">記録はこの端末の中だけに保存されています。</p>
            <button className="btn danger" onClick={reset}>
              記録をすべて消す
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
