# Tepsi ölçümü ve porsiyon denetimi

30 Aralık 2026 · Cihaz modeli tabak-labels-3 ve tabak-ayir-1. Güncel kural ve sonuçlar: [tabak-analizi.md](tabak-analizi.md), "Ocak 2027".

## İlk bölge etiketleri

| Grup | Fotoğraf | Etiket | Bölge modeli | Yakın plan ve sıralama | Tüm öneriler |
|---|---:|---:|---:|---:|---:|
| Geliştirme | 24 | 80 | 58 | 65 | 121 |
| Önceki kör test | 28 | 88 | 59 | 64 | 137 |
| Zor test | 81 | 157 | 121 | 128 | 237 |

Satırlar doğru eşleşme sayısıdır. Kaynak etiketler eksik olabilir. Bir tahmin iki etiketi karşılayamaz. Görsel olarak ayırt edilemeyen adları ve kaynakta izin verilen seçenekleri kabul ediyoruz. Bu ölçüm her fotoğrafın bütün etiketlerini karşılaştırır, koordinat doğruluğunu ölçmez. Zor grupta k002.jpg kaynağı 404 döndü. 20 fotoğrafta ikiden az bölge bulundu. Bunlarda kullanıcıya bütün fotoğraf önerisi gösterildiği için bölge puanı ekran başarısı olarak yorumlanmamalı. Test grupları önceki geliştirmelerde kullanıldığı için yeni ve bağımsız GPT kıyası sayılmaz.

Yerel kullanım için proje kökünden çalıştırın. Klasörlerde yalnız ilgili setteki dosya adına uyan fotoğraflar işlenir.

    node scripts/ml/tray-audit.mjs dev eval/plates
    node scripts/ml/tray-audit.mjs blind .vitest/tray/blind
    node scripts/ml/tray-audit.mjs hard .vitest/tray/hard

Aynı model, görsel ve kırpımla yalnız sıralama değiştiyse --score kullanılabilir. Model veya görsel değiştiğinde önbelleği yeniden üretin.

## Tartı kayıtları

Özel fotoğraflar eval/imports/weighed/photos altında, giriş kayıtları eval/imports/weighed/records.json içinde kalır. Tamamen temsili biçim örneği aşağıdadır.

    [{"photo":"0001.jpg","split":"dev","foods":[{"id":"pirinc-pilavi","tare":210,"gross":370,"kcal100":150,"source":"sentetik örnek"}]}]

Her yiyeceği ayrı tartın. Aynı kaba ekleniyorsa önceki toplamı o eklemenin darası olarak alın. Adet varsa pieces alanına girin. Enerjiyi bağımsız bir tarif hesabından veya ürün etiketinden alıp kaynağı yazın. Tartı tek başına kalori ölçmez. Test için ayrılan görselleri geliştirmede kullanmayın. Yakın kopyaları ve aynı öğünün farklı açılarını ayrıca denetleyin.

    node --test scripts/ml/weighed.test.mjs
    node scripts/ml/weighed.mjs

Bu komutlar yerelde çalışır. İnternete veri göndermez. Üretilen dev.json ve test.json sadece çevrimdışı karşılaştırma içindir.

## Tartılı test sonuçları

Yerel eval/imports/weighed/predictions.json dosyasında her fotoğraf adını bir tahmin dizisine eşleyin. Her tahminde id, g ve kcal, sayılabilenlerde ayrıca pieces bulunur. Örnek biçim aşağıdadır.

    {"a.jpg":[{"id":"pirinc-pilavi","g":155,"kcal":240}]}

    node scripts/ml/measure-plates.mjs

Gram ve kalori hataları tabak toplamına göre hesaplanır. Eksik tabak sıfır tahminle hesaba girer. Gerçek değeri sıfır olanlar yüzde hesabından çıkar, mutlak hatada kalır. Adet için aynı katalog kimliğindeki parçalar toplanır. Başka bir yiyeceğin adetleri açığı kapatamaz. Fazladan sayılan ürün satırları extraCounts alanında ayrıca raporlanır.
