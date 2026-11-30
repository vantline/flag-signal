import { useState } from 'react';
import { getPose, kanaChartGroups, type PoseId } from '@flag-signal/domain';
import { navigate } from '../lib/router';
import { KanaDetail } from './Manual';

/** 早見表の並び（データは変わらないので一度だけ作る） */
const GROUPS = kanaChartGroups();

/** 丸囲みの原画番号。逆2 は黒丸に白字 */
function Sig({ pose }: { pose: PoseId }) {
  const rev = pose === '逆2';
  return (
    <span className={`chart-sig${rev ? ' rev' : ''}`} aria-label={getPose(pose).label}>
      {rev ? '2' : pose}
    </span>
  );
}

/**
 * 手旗早見表。手旗早見表.drawio の木を縦横入れ替えて、1行に1文字を
 * 「①ー❷ー① ・・・ エ」の形で並べる。行をタップすると送り方を再生する。
 */
export function Chart() {
  const [kana, setKana] = useState<string | null>(null);
  return (
    <div className="screen">
      <header className="play-header">
        <button className="icon-btn" onClick={() => navigate({ name: 'home' })} aria-label="メニューへ戻る">
          ‹
        </button>
        <h1>手旗早見表</h1>
        <span className="progress" />
      </header>

      <p className="note chart-note">
        最初の原画ごとにまとめた表。<span className="chart-sig rev small">2</span> は逆2。タップすると送り方が見られる
      </p>

      <div className="chart">
        {GROUPS.map((g) => (
          <section key={g.first} className="chart-group" aria-labelledby={`chart-head-${g.first}`}>
            <h2 className="chart-head" id={`chart-head-${g.first}`}>
              原画{getPose(g.first).label}から始まる
            </h2>
            {g.items.map((k) => (
              <button key={k.kana} className="chart-row" onClick={() => setKana(k.kana)}>
                <span className="chart-path">
                  {k.signals.map((s, i) => (
                    <span key={i} className="chart-step">
                      {i > 0 && <span className="chart-link" aria-hidden />}
                      <Sig pose={s} />
                    </span>
                  ))}
                </span>
                <span className="chart-leader" aria-hidden />
                <span className="chart-kana">{k.kana}</span>
              </button>
            ))}
          </section>
        ))}
      </div>

      {kana && <KanaDetail kana={kana} onClose={() => setKana(null)} />}
    </div>
  );
}
