# Gemini ve benzerleri: doğruluk ve maliyet testi

> **Güncelleme, 26 Aralık 2026 akşamı:** ChatGPT, Claude, Grok ve Gemini, para harcanmadan mevcut üyelikler ve ücretsiz kotayla ölçüldü: `docs/ai-test-modu.md`. Dördü de fotoğraftan
> kaloride tabanı geçti. Aşağıdaki metin o ölçümden öncesini anlatır; API maliyetleri geçerlidir, ücretli API üzerinden doğruluk hâlâ ölçülmedi.

Durum (26 Aralık 2026): **test hazır, ücretli modellerin hiçbiri çalıştırılmadı.** Hiçbir hesap açılmadı, anahtar kullanılmadı, fotoğraf gönderilmedi. Ücretli
modellerin doğruluğu bu yüzden bilinmiyor; aşağıda yalnız maliyetleri var. Ücretsiz karşılaştırma için iki açık model bu bilgisayarda ölçüldü.

## Şimdiden bilinenler

Aynı fotoğraf, aynı istem, aynı puanlama. "+": fotoğrafta olmayan ya da listede bulunmayan ad.

| | Ayar tabakları, 80 yiyecek | Kör tabaklar, 88 yiyecek | NutriMass, 274 yiyecek ¹ | Kalori hatası (NutriMass, ortalama) | Fotoğraf başına |
|---|---|---|---|---|---|
| **Tabak 1.6.0** (cihazda, tipik porsiyon), adı doğrudan yazılan | 45 (+11) | 47 (+19) | 117 (+4) | yeniden ölçülmedi | 1,4 sn, bu bilgisayarın tarayıcısı |
| Tabak 1.6.0, sorduğu seçeneklerle birlikte | 65 | 68 | ölçülmedi | | |
| Tabak 1.5.0 | 44 (+23) | 50 (+22) | 106 (+89) | 144 kcal | 1–2 sn |
| Qwen3-VL 4B, 4 bit (Apache-2.0) | **61** (+92) | **59** (+142) | 105 (+164) | 159 kcal | 7–9 sn, ekran kartında |
| Qwen3-VL 2B (Apache-2.0) | 21 (+181) | yarıda kesildi | ölçülmedi | | 14–16 sn, ekran kartında |
| Hiç bakmadan hep aynı kaloriyi yazmak | | | | **109 kcal** | |

¹ Tartılı 88 fotoğraf; yiyeceklerin 109'u tanıma listemizde yok.

Buradan çıkan üç sonuç:

1. Görsel-dil modeli tabakta daha çok yiyecek buluyor, ama fotoğraf başına ortalama 4–5 yanlış ad ekliyor. Kullanıcı bunları tek tek silmek zorunda kalır.
2. **Fotoğraftan kalori ne bizde ne bu modelde kullanılabilir düzeyde:** ikisi de her tabağa aynı sayıyı yazmaktan daha kötü. Uygulama bu
   yüzden gram tahmini göstermiyor.
3. Ücretli bir model alınacaksa iki eşiği geçmeli: kör sette 88 yiyeceğin en az 65'i ve en çok 22 yanlış ad; kalori hatası 109 kcal'nin belirgin altında. Eşikler
   ölçümden önce yazıldı ki sonuca göre değişmesin.

## Maliyet

140 fotoğraf (24 + 28 + 88), yaklaşık 5.300 jetonluk istem ve 200 jetonluk yanıt. Aralığın üst ucu, model yanıttan önce 1.000 jeton düşünürse. Vergi hariç.

| Model | Bir analiz | Testin tamamı | 5 kişi × günde 3 fotoğraf, ayda |
|---|---|---|---|
| gpt-6-luna | 0,0007–0,0012 $ | 0,10–0,17 $ | 0,32–0,55 $ |
| claude-haiku-5-5 | 0,0007–0,0012 $ | 0,10–0,17 $ | 0,33–0,56 $ |
| gemini-3.5-flash-lite | 0,0024–0,0049 $ | 0,34–0,69 $ | 1,09–2,22 $ |
| gpt-6.1-terra | 0,0072–0,0122 $ | 1,01–1,71 $ | 3,25–5,50 $ |
| gemini-3.8-flash ² | 0,0111–0,0186 $ | 1,56–2,61 $ | 5,01–8,38 $ |
| gpt-6.2-sol | 0,0144–0,0244 $ | 2,02–3,42 $ | 6,50–11,00 $ |
| claude-sonnet-5-6 | 0,0147–0,0247 $ | 2,05–3,45 $ | 6,60–11,10 $ |
| claude-opus-5-6 ³ | 0,0293–0,0493 $ | 4,11–6,91 $ | 13,20–22,20 $ |

² 31 Aralık 2026'ya kadar yarı fiyat. ³ 30 gün veri saklama şartı var.

İstemin büyük kısmı 272 yemeklik liste. Sağlayıcının önbellek indirimi veya kısa liste maliyeti düşürür; hesaba katılmadı.

Fiyat ve görüntü jetonu kaynakları: [Gemini fiyat](https://aistudio.google.com/docs/pricing), [Gemini görüntü](https://aistudio.google.com/docs/media-resolution),
[OpenAI fiyat](https://developers.openai.com/api/docs/pricing), [OpenAI görüntü](https://developers.openai.com/api/docs/guides/images-vision),
[Claude fiyat](https://platform.claude.com/docs/en/about-claude/pricing), [Claude görüntü](https://platform.claude.com/docs/en/build-with-claude/vision). OpenAI modellerinin
görüntü kuralı yakın modellerden alındı, doğrulanamadı.

## Öneri

Önce en ucuz üç model (gpt-6-luna, claude-haiku-5-5, gemini-3.5-flash-lite): toplam **yaklaşık 0,5–1 $**. Biri eşikleri geçerse yeterli; hiçbiri geçmezse orta üç
model eklenir, toplam 5–9 $ olur. Sağlayıcılar en az 5 $ ön ödeme isteyebilir.

## Senden gerekenler

1. Denenecek sağlayıcıda hesap ve API anahtarı. Anahtarı sohbete yazma; kendi terminalinde ortam değişkenine koy.
2. Harcama onayı ve üst sınır. Betik sınırsız çalışmaz: `--tavan` zorunlu, sıradaki istek tavanı aşabilecekse durur.

Yalnız halka açık test fotoğrafları gönderilir. Aile fotoğrafı gönderme: Gemini'nin ücretsiz katmanı içeriği ürün geliştirmede kullanır.

## Çalıştırma

Ücret hesabı (ağ isteği yok):

```powershell
node scripts/multimodal-bench.mjs tahmin scripts/ml/plate-set.json=eval/plates
```

Ölçüm (**ücretli**, anahtar gerekir):

```powershell
node scripts/multimodal-bench.mjs calistir scripts/ml/plate-set.json=eval/plates --model gpt-6-luna --tavan 0.25 --cikti luna.json
```

Puanlama:

```powershell
node scripts/multimodal-bench.mjs puanla scripts/ml/plate-set.json=eval/plates --sonuc luna.json
```

Yerel model: önce `hazirla`, sonra `scripts/ml/vlm-local.py`. 2B modelin sonucu isteme çok duyarlı: "tek satır JSON yaz" deyince neredeyse hep boş liste
döndürdü, tablodaki sonuç "yalnız JSON yaz" istemiyledir.

## Sınırlar

- Setler küçük ve tek kişi (Claude) etiketledi; birkaç yiyeceklik fark anlamlı değildir. Kör sette ayar yapılmaz.
- NutriMass'taki yiyecekler çoğunlukla tek tek tartılmış meyve, sebze ve basit yemeklerdir; Türk sofrasını temsil etmez.
