# Tabaktaki yiyecekleri kendiliğinden ayırma

Son güncelleme: 2027-01-02. Soru: telefonda çalışacak bir yöntem tabaktaki farklı yiyecekleri kendiliğinden bulup sınırını çizebilir mi?

## 2 Ocak 2027: gerçek bir lokanta tepsisinden çıkan iki kural

Kullanıcının iPhone'undaki ilk tepside iki açık hata vardı: mercimek çorbasının üstündeki biber ve nane ayrı yemek diye soruldu, közlenmiş domatese domuz sosisi önerildi.

Dört setle bakıldı (dev, fresh, sofra, sofra3: 187 fotoğraf, 404 soru). Setler daha önce ölçüldüğü için bu, başarı kanıtı değil, zarar denetimidir.

| Kural | Soru | Seçeneklerde bulunan gerçek yiyecek | Karar |
|---|---|---|---|
| Adından emin olunmayan bölge, daha büyük **herhangi bir** yemeğin içindeyse sorulmaz | 404 → 374 | 521 → **515** | Alınmadı: bulgurun üstündeki tavuk gibi gerçek yiyecekler kayboldu |
| Aynısı, yalnız **çorba ve içecek** içinde (`LIQUID`) | 404 → 404 | 521 → 521 | Alındı; bu setlerde böyle bir durum yok, yararı ölçülmedi |
| Domuzlu yemek yalnız en olası adsa seçenek olur | 404 → 404 | 521 → 521 | Alındı: 49 domuzlu seçenek elendi, hiçbiri tabaktaki yemek değildi |

Fotoğrafın aslı elde olmadığı için düzeltme o tepside birebir denenmedi; ekran görüntüsünden kesilen kopyada model o bölgeyi hiç çıkarmadı. Durum birim testinde taklit ediliyor (`visionparts.test.ts`).
Bu iki kural tanıma oranını yükseltmez.

## 2 Ocak 2027: iki aday daha denendi, ikisi de alınmadı

Uygulamadaki tabak analizi 1.10.0'daki gibi kaldı (`tabak-ayir-2`, adlandırma kuralı aynı). Aynı çalışmanın dokunarak tanımaya yararı ise kanıtlandı ve alındı: [kendi-model.md](kendi-model.md), bölüm 6.

Hazırlık: 180 başka kişinin 196 sofrası (Commons ve Flickr) ajanlarca kutuyla işaretlendi, başka ajanlarca denetlendi (`scripts/ml/ayir/sofra2-egitim.json`). Kabul koşulları ölçümden önce setlerin içine yazıldı.

| Aday | Sınama | Doğru yazılan ad | Yanlış yazılan ad | Soru | Ekranda | Karar |
|---|---|---|---|---|---|---|
| A: ayırıcı 526 sofrayla yeniden eğitildi, yakın plan etiketleri ve yeni kural | sofra2 ana küme, 35 fotoğraf (135) | 55 → 60 [−3 … +15] | 2 → 4 | 85 → 82 | 106 → 113 | Koşul tutmadı |
| B: eski ayırıcı, yakın plan etiketleri ve yeni kural | **sofra3, 83 fotoğraf (226)** | 121 → 122 [−9 … +12] | 11 → **3** [−15 … −3] | 164 → **174** [−5 … +27] | 196 → **205** [+3 … +17] | Soru arttı, koşul tutmadı |
| B | ayarda kullanılmamış altı set, 317 fotoğraf (927) | 480 → **501** [+5 … +39] | 51 → **33** [−32 … −9] | 648 → 633 [−43 … +14] | 794 → **824** [+17 … +48] | |

- **Ayırıcıyı daha çok sofrayla eğitmek işe yaramadı:** kural aynı kalınca önceki beş sette doğru 336 → 345, yanlış 50 → 53, soru 433 → 474.
- **B toplamda daha iyi görünüyor** ama iki çekince var: sofra2 sonucu görüldükten sonra seçildi ve onun için kurulan yeni sette "soru artmasın" koşulunu tutturamadı. Koşul sonradan gevşetilmedi. Yanlış yazılan ad
  azalırken o yiyeceklerin bir bölümü soruya dönüşüyor. Kural: `30 × yakın plan benzerliği + 0,35 × ln(olasılık)`, yazma payı %60, sorma payı %25, mevsim salata hep sorulanlardan çıkar; uygulamada adı olmayan
  yiyecekler de paydan alır.
- sofra3'ün 18 fotoğrafı Türk ve komşu mutfaktan; kalanı Batı kahvaltısı ve öğün tabağı. Türk sofrası için tek başına kanıt değildir.
- Setleri kim kurdu: seçen, iki kör etiketleyici, hakem ve bağımsız denetçi ayrı ajanlardı. Denetçi sofra3'te kesin yanlış etiket bulmadı, 17 etiketi tartışılabilir saydı, eğitimde başka fotoğrafı olan bir kişiyi buldu (çıkarıldı).
  Food Recognition 2022, CAFSD ve TurkishFoods-25'in fotoğrafçıları bilinmediği için orada yalnız görüntü benzerliğine bakılabildi.
- sofra2 ve sofra3 de artık ölçüldü; sonraki iddia yine yeni fotoğraf ister.

## Ocak 2027: ayırıcı gerçek Türk sofralarıyla yeniden eğitildi (`tabak-ayir-2`)

İlk ayırıcının eğitiminde Türk sofrası yoktu. Wikimedia Commons'ta bir kişinin (E4024) özgür lisansla yüklediği 330 Türk sofrası fotoğrafı elle işaretlendi: 1.303 kutu, 1.143 yiyecek bölgesi, 89 ayrı yemek.
Kutuların içindeki yiyeceğin sınırını SAM çizdi. İki ağ bu fotoğraflarla dörder tur daha eğitildi (örneklerin %30'u sofra, kalanı eski veri; yerel ekran kartı, ağ başına 3 dakika). Dosya boyutu, hız ve
adlandırma kuralı aynı kaldı.

| Set (yiyecek) | Doğru yazılan ad | Yanlış yazılan ad | Soru | Ekranda (ad ya da seçenek) |
|---|---|---|---|---|
| **Yeni sofra seti, 39 fotoğraf (132)** | 50 → **64** [+6 … +22] | 5 → 6 [−3 … +5] | 86 → 91 [−14 … +24] | 98 → **109** [+3 … +20] |
| Taze set, 42 fotoğraf (166) | 78 → **94** [+6 … +27] | 9 → 6 [−7 … 0] | 96 → 90 [−19 … +8] | 134 → **145** [+2 … +24] |
| Zor set, 81 fotoğraf (158) | 83 → 84 | 8 → 9 | 119 → 135 | 137 → **146** |
| Kör set, 26 fotoğraf (78) | 46 → 47 | 17 → 17 | 52 → 58 | 67 → 69 |
| Geliştirme seti, 23 fotoğraf (77) | 47 → 47 | 8 → 12 | 57 → 59 | 66 → 71 |
| **Toplam, 211 fotoğraf (611)** | 304 → **336** [+14 … +52] | 47 → 50 [−6 … +14] | 410 → 433 [−7 … +52] | 502 → **540** [+25 … +55] |

Soldaki sayı `tabak-ayir-1`, sağdaki `tabak-ayir-2`; kural ve etiketler aynı. Köşeli ayraç %95 aralığıdır (fotoğraflar yeniden örneklenerek).

**Düzeltme (1 Ocak 2027).** Bu tablo ilk yazıldığında 645 yiyecekte 316 → 352 diyordu ve "eğitim ve sınama arasında ortak fotoğraf yok" deniyordu; ikincisi yanlıştı. Bağımsız denetçi, 12 sınama
fotoğrafının kendisini ya da aynı sofrasını etiket eğitiminde (`scripts/ml/train-set.json`) buldu (sofra 8, kör 2, zor 1, geliştirme 1). Artık işaretliler (`egitimde_esi_var`) ve ölçülmüyorlar; yukarıdaki sayılar onlarsızdır.
Kazanç duruyor, biraz küçüldü.

**Dürüst okuma**

- Kazanç Türk sofralarında; karışık ve yabancı tabaklarda yazılan ad değişmedi. Daha çok yiyecek bulunduğu için **toplam soru da biraz arttı**.
- Sofra seti (`scripts/ml/plate-sofra-set.json`) hiçbir model çalıştırılmadan etiketlendi ve kabul koşulu ölçümden önce dosyanın içine yazıldı. **Sete iki kez bakıldı:** ilk bakışta yeni ayırıcıyla birlikte
  yeni eşikler denendi ve koşul tutmadı (aşağıda). İkincisinde yalnız ayırıcı değişti, kural 1.10.0'ın önceki hâliydi; koşulların hepsi tuttu. Arada hiçbir ayar yapılmadı.
- Ayırıcının yeni eğitim fotoğraflarının hepsi tek kişiden. Sofra setinde bu kişinin fotoğrafı yok; öteki dört setteki 16 fotoğrafı çıkarılınca da kazanç duruyordu (ad 292 → 326 / 598).
- Eğitime katılmayan doğrulama fotoğraflarında (Food Recognition 2022) bölge kalitesi aynı: maske AP50 0,661 → 0,650 ve 0,660 → 0,655.
- Gerçek uygulamanın içinde (Chromium, 1024 piksele küçülen fotoğraf; işaretli 8 fotoğraf dahil) sofra seti: 75 doğru, 7 yanlış, 105 soru, seçeneklerle 126, ekranda 129 / 151.
- Tek yemekli 164 fotoğrafta gerileme yok: doğru adın liste açılmadan göründüğü fotoğraf 155 → 156.
- Etiketleri ve kutuları tek kişi (Claude) yazdı; küçük etiket hataları olabilir.

**Denenip alınmayan:** adlandırma eşikleri, eğitimden ayrılan 69 sofra ve geliştirme setiyle yeniden seçildi (benzerlik 12, olasılık 0,85, yazma payı %70, sorma payı %55; mevsim salata ve sahanda yumurta
sorulmadan yazılabilsin, sucuk ve karnıyarık hep sorulsun). Yanlışı azalttı (toplam 47 → 28) ama doğru yazılan adı da düşürdü (sofra 56 → 61, öteki dört set 260 → 242). Aynı kişinin fotoğraflarıyla seçilen
eşik başka fotoğraflara taşınmadı.

Eğitimi yineleme: `scripts/ml/ayir/README.md`, "Türk sofraları". Ölçüm: `node scripts/ml/tray-audit.mjs sofra <fotoğraf klasörü>` (`--splitter <dosya>` başka ayırıcıyı ölçer).

## Ocak 2027: adı iki bilgi birlikte veriyor (`tabak-ayir-1` ile)

Ayırıcı her bölge için bir olasılık, yakın plan da bir benzerlik puanı verir. 30 Aralık'tan beri ayırıcı karar veriyor, yakın plan yalnız sırayı değiştiriyordu. Artık ikisi tek puanda
birleşiyor (`nameParts`, `src/lib/visionParts.ts`): `20 × benzerlik + 0,7 × ln(olasılık)`. Payı %50'yi geçen ad yazılır, geçmeyen sorulur; ilk üç adın toplam payı %35'in altındaysa bölge
sorulmaz. Dört seçenekte ayırıcının ilk iki, yakın planın ilk adına da yer ayrılır.

| Set (yiyecek) | Doğru yazılan ad | Yanlış yazılan ad | Soru | Ekranda (ad ya da seçenek) |
|---|---|---|---|---|
| **Taze set, 42 fotoğraf (166)** | 62 → **78** [+6 … +25] | 14 → **9** [−11 … 0] | 129 → **96** [−48 … −18] | 134 → 134 [−8 … +7] |
| Zor set, 81 fotoğraf (157) | 72 → **82** [+3 … +17] | 11 → 8 [−8 … +2] | 146 → **119** [−41 … −14] | 140 → 136 [−10 … +2] |
| Kör set, 28 fotoğraf (88) | 47 → 49 [−4 … +8] | 17 → 17 [−5 … +5] | 73 → **59** [−23 … −6] | 78 → 76 [−8 … +4] |
| Geliştirme seti, 24 fotoğraf (80) | 45 → 49 [0 … +9] | 10 → 8 [−8 … +4] | 66 → 59 [−15 … +1] | 75 → **69** [−10 … −2] |
| **Toplam (491)** | 226 → **258** | 52 → **42** | 414 → **333** | 427 → 415 |

Soldaki sayı yayındaki kural ve `tabak-labels-3`, sağdaki yeni kural ve `tabak-labels-4`. Köşeli ayraç, farkın fotoğraflar yeniden örneklenerek bulunan %95 aralığıdır.

**Dürüst okuma**

- Kazanç daha çok adı doğru yazmak ve daha az sormaktır; **bulunan yiyecek sayısı artmadı**, üç eski sette biraz azaldı.
- Ayarlar, eğitimde kullanılmamış 2.687 etiketli fotoğraf ve geliştirme setiyle seçildi. Ondan önce bir kez kör ve zor setin toplamına bakılarak başka bir ayar denenmişti; büyük geliştirme verisinde
  yanlışı 146'dan 233'e çıkardığı görülünce bırakıldı. Kör ve zor set bu yüzden bağımsız kanıt sayılmaz.
- Taze set (`scripts/ml/plate-fresh-set.json`) model çalıştırılmadan etiketlendi. Bu kural için kabul şartı ölçümden önce yazıldı. Set daha önce bir kez etiket dosyalarını karşılaştırmak için
  kullanılmıştı; ölçümden sonra seçeneklerin sırası geliştirme setine bakılarak değişti (taze sette ekranda 131 → 134; yazılan adlar aynı). **Bundan sonraki iddia yeni fotoğraf ister.**
- Uygulama fotoğrafı 1024 piksele küçültür; aynı ölçüm küçültülmüş taze fotoğraflarla yinelendi: doğru 60 → 75, yanlış 14 → 8, soru 126 → 99, ekranda 134 → 131. Gerçek tarayıcıda: 75 doğru, 6 yanlış, 101 soru. Sıkıştırmadaki küçük
  farklar sınırdaki kararları değiştirebiliyor: aynı fotoğrafın iki kopyası her zaman aynı cevabı vermez, toplamlar tutar.
- Büyük geliştirme verisinde yeni kural eskisinden iyi değil (doğru 1.557 → 1.650, yanlış 146 → 191). O fotoğraflar ayırıcının eğitimiyle aynı kaynaklardan geldiği için ayırıcı orada zaten
  güçlü; kazanç yabancı fotoğraflarda çıkıyor.

Bu turda denenip **alınmayanlar**:

| Deneme | Sonuç |
|---|---|
| Görsel modeli 143.513 yiyecek parçasıyla yeniden eğitmek (LoRA, 3.000 adım, 30 dk, yerel ekran kartı) | Eğitime benzeyen görülmemiş parçada 81,6 → %86,0; ama üç tabak setinde ilk ad 258 → 255 / 328. 97 MB'ı yeniden indirtmeye değmez |
| Etiketleri ve birleşimi gerçek bölgelerle eğitmek | Parçada %60 → %84; tabaklarda 250–258 / 328, kazanç yok |
| Yazılan ada ayrı bir güven hesabı (lojistik, 9 girdi) | Düz puandan iyi değil (AUC 0,778 / 0,799) |
| Yalnız etiketleri değiştirmek (`tabak-labels-4`) | Tek yemekte belirgin kazanç ([kendi-model.md](kendi-model.md)), tabakta ilk ad 116 → 113 / 166 |

Yeniden ölçme: `node scripts/ml/tray-audit.mjs dev|blind|hard|fresh|sofra|sofra2|sofra3 <fotoğraf klasörü>` (ikinci kez `--score` eklenince fotoğraflar yeniden okunmaz; `--old` 2 Ocak 2027'nin iki kuralı olmadan puanlar; sofra setlerinde klasör `eval/sofra*/sinama`).

## 1.6.0'daki sonuç

**Kısa sonuç:** 1.6.0'da pencere taramasının yerini, kendi eğittiğimiz küçük bir **segmentasyon** ağı aldı (19 MB, SigLIP 2'nin üstünde). Yiyeceğin çevresini
çiziyor; emin olduğu yiyeceğin adını yazıyor, emin olmadığında "Bu hangisi olabilir?" diye en çok üç ad soruyor.

| | 1.5.0 | **1.6.0** |
|---|---|---|
| Kör set (28 fotoğraf, 88 yiyecek): adı doğrudan yazılan | 48 (%55) | 47 (%53) |
| Kör set: yanlış yazılan ad | 22 | **19** |
| Kör set: adı yazılan ya da sorulan seçenekler içinde olan | 48 (%55) | **68 (%77)** |
| Kör set: ekranda bir dokunuşla eklenebilen | 51 (%58) | **71 (%81)** |
| Zor set (82 fotoğraf, 160 yiyecek): yanlış yazılan ad | 29 | **10** |
| Zor set: ekranda bir dokunuşla eklenebilen | 125 (%78) | **144 (%90)** |

**Dürüst okuma:** model daha çok yiyeceği "emin olarak" adlandırmıyor; kör sette bu sayı bir azaldı. İlerleme, yanlış adların azalmasında ve eskiden hiç
gösterilmeyen yiyeceklerin artık soruyla ekrana gelmesinde. Fotoğraf başına kör sette 2,5, zor sette 1,7 soru çıkıyor. Kör sette 88 yiyeceğin 17'si hâlâ
hiçbir biçimde ekrana gelmiyor.

Bütün sayılar uygulamanın içinde, gerçek modelle, Chromium'da ölçüldü. iPhone'un tarayıcı motorunda (WebKit) kör set: 47 ad, 20 yanlış, seçeneklerle 68, ekranda 71. Hiçbir ad kendiliğinden öğüne eklenmez.

## Zor set: yemek türüne göre

82 fotoğraf bilerek zor seçildi. Etiketler model çalıştırılmadan yazıldı (`scripts/ml/plate-hard-set.json`; fotoğraflar depoda değil).

| Grup | Yiyecek | Adı doğrudan yazılan: 1.5.0 → 1.6.0 | Yanlış ad | Ekranda eklenebilen |
|---|---|---|---|---|
| Türk yemekleri | 46 | 18 → 13 | 5 → 1 | 32 → **39** |
| Çorbalar | 21 | 11 → 9 | 6 → 1 | 17 → 19 |
| Karışık tabaklar | 33 | 18 → 19 | 9 → 6 | 20 → **27** |
| Salatalar | 19 | 12 → 8 | 0 → 2 | 18 → 19 |
| Ev yemekleri | 41 | 34 → 18 | 9 → 0 | 38 → 40 |
| **Toplam** | **160** | **93 → 67** | **29 → 10** | **125 → 144** |

Yeni sürüm daha az iddia ediyor: ev yemeklerinde 16 doğru adı artık yazmıyor, soruyor. Karşılığında dokuz yanlış adın hepsi kalktı.

## Yöntem

- Görsel model fotoğrafı 14×14 parçaya bölerek **bir kez** okur. `public/models/tabak-ayir-2.onnx` bu parçaları alır; 24 sorguyla her yiyecek için bir puan,
  56×56'lık bir maske ve 272 yemeğe dağılmış ad olasılığı verir. Masaüstünde tek çekirdekte 38 ms sürer.
- Dosya iki ağın ortak oyudur: bölgeleri birincisi çizer; ikincisi aynı bölgeyi bulduysa ad oyunun yarısı onundur. Eski etiketlerimiz de oya katılır.
- Her bölge bir de yakından okunur; adı ayırıcının olasılığı ile yakın planın benzerliği birlikte verir (`20 × benzerlik + 0,7 × ln(olasılık)`, `nameParts`). Payı %50 ve üstü olan ad yazılır, %35 ve üstü dört
  seçenekle sorulur, altı gösterilmez. Yakın plan okunamazsa eski kural geçerlidir: olasılık 0,85 ve üstüyse yazılır, altındaysa üç seçenekle sorulur, üçünün toplamı 0,35'in altındaysa gösterilmez.
- Beş ad **her zaman sorulur**, çünkü geliştirme setlerinde model emin görünürken bu adların en az yarısı yanlıştı: lavaş, mevsim salata, bratwurst, sahanda
  yumurta, vanilyalı dondurma.
- Tek yemek de parçalara ayrılabildiği için bütün fotoğrafın ilk tahmini "Hepsi tek yemekse" satırında ayrıca durur. Tek yemekli 471 fotoğrafta doğru ad
  30 kez katlanmış listenin içinde kalıyordu, şimdi 15 kez.
- Kod: `src/lib/visionParts.ts`, `src/workers/vision.worker.ts`, `src/components/VisionSuggestions.tsx`. Eğitim: `scripts/ml/ayir/README.md`.
- **Alan, hacim veya gram çıkmaz.** Maske yalnız yiyeceğin yerini gösterir.

## Denenen segmentasyon modelleri

### Bölge kalitesi: kendi ağımız ve RF-DETR

Aynı eğitim verisi, aynı 600 doğrulama fotoğrafı (Food Recognition 2022), tek sınıf "yiyecek":

| Model | Kutu AP50 | Maske AP50 | En iyi F1 (maske) | Ek dosya |
|---|---|---|---|---|
| [RF-DETR-seg-nano](https://huggingface.co/Roboflow/rf-detr-seg-nano) (Apache-2.0), 900 adım ince ayar | **0,692** | **0,673** | **0,681** | 33 MB, kendi gövdesiyle |
| Bizim ağ | 0,658 | 0,632 | 0,662 | 19 MB, adlandırma dahil |

RF-DETR'nin çizimi biraz daha iyi. Ama aynı adlandırmayla tabaktaki yiyecekte fark yaratmıyor: 80 yiyecekte 52 doğru ve 73 yanlış, bizimki 56 ve 67 (eşik 0,4);
NutriMass'te ikisi eşit. İkinci bir görsel gövdenin indirme ve bekleme bedelini karşılamadığı için eklenmedi. RF-DETR tam eğitilmedi (bir geçiş 72 dakika
sürüyordu); daha uzun eğitim farkı büyütebilir.

### Hazır modeller ve önceki sürümler

Bütün satırlar aynı fotoğraflarda. Bu tabloda yalnız doğrudan yazılan ad sayılır. Eşikler yalnız ayar setinde (24 tabak, 80 yiyecek) ve NutriMass'ta seçildi. "+": fotoğrafta olmadığı hâlde önerilen ad.

| Yöntem | Ayar seti, 80 yiyecek | **Kör set, 88 yiyecek** | İndirme | Telefona uygun mu? |
|---|---|---|---|---|
| 1.4.0: SigLIP 1, 4 bit, pencereler | 38 (+22) | 37 (+9) | 64 MB | Evet |
| 1.5.0: SigLIP 2, 8 bit, pencereler | 44 (+21) | 48 (+22) | 108 MB | Evet |
| **1.6.0: SigLIP 2 + kendi segmentasyon ağımız** | **45 (+11)** | **47 (+19)** | 121 MB | Evet |
| Grounding DINO tiny kutuları + bizim etiketler | 45 (+13) | 38 (+13) | yaklaşık +172 MB | Hayır: ikinci büyük model |
| OWLv2 base kutuları + bizim etiketler | 37 (+14) | 38 (+19) | yaklaşık +155 MB | Hayır: girişi 18 kat büyük |
| OWLv2 base, yemek adlarıyla doğrudan | 28 (+72) | 15 (+12) | yaklaşık 155 MB | Hayır |
| SlimSAM + bizim etiketler (önceki deneme) | 46 (+108) | ölçülmedi | +14 MB | 10 sn'lik kodlayıcı |
| Qwen3-VL 4B, 4 bit (yerel görsel-dil modeli) | 61 (+92) | 59 (+142) | yaklaşık 2,5 GB | Hayır: ekran kartında 9 sn |
| Qwen3-VL 2B | 21 (+181) | yarıda kesildi | yaklaşık 4 GB | Hayır |

- Nesne bulucular ve Qwen ekran kartında (RTX 4060 Laptop) ölçüldü. İndirme boyutu parametre sayısından 8 bit için hesaplandı; bu modeller tarayıcıda denenmedi.
- Grounding DINO daha az yanlış ad veriyor ama kör sette 9 yiyecek daha az buluyor. İkinci bir büyük modelin indirme ve bekleme bedelini karşılamıyor.
- Yalnız yer bulan modeller için ad verme işi yine bizim etiketlerde; asıl zorluk yeri bulmak değil, küçük parçayı doğru adlandırmak.

Bakılıp ölçülmeyenler: SAM 3 / 3.1 (erişim izni ister, 3,5 GB), `vil-uob/sam3-litetext-l` (2,4 GB), EdgeTAM ve SAM 2.1 tiny (yalnız sınır çizer, ad vermez;
SlimSAM ile aynı eksik), EfficientSAM3 (lisansı yok), FastVLM (ticari kullanıma kapalı).

### Uygulamaya alınmayan kendi denemelerimiz

| Deneme | Sonuç (ayar seti / NutriMass) |
|---|---|
| Emin olunmayan bölgeye yakından ikinci bakış (model bir kez daha çalışır) | 47 (+12) / 121 (+37): kazanç küçük, bekleme iki katı |
| Bütün fotoğrafın puanını bölge adlarına katmak | Üç sette toplam 241 → 246 doğru, 63 → 66 yanlış: fark yok |
| "Emin" demek için yiyecek puanı ya da bütün fotoğrafla uyum koşulu | Aynı doğruda daha az yanlış vermedi |
| Eşik 0,75 | Kör sette 49 (+28): yanlış fazla |

### Gövde modeli: SigLIP 1 mi, SigLIP 2 mi, daha büyük giriş mi?

Aynı eğitim, sıkıştırılmamış modeller, ilk 4 öneride doğru sayısı:

| | SigLIP 1, 224 px | SigLIP 2, 224 px | SigLIP 2, 384 px (3 kat hesap) |
|---|---|---|---|
| Türk, eski set (105) | 99 | **100** | 100 |
| ABD, eski set (59) | 56 | **59** | 59 |
| TurkishFoods-25, önceden bilinen 13 yemek (260) | 239 | **241** | 246 |
| TurkishFoods-25, yeni 9 yemek (180) | 165 | **171** | 169 |
| Tabak ayırma, NutriMass (165) | 94–96 (+75) | 94 (+82) | 105 (+88) |

384 px'in kazancı küçük, bekleme süresi üç kat; 224 px seçildi. Sıkıştırma ölçümü: [gorsel-model.md](gorsel-model.md).

## Kör set ve ne kadar kör olduğu

28 Wikimedia Commons fotoğrafı; yiyecekler **model çalıştırılmadan önce** gözle etiketlendi. Başlık, lisans, kişi ve adresler
`scripts/ml/plate-blind-set.json` içinde, fotoğraflar depoda değil. Etiketleyen tek kişi (Claude) olduğu için küçük etiket hataları olabilir.

Bu sette 1.6.0'ın üç ayarı ölçüldü, hepsi burada:

| Ayar | Doğru | Yanlış | Seçeneklerle birlikte |
|---|---|---|---|
| İlk ölçüm: eşik 0,85, sorulacak adlar listesi yok | 50 | 29 | 67 |
| Eşik 0,75, liste var | 49 | 28 | 66 |
| **Yayımlanan: eşik 0,85, liste var** | **47** | **19** | **68** |

Liste ve eşik öteki üç setle (24 tabak, NutriMass, zor set) seçildi, kör setin hatalarına bakılarak değil. Ama ilk kör sonuç yanlış adın arttığını gösterdiği
için bu düzeltmeye gidildi; set 1.4.0 ve 1.5.0'da da ölçülmüştü. **Artık tam anlamıyla kör sayılmaz.** Zor set de son eşik seçiminde kullanıldı. Bir
sonraki sürüm yeni fotoğraflarla ölçülmeli.

## Tek yemekli fotoğrafta bağımsız sınama

TurkishFoods-25 test bölmesinden, kataloğumuzla birebir eşleşen 13 yemeğin her birinden rastgele 20 fotoğraf (260). Bu fotoğraflar eğitimde
kullanılmadı. **247'sinde (%95) doğru yemek ilk 4 öneride** (1.4.0: 231), 213'ünde (%82) ilk sırada (186). En zayıflar: karnıyarık ve taze fasulye 17/20.
Yeni eklenen yemeklerden sette bulunan 9'u için 180 fotoğrafın 160'ı (%89); en zayıflar et sote 12/20, lokum 15/20. Veri
setinin yeniden dağıtım izni belirsiz olduğu için yalnız ölçümde kullanıldı; fotoğraflar depoda yok.

## Sınırlar

- Üst üste binen, sosa gömülü ve küçük yiyecekleri (garnitür, zeytin) kaçırabilir.
- Yalnız tanıdığı 274 yemeği sorar. Listede olmayan bir yiyeceğe benzer bir ad yakıştırabilir; kalan yanlışların çoğu budur.
- **Dokunarak tanıtma** 80 yiyeceğin 69'unu (%86) öneriler arasına getiriyor; 1.5.0'da 68'di, yani değişmedi.
- Süre gerçek telefonda **ölçülmedi**; Android öykünücüsünde bütün inceleme 5–10 sn sürdü.
- Eğitim verisinden CAFSD'nin görselleri webden toplanmış; lisansı CC BY 4.0 yazıyor ama görsellerin tek tek hakları doğrulanmadı. Görseller dağıtılmıyor.

## Yeniden üretme

Uygulama içinde (`VISION_BLIND`: fotoğraf klasörü, `VISION_PLATES`: etiket dosyası, varsayılanı kör set):

```powershell
$env:VISION_E2E = '1'; $env:VISION_BLIND = '<klasör>'; $env:VISION_PLATES = 'scripts/ml/plate-hard-set.json'; npx playwright test vision -g "kendiliğinden"
```

Eğitim ve RF-DETR karşılaştırması: `scripts/ml/ayir/README.md`. Hazır nesne bulucular (`owl` veya `dino`; ekran kartı gerekir):

```powershell
python scripts/ml/plate-detect.py dino scripts/ml/plate-set.json=eval/plates scripts/ml/plate-blind-set.json=<kör klasör>
```
