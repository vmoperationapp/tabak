# Tabaktaki yiyecekleri kendiliğinden ayırma

Son güncelleme: 2026-12-26 (sürüm 1.5.0). Soru: telefonda çalışacak bir yöntem tabaktaki farklı yiyecekleri kendiliğinden bulabilir mi, başka
bir model bunu daha iyi yapar mı?

**Kısa sonuç:** Ayar yapılmamış 28 fotoğraftaki 88 yiyeceğin, uygulamanın içinde ölçülünce **48'ini (%55)** buluyor; 1.4.0'da 37'ydi (%42).
Bedeli: yanlış önerilen ad 9'dan 22'ye çıktı. Bulunanlar ancak kullanıcı dokununca öğüne eklenir. Denenen altı seçenekten
hiçbiri daha küçük bir bedelle daha iyi sonuç vermedi; en büyük kazanç modeli değiştirmekten değil, **aynı modeli daha az sıkıştırmaktan** geldi.

## Karşılaştırma

Bütün satırlar aynı fotoğraflarda. Eşikler yalnız ayar setinde (24 tabak, 80 yiyecek) ve NutriMass'ta seçildi. "+": fotoğrafta olmadığı hâlde önerilen ad.

| Yöntem | Ayar seti, 80 yiyecek | **Kör set, 88 yiyecek** | İndirme | Telefona uygun mu? |
|---|---|---|---|---|
| 1.4.0: SigLIP 1, 4 bit, pencereler | 38 (+22) | 37 (+9) | 64 MB | Evet |
| **1.5.0: SigLIP 2, 8 bit, pencereler** | **44 (+21)** | **48 (+22)** | 108 MB | Evet |
| Grounding DINO tiny kutuları + bizim etiketler | 45 (+13) | 38 (+13) | yaklaşık +172 MB | Hayır: ikinci büyük model |
| OWLv2 base kutuları + bizim etiketler | 37 (+14) | 38 (+19) | yaklaşık +155 MB | Hayır: girişi 18 kat büyük |
| OWLv2 base, yemek adlarıyla doğrudan | 28 (+72) | 15 (+12) | yaklaşık 155 MB | Hayır |
| SlimSAM + bizim etiketler (önceki deneme) | 46 (+108) | ölçülmedi | +14 MB | 10 sn'lik kodlayıcı |
| Qwen3-VL 4B, 4 bit (yerel görsel-dil modeli) | 61 (+92) | 59 (+142) | yaklaşık 2,5 GB | Hayır: ekran kartında 9 sn |
| Qwen3-VL 2B | 21 (+181) | yarıda kesildi | yaklaşık 4 GB | Hayır |

- Nesne bulucular ve Qwen ekran kartında (RTX 4060 Laptop) ölçüldü. İndirme boyutu parametre sayısından 8 bit için hesaplandı; bu modeller tarayıcıda denenmedi.
- Grounding DINO daha az yanlış ad veriyor ama 10 yiyecek daha az buluyor. İkinci bir büyük modelin indirme ve bekleme bedelini karşılamıyor.
- Yalnız yer bulan modeller için ad verme işi yine bizim etiketlerde; asıl zorluk yeri bulmak değil, küçük parçayı doğru adlandırmak.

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

## Yöntem

- Görsel model fotoğrafı 14×14 parçaya bölerek **bir kez** okur. Modelin son katmanı (havuzlama) ayrı, 6,5 MB'lık bir dosyadır
  (`scripts/ml/pool-export.py` → `public/models/tabak-pool-2.onnx`) ve bu parçaların yalnız bir penceresine bakacak biçimde birçok kez uygulanır.
- Pencereler: fotoğrafın kısa kenarının %25, %35 ve %50'si kadar, yarı yarıya örtüşen kareler. Her pencere 272 yemeğe benzerliğine göre
  oy verir; en çok oyu alan seçilir, onun pencereleri susar, sıradaki aranır. En çok 4 yiyecek, aralarında en az %22 uzaklık.
- Fotoğrafta ayırt edilemeyen yemekler (et ve tavuk döner dürüm, etli ve etsiz kuru fasulye gibi) oylarını birleştirir ve tek satırda çıkar;
  türünü kişi seçer (`src/data/visionTwins.ts`).
- Kod: `src/lib/visionParts.ts`, `src/workers/vision.worker.ts`; ekranda numaralı işaretler `src/components/VisionSuggestions.tsx`.
- Bu bir **görüntü bölütleme (segmentasyon) değildir**: yiyeceğin sınırını çizmez, yalnız yaklaşık yerini ve adını verir. Alan, hacim veya gram çıkmaz.

## Ayrıntılı sonuç

| Set | Bütün fotoğraf, ilk 4 | Kendiliğinden ayırma | İkisi birlikte |
|---|---|---|---|
| **Kör: 28 fotoğraf, 88 yiyecek** | 38 (+74) | **48 (+22)** | 51 |
| Ayar seti: 24 tabak, 80 yiyecek | 31 (+65) | 44 (+21) | 48 |
| NutriMass: 88 fotoğraf, 274 yiyecek (165'i listede) | 102 (+250) | 105 (+81) | 127 |

- Uygulamanın içinde, gerçek modelle (Chromium ve WebKit) kör set aynı çıktı: 48/88, 22 yanlış; ekrandaki bütün önerilerle 51/88.
- Kör setle ayar yapılmadı, ama bu set 1.4.0'da ve eğitim denemelerinde de ölçüldü; artık ilk kez görülen bir set değil.
- Yer: kör sette bulunan ve yeri işaretli 46 yiyeceğin 44'ünde gösterilen nokta doğru yiyeceğin üzerindeydi.
- **Dokunarak tanıtma** 80 yiyeceğin 68'ini (%85) buluyor (1.4.0: 66); en güvenilir yol hâlâ bu.
- Tek yemekli 260 fotoğrafın 84'ünde birden çok yiyecek görüldü ve toplam 61 yanlış ad gösterildi.

## Tek yemekli fotoğrafta bağımsız sınama

TurkishFoods-25 test bölmesinden, kataloğumuzla birebir eşleşen 13 yemeğin her birinden rastgele 20 fotoğraf (260). Bu fotoğraflar eğitimde
kullanılmadı. **247'sinde (%95) doğru yemek ilk 4 öneride** (1.4.0: 231), 213'ünde (%82) ilk sırada (186). En zayıflar: karnıyarık ve taze fasulye 17/20.
Yeni eklenen yemeklerden sette bulunan 9'u için 180 fotoğrafın 160'ı (%89); en zayıflar et sote 12/20, lokum 15/20. Veri
setinin yeniden dağıtım izni belirsiz olduğu için yalnız ölçümde kullanıldı; fotoğraflar depoda yok.

## Kör set

28 Wikimedia Commons fotoğrafı; yiyecekler **model çalıştırılmadan önce** gözle etiketlendi. Başlık, lisans, kişi ve adresler
`scripts/ml/plate-blind-set.json` içinde, fotoğraflar depoda değil. Etiketleyen tek kişi (Claude) olduğu için küçük etiket hataları olabilir.

## Sınırlar

- Üst üste binen, sosa gömülü ve küçük yiyecekleri (garnitür, zeytin) çoğunlukla kaçırır.
- Yalnız tanıdığı 272 yemeği arar. Katalogdaki diğer yemekler ve kendi yemekleriniz aranarak eklenir.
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

Hazır nesne bulucular (`owl` veya `dino`; ekran kartı gerekir):

```powershell
python scripts/ml/plate-detect.py dino scripts/ml/plate-set.json=eval/plates scripts/ml/plate-blind-set.json=<kör klasör>
```
