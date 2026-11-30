# Tabak: proje notları (Claude için)

Türkçe, cihazda çalışan beslenme, su ve kilo takip PWA'sı. Kullanıcılar: geliştirici, ailesi ve
arkadaşları. Herkes aynı GitHub Pages linkini açar; her cihaz kendi kayıtlarını görür.
Çalıştırma ve yayınlama adımları README.md'de.

## Kesin kurallar

- Sunucu, hesap, ücretli API, abonelik, harici analiz yok. Kişisel veri cihaz dışına çıkmaz.
- Depo halka açık olabilir: yalnızca uygulama kodu ve SENTETİK test verisi. Gerçek fotoğraf,
  gerçek kişi verisi, değerlendirme fotoğrafları (eval/photos/ .gitignore'da) depoya girmez.
- 18 yaş altı, hamilelik/emzirme, yeme bozukluğu öyküsü, özel tıbbi beslenme bildirilirse
  otomatik zayıflama hedefi ve kalori açığı ÜRETİLMEZ (`blockReasons` / `computeTargets`).
  Uzman hedefi elle girilebilir. Tahlil/hastalık ayrıntısı toplanmaz.
- Hedef aşılınca öğün atlama/telafi teşvik edilmez. Şişkinlik notu için su/tuz/takviye/tedavi
  önerisi üretilmez. Tek günlük kilo değişimi yağ kaybı/artışı diye yorumlanmaz.
- Sahte görsel tanıma sonucu üretilmez; model yoksa/yetersizse yalnız fotoğraf + manuel giriş.
- Arayüz metinleri Türkçe, sayı/tarih `Intl` tr-TR (`src/lib/format.ts`). Durum yalnız renkle anlatılmaz.

## Teknik kararlar

- Vite 8 + React 19 + TypeScript 7, vite-plugin-pwa (generateSW, `registerType: 'prompt'`).
- Hash yönlendirme (`src/lib/router.ts`): GitHub Pages'te sunucu yönlendirmesi gerekmez.
  Rotalar: `#/`, `#/gun/YYYY-AA-GG`, `#/ekle?tarih&ogun&oneri&olcek`, `#/ogun/<id>`, `#/gecmis`,
  `#/kilo`, `#/ayarlar[/profil|su|tercihler|yemekler|yedek|gorsel|hakkinda]`.
- Veri: Dexie (IndexedDB) `src/lib/db.ts`, şema sürüm 1. Tablolar: profile, meals, foods (özel),
  photos, water, dayNotes, weights, settings. Şema değişirse `version(n).upgrade` yaz ve yedek
  biçimini (`BACKUP_VERSION`) gözden geçir.
- Gün toplamları SAKLANMAZ; her zaman öğün kalemlerinden hesaplanır (`src/lib/portions.ts`).
  Kalem, yemeğin 100 g değerlerinin kopyasını taşır; katalog değişse de geçmiş bozulmaz.
- Gün anahtarı yerel saatle `YYYY-AA-GG` (`src/lib/dates.ts`), gün ekleme takvim alanlarıyla.
  `useToday` gece yarısında, görünürlük değişiminde ve dakikada bir yeni güne geçer.
- Fotoğraflar cihazda 1024 px uzun kenara küçültülüp JPEG (q 0.78) yapılır ve IndexedDB'de
  `ArrayBuffer` olarak saklanır. Blob KULLANMA: WebKit'in geçici/özel oturumlarında IndexedDB'ye
  Blob yazılamıyor (Playwright WebKit testinde doğrulandı).
- Yedek: `src/lib/backup.ts`, `format: 'tabak-yedek'`, `version: 1`, zod ile tam doğrulama,
  önce her şey çözülür, sonra tek transaction'da değiştirilir (hata → geri alınır).
  Kapsam: tüm kişisel kayıtlar (fotoğraflı/fotoğrafsız) veya yalnız özel yemekler (birleştirilir).
- Hesap: Mifflin–St Jeor × aktivite katsayısı; kilo vermede 7700 kcal/kg ile 0,25/0,5 kg/hafta,
  açık ≤ TEH'nin %25'i, alt sınır K 1200 / E 1500 / belirtilmemiş 1350, VKİ < 18,5 ise açık yok.
  Makro: protein 1,0–1,2 g/kg (%15–30 sınırı), yağ %30, kalan karbonhidrat. Kaynaklar
  `SOURCES` (`src/lib/nutrition.ts`) ve Ayarlar > Yöntem ekranında.
- Katalog (`src/data/catalog.ts`): ~75 Türk yemeği, 100 g için YAKLAŞIK değerler (doğrulanmış
  laboratuvar değeri değil; TürKomp ile karşılaştırılması iyi olur). Karbonhidrat lif hariç.
  Öneri şablonları `src/data/templates.ts`, motor `src/lib/suggestions.ts`.
- Tasarım: İznik çinisinden kobalt/firuze palet, gövde yazı tipi Atkinson Hyperlegible Next
  (okunaklılık), başlık/rakam Bricolage Grotesque; yazı tipleri pakete gömülü (çevrimdışı).
  Tek cesur öğe: Bugün ekranındaki büyük "Kalan" rakamı. Kart kitinden kaçınıldı.

## Fotoğraftan öneri (deneysel, varsayılan kapalı)

- Model: `Xenova/siglip-base-patch16-224` (Apache-2.0), revizyon sabit, 4-bit görüntü kodlayıcı
  (~64 MB), Hugging Face'ten kullanıcı açınca bir kez indirilir (transformers.js tarayıcı önbelleği).
  Ayarlar `src/lib/visionConfig.ts`; değerlendirme raporu `docs/gorsel-model.md`.
- Sıfır atış: katalog etiketlerinin metin gömmeleri derlemede üretilir
  (`npm run vision:embeddings` → `public/models/siglip-labels.json`, depoda). Etiket tanımları
  `src/data/visionLabels.ts`, istemler `scripts/vision-labels.mjs`. Katalog veya etiket değişirse
  gömmeleri yeniden üret; `tests/unit/vision.test.ts` tutarlılığı denetler.
- Worker `src/workers/vision.worker.ts`. Ön işleme el ile: ana iş parçacığında 224×224 tuvale çizim,
  worker'da (x/255−0,5)/0,5 ve CHW tensör. transformers.js işlemcisi/RawImage KULLANMA: worker'da
  OffscreenCanvas istiyor, WebKit'te çalışmadı.
- ONNX Runtime WASM (tek iş parçacıklı, düz sürüm) `scripts/copy-ort.mjs` ile `public/ort/<sürüm>/`
  altına kopyalanır (gitignore), CDN kullanılmaz. Vite'ın eklediği asyncify WASM derlemeden atılır.
- Model önbelleği `tabak-transformers` (`MODEL_CACHE`): aynı github.io kökündeki başka uygulamalarla
  karışmasın diye genel `transformers-cache` kullanılmaz; silme yalnız `tabak-*` önbelleklerine dokunur.
- Eşik `MIN_SCORE = 0.04` altı → "tanınamadı" (sahte sonuç yok). Öneri yalnız porsiyon ekranını açar;
  kalori kullanıcı onayından sonra hesaplanır.

## Testler

- `npm test`: Vitest birim testleri (`tests/unit`, fake-indexeddb, TZ=Europe/Istanbul).
- `npm run test:e2e`: Playwright, Pixel 7 (Chromium) + iPhone 13 (WebKit), üretim derlemesine
  karşı (`npm run build && npm run preview`, port 4173, sunucu her seferinde yeniden kurulur).
  Çevrimdışı testi yalnız Chromium'da (Playwright WebKit'te service worker sınırlı).
- Windows'ta `with_server.py` sonrası `vite preview` süreci açık kalabilir; 4173 doluysa önce kapat.

## Skill'ler

`.claude/skills/` altında frontend-design, web-design-guidelines, webapp-testing (kaynak ve
commit: `.claude/skills/SOURCES.md`). Arayüz denetimi raporu: `docs/denetim-arayuz.md`.
