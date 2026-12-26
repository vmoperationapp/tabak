# Fotoğraftan gram ve kalori tahmini: Nutrition5k ölçümü

Tarih: 2026-12-25. Soru: ücretsiz ve cihazda çalışabilecek boyutta yöntemler, fotoğraftan porsiyonu "tipik
porsiyon" varsaymaktan daha iyi tahmin ediyor mu? Betik: `scripts/ml/nutrition5k.py`.

**Kısa sonuç:** Bu veri setinde evet, önceden konan eşik geçildi. Ama **uygulamaya şimdi eklenmesi önerilmiyor**:
Türk yemeği ve gerçek telefon fotoğrafıyla **ölçülmedi**. En iyi durumda bile tahminlerin yaklaşık yarısı %20'den fazla şaşıyor.

> **Güncelleme (2026-12-26): test bölmesinin tamamı ölçüldü.** 507 tabaktan 506'sı (birinin kütlesi 0). Aynı 848 eğitim tabağı, aynı ayar yolu.
> Aşağıdaki 250 tabaklık ölçümün sonucu değişmedi; hatalar biraz büyüdü, özellikle kaloride.
>
> | Yöntem (bilinmeyen uzaklık) | Gram hatası | Kalori hatası | Gram, tabak silinmiş | Kalori, tabak silinmiş |
> |---|---|---|---|---|
> | Taban: hep ortanca | 116,8 g | 166,9 kcal | aynı | aynı |
> | Tipik porsiyon, yiyecekler doğru seçilmiş | 78,0 g (%39) | 106,4 kcal (%42) | aynı | aynı |
> | Alan + tahmini derinlik | 65,8 g (%33) | 116,1 kcal (%45) | 76,8 g (%39) | 128,6 kcal (%50) |
> | SigLIP | 43,5 g (%22) | 68,7 kcal (%27) | 48,4 g (%24) | 77,6 kcal (%30) |
> | **SigLIP + tahmini derinlik** | **38,6 g (%19)**, GA 34,0–43,5 | **65,0 kcal (%25)**, GA 56,6–74,1 | 48,0 g (%24) | 77,5 kcal (%30) |
>
> Sıkı denetimde (tabak silinmiş, testle aynı gün çekilenler eğitimde yok) tipik porsiyona göre gramda %35, kaloride %24 daha az hata; iki farkın GA'sı da
> 0'ı içermiyor.
>
> **Telefon fotoğrafıyla sınandı, işe yaramadı.** Bu yöntem NutriMass'in tartılmış 88 tabağının 261 iPhone fotoğrafında denendi: en iyi tahmin 78,4 g
> (%35), tipik porsiyon 84,8 g (%38). Kaloride tahmin (144,7–166 kcal) tipik porsiyondan (133,3 kcal) **daha kötü**. Laboratuvar düzeneğindeki kazanç telefona
> taşınmıyor; bu yüzden gram tahmini uygulamaya eklenmedi. (NutriMass'in lisansı Zenodo'da CC BY 4.0, deposunda belirsiz; yalnız ölçümde kullanıldı.)

## Veri

- **Nutrition5k**, Google Research, **CC BY 4.0**. Thames ve ark., *Nutrition5k: Towards Automatic Nutritional
  Understanding of Generic Food*, CVPR 2021. Lisans, kaynak gösterilerek ticari kullanıma da izin verir. Görseller depoya girmez.
- ABD'de kafeterya tabakları; tek düzenek, tepeden, yaklaşık 36 cm'den. Her tabak tartılmış.
- **Test: resmî derinlikli test bölmesindeki 507 tabaktan rastgele 250'si** (tohum sabit; ortalama 198 g, 248 kcal).
  Tamamının ölçümü yukarıdaki güncellemede.
- Eğitim: resmî eğitim bölmesinden 900 tabak, 848'i kullanıldı. 51'i çıkarıldı, çünkü resmî bölmede aynı tabağın
  dakikalar arayla çekilmiş taramaları hem eğitimde hem testte var. 1 kayıt (3051 g) etiket hatası sayıldı.
- İndirirken atlanan: eğitimde 2 tabak (dosyası yok), testte 0. Kütlesi 0 olan çıkmadı.

## Yöntem

- Önceden konan eşik: ölçek bilinmezken hata, "hep ortanca porsiyon" tabanından **en az %25 düşük** olmalı ve farkın
  %95 güven aralığı (GA) 0'ı içermemeli.
- Ayarlar yalnız eğitimde, aynı tabağın taramaları ayrılmadan 5 katlı çapraz doğrulamayla seçildi.
- **Bilinmeyen uzaklık benzetimi:** tabağın dışı düz griye boyandı (düzeneğin çerçevesi ölçeği ele veriyor), görüntü 0,7–1,4
  arası rastgele bir katsayıyla büyütüldü veya küçültüldü (test tabağı başına 5 kez, pencere yemeğin ortasında). Model de böyle
  görüntülerle eğitildi. Bu yalnız iki boyutlu bir benzetimdir; açı, ışık ve kamera değişmez.
- **Tabak da silinmiş:** veri setinde az sayıda tabak türü var ve tabak cetvel görevi görüyor. Bu yüzden yemeğin
  dışındaki her şeyin silindiği hâl ayrıca ölçüldü.

## Sonuç: gram (250 test tabağı)

Ortalama mutlak hata; ayraçta test ortalamasına oranı.

| Yöntem | Sabit uzaklık | Bilinmeyen uzaklık | Bilinmeyen, tabak silinmiş |
|---|---|---|---|
| Taban: hep eğitim ortalaması | 123,9 g (%63) | aynı | aynı |
| Taban: hep eğitim ortancası | 117,3 g (%59) | aynı | aynı |
| Tipik porsiyon, yiyecekler doğru seçilmiş¹ | 75,9 g (%38) | aynı | aynı |
| Yemek alanı (renkli görüntü) | 59,9 g (%30) | 79,5 g (%40) | 78,7 g (%40) |
| Alan + ölçülen derinlik (RealSense) | 59,6 g (%30) | ölçülmedi | ölçülmedi |
| Alan + tahmini derinlik (Depth Anything V2 S) | 57,6 g (%29) | 61,9 g (%31) | 72,9 g (%37) |
| SigLIP (uygulamadaki model ailesi, renkli görüntü) | 37,8 g (%19) | 40,3 g (%20) | 44,6 g (%23) |
| **SigLIP + tahmini derinlik** | **34,0 g (%17)** | **36,6 g (%18)** | **43,9 g (%22)** |
| SigLIP + ölçülen derinlik (yalnız laboratuvar) | 27,8 g (%14) | ölçülmedi | ölçülmedi |

## Sonuç: kalori (aynı tabaklar)

| Yöntem | Sabit uzaklık | Bilinmeyen uzaklık | Bilinmeyen, tabak silinmiş |
|---|---|---|---|
| Taban: hep eğitim ortalaması | 167,0 kcal (%67) | aynı | aynı |
| Taban: hep eğitim ortancası | 163,3 kcal (%66) | aynı | aynı |
| Tipik porsiyon, yiyecekler doğru seçilmiş¹ | 98,1 kcal (%39) | aynı | aynı |
| Yemek alanı | 109,9 kcal (%44) | 126,9 kcal (%51) | 123,8 kcal (%50) |
| Alan + ölçülen derinlik | 106,2 kcal (%43) | ölçülmedi | ölçülmedi |
| Alan + tahmini derinlik | 106,3 kcal (%43) | 107,0 kcal (%43) | 122,8 kcal (%49) |
| SigLIP | 60,4 kcal (%24) | 58,6 kcal (%24) | 70,3 kcal (%28) |
| **SigLIP + tahmini derinlik** | **60,7 kcal (%24)** | **56,5 kcal (%23)** | **69,4 kcal (%28)** |
| SigLIP + ölçülen derinlik | 57,8 kcal (%23) | ölçülmedi | ölçülmedi |

¹ Uygulamanın bugünkü hâline en yakın taban: tabaktaki her yiyecek doğru seçilmiş, her birine eğitimdeki ortanca gramı verilmiş.

SigLIP + tahmini derinlik, bilinmeyen uzaklık, ayrıntı:

| | Tabak görünüyor | Tabak silinmiş |
|---|---|---|
| Gram: %95 GA | 30,4–43,3 g | 37,7–50,5 g |
| Gram: medyan hata / ±%20 içinde kalan | %16 / %60 | %20 / %49 |
| Gram: ortanca tabana göre | %69 daha az | %63 daha az |
| Kalori: %95 GA | 48,5–64,6 kcal | 58,5–81,1 kcal |
| Kalori: medyan hata / ±%20 içinde kalan | %22 / %46 | %26 / %37 |
| Kalori: ortanca tabana göre | %65 daha az | %57 daha az |

## Ne öğrendik

- **Eşik geçildi.** Sıkı denetimde (tabak silinmiş, testle aynı gün çekilenler eğitimden çıkarılmış) SigLIP + derinliğin hatası
  45,2 g ve 73,1 kcal. Yiyecek başına tipik porsiyona göre gramda %40, kaloride %25 daha az; iki farkın GA'sı da 0'ı içermiyor.
- **Tahmini derinlik az şey katıyor.** SigLIP'e eklenince gram hatası 3,7 g azalıyor; tabak silinince fark kayboluyor
  (−0,7 g, GA −1,6 ile +0,2). Ayrı bir derinlik modeli (4-bit ~27 MB) ve yemeği ayıran model (4-bit ~175 MB) indirmeye değmez.
- **Gerçek derinlik algılayıcısı** SigLIP ile birlikte gram hatasını 10 g azaltıyor (sabit uzaklık); kaloride fark belirsiz.
- **Hatanın kaynağı ikisi birden.** Bilinmeyen uzaklıkta SigLIP: kalori hatası 58,6 kcal; yemeğin gram başına kalorisi kesin
  bilinse 49,6; gram kesin bilinse 43,8.
- Ölçek değişimi eğitimde hiç görülmezse hata büyüyor: SigLIP + derinlik 36,6 yerine 84,3 g.

## Telefon kullanımına aktarılabilir mi?

**Aktarılabilecek olan:** SigLIP gömmesinin miktar bilgisi taşıdığı. Uygulama bu model ailesini zaten kullanıyor; yeni
görüntü modeli gerekmez, yalnız bir regresyon dosyası gerekir. Burada seçilen regresyon (SVR) eğitim gömmelerini de taşıdığından
sıkıştırılmadan en çok ~13 MB tutar; daha küçük bir sürümü testte ölçülmedi.

**Bu sayıların aktarılamama nedenleri:**

- Türk yemeği yok. Çorba, sulu yemek, tencere yemeği ve bardak için hiçbir ölçüm yapılmadı.
- Eğitim ve test aynı kamera, ışık, mutfak ve tepeden açıyla çekildi. Telefonda açı, mercek ve ışık değişir; bunlar benzetilmedi.
- Aynı meyve ve yemekler günler boyunca yeniden kullanılmış olabilir; gerçek hata muhtemelen daha yüksektir.
- Ölçüm tam duyarlıklı PyTorch modeliyle yapıldı. Uygulamadaki 4-bit ONNX modeliyle sonuç **ölçülmedi**. Telefonda süre **ölçülmedi**.

## Karar önerisi

Gram tahmini şimdi eklenmesin; tipik porsiyon + kullanıcı düzeltmesi kalsın. Sonraki adım: mutfak tartısıyla tartılmış, telefonla
çekilmiş en az 60–100 Türk yemeği tabağı. Aynı eşik (tipik porsiyondan en az %25 düşük hata, GA 0'ı içermez) orada da geçilirse,
gram yalnızca düzeltilebilir bir öneri olarak gösterilebilir.

## Yeniden üretme

`<W>` depo dışında bir çalışma klasörüdür; kurulum betiğin başında yazılıdır.

```powershell
<W>/venv/Scripts/python scripts/ml/nutrition5k.py indir --veri <W>/data
```

```powershell
<W>/venv/Scripts/python scripts/ml/nutrition5k.py ozellik --veri <W>/data --hf <W>/hf
```

```powershell
<W>/venv/Scripts/python scripts/ml/nutrition5k.py olc --veri <W>/data
```

```powershell
<W>/venv/Scripts/python scripts/ml/nutrition5k.py kiyas --veri <W>/data
```

Modeller (üçü de Apache-2.0, sürümleri betikte sabit): SigLIP base patch16-224, Depth Anything V2 Small, CLIPSeg.
Kamera uzaklığı (35,9 cm) ve piksel alanı makaleden alındı.
