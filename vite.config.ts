/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// GitHub Pages proje sayfaları /<depo-adı>/ altında yayınlanır.
// Dağıtım iş akışı BASE_PATH'i ayarlar; yerelde kök (/) kullanılır.
const base = process.env.BASE_PATH ?? '/';

// Görsel model için kullanılan ONNX Runtime Web sürümü (WASM yolu sürüme bağlı → eski önbellekle karışmaz)
const ortPkg = ['node_modules/@huggingface/transformers/node_modules/onnxruntime-web/package.json', 'node_modules/onnxruntime-web/package.json'].find(existsSync);
const ortVersion: string = ortPkg ? JSON.parse(readFileSync(ortPkg, 'utf8')).version : 'yok';

// transformers.js varsayılan WASM'ı pakete ekliyor; biz public/ort altındaki küçük sürümü kullanıyoruz.
const dropUnusedOrtWasm = (): Plugin => ({
  name: 'tabak-drop-unused-ort-wasm',
  generateBundle(_opts, bundle) {
    for (const name of Object.keys(bundle)) if (/ort-wasm-simd-threaded\..*\.wasm$/.test(name)) delete bundle[name];
  },
});

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __ORT_VERSION__: JSON.stringify(ortVersion),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: base,
        name: 'Tabak: Beslenme ve Kilo Takibi',
        short_name: 'Tabak',
        description:
          'Öğün, su ve kilo kayıtlarınızı yalnızca kendi cihazınızda tutan Türkçe beslenme günlüğü.',
        lang: 'tr',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f3f6f8',
        theme_color: '#f3f6f8',
        categories: ['health', 'food', 'lifestyle'],
        // Uygulama simgesine uzun basınca (Android) çıkan kısayollar
        shortcuts: [
          { name: 'Öğün ekle', short_name: 'Öğün', url: `${base}#/ekle` },
          { name: 'Kilo gir', short_name: 'Kilo', url: `${base}#/kilo` },
          { name: 'Haftalık plan', short_name: 'Plan', url: `${base}#/plan` },
          { name: 'Alışveriş listesi', short_name: 'Alışveriş', url: `${base}#/alisveris` },
        ].map((s) => ({ ...s, icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }] })),
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest,json}', 'lisanslar.txt'],
        // Görsel model dosyaları büyük; yalnızca kullanıcı açarsa indirilip ayrı önbelleğe alınır.
        globIgnores: ['**/models/**', '**/ort/**', '**/ocr/**', '**/vision.worker-*.js', '**/ocr.worker-*.js'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            // Sürümlü/hash'li büyük dosyalar: bir kez indir, önbellekten kullan
            // (/ort/ model çalıştırıcısıdır; etiket okuma da kullanır, bkz. removeVisionModel)
            urlPattern: ({ url }) =>
              url.origin === self.location.origin && (url.pathname.includes('/ort/') || url.pathname.includes('/vision.worker-') || url.pathname.includes('/models/tabak-pool-')),
            handler: 'CacheFirst',
            options: {
              cacheName: 'tabak-gorsel-model',
              expiration: { maxEntries: 10 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Barkod çözücü: görsel model silinse de kalır
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/zxing_reader-'),
            handler: 'CacheFirst',
            options: { cacheName: 'tabak-barkod', expiration: { maxEntries: 2 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // Besin etiketi okuma: ilk taramada iner, sonra çevrimdışı çalışır. Dört dosya: iki model, harf listesi ve
            // worker; sınır dört olduğu için önceki sürümün dosyaları silinir
            urlPattern: ({ url }) => url.origin === self.location.origin && (url.pathname.includes('/ocr/') || url.pathname.includes('/ocr.worker-')),
            handler: 'CacheFirst',
            options: { cacheName: 'tabak-etiket-okuma', expiration: { maxEntries: 4 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // Etiket gömmeleri küçük; çevrimdışı çalışır, çevrimiçiyken arka planda yenilenir
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/models/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'tabak-gorsel-etiket', cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  worker: {
    format: 'es',
    plugins: () => [dropUnusedOrtWasm()],
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts'],
    env: { TZ: 'Europe/Istanbul' },
  },
});
