# Fotoğraftan porsiyon ve kalori: ne denendi, ne seçildi

> **Güncelleme, 26 Aralık 2026:** cihazda çalışan yöntemler için sonuç değişmedi. Bulut modelleri ise yeni 48 tartılı tabakta "hep aynı kalori" tabanını geçti:
> 141 kcal'ye karşı ChatGPT 84, Gemini 79, Grok 77, Claude 66 (`docs/ai-test-modu.md`).

Kısa sonuç (26 Aralık 2026): **ücretsiz ve cihazda çalışan hiçbir yöntem, fotoğraftan gramı güvenilir ölçemedi.** Uygulama bu yüzden sayı uydurmuyor. Tipik porsiyonu
yazıyor, olası kalori aralığını gösteriyor ve "Az, Orta, Bol" ile tek dokunuşta düzelttiriyor.

## Karşılaştırma

NutriMass'in tartılmış 88 tabağı. Sayılar tabak başına ortalama mutlak hatadır; düşük olan iyidir.

| Yöntem | Gram hatası | Kalori hatası | Süre | Lisans | Karar |
|---|---|---|---|---|---|
| Hiç bakmadan hep ortanca tabağı yazmak | 89 g | **109 kcal** | – | – | Taban çizgisi |
| Tabak 1.5.0 (tanıma + tipik porsiyon) | 88 g | 144 kcal | 1–2 sn | – | Tek başına yetersiz |
| [CalorieK](https://huggingface.co/Dralkh/CalorieK) | 78 g | 131 kcal, ortalama 107 kcal az | < 1 sn | MIT | Eklenmedi: sistemli olarak az gösteriyor |
| [calorie-lens](https://huggingface.co/shalev396/calorie-lens), malzeme toplamı | 123 g | 202 kcal | 1,3 sn | MIT, gövde Apache-2.0 | Eklenmedi |
| aynı model, doğrudan tahmin | 113 g | 201 kcal | 1,3 sn | aynı | Eklenmedi |
| Qwen3-VL 4B, 4 bit | 73 g | 159 kcal | 7–9 sn, ekran kartında | Apache-2.0 | Eklenmedi: telefonda çalışmaz, kalorisi kötü |

Nutrition5k ile kendi eğitilen model ayrıca denendi, Türk yemeğiyle ölçülemediği için eklenmedi: `docs/nutrition5k.md`.

Lisansı uygun olmadığı için ölçülmeyenler: ISSAI Food Portion Benchmark (CC BY-NC), NutriBench (CC BY-NC-SA), Apple FastVLM (yalnız araştırma), lisans dosyası
olmayan Nutri-flow ve NutritionScore depoları.

## Neden zor

Aynı tartılı sette yemeğin adı **doğru bilinse bile** tipik porsiyon yanılıyor (86 tabak, ortalama 173 g ve 192 kcal):

| | Gram hatası | Kalori hatası |
|---|---|---|
| Ad doğru, tipik porsiyon | 83 g | 119 kcal |
| Ad doğru, kullanıcı "az / orta / bol"dan doğru olanı seçerse | 34 g | 59 kcal |
| Aynısı, kişinin göz kararı şaşarsa (benzetim: ×/÷ 1,4) | 46 g | 74 kcal |

Tek dokunuş hatayı yarıya yakın indiriyor; denenen modellerin hepsinden iyi. Son iki satır **hesaptır**: seçimi gerçek kişiler yapmadı. Tartılmış Türk tabağı ve birkaç
gönüllüyle doğrulanmalı.

## Uygulamada

- Fotoğraftan ya da miktar yazılmadan eklenen kalem `guess` işareti taşır (`src/lib/types.ts`); kayda ve yedeğe girer.
- Alt çubukta "tahmini, 120–330 arası olabilir" yazar. Aralık tipik miktarın 0,5–1,35 katıdır.
- Aralığın dayanağı: 171 tartılı yiyecekte gerçek/tipik oranı; tabakların ortadaki yarısı 0,46–1,33 arasında. **Tabakların öteki yarısı bu aralığın dışındadır.** Uçlar
  çok daha geniş (%10: 0,27; %90: 2,07); hepsini kapsayan aralık işe yaramayacak kadar geniş olurdu.
- "Az" tipik porsiyonun yarısı, "Bol" bir buçuk katıdır; seçince aralık daralır. Gram ya da ölçü girilince işaret kalkar.
- Bugün ekranındaki öğün satırında "miktar tahmini" yazar.

## Eksik

Tartılmış Türk tabağı yok. 10–20 tabak tartılıp fotoğraflanırsa hem aralık hem tipik porsiyonlar Türk mutfağına göre düzeltilebilir.

## Denendi, eklenmedi: tabakta çok yiyecek varsa porsiyonu küçültmek (1 Ocak 2027)

Fikir: tabakta üç yemek varsa her biri tek başına yenenden az olmalı; tipik porsiyon buna göre kısılırsa kalori düzelir.

- NutriMass, 171 tartılı kalem: gerçek/tipik ortancası 3 yiyecekli tabakta 0,80, daha kalabalıkta 0,65. Ama çarpan, ölçülen yiyecek dışarıda bırakılarak seçilince kazanç
  kayboluyor: kalem başına 68,7 kcal'ye karşı 68,8. Fark yemek sayısından değil, o setteki 15 yiyeceğin küçük porsiyonlarından geliyor.
- Nutrition5k, 5 bin tartılı tabak, 41 yiyecek: aynı yiyeceğin gramı tabaktaki yiyecek sayısıyla değişmiyor (1 yiyecek 1,01; 2: 1,04; 3: 1,00; 4: 1,01; 5 ve üstü 0,95).

Karar: tipik porsiyon olduğu gibi kaldı.
