# Karar: uygulama ücretsiz mi kalsın, bulut analizi mi eklensin, ticari ürün mü olsun?

Bütün kaynaklara erişim tarihi: **2026-12-25**. Fiyatlar ABD doları, vergiler hariç. Kaynaktan teyit
edilemeyen her şey "doğrulanamadı" diye yazıldı. Bu dosya hukuki veya mali danışmanlık değildir.

## Üç seçenek

**A. Bugünkü kurallarla kal.** Sunucu, hesap ve ücret yok; kişisel veri cihazdan çıkmaz. Fotoğraf yalnız olası
üç yemek adı önerir; tabaktakileri ayırma ve gram tahmini yapılmaz, gramı kullanıcı girer. Bu iki madde ve
ticari altyapı bölümü MVP listesinden çıkarılır.
**Maliyet: tek seferlik 0 $, aylık 0 $.**

**B. İsteğe bağlı bulut analizi.** Kullanıcı her fotoğraf için ayrıca onay verir; yalnız o fotoğraf küçük bir sunucu
üzerinden yapay zekâ servisine gider. Hesap ve abonelik yok, günlük limit var. Onay vermeyen için her şey
bugünkü gibi çalışır. "Veri cihazdan çıkmaz" ve "ücretli servis yok" kuralları bu özellik için değişir; mağaza ve abonelik ertelenir.
**Maliyet: tek seferlik 0 $ (en az 5 $ ön ödeme), aylık yaklaşık 0,2–8 $** (5 kişi, günde 3 fotoğraf, ayda 450 analiz).

**C. Tam ticari ürün.** Üyelik, abonelik, App Store ve Google Play, hesap silme, kullanım ve hata analitiği. B'deki her
şeye ek olarak kullanıcı kaydı, mağaza incelemeleri, sürekli destek ve daha ağır gizlilik yükümlülüğü gelir.
**Maliyet: tek seferlik 25 $ + yılda 99 $ + aylık 5–25 $ sunucu + analiz ücreti.** İlk yıl sabit gider yaklaşık
184–424 $. Mağazalar ayrıca abonelik gelirinden pay alır. Hukukçu ve mali müşavir ücreti dahil değil.

## Öneri: B, ama önce ölçüm

> **26 Aralık 2026:** Ölçüm hazırlandı, ücretli kısmı çalıştırılmadı. Açık modellerin sonucu, güncel maliyetler ve geçilmesi gereken eşikler:
> [multimodal-karsilastirma.md](multimodal-karsilastirma.md). Üyelik tasarımı: [uyelik-mimarisi.md](uyelik-mimarisi.md). Mağaza uygulaması: [native.md](native.md).

Eksik kalan iki yemek analizi maddesini aylık birkaç dolara deneyebilen tek seçenek B; C'nin sabit gideri ve
yükümlülükleri ise ödeme yapan kullanıcı olmadan karşılığını vermez.

1. **Ölç.** Halka açık en az 100 yemek fotoğrafıyla (kişisel veri yok) aşağıdaki modelleri karşılaştır. Altı modelin hepsi için
   analiz ücreti toplam 5 $'ın altında kalır; denenecek her sağlayıcıya en az 5 $ ön ödeme yapılır.
2. **Sonuç yetersizse A'da kal.** Bu gerçek bir olasılık: 52 fotoğraflık bir çalışmada en iyi iki eski model ağırlıkta ortalama %36–37
   yanıldı ve büyük porsiyonları eksik tahmin etti ([2025 çalışması](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/), yalnız özeti okundu). Bugünkü modellerin Türk yemeklerindeki başarısı bilinmiyor.
3. **Sonuç yeterliyse önce yalnız kendin kullan.** Aileye ve arkadaşlara açmadan önce yurt dışına aktarım sorusunu (5. bölüm) bir
   hukukçuya sor. B'nin en büyük açık noktası para değil, budur.

## Senin yapman gerekenler (yalnız hesap sahibi yapabilir)

| Seçenek | Hesap | Ödeme bilgisi | Kabul edilecek sözleşme / belge |
|---|---|---|---|
| A | Yok | Yok | Yok |
| B | Bir yapay zekâ sağlayıcısı, bir sunucu hizmeti (öneri: Cloudflare) | Sağlayıcıya kart, en az 5 $ ([OpenAI](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing), [Google genelde](https://aistudio.google.com/docs/billing), [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing)); otomatik yüklemeyi kapat | Kullanım şartları, veri işleme sözleşmesi, aydınlatma metni ve onay metninin son hâli |
| C | B'dekiler + Apple Developer + Google Play Console | 99 $/yıl ve 25 $; satış geliri için banka ve vergi bilgisi | B'dekiler + mağaza sözleşmeleri, Apple Paid Apps sözleşmesi, kimlik doğrulama |

API anahtarını sohbete yazma; sunucu hizmetinin gizli değişken ekranına kendin gir. Bireysel Apple hesabında satıcı olarak
**yasal adın** herkese görünür ([Apple](https://developer.apple.com/help/account/membership/program-enrollment/)).

## 1. Bir tabak analizinin maliyeti

Varsayım: 1024×768 px tek fotoğraf, 500 token istem, 400 token yanıt (token: modelin metni ve görüntüyü saydığı birim).
"Düşünme" sütunu, model yanıttan önce 1.000 token düşünürse oluşan maliyettir. Miktar varsayımdır, ölçülmedi.

| Model | Fiyat: giriş / çıkış (1 milyon token) | Fotoğraf | Analiz başına | 1.000 / ay | 10.000 / ay | Düşünmeyle 1.000 / ay |
|---|---|---|---|---|---|---|
| Google Gemini 3.5 Flash-Lite (ucuz) | [0,30 / 2,50 $](https://aistudio.google.com/docs/pricing) | [1.120 token](https://aistudio.google.com/docs/media-resolution) | 0,0015 $ | 1,49 $ | 14,86 $ | 3,99 $ |
| Google Gemini 3.8 Flash (orta) | [1,50 / 7,50 $](https://aistudio.google.com/docs/pricing) (1 Ocak 2027'den itibaren; o güne kadar yarısı) | 1.120 | 0,0054 $ | 5,43 $ | 54,30 $ | 12,93 $ |
| OpenAI gpt-6-luna (ucuz) | [0,10 / 0,50 $](https://developers.openai.com/api/docs/models/gpt-6-luna) | [922 token](https://developers.openai.com/api/docs/guides/images-vision) ¹ | 0,0003 $ | 0,34 $ | 3,42 $ | 0,84 $ |
| OpenAI gpt-6.1-terra (orta) | [1 / 5 $](https://developers.openai.com/api/docs/models/gpt-6.1-terra) | 922 ¹ | 0,0034 $ | 3,42 $ | 34,22 $ | 8,42 $ |
| Anthropic Claude Haiku 5.5 (ucuz) | [0,10 / 0,50 $](https://platform.claude.com/docs/en/about-claude/pricing) | [1.036 token](https://platform.claude.com/docs/en/build-with-claude/vision) | 0,0004 $ | 0,35 $ | 3,54 $ | 0,85 $ |
| Anthropic Claude Sonnet 5.6 (orta) | [2 / 10 $](https://platform.claude.com/docs/en/about-claude/pricing) | 1.036 | 0,0071 $ | 7,07 $ | 70,72 $ | 17,07 $ |

¹ OpenAI bu iki modelin görüntü kuralını sayfada yazmıyor; yakın modellerin kuralı (32 px kare × 1,2) kullanıldı. Doğrulanamadı.

- Düşünme [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna), gpt-6.1-terra ve [Haiku 5.5](https://platform.claude.com/docs/en/build-with-claude/thinking/turn-off)'te kapatılabilir. Sonnet 5.6'da hep açık; Gemini 3.8 Flash için [kapatma seçeneği listelenmiyor](https://aistudio.google.com/docs/thinking). Bu ikisinde son sütun daha gerçekçi.

| Sağlayıcı | Ücretsiz katman | Gönderilen veri eğitimde kullanılır mı? | Saklama |
|---|---|---|---|
| Google | Tablodaki iki modelde var; günlük sınır sayfada yazmıyor, [hesap içinden görülüyor](https://aistudio.google.com/docs/rate-limits) | **Ücretsizde evet**, insanlar da okuyabilir; Google kişisel bilgi göndermeyin diyor. Ücretlide hayır ([şartlar](https://aistudio.google.com/docs/terms)) | Ücretlide "sınırlı süre", gün sayısı yok |
| OpenAI | [Tablodaki iki modelde yok](https://developers.openai.com/api/docs/models/gpt-6-luna) | [Hayır](https://developers.openai.com/api/docs/guides/your-data) (izin verilmedikçe) | En fazla 30 gün, istisnalar var |
| Anthropic | [Yok](https://platform.claude.com/docs/en/about-claude/pricing), en az 5 $ kredi | [Hayır](https://www.anthropic.com/legal/commercial-terms) | [30 gün içinde silinir](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data); kural ihlali şüphesinde 2 yıla kadar |

- **Ücretsiz Google katmanı aile fotoğrafları için uygun değil;** yalnız halka açık fotoğraflarla yapılacak ölçümde kullanılabilir.
- **18 yaş altı:** Google, 18 yaş altının erişmesi muhtemel uygulamalarda kullanımı [yasaklıyor](https://aistudio.google.com/docs/terms). OpenAI [veli onayı](https://openai.com/policies/services-agreement/), Anthropic [ek koruma önlemleri](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors) istiyor. En basiti: bulut analizini 18 yaş altına kapatmak.

## 2. API anahtarını gizleyen küçük sunucu

| Hizmet | Ücretsiz sınır | Dikkat | Ücretli |
|---|---|---|---|
| **Cloudflare Workers** (öneri) | [Günde 100.000 istek, istek başına 10 ms işlemci](https://developers.cloudflare.com/workers/platform/limits/); servisi bekleme süresi sayılmaz | Sınır aşılınca istek hata verir | [Ayda 5 $'dan](https://developers.cloudflare.com/workers/platform/pricing/) |
| Supabase | [Ayda 500.000 işlev çağrısı, 50.000 kullanıcı, 500 MB veri tabanı](https://supabase.com/pricing) | 1 hafta kullanılmazsa proje durur | Ayda 25 $'dan |
| Vercel Hobby | [Ayda 1.000.000 çağrı, 4 saat işlemci](https://vercel.com/docs/plans/hobby) | [Yalnız kişisel veya ticari olmayan kullanım](https://vercel.com/legal/terms); C için uygun değil | Kullanıcı başına ayda 20 $ |

Hesap olmadan kişi başı limit tam güvenilir olmaz; tarayıcı verisini silen kişi limiti sıfırlar. Harcamayı üç şey korur: aile kodu
(sayfa herkese açık olduğu için), sunucuda **herkes için toplam günlük tavan** ve otomatik yüklemesi kapalı ön ödeme.

## 3. Mağazalar (yalnız C)

| | Apple | Google |
|---|---|---|
| Geliştirici ücreti | [Yılda 99 $](https://developer.apple.com/help/account/membership/program-enrollment/) | [Bir kez 25 $](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) |
| Abonelik payı | [İlk yıl %30, abone bir yılı doldurunca %15](https://developer.apple.com/app-store/subscriptions/) | [%15](https://support.google.com/googleplay/android-developer/answer/112622?hl=en); Türkiye'de [31 Aralık 2026'dan itibaren %10](https://support.google.com/googleplay/android-developer/answer/16954621?hl=en) + faturalama ücreti (Türkiye oranı açıklanmadı) |
| Küçük işletme | [Baştan %15](https://developer.apple.com/app-store/small-business-program/), yıllık gelir 1 milyon $'a kadar; başvuru gerekir | Abonelik oranı ilk dolardan geçerli |
| Yayın öncesi şart | Uygulama incelemesi | Yeni kişisel hesapta [en az 12 kişi, kesintisiz 14 gün kapalı test](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), sonra genelde 7 güne kadar inceleme |

## 4. Web uygulamasını mağazaya taşımak

- **Yol:** Mevcut kod Capacitor ile sarılır. Capacitor 9, [Node 24+ ve Android Studio 2026.1.4+](https://capacitorjs.com/docs/getting-started/environment-setup) ister.
- **Android, Windows'ta derlenir.** [En az 8 GB bellek ve 8 GB disk, öykünücüyle 16 GB + 16 GB](https://developer.android.com/studio/install). Yeni uygulamalar [Android 16'yı (API 36)](https://developer.android.com/google/play/requirements/target-sdk) hedeflemeli.
- **Mağazasız Android:** Google'ın ücretsiz [sınırlı dağıtım hesabı](https://developer.android.com/developer-verification/guides/limited-distribution) en fazla 50 cihaza izin veriyor, resmî kimlik istemiyor. Aile ve arkadaşlar için yeterli; A veya B ile de kullanılabilir.
- **iOS için [macOS şart](https://capacitorjs.com/docs/getting-started/environment-setup), Mac almak şart değil.** GitHub'ın macOS makineleri [halka açık depoda ücretsiz](https://docs.github.com/en/actions/reference/runners/github-hosted-runners); özel depoda [dakikası 0,062 $](https://docs.github.com/en/billing/reference/actions-runner-pricing), [ayda 12 $'lık](https://docs.github.com/en/billing/concepts/product-billing/github-actions) ücretsiz hakla yaklaşık 190 dakika. iPhone'da TestFlight ile denemek için 99 $'lık üyelik gerekir; [her sürüm 90 gün](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview) çalışır.
- **Apple 4.2 kuralı:** Uygulama "yeniden paketlenmiş web sitesi"nin ötesine geçmeli ([kurallar](https://developer.apple.com/app-store/review/guidelines/)). Çevrimdışı çalışma, kamera, barkod, bildirim ve Apple Health riski azaltır; onay garantisi yoktur.
- **Hesap silme:** Hesap açılabiliyorsa [Apple](https://developer.apple.com/support/offering-account-deletion-in-your-app/) uygulama içinden silmeyi, [Google](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) buna ek olarak web bağlantısı ister. Devre dışı bırakmak yetmez. Hesap yoksa (A, B) bu şart doğmaz.
- **Dijital abonelik** Apple'da kural olarak uygulama içi satın alma ile satılır (3.1.1). Üçüncü taraf yapay zekâya kişisel veri göndermeden önce açık izin gerekir (5.1.2(i)).

## 5. Gizlilik: fotoğraf buluta giderse en az ne gerekir?

Hukuki tavsiye değildir. Beslenme kaydı; kilo, alerji veya hastalık bilgisiyle birleşince sağlık verisi sayılabilir. Güvenli varsayım: öyledir.

| Gereken | Dayanak | B'de nasıl karşılanır |
|---|---|---|
| Açık rıza | [KVKK m. 6/3-a](https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6698.pdf); [GDPR](https://europa.eu/youreurope/business/governance-and-sustainability/digital-and-data-compliance/data-protection-gdpr/index_en.htm) | Fotoğraf başına onay, önceden işaretli kutu yok, her an kapatma |
| Aydınlatma metni | KVKK m. 10; GDPR | Kim, neden, kime gidiyor, haklar; onaydan ayrı ve kısa |
| İşleyenle sözleşme | KVKK m. 12 (ortak güvenlik sorumluluğu); GDPR'de yazılı sözleşme şart | Yapay zekâ sağlayıcısının ve sunucu hizmetinin veri işleme sözleşmesi |
| **Yurt dışına aktarım** | KVKK m. 9; [Yönetmelik m. 14 ve 16](https://www.mevzuat.gov.tr/MevzuatMetin/yonetmelik/7.5.40863.pdf) | **Açık nokta, aşağıda** |
| En az veri | Öneri | Yalnız fotoğraf gider; profil, kilo, ad gitmez; konum bilgisi silinir; sunucu fotoğrafı saklamaz |

- **Neden açık nokta:** Yeterlilik kararı yoksa düzenli aktarım için Kurul'un standart sözleşmesi değiştirilmeden, iki tarafça imzalanmalı ve 5 iş günü içinde Kurum'a bildirilmeli. Rızaya dayalı istisna yalnız "arızi", yani tek veya birkaç seferlik aktarım içindir; her gün fotoğraf göndermek buna uymayabilir. Üç sağlayıcının bu Türk sözleşmesini imzalayıp imzalamadığı doğrulanamadı. Bildirmemenin cezası kanun metninde 50.000–1.000.000 TL (yıllık artış hariç).
- **"Aile içi" istisnası yetmez:** KVKK m. 28/1-a yalnız kendisi ve aynı evde yaşayanlar için, veri üçüncü kişilere verilmiyorsa geçerli. Arkadaşlar ve bulut servisi bunun dışında kalır.
- **GDPR**, uygulama AB'deki kişilere sunulursa devreye girer. AB'de yaşayan akraba veya arkadaş varsa hukukçuya bunu da sor.
- **C'de ek olarak:** hesap verisi, analitik onayı, saklama ve silme politikası, veri sorumluları siciline (VERBİS) kayıt gerekip gerekmediği.

## Doğrulanamayanlar

- Gemini ücretsiz katmanının günlük sayısı; gpt-6-luna ve gpt-6.1-terra'nın görüntü token kuralı; gerçek düşünme miktarı ve yanıt süresi.
- Bugünkü modellerin tabak ayırma ve gram doğruluğu, özellikle Türk yemeklerinde. Ancak ölçümle öğrenilir.
- Türk standart sözleşmesini sağlayıcıların imzalayıp imzalamadığı; Türkiye için yeterlilik kararı verilmiş ülke olup olmadığı.
- VERBİS muafiyeti: Kurum'un sayfası açılamadı. Arama özetine göre özel nitelikli veri işleyenlerde 10'dan az çalışan ve 10 milyon TL altı bilanço muaf (2025/1572 sayılı karar).
- C için Google Play'in Türkiye'deki yeni faturalama ücreti. Vergi, şirket kurma gereği ve danışman ücretleri ise araştırılmadı.
