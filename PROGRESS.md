# İlerleme

Son güncelleme: 2026-12-26. Kapsam: ilk istek ve P0–P3 planının tamamı. Buradaki yeni işler **1.2.0** sürümündedir.

**Durumların anlamı.** Tamam: çalışıyor ve testi geçti. Kısmi: bir bölümü çalışıyor, eksiği satırında yazıyor.
Başarısız: denendi, ölçüm yetersiz çıktı, uygulamaya eklenmedi. Başlanmadı: ücret, hesap, lisans onayı veya senin kararın gerekiyor.

| Bölüm | Görev | ✅ Tamam | 🟡 Kısmi | ❌ Başarısız | ⬜ Başlanmadı |
|---|---|---|---|---|---|
| İlk istek | 16 | 16 | 0 | 0 | 0 |
| P0 | 29 | 21 | 4 | 0 | 4 |
| P1 | 10 | 4 | 4 | 0 | 2 |
| P2 | 9 | 6 | 1 | 0 | 2 |
| P3 | 7 | 2 | 2 | 2 | 1 |
| MVP kabul kriterleri | 9 | 6 | 2 | 0 | 1 |
| **P0–P3 toplamı** | **55** | **33** | **11** | **2** | **9** |

## Repo kaynakları hakkında

- **"Orijinal repo entegrasyon görev listesi" adında ayrı bir liste bulunamadı.** Bu konuşmada ve eski oturumlarda arandı.
  Eldeki repo listesi, ilk istekteki üç skill deposu ile P0–P3 planındaki "Referans" projeleridir. Başka bir liste varsa
  buraya eklenmeli.
- **Referans projeler ilk kez bu turda açıldı.** 1.0 ve 1.1 özellikleri onlara bakılmadan yazılmıştı; tabloda bu
  özelliklerin kaynağı "repo yok" diye geçer.
- Hiçbirinden kod kopyalanmadı; davranış ve fikir alındı.

| Proje | Lisans, incelenen sürüm | Alınan |
|---|---|---|
| [openCalory](https://github.com/NathanP278/openCalory) | MIT, 5aaeb0f2 | Yalnız kayıtlı günlerin ortalaması, CSV, pişmiş ağırlık, vitamin verisi oranı. Verisi ODbL olduğu için alınmadı |
| [Fud AI](https://github.com/apoorvdarshan/fud-ai) | MIT, v9.3.0 | Planlanan öğün yenene kadar sayılmaz, alerjen uyarısı, hatırlatıcı |
| [OpenMeal](https://github.com/maximilianromer/OpenMeal) | MIT, 97f906c6 | Hatırlatıcı ve yerel hata kaydı fikri. Fotoğraf analizi ücretli Gemini kullanıyor, alınmadı |
| [OpenNutriTracker](https://github.com/simonoppowa/OpenNutriTracker) | GPL-3.0, 5048a9b5 | Yalnız davranışı incelendi; lisansı nedeniyle kod alınamaz |
| SnapCal | — | Bulunan [Snapcal](https://github.com/Shrinidhi253/Snapcal) bir ders takvimi uygulaması. Hangi SnapCal'ın kastedildiği belirsiz |

## İlk istek

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| 3 skill (frontend-design, web-design-guidelines, webapp-testing) | ✅ Tamam | `anthropics/skills` e4bb5d96, `vercel-labs/agent-skills` 5a37a632 | Arayüz denetimi: `docs/denetim-arayuz.md`; sürümler: `.claude/skills/SOURCES.md` | Yok |
| Kurulabilir PWA, çevrimdışı çalışma | ✅ Tamam | `vite-plugin-pwa` (kütüphane) | `offline.spec.ts` Chromium'da geçti | WebKit'te çevrimdışı test yapılamıyor; gerçek telefona kurulum denenmedi |
| Kayıtlar yalnız cihazda (IndexedDB) | ✅ Tamam | `Dexie` (kütüphane) | `migration.test.ts`: canlıdaki sürüm 2 verisi sürüm 3'e kayıpsız geçti | Yok |
| GitHub Pages iş akışı ve ücretsiz yayın | ✅ Tamam | GitHub Actions | 1.1.0 çalışması 51810787488 başarılı; 1.2.0 aynı iş akışıyla yayınlanır | Yok |
| Sürümlü yedek, doğrulamalı geri yükleme, tümünü silme | ✅ Tamam | Repo yok, kendi kodumuz; doğrulama `zod` | `backup.test.ts` (13), `data.spec.ts`: bozuk yedek kayıtlara dokunmadı | Yok |
| Bugün ekranı: hedef, alınan, kalan, makrolar | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts`, iki tarayıcıda | Yok |
| Profil, enerji ve makro hedefi, kaynaklar, elle hedef | ✅ Tamam | Mifflin–St Jeor, EFSA yayınları | `nutrition.test.ts` (17) | Hesap yaklaşıktır |
| 18 yaş altı, hamilelik vb. için otomatik zayıflama hedefi yok | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts`: iki güvenlik testi geçti | Yok |
| Türk mutfağı kataloğu, arama, ev ölçüleri, özel yemek | ✅ Tamam | Yaklaşık değerler; malzemeler USDA | `search.test.ts`, `portions.test.ts`; 23 yemek tariften yeniden hesaplandı, fark −%11 ile +%11 | TürKomp ile karşılaştırılmadı |
| Fotoğraf + elle giriş, yağ/sos ekleri | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts`, iki tarayıcıda | Gerçek telefon kamerası denenmedi |
| Cihazda çalışan görsel model denemesi | ✅ Tamam | `transformers.js`, `Xenova/siglip`, `onnxruntime-web` | 164 gerçek fotoğraf, uygulama içinde: ilk 3'te %91, ilk sırada %76 | Telefonda süre ölçülmedi; özellik varsayılan kapalı |
| Kalan hedefe göre 2–3 öğün önerisi | ✅ Tamam | Repo yok, kendi kodumuz | `suggestions.test.ts` (12) | Yok |
| Su, hekim sınırı, şişkinlik notu | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts` | Yok |
| Kilo, grafik, 7 günlük ortalama | ✅ Tamam | Repo yok, kendi kodumuz | `weight.test.ts`, `tracking.spec.ts` | Yok |
| Tasarım, erişilebilirlik, boş/hata/çevrimdışı durumlar | ✅ Tamam | `frontend-design`, `web-design-guidelines` | Yeni 12 ekran, açık ve koyu temada ölçüldü: 0 bulgu | Ekran okuyucuyla gerçek cihazda denenmedi |
| Chromium ve WebKit testleri, README | ✅ Tamam | `webapp-testing`, Playwright | 86 tarayıcı testi geçti, 0 hata (Chromium ve WebKit) | Gerçek iPhone ve Android testi yapılmadı |

## P0: MVP

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| **1. Yemek analizi** | | | | |
| Kamera ve galeriden fotoğraf | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts` | Gerçek telefonda denenmedi |
| Tabaktaki yiyecekleri ayrı ayrı tanıma | 🟡 Kısmi | Kendi kodumuz; `Xenova/siglip` | 24 tabaktaki 80 yiyecek, uygulama içinde: dokunarak ilk 3'te 64 (%80), bütün fotoğrafla 24. `photo-flow.spec.ts` geçti | Kendiliğinden ayırmıyor; yiyeceğe dokunmak gerekiyor |
| Porsiyon ve gramaj tahmini | 🟡 Kısmi | Tipik porsiyon verisi kendimizin; deneme: Nutrition5k (CC BY 4.0) | `photo-flow.spec.ts`; Nutrition5k'te fotoğraftan tahmin hatası 40 g, tipik porsiyonun hatası 76 g (`docs/nutrition5k.md`) | Uygulamada fotoğraftan gram tahmini yok: Türk yemeği ve telefon fotoğrafıyla ölçülmedi. Tipik porsiyon gelir, kullanıcı düzeltir |
| Kalori ve makro hesabı | ✅ Tamam | Repo yok, kendi kodumuz | `portions.test.ts` (15) | Yok |
| Sonucu elle düzenleme | ✅ Tamam | Repo yok, kendi kodumuz | `photo-flow.spec.ts`, `core.spec.ts` | Yok |
| Kullanıcı onayıyla kaydetme | ✅ Tamam | Repo yok, kendi kodumuz | `photo-flow.spec.ts`: hiçbir yemek kendiliğinden eklenmiyor | Yok |
| **2. Besin veri tabanı** | | | | |
| USDA | ✅ Tamam | USDA FNDDS 2024-10-31 (kamu malı) | `foodsources.test.ts` (18), `foodsources.spec.ts` | 88 yaygın yemek gömülü; canlı USDA araması yok (API anahtarı ister) |
| Open Food Facts | ✅ Tamam | Open Food Facts API (ODbL) | `foodsources.spec.ts`; canlı sitede gerçek ürün bulundu | Yok |
| Elle arama ve ekleme | ✅ Tamam | Repo yok, kendi kodumuz | `search.test.ts`, `core.spec.ts` | Yok |
| Barkod okuyucu | ✅ Tamam | `zxing-wasm`, `barcode-detector` | Chromium'da sahte kamerayla gerçek EAN-13 okundu | Gerçek telefon kamerasıyla denenmedi |
| Türkiye ve ABD yemekleri | ✅ Tamam | Kendi kataloğumuz + USDA | `i18n.test.ts`, `search.test.ts` | Türk yemekleri TürKomp ile karşılaştırılmadı |
| **3. Günlük takip** | | | | |
| Dört öğün | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts` | Yok |
| Kalori ve makro özeti | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts` | Yok |
| Öğün geçmişi | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts` | Yok |
| Takvim | ✅ Tamam | Repo yok, kendi kodumuz | `calendar-theme.spec.ts` | Yok |
| Düzenleme ve silme | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts` | Yok |
| Favoriler | ✅ Tamam | Repo yok, kendi kodumuz | `foodsources.spec.ts` | Yok |
| **4. Kullanıcı deneyimi** | | | | |
| Kısa başlangıç | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts`: üç adım | Yok |
| Profil ve beslenme tercihleri | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts` | Tercih olarak vejetaryen ve alerjenler var; vegan ayrı seçenek değil |
| Özgün mobil arayüz | ✅ Tamam | `frontend-design` skill'i | `docs/denetim-arayuz.md` | Yok |
| Türkçe ve İngilizce | ✅ Tamam | Repo yok, kendi kodumuz | `i18n.test.ts` (11), `language.spec.ts`: eksik çeviri 0 | Ölçüler iki dilde de metrik |
| Açık ve koyu tema | ✅ Tamam | Repo yok, kendi kodumuz | `calendar-theme.spec.ts` | Yok |
| Hata ve yükleme durumları | ✅ Tamam | Fikir: Fud AI, OpenMeal (yerel hata kaydı) | `data.spec.ts`, `planning.spec.ts` | Yok |
| **5. Ticari altyapı** | | | | |
| Ücretsiz ve premium üyelik | ⬜ Başlanmadı | — | — | Hesap ve sunucu ister; kararını bekliyor |
| Ücretsiz tarama limiti | ⬜ Başlanmadı | — | — | Güvenilir limit sunucu ister; kararını bekliyor |
| App Store ve Google Play aboneliği | ⬜ Başlanmadı | — | — | Ücretli geliştirici hesapları ister |
| API anahtarı yönetimi | ⬜ Başlanmadı | — | Uygulamada anahtar yok | Yalnız bulut yapay zekâsı seçilirse gerekir |
| Veri gizliliği ve hesap silme | 🟡 Kısmi | Repo yok, kendi kodumuz | `data.spec.ts`: tüm verileri silme geçti | Hesap olmadığı için hesap silme yok |
| Kullanım ve hata analitiği | 🟡 Kısmi | Fikir: Fud AI, OpenMeal | `planning.spec.ts`: hata kaydı cihazda tutuluyor | Dışarıya hiçbir şey gönderilmiyor; kullanım analitiği yok, kararını bekliyor |

## P1

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Sesle yemek ekleme | 🟡 Kısmi | Fikir: Fud AI | `textparse.test.ts` (15), `planning.spec.ts`; mikrofonla gerçek konuşma denenmedi | Cihaz içi tanıma olmayan tarayıcıda klavye mikrofonu kullanılır |
| Besin etiketi okuma | 🟡 Kısmi | `tesseract.js` ve Türkçe dil verisi (Apache-2.0) | 25 gerçek paket fotoğrafının 5'inde dört ana değer de doğru (WebKit 4); uyarısız yanlış yok. `labelParser.test.ts` (22), `label.spec.ts` | Başarısı düşük: deneysel ve varsayılan kapalı. Telefonda denenmedi |
| Su takibi | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts` | Yok |
| Kilo geçmişi | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts` | Yok |
| Haftalık ve aylık raporlar | ✅ Tamam | Fikir: openCalory (yalnız kayıtlı günlerin ortalaması, CSV) | `report.test.ts` (8), `planning.spec.ts` | Yok |
| Öğün hatırlatıcıları | 🟡 Kısmi | Fikir: Fud AI, OpenMeal | `portability.test.ts`, `planning.spec.ts`: takvim dosyası üretildi | Bildirimi telefonun takvimi verir; gerçek telefonda denenmedi. Uygulama bildirimi sunucu ister |
| Apple Health | 🟡 Kısmi | Apple Sağlık dışa aktarma biçimi | `portability.test.ts`: sentetik dosyadan kilo okundu | Yalnız kilo, yalnız dosyadan. Doğrudan bağlantı iOS uygulaması ister |
| Google Health Connect | ⬜ Başlanmadı | OpenMeal incelendi | — | Android uygulaması ve SDK lisans onayı ister |
| Kişisel tarifler | ✅ Tamam | Fikir: openCalory (pişmiş ağırlık) | `recipes.test.ts` (36), `planning.spec.ts` | Yok |
| Bulut senkronizasyonu | ⬜ Başlanmadı | — | Yerine parolalı yedek: `planning.spec.ts`, yanlış parola kayıtlara dokunmadı | Eşitleme için sunucu ve hesap gerekir; kararını bekliyor |

## P2

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Yapay zekâ beslenme asistanı | ⬜ Başlanmadı | — | — | Bulut modeli veya büyük cihaz modeli ister; kararını bekliyor |
| Haftalık öğün planlama | ✅ Tamam | Fikir: Fud AI (planlanan yenmiş sayılmaz) | `recipes.test.ts`, `planning.spec.ts` | Yok |
| Tarif önerileri | ✅ Tamam | Kendi 23 tarifimiz; malzeme değerleri USDA | `recipes.test.ts`: tarif ile katalog farkı −%11 ile +%11 | Tarifler mutfakta denenmedi |
| Alışveriş listesi | ✅ Tamam | Repo yok, kendi kodumuz | `recipes.test.ts`, `planning.spec.ts` | Yok |
| Vitamin ve mineral takibi | ✅ Tamam | USDA SR Legacy ve FNDDS; fikir: openCalory (veri oranı) | `recipes.test.ts`, `report.test.ts` | 80 katalog yemeğinin 23'ünde veri yok; 0 sayılmaz, "Veri" oranında görünür |
| Gelişmiş beslenme raporları | ✅ Tamam | Fikir: openCalory | `report.test.ts`, `planning.spec.ts` | Yok |
| Ana ekran widget'ları | 🟡 Kısmi | Web uygulaması kısayolları | Derleme çıktısında 4 kısayol var; telefonda denenmedi | Simgeye uzun basınca açılan kısayollar (Android). Gerçek widget yerel uygulama ister |
| Giyilebilir cihazlar | ⬜ Başlanmadı | — | — | Yerel uygulama ister |
| Alerjen ve tercih filtresi | ✅ Tamam | Fikir: Fud AI | `recipes.test.ts`, `planning.spec.ts` | Alerjen bilgisi olmayan yemek gizlenmez, işaretlenir |

## P3

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Cihazda çevrimdışı yapay zekâ | ✅ Tamam | `transformers.js`, `Xenova/siglip` | 164 fotoğraf: ilk 3'te %91 | Deneysel, varsayılan kapalı; telefonda süre ölçülmedi |
| Kendi yemek tanıma modelimiz | 🟡 Kısmi | `Xenova/siglip` + 623 Wikimedia Commons fotoğrafı | Uygulama içinde 164 fotoğraf: ilk 3'te %78 → %91, ilk sırada %61 → %76 | Yalnız son sınıflandırma katmanı bizim eğitimimiz. Ağırlıkların lisans durumu hukuken incelenmedi |
| Görüntü segmentasyonu | ❌ Başarısız | `SlimSAM` denendi | 80 yiyecekte düz kare kırpmadan iyi çıkmadı; masaüstünde 10,3 sn | Eklenmedi; yerine dokunarak tanıma kondu |
| Derinlik destekli porsiyon tahmini | ❌ Başarısız | Depth Anything V2 S, Nutrition5k (CC BY 4.0) | 250 tabak: tahmini derinlik gram hatasını yalnız 3,7 g azalttı; tabak ipucu silinince fark kayboldu | Yaklaşık 200 MB ek indirmeye değmedi, eklenmedi. Telefonun derinlik algılayıcısına web uygulaması erişemez |
| Birden çok yapay zekâ sağlayıcısı | ⬜ Başlanmadı | — | Maliyet karşılaştırması: `docs/karar-ticari.md` | Ücretli API ister; kararını bekliyor |
| Nutrition5k karşılaştırması | ✅ Tamam | Nutrition5k (Google Research, CC BY 4.0) | 250 test tabağında 7 yöntem ve 3 taban karşılaştırıldı: `docs/nutrition5k.md` | Resmî test bölmesinin 507 tabağından 250'si ölçüldü; uygulamadaki 4-bit modelle ölçülmedi |
| Türk ve dünya mutfağında doğruluk | 🟡 Kısmi | Wikimedia Commons fotoğrafları | İlk 3'te: Türk 93/105 (%89), ABD 56/59 (%95) | Başka dünya mutfakları ölçülmedi |

## MVP kabul kriterleri

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Analiz ortalama 5 sn veya daha az | 🟡 Kısmi | — | Masaüstünde ortanca 1,6 sn (Chromium) ve 1,8 sn (WebKit), testler aynı anda çalışırken | Telefonda ölçülmedi |
| Fotoğraftan kayda en fazla 3 etkileşim | ✅ Tamam | — | `photo-flow.spec.ts` | Çekim ve onay dokunuşları hariç |
| Yemek ve gram düzenlenebilir | ✅ Tamam | — | `photo-flow.spec.ts` | Yok |
| Belirsizlik açıkça gösterilir | ✅ Tamam | — | "Tahmin" uyarısı ve ölçülen doğruluk ekranda | Yok |
| En az 100 gerçek fotoğrafla test | ✅ Tamam | — | 164 fotoğraf, 61 yemek | Yok |
| Yapay zekâ hata verince elle giriş | ✅ Tamam | — | `photo-flow.spec.ts` | Yok |
| Analiz başına maliyet ölçülür | ✅ Tamam | — | Cihazda çalışıyor: 0 | Bulut seçilirse yeniden ölçülmeli |
| iOS ve Android derlemesi, gerçek cihaz testi | ⬜ Başlanmadı | — | — | Mac, mağaza hesapları ve Android SDK lisans onayı ister |
| P0 bitmeden P2 ve P3'e geçilmez | 🟡 Kısmi | — | — | Son talimatınla bağımsız işler öne alındı; P0'da kalanlar yukarıda |

## Son test turu

2026-12-25, son kodla:

- Tür denetimi temiz; **birim testleri 230/230**.
- **Tarayıcı testleri: 86 geçti, 0 hata, 14 atlandı.** Atlananlar: elle açılan gerçek model ölçümleri (12, ayrıca koşuldu) ve WebKit'te
  çalıştırılamayan kamera ile çevrimdışı testleri.
- Gerçek modelle uygulama içi ölçüm, iki tarayıcıda: 164 fotoğraf ve 80 yiyecek (`docs/kendi-model.md`).
- Hiçbiri gerçek telefonda yapılmadı.

## Bu turda bulunup düzeltilen hatalar

- **Ezogelin çorbasında süt alerjeni işaretli değildi.** Çorba çoğu tarifte tereyağıyla yapılır. Hata 1.1.0'da vardı;
  1.2.0 ile düzeldi.
- "Yazarak veya söyleyerek" açılınca bazı tarayıcılarda sekme çöküyordu; konuşma desteği artık yalnız düğmeye basınca sorgulanıyor.
- Tarif formuna malzeme ekleyince yazılanlar siliniyordu.
- Yedek ekranı geç yüklenen sayılar yüzünden kayıyor, dokunuş düğmeyi kaçırıyordu.
- Yedek inince sayfa yeniden kayıyor, "Tüm kişisel kayıtları sil" düğmesi yerinden oynuyordu.
- "Çevrimdışı kullanıma hazır" bildirimi düğmenin üstüne gelip dokunuşu yutuyordu; ilk kurulumda "Devam" boşa gidebiliyordu.
- Profil adımı değişince gecikmeli kayma, hızlı dokunuşu boşa düşürüyordu.

## Karar bekleyenler

| Konu | Gereken |
|---|---|
| Bulut yapay zekâsı, asistan, çoklu sağlayıcı | Ücretli API ve verinin cihazdan çıkması; seçenekler `docs/karar-ticari.md` |
| Üyelik, abonelik, analitik, bulut eşitleme | Sunucu, hesap ve gizlilik metinleri |
| Android uygulaması, Health Connect, widget | Android SDK lisanslarının kabulü; mağaza için ücretli hesap |
| iOS uygulaması, doğrudan Apple Health | Mac ve ücretli Apple geliştirici hesabı |
| Gerçek telefon testi | Kamera, barkod, etiket okuma, hatırlatıcı ve inceleme süresi |

