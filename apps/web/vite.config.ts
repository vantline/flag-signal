import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { loadQuestions } from '../../content/questions';
import pkg from './package.json' with { type: 'json' };

/** ビルドした日（日本時間）。公開日として「このアプリについて」に出す */
const buildDate = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
}).format(new Date());

/** ビルド時に問題ファイルを検証し、送れない文字があればビルドを止める */
function validateQuestions(): Plugin {
  return {
    name: 'validate-questions',
    buildStart() {
      const qs = loadQuestions();
      this.info(`questions.json: ${qs.length} 問 OK`);
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
  plugins: [
    validateQuestions(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.png'],
      manifest: {
        name: '手旗練習',
        short_name: '手旗練習',
        description: 'ボーイスカウトの手旗信号をゲーム感覚で練習するアプリ',
        lang: 'ja',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        // Android の起動画面の背景。アイコンの紺に合わせる
        background_color: '#1b1f4a',
        theme_color: '#2f6b45',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,mp3}'],
        // 紹介ページ（/guide/）はアプリとは別のページ。オフライン用に保存せず、アプリの画面に差し替えない
        globIgnores: ['guide/**'],
        navigateFallbackDenylist: [/^\/guide(\/|$)/],
      },
    }),
  ],
});
