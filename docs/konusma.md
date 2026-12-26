# iPhone'da söyleyerek ekleme: cihaz içi konuşma tanıma denemesi

Tarih: 2026-12-26. iPhone'un tarayıcısı sesi cihazda yazıya çevirme hizmeti sunmuyor; sunuculu tanıma ise konuşmayı dışarı gönderdiği için
kullanılmıyor. Soru: indirilen bir model (Whisper, MIT) bu boşluğu doldurur mu?

**Karar: eklenmedi.** Telefona sığan model yeterince doğru değil, doğru olan model telefon için çok büyük.

| Model (8 bit) | İndirme | Doğru yemek | Tamamı doğru cümle | Cümle başına süre (masaüstü, 4 iş parçacığı) |
|---|---|---|---|---|
| whisper-base | 77 MB | 29/46 | 11/24 | 2,1 sn |
| whisper-small | 249 MB | 41/46 | 19/24 | 1,8 sn |

- 24 Türkçe cümle, 46 yemek; sesler bilgisayarın yapay sesiyle (Microsoft Tolga) üretildi. **Gerçek insan sesiyle ve telefonda denenmedi**;
  gerçek ortamda sonuç büyük olasılıkla daha düşük olur.
- Puanlama uygulamanın kendi cümle çözümleyicisiyle yapıldı (`src/lib/textParse.ts`).
- Bugünkü durum: Android Chrome'da cihaz içi tanıma varsa düğme çıkar. iPhone'da metin kutusuna klavyenin mikrofonuyla söylenir; uygulama
  yazıyı aynı biçimde çözer.
