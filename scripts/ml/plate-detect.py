# Tabaktaki yiyecekleri ayırmak için hazır nesne bulucuları, uygulamanın kendi yöntemiyle aynı fotoğraflarda karşılaştırır.
#   adla:  bulucuya 272 yemeğin İngilizce adı sorulur, kutunun adı doğrudan alınır (yalnız OWLv2)
#   kutu:  bulucu yalnız yer bulur; kutu içi, uygulamanın etiketleriyle (SigLIP 2 + public/models/tabak-labels-2.json) adlandırılır
# Eşikler yalnız "ayar" setlerinde seçilir, kör set seçilen tek eşikle bir kez ölçülür. Sonuçlar: docs/tabak-analizi.md
# Kullanım: python plate-detect.py <owl|dino> <ayar> <kör> [ayar2]      (her set: gerçekler.json=fotoğraf klasörü; CUDA)
import base64, json, os, subprocess, sys, time
import numpy as np, torch
from PIL import Image, ImageOps
from transformers import AutoModel, AutoModelForZeroShotObjectDetection, AutoProcessor

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
KIND, SETS = sys.argv[1], sys.argv[2:]
J = lambda p: json.load(open(p, encoding='utf8'))
lab = J(os.path.join(R, 'public/models/tabak-labels-2.json'))
ids = [l['id'] for l in lab['labels']]
A = torch.tensor(np.stack([np.frombuffer(base64.b64decode(l['emb']), '<f4') for l in lab['labels']])).cuda()
js = "const m=await import('./scripts/vision-labels.mjs');const t=await import('./src/data/visionTwins.ts');const I=[...m.LABEL_IDS,...m.US_LABEL_IDS,...m.WORLD_LABEL_IDS];console.log(JSON.stringify(I.map(id=>[id,m.promptsFor(id)[0],t.twinsOf(id)])))"
info = {i: (p, set(t)) for i, p, t in json.loads(subprocess.run(['node', '--no-warnings', '--input-type=module', '-e', js], cwd=R, capture_output=True, check=True).stdout.decode('utf8'))}
same = lambda a, b: a == b or b in info.get(a, ('', ()))[1]
nr = lambda x: x / x.norm(dim=-1, keepdim=True)

NAME = {'owl': 'google/owlv2-base-patch16-ensemble', 'dino': 'IDEA-Research/grounding-dino-tiny'}[KIND]
pr = AutoProcessor.from_pretrained(NAME)
det = AutoModelForZeroShotObjectDetection.from_pretrained(NAME, torch_dtype=torch.float16 if KIND == 'owl' else torch.float32).cuda().eval()
sig = AutoModel.from_pretrained('google/siglip2-base-patch16-224', torch_dtype=torch.float16).cuda().eval()
GENERIC = ['food', 'a dish of food', 'a bowl of food', 'a side dish', 'sauce', 'bread', 'salad', 'meat', 'vegetables', 'a drink']


def embed(crops):
    x = torch.tensor(np.stack([np.asarray(c.resize((224, 224), Image.BICUBIC)) for c in crops])).cuda().permute(0, 3, 1, 2).half() / 127.5 - 1
    return nr(torch.cat([sig.get_image_features(pixel_values=x[i:i + 64]).float() for i in range(0, len(x), 64)]))


def nms(b, s, t):
    keep = []
    for i in s.argsort(descending=True).tolist():
        if all(iou(b[i], b[k]) < t for k in keep):
            keep.append(i)
        if len(keep) == 60:
            break
    return keep


def iou(a, b):
    w, h = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    if w <= 0 or h <= 0:
        return 0.0
    n = float(w * h)
    small = min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))
    return n / float(small)  # küçüğün ne kadarı örtülüyor: iç içe kutular tek yiyecek sayılır


T_NAME = None
def run(path):
    """→ (adla sonuçlar, kutu sonuçları): [(skor, yemek)], sırayla"""
    global T_NAME
    im = ImageOps.exif_transpose(Image.open(path)).convert('RGB'); im.thumbnail((1024, 1024)); W, H = im.size
    named = []
    if KIND == 'owl':
        px = pr(images=im, return_tensors='pt')['pixel_values'].cuda().half()
        if T_NAME is None:
            T_NAME = {k: pr.tokenizer(q, return_tensors='pt', padding='max_length', max_length=16, truncation=True)['input_ids'].cuda() for k, q in (('adla', [info[i][0] for i in ids]), ('kutu', GENERIC))}
        # Görüntü bir kez, metin bir kez kodlanır
        fm = det.image_embedder(px)[0]; n = fm.shape[1]; f = fm.reshape(1, n * fm.shape[2], -1)
        boxes = det.box_predictor(f, fm)[0].float(); side = max(W, H)
        xy = torch.stack([boxes[:, 0] - boxes[:, 2] / 2, boxes[:, 1] - boxes[:, 3] / 2, boxes[:, 0] + boxes[:, 2] / 2, boxes[:, 1] + boxes[:, 3] / 2], 1) * side
        if not hasattr(run, 'q'):
            run.q = {k: nr(torch.cat([det.owlv2.text_projection(det.owlv2.text_model(input_ids=t[i:i + 64])[1]) for i in range(0, len(t), 64)])) for k, t in T_NAME.items()}
        p = det.class_predictor(f, run.q['adla'][None])[0][0].float().sigmoid()
        s, c = p.max(1); k = s.topk(200).indices; keep = nms(xy[k], s[k], .5)
        named = [(float(s[k][i]), ids[int(c[k][i])]) for i in keep]
        s = det.class_predictor(f, run.q['kutu'][None])[0][0].float().sigmoid().max(1).values; k = s.topk(200).indices; b, s = xy[k], s[k]
    else:
        q = pr(images=im, text='. '.join(GENERIC) + '.', return_tensors='pt').to('cuda')
        o = det(**q); s = o.logits[0].sigmoid().max(1).values.float(); x = o.pred_boxes[0].float()
        k = s.topk(200).indices; x, s = x[k], s[k]
        b = torch.stack([(x[:, 0] - x[:, 2] / 2) * W, (x[:, 1] - x[:, 3] / 2) * H, (x[:, 0] + x[:, 2] / 2) * W, (x[:, 1] + x[:, 3] / 2) * H], 1)
    b = torch.stack([b[:, 0].clamp(0, W), b[:, 1].clamp(0, H), b[:, 2].clamp(0, W), b[:, 3].clamp(0, H)], 1)
    w, h = b[:, 2] - b[:, 0], b[:, 3] - b[:, 1]
    ok = ((w >= 16) & (h >= 16) & (w * h < .8 * W * H)).nonzero()[:, 0]  # bütün fotoğrafı kaplayan kutu ayırma değildir
    b, s = b[ok], s[ok]; keep = nms(b, s, .5)[:25]
    if not keep:
        return named, []
    P = (embed([im.crop([int(z) for z in b[i].tolist()]) for i in keep]) @ A.T / .02).softmax(1)  # uygulamadaki keskinlik
    v, c = P.max(1)
    return named, [(float(s[i]), ids[int(k)], float(z)) for i, k, z in zip(keep, c, v)]


def pick(res, t, sure=0.0, limit=6):
    out = []
    for r in res:
        if r[0] >= t and (len(r) < 3 or r[2] >= sure) and not any(same(r[1], o) for o in out):
            out.append(r[1])
    return out[:limit]


data = {}
t0 = time.time(); ms = []
with torch.inference_mode():
    for s in SETS:
        truth, folder = s.rsplit('=', 1); data[s] = []
        for f, v in J(truth)['gorseller'].items():
            p = os.path.join(folder, f)
            if os.path.exists(p):
                a = time.time(); data[s].append(({y['id'] for y in v['yiyecekler']}, *run(p))); ms.append(time.time() - a)
print(NAME, round(sum(x.numel() for x in det.parameters()) / 1e6), 'M parametre,', len(ms), 'fotoğraf, ortanca', round(1000 * np.median(ms)), 'ms (GPU)')


def score(s, k, *a):
    f = x = 0
    for want, *res in data[s]:
        g = pick(res[k], *a)
        f += sum(any(same(i, q) for q in g) for i in want); x += sum(not any(same(i, q) for i in want) for q in g)
    return f, x


tune = [s for i, s in enumerate(SETS) if i != 1]
for k, ad in ((0, 'adla'), (1, 'kutu')):
    if k == 0 and KIND != 'owl':
        continue
    rows = []
    for t in (.05, .08, .1, .12, .15, .2, .25, .3, .35, .4, .5):
        for sure in ((0,) if k == 0 else (0, .2, .3, .4, .5)):
            r = [score(s, k, t, sure) for s in tune]; f, x = map(sum, zip(*r))
            rows.append((f - x / 2, t, sure, r))  # iki yanlış öneri, bulunan bir yiyeceği götürür
    for q in sorted(rows, reverse=True, key=lambda q: q[0])[:4]:
        print(ad, 'eşik', q[1], 'emin', q[2], ' '.join(f'{a}(+{b})' for a, b in q[3]))
    _, t, sure, _ = max(rows, key=lambda q: q[0])
    print(ad, 'KÖR', '%d (+%d yanlış)' % score(SETS[1], k, t, sure), 'yiyecek', sum(len(w) for w, *_ in data[SETS[1]]))
