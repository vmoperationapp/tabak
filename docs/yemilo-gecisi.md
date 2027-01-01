# Yemilo'ya geçiş: ad, adres ve kayıtlar

1.8.0'da Tabak'ın adı **Yemilo**, adresi **https://ziftbase.com/yemilo/** oldu. Yemilo, Zift Base çatısı altında ayrı bir üründür. Uygulama
baştan yazılmadı; aynı kod iki adreste çalışır.

| | Yeni | Eski |
|---|---|---|
| Adres | https://ziftbase.com/yemilo/ | https://vmoperationapp.github.io/tabak/ |
| Barındırma | Cloudflare, `yemilo` adlı Worker, yalnız durağan dosya | GitHub Pages, `main` dalı |
| Yayın | `npm run deploy:site` | `main` dalına gönderince (`deploy.yml`) |
| Ana ekran adı | Yemilo | Tabak (ikisi yan yana dururken karışmasın diye) |
| Arama motorları | Listelenir | `noindex`; canonical yeni adresi gösterir |

## Zift Base'in öteki sayfaları

`ziftbase.com` ana sayfası ayrı bir Cloudflare projesidir (`ziftbase`, Pages). `wrangler.jsonc` yalnız iki yolu üstlenir: `ziftbase.com/yemilo` ve
`ziftbase.com/yemilo/*`. Geri kalan her adres eskisi gibi Pages projesine gider. `www.ziftbase.com/yemilo` küçük bir Worker ile (`site/www/`)
`www`'suz adrese yönlenir; yoksa kayıtlar iki adrese bölünürdü.

Maliyet: durağan dosya istekleri Cloudflare'in ücretsiz planında bedavadır. Yönlendirme Worker'ı hesabın günlük 100.000 ücretsiz isteğini
öteki Worker'larla paylaşır; yalnız `www` ile yazan ziyaretçide çalışır.

**Bilinmesi gereken:** tarayıcı kayıtları yola değil alan adına bağlar. İleride `ziftbase.com` altına konan başka bir uygulama aynı kayıt alanını
paylaşır. Yemilo'nun adları (`tabak` veritabanı, `tabak-*` önbellekler) kendine özeldir ve yalnız onlara dokunur. `ziftbase.com` köküne bir gün service
worker konursa kapsamı `/yemilo/` yolunu yönetmemeli; Yemilo'nunki daha dar olduğu için önceliklidir.

**Kural:** `ziftbase.com` altındaki her sayfa, teknik olarak Yemilo'nun kayıtlarını okuyabilir. Bu yüzden ana sayfaya dışarıdan betik, reklam ya da sohbet eklentisi
konmaz. Tam ayrım ancak ayrı bir alan adıyla (`yemilo.ziftbase.com`) olur; adresi kullanıcı seçti, değişirse kayıtların bir kez daha taşınması gerekir.

**Analiz betiği:** Cloudflare bu alan adındaki sayfalara kendi ziyaretçi analizi betiğini (`static.cloudflareinsights.com`) kendiliğinden ekliyor. Yemilo'nun
gizlilik sözüyle çeliştiği için yalnız Yemilo sayfalarında `Cache-Control: no-transform` ile engellendi (`site/_headers`); Zift Base'in ayarı değişmedi. İlk canlı
testte yakalandı, `tests/e2e/live.spec.ts` her yayından sonra denetler. Cloudflare'in ağ hatası bildirimi (NEL başlığı) alan adının ortak ayarıdır ve kapatılmadı;
Gizlilik ekranında yazar.

**http:** alan adının "her zaman https" ayarı kapalı ve öteki projeleri de etkileyeceği için açılmadı. `index.html` başındaki küçük betik yalnız Yemilo'yu
`https://` adresine çevirir.

## Kayıtların taşınması

Kayıtlar tarayıcıda, adrese bağlı durur; yeni adres onları göremez. İki yol var, ikisi de `#/tasi` ekranında:

1. **Tek dokunuşla.** Eski adresteki "Taşı" düğmesi yeni adresi yeni bir sayfada açar; iki sayfa aynı tarayıcıda `postMessage` ile konuşur. Kayıt
   internete çıkmaz.
2. **Dosyayla.** Eski uygulamada "Dosyayı kaydet", yenisinde ilk ekrandaki "Tabak'taki kayıtlarımı getir". Sayfa açılamazsa ve iPhone ana ekranında
   bu yol kullanılır: iPhone, ana ekrandaki her uygulamaya ayrı kayıt alanı verir.

Güvenceler (`src/lib/move.ts`):

- Eski adresteki hiçbir kayıt silinmez veya değişmez. Kendiliğinden yönlendirme de yoktur.
- İki sayfa yalnız birbirinin adresinden ve penceresinden gelen iletiyi dinler. Gelen veri yedekle aynı doğrulamadan geçer.
- Önce ne geldiği gösterilir; onaylanmadan yazılmaz.
- Yeni adresteki kayıtlar silinmez, gelenler eklenir. Aynı kayıt iki yerde varsa son düzenlenen kalır. Hepsi tek işlemdir: hata olursa hiçbiri yazılmaz.
- İki yerdeki profil farklıysa hangisinin kalacağı sorulur (alerjen, hedef ve su sınırı yan yana görünür).
- Taşınan her satırın özeti saklanır (`movedIn` yeni adreste, `movedOut` eskide). Böylece yeniden taşımada yeni adreste silinen kayıt geri gelmez, değiştirilen ezilmez.
- Fotoğraflar onar onar gider (`veri`, `foto`, `aldim`, `tamam`, `hata` iletileri); 1.8.0'daki sayfayla tek parça konuşulur. Sorun çıkarsa fotoğrafsız taşınabilir.
- Yazıldıktan sonra her satır ve her fotoğrafın her baytı veritabanından yeniden okunup karşılaştırılır. Ancak hepsi tutarsa "taşındı" denir.
- Taşımadan sonra eski adrese kayıt girilirse sayısı gösterilir; yeniden taşınınca yalnız onlar eklenir.

Taşınmayanlar: indirilmiş görsel model (yeni adreste bir kez daha iner, kullanıcıya söylenir) ve hata günlüğü.

Test: `tests/unit/move.test.ts` (4), `tests/e2e/move.spec.ts`. Tarayıcı testi iki gerçek adresi derlenmiş dosyalarla açar: 99 öğün, 135 su, 20 kilo,
fotoğraf, plan ve tarifler birebir gelir; onaysız kapanan sayfa, bozuk dosya ve yabancı bir site kaydı değiştirmez.

## Kodda eski kalan adlar

`tabak` veritabanı, `tabak-*` önbellek ve ayar anahtarları, `tabak-yedek` dosya biçimi, takvim etkinliklerinin kimlikleri ve GitHub deposunun adı
**bilerek** değişmedi. Değişirlerse eski adresteki kayıtlar, eski yedekler ve eski bağlantı çalışmaz. Kullanıcı bunları görmez.

## Yayınlama

İlk kez, Cloudflare'e giriş (tarayıcıda onay ister):

```powershell
npx wrangler@4.177.0 login
```

Derle ve yayınla. Komut önce birim ve tarayıcı testlerini koşar, kaydedilmemiş değişiklik ya da kalan test varsa durur; yayından sonra aynı testleri canlıda koşar:

```powershell
npm run deploy:site
```

Önce yerelde, Cloudflare'in öykünücüsünde denemek için:

```powershell
npm run build:site
```

```powershell
npx wrangler@4.177.0 dev --port 8799
```

Testleri o adrese ya da canlıya karşı koşmak için:

```powershell
$env:YEMILO_URL = 'https://ziftbase.com/yemilo/'; npx playwright test
```

Canlı taşıma testleri iki siteyi birlikte açar: eski adres de (`main`e gönderim, yaklaşık 10 dakika) aynı sürüme gelmeden koşulursa kalır. Önce `main`i gönder.

Yayın bitince bu bilgisayardaki Cloudflare girişini kapat (sonraki yayında yeniden giriş istenir):

```powershell
npx wrangler@4.177.0 logout
```

## Geri alma

- Yeni sürüm bozuksa: `npx wrangler@4.177.0 rollback` bir önceki sürüme döner.
- Yeni adres tümüyle kapatılacaksa Cloudflare'de `yemilo` Worker'ının iki yolu silinir; ana sayfa etkilenmez. Eski adres zaten açıktır.

## Eski adres ne zaman kapanır?

Şimdilik kapanmaz. Herkesin telefonunda taşımanın bittiği tek tek görülmeden kapatılmaz; analiz olmadığı için bunu uygulama söyleyemez, kişilere sormak
gerekir. Eski şerit "Kayıtlarınız Yemilo'ya taşındı" diyorsa o telefon tamamdır.

Kapandığında `src/lib/site.ts` içindeki eski adres (`OLD_ORIGIN`) kabulü de kaldırılır; yoksa o GitHub adresini sonradan alan biri taşıma penceresi açabilir.
