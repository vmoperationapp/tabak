# Mağaza metinleri (hazırlık)

Yayınlanmadı; hesap ve imza anahtarı gerekiyor ([native.md](native.md)). Sınırlar `tests/unit/store.test.ts` ile denetlenir. Uygulama kimliği iki mağazada
da `com.ziftbase.yemilo`; ilk yüklemeden sonra değiştirilemez.

| Alan | Sınır | Türkçe | İngilizce |
|---|---|---|---|
| Ad (Google Play, App Store) | 30 | Yemilo: Beslenme ve Kilo | Yemilo: Food & Weight Diary |
| Alt başlık (App Store) | 30 | Öğün, su ve kilo günlüğü | Meals, water and weight |
| Kısa açıklama (Google Play) | 80 | Öğün, su ve kilo günlüğü. Hesap yok, reklam yok, kayıtlar telefonunuzda kalır. | Meal, water and weight diary. No account, no ads, your entries stay on device. |
| Anahtar kelimeler (App Store) | 100 | kalori,beslenme,diyet,öğün,su,kilo,makro,barkod,tarif,türk mutfağı,yemek,günlük | calorie,nutrition,meal,water,weight,macro,barcode,recipe,turkish food,diary,tracker |

## Uzun açıklama

**Türkçe**

> Yemilo öğün, su ve kilo günlüğünüzdür. Türk mutfağından 160 yemek, ev ölçüleriyle: bir kase, iki dilim, bir kaşık.
>
> • Yazın, arayın, barkod okutun ya da fotoğrafını çekin; onaylamadan hiçbir yemek eklenmez.
> • Kalan enerjinize, beslenme tercihinize ve alerjenlerinize göre örnek tabaklar.
> • Haftalık plan, alışveriş listesi ve 23 ev yemeği tarifi.
> • Su hedefi, kilo grafiği, haftalık ve aylık rapor.
> • Hesap, reklam ve kullanım takibi yok. Kayıtlarınız telefonunuzda durur; yedeğini siz alırsınız.
>
> Kalori ve besin değerleri yaklaşıktır, porsiyonu siz düzeltirsiniz. Yemilo tıbbi tavsiye vermez. 18 yaşından küçükler, hamileler, emzirenler ve yeme
> bozukluğu öyküsü olanlar için kilo verme hedefi hesaplamaz.

**İngilizce**

> Yemilo is your diary for meals, water and weight, with 160 Turkish dishes and 202 American and world foods in household measures: a bowl, two slices, a spoon.
>
> • Type, search, scan a barcode or take a photo; nothing is added until you confirm.
> • Sample plates that fit your remaining energy, diet and allergens.
> • Weekly plan, shopping list and 23 home recipes.
> • Water goal, weight chart, weekly and monthly reports.
> • No account, no ads, no tracking. Your entries stay on your phone and you keep the backup.
>
> Calorie and nutrient values are approximate and you adjust the portion. Yemilo does not give medical advice. It does not set a weight-loss target for people
> under 18, pregnant or breastfeeding, or with a history of eating disorders.

## Öteki alanlar

| Alan | Değer |
|---|---|
| Gizlilik politikası | https://ziftbase.com/yemilo/privacypolicy |
| Web sitesi | https://ziftbase.com/yemilo/ |
| Kategori | Sağlık ve fitness |
| Veri güvenliği formu | Hesap ve takip yok. Barkod aranırsa yalnız barkod numarası Open Food Facts'e gider. Kişi açarsa öğün fotoğrafı işlenmek üzere Cloudflare'e gider, tutulmaz ("geçici işleme"; formda Fotoğraflar, isteğe bağlı, uygulama işlevi diye beyan edilir) |
| Sağlık verisi | Yalnız kilo okunur, kişi dokununca; paylaşılmaz, reklamda kullanılmaz |
| Görseller | Simge `npm run build:native` ile, öykünücü ekranları GitHub Actions çıktısında; mağaza görselleri gerçek telefonda çekilecek |

Yayından önce: "Yemilo" adının marka ve mağaza kaydı araştırılmadı. Uluslararası yayından önce bakılmalı.
