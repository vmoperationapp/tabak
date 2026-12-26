# Yapay zekâ test modu (yalnız geliştirme)

Kendi üyeliklerinizle (ChatGPT Plus, Claude Pro, SuperGrok) ve Gemini'nin ücretsiz katmanıyla bir yemek fotoğrafını inceletip cihazdaki modelle yan yana
gösterir. Yalnız `npm run dev` içinde vardır: yayınlanan sitede ve telefon uygulamasında ne ekranı ne kodu bulunur.

## Ücret ve gizlilik nasıl korunuyor?

| Kural | Nasıl |
|---|---|
| Ücretli API'ye geçiş yok | Araçlara yalnız izinli ortam değişkenleri verilir; `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `XAI_API_KEY` gibi anahtarlar geçmez. Codex'e `forced_login_method="chatgpt"` verilir |
| Kota dolunca durur | ChatGPT kotası önce okunur; beş saatlikte %70, haftalıkta %50 geçilmez. Hesapta satın alınmış kredi varsa hiç başlanmaz. Claude kota dışına geçtiğini bildirirse iş kesilir. 429, 402, 403 ve oturum hataları yeniden denenmez |
| Gemini'de ücret yok | Yalnız ücretsiz katmanı olan üç model seçilebilir. Anahtar, faturası **açık olmayan** bir projeden alınmalı |
| Oturum bilgisi okunmaz | Girişi sağlayıcının kendi aracı yönetir; bu kod oturum dosyalarını açmaz, kopyalamaz, yazdırmaz |
| Depoya girmez | `.env.ai-lab`, `eval/ai-lab/` ve araçlar `.gitignore`'da; `tests/unit/ailab.test.ts` denetler |
| Canlıya çıkmaz | Derlemede ekranın kodu silinir. `scripts/check-bundle.mjs` pakette iz bulursa `npm run build` ve `build:native` durur; `core.spec.ts` adresin kapalı olduğunu denetler |
| Yerel uç yalnız size açık | Aynı bilgisayardan, test ekranından gelen istek geçer; sağlayıcı başına oturumda 60 istek |

Araçlar fotoğrafı boş bir geçici klasörde görür; proje dosyalarına ve doğru cevaplara ulaşamaz.

## Kurulum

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
npx --prefix dev/ai-lab grok login
```

Gemini için Google AI Studio'da faturasız bir projede anahtar oluşturun; anahtarı sohbete yazmayın, şu komutla dosyaya kendiniz yazın:

```powershell
Set-Content .env.ai-lab "GEMINI_API_KEY=$(Read-Host 'Gemini anahtarı')"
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

# Ölçüm: 26 Aralık 2026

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
| SuperGrok | ölçülmedi: giriş gerekiyor | | | | | | |
| Gemini, ücretsiz katman | ölçülmedi: anahtar gerekiyor | | | | | | |

Türk yemekleri (14 fotoğraf, yalnız ad): Tabak 11 (dört önerinin içinde 13), öteki üçü 13. Bu fark 14 fotoğrafta anlamlı sayılmaz.

¹ Bu bilgisayarın Chromium'u; telefonda ölçülmedi. Uygulamanın sorduğu seçenekler de sayılırsa 90 yiyeceğin 72'si ekranda.
² Claude Code'un komut satırı oturumu kapalıydı. Ölçüm, aynı üyelikle çalışan bu uygulamadaki Claude Code'da, doğru cevapları görmeyen dört ayrı ajanla yapıldı:
fotoğraflar tarafsız adlarla kopyalandı, her biri tek tek açılıp yanıtı hemen yazıldı. Kayıtlardan denetlendi: 62 okuma, 62 yazma, klasör dışına çıkış yok, model
`claude-sonnet-5-6`. ChatGPT ise her fotoğrafı ayrı oturumda gördü; bu yüzden iki koşul tam aynı değil.
³ Fotoğrafı açma isteğinden yanıtın yazılmasına kadar; ChatGPT süresi aracın açılışını da içerir. İkisi doğrudan karşılaştırılamaz.

**Geçersiz sayılan ilk Claude turu:** ajanlar 15–16 fotoğrafı topluca okuyunca bir grupta üç yanıt komşu fotoğrafa kaydı (108 gramlık tabağa 5,5 kg börek yazıldı) ve
ortalama hata 404 kcal çıktı; ortanca %21'di. Yanıtlar elle düzeltilmedi, 62 fotoğrafın tamamı tek tek yeniden soruldu. Buradan çıkan ders: birden çok fotoğraf tek
istekte sorulmamalı.

## Ne anlama geliyor?

1. **Fotoğraftan kaloride ilk kez taban geçildi.** Üç bulut modeli de her iki tartılı grupta hatayı düşürdü; `gpt-6-luna`'nın NutriMass'taki kazancı (−29, aralık −72 … +13)
   tek başına kanıtlanmış değil.
2. **Yine de "doğru" değiller.** En iyisi bile 48 tabağın 21'inde kaloriyi %20'den fazla şaşırdı. En büyük hatalar üst üste ya da kapta duran yiyeceklerde: 392 gramlık bir tabağa
   245 ve 260 g dendi.
3. Ad bulmada fark küçük: uygulamanın gösterdiği seçenekler 72/90 yiyeceği kapsıyor. Bulutun farkı daha az yanlış ad ve gram.
4. Ölçümden önce yazılmış eşikler (`docs/multimodal-karsilastirma.md`: 88 yiyeceğin en az 65'i, en çok 22 yanlış, kalori tabanının belirgin altı) başka bir set içindi.
   Orana çevrilince (%74, %25) `gpt-6.2-sol` (%77, %22) ve `claude-sonnet-5-6` (%77, %9) geçiyor, `gpt-6-luna` (%68, %32) geçmiyor.
   Bir fark var: listemizde olmayan bir yiyeceğe kendi adını yazmak burada yanlış sayılmadı, eski sette sayılıyordu.

## Sınırlar

- 48 tabak azdır ve hiçbiri tartılmış Türk ev yemeği değildir. Çorba, sulu yemek ve pilavda gram doğruluğu **bilinmiyor**.
- Nutrition5k 2021'den beri herkese açık; modeller eğitimde görmüş olabilir. Daha yeni NutriMass'ta da taban geçildi, ama bu olasılığı tümüyle dışlamaz.
- NutriMass, uygulamanın kendi eşikleri seçilirken kullanılmıştı; yerel modelin oradaki ad sonucu bağımsız sayılmaz.
- Kişisel üyelik yalnız kendi testiniz içindir. Uygulamayı başkaları kullanırken bu bağlantılar kullanılamaz; canlıda bulut ancak API ve onayla açılabilir
  (`docs/hibrit-mimari.md`).

## Sağlayıcıların durumu

| Sağlayıcı | Resmî yol | Bugünkü durum |
|---|---|---|
| ChatGPT Plus | [Codex aracı](https://github.com/openai/codex), "Sign in with ChatGPT" | Çalışıyor. İki model, 124 fotoğraf: haftalık kotanın yaklaşık %3'ü |
| Claude Pro | Claude Code; kendi üyeliğinizle `claude -p` kullanımı [koşullara uygun](https://code.claude.com/docs/en/legal-and-compliance) | Üyelikle ölçüldü; komut satırı oturumu kapalı, `claude auth login` gerekiyor |
| SuperGrok | [Grok Build](https://docs.grok.com/build/overview), `grok login` | Araç kurulu, fotoğraf kabul ettiğini bildiriyor; giriş gerekiyor |
| Google AI Pro | Gemini CLI, Pro üyelere [18 Haziran 2026'da kapandı](https://github.com/google-gemini/gemini-cli/discussions/27274); yerini Antigravity aldı. Test modu ücretsiz [Gemini API](https://ai.google.dev/gemini-api/docs/pricing) katmanını kullanır | Anahtar gerekiyor |
| Hermes Agent | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) v1.1.1 (24 Aralık 2026), MIT | Bu bilgisayarda kurulu değil. ChatGPT ve Grok'a aynı OAuth yollarıyla bağlanır; test modu araya katman koymamak için resmî araçları doğrudan kullanır |
