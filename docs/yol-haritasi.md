# Yol haritası

Son güncelleme: 2026-12-25. Durumlar koda ve testlere bakılarak yazıldı; "var" denen her maddenin
kanıtı yanında. Bir madde ancak kanıtı (test, ölçüm raporu veya cihaz kaydı) varsa tamamlanmış sayılır.

Kural: P0 bitmeden P2 ve P3'e yeni özellik eklenmez. Daha önce yapılmış P1–P3 özellikleri korunur.

## P0: MVP

### 1. Yemek analizi

| Madde | Durum | Kanıt / eksik |
|---|---|---|
| Kamera ve galeri | Var | `tests/e2e/tracking.spec.ts` |
| Tabaktaki yiyecekleri ayrı tanıma | **Otomatik yok** | Cihazdaki modelle denendi, işe yaramadı (`docs/gorsel-model.md`). Kullanıcı 3 öneriden birden çoğunu seçebilir: `tests/e2e/photo-flow.spec.ts` |
| Porsiyon ve gramaj tahmini | **Fotoğraftan yok** | Tipik porsiyonla gelir, öyle işaretlenir, kullanıcı düzeltir. Fotoğraftan tahmin bulut modeli ister (bölüm 5) |
| Kalori ve makro hesabı | Var | `tests/unit/portions.test.ts` |
| Sonucu düzenleme, onayla kaydetme | Var | `tests/e2e/core.spec.ts` |

### 2. Besin veri tabanı

| Madde | Durum | Kanıt / eksik |
|---|---|---|
| Manuel arama ve özel yemek | Var | `tests/unit/search.test.ts`, `tests/e2e/core.spec.ts` |
| Türk yemekleri | Var, değerler yaklaşık | `src/data/catalog.ts`; TürKomp karşılaştırması yapılmadı |
| USDA | Var | 88 yemek gömülü: `scripts/build-usda.mjs`, `tests/unit/foodsources.test.ts` |
| Open Food Facts | Var | `tests/unit/foodsources.test.ts`, `tests/e2e/foodsources.spec.ts` |
| Barkod okuyucu | Var | Sahte kamerada gerçek EAN-13 okundu (Chromium). iPhone kamerasında denenmedi |
| ABD'de yaygın yemekler | Var | USDA; İngilizce ve Türkçe adla aranır |

### 3. Günlük takip

| Madde | Durum | Kanıt / eksik |
|---|---|---|
| Dört öğün, günlük özet, geçmiş | Var | `tests/e2e/core.spec.ts` |
| Düzenleme ve silme | Var | `tests/e2e/core.spec.ts`, `tests/unit/backup.test.ts` |
| Takvim | Var | `tests/e2e/calendar-theme.spec.ts` |
| Favoriler | Var | `tests/e2e/foodsources.spec.ts` |

### 4. Kullanıcı deneyimi

| Madde | Durum | Kanıt / eksik |
|---|---|---|
| Profil ve beslenme tercihleri | Var | `tests/e2e/core.spec.ts` |
| Kısa onboarding | Var | Üç adım: `tests/e2e/core.spec.ts` |
| Mobil arayüz | Var | `docs/denetim-arayuz.md` |
| Türkçe ve İngilizce | Var | `tests/unit/i18n.test.ts`, `tests/e2e/language.spec.ts`. Ölçüler iki dilde de metrik (kg, cm, ml) |
| Açık ve koyu tema | Var | `tests/e2e/calendar-theme.spec.ts` |
| Hata ve yükleme durumları | Var | `tests/e2e/data.spec.ts`, `tests/e2e/offline.spec.ts` |

### 5. Ticari altyapı: başlanmadı, karar bekliyor

Seçenekler ve maliyetler: `docs/karar-ticari.md`.

Bu bölüm projenin ilk kurallarıyla çelişiyor (`CLAUDE.md`, "Kesin kurallar"): sunucu, hesap, ücretli
API, abonelik ve harici analiz yok; kişisel veri cihaz dışına çıkmaz.

| Madde | Neyi değiştirir |
|---|---|
| Ücretsiz/premium üyelik, tarama limiti | Güvenilir limit için sunucu ve kullanıcı kimliği gerekir |
| App Store ve Google Play aboneliği | Geliştirici hesapları gerekir; bunları yalnız hesap sahibi açabilir |
| API anahtarı yönetimi | Yalnız bulut yapay zekâsı seçilirse gerekir; anahtar sunucuda durmalı |
| Hesap silme | Hesap yok. Cihazdaki tüm verileri silme var (`tests/e2e/data.spec.ts`) |
| Kullanım ve hata analitiği | Veri cihaz dışına çıkar; aydınlatma metni ve onay gerekir |

## MVP kabul kriterleri

| Kriter | Bugünkü durum |
|---|---|
| Analiz ortalama 5 sn veya daha az | **Doğrulanmadı.** Masaüstünde yaklaşık 1 sn; telefon daha yavaştır ve gerçek telefonda ölçülmedi. Uygulama her incelemenin süresini ekranda gösterir |
| Fotoğraftan kayda en fazla 3 etkileşim | Karşılanıyor: fotoğraf, öneri, kaydet (`tests/e2e/photo-flow.spec.ts`). Kameradaki çekim ve onay dokunuşları hariç |
| Yemek ve gram düzenlenebilir | Karşılanıyor |
| Belirsizlik açıkça gösterilir | Karşılanıyor: "tahmin" uyarısı, ölçülen doğruluk, eşik altında "tanınamadı" |
| En az 100 gerçek fotoğrafla test | Karşılanıyor: 61 yemekten 164 fotoğraf, ilk 3 öneride %78 (`docs/gorsel-model.md`) |
| Yapay zekâ hata verince manuel giriş | Karşılanıyor |
| Analiz başına maliyet ölçülür | Cihazda çalıştığı için servis ücreti yok. Bulut seçilirse ölçüm eklenmeli |
| iOS ve Android derlemesi, gerçek cihaz testi | **Karşılanmıyor.** Şu an PWA; iOS derlemesi macOS ister |

## Daha önce yapılmış, korunacak özellikler

- P1: su takibi, kilo geçmişi ve grafiği.
- P2: alerjen ve beslenme tercihine göre öneri filtresi.
- P3: cihazda, çevrimdışı çalışan yemek önerisi (deneysel, varsayılan kapalı).

## P1, P2, P3

Kapsam değişmedi. P0 tamamlanınca her madde bu dosyaya kanıtıyla birlikte işlenecek. Bulut
senkronizasyonu (P1) ile yapay zekâ asistanı (P2) da 5. bölümdeki karara bağlı.
