/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { aiLab } from './dev/ai-lab/plugin.ts';

// GitHub Pages proje sayfaları /<depo-adı>/ altında yayınlanır.
// Dağıtım iş akışı BASE_PATH'i ayarlar; yerelde kök (/) kullanılır.
const base = process.env.BASE_PATH ?? '/';

// Görsel model için kullanılan ONNX Runtime Web sürümü (WASM yolu sürüme bağlı → eski önbellekle karışmaz)
const ortVersion: string = JSON.parse(readFileSync('node_modules/onnxruntime-web/package.json', 'utf8')).version;

// ONNX Runtime varsayılan WASM'ı pakete ekliyor; biz public/ort altındaki küçük sürümü kullanıyoruz.
const dropUnusedOrtWasm = (): Plugin => ({
  name: 'tabak-drop-unused-ort-wasm',
  generateBundle(_opts, bundle) {
    for (const name of Object.keys(bundle)) if (/ort-wasm-simd-threaded\..*\.wasm$/.test(name)) delete bundle[name];
  },
});

// `vite build --mode native`: Capacitor'la sarılan iOS/Android uygulaması için derleme (docs/native.md)
export default defineConfig(({ mode }) => ({
  base,
  define: {
    __NATIVE__: JSON.stringify(mode === 'native'),
    __APP_VERSION__: JSON.stringify(pkg.version),
    __ORT_VERSION__: JSON.stringify(ortVersion),
  },
  plugins: [
    react(),
    // Yapay zekâ test ekranının yerel ucu; yalnız `npm run dev` (docs/ai-test-modu.md)
    aiLab(),
    VitePWA({
      // Uygulama paketinde dosyalar zaten cihazdadır; service worker yalnız web sürümünde
      disable: mode === 'native',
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
        background_color: '#f7f3e8',
        theme_color: '#f7f3e8',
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
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webp,webmanifest,json}', 'lisanslar.txt'],
        // Küçük yemek fotoğrafları (1 MB) pakettedir; büyükleri görüldükçe saklanır (aşağıda).
        // Görsel model dosyaları büyük; yalnızca kullanıcı açarsa indirilip ayrı önbelleğe alınır.
        globIgnores: ['**/yemek/b/**', '**/models/**', '**/ort/**', '**/ocr/**', '**/vision.worker-*.js', '**/ocr.worker-*.js'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            // Tarif ve karşılama ekranının büyük fotoğrafları; henüz inmemişse uygulama paketteki küçüğünü gösterir (components/Dish.tsx)
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/yemek/b/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'tabak-yemek-foto', expiration: { maxEntries: 40 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // Sürümlü/hash'li büyük dosyalar: bir kez indir, önbellekten kullan
            // (/ort/ model çalıştırıcısıdır; etiket okuma da kullanır, bkz. removeVisionModel)
            urlPattern: ({ url }) =>
              url.origin === self.location.origin && (url.pathname.includes('/ort/') || url.pathname.includes('/vision.worker-')),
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
            // Modeli ve ayırma dosyasını worker saklar (src/lib/visionDownload.ts). Etiket gömmeleri küçük; çevrimdışı çalışır, çevrimiçiyken arka planda yenilenir
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/models/tabak-labels'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'tabak-gorsel-etiket', cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  build: {
    outDir: mode === 'native' ? 'dist-native' : 'dist',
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
    // Her çalışmada yenilenir; eski bir sonucun güncel sanılmaması için (.gitignore'da)
    reporters: ['default', ['json', { outputFile: '.vitest/json/output.json' }]],
    env: { TZ: 'Europe/Istanbul' },
  },
}));
