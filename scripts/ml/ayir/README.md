# Tabak ayırıcının eğitimi

`public/models/tabak-ayir-2.onnx` bu betiklerle üretildi. Ne yaptığı ve ölçümü: [docs/tabak-analizi.md](../../../docs/tabak-analizi.md).

Ağ, uygulamadaki SigLIP 2 modelinin çıkardığı 196 parçayı okur; 24 sorguyla yiyecek bölgelerini (56×56 maske) ve her bölgenin 272 yemekten
hangisi olduğunu verir. SigLIP 2 eğitilmez, yalnız üstüne eklenen küçük ağ eğitilir. Ekran kartı gerekir (RTX 4060 Laptop, 8 GB ile yaklaşık 50 dakika).

## Veri (hiçbiri depoda değil, yeniden dağıtılmaz)

| Veri | Kullanım | Lisans |
|---|---|---|
| [Food Recognition 2022](https://datasetninja.com/food-recognition) | yer, maske ve ad | CC0 1.0 (Dataset Ninja sayfasına göre) |
| [CAFSD](https://huggingface.co/datasets/issai/Central_Asian_Food_Scenes_Dataset) | yer (kutu) ve ad | CC BY 4.0; görseller webden toplanmış, tek tek hakları doğrulanmadı |
| Kendi 1.152 Commons fotoğrafımız | ad, sentetik tepsiler | `scripts/ml/train-set.json` içinde tek tek |
| 330 Türk sofrası (Commons, E4024) | yer, maske ve ad; ikinci eğitim | CC BY-SA 3.0 ve 4.0; başlıklar ve elle çizilen kutular `sofra-egitim.json` içinde |

Sınama fotoğrafları (`eval-set.json`, `plate-*.json`, NutriMass) eğitimde kullanılmaz. Kutulardan maskeyi SAM çıkarır (`facebook/sam-vit-large`, Apache-2.0; yalnız eğitimde).

## Sıra

`AYIR_KLASOR` depo dışında bir klasör olmalı: içinde `veri/fr`, `veri/cafsd`, `own2/p/hepsi` (kendi fotoğraflarımız) ve boş bir `tab` bulunur.

```powershell
$env:AYIR_KLASOR = '<klasör>'; cd scripts/ml/ayir
```

| Adım | Komut |
|---|---|
| Etiketleri tek dizine çevir | `python indeks.py` |
| SigLIP 2 parçalarını önbelleğe al | `python ozellik.py` |
| Veri seti sınıflarını yemeklerimizle eşle | `python esle.py` |
| Yalnız yer bulmayı eğit | `python egit.py ep=16 out=a1` |
| Ad vektörlerini başlat | `python adla.py a1`, sonra `python own.py a1` |
| Sentetik tepsiler (30.000) | `python kolaj.py kes`, sonra `python kolaj.py 30000` |
| Yer ve adı birlikte eğit, iki ayrı ağ | `python egit2.py out=b1 ep=9 n=44000` ve `python egit2.py out=c1 m=3 ck=a1 ep=11 n=52000` |
| İkisini tek dosyada birleştir, 8 bite indir | `python disa_aktar.py b1 c1 tabak-ayir-1.onnx` |
| Uygulamadaki kuralla ölç | `python setler.py`, sonra `python onnxolc.py tabak-ayir-1.onnx 0.75` |

### Türk sofraları (`tabak-ayir-2`)

Fotoğraflar `eval/sofra/egitim/` altında durur (depoda değil). Çekim tarihleri `eval/sofra/egitim.json` içindedir (Commons listesi; yalnız aynı günün karelerini birlikte ayırmak için). `b1` ve `c1` ağlarından başlanır.

| Adım | Komut |
|---|---|
| Kutulardan maske, çoğaltma (24'er), parçalar | `python sofra.py 24 sofra-egitim.json` |
| Ayarları dene: fotoğrafların beşte biri (güne göre) eğitime girmez | `python egit3.py out=p2 ck=b1 ep=4 n=16000 lr=5e-5 pay=.3` |
| Son eğitim, bütün sofralarla | `python egit3.py out=b2 ck=b1 ep=4 n=16000 lr=5e-5 pay=.3 ayri=0` ve `python egit3.py out=c2 ck=c1 m=3 ep=4 n=16000 lr=5e-5 pay=.3 ayri=0` |
| Tek dosyada birleştir | `python disa_aktar.py b2 c2 tabak-ayir-2.onnx` |
| Uygulamadaki kuralla ölç (depo kökünden) | `node scripts/ml/tray-audit.mjs dev <fotoğraf klasörü> --splitter tabak-ayir-2.onnx` |

`rfdetr*.py`: karşılaştırma için denenen RF-DETR-seg-nano; uygulamada yok.
