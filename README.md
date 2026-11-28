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

## アイコンの作り直し

```powershell
npm run icons -w @flag-signal/web
```
