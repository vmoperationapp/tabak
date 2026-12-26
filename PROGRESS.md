# İlerleme

Son güncelleme: 2026-12-26, sürüm **1.4.0**.

**P0–P3'ün 55 görevi ve 11 ek doğrulama tek listede: [docs/kontrol-listesi.md](docs/kontrol-listesi.md).** Her satırda durum, yararlanılan repo, kod dosyaları,
test sonucu ve kalan eksik var. Bu dosyada ilk istek, MVP kabul kriterleri, test turu ve düzeltilen hatalar durur.

| Bölüm | Görev | ✅ | 🟡 | ❌ | ⛔ | 🔵 |
|---|---|---|---|---|---|---|
| P0: MVP | 29 | 21 | 2 | 0 | 1 | 5 |
| P1: İlk güncelleme | 10 | 4 | 3 | 0 | 0 | 3 |
| P2: Kullanıcı sadakati | 9 | 6 | 0 | 0 | 0 | 3 |
| P3: Teknolojik farklılaşma | 7 | 3 | 2 | 0 | 1 | 1 |
| **P0–P3 toplamı** | **55** | **34** | **7** | **0** | **2** | **12** |
| Ek doğrulamalar | 11 | 2 | 3 | 3 | 0 | 3 |

## Repo kaynakları hakkında

- **"Orijinal repo entegrasyon görev listesi" adında ayrı bir liste bulunamadı.** Bu konuşmada ve eski oturumlarda arandı.
  Eldeki repo listesi, ilk istekteki üç skill deposu ile P0–P3 planındaki "Referans" projeleridir. Başka bir liste varsa
  buraya eklenmeli.
- **Referans projeler ilk kez 1.2.0'da açıldı.** 1.0 ve 1.1 özellikleri onlara bakılmadan yazılmıştı; listede bu
  özelliklerin kaynağı "Yok, kendi kodumuz" diye geçer.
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
| GitHub Pages iş akışı ve ücretsiz yayın | ✅ Tamam | GitHub Actions | 1.1.0, 1.2.0 ve 1.3.0 aynı iş akışıyla yayınlandı; 1.4.0 da aynı iş akışıyla yayınlanır | Yok |
| Sürümlü yedek, doğrulamalı geri yükleme, tümünü silme | ✅ Tamam | Repo yok, kendi kodumuz; doğrulama `zod` | `backup.test.ts` (13), `data.spec.ts`: bozuk yedek kayıtlara dokunmadı | Yok |
| Bugün ekranı: hedef, alınan, kalan, makrolar | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts`, iki tarayıcıda | Yok |
| Profil, enerji ve makro hedefi, kaynaklar, elle hedef | ✅ Tamam | Mifflin–St Jeor, EFSA yayınları | `nutrition.test.ts` (17) | Hesap yaklaşıktır |
| 18 yaş altı, hamilelik vb. için otomatik zayıflama hedefi yok | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts`: iki güvenlik testi geçti | Yok |
| Türk mutfağı kataloğu, arama, ev ölçüleri, özel yemek | ✅ Tamam | Yaklaşık değerler; malzemeler USDA | `search.test.ts`, `portions.test.ts`; 144 yemek; 23'ü tariften yeniden hesaplandı, fark −%11 ile +%11; 21'i USDA'nın hazır yemek kaydıyla, ortanca fark %17 | Değerler yaklaşık; TürKomp ile karşılaştırılmadı |
| Fotoğraf + elle giriş, yağ/sos ekleri | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts`, iki tarayıcıda | Gerçek telefon kamerası denenmedi |
| Cihazda çalışan görsel model denemesi | ✅ Tamam | `transformers.js`, `Xenova/siglip`, `onnxruntime-web` | Uygulama içinde, önerilerde doğru yemek: Türk 94/105 (%90), ABD 56/59 (%95), dünya 155/163 (%95) | Telefonda süre ölçülmedi; özellik varsayılan kapalı |
| Kalan hedefe göre 2–3 öğün önerisi | ✅ Tamam | Repo yok, kendi kodumuz | `suggestions.test.ts` (12) | Yok |
| Su, hekim sınırı, şişkinlik notu | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts` | Yok |
| Kilo, grafik, 7 günlük ortalama | ✅ Tamam | Repo yok, kendi kodumuz | `weight.test.ts`, `tracking.spec.ts` | Yok |
| Tasarım, erişilebilirlik, boş/hata/çevrimdışı durumlar | ✅ Tamam | `frontend-design`, `web-design-guidelines` | 1.2.0'ın 12 yeni ekranı açık ve koyu temada ölçüldü: 0 bulgu | Ekran okuyucuyla gerçek cihazda denenmedi |
| Chromium ve WebKit testleri, README | ✅ Tamam | `webapp-testing`, Playwright | 96 tarayıcı testi geçti, 0 hata (Chromium ve WebKit) | Gerçek iPhone ve Android testi yapılmadı |

## MVP kabul kriterleri

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Analiz ortalama 5 sn veya daha az | 🟡 Kısmi | — | Fotoğraftan öneri, masaüstünde ortanca 1,5 sn; etiket okuma ortanca 5,3 sn. Testler aynı anda çalışırken | Telefonda ölçülmedi |
| Fotoğraftan kayda en fazla 3 etkileşim | ✅ Tamam | — | `photo-flow.spec.ts` | Çekim ve onay dokunuşları hariç |
| Yemek ve gram düzenlenebilir | ✅ Tamam | — | `photo-flow.spec.ts` | Yok |
| Belirsizlik açıkça gösterilir | ✅ Tamam | — | "Tahmin" uyarısı ve ölçülen doğruluk ekranda | Yok |
| En az 100 gerçek fotoğrafla test | ✅ Tamam | — | 327 tek yemekli fotoğraf (119 yemek), 28 çok yiyecekli fotoğraf ve 260 fotoğraflık bağımsız Türk yemeği seti | Yok |
| Yapay zekâ hata verince elle giriş | ✅ Tamam | — | `photo-flow.spec.ts` | Yok |
| Analiz başına maliyet ölçülür | ✅ Tamam | — | Cihazda çalışıyor: 0 | Bulut seçilirse yeniden ölçülmeli |
| iOS ve Android derlemesi, gerçek cihaz testi | ⬜ Başlanmadı | — | — | Mac, mağaza hesapları ve Android SDK lisans onayı ister |
| P0 bitmeden P2 ve P3'e geçilmez | 🟡 Kısmi | — | — | Son talimatınla bağımsız işler öne alındı; P0'da kalanlar yukarıda |

## Son test turu

2026-12-26, 1.4.0'ın son koduyla:

- Tür denetimi temiz; **birim testleri 275/275**.
- **Tarayıcı testleri: 96 geçti, 0 hata, 20 atlandı** (Chromium 50, WebKit 46). Atlananlar: elle açılan gerçek model ölçümleri (16) ve WebKit'te
  çalıştırılamayan kamera ile üç çevrimdışı testi.
- Gerçek modelle uygulama içi ölçüm: Chromium'da 327 tek yemekli fotoğraf ve dokunarak 80 yiyecek; iki tarayıcıda kendiliğinden ayırma, 88 yiyecek
  (`docs/tabak-analizi.md`). Etiket okuyucu değişmedi, son ölçümü 1.3.0'dan (`docs/etiket-okuma.md`).
- Hiçbiri gerçek telefonda yapılmadı.

## 1.4.0'da bulunup düzeltilen hatalar

- **Tercih kaydedilince form eski değerle açılabiliyordu**; oradan yeniden kaydetmek yeni tercihi silebilirdi. Alerjen tercihleri de aynı
  formdaydı. Hata yayındaki 1.3.0'da var. Profil ve su formları da korundu; tercih formunu `planning.spec.ts` sınıyor.
- **"Çevrimdışı kullanıma hazır" bildirimi "Geri al" düğmesini siliyordu.** Artık sırasını bekliyor; `offline.spec.ts` sınıyor. Hata 1.3.0'da var.
- Aramada "yumurta" yazınca Yumurtalı ekmek, "peynir" yazınca poğaça başta geliyordu; en yaygın hâli öne alındı.
- Leblebinin karbonhidratı lifi de içeriyordu (58 → 50 g).

## 1.3.0'da bulunup düzeltilen hatalar

- **Tabakta ikinci bir yiyeceğe dokununca önceki yerin önerileri bir an ekranda kalıyordu**; o anda dokunan yanlış yemeği ekleyebilirdi.
  Hata 1.2.0'da vardı; 1.3.0 ile düzeldi. `photo-flow.spec.ts` artık bunu sınıyor.
- Yayına çıkmadan düzelenler (yalnız yeni kodda vardı): iki ürünün değerlerini yan yana yazan pakette komşu ürünün enerjisi uyarısız
  alınabiliyordu; fotoğraf modeli silinince etiket okumanın da kullandığı ortak dosya siliniyordu.

## 1.2.0'da bulunup düzeltilen hatalar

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

