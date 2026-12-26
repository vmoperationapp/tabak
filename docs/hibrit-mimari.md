# Hibrit fotoğraf analizi: cihaz + isteğe bağlı bulut

Durum (26 Aralık 2026, 1.6.0): **kod hazır ve sınandı, bulut kapalı.** Hiçbir sunucu kurulmadı, hesap açılmadı, anahtar kullanılmadı, ücretli istek yapılmadı.
Uygulamanın bugünkü davranışı değişmedi: fotoğraf cihazdan çıkmıyor.

## Parçalar

| Parça | Dosya | Görevi |
|---|---|---|
| Karar katmanı | `src/lib/hybrid.ts` | Önce her zaman cihazdaki model çalışır. Bulut gerekiyorsa sorar, sonucu birleştirir. |
| Ara sunucu | `server/analyse.mjs` | Anahtarı saklar, sınırları uygular, yalnız tanınan yemek kimliklerini döndürür. |
| Sağlayıcılar | `server/providers.mjs` | Gemini, OpenAI ve Claude istekleri, istem, yanıt şeması, fiyatlar. Ölçüm betiği de aynı kodu kullanır. |
| Testler | `tests/unit/hybrid.test.ts` | Kapalıyken istek gitmediğini, sınırları ve anahtarın istemci paketine girmediğini denetler. |

## Akış

```
fotoğraf → cihazdaki model → sonuç güçlü mü? ── evet → göster
                                   │ hayır (ya da kişi "ayrıntılı incele" dedi)
                                   ▼
                     bulut açık + izin var + internet var?
                          │ hayır → cihazın sonucunu göster
                          ▼ evet
                     ara sunucu → sağlayıcı → yalnız bilinen yemekler eklenir
```

- Sonuç "zayıf" sayılır: tabak ayrılamamışsa ve en iyi önerinin puanı 0,12'nin altındaysa.
- Bulut hata verir ya da 15 saniyeyi aşarsa cihazın sonucu aynen kalır.
- Bulutun önerisi de öteki öneriler gibidir: kullanıcı dokunmadan öğüne eklenmez, gramı tahmin diye işaretlenir.

## Anahtar ve gizlilik

- API anahtarı yalnız sunucunun gizli değişkeninde durur. İstemci kodunda, depoda ve telefonda bulunmaz. Test, derlenen kaynakta sağlayıcı adresi ve anahtar adı arar.
- Sunucu fotoğrafı diske veya günlüğe yazmaz. İstekte ad, hesap, profil ya da kilo gitmez; yalnız küçültülmüş JPEG gider.
- Sınırlar: tek uygulama adresi, 700 KB, en çok 2048 px, kişi başına günde 20 istek, toplam günlük dolar tavanı. Tavan, istek gönderilmeden önce en kötü ücretle
  hesaplanır; `dailyUsd: 0` ise hiç istek gitmez.
- `origin` denetimi tarayıcı dışından taklit edilebilir. Asıl koruma dolar tavanıdır; halka açılırsa üyelik anahtarı da istenmelidir (`docs/uyelik-mimarisi.md`).
- Sayaçlar sunucu belleğindedir. Birden çok kopya çalışan bir ortamda ortak sayaç gerekir. Bu yapılmadı.

## Açmadan önce

1. Hangi model? `docs/multimodal-karsilastirma.md` içindeki eşikler ölçümden önce yazıldı: 88 yiyecekten en az 65'i, en çok 22 yanlış ad, kalori hatası 109 kcal'nin
   belirgin altında. Ölçüm ücretlidir ve onay bekliyor.
2. Sunucu: Cloudflare Workers veya Vercel'in ücretsiz katmanı 5 kişiye yeter. Hesap açmak kullanıcının işidir.
3. Ayarlar > Gizlilik metni değişir: "fotoğraf cihazdan çıkmaz" cümlesi artık doğru olmaz. Her cihazda ayrıca izin istenir, varsayılan kapalı kalır.
4. `CLOUD.endpoint` doldurulur ve içerik güvenlik kuralına yalnız o adres eklenir.
