# Besin etiketini fotoğraftan okuma: yöntem ve ölçüm

Son ölçüm: 2026-12-25. Kısa sonuç: **gerçek ambalaj fotoğraflarında çoğu etiket eksik ya da yanlış okunuyor.**
Geliştirmede bakılmayan 25 fotoğrafın 5'inde dört ana değer birden doğru çıktı. Düz, net, bilgisayarda çizilmiş etiketlerin
tümü okundu. Özellik elle girişin yerini tutmaz; yalnız `suspect` olmayan sonuç formu doldurmaya uygun.

## Yöntem

- Tesseract (tesseract.js 7.0.0, Apache-2.0), yalnız LSTM çekirdeği ve yalnız Türkçe dil verisi. Bütün dosyalar uygulamayla
  aynı adresten gelir (`scripts/copy-ocr.mjs` → `public/ocr/<sürüm>/`), fotoğraf cihazdan çıkmaz.
- İngilizce veri yok: Türkçe model İngilizce etiketi de okuyor, İngilizce eklenince ondalık virgüller kayboluyordu.
- `src/lib/ocr.ts`: fotoğraf en çok 2000 px'e küçültülür, yazı satırları bulunup düz bir sayfaya dizilir ve okunur. Sayı hücreleri bir
  de yan yana dizilip okunur. Sonuç doğrulanamazsa fotoğraf olduğu gibi bir kez daha okunur.
- `src/lib/labelParser.ts`: metinden 100 g/ml değerlerini çıkarır, okumaları karşılaştırır, enerjiyi makrolarla sınar.
  Okunamayan değer boş kalır, 0 sayılmaz.

Uyarı alanları: `missing` (okunamadı), `doubtful` (bu alana özellikle bakılmalı), `suspect` (sonuç sınanamadı veya tutmuyor),
`verified` (dört ana alan okundu, enerji tuttu, okumalar uyuştu).

## İndirme boyutu

Kullanıcı ilk taramada bir kez **yaklaşık 3,3 MB** indirir (sıkıştırılmış): dil verisi 2,14 MB, WASM çekirdek 1,06 MB, betikler 0,07 MB.
Sunucu WASM'ı sıkıştırmazsa 5,2 MB. `public/ocr` 8,2 MB'tır; SIMD'li ve SIMD'siz çekirdekten cihaz yalnız birini indirir.

## Veri

Open Food Facts'teki herkese açık besin tablosu fotoğrafları, 55 ürün. 48'inde okunur tablo var (33 Türkiye, 10 ABD/Kanada, 5
Birleşik Krallık); 7'sinde yok, bunlar "değer uydurmamalı" sınaması. Doğru değerler fotoğrafa bakılarak yazıldı; veritabanı 10
üründe fotoğrafla uyuşmuyordu. Fotoğraflar depoya girmez.

- **Bakılan yarı** (23 + 3): kod bunlara bakılarak geliştirildi.
- **Bakılmayan yarı** (25 + 4): okuyucu bunlarda kod dondurulana kadar çalıştırılmadı (doğru değerleri yazmak için fotoğraflar görülmüştü).

Doğru sayma ölçütü: ±%5 veya ±0,5 g/kcal. Ana alanlar: enerji, protein, karbonhidrat, yağ.

## Sonuç (son kod)

| | Bakılan, Chromium | Bakılmayan, Chromium | Bakılmayan, WebKit |
|---|---|---|---|
| Dört ana alanı doğru ürün | 2 / 23 | 5 / 25 | 4 / 25 |
| Ana alan: doğru | 29 / 92 | 38 / 100 | 37 / 100 |
| Ana alan: yanlış | 15 | 16 | 14 |
| Ana alan: okunamadı | 48 | 46 | 49 |
| **Uyarısız yanlış** (sekiz alanda) | 0 | 0 | 0 |
| `verified` sonuç | 0 | 0 | 0 |
| Süre, ortanca / en uzun | 3,2 / 8,3 sn | 2,9 / 14,3 sn | 5,1 / 37,7 sn |

Tablosuz 7 fotoğrafın hiçbirinden değer üretilmedi. Türkiye ürünlerinde tam okunan 33'te 2.

Bakılmayan yarı, Chromium, alan başına:

| Alan | Doğru | Yanlış (hepsi uyarılı) | Okunamadı | Toplam |
|---|---|---|---|---|
| Enerji | 11 | 3 | 11 | 25 |
| Protein | 10 | 4 | 11 | 25 |
| Karbonhidrat | 8 | 6 | 11 | 25 |
| Yağ | 9 | 3 | 13 | 25 |
| Lif | 4 | 1 | 11 | 16 |
| Şeker | 8 | 5 | 12 | 25 |
| Doymuş yağ | 10 | 1 | 14 | 25 |
| Tuz | 6 | 3 | 16 | 25 |

### Kör sonuç ve sonrasındaki düzeltme

Yukarıdaki "bakılmayan" sayılar tam kör değildir. Kod dondurulup ilk kez çalıştırıldığında sonuç şuydu: tam doğru 4 / 25
(WebKit 3 / 25), ana alanlarda 36 doğru, 18 yanlış, **2'si uyarısız (1 ürün, `verified` görünüyordu)**. Nedeni: kapaktaki "250 ml" net miktarı
porsiyon sanıldı, bütün değerler 25 kat küçüldü, enerji dengesi bozulmadığı için yakalanmadı. Bunun üzerine tek kural
eklendi: porsiyon miktarı yalnız porsiyonu adıyla anan satırdan alınır, porsiyondan çevrilen sonuç hiç `verified` olmaz ve
miktarı bağımsız okuma doğrulamazsa `suspect` olur. Yeni fotoğraflarla kör ölçüm yinelenmedi: "0 uyarısız yanlış" garanti değildir.

### Uyarı işe yarıyor mu?

Gerçek fotoğrafların hepsinde bir uyarı çıktı; uyarının varlığı tek başına ayırt etmiyor. `suspect` ise ayırıyor (Chromium, iki yarı birlikte):

| | Ürün | Ana alan doğru | Yanlış |
|---|---|---|---|
| `suspect` değil | 5 | 20 | 0 |
| `suspect` | 34 | 47 | 31 |
| Ana alan okunamadı | 9 | – | – |

WebKit'te (bakılmayan yarı) `suspect` olmayan 4 üründe 15 doğru, 1 yanlış vardı; yanlış alan `doubtful` işaretliydi. Örnek küçük.
Öneri: `suspect` sonuç formu kendiliğinden doldurmasın.

## Kaybolan ondalık (7,4 → 7)

Temiz bir sentetik etikette "7,4" okunamıyordu. İki neden vardı: kısa adların sonundaki "(g)" taban çizgisini yana yatırıyor, ad ile değer ayrı satıra
düşüyordu; tek başına kalan "7,4"ü de Tesseract harf sanıyordu ("7 A", "TA"). Taban çizgisi artık harflerin çoğuna
oturtuluyor ve sayılar yan yana okunuyor. Altışar dizilen 300 uydurma sayının dar
aralıkla 299'u, geniş aralıkla 252'si doğru okundu (on ikişer ve dar: 300).

- 6 sentetik etiket (3 yazı tipi, 24–46 px), Chromium ve WebKit'te çizilip iki tarayıcıda okundu: 24 okumanın 24'ünde ana alanlar doğru.
- Sayının artığı harf kaldıysa değer okunmamış sayılır; yazım biçimi komşularından ayrılan değer (hepsi ondalıklıyken tam sayı) `doubtful` olur.
- Birim testinde 5 etiketin her alanına 4 bozulma uygulanıyor; hiçbiri uyarısız geçmiyor.

## Sınırlar

- Kıvrık, parlak, küçük yazılı veya desenli zeminli ambalaj; 90° dönük fotoğraf (düzeltilmiyor); üst üste binen sütunlar okunmuyor.
- Rakam yanlışı enerji payının içindeyse (7,4 → 7,1) ve iki okuma da aynı yanlışı yaparsa yakalanamaz.
- Süreler masaüstü bilgisayarda (i7-12650H, tek iş parçacığı) ölçüldü. **Telefonda süre ve bellek ölçülmedi.** Gerçek iPhone
  Safari'de denenmedi; WebKit sonucu Playwright'ın Windows sürümündendir.
- İnternetteki fotoğraflar kullanıcının özenle çekeceği yakın çekimi temsil etmeyebilir; öyle bir setle ölçülmedi.

## Komutlar

```
node scripts/copy-ocr.mjs
npx vitest run tests/unit/labelParser.test.ts
node scripts/ml/ocr-eval.mjs <veri-klasörü> --split dev|test --browser chromium|webkit
node scripts/ml/ocr-eval.mjs <veri-klasörü> --split test --score <okuma.json>
```

Veri klasörü depo dışındadır: `data/set.json` (id, group, split, truth, basis) ve `photos/<id>.jpg`.
