# Özellik denetimi (2 Ocak 2027, 1.10.0, aynı gün yayınlandı)

İki ajan birbirini denetledi: biri uygulamayı yapay kayıtlarla, gerçek bir kişi gibi dokunarak denedi ve hataları yazdı; öteki düzeltti. Her düzeltmeyi yönetici oturum kodda ve testlerle denetledi,
deneyen ajan yeni derlemede yeniden sınadı. Yedi düzeltme turu sürdü. Dışarıdan kod alınmadı.

C: Chromium (Pixel 7 ölçüsü), W: WebKit (iPhone 13 ölçüsü). **Gerçek telefonda, gerçek parmakla ve gerçek kişiyle denenmedi.**

## Özellikler

İlk turda 71 özelliğin 50'si çalışıyordu, 17'si kısmen, 2'si hatalıydı, 2'si denenemedi. Ulaşılamayan özellik çıkmadı.

| # | Özellik | Ne denendi | İlk durum | Bulunan | Şimdi |
|---|---|---|---|---|---|
| 1 | Karşılama ve üç adımlı ilk profil | Dokuz ayrı kişi; C, W; TR, EN; adım geri alma | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 2 | Otomatik hedef | 16 profil, alt sınırlar, %25 sınırı, VKİ 18,5, uç değerler; W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 3 | Uzman hedefini elle girme | Dört riskli profille 2.300 kcal; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 4 | Riskli profilde hedef, açık ve zayıflama dilinin kapanması | 17 yaş, hamile, yeme bozukluğu, tıbbi beslenme. İlk kurulumd… | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 5 | Bugün özeti, gün tabağı, makrolar | Boş, kısmi, aşılmış gün; C, W | ✅ Çalışıyor | H-07 | ✅ Çalışıyor |
| 6 | Geçmiş ve ileri gün ekranı | Düne ekleme, ileri tarihli öğün; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 7 | Yemek arama ve porsiyon yaprağı | 115 TR/EN arama (C); adet, gram ve "0,5" (C, W) | ✅ Çalışıyor | H-06, H-13 | ✅ Çalışıyor |
| 8 | USDA tam listesinde arama | "yer fıstığı", üç ayrı tercihle; C, W | 🟡 Kısmen | H-02 | ✅ Çalışıyor |
| 9 | Favoriler | Ekleme, ertesi gün tek dokunuşla yeniden ekleme; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 10 | Son yedikleriniz | Son miktarla ekleme; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 11 | Önceki öğünler ("aynısını yine") | Öğünü ertesi gün yineleme; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 12 | Yazarak ekleme | 83 TR ve 21 EN cümle C; dördü ayrıca W | ❌ Hatalı | H-01, H-03, H-24 | 🟡 Çalışıyor, yanılabilir |
| 13 | Barkod (numarayı elle yazma, taklit ürün) | 4 ürün, porsiyonlu, alerjenli, izli, bilgisiz; C, W | 🟡 Kısmen | H-02 | ✅ Çalışıyor |
| 14 | Fotoğraflı öğün, yapay zekâ kapalı | Ekleme, silme, geri alınca fotoğrafın dönmesi; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 15 | "Ne yesem?" önerileri | Beş ayrı saat, vegan ve alerjili, hedef aşılmış; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 16 | Öğün düzenleme, türünü ve gününü değiştirme, not | Ara öğüne ve düne taşıma, özel karakterli not; C, W | ✅ Çalışıyor | H-19 | ✅ Çalışıyor |
| 17 | Öğün silme ve geri alma | Fotoğraflı ve fotoğrafsız; C, W | ✅ Çalışıyor | H-23, H-25 | ✅ Çalışıyor |
| 18 | Su ekleme, başka miktar, silme, geri alma | C, W | 🟡 Kısmen | H-19 | ✅ Çalışıyor |
| 19 | Su hedefi, hekim sınırı | En fazla 1.200 ml ve aşımı; W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 20 | Şişkinlik notu | Kayıt; öneri üretmiyor; W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 21 | Kilo kaydı, üzerine yazma, 7 günlük ortalama, haftalık değişim | 14 günde 8 tartı; C, W | ✅ Çalışıyor | H-05 | ✅ Çalışıyor |
| 22 | Geçmiş: takvim, gün listesi, yemek arama | 40 günlük kayıt C, W; büyük harfle arama ve önceki ay W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 23 | Haftalık ve aylık rapor | 2 hafta, 2 ay, bütün sayılar; C, W | 🟡 Kısmen | H-04 | ✅ Çalışıyor |
| 24 | CSV dışa aktarma | 143 satır sayıldı; C, W. Hücre hücre karşılaştırılmadı | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 25 | Beslenme tercihi, alerji, evdeki malzemeler | Vegan + yer fıstığı; öneri, plan, tarif, arama; C, W | 🟡 Kısmen | H-02, H-20 | ✅ Çalışıyor |
| 26 | "Tercihlerime uymayanları gizle" | Süt, fıstık, köfte; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 27 | Tarif listesi ve süzgeci | Vegan kişide 14 tarif gizlendi; C, W. Kişisel tarif B'de | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 28 | Haftalık plan: doldur, geri al, elle ekle, düzenle, çıkar, temizle | İkinci doldurma çoğaltmıyor; gelecek günde "Yedim" yok; B: plan doluyken alerji bildirme; C, W | 🟡 Kısmen | H-09 | ✅ Çalışıyor |
| 29 | Planda "Başka bir öneri getir" | Art arda dört öneri; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 30 | "Yedim" ve geri alma | Çift dokunma, dünün planı, geri alınca aynı satır; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 31 | Alışveriş listesi | Bir ve iki kişi, elle ekleme, işaretlerin korunması; C, W | 🟡 Kısmen | H-19 | ✅ Çalışıyor |
| 32 | Yedek alma ve geri yükleme | Her tablonun her alanı dolu kayıt: al, hepsini sil, geri yükle, satır satır karşılaştır, fotoğraf SHA-256; C, W | 🟡 Kısmen | H-15, H-16 | ✅ Çalışıyor |
| 33 | Parolalı yedek | Birebir dönüş, dosyada açık metin yok, yanlış/kısa/eşleşmeyen/boş parola; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 34 | Fotoğrafsız yedek | Yalnız fotoğraflar eksiliyor, ekran bunu söylüyor; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 35 | Yalnız özel yemekler dosyası | Kişisel kayıt içermiyor; yereldeki daha yeni yemek kalıyor, eskisi yenileniyor, öğünler değişmiyor; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 36 | Eski (1, 2, 3) ve bozuk yedekler | Üç eski sürüm kayıpsız açılıyor; 20 bozuk dosyanın hiçbiri kaydı değiştirmedi; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 37 | Tüm kişisel kayıtları silme | On iki tablo da boşalıyor; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 38 | Özel yemek: ekle, düzenle, sil | 5 kez kaydetmede kayma yok; geçmiş öğün değişmiyor; silinen yemek favori ve son yenenlerden çıkıyor… | 🟡 Kısmen | H-12, H-21 | ✅ Çalışıyor |
| 39 | Kişisel tarif: yeni, kopya, yapıştırılan liste, düzenle, sil | 10 satırlık liste 10/10 çözüldü; silinen tarif planda ve "Yedim"de çalışıyor; C, W | 🟡 Kısmen | H-10, H-11, H-18 | ✅ Çalışıyor |
| 40 | Tariften alışveriş listesine ekleme | Tarif + plan birlikte; C, W | ❌ Hatalı | H-08 | ✅ Çalışıyor |
| 41 | Eski adresten taşıma (`#/tasi`) | İki adres de 4174'ten taklit edildi: 278 kayıt birebir, eskisi değişmedi, ikinci taşımada birleştirme, silinen geri gelmiyor… | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 42 | Çevrimdışı kullanım | 31 adres, öğün, yazarak ekleme, plan, parolalı yedek, USDA listesi; C TR, ekranlar C EN | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 43 | Yeni sürüm bildirimi | Yarım form varken iki sekmede de soruyor; C | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 44 | İki sekme birden açık | Birinde sil ve geri yükle, öbürü 11 ekranda güncelleniyor; aynı planı iki sekmede "Yedim" tek öğün; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 45 | Depolama dolu, yazma hatası | 23 kayıt düğmesi, yazma hatası verdirilerek; yedek yine iniyor; C, W | 🟡 Kısmen | H-17 | ✅ Çalışıyor |
| 46 | Yapay zekâyı indirme, durdurma, sürdürme, kapatıp silme | Açmadan tek dosya inmiyor; durdurunca kaldığı yerden; silince önbellek boş; C, W | 🟡 Kısmen | H-14 | ✅ Çalışıyor |
| 47 | Fotoğraftan öneri (gerçek model) | 16 fotoğraf; vegan + 5 alerjenli kişide 108 öneri satırı, uymayan 83'ün hepsinde uyarı var… | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 48 | Tabak bölgeleri ve "Bu hangisi olabilir?" | Numaralar liste ile eşleşiyor, seçeneklerde alerjen uyarısı var; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 49 | Fotoğrafa dokunarak seçme | Üç nokta, bütün fotoğrafa dönüş, seçili yemek kalıyor; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 50 | Besin etiketini okuma (gerçek OCR) | 6 sentetik görsel: tam, iki sütunlu, eksik, çelişen, düz yazı, boş. Doğru okunan 2, öteki 4'ünde forma hiçbir şey yazılmadı… | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 51 | İçecek etiketini okuma | Yalnız okunamayan etiket denendi: "İçecek adı okunamadı"; C, W | ⛔ Denenemedi | — | ⛔ Denenemedi |
| 52 | İngilizce arayüz, bütün ana akışlar | Kurulumdan yedeğe iki uzun hikâye, 25 ekran; C, W | ✅ Çalışıyor | H-24, H-29 | ✅ Çalışıyor |
| 53 | kg/lb ve cm/ft (İngilizcede) | 5 ft 6 in, 187,4 lb ile hedef, ortalama, rapor; ileri geri çevirmede kayma yok; C, W | ✅ Çalışıyor | H-26 | ✅ Çalışıyor |
| 54 | Açık, koyu ve cihaz teması | 29 ekran ve 8 pencere koyu temada gözle; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 55 | Yalnız klavyeyle kullanım | Öğün ekleme, kilo, tema, tercih; odak tuzağı yok, odak halkası var; C, W | 🟡 Kısmen | H-22 | ✅ Çalışıyor |
| 56 | Ekran okuyucu adları | 20 ekran ve 2 pencerede 610 denetimin hepsinin adı var; ekran başına bir h1; C. Gerçek ekran okuyucu denenmedi | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 57 | 320 px genişlik | 29 ekran, 8 pencere; C, W | ✅ Çalışıyor | H-26, H-28 | ✅ Çalışıyor |
| 58 | Büyük yazı | %130, %150, %200; C, %200 ayrıca W | 🟡 Kısmen | H-27 | ✅ Çalışıyor |
| 59 | Gece yarısı, yıl sonu | Açık ekle, Bugün, kilo, plan, rapor; 23.58'de başlanan öğün eski günde kalıyor, su ve kilo yeni güne yazılıyor; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 60 | Yarım form koruması | 10 form: öğün, öğün düzenleme, profil, tarif soruyor; tercih, özel yemek, yazarak ekleme sormuyor; C, W | 🟡 Kısmen | H-20, H-21 | ✅ Çalışıyor |
| 61 | Çift dokunma | 18 düğme, 0–250 ms arayla. Kaydet düğmeleri bir kez yazıyor; "+200 ml" ve "son yenen +" her dokunuşta ekliyor; C, W | 🟡 Kısmen | H-19, H-23 | ✅ Çalışıyor |
| 62 | Yoğun kayıt | 1.460 öğün, 335 özel yemek, 2.190 su, 365 kilo; ana iş parçacığı 4 kat yavaşlatılmış C | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 63 | Hatırlatıcı (.ics) | 9 etkinlik; saat dilimsiz yerel saat, her gün, CRLF, UTF-8 Türkçe harf, en uzun satır 39 bayt; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 64 | Hata kaydı | Yakalama, kopyalama, silme; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 65 | Gizlilik, bilgi ve kaynak sayfaları | 20 ekranda 1.234 istek dinlendi, dışarı giden yok; barkod arayınca yalnız numara Open Food Facts'e gidiyor, gövde… | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 66 | Bulunamayan sayfa, bozuk adres | 16 bozuk adres; C | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 67 | Kilo düzenleme, silme, içe aktarma | TR ve ABD CSV, Sağlık XML ve zip, belirsiz tarih sorusu, yineleme, ileri tarih, geri alma; C, W | 🟡 Kısmen | H-19 | ✅ Çalışıyor |
| 68 | Hızlı ekler (zeytinyağı, tereyağı…) | 5 g zeytinyağı 44 kcal; C, W | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 69 | Kameradan barkod | Sahte kamera görüntüsündeki barkod 0,9 sn'de okundu; C | ✅ Çalışıyor | — | ✅ Çalışıyor |
| 70 | Söyleyerek ekleme | Playwright Chromium'unda düğme sekmeyi çökertiyor (CLAUDE.md'de yazılı bilinen durum); W klavye mikrofonuna yönlendiriyor | ⛔ Denenemedi | — | ⛔ Denenemedi |
| 71 | Telefon kısayolları (öğün, kilo, plan, alışveriş) | Dört adres de doğru ekranı açıyor; C | ✅ Çalışıyor | — | ✅ Çalışıyor |

- **12, yazarak ekleme:** daha önce kimsenin görmediği 52 cümlede tam doğru 15 (1.9.0) → 47; uyarmadan yanlış 33 → 5. Yanlışı kişi onay penceresinde görür. 578 yaygın yiyecek adında doğru bulunan 257 → 343.
- **51, içecek etiketi:** okunabilen bir etiketle denenmedi; okunamayınca doğru davranıyor.
- **70, söyleyerek ekleme:** deneme tarayıcısında ses tanıma yok; gerçek cihaz ister.
- **Kamera:** barkod sahte kamera görüntüsüyle denendi.

## Hatalar

Altta "Bilerek bırakılanlar" dışında hepsi düzeltildi; düzeltmelerin testleri `tests/unit/duzeltme-*` ve `tests/e2e/duzeltme-*` içinde.

| No | Önem | Ne oluyordu |
|---|---|---|
| H-01 | yüksek | Yazarak eklemede adet sayısı porsiyon sayılıyor |
| H-02 | yüksek | Beslenme biçimi seçili alerjik kişi "Alerjen bilgisi yok" uyarısını görmüyor |
| H-03 | orta | Yazarak eklemede pişirme sözcüğü ayrı bir yemek olarak ekleniyor |
| H-04 | orta | Rapordaki su ortalamasına ileri tarihli günler giriyor |
| H-05 | düşük | Kilo ekranının kabul ettiği değer profili kaydedilemez yapıyor |
| H-06 | düşük | Arama satırında gram iki kez yazılıyor |
| H-07 | düşük | Bugün'de alınan ile kalanın toplamı hedefi 1 kcal aşabiliyor |
| H-08 | yüksek (veri kaybı, yalnız alışveriş listesinde) | Plan aktarılınca tariften eklenen malzemeler siliniyor |
| H-09 | yüksek (sağlık) | Plan doluyken bildirilen alerji planda hiç görünmüyor |
| H-10 | yüksek (sağlık) | Özel yemeğe sonradan yazılan alerjen, onu kullanan tarife geçmiyor |
| H-11 | yüksek (sağlık) | Malzemesi silinmiş tarif düzenlenince bilinen alerjen siliniyor |
| H-12 | orta (yanlış hesap) | Özel yemeği düzenlerken "1 ölçü için"e geçmek değerleri çevirmiyor |
| H-13 | orta (yanlış bilgi, İngilizce) | Bal ve reçelde "teaspoon (5 g)" 10 gram sayılıyor |
| H-14 | orta | "Kapat ve sil"den sonra düğme "Aç" diyor, dokununca 121 MB iniyor |
| H-15 | orta | Yedek, hatırlatıcı saatlerini ve "Tercihlerime uymayanları gizle"yi taşımıyor |
| H-16 | orta | Profilsiz kişinin yedeği geri yüklenince Bugün karşılama ekranını gösteriyor |
| H-17 | düşük | İki düğme yazma hatasını söylemiyor |
| H-18 | düşük | Tarif yazarken malzeme araması hazır yemeği öne alıyor |
| H-19 | yüksek (veri kaybı, tek kayıt) | Sil düğmesine çift dokununca iki kayıt gidiyor, "Geri al" yalnız birini getiriyor |
| H-20 | orta (sağlık) | İşaretlenen alerji kaydedilmeden çıkılınca uyarısız kayboluyor |
| H-21 | orta | Dolu "Özel yemek ekle" formu dışarı dokununca uyarısız siliniyor |
| H-22 | düşük (erişilebilirlik) | Silince klavye odağı kayboluyor |
| H-23 | düşük | Kaydet düğmesine çift dokununca Kilo ekranına gidiyor |
| H-24 | düşük | Yazarak eklemede yemekle birlikte söylenen su sessizce atlanıyor |
| H-25 | düşük | Fotoğrafı olmayan öğünü silerken "Fotoğrafı da silinir" diyor |
| H-26 | düşük (görünüm) | 100 kg ve üstünde, libre seçiliyken de herkeste, birim rakamın altına düşüyor |
| H-27 | düşük (erişilebilirlik) | Yazı %200 büyütülünce Bugün'de sayılar üst üste biniyor, 9 ekran yana kayıyor |
| H-28 | düşük (görünüm) | Uzun tek sözcüklü tarif adı sayfayı yana taşırıyor |
| H-29 | düşük (İngilizce) | Kalan Türkçe ve çoğul yanlışları |
| N-01 | yüksek (sağlık) | "Önceki öğünler" satırı bilinen alerjeni gizleyebiliyor |
| N-02…N-08 | orta (ikisi kendi gerilememiz) | Yazarak ekleme: sondaki "yemedim" önceki yemekleri de siliyor, "öğle yemeği" ıspanak yemeği ekliyor, söylenen ölçü sessizce değişiyor |
| N-09 | düşük | Alışverişte alınmış plan payı, tarif eklenince yeniden isteniyor |
| N-10 | orta (kendi gerilememiz) | Yeni adreste silinen tarif ikinci taşımada geri geliyor |
| N-11 | orta (sağlık) | Öğün uyarısı yemeklerin sırasına bağlı; et, önceki belirsiz yemeğin arkasında kayboluyor |
| N-12, N-19 | düşük | iPhone motorunda inmiş model için bir an "İndir" yazıyor |
| N-13, N-14 | düşük | "hünkar beğendi", "karnı yarık", "çırpılmış yumurta" |
| N-15 | orta | 22 ad başka yemek çağırıyor: "pizza" → Pepperonili pizza |
| N-16 | orta | "1 bardak yarım yağlı süt" yarım porsiyon süt ekliyor |
| N-18 | düşük (erişilebilirlik) | Fotoğraf kaldırılınca klavye odağı kayboluyor |
| N-20, N-21 | düşük (görünüm) | Büyük yazıda "Galeri" düğmesi kesiliyor; arama kutusu listeye yapışık |
| N-22 | yüksek (sağlık) | Alerjisi de olan kişiye domuz eti uyarısı hiç yazılmıyor. 1.9.0'da da var |
| N-23 | orta (sağlık) | Burrito ve enchilada domuz yağlı fasulye ezmesi içerebilir, uyarısız geçiyor |
| N-24 | orta | Ballı tarif vegan sayılıyor |
| N-25 | orta | Günlük sözcükler yemeğe dönüyor: "2 kare çikolata" → Bibimbap |
| N-26 | düşük (İngilizce) | "green onion" ve "pickle" bulunamıyor |
| N-27 | orta | Bildirimin yazısına dokununca altında kalan, görünmeyen düğme çalışıyor: alışveriş kalemi alınmış oluyor, yemeğin miktarı azalıyor. Artık yalnız bildirim kapanıyor |
| N-28, N-29 | düşük (görünüm) | %200 yazıda Rapor'un büyük rakamı taşıyor; 320 piksellik ekranda özel yemek adları fazla bölünüyor |
| N-30 | düşük | Biçim dosyası inmezse sayfa biçimsiz açılıyor. Artık bir kez daha isteniyor |
| M-01 | düşük (erişilebilirlik) | H-27 düzeldi sanılmıştı: %200 yazıda altı ekran hâlâ taşıyordu. Test, ekran yüklenmeden ölçtüğü için görmemişti; ekranlar da test de düzeltildi |
| M-02 | orta | İlk açılışta uygulamanın bir dosyası inmezse sayfa bomboş kalıyor. Artık açıklama ve "Sayfayı yenile" çıkıyor. Bütün sürümlerde vardı |

N: yeniden denemelerde, M: yöneticinin son denetiminde bulundu.

## Test aracındaki kararsızlık

iPhone motorundaki taşıma testi (`move.spec.ts`) art arda koşulunca ara sıra düşüyor. Yeni derlemede 368 koşuda 4, öncekinde 288 koşuda 1 kez Playwright'ın kendi Node süreci kapandı (0xC0000409); uygulama hatası değil,
nedeni bulunamadı. Eski derlemede başka bir testte de WebKit süreci bir kez öldü ve koşu takıldı. Bir kez de sayfa boş kaldı: kayıtta dört dosyanın "bulunamadı" döndüğü görülüyor, büyük olasılıkla testin sahte ağı kopan isteği öyle bildiriyor. Test artık isteği bir kez yineliyor; M-02 bu sırada bulundu.

## Bilerek bırakılanlar

- Aynı öğün iki sekmede birden düzenlenirse son kaydeden kalır (Ş-05).
- Telefon simgesinin kısayol adları İngilizce kullanıcıda da Türkçe (Ş-12).
- iPhone'da pencere açıkken kenardan geri kaydırma ekranı kapatır (Ş-13).
- Telefonun saati geri alınmışken eski adreste düzenlenen tarif taşınmaz; eskisi silinmez (N-17).
- Kayan listede aynı yere çok hızlı ikinci dokunuş sayılmaz: yanlış satırın silinmesindense bu seçildi.
- iPhone motorunda açılış dosyası yerine başka bir sayfa gelirse (otel ağı gibi) "Sayfayı yenile" yetmeyebilir; Yemilo'nun sunucusu böyle yanıt vermez (N-31).
- "Kapat ve sil" ayrıca sormaz; adı ne yapacağını söylüyor, dosyalar yeniden indirilebilir.
- "biber" ve "kabak" tek başına eklenmez, sorulur. USDA kaydı olmayan yemeklerin (patlıcan kızartması, tulum peyniri, kaymak, kokoreç…) yerine benzeri konmadı.
