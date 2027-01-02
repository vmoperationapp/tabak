# Yapay zekâ test modu (yalnız geliştirme)

Kendi üyeliklerinizle (ChatGPT Plus, Claude Pro, SuperGrok) ve Gemini'nin ücretsiz katmanıyla bir yemek fotoğrafını inceletip cihazdaki modelle yan yana
gösterir. Yalnız `npm run dev` içinde vardır: yayınlanan sitede ve telefon uygulamasında ne ekranı ne kodu bulunur.

## Ücret ve gizlilik nasıl korunuyor?

| Kural | Nasıl |
|---|---|
| Ücretli API'ye geçiş yok | Araçlara yalnız izinli ortam değişkenleri verilir; `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `XAI_API_KEY` gibi anahtarlar geçmez. Codex'e `forced_login_method="chatgpt"` verilir |
| Kota dolunca durur | ChatGPT kotası önce okunur; beş saatlikte %70, haftalıkta %50 geçilmez. Kota pencerelerinden biri ya da kredi durumunun doğrulaması eksikse veya hesapta satın alınmış kredi varsa hiç başlanmaz. Grok'ta her fotoğraftan önce ücretli ek kullanım sınırının ve ön ödemeli bakiyenin 0 olduğu okunur; değilse ya da okunamıyorsa başlanmaz, haftalıkta %50 geçilmez. Claude kota dışına geçtiğini bildirirse iş kesilir. 429, 402, 403 ve oturum hataları yeniden denenmez |
| Gemini'de ücret yok | Yalnız ücretsiz katmanı olan üç model seçilebilir. Anahtar, faturası **açık olmayan** bir projeden alınmalı |
| Oturum bilgisi okunmaz | Girişi sağlayıcının kendi aracı yönetir; bu kod oturum dosyalarını açmaz, kopyalamaz, yazdırmaz |
| Depoya girmez | `.env.ai-lab`, `eval/ai-lab/` ve araçlar `.gitignore`'da; `tests/unit/ailab.test.ts` denetler |
| Canlıya çıkmaz | Derlemede ekranın kodu silinir. `scripts/check-bundle.mjs` pakette iz bulursa `npm run build` ve `build:native` durur; `core.spec.ts` adresin kapalı olduğunu denetler |
| Yerel uç yalnız size açık | Aynı bilgisayardan, test ekranından gelen istek geçer; sağlayıcı başına oturumda 60 istek |

Araçlar fotoğrafı boş bir geçici klasörde görür; proje dosyalarına ve doğru cevaplara ulaşamaz. Grok aracı ev klasöründeki Claude ve Cursor ayarlarını, kancalarını ve MCP
sunucularını kendiliğinden yüklediği için ona boş bir ev klasörü gösterilir (`askGrok`).

## Kurulum

**Ücretli ek kullanım kontrolü (ilk istekten önce):** Claude'un hesap ayarlarında ekstra kullanım/usage credits kapalı olmalıdır; işlem sırasında gelen kota olayında durmak, ilk ücretli isteği önlemenin garantisi değildir. Gemini anahtarının bağlı olduğu projede faturalandırma kapalı olmalıdır; modelin ücretsiz katmanda bulunması tek başına anahtarın ücretli olmadığını doğrulamaz. Bu iki durum doğrulanamıyorsa ilgili sağlayıcıyla ölçüm başlatmayın. Bu kod hesap ayarlarını değiştirmez ve anahtarın fatura durumunu otomatik doğrulayamaz.


Araçlar (resmî npm paketleri, uygulamanın bağımlılığı değil, yaklaşık 1 GB):

```powershell
npm install --prefix dev/ai-lab
```

Sonra yalnız kullanacağınız sağlayıcıya kendiniz giriş yapın. Her komut tarayıcıda sağlayıcının kendi sayfasını açar:

```powershell
npx --prefix dev/ai-lab codex login
```

```powershell
npx --prefix dev/ai-lab claude auth login
```

```powershell
npx --prefix dev/ai-lab grok login --oauth
```

Gemini için Google AI Studio'da faturasız bir projede anahtar oluşturun; anahtarı sohbete yazmayın, şu komutla dosyaya kendiniz yazın:

```powershell
node dev/ai-lab/anahtar.mjs
```

Ücretsiz katmanda gönderilen içerik Google'ın ürünlerini geliştirmek için kullanılabilir ve insanlarca okunabilir
([koşullar](https://ai.google.dev/gemini-api/terms)); aile fotoğrafı göndermeyin.

## Kullanım

Ekran: `npm run dev`, sonra `http://localhost:5173/#/gelistirici`. Tartılan gramı ve gerçek kaloriyi yazmazsanız sonuçlar yalnız tahmin olarak gösterilir.

Toplu ölçüm:

```powershell
node dev/ai-lab/bench.ts sor chatgpt gpt-6.2-sol
```

```powershell
node dev/ai-lab/bench.ts yerel
```

```powershell
node dev/ai-lab/bench.ts puanla
```

Kota dolarsa durur; aynı komut kaldığı fotoğraftan sürdürür.

# Ölçüm: 1 Ocak 2027, taze Türk tabakları

Türkiye'den 42 sofra, kahvaltı ve ev/lokanta tabağı, listemizde olan 166 yiyecek (`scripts/ml/plate-fresh-set.json`). Doğru cevaplar hiçbir modele sorulmadan yazıldı ve sonra
değiştirilmedi. ChatGPT Plus üyeliğiyle, yukarıdaki kota korumasıyla soruldu; ek ücret yok. Uygulama gerçek tarayıcıda, aynı 1024 piksellik dosyalarla çalıştı. Yanıtlar: `docs/ai-test-sonuclari-taze.json`.

| Yöntem | Doğru ad | Yanlış ad | Süre (ortanca) |
|---|---|---|---|
| ChatGPT Plus, `gpt-6.2-sol`, bütün adlar | **156 (%94)** | 16 | 10,8 sn (ortalama) |
| aynısı, yalnız emin oldukları | 132 (%80) | 6 | |
| ChatGPT Plus, `gpt-6-luna`, bütün adlar ² | **143 (%86)** | 27 | 6,9 sn |
| aynısı, yalnız emin oldukları | 130 (%78) | 11 | |
| Gemini ücretsiz katman, `gemini-3.5-flash-lite` ³ | **145 (%87)** | 16 | 2,9 sn |
| **Cloudflare ücretsiz, `gemma-4-26b-a4b-it`, uygulamanın ucuyla** ³ | **141 (%85)** | 16 | 3,4 sn |
| **Uygulama 1.10.0, yeni ayırıcı** (`tabak-ayir-2`), sormadan yazdığı | **92 (%55)** | 6 | 6,5 sn, bu bilgisayarda |
| aynısı, sorularda ilk seçenek de sayılırsa ¹ | 128 (%77) | 32 | |
| aynısı, ekrandaki bütün seçeneklerle | 144 (%87) | | |
| Önceki ayırıcı (`tabak-ayir-1`), sormadan yazdığı | 75 (%45) | 6 | 5,2 sn |
| aynısı, sorularda ilk seçenek de sayılırsa | 114 (%69) | 43 | |
| aynısı, ekrandaki bütün seçeneklerle | 138 (%83) | | |
| Yayındaki sürüm, sormadan yazdığı ¹ | 59 (%36) | 14 | |

¹ Kayıtlı model çıktılarından aynı kodla hesaplandı. ² 2 Ocak 2027; aynı istem ve puanlama. Büyük modelle farkı 13 yiyecek (%95 aralık 0–27). Üyelikle ölçüldü; API'de doğruluk ayrıca ölçülmedi.
³ 2 Ocak 2027. Cloudflare satırı uygulamanın gerçek uç kodudur (`server/analyse.mjs`), 42/42 yanıt; ölçümden sonra modele söylenen listeden ikiz 8 ABD yiyeceği çıkarıldı, yeniden
ölçülmedi. Gemini'de "yoğunluk" yüzünden yanıtsız kalan 6 fotoğraf yeniden soruldu. Kabul koşulu ölçümden önce yazıldı (en az 130 doğru, en çok 33 yanlış, yalnız ücretsiz hak): ikisi de geçti.

**GPT düzeyine ulaşılmadı.** İlk adlar sayılınca fark önceki ayırıcıda 42 yiyecekti (%95 aralık 24–61), yenisinde 28. Uygulama emin olduğunda GPT kadar az yanılıyor (ikisi de 6 yanlış), ama
yiyeceklerin ancak yarısından biraz fazlasında emin oluyor. Doğru cevapları da bir yapay zekâ (Claude) gözle yazdı; GPT ile aynı yönde yanılmış olabilir.

Tartılı 48 tabakta (aşağıdaki set) 1.10.0: 58 / 90 doğru ad, 47 yanlış, kalori hatası 177 kcal. 1.6.0'da 58, 49 ve 193'tü; bu fark kesin değil.

Başka bir setle ölçmek: fotoğrafları ve `set.json`'ı `eval/ai-lab/<ad>/` altına koyun, `$env:AI_LAB_SET = '<ad>'` verin.

# Ölçüm: 26–27 Aralık 2026

## Set ve kurallar

62 fotoğraf; doğru cevaplar hiçbir modele sorulmadan önce yazılıp kilitlendi, sıra sabit tohumla karıştırıldı. Her modele aynı 1024 piksellik JPEG ve aynı istem
verildi. Kaynak, lisans ve her yanıt: `docs/ai-test-sonuclari.json`.

| Grup | Fotoğraf | Gerçek değer | Kaynak |
|---|---|---|---|
| Nutrition5k resmî test tabakları | 24 (180 uygun tabaktan rastgele) | Tartı ve kalori | [google-research-datasets/Nutrition5k](https://github.com/google-research-datasets/Nutrition5k), CC BY 4.0 |
| NutriMass | 24 (88 tabaktan rastgele) | Tartı ve kalori | Zenodo kaydı CC BY 4.0; fotoğraflar yalnız ölçümde kullanıldı |
| Türk yemekleri | 14 | Yalnız ad (yükleyenin başlığı), **tartı yok** | Wikimedia Commons, serbest lisans; uygulamanın hiçbir setinde kullanılmamış |

Kalori hatası, tabağın toplamında |tahmin − gerçek| ortalamasıdır. "Hep aynı tahmin", tabağa hiç bakmadan öteki tabakların ortancasını yazmaktır; bunu geçemeyen
yöntem kaloriyi görüyor sayılmaz.

## Sonuç: tartılı 48 tabak, 90 yiyecek

| Yöntem | Doğru ad | Yanlış ad | Gram hatası | Kalori hatası (ortanca) | ±%20 içinde | Tabandan fark, %95 aralık | Süre |
|---|---|---|---|---|---|---|---|
| Hep aynı tahmin | | | 121 g | 141 kcal (%42) | 8/48 | | |
| **Tabak 1.6.0**, cihazda, tipik porsiyon | 58 (emin yazdığı 43) | 49 (emin yazdığı 7) | 135 g | 193 kcal (%44) | 8/48 | +52 (−3 … +111) | 1,6 sn ¹ |
| ChatGPT Plus, `gpt-6.2-sol` | 69 | 20 | 63 g | 84 kcal (%26) | 18/48 | −56 (−84 … −30) | 6,5 sn |
| ChatGPT Plus, `gpt-6-luna` | 61 | 29 | 68 g | 84 kcal (%25) | 13/48 | −56 (−90 … −24) | 5,5 sn |
| **Claude Pro, `claude-sonnet-5-6`** ² | 69 | **8** | **57 g** | **66 kcal (%17)** | **27/48** | −74 (−106 … −45) | 2,9 sn ³ |
| SuperGrok, `grok-4.7` ⁴ | 59 | 15 | 72 g | 77 kcal (%23) | 21/48 | −64 (−95 … −35) | 15,1 sn |
| Cloudflare ücretsiz, `gemma-4-26b-a4b-it` ⁶ | | | | 92 kcal | | | 3,0 sn |
| Gemini ücretsiz katman, `gemini-3.5-flash-lite` ⁵ | 62 | 28 | 69 g | 79 kcal (%20) | 24/48 | −62 (−85 … −39) | 1,8 sn |

Türk yemekleri (14 fotoğraf, yalnız ad): Tabak 11 (dört önerinin içinde 13), Grok 12, ChatGPT ve Claude 13, Gemini 14. Bu fark 14 fotoğrafta anlamlı sayılmaz.

¹ Bu bilgisayarın Chromium'u; telefonda ölçülmedi. Uygulamanın sorduğu seçenekler de sayılırsa 90 yiyeceğin 72'si ekranda.
² Claude Code'un komut satırı oturumu kapalıydı. Ölçüm, aynı üyelikle çalışan bu uygulamadaki Claude Code'da, doğru cevapları görmeyen dört ayrı ajanla yapıldı:
fotoğraflar tarafsız adlarla kopyalandı, her biri tek tek açılıp yanıtı hemen yazıldı. Kayıtlardan denetlendi: 62 okuma, 62 yazma, klasör dışına çıkış yok, model
`claude-sonnet-5-6`. ChatGPT ise her fotoğrafı ayrı oturumda gördü; bu yüzden iki koşul tam aynı değil.
³ Fotoğrafı açma isteğinden yanıtın yazılmasına kadar; ChatGPT süresi aracın açılışını da içerir. İkisi doğrudan karşılaştırılamaz.
⁴ 27 Aralık 2026. Aracın varsayılan modeli, düşük düşünme ayarı; ikisi de sonuç görülmeden seçildi. Fotoğraflar üçer üçer, her biri ayrı oturumda soruldu. Yanıtı veren
model her fotoğrafta denetlendi: ilk denemelerde araç, istenen `grok-4.6` yerine `grok-4.7` ile yanıtlıyordu.
⁵ 27 Aralık 2026, 62 fotoğraf. Sunucu yoğunluğu (503) yüzünden yanıtsız kalan 8 fotoğraf yeniden soruldu; yanıt gelen hiçbir fotoğraf ikinci kez sorulmadı. Daha büyük
ücretsiz modeller (`gemini-4-hydrogen`, `gemini-3.8-flash`) o gece yanıt başına 72–95 saniye sürdü, ikincisi dört denemenin üçünde hata verdi; 3 ve 1 yanıttan sonra
durduruldu, sonuç sayılmadı.

⁶ 2 Ocak 2027, modelin gramı × uygulamanın besin değerleri; ucun bir önceki istemiyle ölçüldü. Modelin kendi kalorisi 93, aynı adlarla tipik porsiyon 132–181 kcal. 48 tabağın 29'unda gerçek
kalori uygulamanın gösterdiği aralığın içinde.

**Geçersiz sayılan ilk Claude turu:** ajanlar 15–16 fotoğrafı topluca okuyunca bir grupta üç yanıt komşu fotoğrafa kaydı (108 gramlık tabağa 5,5 kg börek yazıldı) ve
ortalama hata 404 kcal çıktı; ortanca %21'di. Yanıtlar elle düzeltilmedi, 62 fotoğrafın tamamı tek tek yeniden soruldu. Buradan çıkan ders: birden çok fotoğraf tek
istekte sorulmamalı.

## Ne anlama geliyor?

1. **Fotoğraftan kaloride ilk kez taban geçildi.** Beş bulut modeli de her iki tartılı grupta hatayı düşürdü; `gpt-6-luna`'nın NutriMass'taki kazancı (−29, aralık −72 … +13)
   tek başına kanıtlanmış değil.
2. **Yine de "doğru" değiller.** En iyisi bile 48 tabağın 21'inde kaloriyi %20'den fazla şaşırdı. En büyük hatalar üst üste ya da kapta duran yiyeceklerde: 392 gramlık bir tabağa
   245 ve 260 g dendi.
3. **Bulut modellerinin sıralaması kesin değil.** Aynı tabaklarda Claude'un kalori hatası iki ChatGPT modelinden 18 kcal az (aralıklar −34 … −2 ve −32 … −3), ama Grok ve
   Gemini'den farkı sıfırı içeriyor (−26 … +7 ve −32 … +5). Grok, Gemini ve ChatGPT kendi aralarında ayrışmıyor. On ikili karşılaştırma yapıldığı için sınırdaki farklar da kanıt sayılmaz.
4. Ad bulmada fark küçük: uygulamanın gösterdiği seçenekler 72/90 yiyeceği kapsıyor. Bulutun farkı daha az yanlış ad ve gram.
5. Ölçümden önce yazılmış eşikler (`docs/multimodal-karsilastirma.md`: 88 yiyeceğin en az 65'i, en çok 22 yanlış, kalori tabanının belirgin altı) başka bir set içindi.
   Orana çevrilince (%74, %25) `gpt-6.2-sol` (%77, %22) ve `claude-sonnet-5-6` (%77, %9) geçiyor, `gpt-6-luna` (%68, %32), `grok-4.7` (%66, %17) ve `gemini-3.5-flash-lite` (%69, %31) geçmiyor.
   Bir fark var: listemizde olmayan bir yiyeceğe kendi adını yazmak burada yanlış sayılmadı, eski sette sayılıyordu.

## Sınırlar

- 48 tabak azdır ve hiçbiri tartılmış Türk ev yemeği değildir. Çorba, sulu yemek ve pilavda gram doğruluğu **bilinmiyor**.
- Nutrition5k 2021'den beri herkese açık; modeller eğitimde görmüş olabilir. Daha yeni NutriMass'ta da taban geçildi, ama bu olasılığı tümüyle dışlamaz.
- NutriMass, uygulamanın kendi eşikleri seçilirken kullanılmıştı; yerel modelin oradaki ad sonucu bağımsız sayılmaz.
- Kişisel üyelik yalnız kendi testiniz içindir. Uygulamayı başkaları kullanırken bu bağlantılar kullanılamaz; canlı için seçilen yol Cloudflare'in
  ücretsiz hakkıdır (`docs/hibrit-mimari.md`).

## Sağlayıcıların durumu

| Sağlayıcı | Resmî yol | Bugünkü durum |
|---|---|---|
| ChatGPT Plus | [Codex aracı](https://github.com/openai/codex), "Sign in with ChatGPT" | Çalışıyor. İki model, 124 fotoğraf: haftalık kotanın yaklaşık %3'ü |
| Claude Pro | Claude Code; kendi üyeliğinizle `claude -p` kullanımı [koşullara uygun](https://code.claude.com/docs/en/legal-and-compliance) | Üyelikle ölçüldü; komut satırı oturumu kapalı, `claude auth login` gerekiyor |
| SuperGrok | [Grok Build](https://docs.grok.com/build/overview), `grok login` | Çalışıyor. 62 fotoğraf ve denemeler: haftalık kotanın %2'si |
| Google AI Pro | Gemini CLI, Pro üyelere [18 Haziran 2026'da kapandı](https://github.com/google-gemini/gemini-cli/discussions/27274); yerini Antigravity aldı. Test modu ücretsiz [Gemini API](https://ai.google.dev/gemini-api/docs/pricing) katmanını kullanır | Çalışıyor: faturasız projeden ücretsiz anahtar. Hafif modelde günlük sınıra takılmadan 62 fotoğraf |
| Hermes Agent | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) v1.1.1 (24 Aralık 2026), MIT | Bu bilgisayarda kurulu değil. ChatGPT ve Grok'a aynı OAuth yollarıyla bağlanır; test modu araya katman koymamak için resmî araçları doğrudan kullanır |
