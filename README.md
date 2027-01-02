# Yemilo

Bir [Zift Base](https://ziftbase.com) ürünü; 1.8.0'a kadar adı Tabak'tı. Türkçe ve İngilizce beslenme, su ve kilo günlüğü: **https://ziftbase.com/yemilo/** Telefondan tek bağlantıyla açılır, ana
ekrana eklenir, ilk yüklemeden sonra çevrimdışı çalışır. Hesap ve ücretli servis yoktur:
herkes aynı bağlantıyı açar, kayıtlar yalnızca kendi cihazında (IndexedDB) tutulur. İstenirse öğün fotoğrafı internette incelenir ([docs/hibrit-mimari.md](docs/hibrit-mimari.md)).

## Özellikler

- **Bugün:** hedef, alınan ve kalan kalori; protein, karbonhidrat, yağ; sıradaki öğün için tek dokunuşla ekleme.
- **Profil ve hedef:** yaş, boy, kilo, aktivite, koruma ya da kilo verme. Mifflin–St Jeor ile yaklaşık
  enerji harcaması, sınırlı kalori açığı ve makro hedefleri. Hesap adımları ve kaynaklar uygulamada görünür.
  18 yaş altı, hamilelik/emzirme, yeme bozukluğu öyküsü veya özel tıbbi beslenme bildirilirse otomatik
  zayıflama hedefi üretilmez. Uzmanın verdiği hedef elle girilebilir.
- **Öğün ekleme:** 160 yemeklik Türk mutfağı kataloğu, Türkçe karakter gerektirmeyen arama, gram ve ev
  ölçüleri (kase, dilim, kaşık…), yazım hatasına dayanıklı arama, son yenenleri tek dokunuşla yeniden ekleme, yağ/sos/ekmek gibi hızlı ekler, özel yemek, düzenleme ve silme (geri al).
- **Besin kaynakları:** Türk mutfağı kataloğu, Türkçe adlı 202 ABD ve dünya yiyeceği, USDA'nın 5.085 yemeklik listesi (cihazda, Türkçe kelimeyle aranır) ve barkodla paketli
  ürünler (Open Food Facts; kamerayla okutma ya da numarayı yazma). Favoriler ve son kullanılanlar.
- **Yazarak veya söyleyerek ekleme:** “2 yumurta, 1 dilim ekmek ve çay” gibi bir cümleden yemekleri bulur; onaylamadan
  eklemez. Ses, destekleyen tarayıcıda cihazda çözülür; diğerlerinde klavyenin mikrofon tuşu kullanılır.
- **Geçmiş ve rapor:** aylık takvim, gün listesi, haftalık ve aylık rapor; lif, vitamin ve mineraller; CSV dışa aktarma.
- **Tarifler:** 23 ev yemeği tarifi, kendi tarifini ekleme (malzemeleri liste olarak yazabilirsiniz), evdeki malzemeye göre sıralama.
- **Haftalık plan ve alışveriş listesi:** boş öğünleri tercihlere göre doldurur; malzemeleri kişi sayısına göre toplar.
- **Hatırlatıcılar:** öğün ve su saatleri telefonun takvimine eklenir; telefon uygulamasında bildirim olarak gelir.
- **Dil ve tema:** Türkçe ve İngilizce; açık, koyu veya cihaz ayarı.
- **Fotoğraf:** kamera veya galeri; fotoğraf cihazda 1024 px'e küçültülür ve öğünle saklanır.
- **Fotoğraftan öneri (deneysel, isteğe bağlı):** cihazda çalışan görsel model 274 yemek arasından önerir (doğru yemek Türk mutfağı
  fotoğraflarının %97'sinde, ABD ve dünya mutfağının %98'inde önerilerin içinde; bağımsız Türk yemeği setinde %89–95). Çok yiyecekli tabakta yiyeceklerin çevresini çizer: 42 Türk tabağındaki 166 yiyecekten 92'sinin adını yazdı (6 yanlışla), sorduğu seçeneklerle birlikte 144'ünü (%87) buldu. Kalanlara dokunulur: yeni bir sofra setinde dokununca doğru yemek 135 yiyeceğin 121'inde (%90) dört öneri içinde ([docs/tabak-analizi.md](docs/tabak-analizi.md)). Gram fotoğraftan tahmin edilmez; tipik porsiyon olası kalori aralığıyla gelir, “Az, Orta, Bol” ile düzeltilir,
  kullanıcı düzeltir. Ayrıntı: [docs/kendi-model.md](docs/kendi-model.md).
- **Besin etiketi okuma (deneysel, isteğe bağlı):** cihazda çalışır; gerçek ambalaj fotoğraflarının yaklaşık üçte ikisini tam okur
  ([docs/etiket-okuma.md](docs/etiket-okuma.md)). Emin olunamayan sonuç forma yazılmaz, ikinci fotoğraf istenir.
- **Ne yesem?:** kalan enerji, öğün saati, beslenme tercihi (vejetaryen, vegan, pesketaryen, domuz eti yok), alerjenler ve evdeki malzemelere göre
  katalogdan 2–3 örnek tabak; porsiyon ve tahmini değerleriyle. Hedef aşıldığında telafi önerilmez.
- **Su:** hızlı ekleme, özel miktar, günlük hedef; hekimin belirlediği alt veya üst sınır. İsteğe bağlı şişkinlik notu.
- **Kilo:** ölçüm kaydı, grafik, yeterli ölçüm varsa 7 günlük ortalama; Apple Sağlık dışa aktarımından veya CSV'den geçmiş alma.
- **Veriler:** sürümlü JSON yedek (fotoğraflı/fotoğrafsız ya da yalnız özel yemekler), isteğe bağlı parola ile şifreleme,
  doğrulamalı geri yükleme, tüm verileri silme. Neyin nerede tutulduğu Ayarlar > Gizlilik ekranında.

## Yerelde çalıştırma

Gerekli: Node.js 22 veya üzeri (24 önerilir).

```powershell
npm install
```

```powershell
npm run dev
```

Geliştirme sunucusu `http://localhost:5173` adresinde açılır. Üretim derlemesi ve önizleme:

```powershell
npm run build
```

```powershell
npm run preview
```

Önizleme `http://localhost:4173` adresindedir; service worker ve çevrimdışı çalışma yalnız bu derlemede etkin.

Geliştirme sunucusunda ayrıca bir yapay zekâ test ekranı vardır (`http://localhost:5173/#/gelistirici`); yayınlanan sürümde yoktur: `docs/ai-test-modu.md`.

## Testler

```powershell
npm test
```

Birim testleri: hedef hesapları, porsiyon dönüşümleri, Türkçe arama, gece yarısı gün değişimi, öneriler,
kilo ortalaması, yedek doğrulama, bozuk yedek ve geri yüklemede geri alma, görsel puanlama.

```powershell
npx playwright install chromium webkit
```

```powershell
npm run test:e2e
```

Uçtan uca testler Pixel 7 (Chromium) ve iPhone 13 (WebKit) boyutunda üretim derlemesine karşı çalışır:
profil → öğün → toplam → öneri akışı, düzenleme/taşıma/silme, yenileme, uygunluk kısıtları, fotoğraf,
su, kilo, yedek/geri yükleme, bozuk yedek, gece yarısı ve (Chromium'da) çevrimdışı yeniden açma.

Son birim testi çalıştırmasının ayrıntısı `.vitest/json/output.json`, tarayıcı testlerininki `playwright-report/` içindedir (ikisi de depoya girmez, her
çalıştırmada yenilenir). Yayınlanan sürümün birim testleri ayrıca GitHub'ın **Actions** sekmesinde görünür.

Görsel model ölçümü isteğe bağlıdır; depoda olmayan yerel değerlendirme fotoğraflarını (`eval/photos/`) kullanır:

```powershell
$env:VISION_E2E = '1'; npx playwright test vision
```

## Yayınlama

Uygulama **https://ziftbase.com/yemilo/** adresinde, Cloudflare'in ücretsiz planında durağan dosya olarak durur:

```powershell
npm run deploy:site
```

Eski adres https://vmoperationapp.github.io/tabak/ kayıtlar taşınana kadar açık kalır; `main` dalına her gönderimde `.github/workflows/deploy.yml` onu da
günceller. İlk giriş, geri alma, kayıtların nasıl taşındığı ve Zift Base'in öteki sayfalarından nasıl ayrı durduğu: [docs/yemilo-gecisi.md](docs/yemilo-gecisi.md).
Depoda yalnız uygulama kodu ve sentetik test verisi vardır; kişisel kayıtlar hiçbir zaman depoya girmez. Yeni sürümde uygulama içinde “Güncelle” şeridi çıkar.

## Telefona kurulum (ana ekrana ekleme)

**iPhone (Safari):** https://ziftbase.com/yemilo/ adresini Safari'de açın → alttaki **Paylaş** düğmesi → **Ana Ekrana Ekle** → **Ekle**.
Uygulamayı ana ekrandaki simgeden açın. Safari, ana ekrana eklenmemiş sitelerin verilerini uzun süre
kullanılmadığında silebilir; ana ekrana eklemek ve düzenli yedek almak bu riski azaltır. Kamera ilk
kullanımda izin ister.

**Android (Chrome):** bağlantıyı Chrome'da açın → sağ üstteki **⋮** menüsü → **Uygulamayı yükle** (veya
**Ana ekrana ekle**). Uygulamanın **Ayarlar** ekranındaki “Uygulamayı yükle” düğmesi de aynı işi yapar.

Her iki durumda da ilk açılıştan sonra uygulama internetsiz çalışır.

## iOS ve Android uygulaması (deneme)

Aynı kod Capacitor ile yerel uygulama olarak da paketlenebilir. Projeler `android/` ve `ios/` altında. Android deneme APK'sı ve iOS
simülatör sürümü GitHub Actions'ta derlenip öykünücüde deneniyor; gerçek telefonda denenmedi, mağazaya gönderilmedi. Ayrıntı ve kalan işler: [docs/native.md](docs/native.md); mağaza metinleri: [docs/magaza.md](docs/magaza.md).

```powershell
npm run build:native
```

## Yedekleme ve taşıma

- **Ayarlar → Yedekleme, geri yükleme ve silme → Yedeği indir.** Ekran, dosyanın kişisel kayıt ve
  fotoğraf içerip içermediğini açıkça gösterir. iPhone'da “Paylaş veya Dosyalar'a kaydet” ile iCloud
  Drive'a ya da Dosyalar'a kaydedebilirsiniz.
- Yedek sağlık bilgisi içerir. **Parola ile şifrele** seçilirse dosya parolasız açılamaz; parola hiçbir yerde
  saklanmaz, unutulursa yedek açılamaz. Şifresiz yedeği güvendiğiniz yerde saklayın.
- **Yalnızca özel yemeklerim** seçeneği kişisel kayıt içermez; aile içinde kendi yemek listenizi
  paylaşmak için kullanılabilir (geri yüklenince mevcut listeye eklenir).
- **Geri yükleme:** dosya önce tamamen doğrulanır ve içeriği gösterilir; onaylamadan hiçbir şey
  değişmez. Bozuk veya başka bir dosya mevcut kayıtlara dokunmaz. Tam yedek geri yüklenince bu
  cihazdaki kayıtların yerini alır.
- **Eski Tabak adresinden taşıma:** eski uygulamadaki “Taşı” şeridine dokunun; kayıtlar yeni adrese eklenir ve tek tek doğrulanır, eskisi silinmez.
- **Başka telefona taşıma:** eski telefonda yedek alın → dosyayı yeni telefona aktarın → yeni telefonda
  uygulamayı açıp yedeği geri yükleyin.
- **Tüm verileri sil:** onay için “SİL” yazmak gerekir; geri alınamaz.

## Hesaplama ve içerik notları

- Enerji ve makro hedefleri yaklaşıktır, tıbbi tavsiye değildir. Yöntem ve kaynaklar: Ayarlar → Yöntem,
  kaynaklar ve lisanslar.
- Paketli ürün bilgisi Open Food Facts'ten gelir (ODbL, gönüllü verisi). Dışarıya yalnız barkod numarası gider.
- Türk mutfağı katalog değerleri 100 g için yaklaşık tahminlerdir (standart tarifler, genel besin tabloları ve USDA malzemelerinden
  hesap; laboratuvar ölçümü değildir). Karşılaştırmalar: USDA hazır yemekleri `docs/katalog-usda.json`; Almanya (BLS 4.0) ve İngiltere (CoFID 2021) resmî tabloları `docs/katalog-resmi.json`. Porsiyon gramajları her yemekte varsayım olarak gösterilir.

## Proje yapısı

```text
src/
  App.tsx              kabuk, sekmeler, çevrimdışı/güncelleme şeritleri
  screens/             Bugün, Öğün ekle, Geçmiş, Rapor, Plan, Alışveriş, Tarifler, Kilo, Ayarlar…
  design/              tasarım sistemi: renk ve ölçüler, ortak parçalar, ekran düzenleri (docs/tasarim.md)
  components/          alt sayfa, form alanları, su paneli, grafik, öneriler…
  lib/                 hesaplar, porsiyon, arama, öneri, tarih, yedek, veritabanı, görsel model
  workers/             görsel model worker'ı
  locales/             İngilizce metinler ve yemek adları
  data/                yemek kataloğu, USDA yemekleri, tarifler, malzemeler, vitamin ve mineraller, öneri şablonları
public/yemek/          örnek yemek fotoğrafları (scripts/yemek-foto.mjs)
public/models/         görsel model (97 MB, 5 parça), yemek etiketlerinin vektörleri (docs/kendi-model.md) ve tabağı ayıran ağ (docs/tabak-analizi.md)
dev/ai-lab/            yapay zekâ test modu, yalnız `npm run dev` (docs/ai-test-modu.md)
android/, ios/         Capacitor projeleri (docs/native.md)
site/, wrangler.jsonc   ziftbase.com/yemilo yayını (docs/yemilo-gecisi.md)
scripts/               ORT kopyalama, lisans listesi, besin verisi üretimi, görsel model ve değerlendirme betikleri
tests/unit, tests/e2e  Vitest ve Playwright testleri
PROGRESS.md            özet, kabul kriterleri, son test turu, düzeltilen hatalar
docs/                  kontrol-listesi.md (her görevin durumu, repo, kod, test, eksik), yol haritası, arayüz denetimi, görsel model raporları, bulut modeli karşılaştırması, native plan, üyelik tasarımı, ticari karar
.claude/skills/        frontend-design, web-design-guidelines, webapp-testing (kaynak: SOURCES.md)
```

## Lisanslar

Uygulamayla gelen bütün paketlerin, modellerin ve verilerin lisans metinleri: [public/lisanslar.txt](public/lisanslar.txt) (uygulamada Ayarlar → Yöntem,
kaynaklar ve lisanslar). Dosya her derlemeden önce `scripts/build-licenses.mjs` ile yenilenir.

Uygulama tasarlanırken incelenen açık kaynak projeler ve lisansları PROGRESS.md'de; onlardan kod kopyalanmadı.

USDA FoodData Central verisi (FNDDS ve SR Legacy) kamu malıdır. Yalnız karşılaştırmada kullanılanlar: Bundeslebensmittelschlüssel 4.0 (Max Rubner-Institut,
2025, CC BY 4.0, DOI 10.25826/Data20251217-134202-0) ve CoFID 2021 (Open Government Licence v3.0). Open Food Facts verisi Open Database License (ODbL) ile sunulur ve
kaynağı uygulamada gösterilir. Barkod çözücü zxing-wasm ve barcode-detector (MIT).

Uygulama kodu bu depoda. Yazı tipleri (Manrope, Young Serif) SIL Open Font
License ile npm paketlerinden gelir. Örnek yemek fotoğrafları Wikimedia Commons'tandır (CC0, CC BY, CC BY-SA); yazar ve lisans
listesi `public/lisanslar.txt` içinde, kırpılmış kopyalar aynı lisansla dağıtılır. İsteğe bağlı görsel model Google SigLIP 2 base'dir (Apache-2.0;
onnx-community'nin ONNX dönüşümü, 8 bite sıkıştırıldı) ve yalnız kullanıcı açarsa uygulamanın kendi adresinden indirilir. Yemek adları Wikimedia Commons
fotoğraflarıyla eğitildi; başlık, lisans ve yazar listesi `scripts/ml/train-set.json` içindedir (fotoğraflar depoda değil). Tabağı ayıran ağın eğitim verisi: `scripts/ml/ayir/README.md`. Etiket okuma
PaddleOCR'ın PP-OCRv5 ve PP-OCRv6 modellerini kullanır (Apache-2.0; küçültülmüş hâlleri ve lisans metni `public/ocr/ppocr-1/` içinde).
