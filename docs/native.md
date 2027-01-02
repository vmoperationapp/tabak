# iOS ve Android uygulaması

Durum (27 Aralık 2026, 1.7.0): **iki uygulama da derleniyor ve sanal telefonda çalışıyor.** Android deneme APK'sı ve iPhone simülatör sürümü GitHub Actions'ta
ücretsiz üretiliyor. Mağazaya gönderilmedi.

iPhone 14 Pro (2 Ocak 2027): 1.10.0, ardından üstüne 1.11.0 ve 1.11.1 Mac'teki Xcode ile kablosuz kuruldu ve açıldı. Ücretsiz imza, geçici kimlik `com.ziftbase.yemilo.deneme`;
9 Ocak 2027 15:51'de biter, sonra üstüne yeniden kurulmalı. Aşağıdaki gerçek telefon maddeleri tek tek denenmedi. Android telefonda denenmedi.

## Sanal telefonda denenenler

Android 15 öykünücüsü (Pixel, x86_64; [çalıştırma](https://github.com/vmoperationapp/tabak/actions/runs/52083767074)), gerçek APK, `tests/native/android.mjs`: **12 denemenin 12'si geçti.**

| Deneme | Sonuç |
|---|---|
| Uygulama açılıyor, Türkçe ekran | ✅ |
| Öğün kaydı; uygulama kapatılıp internet kesilince kayıt duruyor | ✅ |
| Kamera düğmesi telefonun kamerasını açıyor, çekilen fotoğraf öğüne geliyor | ✅ |
| Galeri düğmesi sistemin fotoğraf seçicisini açıyor | ✅ |
| Barkod ekranında canlı kamera görüntüsü (480×640) | ✅ Gerçek bir barkod okutulmadı |
| Fotoğraf modeli paketten yükleniyor, fotoğrafı inceliyor | ✅ 6–14 sn; öykünücü süresi, telefon hızı değildir |
| Hatırlatıcı bildirimi, uygulama kapalıyken saatinde | ✅ |
| Health Connect izin ekranı açılıyor; izin yoksa kilo uydurulmuyor | ✅ Gerçek kilo verisiyle denenmedi |
| Yedek dosyası paylaşım menüsüne veriliyor | ✅ |
| Sayfayı çizen süreç bilerek çökertilince uygulama açık kalıyor, kayıt ekranda | ✅ |
| Çökme | Yok |

iPhone simülatörü (`tests/native/ios.yaml`, Maestro): iPhone 17 Pro, iOS 26.5'te açılış, profilsiz başlama, Bugün, öğün ekleme ekranı ve kapatıp
açınca kaydın durması geçti ([çalıştırma](https://github.com/vmoperationapp/tabak/actions/runs/52080542530)). Kamera, bildirim ve Sağlık simülatörde denenmedi.

Öykünücünün yakaladığı iki uygulama hatası düzeltildi: Android 11 ve sonrasında "Fotoğraf çek" kamera yerine galeriyi açıyordu (manifestte `queries` eksikti);
hatırlatıcı kurulurken telefonun "Alarmlar ve hatırlatıcılar" ayar ekranı açılıyordu. İki başarısız deneme ise uygulamadan değil, sınama betiğinin yanlış düğmeyi aramasındandı.

## Açık kalan soru: sayfa sürecinin nadiren kapanması

1.7.0'ın ilk Android denemesinde ([çalıştırma](https://github.com/vmoperationapp/tabak/actions/runs/52080542530)) galeri adımında WebView'in sayfayı çizen süreci kapandı, uygulama yeniden açıldı ve kalan
beş adım düştü. Aynı günlük satırı 1.6.0'ın "geçti" sayılan iki denemesinde de vardı (yedek paylaşma adımında); test o zaman buna bakmıyordu.

- **Neden bulunamadı.** Sonraki sekiz tam denemede ve iki sürümde toplam 200 kez başka uygulamaya geçip dönmede kendiliğinden bir daha olmadı.
- Bellek değil: iki sürüm neredeyse aynı belleği kullanıyor (sayfa 61–91 MB), öykünücüde 1,6 GB'tan fazla boş yer vardı.
- **Sonucu düzeltildi:** süreç kapanınca Android bütün uygulamayı kapatıyordu. `MainActivity` artık ekranı yeniden kuruyor (10 saniye içinde ikinci kez olursa Android'in
  davranışına bırakır). Süreç bilerek çökertildiğinde düzeltmesiz sürüm kapandı ([karşı deneme](https://github.com/vmoperationapp/tabak/actions/runs/52083773083)), düzeltmeli sürüm iki denemede de açık kaldı.
- Kaydedilmemiş öğün bu durumda kaybolur; kaydedilenler durur.
- Test artık habersiz her kapanmayı başarısız sayar ve `sistem.txt` günlüğünü saklar; yeniden olursa neden oradan okunur.

## Gerçek telefonda bakılması gerekenler

Sanal telefon bunların yerini tutmaz:

1. **Fotoğraf inceleme süresi ve ısınma.** Model 97 MB; orta sınıf bir telefonda süre bilinmiyor. "5 saniye" ölçütü buna bağlı.
2. **Gerçek kamera:** fotoğraf yönü, loş ışık, barkod netliği, besin etiketi okuma.
3. **Bildirim:** pil tasarrufu açıkken (Xiaomi, Samsung) saatinde gelmesi, telefon yeniden başlayınca kurulu kalması.
4. **Health Connect ve Apple Sağlık** içindeki gerçek kilo kayıtları, izin verme ve geri alma.
5. **Uzun süre saklama:** telefon dolunca ve uygulama güncellenince kayıtların durması. Öykünücüde "kalıcı depolama" izni verilmedi görünüyor; yedek önerisi bu yüzden sürüyor.
6. Büyük yazı boyu, ekran okuyucu (TalkBack, VoiceOver), çentikli ekran.
7. iPhone'da ana ekrana eklenen web sürümü ile yerel uygulamanın aynı telefonda yan yana durması.

Bilinen görünüm eksiği: Android'de koyu başlığın üstünde durum çubuğu açık renkli kalıyor.

## Seçim: Capacitor 9 (MIT)

Mevcut kod olduğu gibi kullanılır; tek kod tabanı kalır. React Native veya ayrı Swift/Kotlin uygulaması bütün ekranların yeniden
yazılmasını gerektirirdi. Bedeli: arayüz web görünümünde çalışır, bu yüzden Apple'ın "yalnız web sitesi olmasın" kuralı (4.2) için
çevrimdışı çalışma, kamera, bildirim ve Sağlık bağlantısı önem kazanır.

## Komutlar

```powershell
npm run build:native
```

`dist-native/` klasörünü derler, simge ve açılış ekranlarını `public/favicon.svg` dosyasından üretir, sürüm numarasını `package.json`
dosyasından alır ve iki projeye kopyalar. Android Studio kurulduktan sonra `npx cap open android` ile açılır.

Bilgisayara bir şey kurmadan derleme: GitHub'da Actions > "iOS ve Android derlemesi" > Run workflow. Deneme APK'sı (125 MB) "Artifacts"
altında çıkar ve telefona elle kurulabilir; deneme imzası taşır, güncelleme veya mağaza için kullanılamaz. Öykünücü denemesinin ekran görüntüleri de oradadır.

## Web sürümünden farkları

| Konu | Mağaza sürümü |
|---|---|
| Service worker | Yok; bütün dosyalar pakettedir |
| Görsel model (97 MB) | Paketin içinde, indirme sorulmaz. Uygulama yaklaşık 135 MB olur |
| Dosya verme (yedek, CSV, takvim) | Geçici klasöre yazılıp paylaşım menüsüne verilir (`src/lib/native.ts`); web görünümü dosya indiremez |
| Hatırlatıcı | Gerçek bildirim (`@capacitor/local-notifications`, MIT); web'de takvim dosyası |
| Kilo alma | Health Connect veya Apple Sağlık'tan (`@capgo/capacitor-health`, MPL-2.0), yalnız kilo ve yalnız okuma; web'de dosyadan |
| Ana ekrana ekleme yardımı | Gizli |
| Gizlilik ekranı | Barındırma ve model indirme satırları gizli |

Koddaki ayrım tek sabittir: `__NATIVE__` (`vite build --mode native`). Web derlemesinde false olduğu için bu kod web paketine girmez.

## Gizlilik ayarları

- Android: `allowBackup="false"` ve `data_extraction_rules.xml`; kayıtlar Google Drive yedeğine veya telefon aktarımına girmez.
- İzinler: internet, kamera, bildirim ve kiloyu okuma. Sağlık eklentisinin istediği öteki 40'tan fazla izin manifestte tek tek çıkarıldı. iOS açıklamaları Türkçe.
- iOS'ta kayıtların iCloud cihaz yedeğine girmesi henüz kapatılmadı; gerçek iPhone denemesinde ele alınacak.
- İmza anahtarları `.gitignore` içinde; depoya girmez.

## Yapılanlar ve kalanlar

| İş | Durum |
|---|---|
| Android ve iOS projesi, simge, açılış ekranı, izinler, sürüm | ✅ |
| GitHub Actions'ta Android APK ve iOS simülatör derlemesi | ✅ |
| Öykünücü ve simülatör denemesi | ✅ yukarıdaki tablo |
| Yerel bildirim | ✅ öykünücüde; gerçek telefonda 🔵 |
| Health Connect ve Apple Sağlık'tan kilo | 🟡 kod ve izin ekranı hazır; gerçek veriyle denenmedi. Beslenme verisi yazılmıyor |
| Telefonda kamera, barkod, fotoğraf modeli ve hız denemesi | 🔵 bir telefon gerekiyor |
| Mağaza imzası ve AAB/IPA | 🔵 hesap ve imza anahtarı gerekiyor |
| Gerçek ana ekran widget'ı | ❌ Kotlin (Glance) ve Swift (WidgetKit) ile ayrıca yazılır |
| Söyleyerek ekleme | ❌ web görünümünde yok; denenen cihaz içi modeller yetersiz ([konusma.md](konusma.md)). Klavyenin mikrofonu çalışır |
| Web sürümündeki kayıtları taşıma | Yedek dosyasıyla (ilk ekranda "Tabak'taki kayıtlarımı getir"); otomatik geçiş yok |

Sağlık eklentisi için bakılan öteki projeler: [mley/capacitor-health](https://github.com/mley/capacitor-health) (MIT),
[Flomentum-Solutions/capacitor-health-extended](https://github.com/Flomentum-Solutions/capacitor-health-extended) (MIT). Seçilen: [Cap-go/capacitor-health](https://github.com/Cap-go/capacitor-health).

## Senin yapman gerekenler

- Bir Android telefonda deneme APK'sını kurup yukarıdaki yedi maddeye bakmak.
- Android'i aileye mağazasız vermek: Google'ın ücretsiz [sınırlı dağıtım hesabı](https://developer.android.com/developer-verification/guides/limited-distribution) (50 cihaza kadar).
- iPhone'da denemek: Apple Developer üyeliği, yılda 99 $. Mağaza: Google için bir kez 25 $.
- `appId` 1.8.0'dan beri `com.ziftbase.yemilo`. Mağazaya ilk yüklemeden sonra **değiştirilemez**. Eski kimlikli deneme APK'sı kuruluysa ayrı bir uygulama olarak kalır; kayıtları
  yedek dosyasıyla alınır. Mağaza metinleri: [magaza.md](magaza.md).
