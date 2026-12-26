# Yol haritası

Son güncelleme: 2026-12-26. Her görevin durumu, kaynağı ve test sonucu [kontrol-listesi.md](kontrol-listesi.md) dosyasındadır; burada yalnız
kurallar, kalan işlerin sırası ve 5. bölümün kararı durur.

## Kurallar

- Bir madde ancak kanıtı (test, ölçüm raporu veya cihaz kaydı) varsa tamamlanmış sayılır.
- Ölçümde yetersiz çıkan yöntem uygulamaya eklenmez; sonucu yine de yazılır.
- Plandaki "P0 bitmeden P2 ve P3'e geçilmez" kuralı 2026-12-25'te esnetildi: ücret veya onay gerektirmeyen işler,
  onay bekleyen P0 maddeleri yüzünden durdurulmaz.

## Kalan işlerin sırası

1. **Gerçek telefon denemesi.** Kamera, barkod, etiket okuma, söyleyerek ekleme, hatırlatıcı dosyası, ana ekrana kurulum ve
   fotoğraf inceleme süresi. Süre ölçülmeden "5 saniye" kriteri kapanmaz.
2. **TürKomp karşılaştırması.** Türk mutfağı değerleri şimdilik yalnız kendi tariflerimizle ve USDA ile karşılaştırıldı
   (`docs/katalog-denetimi.json`, `docs/katalog-usda.json`). TürKomp değerlerini kullanmak izin ister.
3. **Bölüm 5 kararı.** Aşağıdaki maddeler karara bağlıdır.
4. **Yerel uygulama.** iOS ve Android projeleri hazır (`android/`, `ios/`, Capacitor), ama hiç derlenmedi: Android SDK lisans onayı ve Mac gerekiyor.
   Health Connect, gerçek widget, giyilebilir cihazlar ve doğrudan Apple Health ancak bundan sonra yapılabilir. Plan: [native.md](native.md).

## 5. Ticari altyapı ve bulut: karar bekliyor

Seçenekler ve maliyetler: `docs/karar-ticari.md`. Üyelik tasarımı hazır ve kapalı ([uyelik-mimarisi.md](uyelik-mimarisi.md)); bulut modellerinin ölçümü hazır,
ücretli çağrı yapılmadı ([multimodal-karsilastirma.md](multimodal-karsilastirma.md)). Bu bölüm projenin ilk kurallarıyla çelişir (`CLAUDE.md`, "Kesin kurallar"): sunucu,
hesap, ücretli API, abonelik ve harici analiz yok; kişisel veri cihaz dışına çıkmaz.

| Madde | Neyi değiştirir |
|---|---|
| Ücretsiz/premium üyelik, tarama limiti | Güvenilir limit için sunucu ve kullanıcı kimliği gerekir |
| App Store ve Google Play aboneliği | Geliştirici hesapları gerekir; bunları yalnız hesap sahibi açabilir |
| Bulut yapay zekâsı, asistan, sağlayıcılar arası geçiş | Ücretli API gerekir; fotoğraf ve metin cihazdan çıkar |
| Bulut eşitleme | Sunucu ve hesap gerekir. Bugünkü karşılığı parolalı yedektir |
| Kullanım ve hata analitiği | Veri cihaz dışına çıkar; aydınlatma metni ve onay gerekir. Hata kaydı bugün yalnız cihazda |
