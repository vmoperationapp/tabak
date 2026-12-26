# Fotoğraftan yemek önerisi: cihazda görsel model denemesi

Tarih: 2026-11-30, son ölçüm 2026-12-25. Amaç: ücretsiz, cihazda (tarayıcıda) çalışan bir modelin yaygın Türk yemeklerini
fotoğraftan önerecek kadar iyi olup olmadığını küçük bir örnek setle sınamak. Kural: sahte tanıma
sonucu üretmemek; model yeterli değilse yalnız fotoğraf + elle giriş akışını bırakmak.

> **Güncel durum (1.6.0, 2026-12-26):** Model artık SigLIP 2 base (8 bit, 97 MB), uygulamanın kendi adresinden iner; aday sayısı 272, ekranda 4 öneri var. Doğru yemek bu
> dördün içinde: Türk 102/105 (%97), ABD 59/59, dünya mutfağı 159/163 (%98). Tek yemek tanıma 1.6.0'da değişmedi; tabağı ayıran yeni ağ (19 MB): [tabak-analizi.md](tabak-analizi.md). Yöntem ve veri: [kendi-model.md](kendi-model.md), 4. bölüm. Aşağıda "Sıkıştırma" bölümü
> güncel modeli anlatır; gerisi yalnız metin gömmeli ilk sürümün (1.1.0) ölçümüdür ve karşılaştırma tabanı olarak durur.

## Sıkıştırma (1.5.0)

Önceki 4 bitlik dosya küçüktü ama fotoğraf özetini bozuyordu. Aynı SigLIP 1 modelinin sıkıştırılmamış hâline ne kadar benzediği (kosinüs, 1 = aynı):

| Biçim | Boyut | Benzerlik |
|---|---|---|
| 1.4.0'daki hazır 4 bit dosya | 64 MB | 0,97 |
| 4 bit, 32'lik blok | 69 MB | 0,978 |
| 4 bit, 16'lık blok | 83 MB | 0,988 |
| Karışık 4 ve 8 bit | 90–98 MB | 0,992–0,995 |
| **8 bit, 128'lik blok (seçilen)** | **97 MB** | **0,9994** |

- Süre aynı: bu bilgisayarda tek iş parçacığıyla fotoğraf başına yaklaşık 1,2 sn (4 bit 1,21; 8 bit 1,17). Bellek 344 MB'tan 455 MB'a çıkıyor.
- Dosyayı `scripts/ml/model-export.py` üretir (`onnx-community/siglip2-base-patch16-224-ONNX`, sürüm sabit). Beş parça hâlinde `public/models/siglip2-1/`
  altındadır; GitHub'ın dosya sınırı ve yarıda kalan indirmenin sürmesi için bölündü.
- İndirme (`src/lib/visionDownload.ts`): biten parça yeniden inmez, sonunda SHA-256 denetlenir, bozuk dosya saklanmaz. Eski 64 MB'lık model yenisi inince silinir.
- Eski sürümde özelliği açmış kişiye habersiz 121 MB indirilmez; ilk fotoğrafta sorulur.

## Yöntem

- **Sıfır atış (zero-shot) eşleştirme.** Katalogdaki 71 Türk mutfağı kaydı ve 73 USDA yemeği (yağ, sos, şeker gibi tek başına
  fotoğraflanmayan kalemler hariç) İngilizce betimlenir (`src/data/visionLabels.ts`); her biri için 3
  istem (`scripts/vision-labels.mjs`) metin kodlayıcıdan geçirilip ortalaması alınır. Bu metin
  gömmeleri derleme sırasında bir kez hesaplanır (bugün `scripts/ml/text-labels.json`, 594 KB).
- Cihazda yalnız görüntü kodlayıcı çalışır; fotoğrafın gömmesi ile 144 etiket arasındaki kosinüs
  benzerliğine göre en olası 3 yemek önerilir. En iyi skor 0,04'ün altındaysa "tanınamadı" denir.
- Fotoğraf cihazdan çıkmaz. Model dosyası kullanıcı özelliği açınca Hugging Face'ten bir kez indirilir
  (sürüm sabit), ONNX Runtime WASM uygulamayla aynı adresten gelir; sonra çevrimdışı çalışır.

## Örnek set

Wikimedia Commons'tan indirilen 512 px görseller. Telif ve gizlilik nedeniyle depoya girmez
(`eval/photos/` .gitignore'da); ölçülen dosyaların başlık ve lisansları `scripts/eval-set.json` içindedir.

- **Son ölçüm: 164 görsel, 61 yemek** (105 görsel ve 37 yemek Türk, 59 görsel ve 24 yemek ABD mutfağı).
- Ayıklama model sonuçları görülmeden, gözle ve özgün başlıkla yapıldı. Çıkarılanlar: yemek olmayan sahne,
  yanlış etiketlenmiş yemek, çok yemekli sofra, ambalaj, kopya. Zor ama doğru etiketli görsel çıkarılmadı.
  Liste: `scripts/eval-exclude.json`.
- Model seçimi ilk 24 görselle (10 yemek) yapıldı; bunlar son setin de içindedir.
- 164 görselde %78'lik bir oranın güven aralığı yaklaşık ±%6'dır. Yemek başına görsel azdır (1–5).

## Model seçimi (Node, onnxruntime-node, 24 görsel, 71 aday)

| Model (lisans) | Görüntü kodlayıcı | İlk sırada | İlk 3'te |
|---|---|---|---|
| CLIP ViT-B/32 (MIT), int8 | 89 MB | 8/24 (%33) | 14/24 (%58) |
| CLIP ViT-B/16 (MIT), int8 | 88 MB | 5/24 (%21) | 14/24 (%58) |
| SigLIP base 16/224 (Apache-2.0), int8 | 94 MB | 12/24 (%50) | 19/24 (%79) |
| **SigLIP base 16/224, 4-bit** | **64 MB** | **15/24 (%63)** | **21/24 (%88)** |
| SigLIP 4-bit görüntü + int8 metin | 64 MB | 13/24 (%54) | 20/24 (%83) |

MobileCLIP-S0 (12 MB) küçük olduğu halde ağırlık lisansı (Apple AMLR) yalnız araştırmaya izin
verdiği için dağıtıma alınmadı. Seçilen: **SigLIP base, 4-bit**, metin gömmeleri de 4-bit modelden.

## Son ölçüm (164 görsel)

Uygulamanın gerçek yolu: galeriden seçme, 1024 px JPEG'e küçültme, worker'da model, ekrandaki öneriler.

| Ortam | Mutfak | İlk sırada | İlk 3'te |
|---|---|---|---|
| Uygulama, Chromium ve WebKit (aynı sayılar) | Türk | 57/105 (%54) | 81/105 (%77) |
| | ABD | 43/59 (%73) | 47/59 (%80) |
| | **Toplam** | **100/164 (%61)** | **128/164 (%78)** |
| Node (onnxruntime-node) | Türk | 60/105 (%57) | 88/105 (%84) |
| | ABD | 42/59 (%71) | 52/59 (%88) |

- İlk raporda 50 görselle %86 yazıyordu; daha büyük ve daha zor sette oran %78'e indi.
- Uygulama Node'dan düşük. Fotoğrafın yeniden sıkıştırılması ve küçültme yöntemi ayrı ayrı sınandı, ikisi de
  sonucu belirgin değiştirmedi. Çalışma motoru da neden değil: WASM ve Node aynı gömmeyi veriyor (kosinüs 1,0000). Neden kesinleşmedi.
- **Süre:** bu masaüstü bilgisayarda tek başına yaklaşık 1,1 sn, model açılışı yaklaşık 3 sn (indirme hariç).
  **Telefonda ölçülmedi.** Önceki sürümde "telefon hızına yakın" denen 2–3 sn yanlıştı: Chromium'un işlemci
  yavaşlatması modelin çalıştığı worker'ı etkilemiyor (×20'de süre aynı kaldı).

### Aday listesi: yalnız katalog mu, ABD yemekleri de mi? (Node, aynı görseller)

| Aday listesi | Türk, ilk sıra | Türk, ilk 3 | ABD, ilk 3 |
|---|---|---|---|
| 71 aday (yalnız katalog) | 64/105 (%61) | 90/105 (%86) | 0/59 |
| **144 aday (kullanılan)** | 60/105 (%57) | 88/105 (%84) | 52/59 (%88) |

Önceden konan sınır, Türk yemeklerinde ilk 3 kaybının 3 puanı geçmemesiydi; kayıp 2 puan.

### Tabaktaki yiyecekleri ayırma: denendi, eklenmedi

Fotoğraf 5 örtüşen parçaya bölünüp her parça ayrıca sınıflandırıldı (`scripts/vision-multi.mjs`). Birden çok
yemek içeren 6 tabaktaki 17 yiyeceğin 6'sı bulundu; bütün fotoğrafın ilk 3 önerisi ise 7'sini buluyor. İşlem 6 kat
sürüyor. Bu modelle otomatik ayırma ve fotoğraftan gram tahmini yok.

### Kapsam dışı görseller

31 görselden 12'sinde öneri çıktı; çoğu yemekle ilgili sahneler (süt rafı, dönerci, gözleme yapan kişi). Manzara,
insan ve belge fotoğraflarında öneri çıkmadı. Eşiği 0,05'e çıkarmak kapsam dışını yalnız 2 azaltıp doğru Türk
yemeği önerisinden 5 eksilttiği için 0,04 korundu.

Sık karışanlar: lahmacun ↔ kıymalı pide, mantı ↔ yayla çorbası, adana ↔ ızgara köfte, cacık ↔ humus, iskender ↔
humus, karnıyarık ↔ imam bayıldı. Çok karışık veya üzeri kapalı tabaklar (mac and cheese, sebzeli yumurta) kaçıyor.

## Karar

Model, **yalnızca öneri** olarak yeterli bulundu: doğru yemek fotoğrafların %78'inde önerilen ilk 3 içinde. İlk
sıradaki tahmin ancak %61 doğru olduğu için hiçbir şey kendiliğinden eklenmez:

1. Özellik varsayılan **kapalı**; Ayarlar → Fotoğraftan öneri ekranında ölçülen doğruluk ve indirme
   boyutu (~68 MB: model 64 MB + sıkıştırılmış çalışma dosyası 4 MB) gösterilerek açılır.
2. Fotoğraf eklenince 3 olası yemek düğme olarak gösterilir; kullanıcı tabağında olanları seçer (birden çok
   olabilir). Yemek tipik porsiyonla eklenir ve öyle işaretlenir; gramı ve ekleri kullanıcı düzeltir.
3. Eşik altı skorlarda "tanınamadı" denir; model hiç yüklenemezse fotoğraf + elle giriş akışı aynen çalışır.

## Sınırlamalar

- Gerçek iPhone/Android cihazda ölçülmedi; WebKit ölçümü Windows'taki Playwright WebKit derlemesidir.
  Eski/düşük bellekli telefonlarda ~400 MB'a varan bellek kullanımı sekmenin yeniden yüklenmesine yol
  açabilir (ayar ekranı düşük bellekte uyarır).
- Porsiyon fotoğraftan tahmin edilmez; tipik miktar gelir, kullanıcı düzeltir.
- Yalnız aday listesindeki yemekleri tanır; kullanıcının özel yemeklerini tanımaz.

## Yeniden üretme

```powershell
node scripts/vision-eval.mjs Xenova/siglip-base-patch16-224 q4
```

```powershell
node scripts/vision-compare.mjs --ayrinti
```

```powershell
$env:VISION_E2E = '1'; npx playwright test vision
```

Değerlendirme görselleri `node scripts/fetch-eval-photos.mjs` ile yeniden indirilebilir (Wikimedia
Commons araması; arama sonuçları zamanla değişebilir, dışlama listesini temas sayfasıyla gözden geçirin).
Katalog veya etiket tanımları değişirse `npm run vision:embeddings` ile metin gömmelerini, sonra [kendi-model.md](kendi-model.md)'deki
adımlarla başlığı yeniden üretin.
