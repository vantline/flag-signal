import { MODES } from '@flag-signal/domain';
import { Figure } from '../components/Figure';
import { routeHref } from '../lib/router';

export function Home() {
  const read = MODES.filter((m) => m.direction === 'read');
  const send = MODES.filter((m) => m.direction === 'send');
  return (
    <div className="screen home">
      <header className="home-header">
        <Figure className="home-figure" pose="10" view="front" />
        <h1>手旗練習</h1>
      </header>

      <section className="menu-section">
        <h2>読み取り</h2>
        <p className="menu-desc">キャラの手旗を見て答える</p>
        <div className="menu-grid">
          {read.map((m) => (
            <a key={m.id} className="menu-btn read" href={routeHref({ name: 'play', mode: m.id })}>
              {m.title.replace('読み取り', '')}
            </a>
          ))}
        </div>
      </section>

      <section className="menu-section">
        <h2>送信</h2>
        <p className="menu-desc">スマホを両手で持って、親指で送る</p>
        <div className="menu-grid">
          {send.map((m) => (
            <a key={m.id} className="menu-btn send" href={routeHref({ name: 'play', mode: m.id })}>
              {m.title.replace('送信', '')}
            </a>
          ))}
        </div>
      </section>

      <section className="menu-section">
        <div className="menu-grid two">
          <a className="menu-btn sub" href={routeHref({ name: 'manual' })}>
            マニュアル
          </a>
          <a className="menu-btn sub" href={routeHref({ name: 'stats' })}>
            記録・分析
          </a>
          <a className="menu-btn sub" href={routeHref({ name: 'chart' })}>
            手旗早見表
          </a>
          <a className="menu-btn sub" href={routeHref({ name: 'about' })}>
            このアプリについて
          </a>
        </div>
      </section>
    </div>
  );
}
