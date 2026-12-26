# Besin etiketini fotoğraftan okuma: yöntem ve ölçüm

Son ölçüm: 2026-12-26 (1.6.0 eki: ikinci fotoğraf). Kısa sonuç: **hiç görülmemiş 40 gerçek ambalaj fotoğrafının 27'sinde (%68) enerji, protein,
karbonhidrat ve yağın dördü de doğru okundu.** Önceki okuyucu (Tesseract) kendi sınamasında 25 fotoğrafın 5'inde başarılıydı.
Kalan üçte birde değer eksik ya da yanlış çıkıyor; uygulama bunları şüpheli sayıp forma yazmıyor. Özellik deneysel ve varsayılan kapalı.

## Yöntem

- **Yazıyı bulma ve okuma:** PaddleOCR modelleri (Apache-2.0): `PP-OCRv5_mobile_det` (yazı kutuları) ve `PP-OCRv6_small_rec` (satır okuma).
  `scripts/ml/ocr-shrink.py` okuyucunun binlerce karakterlik çıkışını Türkçe ve İngilizce etikette geçen 332 karaktere indirir ve ağırlıkları
  8 bite çevirir: 25,4 MB → 4,5 MB. Küçültme geliştirme setinde hiçbir etiketi kaybettirmedi (17/23 → 17/23).
- **Çalıştırma:** ONNX Runtime Web, fotoğraf önerisiyle aynı WASM dosyası, ayrı bir worker'da (`src/workers/ocr.worker.ts`). Bütün dosyalar
  uygulamayla aynı adresten gelir (`public/ocr/ppocr-1/`); fotoğraf cihazdan çıkmaz.
- **Akış** (`src/lib/labelScan.ts`): yan veya baş aşağı fotoğraf çevrilir, yazılar bulunur, besin adlarının olduğu bölge büyütülüp ikinci
  kez okunur. Tablo bulunamazsa fotoğraf dört parçada ayrı ayrı aranır. Ön ve son işlem kodu bizimdir (`src/lib/ppocr.ts`).
- **Yerleşim** (`src/lib/labelLayout.ts`): kıvrık pakette sayı sütunu adlara göre kayar. Sayılar en yakın satıra tek tek atılmaz; sütunun tamamı
  sırası bozulmadan satırlara eşlenir.
- **Anlama** (`src/lib/labelParser.ts`): 100 g/ml değerlerini çıkarır, iki okumayı karşılaştırır, enerjiyi makrolarla sınar. Okunamayan değer boş
  kalır, 0 sayılmaz.

Uyarı alanları: `missing` (okunamadı), `doubtful` (bu alana özellikle bakılmalı), `suspect` (sonuç sınanamadı veya tutmuyor),
`verified` (dört ana alan okundu, enerji tuttu, okumalar uyuştu). `suspect` sonuç forma yazılmaz.

## İndirme boyutu

İlk kullanımda okuma modelleri 4,5 MB, ortak çalışma dosyası (WASM) sıkıştırılmış 3,7 MB: **yaklaşık 8 MB**. Fotoğraf önerisini daha önce
açmış cihazda WASM zaten vardır. Sonra çevrimdışı çalışır (`tabak-etiket-okuma` ve `tabak-gorsel-model` önbellekleri).

## Veri

Open Food Facts'teki herkese açık besin tablosu fotoğrafları. Doğru değerler, okuyucu çalıştırılmadan önce fotoğrafa gözle bakılarak yazıldı.
Fotoğraflar depoya girmez. Tablosu olmayan veya insanın da okuyamadığı fotoğraflar "değer uydurmamalı" sınamasıdır.

| Set | Tablolu | Tablosuz | Nasıl kullanıldı |
|---|---|---|---|
| Geliştirme | 23 | 3 | Kod bunlara bakılarak yazıldı |
| Eski sınama | 25 | 4 | Önce sınama, sonra hataları incelendi |
| 1. kör set | 35 | 2 | Kod dondurulup bir kez ölçüldü, sonra hataları incelendi |
| **2. kör set** | **40** | **5** | Kod dondurulup bir kez ölçüldü: aşağıdaki asıl sonuç |

Doğru sayma ölçütü: ±%5 veya ±0,5 g/kcal.

## Sonuç: 2. kör set, dondurulmuş kod, Chromium

31 Türkiye, 5 ABD, 4 Birleşik Krallık ürünü.

| | Sonuç |
|---|---|
| Dört ana alanı doğru ürün | **27 / 40** (Türkiye 19/31, ABD 5/5, BK 3/4) |
| Ana alan: doğru / yanlış / okunamadı | 130 / 13 / 17 (160 alan) |
| `verified` denen sonuç | 11, hiçbiri yanlış değil |
| Uyarısız yanlış ana alan | 1 (aşağıda) |
| Tablosuz 5 fotoğraf | hiçbirinden değer üretilmedi |
| Süre, ortanca / en uzun | 5,3 / 12,0 sn (masaüstü, dört tarayıcı aynı anda) |

| Alan | Doğru | Yanlış | Okunamadı | Toplam |
|---|---|---|---|---|
| Enerji | 33 | 2 | 5 | 40 |
| Protein | 33 | 3 | 4 | 40 |
| Karbonhidrat | 32 | 4 | 4 | 40 |
| Yağ | 32 | 4 | 4 | 40 |
| Lif | 14 | 1 | 1 | 16 |
| Şeker | 30 | 3 | 7 | 40 |
| Doymuş yağ | 27 | 1 | 12 | 40 |
| Tuz | 31 | 0 | 9 | 40 |

**Uyarısız yanlış:** iki ürünün değerlerini yan yana yazan bir mayonez etiketinde komşu ürünün sütunu alındı; enerjiye uyarı konmamıştı.
Artık böyle etikette ilk sütun alınıyor ve sonuç şüpheli sayılıyor.

## 1.6.0: aynı etiketin ikinci fotoğrafı

İlk fotoğraf güvenilir okunmazsa uygulama artık bir fotoğraf daha istiyor; iki okuma birbiriyle karşılaştırılıp birbirinin eksiğini kapatıyor
(`scanLabel`, `src/lib/ocr.ts`). Sayfa kapanınca okumalar silinir. İki kör setin 75 tablosu, güncel kodla yeniden okunarak:

| | Yalnız ilk fotoğraf | Gerekince ikincisiyle |
|---|---|---|
| Forma yazılabilen sonuç | 52 | **54** |
| Bunların dört alanı da doğru | 51 | 53 |
| Uyarısız yanlış alan | 1 | 1 |
| `verified` denip yanlış çıkan | 0 | 0 |

**Kazanç bu ölçümde küçük: okunamayan 23 etiketin yalnız 2'si kurtuldu.** İkinci fotoğraf gerçekten çekilmedi, ilkinden hafif eğme, perspektif ve
ışık değişikliğiyle üretildi; yani ilk fotoğrafın bulanıklığını ve parlamasını da taşıyor. Kişi gerçekten daha yakından çekerse kazanç daha büyük
olabilir, ama bu ölçülmedi. İlk hesapta kazanç 6 etiket görünmüştü; karşılaştırmada eski kodun okumaları kullanıldığı için yanlıştı, düzeltildi.

Denenip bırakılan: bir okumada eksik kalan alanı öteki okumadan tamamlamak. Tek fotoğrafta hiçbir etiketi kurtarmadı.

### 1. kör setten sonra ne değişti?

İlk kör ölçüm çok daha düşüktü: **13 / 35**, `verified` denen 5 sonuçtan 1'i yanlış. Geliştirme setindeki 17/23 yanıltıcıydı. İki ana neden bulundu:

- Satır arası dar sütunlarda alt alta sayılar tek kutu sanılıyordu; böyle kutular artık yazı şeritlerine göre bölünüyor (`splitTall`).
- Alt alta iki tablo, iki satıra bölünmüş başlık, düz yazı biçimindeki etiket ve "%5" yerine "965" okunması ayrı ayrı ele alındı.

### Son kodla bütün setler

2. kör setten sonra küçük düzeltmeler yapıldı (yan yana iki ürün, birimi kaybolmuş "100 için" başlığı, eğik çizgisi 1 okunmuş enerji).
Aşağıdaki sayılar bu yüzden **kör değildir**; yalnız gerileme olmadığını gösterir.

| Set | Dört ana alanı doğru | `verified` (yanlış olan) | Şüpheli sayılmayan (tam doğru) |
|---|---|---|---|
| Geliştirme | 19 / 23 | 8 (0) | 15 (15) |
| Eski sınama | 20 / 25 | 8 (0) | 19 (18) |
| 1. kör set | 30 / 35 | 15 (0) | 29 (28) |
| 2. kör set | 31 / 40 | 13 (0) | 24 (24) |

Şüpheli sayılmayan 87 sonucun 85'inde dört ana alan da doğru; öteki ikisinde ana değerlerin hiçbiri okunamadı. Yan alanlarda (şeker, tuz) 2 uyarısız
yanlış var; form yalnız dört ana alanı doldurur.

Bu tablo okumaların Node'da yeniden değerlendirilmesidir. Son kod uygulamanın kendisiyle WebKit'te de baştan çalıştırıldı (2. kör set):
31/40 ürün tam doğru, 12 `verified` sonucun hepsi doğru, uyarısız yanlış yok, tablosuz 5 fotoğraftan değer üretilmedi. Süre ortancası 7,3 sn,
en uzunu 17,8 sn (başka ölçümlerle aynı anda).

## Sınırlar

- Okunamayanlar: tablonun kadrajda çok küçük kaldığı uzak çekim, bulanık veya parlayan yüzey, şişe kenarında kaybolan adlar, tablosu metne göre 90° dönük
  paket, Kiril ve Gürcü harfli çok dilli etiket.
- Rakam yanlışı enerji payının içindeyse (7,4 → 7,1) ve iki okuma da aynı yanlışı yaparsa yakalanamaz: "0 uyarısız yanlış" garanti değildir.
- Süreler masaüstü bilgisayarda ölçüldü. **Telefonda süre ve bellek ölçülmedi.** WebKit sonucu Playwright'ın Windows sürümündendir.
- 40 fotoğrafta %68'in güven aralığı yaklaşık %52–80'dir.

## Komutlar

```
python scripts/ml/ocr-shrink.py <det.onnx> <rec.onnx> <rec.yml> public/ocr/ppocr-1   # modeller değişirse
npx vitest run tests/unit/labelParser.test.ts tests/unit/labelScan.test.ts
node scripts/copy-ort.mjs
node scripts/ml/ocr-eval.mjs <veri-klasörü> --split dev|test --browser chromium|webkit
node scripts/ml/ocr-eval.mjs <veri-klasörü> --split test --score <okuma.json>
```

Veri klasörü depo dışındadır: `data/set.json` (id, group, split, truth, basis) ve `photos/<id>.jpg`.
