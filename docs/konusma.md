# Söyleyerek ekleme: konuşma tanıma seçenekleri

Son güncelleme: 2026-12-26 (sürüm 1.6.0). iPhone'un tarayıcısı sesi cihazda yazıya çevirme hizmeti sunmuyor; sunuculu tanıma ise konuşmayı dışarı
gönderdiği için kullanılmıyor. Soru: indirilen bir model bu boşluğu doldurur mu?

**Karar: hiçbiri eklenmedi.** Telefona sığan modeller yeterince doğru değil, doğru olan model telefon için çok büyük.

| Model (8 bit) | Lisans | İndirme | Doğru yemek | Tamamı doğru cümle | Cümle başına süre (masaüstü) |
|---|---|---|---|---|---|
| [moonshine-tiny-tr](https://huggingface.co/ekremcet/moonshine-tiny-tr) (yeni) | MIT | **22 MB** | 30/48 | 10/24 | **0,5 sn**, 1 iş parçacığı |
| whisper-base | MIT | 77 MB | 29/48 | 11/24 | 2,1 sn, 4 iş parçacığı |
| whisper-small | MIT | 249 MB | 41/48 | 17/24 | 1,8 sn, 4 iş parçacığı |

- 24 Türkçe cümle, 48 yemek; sesler bilgisayarın yapay sesiyle (Microsoft Tolga) üretildi. **Gerçek insan sesiyle ve telefonda denenmedi**;
  gerçek ortamda sonuç büyük olasılıkla daha düşük olur.
- Puanlama uygulamanın kendi cümle çözümleyicisiyle yapıldı (`src/lib/textParse.ts`). Üç model aynı sesler ve aynı kuralla ölçüldü; Whisper'ın
  1.5.0 raporundaki sayıları (46 yemek üzerinden) bu yüzden biraz farklıdır.
- Moonshine yemek adlarında yanılıyor: "ayran" yerine "hayran", "menemen" yerine "mı inemen". Whisper-base kadar doğru, üçte biri boyutta ve
  çok daha hızlı olduğu için **en umut veren yol bu**: yemek adları söyleyen gerçek ses kayıtlarıyla ince ayar.

## Bugünkü durum

- Android Chrome'da cihaz içi tanıma varsa düğme çıkar. iPhone'da metin kutusuna klavyenin mikrofonuyla söylenir; uygulama yazıyı aynı biçimde çözer.
- Telefon uygulamasında işletim sisteminin cihaz içi tanıması kullanılabilir:
  [@capgo/capacitor-speech-recognition](https://github.com/Cap-go/capacitor-speech-recognition) `useOnDeviceRecognition` seçeneği sunuyor. Öykünücüde ses
  olmadığı için doğrulanamaz; gerçek telefon denemesine kadar eklenmedi. Capawesome'un benzer eklentisi ücretli.

## Sıradaki adım

Beş kişinin 30'ar kısa cümlelik kaydı ince ayarın ve gerçek sınamanın önünü açar. Kayıtlar kişisel veri olduğu için kullanıcı kararı ister.
