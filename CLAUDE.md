# Yemilo: proje notları (Claude için)

Yemilo (eski adı Tabak), Zift Base'in ayrı bir ürünü: cihazda çalışan, Türkçe ve İngilizce beslenme, su ve kilo takip PWA'sı. Kullanıcılar: geliştirici, ailesi ve
arkadaşları; ileride uluslararası. Herkes https://ziftbase.com/yemilo/ adresini açar; her cihaz kendi kayıtlarını görür.
Çalıştırma ve yayınlama adımları README.md'de; her görevin durumu, kaynağı ve test sonucu docs/kontrol-listesi.md, test turu ve hatalar PROGRESS.md içinde.

## Kesin kurallar

- Hesap, ücretli API, abonelik, harici analiz yok. Kişisel veri cihaz dışına çıkmaz; tek istisna, kişi her cihazda ayrıca açarsa öğüne eklediği fotoğraftır ("Fotoğrafı internette inceleme").
  1.11.0'da kullanıcı onayıyla yayınlandı; varsayılan kapalı kalır, izin sorulmadan fotoğraf gönderen yol eklenmez.
- Depo halka açık olabilir: yalnızca uygulama kodu ve SENTETİK test verisi. Gerçek fotoğraf,
  gerçek kişi verisi, değerlendirme fotoğrafları (eval/photos/ .gitignore'da) depoya girmez.
- 18 yaş altı, hamilelik/emzirme, yeme bozukluğu öyküsü, özel tıbbi beslenme bildirilirse
  otomatik zayıflama hedefi ve kalori açığı ÜRETİLMEZ (`blockReasons` / `computeTargets`).
  Uzman hedefi elle girilebilir. Tahlil/hastalık ayrıntısı toplanmaz.
- Hedef aşılınca öğün atlama/telafi teşvik edilmez. Şişkinlik notu için su/tuz/takviye/tedavi
  önerisi üretilmez. Tek günlük kilo değişimi yağ kaybı/artışı diye yorumlanmaz.
- Sahte görsel tanıma sonucu üretilmez; model yoksa/yetersizse yalnız fotoğraf + manuel giriş.
- Arayüz Türkçe ve İngilizce; her görünen metin `t('Türkçe metin')` ile yazılır (aşağıda "Dil"). Sayı/tarih
  `src/lib/format.ts`. Durum yalnız renkle anlatılmaz.
- Başka bir sunucuya giden tek istek barkod numarasıdır (Open Food Facts). Fotoğraf yalnız açanlarda, uygulamanın kendi adresindeki uca gider. Görsel model uygulamanın kendi adresinden, kullanıcı açarsa iner. İkisi de
  Ayarlar > Gizlilik ekranında (`src/screens/Privacy.tsx`) yazılıdır. Söyleyerek eklemede konuşma paketini uygulama
  değil tarayıcı kendi üreticisinden indirir. Yeni istek eklenirse o metni de güncelle.
- Üyelik, abonelik, hesap, bulut yapay zekâsı ve analitik bu kurallarla çelişir; kullanıcı açıkça karar vermeden AÇMA
  (`docs/yol-haritasi.md` bölüm 5, `docs/karar-ticari.md`). Üyeliğin yalnız tasarımı ve kapalı çekirdeği var: `src/lib/membership.ts`
  (`MEMBERSHIP_ENABLED = false`), `docs/uyelik-mimarisi.md`. Bugünkü özelliklerin hiçbiri paralı yapılmaz.
- Yapay zekâ test modu (`dev/ai-lab/`, `#/gelistirici`, `docs/ai-test-modu.md`) yalnız `npm run dev` içindedir; kişisel üyelik bağlantısı canlı sürüme EKLENMEZ.
  Araçlara API anahtarı geçmez, kota dolunca durur, ücretli yola geçmez. Fotoğraf seti ve sonuçlar `eval/ai-lab/` altında kalır. Pakette iz kalırsa
  `scripts/check-bundle.mjs` derlemeyi durdurur; bu denetimi gevşetme.
- `scripts/multimodal-bench.mjs calistir` gerçek para harcar: kullanıcı onayı, onun anahtarı ve `--tavan` olmadan çalıştırma
  (`docs/multimodal-karsilastirma.md`).

## Ad ve adres (1.8.0, `docs/yemilo-gecisi.md`)

- Yeni adres Cloudflare'de durağan dosya ve tek uç `/yemilo/api/foto` (`wrangler.jsonc`, `site/`, `server/worker.mjs`, `npm run deploy:site`), yalnız `/yemilo` yolu. Zift Base'in ana sayfasına (`ziftbase` Pages) ve aynı Cloudflare
  hesabındaki öteki projelere DOKUNMA. Eski adres (GitHub Pages, `/tabak/`) kayıtlar taşınana kadar açık kalır; kapatma, yönlendirme koyma.
  **`main`e gönderim İKİ canlı adresi de kendiliğinden günceller** (`.github/workflows/`: önce Pages, sonra `yemilo-cloudflare.yml`); kullanıcı onayı olmadan `main`e gönderme.
- Kayıtlar adrese bağlıdır. Taşıma `src/lib/move.ts`, `src/lib/site.ts`, `#/tasi` (`src/screens/Move.tsx`): eskisi silinmez, birleştirilir, her satır yeniden okunup karşılaştırılır. Taşınan satırların özeti
  `movedIn`/`movedOut` ayarlarında durur (burada silinen geri gelmesin); profiller farklıysa sorulur. İki sürüm birbiriyle konuşur: ileti biçimini 1.8.0 ile uyumlu tut.
- İçeride `tabak` kalan adlar (veritabanı, `tabak-*` anahtar ve önbellekler, `tabak-yedek` biçimi, .ics kimlikleri, depo adı) bilerek duruyor; DEĞİŞTİRME, kayıtlar ve eski yedekler açılmaz.
- Cloudflare `ziftbase.com` sayfalarına kendi analiz betiğini ekliyor; `site/_headers` içindeki `no-transform` bunu Yemilo'da engeller, KALDIRMA. Her yayından sonra canlı test:
  `YEMILO_URL=https://ziftbase.com/yemilo/ npx playwright test` (`live.spec.ts` bunu denetler).
- Logo `public/favicon.svg`; aynı çizim `src/components/Brand.tsx` içinde. Simgeler `npx pwa-assets-generator`, paylaşım kartı `scripts/paylas-gorseli.mjs`. Mağaza metinleri `docs/magaza.md`.

- İçerik kuralı (CSP) `site/_headers` içinde; satır içi betik özetlerini `scripts/site-headers.mjs` derlemede yazar, `vite preview` aynı kuralı gönderir. Yeni bir dış istek
  eklenirse kural da değişmeli. `ziftbase.com` ana sayfası aynı kökendir ve Yemilo kayıtlarını okuyabilir: oraya dış betik konmaz.
- `npm run deploy:site` temiz klasör ve bütün testlerle başlar, canlı testle biter (`scripts/yayin-oncesi.mjs`).

## Metin kuralı (kullanıcı isteği)

- Ekranda gereksiz açıklama yok: neden böyle yapıldığı, sınırlılık raporu, sürüm ya da yol haritası sözü yazılmaz. Bir ekranda en çok bir kısa cümle; yöntem, kaynak, lisans ve
  yasal metin Ayarlar > "Bilgi ve yasal" (`#/ayarlar/bilgi`) altında durur. Sağlık ve alerjen uyarıları kısa kalır ama silinmez.
- `src/screens/Privacy.tsx` değişirse `public/privacypolicy.html` de değişir.

## Teknik kararlar

- Vite 8 + React 19 + TypeScript 7, vite-plugin-pwa (generateSW, `registerType: 'prompt'`).
- Hash yönlendirme (`src/lib/router.ts`): alt klasörde sunucu yönlendirmesi gerekmez.
  Rotalar: `#/`, `#/gun/YYYY-AA-GG`, `#/ekle?tarih&ogun&oneri&olcek&yemek&plan&planid`, `#/ogun/<id>`, `#/gecmis`,
  `#/tasi`, `#/rapor?tur=hafta|ay&gun`, `#/plan?bas`, `#/alisveris`, `#/tarif[/yeni|/<id>[/duzenle]]`, `#/kilo`,
  `#/ayarlar[/profil|su|tercihler|yemekler|yedek|hatirlatici|gorsel|bilgi|gizlilik|hatalar|hakkinda|yapay-zeka|kaynaklar]`.
- Veri: Dexie (IndexedDB) `src/lib/db.ts`, şema sürüm 3. Tablolar: profile, meals, foods (özel, barkodlu ve
  kişisel tarifler), photos, water, dayNotes, weights, settings, favorites, plans, shopping, errors (yedeğe girmez).
  Canlıda sürüm 2 kullanıcıları var; geçiş testi `tests/unit/migration.test.ts`. Şema değişirse `version(n).upgrade` yaz ve yedek
  biçimini (`BACKUP_VERSION`) gözden geçir.
- Gün toplamları SAKLANMAZ; her zaman öğün kalemlerinden hesaplanır (`src/lib/portions.ts`).
  Kalem, yemeğin 100 g değerlerinin kopyasını taşır; katalog değişse de geçmiş bozulmaz.
- Gün anahtarı yerel saatle `YYYY-AA-GG` (`src/lib/dates.ts`), gün ekleme takvim alanlarıyla.
  `useToday` gece yarısında, görünürlük değişiminde ve dakikada bir yeni güne geçer.
- Fotoğraflar cihazda 1024 px uzun kenara küçültülüp JPEG (q 0.78) yapılır ve IndexedDB'de
  `ArrayBuffer` olarak saklanır. Blob KULLANMA: WebKit'in geçici/özel oturumlarında IndexedDB'ye
  Blob yazılamıyor (Playwright WebKit testinde doğrulandı).
- Yedek: `src/lib/backup.ts`, `format: 'tabak-yedek'`, `version: 4` (1–3 de açılır), zod ile tam doğrulama,
  önce her şey çözülür, sonra tek transaction'da değiştirilir (hata → geri alınır).
  Kapsam: tüm kişisel kayıtlar (fotoğraflı/fotoğrafsız) veya yalnız özel yemekler (birleştirilir, aynı
  kimlikte son düzenlenen kalır). Dışa aktarılan dosya aynı doğrulamadan geçmeden verilmez. Bir forma yeni
  sınır eklenirse şema en az o kadar geniş olmalı; şema daraltılırsa eski yedekler açılmaz. Hatırlatıcı saatleri ve "uymayanları gizle" isteğe bağlı `data.settings` içinde.
- Parolalı yedek `src/lib/crypt.ts` (`format: 'tabak-sifreli'`, AES-256-GCM, PBKDF2 600.000 tur): içindeki metin
  aynı yedektir. Parola saklanmaz.
- Hesap: Mifflin–St Jeor × aktivite katsayısı; kilo vermede 7700 kcal/kg ile 0,25/0,5 kg/hafta,
  açık ≤ TEH'nin %25'i, alt sınır K 1200 / E 1500 / belirtilmemiş 1350, VKİ < 18,5 ise açık yok.
  Makro: protein 1,0–1,2 g/kg (%15–30 sınırı), yağ %30, kalan karbonhidrat. Kaynaklar
  `SOURCES` (`src/lib/nutrition.ts`) ve Ayarlar > Yöntem ekranında.
- Katalog (`src/data/catalog.ts`): 160 Türk yemeği, 100 g için YAKLAŞIK değerler (doğrulanmış
  laboratuvar değeri değil). TürKomp değerleri izinsiz KOPYALANMAZ. Karbonhidrat lif hariç. Dosyanın sonundaki yemekler USDA malzeme
  karışımından hesaplandı (`MIXES`, `scripts/build-micros.mjs`; enerji %15'ten, makro 4 g'dan fazla saparsa betik durur). USDA'nın hazır yemek
  kayıtlarıyla karşılaştırma: `scripts/compare-fndds.mjs` → `docs/katalog-usda.json`; Almanya ve İngiltere resmî tablolarıyla `scripts/compare-official.py` → `docs/katalog-resmi.json`.
- Miktarı tahmin olan kalem `guess` işareti taşır; kalori aralığı gösterilir, "Az, Orta, Bol" ile düzeltilir (`docs/porsiyon.md`).
  Öneri şablonları `src/data/templates.ts`, motor `src/lib/suggestions.ts`.
- Tasarım: sofra (`docs/tasarim.md`). Her yemek yuvarlak bir tabak fotoğrafıdır; tek cesur öğe Bugün ekranındaki dilimli kenarlı büyük tabaktır (`src/lib/plate.ts`,
  `src/components/Plate.tsx`): yapraklar hedefin ne kadarının hangi öğünle dolduğunu gösterir. Renk, ölçü ve iki tema `src/design/tokens.css`; ortak parçalar `components.css`, ekranlar
  `screens.css`. Zemin krem, ana renk orman yeşili; limon yalnız ana eylemde ve yalnız orman yeşilinin (`.on-forest`) üstünde ya da koyu temada. Gölge, renk geçişi, buzlu cam yok.
  Öğün ve makro renkleri renk körlüğü hesabıyla seçildi; başka anlamda kullanılmaz ve yanında hep yazı olur. Başlık ve büyük rakam Young Serif, arayüz Manrope; ikisi pakette.
  Yön: Gaia Herbs, OLIPOP, Alison Roman (yalnız his). `:hover` yalnız `@media (hover: hover)` içinde: dokunmatikte takılı kalıyor.
- Örnek yemek fotoğrafları: `public/yemek/<id>.webp` (224 px, pakette) ve `public/yemek/b/` (720 px, görüldükçe `tabak-yemek-foto` önbelleğine). Yalnız serbest lisanslı Commons görselleri;
  `scripts/yemek-foto.mjs` üretir, elle ekleme. Yazar ve lisans `src/data/foodPhotoCredits.json`; tarif sayfasında ve `lisanslar.txt`'te gösterilir (CC BY şartı). Sınama setlerinden fotoğraf
  alınmaz. Fotoğrafı olmayan yemeğe başka yemeğin fotoğrafı konmaz, baş harfli tabak çıkar (`src/components/Dish.tsx`).
- Üyelik ekranı taslağı `#/uyelik` (`src/screens/Membership.tsx`) yalnız `npm run dev` içinde; `MEMBERSHIP_ENABLED` kapalıyken pakete girmez.
- Yerel uygulama: Capacitor 9 (`capacitor.config.json`, `android/`, `ios/`, `docs/native.md`), web kodunun aynısı. `npm run build:native` →
  `dist-native`; `__NATIVE__` derleme sabiti service worker'ı ve kurulum yardımını kapatır, paylaşımı `src/lib/native.ts` üzerinden yapar. Simge, açılış
  ekranı ve sürüm `scripts/native-assets.mjs` ile üretilir; sürüm yükselince yeniden çalıştır. Derleme ve öykünücü/simülatör denemesi yalnız GitHub Actions'ta
  (`.github/workflows/native.yml`, `tests/native/`); bu bilgisayarda SDK yok, lisansını kullanıcı kabul eder. Gerçek telefonda denenmedi. İmza dosyası depoya girmez.
  Kilo Health Connect / Apple Health'ten yalnız okunur (`readHealthWeights`, @capgo/capacitor-health); eklentinin istediği öteki sağlık izinleri manifestte çıkarılır.
- Fotoğrafı internette inceleme (`docs/hibrit-mimari.md`): `src/lib/cloudPhoto.ts`, `src/components/CloudFoods.tsx`, uç `server/analyse.mjs`. Ayar `cloudPhoto`, varsayılan kapalı, izinle açılır. Model Cloudflare
  Workers AI ücretsiz hakkı (günde 10.000 birim, ~300–380 fotoğraf, ortak; Free plan panelden doğrulandı); hak bitince reddedilir, para yazılmaz. Hesap Workers Paid'e geçerse aşım ÜCRETLİ olur: önce `ai` satırını kaldırıp yayınla.
  Öğüne eklenen fotoğraf gider; kayıtlı öğününki yalnız kişi "Yemekleri bul" derse. Uç fotoğrafı saklamaz, günlük tutmaz (`observability` açma). Listede olmayan yiyecek `ai-` kimliğiyle gelir, alerjeni ve eti bilinmez; favoriye eklenince saklanır (`keepFavorite`).
  Telefondaki model açık ama bu sorulmadıysa ilk yeni fotoğrafta bir kez sorulur (`CloudAsk`), yanıttan önce telefondaki model bakmaz; 1.11.0'da yalnız Bugün'de önerildiği için kimse görmemişti.
  İnternet ya da hak yoksa telefondaki model devralır, nedeni ekranda yazar. İstem (`PROMPT`): model önce gördüğünü (`seen`), sonra adını yazar; kimlik listesi VERİLMEZ, adı listeye `server/names.mjs` (`foodId`) bağlar. Kesin tutmayan ad zorlanmaz,
  kendi adıyla kalır; tavuk, kırmızı et, deniz birbirine, domuz görülen yiyecek domuzsuz kayda bağlanmaz. Listeye yemek eklenince sık söylenen adları `SAID` içine yaz. İstem değişirse aynı 42 sofra + 62 fotoğraf +
  70 fotoğraflık ana malzeme setiyle yeniden ölç (Cloudflare'in ortak hakkını harcama: halka açık fotoğraflar Google'ın ücretsiz katmanında aynı modele sorulur); `server/providers.mjs` yalnız ücretli ölçüm betiğinindir.

- USDA: 138 ABD (`us-`; 50'si 1.10.0'da eklenen salam, turşu, mısır gibi yaygın yiyecekler) ve 64 dünya mutfağı (`dy-`) yemeği `src/data/usda.json` içinde gömülü (kamu malı, FNDDS 2024-10-31 ve SR Legacy). Elle
  değiştirme; seçim `scripts/build-usda.mjs <surveyDownload.json> <sr_legacy.json>` içinde. API anahtarı yok.
  USDA karbonhidratından lif çıkarılır (katalogla aynı tanım). Betik alerjen işaretlerini kayıttaki
  malzemelerle karşılaştırır, çelişkide durur.
- USDA'nın tam listesi: 5.085 yemek `src/data/fndds.json` (`scripts/build-fndds.mjs`, elle değiştirme), yalnız istenince yüklenir ve cihazda aranır
  (`src/lib/fndds.ts`, Türkçe → İngilizce kökler `src/data/usdaWords.ts`). Seçilen yemek `foods` tablosuna `fdc-<id>` olarak yazılır (`keepUsdaFood`),
  alerjen bilgisi eksik sayılır (`allergensPartial`). Listeye sonradan eklenen et, balık, domuz işareti kaydedilmiş yemeğe açılışta geçer (`refreshUsdaFoods`): yalnız ekler, kişinin düzenlediğine dokunmaz.
- Domuz: türü yazılmamış sosis, salam, pepperoni domuz sayılır (`porkOf`, `scripts/usda-diet.mjs`; `duzeltme-tur6.test.ts` işaretsiz kalanı yakalar). Domuz içeren yemek, onu ayırt eden sözcük (`PORK_SAID`,
  `src/lib/search.ts`) söylenmedikçe genel sözcükten seçilmez: "pizza" → Peynirli pizza.
- Öğün listesine açık 12 malzeme (soğan, limon, maydanoz…): `OPEN_INGREDIENTS` (`src/data/ingredientFoods.ts`); yazarak yalnız yalın adıyla eklenir ("limonlu çay" limon eklemez), öneride ve tarif düzenleyicide ikinci kez çıkmaz.
- Beslenme tercihi: `diet` (et, deniz, vejetaryen, vegan) ve `pork` alanları (`src/lib/types.ts`); bilinmeyen `undefined` kalır ve süzgeçte "uygun" sayılmaz (`src/lib/foodFit.ts`).
  USDA'da et/balık/domuz ayrımı `scripts/usda-diet.mjs`.
- Arama sırası: tek genel sözcükte en yaygın yemek başa gelir (`GENERIC`, `src/lib/search.ts`; yazarak ekleme de bunu kullanır).
- Lisans metinleri: `public/lisanslar.txt` derlemeden önce `scripts/build-licenses.mjs` ile üretilir. Yeni paket, model veya veri eklenince betiği güncelle.
- Tip denetimi `npx tsc -b`; `tsc -p .` bu projede hiçbir dosyayı denetlemez.
- Alerjenler temkinlidir: tarifte sık görülen alerjen de işaretlenir. Bilinmeyen alerjen `undefined` kalır,
  "yok" sayılmaz.
- Open Food Facts: `src/lib/openfoodfacts.ts`, tarayıcıdan doğrudan ve anahtarsız. Eksik besin değeri 0
  sayılmaz, kullanıcıdan istenir; enerji makrolarla tutmuyorsa da sorulur. Barkod `normalizeBarcode` ile 13 haneye getirilir. Bulunan ürün `foods` tablosuna `off-<barkod>` olarak yazılır, sonra çevrimdışı gelir.
- Tarifler: 23 ev yemeği `src/data/recipes.ts`, 71 malzeme `src/data/ingredients.ts`. Kişisel tarif `foods`
  tablosunda `recipe` alanı olan sıradan bir yemektir (`src/lib/recipes.ts`); CustomFoodSheet ile düzenlenmez, tarifi
  silinir. `malz-<id>` yemekleri yalnız tarif düzenleyicide görünür.
- Lif, vitamin, mineral: `src/data/micros.json` elle değiştirilmez, `scripts/build-micros.mjs` üretir (USDA SR Legacy
  ve FNDDS). Verisi olmayan yemek 0 sayılmaz; raporda "Veri" oranı gösterilir. Referanslar EFSA (`src/lib/micros.ts`),
  riskli profilde gösterilmez. Eksiklik teşhisi ve takviye önerisi yok. Tarif–katalog karşılaştırması
  `docs/katalog-denetimi.json`.
- Kişisel tarifin alerjen ve beslenme bilgisi malzemelerinden hesaplanır, malzeme değişince aynı işlemde yenilenir (`putFood`, `refreshRecipes`); silinen malzemenin alerjeni tarifte kalır. Bu bilgi taşıma özetine girmez (`printOf`, `move.ts`).
- Alışveriş satırında tarifin payı `recipeGrams`, planın alınmış payı `boughtGrams`; plan yeniden aktarılınca ikisi de korunur.
- Plan: planlanan öğün yenmiş sayılmaz; "Yedim" deyince öğüne dönüşür (`plans` → `meals`). Rapor ortalaması yalnız
  kayıtlı ve bitmiş günlerden alınır.
- Yazarak/söyleyerek ekleme: `src/lib/textParse.ts` kural tabanlıdır, tanımadığını "anlaşılamayan" diye bildirir. İlke: kararsız kalınca sessizce ne eklenir ne silinir. Bir adın parçası o yemeği çağırmaz;
  tek başına yetenler `ENOUGH`, listede olmayan yiyecekler `UNLISTED` (`src/data/foodWords.ts`); listeye yemek eklenince oradan çıkarılır.
  Ses yalnız cihaz içi tanımayla (`processLocally`); sunuculu Web Speech KULLANMA. `available()` sorgusu bazı
  Chromium türevlerinde sekmeyi çökertir: yalnız düğmeye dokununca çağrılır (`src/lib/dictation.ts`).
- Hatırlatıcı: web'de bildirim yok (sunucu ister), takvime `.ics` dosyası verir (`src/lib/ics.ts`). Telefon uygulamasında yerel bildirim kurar (`src/lib/native.ts`).
- Hata kaydı yalnız cihazda (`src/lib/errorLog.ts`), gönderilmez.
- Porsiyon sayfası (`PortionSheet`) kendi formunu taşır; başka bir `<form>` içine koyma, sayfa yenilenir.
- Referans depolar (openCalory, Fud AI, OpenMeal: MIT; OpenNutriTracker: GPL-3.0) yalnız davranış için incelendi, kod
  kopyalanmadı. GPL kodu ve openCalory'nin ODbL verisi projeye alınmaz.
- Çift dokunma (`src/lib/tapGuard.ts`): dokunmatikte 400 ms içinde aynı yere gelen, ama BAŞKA düğmeye düşen dokunuş yutulur. Testte art arda `tap()` arasına süre koy; `click()` etkilenmez. Formu olan pencereye `SheetGuard`,
  satır silen düğmeye `keepFocus` (`src/lib/focus.ts`) konur.
- Alerjen, et ve domuz uyarısının metni tek yerden çıkar: `warnings` (`src/lib/foodFit.ts`). Bilinen her çelişki yazılır; biri ötekini gizlemez.
- Bildirime dokununca yalnız bildirim kapanır; dokunuş altına geçmez (`Toast.tsx`). Liste satırındaki simge düğmeleri `.icon-actions` içinde durur, form düğmeleri `.row-actions` içinde.
- Açılış dosyası inmezse boş sayfa yerine ileti: `index.html` içindeki betik (metni iki dilde orada durur, `t()` o an yoktur). Satır içi betik değişince `vite preview` yeniden başlatılmalı; içerik kuralını açılışta hesaplar.
- Kayıt yazan her düğme `useSave` (`src/hooks/useSave.ts`) kullanır: yazılamazsa kişi görür. Yarım kalan form `useLeaveGuard` ile korunur; kodla ekran değiştiren
  düğme `askLeave` içinden geçer. Alerjen ve tercih uyarısı her yemek satırında `FitNote`. Kilo ve boy birimi (kg/lb, cm/ft) `tabak-birim` (localStorage, yedeğe girmez); kayıt hep metrik.
- Barkod: `src/lib/barcode.ts`, ZXing WASM her tarayıcıda (Safari'de BarcodeDetector yok), CDN yok.
- Fotoğraf akışı: Bugün'deki kamera düğmesi → öneriye dokun (tipik porsiyonla eklenir ve öyle işaretlenir) →
  kaydet. Üç dokunuş; hiçbir yemek kendiliğinden eklenmez. Adetle yenenlerin tipik miktarı `src/data/typical.ts`.
- İlk kurulumda profil formu üç adımdır (`?ilk=1`), Ayarlar'dan düzenlerken tek sayfadır.
- Tema `src/lib/theme.ts` (`data-theme`, localStorage `tabak-tema`), index.html'deki betik ilk çizimden önce uygular.

## Dil

- `src/lib/i18n.ts`: Türkçe kaynak metin anahtardır; İngilizcesi `src/locales/en.ts`, yemekler
  `src/locales/foods-en.ts`. Dil açılışta okunur (localStorage `tabak-dil`), değişince sayfa yenilenir; bu yüzden
  modül düzeyindeki sabitler de `t()` kullanabilir. İlk argüman her zaman sabit metin olmalı.
- Dil seçilmemişse yeni kurulum cihaz dilini izler; kaydı olan eski kullanıcı Türkçe kalır (`settleLang`).
- Eksik, fazla veya sarılmamış metni `tests/unit/i18n.test.ts`, ekranda kalan Türkçeyi `tests/e2e/language.spec.ts` yakalar.
- Node betiklerinin içe aktardığı dosyalarda (`catalog.ts`, `i18n.ts`, `foodLang.ts`) yollar `.ts` uzantılı yazılır.

## Fotoğraftan öneri (deneysel, varsayılan kapalı)

- Model: Google SigLIP 2 base/224 görüntü kodlayıcı (Apache-2.0), 8 bit, 97 MB; `scripts/ml/model-export.py` üretir, `public/models/siglip2-1/`
  altında beş parça ve `model.json` olarak durur. Uygulamanın kendi adresinden, kullanıcı açınca iner (`src/lib/visionDownload.ts`: biten parça yeniden
  inmez, SHA-256 denetlenir). Ayarlar `src/lib/visionConfig.ts`. Daha küçük 4 bit dosya doğruluğu düşürüyor (`docs/gorsel-model.md`, "Sıkıştırma").
- Dosya adındaki numara: model değişirse klasör, `tabak-labels-N.json` ve `tabak-ayir-N.onnx` BİRLİKTE yeni numara alır; etiketler yalnız kendi
  modeliyle anlamlıdır ve eski dosya service worker önbelleğinde kalabilir.
- Sonuç (uygulama içi, gösterilen 4 öneride): Türk 102/105, ABD 59/59, dünya 159/163, yeni Türk yemekleri 52/53; dokunarak 75/77. Telefonda süre
  ÖLÇÜLMEDİ; Chromium'un işlemci yavaşlatması worker'ı etkilemez, onunla telefon hızı iddiasında bulunma.
- Aday 274: 137 katalog + 73 ABD (`us-`) + 64 dünya mutfağı (`dy-`). Dosya `tabak-labels-5.json`; sonradan eklenen adlar (`VISION_LABELS_ADDED`) hep SONDADIR, çünkü ayırıcı ilk 272 adın
  sırasıyla eğitildi. Son adım `scripts/ml/joint-train.py` (Commons + TurkishFoods-25 birlikte, `tabak-labels-2`den başlar). Metin gömmeleri (`npm run vision:embeddings` → `scripts/ml/text-labels.json`; Python ve
  torch ister) 1.152 Commons fotoğrafıyla düzeltildi (`scripts/ml/head-train.py`, rapor `docs/kendi-model.md`). Eğitim üç aşamalıdır: ilk Türk ve ABD, sonra
  yeni Türk (çarpan 0,95), en son dünya (0,9); birlikte eğitilince Türk yemekleri geriliyor. Ekranda 4 öneri var (`TOP_K`). Elle değiştirme. Etiket
  tanımları `src/data/visionLabels.ts`, istemler `scripts/vision-labels.mjs`. Katalog veya etiket değişirse önce metin gömmeleri, sonra başlık
  yeniden üretilir; `tests/unit/vision.test.ts` tutarlılığı denetler.
- Aynı dosyadaki `near` (8 bit, `scripts/ml/ayir/yakin.py`): dokunulan yerin yakın planına göre düzeltilmiş vektörler, aynı sırada; sonundaki `diger:` adları uygulamada yoktur ve ekrana çıkmaz. Dokununca
  orada yemek olup olmadığına `labels`, adına `near` karar verir (`rankTap`, `src/lib/visionScore.ts`). `joint-train.py` yalnız `labels` üretir; ardından `yakin.py yaz` çalışmazsa `near` kaybolur.
- 1.10.0'a henüz güncellemeyenler için 1.9.0'ın istediği `public/models/tabak-labels-3.json` ve `tabak-ayir-1.onnx` durur; eski sürüm kalmayana kadar SİLME. Model dosyası değişince eskisi bir sürüm daha tutulur.
- Fotoğrafta ayırt edilemeyen yemekler (`src/data/visionTwins.ts`) tek öneride çıkar, türünü kullanıcı seçer.
- `scripts/eval-set.json` ve sınama fotoğrafları eğitimde KULLANILMAZ; yoksa ölçüm geçersiz olur.
- Tabak: `src/lib/visionParts.ts` + `public/models/tabak-ayir-2.onnx` (19 MB, kendi eğittiğimiz segmentasyon ağı, SigLIP 2'nin 196 parçasını okur; eğitim
  `scripts/ml/ayir/`). Her bölgeye bir de yakından bakılır; adı ikisinin ortak puanı verir (`nameParts`): emin olunan yazılır, öteki dört seçenekle sorulur,
  `ASK_ONLY` adları hep sorulur; çorba ve içeceğin (`LIQUID`) içinde kalan belirsiz parça sorulmaz, domuzlu yemek yalnız en olası adsa seçenek olur. Sofra setinde 132 yiyecekte 64 ad (+6 yanlış), 91 soru, ekranda 109; ölçüm `scripts/ml/tray-audit.mjs`, sonuçlar `docs/tabak-analizi.md`. Gram çıkmaz. Kalanlara kullanıcı dokunur (`src/lib/visionCrop.ts`).
- `plate-blind`, `-hard`, `-fresh`, `-sofra`, `-sofra2` ve `-sofra3` setleri artık ölçüldü; sonraki iddia için YENİ fotoğraf seti kur. `egitimde_esi_var` işaretliler (aynısı ya da aynı sofrası eğitimde) ölçülmez. Bunlarla ayar YAPILMAZ. Etiketler değişirse ayırıcı
  da yeniden dışa aktarılır (içinde etiket vektörleri var) ve dosya numarası artar.
- Ayırıcının Türk sofraları: `scripts/ml/ayir/sofra-egitim.json` (330 fotoğraf, hepsi tek kişiden: E4024). Bu kişinin fotoğrafı sınama setine ALINMAZ; adlandırma eşiği bu fotoğraflarla seçilmez (denendi, başka fotoğrafa taşınmadı).
  `sofra2-egitim.json` (180 kişi, 196 fotoğraf) yalnız `near` içindir; fotoğrafçıları sınama setine alınmaz. Onunla yeniden eğitilen ayırıcı ve yeni adlandırma kuralı koşulu geçmedi, alınmadı (`docs/tabak-analizi.md`).
- Denenip eklenmeyenler: SlimSAM, Grounding DINO, OWLv2, Qwen3-VL, RF-DETR-seg (`docs/tabak-analizi.md`); Whisper, Moonshine-tr (`docs/konusma.md`); CalorieK, calorie-lens ve
  Nutrition5k ile gram/kalori (`docs/porsiyon.md`, `docs/nutrition5k.md`).
- Etiket okuma (Ayarlar > Fotoğraftan öneri ve etiket okuma, varsayılan kapalı): PaddleOCR modelleri `public/ocr/ppocr-1/` (depoda, 4,5 MB;
  `scripts/ml/ocr-shrink.py` üretir, değişirse klasör adını artır, yolu `ocr.worker.ts` içinde). Akış: `src/lib/ocr.ts` (ana iş parçacığı) →
  `src/workers/ocr.worker.ts` → `labelScan.ts` (arama) → `ppocr.ts` (kutu ve satır) → `labelLayout.ts` (sütun–satır eşleme) → `labelParser.ts`
  (değerler). ONNX Runtime dosyası görsel modelle ortaktır. `suspect` sonuç forma YAZILMAZ; ikinci fotoğraf istenir, iki okuma birlikte çözülür.
- Etiket okuyucuyu değiştirirken: başarı yalnız koda bakılmadan ölçülen setle söylenir. Son kör ölçüm 27/40 (`docs/etiket-okuma.md`); geliştirme
  setindeki oran hep daha yüksek çıkıyor. "0 yanlış `verified`" kuralını bozan değişikliği alma. Fotoğraf setleri depo dışındadır.
- İndirme kartı `src/components/AiCard.tsx` (karşılama, Bugün, fotoğraf ekranı); durum yalnız `src/lib/visionSetup.ts` içinde, kapatılması `aiCardClosed` ayarında. Ekran, kartın gösterilip
  gösterilmeyeceğini bilmeden çizilmez (`useAiOffer`), yoksa düğmeler kayar. Model, ayırıcı, ORT ya da OCR dosyası değişirse `visionConfig.ts` içindeki bayt sayıları güncellenir.
- Worker `src/workers/vision.worker.ts`. Ön işleme el ile: ana iş parçacığında RGBA'ya çözme, worker'da
  224×224 bicubic (`src/lib/resize.ts`), (x/255−0,5)/0,5 ve CHW tensör; ONNX Runtime doğrudan çağrılır. transformers.js uygulamada YOK, yalnız
  ölçüm betiklerinde (worker'da OffscreenCanvas istiyor, WebKit'te çalışmadı).
- ONNX Runtime WASM (tek iş parçacıklı, düz sürüm) `scripts/copy-ort.mjs` ile `public/ort/<sürüm>/`
  altına kopyalanır (gitignore), CDN kullanılmaz. Vite'ın eklediği asyncify WASM derlemeden atılır.
- Model önbelleği `tabak-gorsel-siglip2` (`MODEL_CACHE`); eski `tabak-transformers` yenisi inince silinir (`OLD_CACHES`). Aynı kökteki (github.io, ziftbase.com)
  başka uygulamalarla karışmasın diye silme yalnız `tabak-*` önbelleklerine dokunur. Eski kullanıcıya habersiz yeni model indirilmez, sorulur.
- Eşik: ilk öneri `MIN_BEST = 0.07` altındaysa "tanınamadı" (sahte sonuç yok), sonrakiler `MIN_SCORE = 0.04`. Yalnız eğitim fotoğraflarıyla seçildi
  (`head-train.py cv-esik`). Önerilen yemek ancak kullanıcı dokununca eklenir.

## Testler

- `npm test`: Vitest birim testleri (`tests/unit`, fake-indexeddb, TZ=Europe/Istanbul). Ayrıntılı sonuç `.vitest/json/output.json`, her çalıştırmada yenilenir.
- `tests/e2e/gorunum.spec.ts`: bütün ekranlar iki temada 360 px'te taşma, fotoğraf ve axe WCAG 2.2 AA denetimi; Windows'ta ayrıca `tests/e2e/gorunum/` görüntüleriyle karşılaştırma. Tasarım
  bilerek değiştiyse `npx playwright test gorunum --update-snapshots`. Örnek kayıtlar `scripts/ornek-veri.mjs`; bütün ekranların görüntüsü `scripts/ekranlar.mjs`.
- Ekran ölçen test önce yüklenmenin bitmesini bekler (`settle`, `duzeltme-denetim-c.spec.ts`): "Yükleniyor…" yazan ekran hiç taşmaz. WebKit saat kutusunu (`type="time"`) gereğinden iki kat geniş ister; genişliği elle verilir.
- Tarayıcı testleri canlıdaki gibi `/yemilo/` altında koşar; adresler `./` ile açılır. `YEMILO_URL` verilirse derlemeden o adrese karşı koşar (`localhost` yaz, `127.0.0.1` değil).
- Git Bash `BASE_PATH=/x/` değerini Windows yoluna çevirir; elle denerken `MSYS2_ENV_CONV_EXCL=BASE_PATH` ekle.
- Service worker ilk ziyarette sayfayı devralır (`clientsClaim`): `page.route` kullanan test dosyasında `test.use({ serviceWorkers: 'block' })` gerekir.
- Hızlı tam koşu: derlemede ve `npm run preview`de `BASE_PATH=/yemilo/` olsun (yoksa sayfa boş açılır ya da taşıma testleri kalır), `YEMILO_URL=http://localhost:4173/yemilo/` ile iki `--project`'i ayrı `--output` klasörleriyle aynı anda koş (yaklaşık 3 dk).
- Açık bir `vite preview` varsa Playwright kendi sunucusunu başlatamaz; önce kapat.
- `npm run test:e2e`: Playwright, Pixel 7 (Chromium) + iPhone 13 (WebKit), üretim derlemesine
  karşı (`npm run build && npm run preview`, port 4173, sunucu her seferinde yeniden kurulur).
  Uygulama ölçümü değil akış testi olan `photo-flow.spec.ts` sahte model worker'ı kullanır.
  Çevrimdışı testi yalnız Chromium'da (Playwright WebKit'te service worker sınırlı).
- Windows'ta `with_server.py` sonrası `vite preview` süreci açık kalabilir; 4173 doluysa önce kapat.

## Skill'ler

`.claude/skills/` altında frontend-design, web-design-guidelines, webapp-testing (kaynak ve
commit: `.claude/skills/SOURCES.md`). Arayüz denetimi raporu: `docs/denetim-arayuz.md`.
