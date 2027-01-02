# İlerleme

Son güncelleme: 2027-01-02, sürüm **1.11.1** (fotoğrafı internette, ücretsiz inceleme; fotoğraf ekranında sorulur).

**P0–P3'ün 55 görevi ve 11 ek doğrulama tek listede: [docs/kontrol-listesi.md](docs/kontrol-listesi.md).** Her satırda durum, yararlanılan repo, kod dosyaları,
test sonucu ve kalan eksik var. Bu dosyada ilk istek, MVP kabul kriterleri, test turu ve düzeltilen hatalar durur.

| Bölüm | Görev | ✅ | 🟡 | ❌ | ⛔ | 🔵 |
|---|---|---|---|---|---|---|
| P0: MVP | 29 | 21 | 2 | 0 | 1 | 5 |
| P1: İlk güncelleme | 10 | 4 | 4 | 0 | 0 | 2 |
| P2: Kullanıcı sadakati | 9 | 6 | 0 | 1 | 0 | 2 |
| P3: Teknolojik farklılaşma | 7 | 3 | 2 | 0 | 1 | 1 |
| **P0–P3 toplamı** | **55** | **34** | **8** | **1** | **2** | **10** |
| Ek doğrulamalar | 11 | 2 | 6 | 3 | 0 | 0 |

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
| GitHub Pages iş akışı ve ücretsiz yayın | ✅ Tamam | GitHub Actions | 1.1.0–1.7.0 aynı iş akışıyla yayınlandı | Yok |
| Sürümlü yedek, doğrulamalı geri yükleme, tümünü silme | ✅ Tamam | Repo yok, kendi kodumuz; doğrulama `zod` | `backup.test.ts` (13), `data.spec.ts`: bozuk yedek kayıtlara dokunmadı | Yok |
| Bugün ekranı: hedef, alınan, kalan, makrolar | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts`, iki tarayıcıda | Yok |
| Profil, enerji ve makro hedefi, kaynaklar, elle hedef | ✅ Tamam | Mifflin–St Jeor, EFSA yayınları | `nutrition.test.ts` (17) | Hesap yaklaşıktır |
| 18 yaş altı, hamilelik vb. için otomatik zayıflama hedefi yok | ✅ Tamam | Repo yok, kendi kodumuz | `core.spec.ts`: iki güvenlik testi geçti | Yok |
| Türk mutfağı kataloğu, arama, ev ölçüleri, özel yemek | ✅ Tamam | Yaklaşık değerler; malzemeler USDA | `search.test.ts`, `portions.test.ts`; 144 yemek; 23'ü tariften yeniden hesaplandı, fark −%11 ile +%11; 21'i USDA'nın hazır yemek kaydıyla, ortanca fark %16; 73 yemek ve malzeme Almanya ve İngiltere tablolarıyla, ortanca %10 | Değerler yaklaşık; TürKomp ile karşılaştırılmadı |
| Fotoğraf + elle giriş, yağ/sos ekleri | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts`, iki tarayıcıda | Gerçek telefon kamerası denenmedi |
| Cihazda çalışan görsel model denemesi | ✅ Tamam | `onnx-community/siglip2-base-patch16-224-ONNX`, `onnxruntime-web` | Uygulama içinde, önerilerde doğru yemek: Türk 102/105 (%97), ABD 59/59, dünya 159/163 (%98) | Telefonda süre ölçülmedi; özellik varsayılan kapalı |
| Kalan hedefe göre 2–3 öğün önerisi | ✅ Tamam | Repo yok, kendi kodumuz | `suggestions.test.ts` (12) | Yok |
| Su, hekim sınırı, şişkinlik notu | ✅ Tamam | Repo yok, kendi kodumuz | `tracking.spec.ts` | Yok |
| Kilo, grafik, 7 günlük ortalama | ✅ Tamam | Repo yok, kendi kodumuz | `weight.test.ts`, `tracking.spec.ts` | Yok |
| Tasarım, erişilebilirlik, boş/hata/çevrimdışı durumlar | ✅ Tamam | `frontend-design`, `web-design-guidelines` | 1.2.0'ın 12 yeni ekranı açık ve koyu temada ölçüldü: 0 bulgu | Ekran okuyucuyla gerçek cihazda denenmedi |
| Chromium ve WebKit testleri, README | ✅ Tamam | `webapp-testing`, Playwright | 110 tarayıcı testi geçti, 0 hata (Chromium ve WebKit) | Gerçek iPhone ve Android testi yapılmadı |

## MVP kabul kriterleri

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Analiz ortalama 5 sn veya daha az | 🟡 Kısmi | — | Fotoğraftan öneri, masaüstünde ortanca 1,4 sn, Android öykünücüsünde 7–10 sn; etiket okuma ortanca 5,3 sn | Telefonda ölçülmedi |
| Fotoğraftan kayda en fazla 3 etkileşim | ✅ Tamam | — | `photo-flow.spec.ts` | Çekim ve onay dokunuşları hariç |
| Yemek ve gram düzenlenebilir | ✅ Tamam | — | `photo-flow.spec.ts` | Yok |
| Belirsizlik açıkça gösterilir | ✅ Tamam | — | Tahmini miktarda kalori aralığı, emin olunmayan yiyecekte soru, ölçülen doğruluk ekranda | Yok |
| En az 100 gerçek fotoğrafla test | ✅ Tamam | — | 471 tek yemekli fotoğraf, 134 çok yiyecekli fotoğraf (82'si bilerek zor) ve 440 fotoğraflık bağımsız Türk yemeği seti | Yok |
| Yapay zekâ hata verince elle giriş | ✅ Tamam | — | `photo-flow.spec.ts` | Yok |
| Analiz başına maliyet ölçülür | ✅ Tamam | — | Cihazda çalışıyor: 0 | Bulut seçilirse yeniden ölçülmeli; test hazır (`docs/multimodal-karsilastirma.md`) |
| iOS ve Android derlemesi, gerçek cihaz testi | 🟡 Kısmi | `ionic-team/capacitor` (MIT) | İkisi de GitHub'da derleniyor; Android öykünücüsünde 11/11 deneme, iPhone simülatöründe temel akış geçti (`docs/native.md`) | Gerçek telefon testi; mağaza için Apple ve Google hesapları |
| P0 bitmeden P2 ve P3'e geçilmez | 🟡 Kısmi | — | — | Son talimatınla bağımsız işler öne alındı; P0'da kalanlar yukarıda |

## 1.11.0 (2027-01-02): gerçek tepside görülen iki hata

- Çorbanın ya da içeceğin üstünde görünen parça (biber, nane, limon) artık ayrı yemek diye sorulmuyor; domuzlu yemek fotoğraf seçeneklerine yalnız en olası adsa giriyor.
  Ölçüm: 187 fotoğrafta kaybolan gerçek yiyecek yok, tanıma oranı değişmedi (`docs/tabak-analizi.md`). 🟡 Kullanıcının kendi fotoğrafında denenmedi.

## 1.11.0 (2027-01-02): fotoğrafı internette, ücretsiz inceleme

İstek: "bu işi ücretsiz halletmemiz için bi yol bulman lazım yada baska bir fikir". Ayrıntı: `docs/hibrit-mimari.md`, ölçüm: `docs/ai-test-modu.md`.

| Ne | Durum | Kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Fotoğraf incelemenin yeni istemi | 🟡 Yayında değil | Kendi kodumuz (`server/names.mjs`) | Aynı 36 sofrada 127 yiyeceğin 114'ü doğru, eskisi 115; yeni 67 fotoğrafta ana malzeme 63'e 63. Fotoğraf başına 55 yerine 32 birim | İsabet artmadı; soslu tavukta hata sürüyor, "levrek" hatası yeniden üretilemedi |
| Ücretsiz büyük model | ✅ | Cloudflare Workers AI, Gemma 4 26B ([lisans](https://ai.google.dev/gemma/docs/gemma_4_license)) | Aynı 42 Türk sofrası, 166 yiyecek: 141 doğru, 16 yanlış, 3,4 sn. Telefondaki model 92 doğru, 6 yanlış; ChatGPT 156 doğru, 16 yanlış | Günde 180–220 fotoğraf, herkes için ortak |
| Kalori | 🟡 | Modelin gramı × kendi besin değerlerimiz | 48 tartılı tabakta ortalama hata 92 kcal (telefondaki model 193, hep aynı tahmin 141) | Tartılı Türk yemeği yok; son istemle yeniden ölçülmedi |
| Uç ve uygulama ekranı | 🟡 1.11.0 ile yayında | Kendi kodumuz | `cloudphoto.test.ts`, `cloud-photo.spec.ts`; gerçek Cloudflare çalışma ortamında bu bilgisayarda üç fotoğraf; bağımsız denetimin 7 bulgusu düzeltildi. Birim 1.580/1.580; tarayıcı 197 + 194 geçti, yoğun bilgisayarda süresi dolan 3 deneme tek başına geçti | Canlıda üç fotoğraf 3–6 saniyede yanıtlandı, lokanta sofrasında iki ad yanlıştı (`docs/hibrit-mimari.md`). Telefon uygulamasında fotoğrafla denenmedi |

1.11.1 (aynı gün): kullanıcı 1.11.0'da fotoğraf ekledi, öneriyi görmedi, sonuç yine telefondaki modelden geldi. Artık ilk fotoğrafta bir kez sorulur, sonucu hangisinin verdiği yazar
(`docs/hibrit-mimari.md`). iPhone'da üst üste binen tarih ve saat kutuları düzeltildi. Birim 1.580; tarayıcı 202 + 198, hata 0. 🟡 Kullanıcının kendi fotoğrafında sonuç bilinmiyor.

## Son istek (2027-01-02): bütün özelliklerin denetimi (1.10.0, 2 Ocak'ta yayınlandı)

İki ajan: biri uygulamayı yapay kayıtlarla bir kişi gibi kullandı ve hataları yazdı, öteki düzeltti; yönetici oturum görev dağıttı, kodu ve testleri denetledi, eksik işi geri gönderdi. Yedi tur.
Özellik özellik sonuç: `docs/ozellik-denetimi.md`. Dışarıdan kod alınmadı; eklenen yiyecekler USDA FoodData Central'dan (kamu malı).

| Alan | Durum | Ne değişti | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| 71 özelliğin denenmesi | 🟡 Kısmi | 61 hata bulundu; 59'u düzeltildi, ikisi (N-17, N-31) bilerek bırakıldı | İlk turda 50 çalışıyor, 17 kısmen, 2 hatalı; şimdi 69'u çalışıyor | Söyleyerek ekleme ve okunabilen içecek etiketi denenemedi. Gerçek telefonda denenmedi |
| Alerjen ve domuz uyarıları | ✅ Tamam | Bilinen her çelişki yazılır, biri ötekini gizlemez (`warnings`, `foodFit.ts`); plan, tarif ve önceki öğünler de uyarır; USDA listesinde eksik et, balık ve domuz işaretleri | 50.736 birleşim birim testinde, 200.000 rastgele profil ve yemekte gizlenen çelişki 0; altı kişi ve beş yemekle ekranda iki motorda 330'ar bakış, eksik 0 | USDA'da malzemesi yazılmamış yemek "yazılmamış" der |
| Yazarak ekleme | 🟡 Kısmi | Adet, ölçü, olumsuzluk, günlük sözcükler; kararsız kalınca sessizce eklenmez | Kimsenin görmediği 52 cümle: tam doğru 15 (1.9.0) → **47**, uyarmadan yanlış 33 → **5** | Kural tabanlı; görmediği bir söyleyişte yanılabilir |
| Yiyecek kapsamı | ✅ Tamam | 50 USDA yiyeceği (salam, turşu, mısır…), 12 malzeme öğün listesine açıldı | 578 yaygın ad: doğru 257 → **343**, sessiz yanlış 36 → 2 (ilk sayı bu gecenin ikinci turundan) | 202 USDA yiyeceğinin fotoğrafı yok |
| Veri kaybı | ✅ Tamam | Çift dokunma iki kayıt silmiyor; plan aktarımı tarif malzemelerini silmiyor; yarım kalan her form soruyor | Kilo, su, alışveriş ve öğün kaleminde 0, 120 ve 250 ms arayla iki motorda; 1.500 rastgele alışveriş sırası | Kayan listede çok hızlı ikinci dokunuş sayılmaz |
| Taşıma ve yedek | ✅ Tamam | Silinen tarif geri gelmiyor (bu sürümde getirdiğimiz bir hataydı); yedek hatırlatıcıları ve süzgeci de taşıyor | 1.9.0'dan gerçek kayıtla (sentetik) iki yönde | — |
| Bildirim ve açılış | ✅ Tamam | Bildirime dokunmak altındaki görünmeyen düğmeyi çalıştırmıyor; açılış dosyası inmezse boş sayfa yerine açıklama ve düğme | `duzeltme-tur7.spec.ts`, `duzeltme-altyapi.spec.ts`: düzeltmeden önce düştü, sonra geçti | Kurulu uygulama güncellenirken kopan bağlantı denenmedi |
| Büyük yazı | ✅ Tamam | %200 yazıda 30 ekran yana taşmıyor | İki motorda 300 ölçüm. Önceki test ekran yüklenmeden ölçtüğü için altı ekranı kaçırıyordu; test de düzeltildi | Gerçek telefonun yazı ayarıyla denenmedi |

Yayından önceki tam koşu (2 Ocak): birim testi 1.569/1.569; tarayıcı testi Chromium 194, WebKit 190 geçti, düşen yok (13 ve 17 atlandı). Ondan önceki koşuda düşen iki testin sorunu testteydi: biri bildirimin eski kuralını bekliyordu
(artık dokununca kapanıyor, N-27), öteki yoğun bilgisayarda ikinci dokunuşu 400 ms'den geç yapıyordu; yeni hâli korumasız derlemede 6/6 düşüyor. iPhone motorundaki taşıma testinde Playwright ara sıra çöküyor; nedeni bulunamadı
(`docs/ozellik-denetimi.md`).

Yayından sonra canlıda:

- **Güncelleme:** Yayından önce iki adreste 1.9.0'a sentetik kayıt kondu (99 öğün, 135 su, 20 kilo, 1 fotoğraf). Yeni sürüm soruldu, uygulandı; hiçbir kayıt değişmedi.
- **Taşıma:** iki gerçek adres arasında 265 kayıt aynen geçti, eskisi durdu. İlk denemede örnek gün notu geçersiz biçimdeydi (`scripts/ornek-veri.mjs`); uygulama taşımayı durdurup bozuk kaydı adıyla söyledi.
- **Fotoğraf modeli:** canlıdan 46 saniyede indi, öneri verdi; başka sunucuya istek gitmedi.
- **Bütün testler** (ziftbase.com/yemilo): Chromium 193, WebKit 191 geçti, dördü düştü. Aynı anda model indiği için sayfa 45 saniyede yüklenememişti; dördü hat boşken 40/40 geçti.
- 1.9.0'ın istediği `tabak-ayir-1.onnx` silinmişti; güncellemeyen kişi modeli indiremezdi. Yayından önce geri kondu.

## Önceki istek (2027-01-01): Dot'tan devralma, Türk yemeklerini tanıma (1.10.0)

Devir klasörüne (Mac'teki KIOXIA SSD) bu bilgisayardan **ulaşılamadı**: Mac ağda kapalı görünüyor, disk burada takılı değil. Devir notu, araştırma raporu ve patch dosyaları **okunmadı**;
iş, depodaki 29–31 Aralık değişiklikleri (PR 1–6) ve burada yapılan ölçümlerle sürdü. Ağır dosyalar (28 GB) bu yüzden SSD'de değil, bu bilgisayarda.

| Görev | Durum | Ne değişti | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Eksik Türk yemekleri | 🟡 Kısmi | Zeytinyağlı enginar ve İzmir köfte eklendi (katalog 160, tanınan 274). Kaynak: TurkishFoods-25, Wikimedia Commons | 88 sınama fotoğrafında 0 → 81 ilk sırada, 88'i ilk dörtte | "Eksik dört etiket"ten börek ve kebap tek yemek değil; var olan etiketlere eşlendi (124 → 142 / 161). Enginarın serbest fotoğrafı yok |
| Tek yemek tanıma | ✅ Tamam | Etiketler iki kaynakla birlikte eğitildi (`joint-train.py`, `tabak-labels-4`) | TurkishFoods-25: 712 (1.9.0) ve 795 (30 Aralık) → **846 / 898**; eski Türk, ABD ve dünya setlerinde gerileme yok | Sınama, eğitimle aynı kaynaktan |
| Çoklu yemek, gereksiz soru | 🟡 Kısmi | Adı ayırıcı ve yakın plan birlikte veriyor (`nameParts`) | Taze 42 Türk tabağında 166 yiyecek: yazılan doğru ad 62 → **78**, yanlış 14 → **9**, soru 129 → **96**, ekranda 134 → 134. Uygulamanın içinde 75 doğru, 6 yanlış, 101 soru. Dört setin toplamı (491): 226 → 258, 52 → 42, 414 → 333 | Daha çok yiyecek bulunmuyor; kazanç doğru yazmak ve az sormak |
| Türk sofralarıyla yeniden eğitim | 🟡 Kısmi | Commons'tan 330 özgür lisanslı Türk sofrası elle işaretlendi (1.303 kutu, 89 yemek), ayırıcı yeniden eğitildi (`tabak-ayir-2`, `scripts/ml/ayir/sofra.py`, `egit3.py`). Maskeler: Segment Anything (Apache-2.0), yalnız eğitimde | Bağımsız 39 sofra, 132 yiyecek: sormadan doğru 50 → **64**, yanlış 5 → 6, ekranda 98 → **109**, soru 86 → 91. Beş setin toplamı (611): 304 → **336**, 47 → 50, 502 → **540**, soru 410 → 433. İlk yazılan sayılar, eğitimde eşi bulunan 12 fotoğraf çıkarılarak düzeltildi | Toplam soru azalmadı. Eğitim sofraları tek fotoğrafçıdan. Birlikte denenen yeni eşikler koşulu geçmedi, alınmadı |
| Dokunarak tanıma | ✅ Tamam | Dokunulan yerin yakın planı için ayrı etiketler (`tabak-labels-5` içindeki `near`, `scripts/ml/ayir/yakin.py`); 180 kişinin 196 sofrası ajanlarca işaretlenip denetlendi. Repo yok, kendi kodumuz | Koşulu önceden yazılmış yeni sette 135 yiyecek: doğru yemek dört öneri içinde 93 → **121**, ilk sırada 58 → **84**; yemek olmayan yerde öneri 0 → 0. Geliştirme setinde, uygulamanın içinde 75 / 77 | Noktaları ajanlar işaretledi; gerçek parmakla ve telefonda denenmedi |
| Daha çok sofrayla yeniden eğitim, yeni adlandırma kuralı | ⛔ Denendi, alınmadı | İki aday, iki yeni bağımsız set (`plate-sofra2-set.json`, `plate-sofra3-set.json`) | Birincisi kazancı kanıtlayamadı. İkincisi yanlış adı 11 → 3'e indirdi ama soruyu 164 → 174'e çıkardı; "soru artmasın" koşulu gevşetilmedi | Ayrıntı ve altı setin toplamı: `docs/tabak-analizi.md` |
| Dokunarak seçerken fotoğrafın silinmesi | ✅ Düzeltildi | Sağ üstteki yiyeceğe dokunan kişi "Fotoğrafı kaldır" düğmesine basıyordu; seçerken köşe düğmeleri gizlenir | `photo-flow.spec.ts` | — |
| GPT düzeyi | ❌ Ulaşılmadı | Taze 42 tabak `gpt-6.2-sol`'a ChatGPT üyeliğiyle soruldu (ek ücret yok, kotanın küçük bir bölümü) | GPT 156 / 166 doğru, 16 yanlış; uygulamanın ilk adları 114 doğru, 43 yanlış, seçeneklerle 138; yeni ayırıcıyla ilk adlar 128 doğru, 32 yanlış, seçeneklerle 144; sormadan 92 doğru, 6 yanlış | Fark büyük; `docs/ai-test-modu.md` |
| Kalori | ⛔ İlerleme yok | Çok yemekli tabakta porsiyonu kısmak denendi, eklenmedi (`docs/porsiyon.md`) | Tartılı 48 tabak: 193 → 177 kcal; fark adlardan, kesin değil. GPT 84 | Gram fotoğraftan çıkmıyor; tartılmış Türk tabağı yok |
| Görsel modeli yeniden eğitme | ⛔ Denendi, alınmadı | 143.513 yiyecek parçası, yerel ekran kartı, 30 dk | Benzer parçada %81,6 → 86,0; gerçek tabakta 258 → 255 / 328 | Eğitim verisinde Türk sofrası az |

Dot'un bu sürümde de duran değişiklikleri (29–31 Aralık, canlıda): `tabak-labels-3`, adetli yemekte miktar sorma, yiyeceği komşularından ayırıp kırpma, içecek etiketi okuma, sıra sayımı, kişisel
porsiyon önerisi, kesilen model indirmesini sürdürme, `main`den ziftbase.com/yemilo'ya kendiliğinden yayın.

Düzeltilen hatalar: listeye ad eklenince ayırıcının olasılıkları kayıyordu (`pickParts`; yayına çıkmadan yakalandı). Seçeneklerden biri başka yerde adıyla yazılınca liste üçe, ikiye düşüyordu.

Son koşu (yeni ayırıcıyla yinelendi): 660 birim testi; Chromium 137, WebKit 133 tarayıcı testi, hata 0 (30 atlanan: fotoğraf seti ya da canlı adres isteyenler ve o motorda çalışmayanlar). İlk koşuda WebKit'te 7 test, bilgisayar model eğitirken zaman aşımına uğramıştı; boşta iki kez temiz geçti. **Yayınlanmadı; onay bekliyor.**

## Önceki istek (2026-12-27): 1.9.0, bağımsız denetim ve düzeltmeler

Altı bağımsız denetçi (sağlık, kayıt güvenliği, güvenlik, tasarım, iş akışı, mühendislik) 1.8.0'ı inceledi; bulgular kodda doğrulandıktan sonra yedi düzeltici ajan
yaptı. Dışarıdan kod alınmadı.

| Alan | Durum | Ne değişti | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Sade metinler | ✅ Tamam | Geliştiriciye rapor gibi duran açıklamalar silindi. Yöntem, kaynak, gizlilik ve lisans Ayarlar > "Bilgi ve yasal" altında | `duzeltme-yazi.spec.ts`; sekiz ekran iki temada gözle karşılaştırıldı | — |
| Yapay zekâyı girişten indirme | ✅ Tamam | Karşılamada, Bugün'de ve fotoğraf ekranında "İndir (yaklaşık 121 MB)"; ilerleme, durdurma, kaldığı yerden sürdürme | `duzeltme-giris.spec.ts`; gerçek dosyalar iki tarayıcı motorunda indi, yarıda durduruldu, sürdü | Gerçek telefonda süre ölçülmedi |
| Sağlık ve alerjen | ✅ Tamam | Beslenme tercihi profil kaydında silinmiyor; hedef alt sınırın altına inmiyor; riskli profile otomatik plan yok; eksik alerjenler eklendi, eser miktar uyarıya giriyor; uyarı bütün ekleme yollarında | `duzeltme-saglik`, `duzeltme-yiyecek` | Yaş kendiliğinden artmıyor (kayıt yapısı değişmeli). Eskiden kaydedilmiş barkodlu ürünlerde eser miktar bilgisi yok |
| Kayıt taşıma ve yedek | ✅ Tamam | Farklı profilde hangisinin kalacağı sorulur; burada silinen geri gelmez; fotoğraflar parça parça; sorunlu kaydın adı yazılır | `duzeltme-kayit`, `move`; 1.8.0 ile yeni sürüm arasında 99 öğün iki yönde aynı geldi | Gerçek telefonda denenmedi; 150 MB üstü fotoğraf yalnız sahte boyutla |
| Yazarak ekleme, arama, barkod | ✅ Tamam | Sonradan yazılan miktar, aralık, az/bol, su; 14 günlük yiyecek; elle girilen barkod hatırlanır | `duzeltme-yiyecek` | Virgülsüz "yumurta ekmek" hâlâ yumurtalı ekmek çıkıyor |
| Yarım öğün ve tarif | ✅ Tamam | Geri tuşu ve kamera düğmesi yarım işi sormadan silmiyor | `duzeltme-ogun`, `duzeltme-altyapi` | — |
| Güvenlik ve dayanıklılık | ✅ Tamam | İçerik kuralı (CSP), kayıt hatasında uyarı, veritabanı açılmazsa beyaz ekran yerine ileti, ilk açılıştan çevrimdışı çalışma | `duzeltme-altyapi`, `offline` | Dolu depolama gerçek cihazda denenmedi |
| Yayın adımları | ✅ Tamam | `deploy:site` ve GitHub yayını testler geçmeden başlamıyor | Kirli klasörde durduğu denendi | 1.9.0'da adımlar elle, yan yana koşuldu; `deploy:site` komutu baştan sona henüz koşmadı |

Son testte bulunan: iPhone motorunda indirme kartı geç çizilip "Profilsiz başla" düğmesini 70 piksel kaydırıyordu; dokunuş boşa gidebiliyordu. Ekran artık kart belli
olmadan çizilmiyor, testi eski derlemede kaldı, yenisinde geçti.
Sayfa açılırken adres değişirse ekran eskisinde kalabiliyordu (1.8.0'da da var); yönlendirici artık dinlemeye başlarken adresi yeniden okuyor, testi aynı biçimde doğrulandı.

Son koşu: 633 birim testi; Chromium 124, WebKit 120 akış testi; görünüm ve erişilebilirlik 48/48 (her ekran üç kez). Atlananlar: fotoğraf seti isteyen, canlı adres isteyen
ve o motorda çalışmayan testler.

Düzeltilmeyenler: çok büyük yazıda makroların ve 320 piksellik telefonda bazı satırların taşması; hedef 3.000 kcal iken otomatik planın ortalama 2.680 kcal çıkması.

**Yayın (2026-12-27, onayla):** ziftbase.com/yemilo ve eski Tabak adresi 1.9.0'da. Canlıda Chromium 114 akış testi ve iki motorda görünüm testi geçti; taşıma iki gerçek site
arasında Chromium 11, WebKit 13 testle geçti. İçerik kuralı sunucudan geliyor, analiz betiği yok. Zift Base ana sayfası, www, zunocheck.com, mockplacer.com ve
son-kale.pages.dev yayından önceki kopyalarıyla bire bir aynı.

Canlıda yoğun koşuda WebKit'te iki test kaldı, tek başına tekrarda geçti (etiket dosyası 6/6, görünüm 8/8): 4 MB'lık okuyucu dosyası 7 saniyede inmedi, bir ekranda da fotoğraflar
inmiş olduğu hâlde çizilmedi. İkincisinin nedeni kanıtlanamadı; olağan yükte 177 açılışın hiçbirinde görülmedi.

**Telefon uygulaması (mağaza için, yayında değil):** iOS derlemesi ve simülatör denemesi geçti. Android denemesinde 12 adımın 6'sı kaldı: betik 1.9.0'ın "Kaydetmeden çıkılsın mı?" sorusunu
tanımıyordu, uygulama doğru davrandı. Bakarken gerçek bir eksik bulundu: Android'de geri tuşunu karşılayan kod yoktu. `MainActivity.java` düzeltildi (açık pencereyi kapatır, önceki ekrana döner,
ilk ekranda çıkar), denemeye geri tuşu adımı eklendi. Son deneme (GitHub 52155227421, Android 15 öykünücü): 13/13 adım geçti. Sağlık uygulamasından kilo, izin verilince boş kayıtla denendi; gerçek kilo verisiyle ve gerçek telefonda denenmedi. Bilinen küçük durum: "Vazgeç"ten sonraki 0,1 saniye içinde yeniden çıkılırsa soru kendiliğinden kapanıyor; ekran ve kayıt duruyor.

## Önceki istek (2026-12-27): 1.8.0, Yemilo

Ad, adres ve taşımanın ayrıntısı: [docs/yemilo-gecisi.md](docs/yemilo-gecisi.md).

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Ad, logo, favicon, PWA bildirimi, ekran başlıkları | ✅ Tamam | Kendi çizimimiz (`public/favicon.svg`); simgeler `@vite-pwa/assets-generator` (MIT) | Bütün ekranlar iki temada yeniden görüntülendi, erişilebilirlik denetimi 0 bulgu | "Yemilo" adının marka kaydı araştırılmadı |
| SEO ve paylaşım kartı | ✅ Tamam | schema.org; kartta yalnız CC0 ve kamu malı Commons fotoğrafları | Başlık, açıklama, canonical, Open Graph, JSON-LD, site haritası; eski adres `noindex` | `robots.txt` alan adının kökünde durur, ana sayfa projesine ait olduğu için eklenmedi |
| ziftbase.com/yemilo yapılandırması ve yayın | ✅ Tamam | cloudflare/workers-sdk (wrangler, MIT/Apache-2.0) | 2026-12-27'de yayınlandı. Canlı adreste Chromium 69, WebKit 67 test geçti; birer test yavaş inen dosya yüzünden kaldı, tek başına yeniden koşunca geçti | Gerçek telefonda denenmedi |
| Zift Base ana sayfasına ve öteki projelere dokunmama | ✅ Tamam | — | Yayından önce ve sonra alınan kopyalar birebir aynı: ziftbase.com, www, zunocheck.com, mockplacer.com, son-kale.pages.dev | — |
| Kayıtların yeni adrese taşınması | ✅ Tamam | Repo yok, kendi kodumuz | `move.test.ts` (4), `move.spec.ts` (4, iki tarayıcı): 99 öğün, 135 su, 20 kilo ve fotoğraf birebir geldi; eskisi değişmedi. Yayından sonra aynı deneme gerçek iki site arasında, iki tarayıcı motorunda da geçti (örnek kayıtlarla) | Gerçek telefonda denenmedi. iPhone ana ekranında dosyayla taşınır |
| Eski adresin açık kalması | ✅ Tamam | — | Eski adres derlemesi ayrı denetlendi: adı "Tabak", taşıma şeridi var, yönlendirme yok; canlıda da görüldü | Herkes taşıyana kadar açık |
| Mağaza hazırlığı | 🟡 Kısmi | — | Uygulama kimliği `com.ziftbase.yemilo`; metinler [docs/magaza.md](docs/magaza.md), uzunlukları testle denetleniyor | Mağaza hesabı, imza, gerçek telefon görüntüleri |

Bulunup düzeltilenler: kullanılmayan 14 MB'lık WASM dosyası her yayına giriyordu, çıkarıldı. iPhone motorunda taşıma, kayıtları tek tek okuduğu için 7 saniyeyi aşıyordu; tablo bir
seferde okunuyor. Uzun süreli önbellek başlığı 404 yanıtlarına da uygulanıyordu, kaldırıldı. iPhone ana ekranında tek dokunuşla taşıma kayıtları görünmez bir alana yazardı; orada yalnız dosya yolu var.

Canlıda çıkan ve düzeltilenler: Cloudflare sayfaya kendi ziyaretçi analizi betiğini ekliyordu, yalnız Yemilo sayfalarında engellendi. `http://` ile açılan sayfa
`https://` adresine geçmiyordu, kayıtlar ikiye bölünebilirdi; artık geçiyor. İkisini `tests/e2e/live.spec.ts` her yayından sonra denetler.

Açık kalan gözlem: canlı testlerde büyük dosyalar ara sıra yavaş indi (4,6 MB'lık etiket dosyaları genelde 0,5 sn, bir kez 52 sn) ve karşılama fotoğrafları 15 ziyaretin
birinde boş göründü. Nedeni kanıtlanamadı; hepsi yoğun test sırasında oldu. Tam kurulum yeni adreste 11-19 sn, eski adreste 22-38 sn (üçer ölçüm). Etiket okuyucu ilk
inişte "%0" gösterip bekliyor, indirdiğini söylemiyor.

## Önceki istek (2026-12-27): 1.7.0, arayüzün yeniden tasarımı

Önce/sonra görüntüleri, tasarım sistemi ve ekran ekran değişenler: [docs/tasarim.md](docs/tasarim.md).

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Önceki ekranların görüntüsü | ✅ Tamam | Yok, `scripts/ekranlar.mjs` | 1.6.0'ın 35 ekranı iki temada çekildi | Yok |
| Merkezi tasarım sistemi | ✅ Tamam | Manrope, Young Serif (SIL OFL 1.1) | `src/design/`; eski tek stil dosyası kaldırıldı | Yok |
| Bugün, öğün ekleme, fotoğraf analizi | ✅ Tamam | Gaia Herbs, OLIPOP, Alison Roman (yalnız his) | `core`, `photo-flow`, `gorunum` testleri iki tarayıcıda | Gerçek telefonda denenmedi |
| Yemek adını ve miktarı ekranda düzeltme, önceki öğünü tek dokunuşla ekleme | ✅ Tamam | Yok, kendi kodumuz | `design.test.ts` (15) | Yok |
| Takvim, rapor, tarif, plan, alışveriş, kilo, ayarlar, kurulum | ✅ Tamam | Aynı | `gorunum.spec.ts` | Yok |
| Gerçekçi yemek fotoğrafları | 🟡 Kısmi | Wikimedia Commons (CC0, CC BY, CC BY-SA) | 144 Türk yemeğinin 115'i; yazar ve lisansları uygulamada | 29 Türk yemeği ve 202 ABD ve dünya yiyeceği baş harfli tabakla görünüyor |
| Premium üyelik ekranı | 🔵 Yalnız taslak | `docs/uyelik-mimarisi.md` | Canlı pakete girmiyor | Fiyat, hesap ve satın alma kararın |
| Açık ve koyu tema, görsel ve işlev testleri | ✅ Tamam | Playwright, [axe-core](https://github.com/dequelabs/axe-core) (MPL-2.0, yalnız test) | Aşağıda | Ekran okuyucuyla elle denenmedi |

## Önceki istek (2026-12-26): mevcut üyeliklerle yapay zekâ testi, ek bütçe 0 $

Canlı sürüme bir şey eklenmedi; yalnız geliştirme ortamı. Ayrıntı, kaynaklar ve sınırlar: `docs/ai-test-modu.md`.

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| Hermes Agent'ın sürümü ve kurulumumuz | 🟡 Kısmi | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) (MIT) | Son sürüm v1.1.1; depo ve bağlantı kılavuzları okundu. Bu bilgisayarda kurulu değil | Kurulum başka bir bilgisayarda; sürümüne buradan bakılamadı |
| ChatGPT, resmî OAuth | ✅ Tamam | [openai/codex](https://github.com/openai/codex) (Apache-2.0) | İki model, 62'şer fotoğraf; haftalık kotanın yaklaşık %3'ü | Yok |
| Grok, resmî OAuth | ✅ Tamam | `@xai-official/grok` (Apache-2.0) | `grok-4.7`, 62 fotoğraf, hata yok; haftalık kotanın %2'si. Kota ve ücretli kullanım her fotoğraftan önce denetlenir | Yok |
| Gemini ücretsiz kota | 🟡 Kısmi | Gemini API belgeleri | `gemini-3.5-flash-lite` 62/62 fotoğraf, ücretsiz | İki büyük ücretsiz model yanıt başına 72–95 sn sürdü ya da hata verdi; ölçülemedi |
| Claude Pro, Claude Code | 🟡 Kısmi | Claude Code 2.1.x | 62 fotoğraf, bu uygulamadaki Claude Code ile, kör | Komut satırıyla aynı koşulda tekrar: `claude auth login` |
| Yalnız geliştirmede çalışan test modu | ✅ Tamam | Yok, kendi kodumuz | Ekran, toplu ölçüm, kota freni; `ailab.test.ts` (12), `core.spec.ts` | Yok |
| Aynı fotoğraflarla karşılaştırma | ✅ Dört sağlayıcı ölçüldü | [Nutrition5k](https://github.com/google-research-datasets/Nutrition5k), NutriMass, Wikimedia Commons | Kalori hatası: Tabak 193, taban 141, ChatGPT 84, Gemini 79, Grok 77, Claude 66 kcal | Tartılmış Türk tabağı |
| Canlıya sızmama | ✅ Tamam | Yok, kendi kodumuz | `scripts/check-bundle.mjs` iki derlemede de iz bulmadı; iz kalırsa derleme durur | Yok |

Test turu: tür denetimi temiz, birim testleri 379/379, tarayıcı testleri 112 geçti, 0 hata, 20 atlandı (Chromium ve WebKit). "Bugün en üstten açılır" testi WebKit'te ara sıra düşüyordu: uygulama doğru, test yanlış başlığı bekliyordu; düzeltildi, 60/60.

## Önceki istek (2026-12-26): 1.6.0

| Görev | Durum | Yararlanılan kaynak | Gerçek test sonucu | Kalan eksik |
|---|---|---|---|---|
| P0: %55 başarıyı yükselt, yanlış adları azalt | 🟡 Kısmi | SigLIP 2; Food Recognition 2022 (CC0) ve CAFSD (CC BY 4.0) ile kendi eğittiğimiz ağ | 88 yiyecekte adı yazılan 48 → 47, yanlış 22 → 19, bir dokunuşla eklenebilen 51 → 71. Zor 160'ta yanlış 29 → 10, eklenebilen 125 → 144 | "Emin" adlandırma oranı yükselmedi |
| P0: gerçek segmentasyon, alternatiflerle karşılaştırma | ✅ Tamam | [RF-DETR-seg](https://huggingface.co/Roboflow/rf-detr-seg-nano), Grounding DINO, OWLv2, SlimSAM, Qwen3-VL | Yiyeceğin sınırı çiziliyor. Maske AP50: bizim 0,632, RF-DETR 0,673; tabakta adlandırmada fark yok (`docs/tabak-analizi.md`) | Yok |
| P0: Türk yemeği, karışık tabak, çorba, salata, ev yemeği testleri | ✅ Tamam | Wikimedia Commons; etiketler modelden önce yazıldı | 82 zor fotoğraf, beş grup (`scripts/ml/plate-hard-set.json`) | Tek kişi etiketledi |
| P0: fotoğraftan porsiyon, gram, kalori | ⛔ Denendi, başarısız | [CalorieK](https://huggingface.co/Dralkh/CalorieK), [calorie-lens](https://huggingface.co/shalev396/calorie-lens), Qwen3-VL | Hiçbiri "hep aynı kaloriyi yaz" tabanını (109 kcal) geçemedi: 131, 202, 159 (`docs/porsiyon.md`) | Tartılmış Türk tabakları |
| P0: belirsizliği göster, elle düzelt | ✅ Tamam | Yok, kendi kodumuz | Kalori aralığı ve "Az, Orta, Bol": `photo-flow.spec.ts` | Yok |
| P1: bulut + cihaz hibrit mimari, anahtar güvenliği | 🟡 Ücretsiz yolla yapıldı, 1.11.0 | Yok, kendi kodumuz | `cloudphoto.test.ts`; anahtar yok (`docs/hibrit-mimari.md`) | Günlük hak ortak: 180–220 fotoğraf |
| P1: bulut modellerinin karşılaştırması | 🔵 Maliyet hazır, doğruluk ve hız ölçülmedi | Sağlayıcıların fiyat sayfaları | 9 model, analiz başına 0,0007–0,0493 $ (`docs/multimodal-karsilastirma.md`) | API anahtarın ve yaklaşık 1 $ harcama onayın |
| P1: Android ve iOS uygulaması | 🟡 Kısmi | `ionic-team/capacitor`, `Cap-go/capacitor-health`, `mobile-dev-inc/maestro` | Öykünücüde 11/11, simülatörde temel akış (`docs/native.md`) | Gerçek telefon, imza, mağaza hesabı |
| P1: tasarım ve bağımsız denetim | ✅ Tamam | Gaia Herbs, OLIPOP, Alison Roman (yalnız his) | 12 önerinin hepsi uygulandı, iki temada bakıldı (`docs/denetim-arayuz.md`) | Yeniden puanlanmadı |
| P2: besin değerlerini doğrula | 🟡 Kısmi | [BLS 4.0](https://www.blsdb.de/download) (CC BY 4.0), [CoFID 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) (OGL v3.0), USDA | 73 yemek ve malzeme: ortanca fark %10, 55'i ±%20 içinde (`docs/katalog-resmi.json`) | Türk ev yemeklerinin çoğunun bu tablolarda karşılığı yok |
| P2: etiket okuma | 🟡 Kısmi | PaddleOCR | İkinci fotoğrafla 75 tabloda 52 → 54; yanlış onay 0 (`docs/etiket-okuma.md`) | Kazanç küçük |
| P2: sesle ekleme alternatifleri | ⛔ Denendi, eklenmedi | [moonshine-tiny-tr](https://huggingface.co/ekremcet/moonshine-tiny-tr), Whisper | 48 yemekte 30; en iyisi (249 MB) 41 (`docs/konusma.md`) | Gerçek insan sesiyle deneme |
| P2: arama, favoriler, tarif | ✅ Tamam | Yok, kendi kodumuz | Yazım hatası, tek dokunuşla yeniden ekleme, listeden tarif: `search-hard.test.ts`, `recipe-list.test.ts` | Yok |
| P2: Apple Health, Health Connect | 🟡 Kısmi | `Cap-go/capacitor-health` (MPL-2.0) | Health Connect izin ekranı öykünücüde açıldı | Gerçek kilo verisi; Apple tarafı hesap ister |
| P2: bulut eşitleme, premium üyelik | 🔵 Yalnız tasarım | Yok, kendi kodumuz | Bu sürümde kod eklenmedi (`docs/uyelik-mimarisi.md`) | Sunucu, hesap ve kararın |

## Son test turu

2026-12-27, 1.7.0:

- Tür denetimi temiz; **birim testleri 394/394**. **Tarayıcı testleri: 128 geçti, 0 hata, 20 atlandı** (Chromium ve WebKit; atlananlar elle açılan model ölçümleri ve WebKit'in
  desteklemediği kamera ve çevrimdışı testleri).
- Görünüm: 21 ekran, karşılama, fotoğraf analizi ve üç alt sayfa, iki temada 360 px genişlikte: yana taşma 0, inmeyen fotoğraf 0, WCAG 2.2 AA bulgusu 0.
- **1.6.0'dan geçiş:** eski sürümde profil, öğün, fotoğraf, su ve kilo girildi, 1.7.0'a güncellendi; kayıtların hepsi birebir aynı. Sonra çevrimdışı açıldı, yazı tipleri ve
  yemek fotoğrafları geldi. Veritabanı şeması değişmedi.
- Bir test değişti: boş plan ekranında artık kayıt düğmesi hiç görünmüyor; testte bunun yerine düğmenin olmadığı ve plan düzenlerken boşaltılırsa uyarının çıktığı denetleniyor.
- Fotoğraf tanıma modeli ve ölçümleri değişmedi, yeniden ölçülmedi.
- **Canlı site:** yayındaki 1.6.0 deneme kayıtlarıyla açık tutulup 1.7.0'a güncellendi; 99 öğün, 135 su, 20 kilo kaydı, plan, favori ve profil aynı kaldı. Chromium'da çevrimdışı açıldı,
  iki tarayıcıda da fotoğraflar eksiksiz geldi, başka siteye istek gitmedi.
- Telefon uygulaması (yayınlanmadı): iPhone simülatörü geçti; Android öykünücüsü ilk denemede 6/11, düzeltmeden sonra iki denemede 12/12 (`docs/native.md`).

## 1.7.0'da bulunup düzeltilen hatalar

- "Profilsiz başla"ya dokunup hemen başka ekrana geçen kişi Bugün'e geri atılabiliyordu (eski sürümlerde de vardı).
- Yalnız Android uygulamasında, yayına çıkmadan: sayfayı çizen süreç kapanınca bütün uygulama kapanıyordu; artık ekran yeniden kuruluyor. Sürecin neden nadiren kapandığı bulunamadı.
- "Bu hangisi olabilir?" sorusu tabakta zaten adıyla bulunan yemeği yeniden seçenek gösteriyordu.
- Miktar yazısında iki parantez arka arkaya geliyordu: "1 porsiyon (6 adet) (180 g)".

## 1.6.0 test turu

2026-12-26, 1.6.0'ın son koduyla:

- Tür denetimi temiz; **birim testleri 367/367** (`npm test`; ayrıntı `.vitest/json/output.json`).
- **Tarayıcı testleri: 110 geçti, 0 hata, 20 atlandı** (Chromium ve WebKit; `npm run test:e2e`, ayrıntı `playwright-report/`). Atlananlar: elle açılan gerçek model ölçümleri (16)
  ve WebKit'te çalıştırılamayan kamera ile üç çevrimdışı testi.
- Gerçek modelle uygulama içi ölçüm (Chromium): 471 tek yemekli fotoğraf (Türk 102/105, ABD 59/59, dünya 159/163), dokunarak 69/80, tabak setleri yukarıdaki gibi.
  Fotoğraf başına ortanca 1,4 sn. WebKit'te (iPhone'un tarayıcı motoru) aynı 88 yiyecek: 47 ad, 20 yanlış, seçeneklerle 68, ekranda 71; dokunarak 68/80;
  ortanca 2,3 sn. Tek yemekli 471 fotoğraf Chromium'la aynı: Türk 102/105, ABD 59/59, dünya 159/163.
- **1.5.0'dan geçiş denendi:** yayındaki sürüm `/tabak/` altında açılıp öğün, fotoğraf, su ve kilo girildi, 1.6.0'a güncellendi. 12 tablonun hiçbiri değişmedi; eski kullanıcıya
  yalnız 20 MB'lık ek dosya soruldu, sonra çevrimdışı açıldı.
- Android öykünücüsü 11/11; iPhone simülatörü temel akış (bağlantılar `docs/native.md` içinde).
- Hiçbiri gerçek telefonda yapılmadı.

## 1.6.0'da bulunup düzeltilen hatalar

- **Humusun kalorisi düşüktü** (100 g'da 180); üç resmî tabloda 243–324. Tarifi ve değeri 240'a düzeltildi. Eski kayıtlar değişmez: her kalem kendi değerini taşır.
- Ayrı ayrı bulunan parçalar, tek yemekli fotoğrafta doğru adı katlanmış listede bırakabiliyordu (471 fotoğrafta 30). "Hepsi tek yemekse" satırıyla 15'e indi.
- Yalnız telefon uygulamasında, yayına çıkmadan: Android'de "Fotoğraf çek" galeriyi, hatırlatıcı da alarm ayarlarını açıyordu.

## 1.5.0 yayınlandıktan sonra düzeltilen hata

- **"Profilsiz başla"dan sonra Bugün ekranı ortasından açılıyordu.** Karşılama ekranında aşağı kaydıran kişi tabağın alt yarısını görüyordu. Yalnız ilk açılışta olur;
  aynı kod 1.4.0'da da vardı. `core.spec.ts` artık bunu sınıyor.

## 1.5.0'da bulunup düzeltilen hatalar

- **Hazır 4 bit model dosyası fotoğraf özetini bozuyordu**; aynı boyut sınıfında doğruluğun bir kısmı bu yüzden kayıptı. Hata 1.4.0'da var; 8 bit dosyayla düzeldi.
- Yeni model kapsam dışı görsellerde daha sık öneri veriyordu (31'de 22); ilk öneri eşiği yükseltildi (31'de 13, 11'i doğru yemek).
- Model dosyası değişince eski etiket dosyası önbellekte kalıp yeni modelle yanlış sonuç verebilirdi; dosya adları birlikte numaralanıyor.
- Dokunmatik ekranda `:hover` rengi dokunuştan sonra takılı kalıyordu.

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
| Bulut yapay zekâsı, asistan, çoklu sağlayıcı | İlk ölçüm yapıldı, kaloride kazanç var (`docs/ai-test-modu.md`). Ücretsiz yol hazır, yayın onayı bekliyor (`docs/hibrit-mimari.md`); asistan yapılmadı |
| Üyelik, abonelik, analitik, bulut eşitleme | Tasarım hazır ve kapalı (`docs/uyelik-mimarisi.md`); sunucu, hesap ve gizlilik metinleri gerekir |
| Android uygulaması | Deneme APK'sını bir telefonda denemek; dağıtım için Google hesabı ve imza anahtarı |
| iOS uygulaması, Apple Health | Ücretli Apple geliştirici hesabı (yılda 99 $) ve iPhone |
| Gerçek telefon testi | Yedi madde: `docs/native.md` |
| Fotoğraftan gram ve kalori | Tartılmış Türk tabağı fotoğrafları; bulut ölçümü de bunlarsız eksik |
