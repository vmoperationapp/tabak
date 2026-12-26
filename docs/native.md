# iOS ve Android uygulaması

Durum (26 Aralık 2026, 1.6.0): **iki uygulama da derleniyor ve sanal telefonda çalışıyor.** Android deneme APK'sı ve iPhone simülatör sürümü GitHub Actions'ta
ücretsiz üretiliyor. **Gerçek telefonda hiç denenmedi, mağazaya gönderilmedi, imzalı sürüm yok.**

## Sanal telefonda denenenler

Android 15 öykünücüsü (Pixel, x86_64; [çalıştırma](https://github.com/vmoperationapp/tabak/actions/runs/51993711680)), gerçek APK, `tests/native/android.mjs`: **11 denemenin 11'i geçti.**

| Deneme | Sonuç |
|---|---|
| Uygulama açılıyor, Türkçe ekran | ✅ |
| Öğün kaydı; uygulama kapatılıp internet kesilince kayıt duruyor | ✅ |
| Kamera düğmesi telefonun kamerasını açıyor, çekilen fotoğraf öğüne geliyor | ✅ |
| Galeri düğmesi sistemin fotoğraf seçicisini açıyor | ✅ |
| Barkod ekranında canlı kamera görüntüsü (480×640) | ✅ Gerçek bir barkod okutulmadı |
| Fotoğraf modeli paketten yükleniyor, fotoğrafı inceliyor | ✅ 7–10 sn; öykünücü süresi, telefon hızı değildir |
| Hatırlatıcı bildirimi, uygulama kapalıyken saatinde | ✅ |
| Health Connect izin ekranı açılıyor; izin yoksa kilo uydurulmuyor | ✅ Gerçek kilo verisiyle denenmedi |
| Yedek dosyası paylaşım menüsüne veriliyor | ✅ |
| Çökme | Yok |

iPhone simülatörü (`tests/native/ios.yaml`, Maestro): iPhone 17 Pro, iOS 26.5'te açılış, profilsiz başlama, Bugün, öğün ekleme ekranı ve kapatıp
açınca kaydın durması geçti ([çalıştırma](https://github.com/vmoperationapp/tabak/actions/runs/51993711680)). Kamera, bildirim ve Sağlık simülatörde denenmedi.

Öykünücünün yakaladığı iki uygulama hatası düzeltildi: Android 11 ve sonrasında "Fotoğraf çek" kamera yerine galeriyi açıyordu (manifestte `queries` eksikti);
hatırlatıcı kurulurken telefonun "Alarmlar ve hatırlatıcılar" ayar ekranı açılıyordu. İki başarısız deneme ise uygulamadan değil, sınama betiğinin yanlış düğmeyi aramasındandı.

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
| Gizlilik ekranı | GitHub Pages ve model indirme satırları gizli |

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
| Web sürümündeki kayıtları taşıma | Yedek dosyasıyla; otomatik geçiş yok |

Sağlık eklentisi için bakılan öteki projeler: [mley/capacitor-health](https://github.com/mley/capacitor-health) (MIT),
[Flomentum-Solutions/capacitor-health-extended](https://github.com/Flomentum-Solutions/capacitor-health-extended) (MIT). Seçilen: [Cap-go/capacitor-health](https://github.com/Cap-go/capacitor-health).

## Senin yapman gerekenler

- Bir Android telefonda deneme APK'sını kurup yukarıdaki yedi maddeye bakmak.
- Android'i aileye mağazasız vermek: Google'ın ücretsiz [sınırlı dağıtım hesabı](https://developer.android.com/developer-verification/guides/limited-distribution) (50 cihaza kadar).
- iPhone'da denemek: Apple Developer üyeliği, yılda 99 $. Mağaza: Google için bir kez 25 $.
- `appId` şu an `io.github.vmoperationapp.tabak`. Mağazaya ilk yüklemeden sonra **değiştirilemez**; istediğin başka bir ad varsa önce söyle.
