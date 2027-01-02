# Kendi tanıma başlığımız ve tabak ayırma denemesi

Tarih: 2026-12-25; dünya mutfağı ve 64 yeni Türk yemeği 2026-12-26'da eklendi. **Uygulamadaki güncel etiketler 4. bölümdedir (1.5.0'dan beri aynı)**; 1–3 önceki sürümlerin ölçümüdür. Tabağı kendiliğinden ayırma
1.6.0'da ayrı bir ağa geçti: [tabak-analizi.md](tabak-analizi.md). İki soru: (1) Uygulamadaki SigLIP modelinin üstüne kendi eğittiğimiz küçük bir sınıflandırıcı öneriyi
iyileştirir mi? (2) Tabaktaki tek bir yiyeceğe dokununca onu ayırıp tanımak işe yarar mı?

**Kısa sonuç:** (1) Evet, iki ayrı sınama setinde de; dosya boyutu ve kod değişmiyor. (2) Dokunulan yerin çevresinden kare
kırpmak yeterli; ayrı bir bölütleme modeli (SlimSAM) daha iyi sonuç vermedi. Kendiliğinden ayırma yayınlanacak düzeyde değil.
Başlık ve dokunarak tanıma uygulamaya alındı; telefonda ölçülmedi.

## 1. Kendi başlığımız

**Yöntem.** Görüntü kodlayıcı aynı (SigLIP base, 4-bit). Bugün her yemeğin skoru, fotoğraf gömmesi ile yemeğin metin gömmesinin
çarpımıdır. Başlık aynı çarpımı kullanır, yalnız 144 yemek vektörü metinden başlayıp fotoğraflarla düzeltilir. "Tanınamadı"
sınırı 0,04'te sabit tutulup yemek olmayan görsellerle birlikte eğitilir. Ayarlar yalnız eğitim görsellerinde, yükleyene göre
5 katlı çapraz doğrulamayla seçildi (tau 100, lam 0,03, neg 0,1).

**Veri.** Wikimedia Commons, 512 px. Model sonucu görülmeden gözle ayıklandı; kategoriler çok karışık olduğu için indirilenlerin
yarıdan azı kaldı.

| Küme | Görsel | Not |
|---|---|---|
| Eğitim | 623 | 136 yemek, yemek başına ortanca 4 (hedef 8–25 idi, ulaşılamadı) |
| Eğitim, yemek olmayan | 24 | mutfak, oda, fiş vb. |
| Yeni sınama | 91 | 71 yemek; yükleyenleri eğitimde, eski sette ve tabak setinde yok; yazarı eğitimde de geçen 3 görsel çıkarıldı (hedef ~100 idi) |
| Yeni sınama, yemek olmayan | 12 | |
| Eski değerlendirme seti | 164 | 61 yemek; eğitimde hiç kullanılmadı |

Lisanslar (750 görsel): CC BY-SA 490, CC BY 155, CC0 76, kamu malı 27, "No restrictions" 2. Başlık, lisans ve yazar
`scripts/ml/train-set.json` içinde; görseller depoda değil. CC BY ve CC BY-SA atıf ister; eğitilmiş ağırlıkların lisans durumu
hukuken incelenmedi.

**Ayrılık denetimi.** Başlık ve sha1 ile çakışma yok. Eski setle aynı yükleyenin aynı yemeği ya da yakın tarihli çekimleri
alınmadı. Algısal özetle 1145 görsel karşılaştırıldı: kümeler arası yakın kopya 0. Gömmesi en benzer çiftlerden 9'una gözle bakıldı,
hepsi farklı fotoğraf. Eski setin yükleyenlerinden bazıları eğitimde başka yemeklerle var; bu yüzden onlarsız sonuç da verildi.

**Sonuç** (son aday bir kez ölçüldü; "bugün" = uygulamadaki metin gömmeleri, aynı fotoğraflar):

| Set | Mutfak | İlk sırada: bugün → başlık | İlk 3'te: bugün → başlık |
|---|---|---|---|
| Eski set | Türk | 57/105 (%54) → 70/105 (%67) | 81/105 (%77) → 93/105 (%89) |
| | ABD | 43/59 (%73) → 54/59 (%92) | 47/59 (%80) → 56/59 (%95) |
| | **Toplam** | **100/164 (%61) → 124/164 (%76)** | **128/164 (%78) → 149/164 (%91)** |
| Eski set, yükleyeni eğitimde olmayan | Toplam | 28/58 (%48) → 42/58 (%72) | 40/58 (%69) → 51/58 (%88) |
| Yeni set | Türk | 29/38 (%76) → 37/38 (%97) | 32/38 (%84) → 38/38 (%100) |
| | ABD | 38/53 (%72) → 46/53 (%87) | 45/53 (%85) → 49/53 (%92) |
| | **Toplam** | **67/91 (%74) → 83/91 (%91)** | **77/91 (%85) → 87/91 (%96)** |

| Fark (başlık − bugün) | İlk sırada, %95 güven aralığı | İlk 3'te, %95 güven aralığı |
|---|---|---|
| Eski set, 164 | +14,6 puan [+6,7; +22,6], McNemar p=0,0007 | +12,8 puan [+6,7; +18,9], p=0,00005 |
| Yeni set, 91 | +17,6 puan [+8,8; +26,4], p=0,0004 | +11,0 puan [+4,4; +18,7], p=0,006 |
| Yeni set, Türk 38 | +21,1 puan [+5,3; +36,8], p=0,02 | +15,8 puan [+5,3; +28,9], p=0,03 |
| Yeni set, ABD 53 | +15,1 puan [+3,8; +26,4], p=0,02 | +7,5 puan [0,0; +17,0], p=0,22 |

Yemek olmayan görselde öneri çıkması: eski kapsam dışı 11/31 → 10/31, yeni 0/12 → 0/12. Yemekte "tanınamadı": eski set 4 → 1, yeni 2 → 1.

**Karar:** Kazanç yeni sette de gerçek, Türk ve ABD gerilemiyor; yayınlanması önerilir. ABD ilk 3 farkı yeni sette tek başına kesin değil.

**Sınırlar**
- Yeni set benim gözle seçtiğim temiz, çoğu tek yemekli fotoğraflardan oluşur; %91 gerçek kullanım oranı değildir.
  Commons fotoğrafları ile telefon fotoğrafları da aynı şey değildir.
- 8 yemeğin eğitim görseli yok (bazlama, tahin, mercimek köftesi, tavuk sote, et döner, kısır, fındık, vanilyalı dondurma): bunlar metin
  gömmesinde kalır. 19 yemekte yalnız 1–2 görsel var.
- Eski sette başlık 12 fotoğrafta ilk sıradaki doğru yanıtı, 3 fotoğrafta ilk 3'teki doğru yanıtı kaybetti (hepsi Türk yemeği).
- Telefonda ölçülmedi. Tarayıcıdaki ölçüm aşağıda.

**Ön işleme notu.** ONNX Runtime'ın WASM ve Node sürümleri aynı gömmeyi veriyor (kosinüs 1,0000); `gorsel-model.md`deki
uygulama–Node farkının nedeni çalışma motoru değil. Küçültme yöntemi farklı (iki yolun gömmeleri 4 görselde 0,95–0,99 benzer); 140/164 yeniden
ölçülmediği için nedenin bu olduğu kesinleşmedi. 322 eğitim
görselinde dört küçültme yöntemi ilk 3'te 252–254 aralığında kaldı; değiştirmek için neden yok.

## 2. Tabakta dokunarak ayırma

Bu bölümdeki SlimSAM ve "kendiliğinden ayırma önerilmez" kararı 1.2.0 içindir; güncel ayırma için [tabak-analizi.md](tabak-analizi.md).

24 çok yiyecekli fotoğraf, 80 yiyecek (`scripts/ml/plate-set.json`). Her yiyecek için bir dokunma noktası ve katalog kimliği elle işaretlendi.

| Yöntem | Bugünkü etiketler: ilk sırada / ilk 3'te | Kendi başlığımız: ilk sırada / ilk 3'te |
|---|---|---|
| Bütün fotoğraf | 5/80 (%6) / 9/80 (%11) | 10/80 (%12) / 24/80 (%30) |
| Dokunuş çevresinde kare, kısa kenarın 0,25'i | 48 (%60) / 65 (%81) | 51 (%64) / 66 (%82) |
| **0,35'i** | **48 (%60) / 65 (%81)** | **51 (%64) / 63 (%79)** |
| 0,5'i | 36 (%45) / 53 (%66) | 42 (%52) / 60 (%75) |
| 0,7'si | 22 (%28) / 35 (%44) | 33 (%41) / 48 (%60) |
| SlimSAM maskesi, kutu kırpma | 37 (%46) / 58 (%72) | 53 (%66) / 63 (%79) |
| SlimSAM maskesi, arka plan gri | 21 (%26) / 33 (%41) | 36 (%45) / 44 (%55) |

- İlk 3 farkı, SlimSAM kutu − kare 0,35: bugünkü etiketlerle −8,8 puan [−22,4; +3,2], başlıkla 0,0 [−12,5; +10,8]. SlimSAM'ın üstünlüğü yok.
- **Kendiliğinden ayırma** (6×6 nokta, SlimSAM, bugünkü etiketler): eşik 0,04'te 39/80 bulundu, listede olmayan 121 ekleme (fotoğraf başına 5);
  0,08'de 22/80 ve 39. Başlıkla 0,08'de 39/80 ve 48. "Listede olmayan"ın bir kısmı benim etiketlemediğim gerçek yiyecek olabilir.
- **Süre ve boyut** (bu bilgisayar, tek iş parçacığı WASM, 5 fotoğraf ortancası, ölçüm sırasında indirme de sürüyordu): SigLIP 1,2 sn;
  SlimSAM kodlayıcı 10,3 sn, dokunuş başına 0,2 sn; indirme 13,8 MB (Apache-2.0). Kare kırpma ek indirme istemez. Telefonda ölçülmedi.

**Karar:** Dokununca kısa kenarın 0,35'i kadar kare kırpıp aynı modele vermek önerilir. SlimSAM ve kendiliğinden ayırma önerilmez.

**Sınırlar:** Tek kişi işaretledi, noktalar yiyeceğin ortasına yakın. Kare boyutları aynı 80 yiyecekte karşılaştırıldı. 24 fotoğrafın
18'inin yükleyeni eğitimde başka fotoğraflarla var; başlık sütunu bu yüzden iyimser olabilir, bugünkü etiketler sütunu etkilenmez.

## Uygulamaya alındı (2026-12-25)

- Başlık o sürümde `public/models/tabak-labels.json` dosyasıydı (sha256 `e69cb9ce…1eb39c`). Vektörlerin boyu 0,998–1,022'dir; yeniden boylandırma,
  ölçülen aday bu değildir.
- Metin gömmeleri `scripts/ml/text-labels.json` dosyasına taşındı; `npm run vision:embeddings` yalnız onu yazar. Etiket listesi değişirse
  önce o, sonra aşağıdaki eğitim çalışmalı.
- Dokunulan yerin karesi `src/lib/visionCrop.ts` (kısa kenarın 0,35'i); kesilen parça worker'a sıradan `classify` iletisiyle gider.
- SlimSAM ve kendiliğinden ayırma eklenmedi.

**Uygulama içinde ölçüm** (`VISION_E2E=1 npx playwright test vision`, gerçek model; galeri → 1024 px JPEG → worker → ekrandaki öneri):

| | Chromium | WebKit |
|---|---|---|
| 164 fotoğraf, ilk sırada | 124 (%76) | 124 (%76) |
| 164 fotoğraf, ilk 3'te | 149 (%91) | 149 (%91) |
| Türk / ABD, ilk 3'te | 93/105, 56/59 | 93/105, 56/59 |
| 80 yiyecek, bütün fotoğraf: ilk sırada / ilk 3'te | 10 / 24 | 10 / 24 |
| 80 yiyecek, dokunarak: ilk sırada / ilk 3'te | 49 / 64 (%80) | 47 / 64 (%80) |

## 3. Dünya mutfağı (2026-12-26)

İlk sürüm yalnız Türk ve ABD yemeklerini tanıyordu. 64 dünya yemeği eklendi (İtalyan, Çin, Japon, Kore, Tayland, Vietnam, Hint, Orta Doğu,
Yunan, İspanyol, Latin Amerika, Fransız, Doğu Avrupa ve Alman mutfağı). Besin değerleri USDA'dandır (`scripts/build-usda.mjs`, kimlikler `dy-`).
Aday yemek sayısı 144'ten **208'e** çıktı.

**Veri.** Eğitim 930 fotoğraf (Türk 255, ABD 368, dünya 307), 24 yemek olmayan görsel. Sınama 254 fotoğraf (Türk 38, ABD 53, dünya 163; 58 dünya
yemeği), 12 yemek olmayan görsel. Dünya fotoğrafları da Wikimedia Commons'tan alındı, model sonucu görülmeden gözle ayıklandı. Lisanslar (1220 görsel):
CC BY-SA 793, CC BY 268, CC0 120, kamu malı 37, "No restrictions" 2.

**Yöntem değişikliği.** Bütün yemekler birlikte eğitilince Türk yemeklerinde ilk sıra başarısı düşüyordu. Bu yüzden önce Türk ve ABD yemekleri
eskisi gibi eğitilir, sonra onlar sabitken dünya yemekleri eklenir ve skorları 0,9 ile çarpılır (uygulama en çok Türk yemeğiyle kullanılır).
Çarpan eğitim görsellerinde çapraz doğrulamayla seçildi.

**4 öneri.** Aday sayısı artınca eski setteki Türk yemeklerinde ilk 3 başarısı %89'dan %84'e indi. Ekrandaki öneri sayısı 3'ten 4'e çıkarıldı
(`TOP_K`); dört öneriyle oran yine %89. Yani Türk ve ABD tarafında kazanç yok, dünya mutfağının bedeli bir fazla öneridir.

**Uygulama içinde ölçüm** (gerçek model; galeri → 1024 px JPEG → worker → ekrandaki öneri). Hiçbir fotoğraf eğitimde kullanılmadı:

| Set | Tarayıcı | İlk sırada | İlk 3'te | Gösterilen 4 öneride |
|---|---|---|---|---|
| Dünya, 163 fotoğraf | Chromium ve WebKit | 140 (%86) | 152 (%93) | **155 (%95)** |
| Eski set, Türk 105 | Chromium | 69 (%66) | 88 (%84) | **92 (%88)** |
| | WebKit | 69 (%66) | 88 (%84) | **93 (%89)** |
| Eski set, ABD 59 | Chromium ve WebKit | 52 (%88) | 56 (%95) | **56 (%95)** |
| Ek sınama, Türk 38 | Chromium ve WebKit | 35 (%92) | 38 (%100) | **38 (%100)** |
| Ek sınama, ABD 53 | Chromium ve WebKit | 45 (%85) | 48 (%91) | **49 (%92)** |
| 80 yiyecek, bütün fotoğraf | Chromium ve WebKit | 10 (%12) | | 25 (%31) |
| 80 yiyecek, dokunarak | Chromium | 49 (%61) | 64 (%80) | **66 (%82)** |
| | WebKit | 48 (%60) | 64 (%80) | **65 (%81)** |

- **1.2.0 ile karşılaştırma (eski set):** 1.2.0'da üç öneriyle Türk 93/105, ABD 56/59; şimdi dört öneriyle 92–93/105 ve 56/59. İlk sıradaki doğru
  yanıt toplamda 124'ten 121'e indi.
- Türk tarafında karışan yeni komşular: kısır ↔ tabbule, bazlama ↔ naan, mercimek köftesi ↔ falafel, et döner ↔ gyro.
- **Ölçüm bir hata buldu:** ikinci bir yiyeceğe dokununca önceki yerin önerileri bir an ekranda kalıyordu. İlk Chromium ölçümünde bu yüzden 43/80
  çıktı; düzeltmeden sonra yukarıdaki değerler geldi. Hata 1.2.0'da da vardı, 1.3.0 ile düzeldi.

- **Kapsam dışı görsel:** yemek olmayan yeni 12 görselin hiçbirinde öneri çıkmadı; eski kapsam dışı setin 31 görselinin 11'inde çıktı
  (çoğu yemekle ilgili sahne).
- **Sınırlar:** Sınama fotoğrafları temiz ve çoğu tek yemekli; telefonda sofrada çekilmiş fotoğrafta oran daha düşük olabilir. 6 dünya yemeğinin sınama
  fotoğrafı yok, 4 yemekte yalnız 1 eğitim görseli var. Değerler USDA'nın ABD tarifidir; bazı yemekler domuz etli tariftir ve adında yazar.
- Afrika mutfağı ve bu listede olmayan bölgesel yemekler ölçülmedi.

## 4. 64 yeni Türk yemeği ve SigLIP 2 (1.5.0, 2026-12-26)

1.4.0'da kataloğa eklenen 64 Türk yemeği tanıma modeline alındı. Aday sayısı 208'den **272'ye** çıktı: 135 Türk, 73 ABD, 64 dünya mutfağı.
Aynı anda gövde model SigLIP 1 (4 bit, 64 MB) yerine SigLIP 2 (8 bit, 97 MB) oldu; nedeni [gorsel-model.md](gorsel-model.md), "Sıkıştırma".

**Veri.** Eğitim 1.152 fotoğraf (219'u yeni Türk yemekleri), 24 yemek olmayan görsel. Sınama 307 fotoğraf, 12 yemek olmayan görsel. Kaynak yine Wikimedia
Commons; künyeler `scripts/ml/train-set.json`. 64 yemeğin 55'ine eğitim fotoğrafı bulundu; kalanlar yalnız metinle tanınıyor.

**Yöntem.** Üç aşama: önce ilk 71 Türk ve ABD yemeği, sonra onlar sabitken yeni Türk yemekleri (çarpan 0,95), en son dünya mutfağı (çarpan 0,9). Seçim
eğitim fotoğraflarında çapraz doğrulamayla yapıldı (tau 200, lam 0,3, neg 0,1).

**"Tanınamadı" eşiği** ilk öneri için 0,04'ten 0,07'ye çıktı (`MIN_BEST`; `head-train.py cv-esik`, yalnız eğitim fotoğrafları). Kapsam dışı 31 görselde öneri 22'den
13'e indi ve 13'ün 11'i aslında doğru yemekti; sınama fotoğraflarında kaybedilen doğru öneri yok.

**Aynı görünen yemekler.** Et ve tavuk döner dürüm, etli ve etsiz kuru fasulye gibi 6 grup fotoğraftan ayırt edilemiyor. Tek öneri olarak çıkıyor,
türünü kişi seçiyor (`src/data/visionTwins.ts`). Ölçümde ikizin satırı doğru sayılır.

**Sonuç, ekrandaki öneriler arasında** (uygulamanın içinde, gerçek model, Chromium; hiçbir fotoğraf eğitimde yok):

| Set | 1.4.0 | **1.5.0** |
|---|---|---|
| Türk, eski set, 105 | 94 (%90) | **102 (%97)** |
| ABD, eski set, 59 | 56 (%95) | **59 (%100)** |
| Dünya, ek sınama, 163 | 155 (%95) | **159 (%98)** |
| Yeni Türk yemekleri, ek sınama, 53 | 0 | **52 (%98)** |
| Eski Türk yemekleri, ek sınama, 38 | 38 (%100) | 37 (%97) |
| ABD, ek sınama, 53 | 49 (%92) | 50 (%94) |
| TurkishFoods-25, 13 yemek, 260 ¹ | 231 (%89) | **247 (%95)** |
| TurkishFoods-25, yeni 9 yemek, 180 ¹ | 13 (%7) | **160 (%89)** |
| Dokunarak, 80 yiyecek | 66 (%82) | **68 (%85)** |
| Kendiliğinden ayırma, 88 yiyecek | 37 (+9 yanlış) | **48 (+22 yanlış)** |

WebKit'te (iPhone'un tarayıcı motoru) eski set aynı: Türk 102/105, ABD 59/59; dokunarak 67/80, kendiliğinden 48/88 (+22).

¹ Node'da, uygulamanın koduyla.

**İlk sırada doğru** (Node, aynı kod): Türk eski set 69 → 77/105, ABD 52 → 50/59, dünya 140 → 138/163, TurkishFoods 186 → 213/260. ABD ve dünya yemeklerinde ilk
sıra bir miktar geriledi; doğru yemek dört öneri içinde kalıyor.

**Sınırlar**
- Ek sınama setindeki yeni Türk yemeği fotoğrafı az (30 yemek, 53 fotoğraf); en zayıf ölçülen yemekler et sote (12/20) ve lokum (15/20).
- Bağımsız sette yeni yemeklerin yalnız 9'u var; kalanların oranı bilinmiyor.
- Fotoğraflar çoğunlukla temiz ve tek yemekli. Telefonda çekilmiş sofra fotoğrafı ve gerçek telefonda süre **ölçülmedi**.

## 5. Eksik Türk yemekleri ve ortak eğitim (`tabak-labels-4`, 1 Ocak 2027)

TurkishFoods-25'in 25 sınıfından dördü listemizde yoktu: **zeytinyağlı enginar** ve **İzmir köfte** eklendi (274 ad). "Börek" ve "kebap" tek yemek değildir; eğitimde ilgili
etiketlerimizin herhangi biri doğru sayıldı. Yeni adlar etiket dosyasının sonundadır: ayırıcı (`tabak-ayir-2.onnx`) ilk 272 adın sırasıyla eğitildi.

30 Aralık'ta eklenen `tabak-labels-3` yalnız TurkishFoods-25 ile ince ayarlanmıştı; 21 yemeği iyileştirirken benzerlerini ve dünya yemeklerini bozmuştu. `joint-train.py` Commons ve
TurkishFoods-25 fotoğraflarını birlikte görür, `tabak-labels-2`den başlar ve yalnız 36 vektörü değiştirir.

İlk sırada doğru (parantezde ilk dört öneride). Sınama fotoğrafları eğitimde yoktur; eğitimdekilerin yakın kopyaları atıldı.

| Sınama | labels-2 (1.9.0) | labels-3 (30 Aralık) | **labels-4** |
|---|---|---|---|
| Türk, eski set, 105 | 77 (102) | 76 (104) | **77 (103)** |
| Türk, ek set, 38 | 31 (37) | 31 (36) | **31 (37)** |
| ABD, iki set, 112 | 94 (109) | 94 (108) | **94 (108)** |
| Dünya, ek set, 163 | 138 (158) | 129 (158) | **140 (158)** |
| TurkishFoods-25, 21 yemek, 898 | 712 (834) | 795 (869) | **846 (888)** |
| Enginar ve İzmir köfte, 88 | 0 (0) | 0 (0) | **81 (88)** |
| Börek ve kebap grubu, 161 | 124 (157) | 114 (157) | **142 (160)** |
| Yemek olmayan 12 fotoğrafta yanlış öneri | 0 | 0 | **0** |

TurkishFoods-25'in sınaması, eğitimiyle aynı kaynaktan gelir; başka kameralarda kazanç daha küçük olabilir. Veri kümesinin lisansı Apache-2.0'dır, görsellerin tek tek hakları doğrulanmadı.

## 6. Dokunulan yer için yakın plan etiketleri (`tabak-labels-5`, 1 Ocak 2027)

Dokununca modele verilen kare, yemeği çok yakından gösterir; etiketler ise bütün tabak fotoğraflarıyla eğitilmişti. Aynı dosyaya, aynı 274 yemeğin yakın planla düzeltilmiş ikinci vektörleri eklendi (`near`, 8 bit;
dosya 1,12 → 1,50 MB). Orada yemek olup olmadığına eski etiketler karar verir, hangi yemek olduğuna yenileri (`rankTap`, `src/lib/visionScore.ts`). Kod denetçisi, yeni etiketlerin yemek olmayan
yerde de öneri çıkarabileceğini bildirdi; ölçünce 24 dokunuşta 14 öneri çıktı. Eşik bu yüzden eski etiketlerde kaldı.

Eğitim verisi: 330 + 196 sofradan elle işaretli yiyecekler, Food Recognition 2022, CAFSD ve kendi tek yemekli eğitim fotoğraflarımızdan kesilen parçalar (`scripts/ml/ayir/yakin.py`, `README.md`).

Sınama, koşulu önceden yazılmış yeni bir sette bir kez yapıldı (`scripts/ml/plate-sofra2-set.json`). Dokunma noktalarını iki ajan işaretledi, başka iki ajan denetleyip 4'ünü düzeltti.

| Dokununca | Önce | **Şimdi** | Artışın %95 aralığı |
|---|---|---|---|
| Ana küme (35 fotoğraf, 135 yiyecek): doğru yemek ilk sırada | 58 (%43) | **84 (%62)** | +11 … +41 |
| Ana küme: doğru yemek dört öneri içinde | 93 (%69) | **121 (%90)** | +13 … +46 |
| Bütün set (46 fotoğraf, 167 yiyecek): ilk sırada | 71 | **104** | +19 … +50 |
| Bütün set: dört öneri içinde | 110 | **147** | +21 … +58 |
| Yemek olmayan 12 fotoğrafta 24 dokunuş: öneri çıkan | 0 | **0** | |

Ana küme, fotoğrafçısının başka bir fotoğrafı bile etiket eğitiminde olmayanlardır. Noktaları yapay zekâ ajanları işaretledi; gerçek parmak daha kaba dokunabilir.

Uygulamanın içinde, gerçek modelle (fotoğraf galeriden seçilir, noktaya dokunulur):

| | Yiyecek | İlk sırada | Dört öneri içinde |
|---|---|---|---|
| Yeni set, ana küme (Chromium) | 135 | 83 | **121** |
| Yeni set, bütünü (Chromium) | 167 | 103 | **148** |
| Geliştirme seti (Chromium / WebKit) | 77 | 62 / 64 | **75 / 75** |

Bu ölçüm bir hata da buldu: köşedeki yiyeceğe dokunan kişi "Fotoğrafı kaldır" düğmesine basıyordu. Dokunarak seçerken köşe düğmeleri artık gizlenir.

## Komutlar

`W` geçici çalışma klasörüdür. Adımlar yarıda kalırsa sürer. Commons içeriği değişebilir; birebir aynı küme için `train-set.json` başlıkları esastır.
`final` ve `eval`, `scripts/ml/text-labels.json` dosyasını metin tabanı sayar. `final` çıktısı `W/siglip-labels-head.json`, `public/models/tabak-labels-2.json` üzerine kopyalanır.
Etiketler değişirse `tabak-ayir-2.onnx` de yeniden üretilir (`scripts/ml/ayir/README.md`): etiket vektörleri o dosyanın da içindedir.

```
node scripts/ml/head-fetch.mjs W                     # seçim ve indirme (dakikada ~10 istek)
python scripts/ml/head-sheets.py W/photos/train W/sheets  # gözle ayıklama sayfaları → W/review.json
node scripts/ml/head-manifest.mjs W                  # train-set.json
node scripts/ml/head-embed.mjs W/photos/train W/train.bin        # holdout, neg-train, neg-test, eval/photos → eval-wasm.bin için de
python scripts/ml/head-hash.py W/hash.json eval/photos W/photos/train W/photos/holdout
python scripts/ml/head-train.py W cv | cv-dunya | cv-yeni | cv-esik | final | eval
python scripts/ml/joint-train.py egit --commons W --tf T    # .vitest/etiketler.json (labels); yakın plan için sonra ayir/yakin.py
python scripts/ml/joint-train.py olc --commons W --tf T --etiket A.json B.json
node scripts/ml/segment-embed.mjs W --part 0/1 --auto
python scripts/ml/segment-score.py W [etiket_dosyası]
node scripts/ml/segment-time.mjs W
```

## Daha çok fotoğrafla eğitim: eldeki ve bulunabilen (2 Ocak 2027)

Kullanıcının önerisi: internetten bulunabildiğince çok Türk yemeği fotoğrafıyla eğitmek.

- Bugün: Commons eğitim setinde 135 Türk yemeğine 477 fotoğraf düşüyor; ortanca **4**, en çok 9, **16 yemekte hiç yok** (`scripts/ml/train-set.json`). TurkishFoods-25 bunun dışında 21 yemeğe ek fotoğraf verir.
- Bulunabilen: Openverse'te ticari kullanıma ve değiştirmeye açık lisansla arama sonucu sayısı (12 yemek; site istek sınırına gelince bırakıldı): karnıyarık 14, imam bayıldı 7,
  mercimek çorbası 17, lahmacun 100, içli köfte 11, çiğ köfte 22, menemen 125, iskender 18, mantı 31, kısır 1, sütlaç 38, künefe 51. Ortanca 20. Sonuçlar elenmedi: menemen aynı zamanda bir ilçe adıdır,
  bir kısmı eğitim ve sınama setlerinde zaten vardır.
- Yapılmadı: toplama ve eğitim. Kazancı ancak yeni bir sınama setiyle söylenebilir.
