# flag-signal

ボーイスカウトの手旗信号を、スマホでゲーム感覚で練習する PWA。
考え方は [docs/concept.md](docs/concept.md) を参照。

## 構成

```
packages/domain/   原画・カナ・文章の定義、文字の変換、正誤判定、集計（画面とサーバーで共有）
apps/web/          PWA（React + TypeScript + Vite）
content/           問題文（questions.json）
legacy/            v0（phina.js 版）。v1 が完成するまで参照用に残す
docs/              コンセプト
```

## 開発

Node.js 22 以降。

```powershell
npm install
npm run dev        # 開発サーバー（http://localhost:5173、同じ Wi-Fi のスマホからも開ける）
npm test           # ドメインと問題ファイルのテスト
npm run typecheck
npm run build      # apps/web/dist に出力
```

送信パッドは PC のマウスでも確認できる（エリアを2回クリックで組み合わせ、Shift＋斜めドラッグで 11、円を描くドラッグで 0）。

## 問題文の差し替え

`content/questions.json` を編集して push する。ビルド時に検証され、手旗で送れない文字（ー、数字、記号、空白など）があるとビルドが止まる。

## 公開（Cloudflare Workers）

静的ファイル（`apps/web/dist`）を Cloudflare Workers で配信する。設定は `wrangler.jsonc`、配信ヘッダーは `apps/web/public/_headers`。

### GitHub 連携（main に push すると自動で公開）

初回だけ Cloudflare のダッシュボードで設定する。

1. Workers & Pages → 作成 → 「リポジトリをインポート」で GitHub と接続し、`vantline/flag-signal` を選ぶ
2. 次のとおり設定して作成する
   - プロジェクト名: `flag-signal`（`wrangler.jsonc` の `name` と同じにする）
   - ビルドコマンド: `npm run build`
   - デプロイコマンド: `npx wrangler deploy`
   - ルートディレクトリ: `/`（そのまま）
   - 本番ブランチ: `main`
3. 公開先は `https://flag-signal.<アカウントのサブドメイン>.workers.dev`

以後は main に push するたびにビルドと公開が行われる。問題文（`content/questions.json`）の差し替えも push だけでよい。

### 手元から公開する場合

```powershell
npx wrangler login   # 初回だけ。ブラウザで Cloudflare にログイン
npm run deploy
```

## アイコンの作り直し

```powershell
npm run icons -w @flag-signal/web
```
