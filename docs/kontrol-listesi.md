# Ana geliştirme kontrol listesi

Denetim tarihi: 2026-12-26, sürüm 1.6.0; tasarım satırları (P0.20, E.11) 2026-12-27, sürüm 1.7.0. 1.8.0'da ad ve adres değişti (Yemilo, ziftbase.com/yemilo); görev durumları aynı, ayrıntı PROGRESS.md'de. 1.9.0 (2026-12-27) bağımsız denetimin düzeltmeleridir; yeni görev kapatmadı. Durumlar koda, testlere ve ölçümlere bakılarak verildi. Önceki sürüme (1.5.0) göre değişenler listenin sonunda.

Sınırlı veya alternatif sürüm **tamamlandı sayılmaz**: tipik porsiyon, dosya aktarımı ve PWA kısayolu asıl görevin yerine geçmez.

✅ Tamamlandı ve test edildi · 🟡 Kısmen · ❌ Tamamlanmadı · ⛔ Denendi, başarısız · 🔵 Kararın veya harici servis gerekiyor

| Bölüm | Görev | ✅ | 🟡 | ❌ | ⛔ | 🔵 |
|---|---|---|---|---|---|---|
| P0: MVP | 29 | 21 | 2 | 0 | 1 | 5 |
| P1: İlk güncelleme | 10 | 4 | 4 | 0 | 0 | 2 |
| P2: Kullanıcı sadakati | 9 | 6 | 0 | 1 | 0 | 2 |
| P3: Teknolojik farklılaşma | 7 | 3 | 2 | 0 | 1 | 1 |
| **P0–P3 toplamı** | **55** | **34** | **8** | **1** | **2** | **10** |
| Ek doğrulamalar | 11 | 2 | 6 | 3 | 0 | 0 |

## P0: MVP

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| P0.01 | Kamera ve galeriden fotoğraf | ✅ | Yok, kendi kodumuz | `src/screens/AddMeal.tsx`, `src/lib/photos.ts` | `tracking.spec.ts`; Android öykünücüsünde kamera uygulamasıyla çekilen fotoğraf öğüne geldi | Gerçek telefon kamerası denenmedi (ek doğrulamalar) |
| P0.02 | Farklı yiyecekleri otomatik tanıma | 🟡 | google-research/big_vision (SigLIP 2), microsoft/onnxruntime; eğitim verisi AIcrowd Food Recognition 2022 (CC0), CAFSD (CC BY 4.0) | `src/lib/visionParts.ts`, `src/workers/vision.worker.ts`, `src/components/VisionSuggestions.tsx` | 88 yiyecek: 47'sinin adı yazıldı (1.5.0: 48), 19 yanlış ad (22). Sorduğu seçeneklerle 68, ekranda eklenebilen 71 (51). Zor 160 yiyecekte 67 ad, 10 yanlış (29), ekranda 144 (125) | Emin olarak yazılan ad sayısı artmadı; 88 yiyeceğin 17'si hiç görünmüyor |
| P0.03 | Fotoğraftan porsiyon ve gramaj | ⛔ | google-research-datasets/Nutrition5k; Dralkh/CalorieK, shalev396/calorie-lens, QwenLM/Qwen3-VL (denendi) | `docs/porsiyon.md`, `src/data/typical.ts` | Tartılı 88 tabak: CalorieK 78 g / 131 kcal, calorie-lens 123 g / 202 kcal, Qwen 73 g / 159 kcal hata. Hiç bakmadan ortanca tabağı yazmak 89 g / 109 kcal | Hiçbiri eklenmedi. Yerine kalori aralığı ve "Az, Orta, Bol" var; bu görev sayılmaz |
| P0.04 | Kalori ve makro hesaplama | ✅ | Yok, kendi kodumuz | `src/lib/portions.ts` | `portions.test.ts`, `core.spec.ts` | Yok |
| P0.05 | Sonucu elle düzenleme | ✅ | Yok, kendi kodumuz | `src/components/PortionSheet.tsx`, `src/screens/AddMeal.tsx` | `photo-flow.spec.ts`, `core.spec.ts`; tahmini miktar aralıkla gösteriliyor, "Az, Orta, Bol" ile düzeliyor | Yok |
| P0.06 | Onayla öğün kaydetme | ✅ | Yok, kendi kodumuz | `src/screens/AddMeal.tsx`, `src/lib/repo.ts` | `photo-flow.spec.ts`: hiçbir yemek kendiliğinden eklenmiyor | Yok |
| P0.07 | USDA entegrasyonu | ✅ | Yok; USDA FoodData Central dosyaları | `scripts/build-fndds.mjs`, `src/data/fndds.json`, `src/lib/fndds.ts`, `src/components/UsdaSearch.tsx` | 5.085 yemek cihazda aranıyor, Türkçe kelimeyle de: `fndds.test.ts`, `foodsources.spec.ts` | Listedeki adlar İngilizce. Eksik değeri olan 303 kayıt alınmadı |
| P0.08 | Open Food Facts entegrasyonu | ✅ | openfoodfacts API (ODbL veri) | `src/lib/openfoodfacts.ts`, `src/components/BarcodeSheet.tsx` | `foodsources.spec.ts` (6); canlı sitede gerçek ürün bulundu | Yok |
| P0.09 | Elle arama ve ekleme | ✅ | Yok, kendi kodumuz | `src/lib/search.ts`, `src/components/CustomFoodSheet.tsx` | `search.test.ts`, `search-hard.test.ts`: yazım hatası ve ek almış kelimeler de bulunuyor | Yok |
| P0.10 | Barkod okuyucu | ✅ | Sec-ant/zxing-wasm, Sec-ant/barcode-detector | `src/lib/barcode.ts`, `src/components/BarcodeSheet.tsx` | Chromium'da sahte kamerayla gerçek EAN-13 okundu; Android öykünücüsünde canlı görüntü geldi | Gerçek telefonda barkod okutulmadı (ek doğrulamalar) |
| P0.11 | Türk ve Amerikan mutfağı | ✅ | Yok, kendi kodumuz | `src/data/catalog.ts`, `src/data/usda.json` | 160 Türk, 138 ABD, 64 dünya yemeği; `portions.test.ts`, `textparse.test.ts` | Türk değerleri yaklaşık; kaynak karşılaştırması ek doğrulamalarda |
| P0.12 | Dört öğün kategorisi | ✅ | Yok, kendi kodumuz | `src/screens/Today.tsx` | `core.spec.ts` | Yok |
| P0.13 | Günlük kalori ve makro özeti | ✅ | Yok, kendi kodumuz | `src/screens/Today.tsx`, `src/lib/portions.ts` | `core.spec.ts` | Yok |
| P0.14 | Öğün geçmişi | ✅ | Yok, kendi kodumuz | `src/screens/History.tsx` | `core.spec.ts` | Yok |
| P0.15 | Takvim | ✅ | Yok, kendi kodumuz | `src/components/MonthCalendar.tsx` | `calendar-theme.spec.ts` | Yok |
| P0.16 | Düzenleme ve silme | ✅ | Yok, kendi kodumuz | `src/screens/AddMeal.tsx`, `src/lib/repo.ts` | `core.spec.ts`: düzenle, taşı, sil, geri al | Yok |
| P0.17 | Favori yemekler | ✅ | Yok, kendi kodumuz | `src/lib/repo.ts`, `src/components/PortionSheet.tsx` | `foodsources.spec.ts`; son yenenler ekranda tek dokunuşla ekleniyor | Yok |
| P0.18 | Onboarding | ✅ | Yok, kendi kodumuz | `src/screens/ProfileForm.tsx` | `core.spec.ts`: üç adım | Yok |
| P0.19 | Profil ve beslenme tercihleri | ✅ | Yok, kendi kodumuz | `src/screens/ProfileForm.tsx`, `src/screens/Settings.tsx`, `src/lib/foodFit.ts` | Vegan, vejetaryen, balık yiyen, domuz eti yemeyen ve 8 alerjen: `diet.test.ts`, `planning.spec.ts` | Yok |
| P0.20 | Özgün, premium mobil tasarım | ✅ | anthropics/skills, vercel-labs/agent-skills; dequelabs/axe-core (MPL-2.0, yalnız test) | `src/design/`, `src/components/Dish.tsx`, `docs/tasarim.md` | 1.7.0'da bütün ekranlar yeniden tasarlandı. `gorunum.spec.ts`: 26 ekran, iki tema, iki tarayıcı, 360 px: taşma 0, WCAG 2.2 AA bulgusu 0 | Yeniden puanlanmadı; gerçek kullanıcıyla ve telefonda denenmedi. "Premium" beğenisi senin değerlendirmen |
| P0.21 | Türkçe ve İngilizce | ✅ | Yok, kendi kodumuz | `src/lib/i18n.ts`, `src/locales/en.ts` | `i18n.test.ts`, `language.spec.ts`: eksik çeviri 0 | Yok |
| P0.22 | Açık ve koyu tema | ✅ | Yok, kendi kodumuz | `src/lib/theme.ts` | `calendar-theme.spec.ts` | Yok |
| P0.23 | Hata ve yükleme ekranları | ✅ | Yok, kendi kodumuz | `src/components/ErrorBoundary.tsx`, `src/screens/ErrorLog.tsx` | `data.spec.ts`, `planning.spec.ts`, `offline.spec.ts` | Yok |
| P0.24 | Ücretsiz ve premium üyelik | 🔵 | Yok, kendi kodumuz | `src/lib/membership.ts` | Mimari ve çevrimdışı imza denetimi hazır, kapalı: `membership.test.ts` (6), `docs/uyelik-mimarisi.md` | Çalışan üyelik yok: sunucu, mağaza hesabı ve kararın gerekir |
| P0.25 | Ücretsiz tarama limiti | 🔵 | — | `src/lib/membership.ts` | Limitler yalnız tasarımda | Güvenilir limit sunucu ister; analiz cihazda ve ücretsiz olduğu için bugün gereği yok |
| P0.26 | Mağaza abonelikleri | 🔵 | — | — | — | Apple (yılda 99 $) ve Google (25 $) geliştirici hesabı |
| P0.27 | Güvenli API anahtarı yönetimi | 🔵 | — | `server/analyse.mjs`, `src/lib/hybrid.ts` | Kod hazır ve kapalı: anahtar yalnız sunucuda durur. `hybrid.test.ts` (12): anahtar istemci paketine girmiyor, kapalıyken istek gitmiyor | Sunucu kurulmadı; bulut yapay zekâsı seçilirse gerekir |
| P0.28 | Gizlilik ve hesap silme | 🟡 | Yok, kendi kodumuz | `src/screens/Privacy.tsx`, `src/screens/Backup.tsx` | `data.spec.ts`: tüm veriler siliniyor; ayrı gizlilik ekranı iki dilde: `language.spec.ts` | Hesap olmadığı için hesap silme yok; üyelik gelirse gerekir |
| P0.29 | Kullanım ve hata analitiği | 🔵 | Fikir: apoorvdarshan/fud-ai | `src/lib/errorLog.ts` | `planning.spec.ts`: hata kaydı yalnız cihazda | Analitik veriyi dışarı gönderir; harici servis ve kararın gerekir |

## P1: İlk güncelleme

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| P1.01 | Sesle yemek ekleme | 🟡 | Fikir: apoorvdarshan/fud-ai; denemeler: openai/whisper, ekremcet/moonshine-tiny-tr | `src/lib/dictation.ts`, `src/lib/textParse.ts`, `src/components/TextAddSheet.tsx` | `textparse.test.ts`, `planning.spec.ts`. Cihaz içi modeller 48 yemekte: Moonshine-tr (22 MB) 30, Whisper base 29, Whisper small (249 MB) 41 (`docs/konusma.md`) | iPhone'da yok; denenen modellerin hiçbiri eklenmedi. Ölçüm sentetik sesle; gerçek insan sesi gerekiyor |
| P1.02 | Besin etiketi OCR | 🟡 | PaddlePaddle/PaddleOCR, microsoft/onnxruntime | `src/lib/ocr.ts`, `src/lib/labelParser.ts`, `src/workers/ocr.worker.ts`, `src/components/LabelReader.tsx` | Görülmemiş 40 paketin 27'si tam doğru. Yeni: güvenilmeyen okumada ikinci fotoğraf isteniyor; 75 tabloda forma yazılabilen 52 → 54, onaylanıp yanlış çıkan 0 | Üçte birinde hâlâ eksik veya şüpheli; kazanç küçük. Varsayılan kapalı |
| P1.03 | Su takibi | ✅ | Yok, kendi kodumuz | `src/components/WaterPanel.tsx` | `tracking.spec.ts` | Yok |
| P1.04 | Kilo geçmişi | ✅ | Yok, kendi kodumuz | `src/screens/Weight.tsx`, `src/lib/weight.ts` | `weight.test.ts`, `tracking.spec.ts` | Yok |
| P1.05 | Haftalık ve aylık raporlar | ✅ | Fikir: NathanP278/openCalory | `src/screens/Report.tsx`, `src/lib/report.ts` | `report.test.ts`, `planning.spec.ts` | Yok |
| P1.06 | Öğün hatırlatıcıları | 🟡 | Fikir: maximilianromer/OpenMeal; @capacitor/local-notifications (MIT) | `src/screens/Reminders.tsx`, `src/lib/native.ts`, `src/lib/ics.ts` | Android uygulamasında gerçek bildirim: öykünücüde uygulama kapalıyken saatinde geldi. Web'de takvim dosyası: `portability.test.ts` | Aileye açık web sürümünde bildirim yok. Gerçek telefonda pil tasarrufuyla denenmedi |
| P1.07 | Apple Health | 🔵 | Cap-go/capacitor-health (MPL-2.0) | `src/lib/native.ts`, `src/components/WeightImportSheet.tsx`, `ios/App/App/App.entitlements` | Kilo okuma kodu iOS sürümünde derleniyor; çalıştığı hiç görülmedi. Web'de dosyadan aktarma: `portability.test.ts` | Denemek için Apple geliştirici hesabı ve iPhone gerekir. Beslenme verisi yazılmıyor |
| P1.08 | Google Health Connect | 🟡 | Cap-go/capacitor-health (MPL-2.0) | `src/lib/native.ts`, `src/components/WeightImportSheet.tsx`, `android/app/src/main/AndroidManifest.xml` | Öykünücüde izin ekranı açılıyor, izin yoksa kilo uydurulmuyor; `native.test.ts`: yalnız kilo izni isteniyor | Yalnız kilo ve yalnız okuma. Gerçek kilo verisiyle denenmedi |
| P1.09 | Kişisel tarifler | ✅ | Fikir: NathanP278/openCalory | `src/screens/RecipeForm.tsx`, `src/lib/recipes.ts` | `recipes.test.ts`, `recipe-list.test.ts`, `planning.spec.ts`; malzemeler artık liste olarak yazılabiliyor | Yok |
| P1.10 | Bulut senkronizasyonu | 🔵 | — | `src/lib/crypt.ts` | Parolalı yedek var: `planning.spec.ts`. Eşitleme yalnız tasarımda (`docs/uyelik-mimarisi.md`), kodu yazılmadı | Yedek dosyası bu görev sayılmaz. Sunucu, hesap ve kararın gerekir |

## P2: Kullanıcı sadakati

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| P2.01 | Yapay zekâ beslenme asistanı | 🔵 | — | — | — | Ücretli bulut modeli ve kararın gerekir |
| P2.02 | Haftalık öğün planlama | ✅ | Fikir: apoorvdarshan/fud-ai | `src/screens/Plan.tsx`, `src/lib/plan.ts` | `recipes.test.ts`, `planning.spec.ts` | Yok |
| P2.03 | Tarif önerileri | ✅ | Yok, kendi kodumuz | `src/screens/Recipes.tsx`, `src/data/recipes.ts` | `recipes.test.ts`: 23 tarif | Tarifler mutfakta denenmedi |
| P2.04 | Alışveriş listesi | ✅ | Yok, kendi kodumuz | `src/screens/Shopping.tsx`, `src/lib/plan.ts` | `recipes.test.ts`, `planning.spec.ts` | Yok |
| P2.05 | Vitamin ve mineral takibi | ✅ | Fikir: NathanP278/openCalory; veri USDA | `src/lib/micros.ts`, `src/data/micros.json`, `scripts/build-micros.mjs` | 144 Türk yemeğinin 140'ında veri var: `report.test.ts`, `recipes.test.ts` | Siyah zeytin, pekmez, baklava ve nar ekşisinde veri yok; 0 sayılmıyor, raporda görünüyor |
| P2.06 | Gelişmiş raporlar | ✅ | Fikir: NathanP278/openCalory | `src/screens/Report.tsx`, `src/lib/csv.ts` | `report.test.ts`, `planning.spec.ts` | Yok |
| P2.07 | Native ana ekran widget'ları | ❌ | — | `vite.config.ts` (kısayollar) | — | Telefon uygulaması artık derleniyor, yani engel kalktı; widget kodu (Kotlin ve Swift) yazılmadı. PWA kısayolu bu görev sayılmaz |
| P2.08 | Giyilebilir cihazlar | 🔵 | — | — | — | Akıllı saat ve ayrı saat uygulaması gerekir |
| P2.09 | Alerjen ve tercih filtreleri | ✅ | Fikir: apoorvdarshan/fud-ai | `src/lib/foodFit.ts`, `src/lib/suggestions.ts`, `src/lib/plan.ts` | `diet.test.ts`, `planning.spec.ts`, `suggestions.test.ts` | İçeriği bilinmeyen yemek "uygun" sayılmaz, işaretlenir |

## P3: Teknolojik farklılaşma

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| P3.01 | Cihazda çevrimdışı yapay zekâ | ✅ | google-research/big_vision (SigLIP 2), microsoft/onnxruntime | `src/workers/vision.worker.ts`, `src/lib/vision.ts` | Uygulama içinde 471 fotoğraf; çevrimdışı açılış: `offline.spec.ts` | Telefon süresi ölçülmedi (ek doğrulamalar) |
| P3.02 | Özel yemek tanıma modeli | 🟡 | google-research/big_vision (SigLIP 2) | `scripts/ml/head-train.py`, `scripts/ml/joint-train.py`, `public/models/tabak-labels-5.json`, `scripts/ml/ayir/` | 274 yemek; TurkishFoods-25 sınamasında ilk sırada doğru 712 → 846 / 898 (ilk dörtte 888), eski Türk setinde 103/105 (ilk dört). Görsel gövdeyi 143.513 yiyecek parçasıyla yeniden eğitmek denendi, tabaklarda kazanç vermediği için alınmadı. Dokunulan yer için ayrı etiketler (2 Ocak 2027, yeni sette): dört öneride 93 → 121 / 135, ilk sırada 58 → 84. Tabağı ayıran ağ bütünüyle bizim eğitimimiz (`public/models/tabak-ayir-2.onnx`) | Görsel gövde Google'ın; yalnız etiketler ve ayırma ağı bizim. 9 yemeğin eğitim fotoğrafı yok |
| P3.03 | Segmentasyonla otomatik tabak analizi | 🟡 | roboflow/rf-detr, czg1225/SlimSAM, IDEA-Research/GroundingDINO, google-research/scenic (OWLv2), QwenLM/Qwen3-VL (denendi); uygulamadaki ağ kendi eğitimimiz | `public/models/tabak-ayir-2.onnx`, `src/lib/visionParts.ts`, `scripts/ml/ayir/` | Artık gerçek segmentasyon: yiyeceğin sınırını çiziyor. Maske AP50 0,632 (RF-DETR 0,673); Ocak 2027, 330 Türk sofrasıyla yeniden eğitim: 39 yeni sofrada 132 yiyeceğin 64'ünün adı doğru (+6 yanlış), 91 soru, ekranda 109; önceki ayırıcıda 50 (+5), 86, 98. Daha çok sofrayla yeniden eğitim ve yeni adlandırma kuralı (iki aday) kabul koşulunu geçmedi, alınmadı. 42 taze tabakta 166 yiyeceğin 94'ü (+6), 90 soru, ekranda 145. Grounding DINO 38, OWLv2 38, Qwen 59 (+142; 88 yiyeceklik eski set): `docs/tabak-analizi.md` | 132 yiyeceğin 23'ü kendiliğinden ekrana gelmiyor (dokunulabilir). Bütün setler artık kullanıldı; sonraki ölçüm yeni fotoğraf ister |
| P3.04 | Derinlik destekli porsiyon | ⛔ | DepthAnything/Depth-Anything-V2 | `scripts/ml/nutrition5k.py` | 506 tabakta hatayı 4,9 g azalttı; tabak ipucu silinince kazanç kalmadı | Uygulamaya eklenmedi. Web uygulaması telefonun derinlik algılayıcısına erişemez |
| P3.05 | Birden çok AI sağlayıcısı | 🔵 | — | `src/lib/hybrid.ts`, `server/providers.mjs`, `scripts/multimodal-bench.mjs` | Cihaz + bulut altyapısı hazır ve kapalı: Gemini, OpenAI, Claude (`docs/hibrit-mimari.md`, `hybrid.test.ts`). 9 modelin maliyeti hesaplandı; ücretli çağrı yapılmadı. Üyeliklerle ölçüm (`docs/ai-test-modu.md`, `dev/ai-lab/`): 48 tartılı tabakta kalori hatası Tabak 193, taban 141, ChatGPT 84, Gemini 79, Grok 77, Claude 66 kcal | Tartılmış Türk tabağı yok. Canlıda kullanmak API, sunucu ve ücret kararı ister |
| P3.06 | Nutrition5k karşılaştırması | ✅ | google-research-datasets/Nutrition5k | `scripts/ml/nutrition5k.py` | Resmî testin tamamı (506 tabak), 7 yöntem ve 3 taban: `docs/nutrition5k.md` | Uygulamadaki sıkıştırılmış modelle ayrıca ölçülmedi |
| P3.07 | Türk ve dünya mutfağı iyileştirmeleri | ✅ | Yok, kendi kodumuz | `scripts/ml/head-train.py`, `src/data/visionLabels.ts` | Uygulama içinde Türk 102/105, dünya 159/163; bağımsız 13 Türk yemeğinde 247/260, yeni 9 yemekte 160/180 | Et sote ve lokum zayıf. Afrika mutfağı yok |

## Ek doğrulamalar

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| E.01 | Gerçek iPhone testi | ❌ | — | — | — | Telefon sende; ben yapamam |
| E.02 | Gerçek Android testi | ❌ | — | — | — | Telefon sende; ben yapamam |
| E.03 | Native iOS uygulaması | 🟡 | ionic-team/capacitor (MIT), mobile-dev-inc/maestro (Apache-2.0) | `ios/`, `tests/native/ios.yaml`, `.github/workflows/native.yml` | Derleniyor; iPhone 17 Pro simülatöründe (iOS 26.5) açılış, öğün ekranı ve kaydın durması geçti | İmzalı sürüm ve gerçek iPhone için Apple geliştirici hesabı. Kamera ve Sağlık simülatörde denenmedi |
| E.04 | Android mağaza sürümü | 🟡 | ionic-team/capacitor (MIT) | `android/`, `tests/native/android.mjs`, `.github/workflows/native.yml` | Deneme APK'sı üretiliyor; Android 15 öykünücüsünde 1.7.0 ile 12 denemenin 12'si geçti (`docs/native.md`) | Mağaza sürümü değil: imza anahtarı, AAB ve Google hesabı gerekir |
| E.05 | Kalori tahmin hatası | 🟡 | Nutrition5k; NutriMass (yalnız ölçüm); Dralkh/CalorieK, shalev396/calorie-lens | `docs/porsiyon.md` | Tartılı 88 tabakta en iyisi 131 kcal hata; hiç bakmadan 109. Yemek adı doğruysa tipik porsiyon 119, "Az, Orta, Bol" doğru seçilirse 59 (hesap) | Türk yemeğiyle ölçülmedi: tartılmış Türk tabağı fotoğrafı gerekiyor |
| E.06 | Gramaj tahmin hatası | 🟡 | Nutrition5k; NutriMass (yalnız ölçüm); Dralkh/CalorieK, shalev396/calorie-lens, QwenLM/Qwen3-VL | `docs/porsiyon.md` | En iyi model 73 g (telefonda çalışmaz), telefona sığan en iyi 78 g; hiç bakmadan 89. Yemek adı doğruysa tipik porsiyon 83 g, "Az, Orta, Bol" ile 34 g (hesap) | Türk yemeğiyle ölçülmedi: tartılmış Türk tabağı fotoğrafı gerekiyor |
| E.07 | Gerçek telefonda analiz süresi | ❌ | — | — | — | Telefon sende; uygulama süreyi her analizde yazıyor |
| E.08 | Analiz başına API maliyeti | ✅ | — | `docs/multimodal-karsilastirma.md`, `docs/karar-ticari.md` | Bugün 0; 9 bulut modeli için tahmin 0,0007–0,0493 $ (272 yemeklik listeyle) | Bulut seçilirse gerçek faturayla doğrulanmalı |
| E.09 | Türk yemeklerini güvenilir kaynakla karşılaştırma | 🟡 | Yok; Bundeslebensmittelschlüssel 4.0 (CC BY 4.0), CoFID 2021 (OGL v3.0), USDA FNDDS | `docs/katalog-resmi.json`, `docs/katalog-usda.json`, `docs/katalog-denetimi.json`, `scripts/compare-official.py` | 73 yemek ve malzeme Almanya ve İngiltere resmî tablolarıyla: ortanca fark %10, 55'i ±%20 içinde. 21 yemek USDA ile: ortanca %16. Humus 180 → 240 kcal düzeltildi | Tablolar Türk tarifi değil; Türk ev yemeklerinin çoğunun karşılığı yok. TürKomp değerleri izinsiz kullanılamıyor |
| E.10 | Repo ve model lisansları | ✅ | — | `public/lisanslar.txt`, `scripts/build-licenses.mjs` | Bütün paketler, modeller ve eğitim verileri listelendi; metinler uygulamada. Yeni: @capgo/capacitor-health MPL-2.0 | Hukuki inceleme değildir. CAFSD görselleri webden toplanmış; tek tek hakları doğrulanmadı |
| E.11 | Refero referanslarının uygulanması | 🟡 | referodesign/refero_skill (MIT) | `src/design/`, `docs/tasarim.md` | Gaia Herbs, OLIPOP ve Alison Roman yönü 1.7.0'da bütün ekranlara uygulandı; görsel, logo ve kod alınmadı | Refero kitaplığının kendisi açılmadı: üyelik istiyor, stil sitesi yapay zekâ araçlarının taramasını yasaklıyor |

## 1.5.0'dan sonra değişenler

**Tamamlanan görev sayısı değişmedi (34).** 1.6.0 yeni görev kapatmak yerine açık görevleri ilerletti; "kısmen" olanlar kısmen kaldı.

- **Durumu ilerleyen:** Health Connect (P1.08), iOS (E.03) ve Android uygulaması (E.04) artık derleniyor ve sanal telefonda çalışıyor; Refero referansları (E.11) uygulandı.
  Dördü de 🔵 → 🟡.
- **İlerledi, hâlâ kısmi:** tabak analizi ve segmentasyon (P0.02, P3.03), hatırlatıcı bildirimi (P1.06), etiket okuma (P1.02), besin değeri karşılaştırması (E.09).
- **Yeniden denendi, başarısız:** fotoğraftan gram ve kalori (P0.03; üç model daha), iPhone için sesli ekleme (P1.01; bir model daha).
- **Engeli kalktı ama yapılmadı:** ana ekran widget'ı (P2.07) 🔵 → ❌.
- **Altyapısı hazırlandı, kapalı:** cihaz + bulut analizi (P3.05) ve sunucuda anahtar (P0.27). Çalışan özellik sayılmaz.

## Senin yapabileceğin

- **Telefon testi (E.01, E.02, E.07):** Uygulamayı iPhone ve Android'de aç; kamera, barkod ve fotoğraftan öneriyi dene. İnceleme süresi ekranda yazıyor. Bakılacak yedi madde:
  [native.md](native.md).
- **Tartılmış Türk tabakları (E.05, E.06):** Mutfak tartısıyla tartılmış 100–200 tabak fotoğrafı, gram ve kaloriyi iyileştirecek tek veri. Uygulamadaki aralığı Türk
  yemeğine göre düzeltmek için 10–20 tabak bile yeter.
