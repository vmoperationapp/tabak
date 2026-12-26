# Arayüz denetimi (web-design-guidelines)

Kaynak: `.claude/skills/web-design-guidelines` (Vercel Web Interface Guidelines, upstream commit `434b7f9`).
Kapsam: `src/**/*.tsx`, `src/styles.css`, `index.html`. Tarih: 2026-11-30.
İlk arayüz çalıştıktan sonra yapıldı; bulunan sorunlar aynı gün kodda düzeltildi.

## Bulgular ve durum

```text
## src/styles.css
src/styles.css:638 - .bar > span `width` animasyonu → transform: scaleX (compositor)            DÜZELTİLDİ
src/styles.css (html) - sabit alt çubuk/kaydet çubuğu odaklanan alanı örtebilir → scroll-padding   DÜZELTİLDİ
src/styles.css .section-head a.meta - dokunma alanı ~20px → en az 44px                             DÜZELTİLDİ
src/styles.css .tabbar - yarı saydam zemin arkadaki metni okunur bırakıyor                          DÜZELTİLDİ
src/styles.css .list - uzun kilo listesi → content-visibility: auto                                DÜZELTİLDİ

## src/components/Fields.tsx
src/components/Fields.tsx:114 - Stepper input `name` yok                                           DÜZELTİLDİ

## src/screens/AddMeal.tsx
src/screens/AddMeal.tsx:340 - kayıtlı fotoğraf önizlemesinde width/height yok (CLS)               DÜZELTİLDİ
src/screens/AddMeal.tsx:358,363 - file input `name` yok                                            DÜZELTİLDİ
src/screens/AddMeal.tsx savebar - "Kaydet" genel etiket → "Öğünü kaydet"                           DÜZELTİLDİ

## src/screens/Today.tsx
src/screens/Today.tsx (tarih gezinti) - href'siz <a aria-disabled> → dekoratif span                DÜZELTİLDİ

## src/components/CustomFoodSheet.tsx, src/screens/Backup.tsx, src/screens/Settings.tsx
checkbox `name` eksik                                                                              DÜZELTİLDİ

## Uygulanmayan / bilinçli sapmalar
- "Title Case for headings/buttons": İngilizce kuralı; Türkçede cümle düzeni kullanıldı.
- "URL reflects state": kilo grafiği aralık seçimi URL'de değil (geçici görünüm tercihi).
- `main:focus { outline: none }`: main etkileşimli değil; ekran değişince yalnız ekran okuyucu
  odağı için programatik odaklanıyor.
- Yazı tipi preload: yazı tipleri pakete gömülü ve service worker ile önbellekte; harici CDN yok.

## Geçen kontroller (özet)
- Simge düğmelerinde aria-label, dekoratif SVG'lerde aria-hidden, tüm form alanlarında görünür etiket.
- :focus-visible halkası, segment ve dosya düğmelerinde :has(:focus-visible) ile görünür odak.
- prefers-reduced-motion, `transition: all` yok, yakınlaştırma engellenmiyor (user-scalable yok).
- Hatalar alanın yanında, ilk hatalı alana odak; yer tutucular "…" ile bitiyor.
- Yıkıcı işlemler onay veya "Geri al" ile; tümünü silme "SİL" yazarak onaylanıyor.
- Intl.NumberFormat / Intl.DateTimeFormat (tr-TR); tabular-nums sayı sütunlarında.
- env(safe-area-inset-*), overscroll-behavior: contain (alt sayfalar), touch-action: manipulation.
- Durum yalnız renkle anlatılmıyor: hedef aşımı metin + çizgili çubuk, su sınırı metinle.
- Boş durumlar: öğün, geçmiş, kilo, özel yemek, arama sonucu; çevrimdışı şerit; hata uyarıları.

## 1.5.0 tasarımının denetimi (2026-12-26)

Yeni görünüm ("günün tabağı", çini yeşili ve limon, Young Serif) 18 ekranda, açık ve koyu temada, Pixel 7 boyutunda otomatik ölçüldü:

- **Okunurluk:** Yazı ile zemin arasındaki kontrast WCAG AA sınırlarında (küçük yazıda 4,5, büyük yazıda 3). Betiğin işaretlediği üç yazı ("Kalan", rakam, "kcal") SVG
  tabağın üzerinde duruyor; betik SVG zeminini göremediği için arkadaki rengi ölçtü. Gerçek zemin krem tabak; kontrastları 13,9 ve 6,5.
- **Taşma:** hiçbir ekranda yatay kayma yok.
- **Dokunma alanı:** 40 px'ten alçak düğme veya alan yok (cümle içi bağlantılar hariç).
- Dokunmatik ekranda dokunuştan sonra takılı kalan `:hover` renkleri düzeltildi.
- Ekran okuyucuyla gerçek cihazda denenmedi.

## 1.6.0: bağımsız görsel denetim (2026-12-26)

Uygulamayı daha önce görmemiş ayrı bir ajan, yalnız ekran görüntülerine bakarak (ana ekran, öğün ekleme, fotoğraf sonucu, raporlar, profil, ilk kurulum;
açık ve koyu tema) puan verdi. Kod gösterilmedi. Puanlar değişikliklerden **önceki** ekranlara aittir; yeniden puanlatılmadı.

| Ölçüt | 10 üzerinden |
|---|---|
| Özgünlük | 7 |
| Sakinlik | 5 |
| Okunabilirlik | 7 |
| Tutarlılık | 6 |
| Koyu tema | 5 |

Denetimin 12 önerisinin hepsi uygulandı. Başlıcaları: limon rengi yalnız ekranın tek ana eyleminde kaldı, uzun açıklamalar kısaltıldı veya istenince açılır
oldu, kutu içinde kutular kaldırıldı, koyu temada yüzeyler ve tabak yeniden renklendirildi, son öğünü yeniden eklemek tek dokunuşa indi.

**Tasarım yönü:** Refero'daki referanslardan (Gaia Herbs, OLIPOP, Alison Roman) yalnız his alındı: sıcak zemin, tek cesur öğe, bol boşluk. Görsel, logo
veya kod alınmadı. Uygulamanın kendi öğesi, hedefin hangi öğünle dolduğunu gösteren "günün tabağı"dır.

**Sınır:** Denetçi bir yapay zekâ ajanıdır, gerçek kullanıcı değil; gerçek kullanıcı denemesi yapılmadı.
