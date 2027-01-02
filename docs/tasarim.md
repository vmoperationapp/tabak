# Tasarım (1.7.0)

Yön, kullanıcının verdiği üç referanstan alındı: Gaia Herbs (sakin botanik dil), OLIPOP (renk ve yazı karakteri), Alison Roman (yemek fotoğrafı ve dergi düzeni).
Yalnız his alındı; görsel, logo, metin ve kod kopyalanmadı.

**Fikir: sofra.** Uygulamada her yemek yuvarlak bir tabaktır. Günün tabağı, takvimdeki günler, alışveriş kutuları ve kamera düğmesi aynı biçimden gelir.
Tek cesur öğe Bugün ekranındaki büyük, dilimli kenarlı tabaktır; gerisi sakin kalır. Gölge, renk geçişi ve buzlu cam yoktur.

## Önce ve sonra

![Karşılama, Bugün, öğün ekleme, fotoğraf analizi](tasarim/ana-ekranlar.webp)
![Geçmiş, rapor, tarifler, tarif](tasarim/oteki-ekranlar.webp)
![Plan, kilo, ayarlar, profil](tasarim/plan-kilo-ayarlar.webp)
![Koyu tema](tasarim/koyu-tema.webp)

Kayıtlar sentetiktir (`scripts/ornek-veri.mjs`). Fotoğraf analizi ekranındaki görsel: "Kofte-pilav.jpg", E4024, CC BY-SA 4.0. Bugün ekranındaki öğle yemeği:
"Pasul me mish viçi.jpg", Gatimet shqiptare, CC BY-SA 4.0. Öteki yemekler: `src/data/foodPhotoCredits.json`. Hepsi Wikimedia Commons'tan; kırpıldı, renkleri düzeltildi.

## Ekran ekran ne değişti

| Ekran | Değişen |
|---|---|
| Bugün | Tabak ortada, altında alınan ve hedef tek satır; makrolar üç sütun; sıradaki öğün için tek ana düğme. Öğünler kart, boş öğünler kesik çizgili yer. Su bardakla sayılır |
| Alt gezinme | Dört sekme aynı; kamera ortada ve her ekranda. Üstte duran ikinci düğme sırası kalktı |
| Öğün ekleme | Arama en üstte, altında barkod, yazma ve elle giriş; fotoğraf kartı; favoriler ve son yedikleriniz fotoğraflı. Yeni: "Önceki öğünler" bütün öğünü tek dokunuşla ekler |
| Fotoğraf analizi | Fotoğraf tam genişlikte, bulunan yiyecekler numaralı ve sınırlı; her satırda yiyeceğin kendi kırpılmış görüntüsü. Yemek adı değiştirilebilir, miktar artı–eksi ya da Az, Orta, Bol ile ayarlanır. Kalori aralığı nedeniyle birlikte yazılır, kayıt düğmesi hep görünür |
| Geçmiş | Her gün bir tabak; halkası günlük hedefin ne kadarının dolduğunu gösterir. Hedef aşılınca uyarı rengi yoktur |
| Rapor | Önce günlük ortalama, sonra grafik, makrolar, öğünler ve yemekler |
| Tarifler | Fotoğraflı ızgara; size uygun olanlar yana kayan büyük kartlar. Tarif sayfası büyük fotoğrafla açılır |
| Plan, alışveriş | Planlanan öğünler tabak fotoğraflı; alışveriş kutuları yuvarlak |
| Kilo | Son ölçüm ve 7 günlük ortalama en üstte |
| Ayarlar, kurulum | Profil kartı ve üç grup; kurulum adımları ilerleme çubuğuyla |
| Üyelik | Yalnız taslak, `#/uyelik`. Canlı sürümde yoktur: `MEMBERSHIP_ENABLED = false` iken dosyası pakete girmez. Fiyat ve satın alma yazılmadı |

## Tasarım sistemi

`src/design/`: `tokens.css` (renk, ölçü, iki tema), `base.css` (yazı, sayfa), `components.css` (düğme, kart, satır, alan, alt sayfa…), `screens.css` (ekrana özel düzen).
Ortak parçalar: `Dish`, `DishStack`, `LargePhoto`, `PhotoCut` (`src/components/Dish.tsx`), `Scallop` ve `MealMark` (`Plate.tsx`), `SwapSheet`.

| Rol | Açık | Koyu |
|---|---|---|
| Zemin | `#F7F3E8` | `#131c18` |
| Ana renk | `#204B40` | aynı aileden daha açık |
| İkincil | `#DDE7D2` | koyu adaçayı |
| Vurgu | `#E8EB8B`, yalnız orman yeşilinin üstünde ve koyu temada ana düğme | aynı |
| Metin | `#242823` | krem |

- Krem zeminde ana düğme orman yeşilidir: limon rengi krem üstünde seçilemiyor. Orman yeşili alanlarda (`.on-forest`) ve koyu temada düğme limon olur.
- Başlık ve büyük rakam Young Serif, arayüz Manrope. İkisi de pakette. Rakamlar düz hizalıdır; Young Serif'in eski biçim sıfırı "o" gibi okunuyordu.
- Öğün renkleri (`#f4c650`, `#ee7657`, `#c79cf0`, `#62cbb9`) ve makro renkleri renk körlüğü benzetimiyle hesaplandı; ikişer ikişer ayrışır. Yine de yanlarında hep ad yazar.

## Yemek fotoğrafları

115 yemeğin küçük fotoğrafı (1 MB, çevrimdışı pakette), 25'inin büyüğü (1,6 MB, görüldükçe saklanır). Kaynak Wikimedia Commons; `scripts/yemek-foto.mjs` üretir,
yazar ve lisans her tarifin altında ve `public/lisanslar.txt` içinde. Sınama setlerindeki fotoğraflar kullanılmadı. Fotoğrafı olmayan yemek baş harfli tabakla görünür;
başka yemeğin fotoğrafı konmaz. Kullanıcının kendi fotoğrafı varsa her zaman o gösterilir.

## Denetim

- `tests/e2e/gorunum.spec.ts`: 21 ekran, karşılama, fotoğraf analizi ve açılan üç sayfa; iki tema, 360 px, Chromium ve WebKit. Yana taşma, inmeyen fotoğraf ve axe-core'un WCAG 2.2 AA
  kuralları (kontrast, ad, dokunma alanı). Bulgu: takvimde gelecek günlerin yazısı 3,0 kontrasttaydı, düzeltildi. Şimdi 0.
- Aynı test 12 ekranın görüntüsünü `tests/e2e/gorunum/` ile karşılaştırır (yalnız Windows'ta Chromium; yazı çizimi sisteme göre değişir). Bilerek değiştirilen tasarımda:
  `npx playwright test gorunum --update-snapshots`, sonra farklara gözle bakın.
- `node scripts/ekranlar.mjs <adres> <klasör>`: bütün ekranların görüntüsü.

## Yapılmayanlar

- Gerçek telefonda ve gerçek kullanıcıyla denenmedi; "premium" hissinin ölçümü yoktur.
- Ekran okuyucuyla elle denenmedi; yalnız otomatik kurallar çalıştı.
- Türk kataloğundaki 160 yemeğin 116'sının fotoğrafı var; ABD ve dünya mutfağından gelen 202 yiyecekte yok.
