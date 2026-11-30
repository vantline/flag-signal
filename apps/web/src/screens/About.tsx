import { navigate } from '../lib/router';

/** このアプリについて。バージョンと最終更新日はビルド時に埋め込む */
export function About() {
  return (
    <div className="screen">
      <header className="play-header">
        <button className="icon-btn" onClick={() => navigate({ name: 'home' })} aria-label="メニューへ戻る">
          ‹
        </button>
        <h1>このアプリについて</h1>
        <span className="progress" />
      </header>

      <div className="about-hero">
        <img className="about-icon" src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" />
        <p className="about-name">
          手旗練習 <span className="about-beta">β版</span>
        </p>
      </div>

      <p className="about-desc">
        ボーイスカウトの手旗信号を、
        <br />
        読み取りと送信で練習するアプリ。
        <br />
        一度開けば、電波がないところでも使える。
      </p>

      <dl className="about-list">
        <div>
          <dt>バージョン</dt>
          <dd>{__APP_VERSION__}</dd>
        </div>
        <div>
          <dt>最終更新日</dt>
          <dd>{__BUILD_DATE__}</dd>
        </div>
        <div>
          <dt>お問い合わせ</dt>
          <dd>
            <a href="mailto:flag-signal-app@googlegroups.com">flag-signal-app@googlegroups.com</a>
          </dd>
        </div>
      </dl>

      <p className="about-unofficial">
        このアプリは、ボーイスカウト日本連盟の
        <br />
        公式アプリではありません。
      </p>
    </div>
  );
}
