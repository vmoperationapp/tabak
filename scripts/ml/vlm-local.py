# Açık bir görsel-dil modelini bu bilgisayarda, ücretsiz ve ağ isteği olmadan ölçer. Girdi: scripts/multimodal-bench.mjs hazirla
# Kullanım: python vlm-local.py <is.json> <sonuc.json> <model> [4bit] [k=768]     (transformers >= 4.57, CUDA)
import json, os, sys, time, re
import torch
from PIL import Image, ImageOps
from transformers import AutoModelForImageTextToText, AutoProcessor
from transformers.integrations import sdpa_attention

# Windows'taki PyTorch 2.5 gruplu dikkatte verimsiz yola düşüyor (uzun istemde 6 GB fazladan bellek); anahtarlar çoğaltılınca düşmüyor
sdpa_attention.use_gqa_in_sdpa = lambda *_: False

isler, cikti, ad = sys.argv[1:4]
KENAR = next((int(a[2:]) for a in sys.argv if a.startswith('k=')), 1024)
is_ = json.load(open(isler, encoding='utf8'))
s = json.load(open(cikti, encoding='utf8')) if os.path.exists(cikti) else dict(model=ad, spent=0, photos={})
kw = {}
if '4bit' in sys.argv:
    from transformers import BitsAndBytesConfig
    kw['quantization_config'] = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type='nf4', bnb_4bit_compute_dtype=torch.float16)
pr = AutoProcessor.from_pretrained(ad)
m = AutoModelForImageTextToText.from_pretrained(ad, dtype=torch.float16, device_map='cuda', attn_implementation='sdpa', **kw).eval()
istem = is_['prompt'] + '\n\nAnswer with JSON only, for example: {"foods":[{"id":"domates","grams":80,"sure":true}]}'
t0 = time.time(); n = 0
for p in is_['photos']:
    k = f"{p['set']}/{p['f']}"
    if 'foods' in s['photos'].get(k, {}): continue
    im = ImageOps.exif_transpose(Image.open(p['path'])).convert('RGB'); im.thumbnail((KENAR, KENAR))
    g = pr.apply_chat_template([{'role': 'user', 'content': [{'type': 'image', 'image': im}, {'type': 'text', 'text': istem}]}],
                               tokenize=True, add_generation_prompt=True, return_dict=True, return_tensors='pt').to('cuda')
    t = time.time()
    if n == 0: print('girdi jetonu', g['input_ids'].shape[1], 'bellek', round(torch.cuda.memory_allocated() / 1e9, 1), 'GB', flush=True)
    with torch.inference_mode(): o = m.generate(**g, max_new_tokens=300, do_sample=False, logits_to_keep=1)
    y = pr.batch_decode(o[:, g['input_ids'].shape[1]:], skip_special_tokens=True)[0]
    # Yarım kalan yanıtta tamamlanmış kalemler yine okunur
    f = [dict(id=a, g=float(b)) for a, b in re.findall(r'"id"\s*:\s*"([^"]+)"\s*,\s*"grams"\s*:\s*([\d.]+)', y)]
    s['photos'][k] = dict(foods=f, ms=round(1000 * (time.time() - t))) if f or '"foods"' in y else dict(error='JSON okunamadı', raw=y[:300])
    n += 1
    if n == 1: print('ilk', round(time.time() - t, 1), 'sn, en çok', round(torch.cuda.max_memory_allocated() / 1e9, 1), 'GB', y[:200], flush=True)
    if n % 5 == 0: json.dump(s, open(cikti, 'w', encoding='utf8')); print(n, round(time.time() - t0), 'sn', flush=True)
json.dump(s, open(cikti, 'w', encoding='utf8')); print('bitti', len(s['photos']), round(time.time() - t0), 'sn', 'bellek', round(torch.cuda.max_memory_allocated() / 1e9, 1), 'GB')
