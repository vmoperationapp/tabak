# Ücretsiz ve premium üyelik mimarisi

Durum (26 Aralık 2026): **tasarım ve cihaz tarafındaki katman hazır, hiçbir şey açık değil.** Hesap, sunucu, ödeme veya ücretli servis
yok; uygulamada fiyat ya da kilit görünmüyor. Kod: `src/lib/membership.ts` (`MEMBERSHIP_ENABLED = false`), testler
`tests/unit/membership.test.ts`. Maliyet ve hukuk tarafı: [karar-ticari.md](karar-ticari.md).

## İlkeler

1. **Bugün ücretsiz olan ücretsiz kalır.** Öğün, su, kilo, plan, tarif, rapor, barkod, cihazdaki fotoğraf önerisi, yedek alma ve silme
   hiçbir zaman üyeliğe bağlanmaz.
2. **Yalnız kullandıkça bize gider yazan yeni özellikler ücretli olabilir:** bulutta ayrıntılı fotoğraf analizi ve cihazlar arası eşitleme.
3. **Güvenlik kuralları satılmaz.** 18 yaş altı, hamilelik, yeme bozukluğu öyküsü ve tıbbi beslenme kuralları her üyelikte aynıdır.
4. **Sağlık kaydı üyelik sunucusuna gitmez.** Sunucu yalnız rastgele bir kimlik, üyelik türü ve kullanım sayısı bilir.
5. **Üyelik bitince veri kilitlenmez.** Kayıtlar cihazda kalır, yedek alınır; yalnız ücretli özellik durur.

## Üyelik türleri (öneri, kesin değil)

| | Ücretsiz | Premium |
|---|---|---|
| Bugünkü bütün özellikler | Sınırsız | Sınırsız |
| Cihazdaki fotoğraf önerisi | Sınırsız | Sınırsız |
| Bulutta ayrıntılı fotoğraf analizi | Ayda 5 | Ayda 150 |
| Şifreli eşitleme | Yok | 5 cihaza kadar |

Fiyat bilerek yazılmadı: önce bulut analizinin doğruluğu ve analiz başına gider ölçülmeli
([multimodal-karsilastirma.md](multimodal-karsilastirma.md)).

## Parçalar

```
Uygulama (cihaz)                         Küçük sunucu                       Dış servisler
────────────────                         ────────────                       ─────────────
membership.ts                            /giris     tek kullanımlık kod     e-posta gönderimi
  access(özellik, kullanım)              /uyelik    imzalı belge verir  ←   App Store / Google Play bildirimi
  readMembership(belge) ← açık anahtar   /analiz    sınır + üyelik denetimi → yapay zekâ servisi (anahtar burada)
                                         /hesap     DELETE: hepsini siler
IndexedDB: kayıtlar (çıkmaz)             tablo: kimlik, üyelik, bitiş, aylık sayaç
```

**Üyelik belgesi.** Sunucu `{sub, tier, exp}` içeriğini özel anahtarıyla imzalar (ES256). Uygulama belgeyi açık anahtarla cihazda
doğrular; böylece çevrimdışıyken de çalışır. Belge kısa süreli olur, süresi dolunca 7 gün daha tanınır, sonra kişi ücretsiz üyeliğe
döner. Cihazda değiştirilen, bozuk veya eksik belge hata vermez, ücretsiz sayılır.

**Sınırlar.** Bağlayıcı sayaç sunucudadır. Cihazdaki sayı yalnız "3 analiz kaldı" yazmak içindir, çünkü tarayıcı verisini silen kişi onu sıfırlar.
Sunucuda ayrıca herkes için günlük toplam tavan bulunur; tavan dolunca analiz durur, fatura büyümez.

**Bulut analizi.** Her fotoğrafta ayrı onay istenir, konum bilgisi silinir, yalnız fotoğraf gider, sunucu saklamaz. 18 yaş altına kapalıdır.
Yanıt hazır değilse veya reddedilirse cihazdaki öneri çalışmaya devam eder.

**Hesap silme.** Uygulama içinden tek işlem; sunucudaki satır ve sayaç silinir, mağaza aboneliğinin ayrıca iptal edilmesi gerektiği söylenir.

## Satın alma seçenekleri

| Yol | Lisans / gider | Not |
|---|---|---|
| `cordova-plugin-purchase` + kendi sunucumuz | MIT | Capacitor ile çalışıyor; fiş doğrulamayı biz yazarız |
| `@capgo/native-purchases` + kendi sunucumuz | MPL-2.0 | StoreKit 2 ve Play Billing; eklentide değişiklik yapılırsa o dosyalar açık paylaşılır |
| RevenueCat (`@revenuecat/purchases-capacitor`) | MIT; aylık izlenen gelir [2.500 $'a kadar ücretsiz, sonra %1](https://www.revenuecat.com/pricing.md) | En az iş; üyelik bilgisi üçüncü bir şirkete gider, gizlilik metnine yazılmalı |

Öneri: mağazaya çıkılırsa RevenueCat ile başlamak; fiş doğrulama ve yenileme hataları en çok burada çıkar. Web sürümünde satış
yapılmaz; web'de üyelik, aynı hesapla giriş yapınca görünür.

## Açmak için sıra

Her adım bir öncekinin sonucuna bağlıdır; 1. adım dışındakiler senin onayını ve hesaplarını ister.

1. ✅ Üyelik katmanı ve testleri (bugün; kapalı).
2. Bulut modellerinin doğruluk ölçümü: test hazır; API anahtarı ve harcama onayı gerekiyor (ucuz üç model yaklaşık 1 $, altı model 5–9 $).
3. Ölçüm yeterliyse yalnız senin kullandığın `/analiz` sunucusu.
4. Yurt dışına veri aktarımı ve aydınlatma metni için hukukçu görüşü.
5. Hesap ve eşitleme; Apple (yılda 99 $) ve Google (bir kez 25 $) geliştirici hesapları.
6. Mağaza aboneliği, kapalı deneme, sonra `MEMBERSHIP_ENABLED`.

## Bilinen eksikler

Sunucu kodu, giriş ekranı, satın alma ekranı ve eşitleme yazılmadı. Bunlar hesap ve anahtar olmadan denenemez; denenmemiş ödeme kodu
yazmak yerine sınırları ve belgeyi sabitledim. `PAID_FEATURES` içindeki sayılar öneridir.
