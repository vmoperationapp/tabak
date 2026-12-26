# iOS ve Android uygulaması

Durum (26 Aralık 2026): **iki proje de depoda ve web koduyla birlikte üretiliyor; APK veya iPhone derlemesi henüz alınmadı.** Bu
bilgisayarda Android SDK yok (kurulumu lisans kabulü ister) ve iOS derlemesi macOS ister. İkisi için de elle başlatılan bir GitHub Actions
dosyası hazır; depoya gönderilmeden çalışmaz, bu yüzden denenmedi.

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

Bilgisayara bir şey kurmadan derleme: GitHub'da Actions > "iOS ve Android derlemesi" > Run workflow. Deneme APK'sı "Artifacts"
altında çıkar. iOS işi yalnız simülatör derlemesini doğrular.

## Web sürümünden farkları

| Konu | Mağaza sürümü |
|---|---|
| Service worker | Yok; bütün dosyalar pakettedir |
| Görsel model (97 MB) | Paketin içinde, indirme sorulmaz. Uygulama yaklaşık 135 MB olur |
| Dosya verme (yedek, CSV, takvim) | Geçici klasöre yazılıp paylaşım menüsüne verilir (`src/lib/native.ts`); web görünümü dosya indiremez |
| Ana ekrana ekleme yardımı | Gizli |
| Gizlilik ekranı | GitHub Pages ve model indirme satırları gizli |

Koddaki ayrım tek sabittir: `__NATIVE__` (`vite build --mode native`). Web derlemesinde false olduğu için bu kod web paketine girmez.

## Gizlilik ayarları

- Android: `allowBackup="false"` ve `data_extraction_rules.xml`; kayıtlar Google Drive yedeğine veya telefon aktarımına girmez.
- İzinler: yalnız internet ve kamera. iOS açıklamaları Türkçe yazıldı.
- iOS'ta kayıtların iCloud cihaz yedeğine girmesi henüz kapatılmadı; ilk iPhone denemesinde ele alınacak.
- İmza anahtarları `.gitignore` içinde; depoya girmez.

## Yapılanlar ve kalanlar

| İş | Durum |
|---|---|
| Android ve iOS projesi, simge, açılış ekranı, izinler, sürüm | ✅ |
| Mağaza derlemesi (`dist-native`) ve tarayıcıda kısa deneme: açılış, yedek paylaşımı, hata yok | ✅ |
| GitHub Actions derleme dosyası | 🟡 yazıldı, çalıştırılmadı |
| Telefonda kamera, barkod, fotoğraf modeli ve hız denemesi | ⛔ APK gerekiyor |
| Yerel bildirim (`@capacitor/local-notifications`, MIT) | ❌ sıradaki iş |
| Health Connect ve Apple Health | ❌ telefonda deneme gerekiyor; Apple tarafı üyelik ister |
| Gerçek ana ekran widget'ı | ❌ Kotlin (Glance) ve Swift (WidgetKit) ile ayrıca yazılır |
| Söyleyerek ekleme | ❌ web görünümünde yok; cihaz içi tanıma eklentisi gerekir |
| Web sürümündeki kayıtları taşıma | Yedek dosyasıyla; otomatik geçiş yok |

## Senin yapman gerekenler

- Şimdi: hiçbir şey. Yayına onay verirsen derlemeyi GitHub üzerinde ben başlatabilirim; ücretsizdir.
- Android'i aileye mağazasız vermek: Google'ın ücretsiz [sınırlı dağıtım hesabı](https://developer.android.com/developer-verification/guides/limited-distribution) (50 cihaza kadar).
- iPhone'da denemek: Apple Developer üyeliği, yılda 99 $. Mağaza: Google için bir kez 25 $.
- `appId` şu an `io.github.vmoperationapp.tabak`. Mağazaya ilk yüklemeden sonra **değiştirilemez**; istediğin başka bir ad varsa önce söyle.
