# Ana geliştirme kontrol listesi

Denetim tarihi: 2026-12-26, sürüm 1.5.0. Durumlar koda, testlere ve ölçümlere bakılarak verildi. Önceki sürüme (1.4.0) göre değişenler listenin sonunda.

Sınırlı veya alternatif sürüm **tamamlandı sayılmaz**: tipik porsiyon, dosya aktarımı ve PWA kısayolu asıl görevin yerine geçmez.

✅ Tamamlandı ve test edildi · 🟡 Kısmen · ❌ Tamamlanmadı · ⛔ Denendi, başarısız · 🔵 Kararın veya harici servis gerekiyor

| Bölüm | Görev | ✅ | 🟡 | ❌ | ⛔ | 🔵 |
|---|---|---|---|---|---|---|
| P0: MVP | 29 | 21 | 2 | 0 | 1 | 5 |
| P1: İlk güncelleme | 10 | 4 | 3 | 0 | 0 | 3 |
| P2: Kullanıcı sadakati | 9 | 6 | 0 | 0 | 0 | 3 |
| P3: Teknolojik farklılaşma | 7 | 3 | 2 | 0 | 1 | 1 |
| **P0–P3 toplamı** | **55** | **34** | **7** | **0** | **2** | **12** |
| Ek doğrulamalar | 11 | 2 | 3 | 3 | 0 | 3 |

## P0: MVP

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| P0.01 | Kamera ve galeriden fotoğraf | ✅ | Yok, kendi kodumuz | `src/screens/AddMeal.tsx`, `src/lib/photos.ts` | `tracking.spec.ts`: galeri ve arka kamera isteği, iki tarayıcı | Gerçek telefon kamerası denenmedi (ek doğrulamalar) |
| P0.02 | Farklı yiyecekleri otomatik tanıma | 🟡 | google-research/big_vision (SigLIP 2), microsoft/onnxruntime | `src/lib/visionParts.ts`, `src/workers/vision.worker.ts`, `src/components/VisionSuggestions.tsx` | Kör set, 28 fotoğraf, 88 yiyecek: kendiliğinden 48'i bulundu (1.4.0: 37), 22 yanlış ad (9). Dokunarak 80'de 68 | Yiyeceklerin %45'i kendiliğinden bulunmuyor, yanlış ad sayısı arttı; dokunmak veya aramak gerekiyor |
| P0.03 | Fotoğraftan porsiyon ve gramaj | ⛔ | google-research-datasets/Nutrition5k (deneme) | `scripts/ml/nutrition5k.py`, `src/data/typical.ts` | Laboratuvar fotoğraflarında 39–48 g hata (tipik porsiyon 78 g). 261 iPhone fotoğrafında 78 g, tipik porsiyon 85 g; kaloride tipik porsiyondan kötü | Telefon fotoğrafında işe yaramadığı için eklenmedi. Tipik porsiyon gelmesi bu görev sayılmaz |
| P0.04 | Kalori ve makro hesaplama | ✅ | Yok, kendi kodumuz | `src/lib/portions.ts` | `portions.test.ts`, `core.spec.ts` | Yok |
| P0.05 | Sonucu elle düzenleme | ✅ | Yok, kendi kodumuz | `src/components/PortionSheet.tsx`, `src/screens/AddMeal.tsx` | `photo-flow.spec.ts`, `core.spec.ts` | Yok |
| P0.06 | Onayla öğün kaydetme | ✅ | Yok, kendi kodumuz | `src/screens/AddMeal.tsx`, `src/lib/repo.ts` | `photo-flow.spec.ts`: hiçbir yemek kendiliğinden eklenmiyor | Yok |
| P0.07 | USDA entegrasyonu | ✅ | Yok; USDA FoodData Central dosyaları | `scripts/build-fndds.mjs`, `src/data/fndds.json`, `src/lib/fndds.ts`, `src/components/UsdaSearch.tsx` | 5.129 yemek cihazda aranıyor, Türkçe kelimeyle de: `fndds.test.ts`, `foodsources.spec.ts` | Listedeki adlar İngilizce. Eksik değeri olan 303 kayıt alınmadı |
| P0.08 | Open Food Facts entegrasyonu | ✅ | openfoodfacts API (ODbL veri) | `src/lib/openfoodfacts.ts`, `src/components/BarcodeSheet.tsx` | `foodsources.spec.ts` (6); canlı sitede gerçek ürün bulundu | Yok |
| P0.09 | Elle arama ve ekleme | ✅ | Yok, kendi kodumuz | `src/lib/search.ts`, `src/components/CustomFoodSheet.tsx` | `search.test.ts`: genel kelimede en yaygın yemek başta; `core.spec.ts` | Yok |
| P0.10 | Barkod okuyucu | ✅ | Sec-ant/zxing-wasm, Sec-ant/barcode-detector | `src/lib/barcode.ts`, `src/components/BarcodeSheet.tsx` | Chromium'da sahte kamerayla gerçek EAN-13 okundu | Gerçek telefon kamerası denenmedi (ek doğrulamalar) |
| P0.11 | Türk ve Amerikan mutfağı | ✅ | Yok, kendi kodumuz | `src/data/catalog.ts`, `src/data/usda.json` | 144 Türk, 88 ABD, 64 dünya yemeği; `portions.test.ts`, `textparse.test.ts` | Türk değerleri yaklaşık; kaynak karşılaştırması ek doğrulamalarda |
| P0.12 | Dört öğün kategorisi | ✅ | Yok, kendi kodumuz | `src/screens/Today.tsx` | `core.spec.ts` | Yok |
| P0.13 | Günlük kalori ve makro özeti | ✅ | Yok, kendi kodumuz | `src/screens/Today.tsx`, `src/lib/portions.ts` | `core.spec.ts` | Yok |
| P0.14 | Öğün geçmişi | ✅ | Yok, kendi kodumuz | `src/screens/History.tsx` | `core.spec.ts` | Yok |
| P0.15 | Takvim | ✅ | Yok, kendi kodumuz | `src/components/MonthCalendar.tsx` | `calendar-theme.spec.ts` | Yok |
| P0.16 | Düzenleme ve silme | ✅ | Yok, kendi kodumuz | `src/screens/AddMeal.tsx`, `src/lib/repo.ts` | `core.spec.ts`: düzenle, taşı, sil, geri al | Yok |
| P0.17 | Favori yemekler | ✅ | Yok, kendi kodumuz | `src/lib/repo.ts`, `src/components/PortionSheet.tsx` | `foodsources.spec.ts` | Yok |
| P0.18 | Onboarding | ✅ | Yok, kendi kodumuz | `src/screens/ProfileForm.tsx` | `core.spec.ts`: üç adım | Yok |
| P0.19 | Profil ve beslenme tercihleri | ✅ | Yok, kendi kodumuz | `src/screens/ProfileForm.tsx`, `src/screens/Settings.tsx`, `src/lib/foodFit.ts` | Vegan, vejetaryen, balık yiyen, domuz eti yemeyen ve 8 alerjen: `diet.test.ts`, `planning.spec.ts` | Yok |
| P0.20 | Özgün, premium mobil tasarım | ✅ | anthropics/skills, vercel-labs/agent-skills | `src/styles.css`, `docs/denetim-arayuz.md` | 12 ekran, iki temada denetim: 0 bulgu | "Premium" beğenisi senin değerlendirmen; Refero ek doğrulamalarda |
| P0.21 | Türkçe ve İngilizce | ✅ | Yok, kendi kodumuz | `src/lib/i18n.ts`, `src/locales/en.ts` | `i18n.test.ts`, `language.spec.ts`: eksik çeviri 0 | Yok |
| P0.22 | Açık ve koyu tema | ✅ | Yok, kendi kodumuz | `src/lib/theme.ts` | `calendar-theme.spec.ts` | Yok |
| P0.23 | Hata ve yükleme ekranları | ✅ | Yok, kendi kodumuz | `src/components/ErrorBoundary.tsx`, `src/screens/ErrorLog.tsx` | `data.spec.ts`, `planning.spec.ts`, `offline.spec.ts` | Yok |
| P0.24 | Ücretsiz ve premium üyelik | 🔵 | Yok, kendi kodumuz | `src/lib/membership.ts` | Mimari ve çevrimdışı imza denetimi hazır, kapalı: `membership.test.ts` (6), `docs/uyelik-mimarisi.md` | Çalışan üyelik yok: sunucu, mağaza hesabı ve kararın gerekir |
| P0.25 | Ücretsiz tarama limiti | 🔵 | — | `src/lib/membership.ts` | Limitler yalnız tasarımda | Güvenilir limit sunucu ister; analiz cihazda ve ücretsiz olduğu için bugün gereği yok |
| P0.26 | Mağaza abonelikleri | 🔵 | — | — | — | Apple (yılda 99 $) ve Google (25 $) geliştirici hesabı |
| P0.27 | Güvenli API anahtarı yönetimi | 🔵 | — | — | Uygulamada anahtar yok | Bulut yapay zekâsı seçilirse gerekir |
| P0.28 | Gizlilik ve hesap silme | 🟡 | Yok, kendi kodumuz | `src/screens/Privacy.tsx`, `src/screens/Backup.tsx` | `data.spec.ts`: tüm veriler siliniyor; ayrı gizlilik ekranı iki dilde: `language.spec.ts` | Hesap olmadığı için hesap silme yok; üyelik gelirse gerekir |
| P0.29 | Kullanım ve hata analitiği | 🔵 | Fikir: apoorvdarshan/fud-ai | `src/lib/errorLog.ts` | `planning.spec.ts`: hata kaydı yalnız cihazda | Analitik veriyi dışarı gönderir; harici servis ve kararın gerekir |

## P1: İlk güncelleme

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| P1.01 | Sesle yemek ekleme | 🟡 | Fikir: apoorvdarshan/fud-ai; deneme: openai/whisper | `src/lib/dictation.ts`, `src/lib/textParse.ts`, `src/components/TextAddSheet.tsx` | `textparse.test.ts`, `planning.spec.ts`. iPhone için Whisper denendi: küçük model 46 yemeğin 29'u, büyüğü 41'i (`docs/konusma.md`) | iPhone'da yok: küçük model yetersiz, büyüğü 249 MB. Gerçek insan sesiyle denenmedi |
| P1.02 | Besin etiketi OCR | 🟡 | PaddlePaddle/PaddleOCR, microsoft/onnxruntime | `src/lib/ppocr.ts`, `src/lib/labelParser.ts`, `src/workers/ocr.worker.ts` | Görülmemiş 40 paketin 27'si tam doğru | Üçte birinde eksik veya şüpheli; varsayılan kapalı |
| P1.03 | Su takibi | ✅ | Yok, kendi kodumuz | `src/components/WaterPanel.tsx` | `tracking.spec.ts` | Yok |
| P1.04 | Kilo geçmişi | ✅ | Yok, kendi kodumuz | `src/screens/Weight.tsx`, `src/lib/weight.ts` | `weight.test.ts`, `tracking.spec.ts` | Yok |
| P1.05 | Haftalık ve aylık raporlar | ✅ | Fikir: NathanP278/openCalory | `src/screens/Report.tsx`, `src/lib/report.ts` | `report.test.ts`, `planning.spec.ts` | Yok |
| P1.06 | Öğün hatırlatıcıları | 🟡 | Fikir: maximilianromer/OpenMeal | `src/screens/Reminders.tsx`, `src/lib/ics.ts` | `portability.test.ts`: takvim dosyası üretiliyor | Uygulama bildirimi yok; takvime ekleniyor. Uygulama bildirimi sunucu veya yerel uygulama ister |
| P1.07 | Apple Health | 🔵 | — | `src/lib/weightImport.ts` | Yalnız dosyadan kilo aktarma: `portability.test.ts` | Dosya aktarımı bu görev sayılmaz. Yerel iOS uygulaması, Mac ve Apple hesabı gerekir |
| P1.08 | Google Health Connect | 🔵 | — | — | — | Yerel Android uygulaması ve SDK lisans onayın gerekir |
| P1.09 | Kişisel tarifler | ✅ | Fikir: NathanP278/openCalory | `src/screens/RecipeForm.tsx`, `src/lib/recipes.ts` | `recipes.test.ts`, `planning.spec.ts` | Yok |
| P1.10 | Bulut senkronizasyonu | 🔵 | — | `src/lib/crypt.ts` | Parolalı yedek var: `planning.spec.ts` | Yedek dosyası bu görev sayılmaz. Sunucu ve hesap gerekir |

## P2: Kullanıcı sadakati

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| P2.01 | Yapay zekâ beslenme asistanı | 🔵 | — | — | — | Ücretli bulut modeli ve kararın gerekir |
| P2.02 | Haftalık öğün planlama | ✅ | Fikir: apoorvdarshan/fud-ai | `src/screens/Plan.tsx`, `src/lib/plan.ts` | `recipes.test.ts`, `planning.spec.ts` | Yok |
| P2.03 | Tarif önerileri | ✅ | Yok, kendi kodumuz | `src/screens/Recipes.tsx`, `src/data/recipes.ts` | `recipes.test.ts`: 23 tarif | Tarifler mutfakta denenmedi |
| P2.04 | Alışveriş listesi | ✅ | Yok, kendi kodumuz | `src/screens/Shopping.tsx`, `src/lib/plan.ts` | `recipes.test.ts`, `planning.spec.ts` | Yok |
| P2.05 | Vitamin ve mineral takibi | ✅ | Fikir: NathanP278/openCalory; veri USDA | `src/lib/micros.ts`, `src/data/micros.json`, `scripts/build-micros.mjs` | 144 Türk yemeğinin 140'ında veri var: `report.test.ts`, `recipes.test.ts` | Siyah zeytin, pekmez, baklava ve nar ekşisinde veri yok; 0 sayılmıyor, raporda görünüyor |
| P2.06 | Gelişmiş raporlar | ✅ | Fikir: NathanP278/openCalory | `src/screens/Report.tsx`, `src/lib/csv.ts` | `report.test.ts`, `planning.spec.ts` | Yok |
| P2.07 | Native ana ekran widget'ları | 🔵 | — | `vite.config.ts` (kısayollar) | — | PWA kısayolu bu görev sayılmaz. Yerel uygulama gerekir |
| P2.08 | Giyilebilir cihazlar | 🔵 | — | — | — | Yerel uygulama gerekir |
| P2.09 | Alerjen ve tercih filtreleri | ✅ | Fikir: apoorvdarshan/fud-ai | `src/lib/foodFit.ts`, `src/lib/suggestions.ts`, `src/lib/plan.ts` | `diet.test.ts`, `planning.spec.ts`, `suggestions.test.ts` | İçeriği bilinmeyen yemek "uygun" sayılmaz, işaretlenir |

## P3: Teknolojik farklılaşma

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| P3.01 | Cihazda çevrimdışı yapay zekâ | ✅ | google-research/big_vision (SigLIP 2), microsoft/onnxruntime | `src/workers/vision.worker.ts`, `src/lib/vision.ts` | Uygulama içinde 471 fotoğraf; çevrimdışı açılış: `offline.spec.ts` | Telefon süresi ölçülmedi (ek doğrulamalar) |
| P3.02 | Özel yemek tanıma modeli | 🟡 | google-research/big_vision (SigLIP) | `scripts/ml/head-train.py`, `public/models/tabak-labels-2.json` | 272 yemek; Türk 102/105, ABD 59/59, dünya 159/163; 64 yeni Türk yemeği eklendi, sınanan 53 fotoğrafta 52 | Yalnız son katman bizim eğitimimiz. 9 yemeğin eğitim fotoğrafı bulunamadı |
| P3.03 | Segmentasyonla otomatik tabak analizi | 🟡 | czg1225/SlimSAM, IDEA-Research/GroundingDINO, google-research/scenic (OWLv2), QwenLM/Qwen3-VL (denendi); uygulamadaki yöntem kendi kodumuz | `src/lib/visionParts.ts`, `scripts/ml/pool-export.py`, `scripts/ml/plate-detect.py` | 88 yiyecekte 48 doğru, 22 yanlış. Grounding DINO 38 (+13), OWLv2 38 (+19), Qwen3-VL 4B 59 (+142): `docs/tabak-analizi.md` | Gerçek segmentasyon değil: yalnız yer ve ad veriyor, sınır çizmiyor |
| P3.04 | Derinlik destekli porsiyon | ⛔ | DepthAnything/Depth-Anything-V2 | `scripts/ml/nutrition5k.py` | 506 tabakta hatayı 4,9 g azalttı; tabak ipucu silinince kazanç kalmadı | Uygulamaya eklenmedi. Web uygulaması telefonun derinlik algılayıcısına erişemez |
| P3.05 | Birden çok AI sağlayıcısı | 🔵 | — | `scripts/multimodal-bench.mjs` | Test ve maliyet tablosu hazır: 9 bulut modeli; ücretli çağrı yapılmadı (`docs/multimodal-karsilastirma.md`) | API anahtarın ve harcama onayın gerekir |
| P3.06 | Nutrition5k karşılaştırması | ✅ | google-research-datasets/Nutrition5k | `scripts/ml/nutrition5k.py` | Resmî testin tamamı (506 tabak), 7 yöntem ve 3 taban: `docs/nutrition5k.md` | Uygulamadaki sıkıştırılmış modelle ayrıca ölçülmedi |
| P3.07 | Türk ve dünya mutfağı iyileştirmeleri | ✅ | Yok, kendi kodumuz | `scripts/ml/head-train.py`, `src/data/visionLabels.ts` | Uygulama içinde Türk 102/105, dünya 159/163; bağımsız 13 Türk yemeğinde 247/260, yeni 9 yemekte 160/180 | Et sote ve lokum zayıf. Afrika mutfağı yok |

## Ek doğrulamalar

| No | Görev | Durum | GitHub reposu | Kod | Test sonucu | Kalan eksik |
|---|---|---|---|---|---|---|
| E.01 | Gerçek iPhone testi | ❌ | — | — | — | Telefon sende; ben yapamam |
| E.02 | Gerçek Android testi | ❌ | — | — | — | Telefon sende; ben yapamam |
| E.03 | Native iOS uygulaması | 🔵 | ionic-team/capacitor (MIT) | `ios/`, `capacitor.config.json`, `docs/native.md` | Proje hazır; aynı web derlemesi tarayıcıda açıldı. iOS derlemesi hiç çalıştırılmadı | Mac (veya GitHub'ın macOS makinesi) ve Apple geliştirici hesabı |
| E.04 | Android mağaza sürümü | 🔵 | ionic-team/capacitor (MIT) | `android/`, `.github/workflows/native.yml`, `docs/native.md` | Proje hazır; Android derlemesi hiç çalıştırılmadı | Android SDK lisans onayı; mağaza için Google hesabı |
| E.05 | Kalori tahmin hatası | 🟡 | google-research-datasets/Nutrition5k; NutriMass (yalnız ölçüm) | `scripts/ml/nutrition5k.py` | En iyi yöntem: laboratuvarda 65 kcal; iPhone fotoğrafında 145 kcal (tipik porsiyon 133) | Türk yemeğiyle ölçülmedi: tartılmış Türk tabağı fotoğrafı gerekiyor |
| E.06 | Gramaj tahmin hatası | 🟡 | google-research-datasets/Nutrition5k; NutriMass (yalnız ölçüm) | `scripts/ml/nutrition5k.py` | En iyi yöntem: laboratuvarda 39 g; iPhone fotoğrafında 78 g (tipik porsiyon 85) | Türk yemeğiyle ölçülmedi: tartılmış Türk tabağı fotoğrafı gerekiyor |
| E.07 | Gerçek telefonda analiz süresi | ❌ | — | — | — | Telefon sende; uygulama süreyi her analizde yazıyor |
| E.08 | Analiz başına API maliyeti | ✅ | — | `docs/multimodal-karsilastirma.md`, `docs/karar-ticari.md` | Bugün 0; 9 bulut modeli için tahmin 0,0007–0,0493 $ (272 yemeklik listeyle) | Bulut seçilirse gerçek faturayla doğrulanmalı |
| E.09 | Türk yemeklerini güvenilir kaynakla karşılaştırma | 🟡 | Yok, kendi kodumuz | `docs/katalog-denetimi.json`, `docs/katalog-usda.json`, `scripts/compare-fndds.mjs` | 21 yemek USDA'nın hazır yemek kayıtlarıyla karşılaştırıldı: ortanca fark %17, 13'ü ±%20 içinde. 23 yemek tariften: −%11 ile +%11 | USDA kayıtları ABD tarifleri. TürKomp değerleri izinsiz kullanılamıyor |
| E.10 | Repo ve model lisansları | ✅ | — | `public/lisanslar.txt`, `scripts/build-licenses.mjs` | Kilit dosyasındaki bütün paketler tarandı; uygulamayla gelen 22 paket MIT, Apache-2.0 veya OFL. Metinler uygulamada | Hukuki inceleme değildir |
| E.11 | Refero referanslarının uygulanması | 🔵 | referodesign/refero_skill (MIT) | — | — | İlk kez bu listede geçti. Referans kitaplığı üyelik ister; stil sitesi yapay zekâ araçlarının taramasını yasaklıyor |

## 1.4.0'dan sonra değişenler

- **İlerledi, hâlâ kısmi:** yemek tanıma modeli (P3.02; 64 yeni Türk yemeği ve yeni model), kendiliğinden ayırma (P0.02, P3.03).
- **Altyapısı hazırlandı, kararın bekleniyor:** üyelik (P0.24, P0.25), bulut modeli karşılaştırması (P3.05), iOS ve Android uygulaması (E.03, E.04). Hiçbiri çalışan özellik sayılmaz.

## Senin yapabileceğin

- **Telefon testi (E.01, E.02, E.07):** Uygulamayı iPhone ve Android'de aç; kamera, barkod ve fotoğraftan öneriyi dene. İnceleme süresi ekranda yazıyor.
- **Tartılmış Türk tabakları (E.05, E.06):** Mutfak tartısıyla tartılmış en az 60 tabak fotoğrafı olmadan gram tahmini Türk yemeğinde ölçülemez.
