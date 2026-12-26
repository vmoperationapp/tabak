# Tabaktaki yiyecekleri kendiliğinden ayırma

Tarih: 2026-12-26. Soru: ek büyük model indirmeden, telefonda çalışacak bir yöntem tabaktaki farklı yiyecekleri kendiliğinden bulabilir mi?

**Kısa sonuç:** Kısmen. Hiç ayar yapılmamış 28 yeni fotoğraftaki 88 yiyeceğin, uygulamanın içinde ölçülünce **37'sini (%42)** ayrı ayrı
buldu ve yalnız 9 yanlış ad ekledi. Yiyeceklerin yarıdan fazlasını kaçırıyor. Bu yüzden dokunarak tanıtma ve arama yerinde duruyor; bulunanlar da ancak
kullanıcı dokununca öğüne eklenir.

## Yöntem

- Görsel model fotoğrafı 14×14 parçaya bölerek **bir kez** okur. Modelin son katmanı (havuzlama) ayrı, 6,5 MB'lık bir dosyaya çıkarıldı
  (`scripts/ml/pool-export.py` → `public/models/tabak-pool-1.onnx`) ve bu parçaların yalnız bir penceresine bakacak biçimde birçok kez uygulanır.
- Pencereler: fotoğrafın kısa kenarının %25, %35 ve %50'si kadar, yarı yarıya örtüşen kareler. Her pencere 208 yemeğe benzerliğine göre
  oy verir; en çok oyu alan seçilir, onun pencereleri susar, sıradaki aranır. En çok 4 yiyecek, aralarında en az %22 uzaklık.
- Kod: `src/lib/visionParts.ts`, `src/workers/vision.worker.ts`; ekranda numaralı işaretler `src/components/VisionSuggestions.tsx`.
- Bu bir **görüntü bölütleme (segmentasyon) değildir**: yiyeceğin sınırını çizmez, yalnız yaklaşık yerini ve adını verir. Alan, hacim veya gram çıkmaz.

## Sonuç

"Ek yanlış": fotoğrafta olmadığı hâlde önerilen ad sayısı.

| Set | Bütün fotoğraf, ilk 4 | Kendiliğinden ayırma | İkisi birlikte |
|---|---|---|---|
| **Kör: 28 fotoğraf, 88 yiyecek** (bir kez çalıştırıldı) | 36 (40 ek yanlış) | **38 (9 ek yanlış)** | 45 |
| Ayar seti: 24 tabak, 80 yiyecek | 25 | 38 (22 ek yanlış) | 40 |
| NutriMass: 88 fotoğraf, 165 yiyecek | 80 (150 ek yanlış) | 78 (64 ek yanlış) | 97 |

- Tablo Node'da, uygulamanın koduyla ölçüldü. Aynı kör set uygulamanın içinde, gerçek modelle (Chromium ve WebKit, aynı sonuç): ayırma 37/88, 9 ek
  yanlış; ekrandaki bütün önerilerle birlikte 45/88. Bir yiyeceklik fark, uygulamanın fotoğrafı 1024 px JPEG'e küçültmesinden gelebilir.
- Yer: kör sette bulunan ve yeri işaretli 38 yiyeceğin 37'sinde gösterilen nokta doğru yiyeceğin üzerindeydi.
- Tek yemekli 164 fotoğrafta doğru yemek sayısı 149'dan 150'ye çıktı; buna karşılık toplam 33 yanlış ad gösterildi. Birden az yiyecek bulunursa ayırma hiç gösterilmez.
- Uygulama içinde tek yemekli fotoğraflar (Chromium, ekrandaki bütün öneriler): Türk 94/105, ABD 56/59, dünya 155/163. Ayırma eklenmeden önce 92, 56 ve 155 idi.
- Dokunarak tanıtma ayar setinde 80 yiyeceğin 66'sını buluyor; en güvenilir yol hâlâ bu.

## Tek yemekli fotoğrafta bağımsız sınama

TurkishFoods-25 test bölmesinden, kataloğumuzla birebir eşleşen 13 yemeğin her birinden rastgele 20 fotoğraf (260). Bu fotoğraflar eğitimde
kullanılmadı. **231'inde (%89) doğru yemek ilk 4 öneride**, 186'sında (%72) ilk sırada. En zayıflar: kısır 8/20, karnıyarık 15/20. Veri
setinin yeniden dağıtım izni belirsiz olduğu için yalnız ölçümde kullanıldı; fotoğraflar depoda yok.

## Kör set

28 Wikimedia Commons fotoğrafı; yiyecekler **model çalıştırılmadan önce** gözle etiketlendi. Başlık, lisans, kişi ve adresler
`scripts/ml/plate-blind-set.json` içinde, fotoğraflar depoda değil. Etiketleyen tek kişi (Claude) olduğu için küçük etiket hataları olabilir.

## Sınırlar

- Üst üste binen, sosa gömülü ve küçük yiyecekleri (garnitür, zeytin) çoğunlukla kaçırır.
- Yalnız tanıdığı 208 yemeği arar. Katalogdaki diğer yemekler ve kendi yemekleriniz aranarak eklenir.
- Süre gerçek telefonda **ölçülmedi**.

## Yeniden üretme

```powershell
node --no-warnings scripts/ml/parts-embed.mjs <fotoğraf klasörü> <çıktı klasörü> --jobs 6
```

```powershell
node --no-warnings scripts/ml/parts-score.mjs tabak <çıktı klasörü> scripts/ml/plate-blind-set.json
```

Uygulama içinde (`VISION_BLIND`: kör set fotoğraflarının klasörü):

```powershell
$env:VISION_E2E = '1'; $env:VISION_BLIND = '<klasör>'; npx playwright test vision -g "kendiliğinden"
```

Daha önce denenen SlimSAM ile ayırma 80 yiyeceğin 46'sını bulmuş, ama 108 yanlış ad eklemişti; eklenmedi.
