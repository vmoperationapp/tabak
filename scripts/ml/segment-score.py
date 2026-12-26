# segment-embed.mjs çıktısını puanlar: her yiyecek için ilk 1 / ilk 3, yöntem yöntem; otomatik bölgelerde bulma ve yanlış ekleme.
# Kullanım: python segment-score.py <çalışma_klasörü> [etiket_dosyası=public/models/tabak-labels-2.json]
import base64, glob, json, os, sys
import numpy as np

W = sys.argv[1]
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
lab = json.load(open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(R, 'public/models/tabak-labels-2.json'), encoding='utf8'))
ids = [l['id'] for l in lab['labels']]
T = np.stack([np.frombuffer(base64.b64decode(l['emb']), '<f4') for l in lab['labels']])
dec = lambda s: np.frombuffer(base64.b64decode(s), '<f4')
rows = [r for p in sorted(glob.glob(os.path.join(W, 'segment-[0-9].json'))) for r in json.load(open(p))]
TH = 0.04


def top(v, k=3):
    s = T @ v
    return [ids[i] for i in np.argsort(-s)[:k] if s[i] >= TH]


foods = [(r, f) for r in rows for f in r['foods']]
print(len(rows), 'görsel', len(foods), 'yiyecek')
hit = {}
KEYS = ['whole', 'kare0.25', 'kare0.35', 'kare0.5', 'kare0.7', 'samKutu', 'samGri']
NAMES = dict(whole='bütün fotoğraf (bugün)', samKutu='SlimSAM maskesi, kutu kırpma', samGri='SlimSAM maskesi, arka plan gri')
for k in KEYS:
    g = [top(dec(r['whole'] if k == 'whole' else f[k])) if (k == 'whole' or k in f) else [] for r, f in foods]
    a = np.array([bool(x) and x[0] == f['id'] for x, (r, f) in zip(g, foods)])
    b = np.array([f['id'] in x for x, (r, f) in zip(g, foods)])
    hit[k] = b
    print(f"{NAMES.get(k, 'dokunuş çevresinde kare ' + k[4:]):34s} ilk 1 {a.sum()}/{len(a)} ({a.mean():.0%})   ilk 3 {b.sum()}/{len(b)} ({b.mean():.0%})")
# Fotoğrafa göre öbeklenmiş yeniden örnekleme (aynı fotoğraftaki yiyecekler bağımsız değildir)
img = np.array([r['f'] for r, _ in foods])
names = np.unique(img)
rng = np.random.default_rng(0)
for x, y in (('kare0.35', 'whole'), ('samKutu', 'whole'), ('samKutu', 'kare0.35'), ('samGri', 'kare0.35')):
    d = hit[x].astype(int) - hit[y]
    per = [d[img == n] for n in names]
    bs = [np.concatenate([per[i] for i in rng.integers(0, len(per), len(per))]).mean() for _ in range(5000)]
    print(f'ilk 3 farkı {x} - {y}: {d.mean():+.1%}  %95 GA [{np.quantile(bs, .025):+.1%}, {np.quantile(bs, .975):+.1%}]')
for th in (0.04, 0.08, 0.1, 0.12):
    found = total = false = 0
    for r in rows:
        want = {f['id'] for f in r['foods']}
        got = set()
        for a in r['auto']:
            s = T @ dec(a['v'])
            if s.max() >= th:
                got.add(ids[int(s.argmax())])
        found += len(want & got); total += len(want); false += len(got - want)
    print(f'otomatik (6×6 nokta, SlimSAM), eşik {th}: bulunan {found}/{total}, listede olmayan ekleme {false} ({false / max(1, len(rows)):.1f}/fotoğraf)')
w = sum(len({f['id'] for f in r['foods']} & set(top(dec(r['whole'])))) for r in rows)
fw = sum(len(set(top(dec(r['whole']))) - {f['id'] for f in r['foods']}) for r in rows)
print(f'bütün fotoğrafın ilk 3 önerisi: bulunan {w}/{total}, listede olmayan {fw}')
