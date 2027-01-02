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
2. **Tartılmış Türk tabakları.** Fotoğraftan gram ve kaloriyi iyileştirecek tek veri bu: 100–200 tabak, her yiyecek mutfak terazisinde tartılmış. Açık veri setlerinde
   Türk yemeği yok ([porsiyon.md](porsiyon.md)).
3. **TürKomp karşılaştırması.** Türk mutfağı değerleri tariflerimizle, USDA, Almanya ve İngiltere tablolarıyla karşılaştırıldı (`docs/katalog-*.json`); TürKomp
   değerlerini kullanmak izin ister.
4. **Bölüm 5 kararı.** Aşağıdaki maddeler karara bağlıdır.
5. **Yerel uygulama.** Android ve iOS sürümleri derleniyor, öykünücü ve simülatörde çalışıyor. Sırada gerçek telefon denemesi, imza ve mağaza hesapları, sonra gerçek
   widget var: [native.md](native.md).

## 5. Ticari altyapı ve bulut: karar bekliyor

Seçenekler ve maliyetler: `docs/karar-ticari.md`. Üyelik tasarımı hazır ve kapalı ([uyelik-mimarisi.md](uyelik-mimarisi.md)); fotoğrafı
ücretsiz Cloudflare hakkıyla inceleme hazır, yayın onayı bekliyor ([hibrit-mimari.md](hibrit-mimari.md)); ücretli modellerin ölçümü hazır, ücretli çağrı yapılmadı
([multimodal-karsilastirma.md](multimodal-karsilastirma.md)). Bu bölüm projenin ilk kurallarıyla çelişir (`CLAUDE.md`, "Kesin kurallar"): sunucu,
hesap, ücretli API, abonelik ve harici analiz yok; kişisel veri cihaz dışına çıkmaz.

| Madde | Neyi değiştirir |
|---|---|
| Ücretsiz/premium üyelik, tarama limiti | Güvenilir limit için sunucu ve kullanıcı kimliği gerekir |
| App Store ve Google Play aboneliği | Geliştirici hesapları gerekir; bunları yalnız hesap sahibi açabilir |
| Ücretli bulut modeli, asistan, sağlayıcılar arası geçiş | Ücretli API gerekir; fotoğraf ve metin cihazdan çıkar |
| Bulut eşitleme | Sunucu ve hesap gerekir. Bugünkü karşılığı parolalı yedektir |
| Kullanım ve hata analitiği | Veri cihaz dışına çıkar; aydınlatma metni ve onay gerekir. Hata kaydı bugün yalnız cihazda |
