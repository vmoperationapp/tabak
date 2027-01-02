# Fotoğrafı internette inceleme

Durum (2 Ocak 2027): **1.11.0 ile, kullanıcı onayıyla yayınlandı.** Her cihazda kapalı gelir; kişi izin vermeden fotoğraf gitmez.

## Neden bu yol

Telefondaki model 166 yiyecekten 92'sini sormadan buluyor, büyük modeller 141–156'sını. Aranan, büyük modeli ücret ödemeden kullanmaktı:

| Yol | Sonuç |
|---|---|
| ChatGPT Plus üyeliğini bağlamak | Üyelik API'yi kapsamaz, başkalarının kullandığı uygulamaya bağlanamaz |
| Gemini ücretsiz katman | Doğruluk yeterli (145), ama ücretsizde içerik Google'ın ürünlerini geliştirmekte kullanılıyor; sık "yoğunluk" hatası |
| **Cloudflare Workers AI ücretsiz hakkı** | **Seçildi.** Uygulama zaten Cloudflare'de; anahtar gerekmez, fotoğraf [eğitimde kullanılmaz ve yanıttan sonra tutulmaz](https://developers.cloudflare.com/workers-ai/platform/data-usage/), hak bitince [istek reddedilir](https://developers.cloudflare.com/workers-ai/platform/pricing/) |
| Kendi modelimizi daha çok eğitmek | Ücretsiz, ama kazancı belirsiz; internet yokken çalışan model olarak duruyor |

Ölçümler: `docs/ai-test-modu.md`.

## Parçalar

| Parça | Dosya |
|---|---|
| Uç: sınırlar, istem, yanıtın denetimi | `server/analyse.mjs` |
| Söylenen adı listeye bağlama | `server/names.mjs` |
| Cloudflare girişi (`/yemilo/api/foto`, öteki her şey dosyadır) | `server/worker.mjs`, `wrangler.jsonc` |
| Uygulama tarafı | `src/lib/cloudPhoto.ts`, `src/components/CloudFoods.tsx` |
| İzin ve ayar (`cloudPhoto`) | `src/components/AiCard.tsx`, `src/screens/VisionSettings.tsx` |
| Testler | `tests/unit/cloudphoto.test.ts`, `tests/e2e/cloud-photo.spec.ts`, canlıda `live.spec.ts` |

`server/providers.mjs` (Gemini, OpenAI, Claude) yalnız ücretli ölçüm betiğinindir; uygulamaya bağlı değildir.

## Akış

Öğüne eklenen fotoğraf (çekilen ya da galeriden seçilen; 1024 px, konum bilgisi silinmiş JPEG) → uç → `@cf/google/gemma-4-26b-a4b-it` → yiyecek listesi → kişi dokunur ya da "Hepsini ekle" der.

- Listemizdeki yemek uygulamanın kendi değerleriyle, modelin gramıyla gelir. Listede olmayan yiyecek modelin adı ve değerleriyle gelir; alerjeni, eti ve domuzu **bilinmiyor** sayılır.
  Makroları enerjisini tutmuyorsa hiç gösterilmez.
- Miktar tahmin işareti taşır, kalori aralığı gösterilir.
- İnternet yoksa, hak bittiyse ya da hata olduysa telefondaki model (inmişse) devralır; yoksa arama kutusu kalır. Kayıtlı öğünü açmak fotoğrafı göndermez;
  yalnız fotoğrafla kaydedilmiş öğünde kişi "Yemekleri bul" derse gider.
- `ai-` yiyeceği öğünde kendi değerleriyle durur; yalnız favoriye eklenince "Yemeklerim"e yazılır.

## Sınırlar ve para

- Ücretsiz planda günde 10.000 birim vardır, Türkiye saatiyle 03.00'te yenilenir. Bir fotoğraf ortalama 26 (tek yemek) ile 34 (kalabalık sofra) birim: **günde yaklaşık 300–380 fotoğraf, bütün kullanıcılar için ortak**
  (1.11.1'e kadar 57 birim, 180–220 fotoğraf). Hesabın "Free $0" planında olduğu panelden görüldü (2 Ocak 2027).
- Hak bitince Cloudflare isteği reddeder; uç o gün bir daha sormaz. Ücretsiz planda para yazılmaz.
- **Cloudflare hesabı Workers Paid'e geçerse aşım ücretli olur.** Geçmeden önce `wrangler.jsonc` içindeki `ai` satırı kaldırılıp yayınlanmalı.
- Uç yalnız uygulamanın dört adresini kabul eder, 700 KB ve 2048 px'i geçen ya da JPEG olmayan dosyayı modele sormaz, kişi başına günde 40 istek verir. Adres denetimi tarayıcı dışından
  taklit edilebilir; sayaç sunucu belleğindedir, kopya değişince sıfırlanır. En kötü sonuç o günkü ortak hakkın bitmesidir: para ya da kayıt kaybı olmaz.
- Uç fotoğrafı saklamaz, günlüğe yazmaz; adı, profili ve kayıtları almaz. Cloudflare günlüğü (`observability`) bilerek açılmadı.

## Bağımsız denetim (2 Ocak 2027)

Kodu yazmayan bir ajan baktı: izinsiz fotoğraf gönderen yol bulmadı; ayar yedekle ya da taşımayla başka cihaza geçmiyor. Yedi eksik buldu, hepsi düzeltildi: galeriden seçilen fotoğraf gizlilik
metninde yoktu, yalnız fotoğraflı eski öğünde izin sonuçsuz kalıyordu, `ai-` yiyeceği favoriye boş ekleniyordu, gece yarısını geçen ret yeni günü kapatıyordu, iki düğmede klavye odağı
kayboluyordu, aynı yemekten iki tane tek sayılıyordu ve listede olmayan içkiler düşüyordu, boyu söylenmeyen istek bütünüyle belleğe alınıyordu.

## 1.11.1: sorulacağı yer

1.11.0'da telefondaki modeli açık olan kişiye internette inceleme yalnız Bugün ekranında öneriliyordu. Kullanıcı aynı akşam fotoğraf ekledi, hiçbir öneri görmedi ve yine telefondaki modelin
yanlışlarına baktı (fasulye görülmedi, tepsinin tamamına "Fırında somon"). Değişen: ilk yeni fotoğrafta bir kez sorulur ve yanıttan önce telefondaki model bakmaz; istemeyene fotoğrafın altında
"İnternette incele" düğmesi kalır; incelenemeyip telefondaki modele geçilirse nedeni yazar; kayıtlı fotoğrafa telefondaki model kendiliğinden bakmaz. `cloud-photo.spec.ts`.

## Yeni istem (2 Ocak 2027, henüz yayında değil)

Kullanıcı 1.11.1'de salçalı tavuk soteye "levrek" yanıtı aldı. Yayındaki istem 351 kimlikten birini seçtiriyordu; yenisinde model önce gördüğünü, sonra adını yazıyor, adı listeye sunucu
bağlıyor (`server/names.mjs`). Aynı fotoğraflar, aynı model, ikisi de Google'ın ücretsiz katmanında:

| Set | Eski istem | Yeni istem |
|---|---|---|
| Türk sofraları, ikisinin de yanıtladığı 36 fotoğraf, 127 yiyecek | 115 doğru, 10 yanlış | 114 doğru, 12 yanlış |
| Daha önce kullanılmamış 67 fotoğraf, ana malzeme (tavuk, et, deniz) | 63 doğru | 63 doğru |
| Aynı 36 sofrada fotoğraf başına birim | 55 | 32 |

- **Yeni istem daha isabetli değil, daha ucuz.** Sofra başına doğru sayısındaki fark -0,03 (%95 aralık -0,22 ile 0,19).
- "Levrek" hatası yeniden üretilemedi: 67 fotoğrafta iki istem de ete ya da tavuğa balık demedi. Nedeni listeden seçtirmek olabilir, ama ölçüm bunu göstermedi. Kalan dört hata iki istemde de
  soslu tavukta (25 fotoğrafın 4'ü: kuzu, et sote, türlü, menemen dendi).
- Eski istemin Cloudflare'deki sonucu (41 sofra, 161 yiyecek: 136 doğru) yeninin Google'daki sonucuyla (147) karşılaştırılmaz: aynı eski istem 36 sofrada Cloudflare'de 108, Google'da 115 doğru verdi.
- 48 tartılı tabakta kalori hatası 76 kcal; eskisi 93 (Cloudflare'de ve başka bir istemle ölçüldü, bu yüzden kazanç sayılmaz).
- Yanıtı okunamayan fotoğraf sayılmadı: sofralarda eskide 6, yenide 1; 70'lik sette eskide 2, yenide 1. Yeni istem Cloudflare'in kendisinde henüz denenmedi.
- Domuz görülen yiyecek artık domuzsuz kayda bağlanmaz (`cloudphoto.test.ts`).

## Canlı sonuç (2 Ocak 2027, 1.11.0)

- Yayın anahtarı yapay zekâ bağlantılı Worker'ı kabul etti; iki adres de güncellendi, `ziftbase.com` ana sayfası açık.
- Temiz bir telefon tarayıcısıyla üç halka açık sofra fotoğrafı (ölçüm setinden; yeni bir doğruluk ölçümü değil). İzinden önce istek 0; yanıt 2,8–5,9 sn; üçü de öğün olarak kaydedildi:

| Fotoğraf | Adres, tarayıcı | Yanıt |
|---|---|---|
| Kahvaltı tabağı | ziftbase.com, Chromium | 5 yiyeceğin 5'i doğru |
| Uçak tepsisi | Eski adres, WebKit | Mantı, tatlı, çay doğru; bakliyat salatasına "zeytinyağlı bezelye" dedi |
| Lokanta sofrası | ziftbase.com, WebKit | Salata ve şarap doğru; lahmacuna "omlet", içli köfteye "kızarmış top" dedi, ezmeyi görmedi |

- iPhone 14 Pro'ya 1.11.0 üstüne kuruldu ve açıldı (Mac'teki Xcode ile, kablosuz). Fotoğraf inceleme telefonun uygulamasında denenmedi.
- Canlıda işlemci süresi ölçülmedi; üç istek de sınır hatası vermeden yanıtlandı (bu bilgisayarda ortalama 1,6–2,2 ms, sınır 10 ms).
