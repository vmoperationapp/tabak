# Fotoğraftan yemek önerisi: cihazda görsel model denemesi

Tarih: 2026-11-30. Amaç: ücretsiz, cihazda (tarayıcıda) çalışan bir modelin yaygın Türk yemeklerini
fotoğraftan önerecek kadar iyi olup olmadığını küçük bir örnek setle sınamak. Kural: sahte tanıma
sonucu üretmemek; model yeterli değilse yalnız fotoğraf + elle giriş akışını bırakmak.

## Yöntem

- **Sıfır atış (zero-shot) eşleştirme.** Katalogdaki 71 yemek (yağ, sos, şeker gibi tek başına
  fotoğraflanmayan kalemler hariç) İngilizce betimlenir (`src/data/visionLabels.ts`); her biri için 3
  istem (`scripts/vision-labels.mjs`) metin kodlayıcıdan geçirilip ortalaması alınır. Bu metin
  gömmeleri derleme sırasında bir kez hesaplanır (`public/models/siglip-labels.json`, 293 KB).
- Cihazda yalnız görüntü kodlayıcı çalışır; fotoğrafın gömmesi ile 71 etiket arasındaki kosinüs
  benzerliğine göre en olası 3 yemek önerilir. En iyi skor 0,04'ün altındaysa "tanınamadı" denir.
- Fotoğraf cihazdan çıkmaz. Model dosyası kullanıcı özelliği açınca Hugging Face'ten bir kez indirilir
  (sürüm sabit), ONNX Runtime WASM uygulamayla aynı adresten gelir; sonra çevrimdışı çalışır.

## Örnek set

Wikimedia Commons'tan arama ile indirilen, 512 px küçük görseller (CC lisanslı; telif ve gizlilik
nedeniyle depoya girmez, `eval/photos/` .gitignore'da). Temas sayfasıyla elle kontrol edildi;
yemek olmayan, kalabalık sahne veya belirsiz tabak içeren 19 görsel dışlandı
(`scripts/eval-exclude.json`).

- Model seçimi: 10 yemek, 24 görsel (baklava, iskender, karnıyarık, kuru fasulye, lahmacun, mantı,
  menemen, mercimek çorbası, simit, sütlaç).
- Son doğrulama: 23 yemek, 50 görsel (yukarıdakilere ek olarak adana, ayran, cacık, çoban salatası,
  biber dolması, gözleme, hamsi, imam bayıldı, kısır, kıymalı pide, künefe, pirinç pilavı, sarma).

Küçük bir settir; oranların güven aralığı geniştir (50 görselde ±%10–13).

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

## Son doğrulama (23 yemek, 50 görsel)

| Ortam | İlk sırada | İlk 3'te | Model hazırlama (ilk) | Fotoğraf başına |
|---|---|---|---|---|
| Node referansı (Pillow uyumlu işlemci) | 32/50 (%64) | 46/50 (%92) | – | ~0,7 sn (masaüstü, çok çekirdek) |
| Uygulama, Chromium (Pixel 7 öykünümü, CPU ×4 yavaş) | 29/50 (%58) | 43/50 (%86) | 15,8 sn | ort. 2,5 sn (1,9–3,4) |
| Uygulama, WebKit (iPhone 13 öykünümü) | 29/50 (%58) | 43/50 (%86) | 13,6 sn | ort. 2,1 sn (1,9–3,0) |

İki tarayıcı aynı sonucu verir (ön işleme tarayıcı tuvaline bırakılmadığı için). Node referansından
biraz düşük olması, uygulamanın fotoğrafı saklamadan önce JPEG olarak yeniden sıkıştırmasından gelir.
Tarayıcı ölçümü uygulamanın gerçek yolunu kullanır: fotoğraf öğün ekranına galeriden eklenir, cihazda
1024 px JPEG'e küçültülür, worker'da Pillow ile birebir aynı bicubic küçültme (birim testiyle
doğrulandı) ve SigLIP normalizasyonu yapılır. Chromium ölçümünde orta sınıf telefona yaklaşmak için
CPU 4 kat yavaşlatıldı; WASM tek iş parçacıklı çalışır (GitHub Pages çapraz köken yalıtımı başlığı
gönderemez). "Model hazırlama" indirme + başlatma süresidir (yerel ağda, hızlı bağlantı).

Kapsam dışı görseller: meydan, ağaç ve nehir fotoğrafları eşiğin altında kaldı (öneri yok). Süt rafı,
gözleme yapan kişi, büfe gibi yemekle ilgili sahnelerde makul ama doğrulanması gereken öneriler çıktı.

Sık karışanlar: iskender ↔ humus/tavuk sote, lahmacun ↔ kıymalı pide, karnıyarık ↔ imam bayıldı,
mantı ↔ yayla çorbası, biber dolması ↔ imam bayıldı, cacık ↔ yoğurt.

## Karar

Model, **yalnızca öneri** olarak yeterli bulundu: uygulamada doğru yemek fotoğrafların %86'sında
önerilen ilk 3 içinde, inceleme 2–3 saniye. İlk sıradaki tahmin ancak %58 doğru olduğu için hiçbir şey
kendiliğinden eklenmez:

1. Özellik varsayılan **kapalı**; Ayarlar → Fotoğraftan öneri ekranında ölçülen doğruluk ve indirme
   boyutu (~78 MB: model 64 MB + çalışma dosyası 14 MB) gösterilerek açılır.
2. Fotoğraf eklenince 3 olası yemek düğme olarak gösterilir. Dokununca porsiyon ekranı açılır; kullanıcı
   ölçü/miktar seçer, yağ/sos/yan ürünleri ekler. Kalori ve makrolar ancak bu onaydan sonra hesaplanır.
3. Eşik altı skorlarda "tanınamadı" denir; model hiç yüklenemezse fotoğraf + elle giriş akışı aynen çalışır.

## Sınırlamalar

- Gerçek iPhone/Android cihazda ölçülmedi; WebKit ölçümü Windows'taki Playwright WebKit derlemesidir.
  Eski/düşük bellekli telefonlarda ~400 MB'a varan bellek kullanımı sekmenin yeniden yüklenmesine yol
  açabilir (ayar ekranı düşük bellekte uyarır).
- Porsiyon miktarı fotoğraftan tahmin edilmez; kullanıcı girer.
- Yalnız katalogdaki yemekleri tanır; kullanıcının özel yemeklerini tanımaz.

## Yeniden üretme

```powershell
node scripts/vision-eval.mjs Xenova/siglip-base-patch16-224 q4
```

```powershell
npm run vision:eval
```

```powershell
$env:VISION_E2E = '1'; npx playwright test vision
```

Değerlendirme görselleri `node scripts/fetch-eval-photos.mjs` ile yeniden indirilebilir (Wikimedia
Commons araması; arama sonuçları zamanla değişebilir, dışlama listesini temas sayfasıyla gözden geçirin).
Katalog veya etiket tanımları değişirse `npm run vision:embeddings` ile gömmeleri yeniden üretin.
