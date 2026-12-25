# Kendi tanıma başlığı: uygulamanın ürettiği SigLIP görüntü gömmeleri üstünde, metin gömmelerinden başlayan doğrusal sınıflandırıcı.
#   skor(foto, yemek) = foto · W[yemek],  W = T + D   (T: bugünkü metin gömmesi, D: öğrenilen fark, 0'a doğru cezalı)
# "Tanınamadı" sınıfının skoru sabit 0,04'tür (MIN_SCORE); yemek olmayan görsellerle birlikte eğitilir. Böylece dosya biçimi ve
# eşik değişmez. Ayarlar YALNIZ eğitim görsellerinde, yükleyene göre 5 katlı çapraz doğrulamayla seçilir.
# Kullanım: python head-train.py <çalışma_klasörü> cv|final|eval
import base64, json, os, sys
from math import comb
import numpy as np
import torch

W, MODE = sys.argv[1], sys.argv[2]
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
TH, TOPK = 0.04, 3
J = lambda p: json.load(open(p, encoding='utf8'))
lab = J(os.path.join(R, 'scripts/ml/text-labels.json'))
ids = [l['id'] for l in lab['labels']]
ix = {k: i for i, k in enumerate(ids)}
T = np.stack([np.frombuffer(base64.b64decode(l['emb']), '<f4') for l in lab['labels']])
US = np.array([k.startswith('us-') for k in ids])
dev = 'cpu'
torch.set_num_threads(4)


def load(name):
    n = J(os.path.join(W, name + '.bin.json'))
    return n, np.fromfile(os.path.join(W, name + '.bin'), '<f4').reshape(len(n), -1)


def truth(f):
    return ix[f.rsplit('_', 1)[0]]


plan = J(os.path.join(W, 'plan.json'))['items']
meta = {(p['side'], p['file']): p for p in plan}
# Gözle ayıklamadan (model sonucu görülmeden) sonra kalan görseller; künye dosyası aynı zamanda seçim listesidir
SET = J(os.path.join(R, 'scripts/ml/train-set.json'))
KEY = {'train': 'egitim', 'neg-train': 'egitim_yemek_olmayan', 'holdout': 'sinama', 'neg-test': 'sinama_yemek_olmayan'}


def data(side, emb=None):
    n, X = load(emb or side)
    keep = [i for i, f in enumerate(n) if f in SET[KEY[side]]]
    assert len(keep) == len(SET[KEY[side]]), 'gömmesi olmayan görsel var'
    n = [n[i] for i in keep]
    y = np.array([-1 if side.startswith('neg') else truth(f) for f in n])
    u = [meta[(side, f)]['user'] for f in n]
    return n, X[keep], y, np.array(u)


def fit(X, y, N, lam, tau, negw, proto):
    """Dengeli çapraz entropi + ret sınıfı; D üzerinde L2."""
    X, N, t = (torch.tensor(a, dtype=torch.float32) for a in (X, N, T))
    yy = torch.tensor(y)
    cnt = torch.bincount(yy, minlength=len(ids)).float()
    w = 1 / (cnt[yy] + 2)
    w = w / w.sum()
    D = torch.zeros_like(t, requires_grad=True)
    opt = torch.optim.LBFGS([D], lr=1, max_iter=120, line_search_fn='strong_wolfe')
    rej = torch.full((1,), len(ids), dtype=torch.long)

    def loss():
        opt.zero_grad()
        A = t + D
        L = torch.cat([X @ A.T, torch.full((len(X), 1), TH)], 1) * tau
        l = (torch.nn.functional.cross_entropy(L, yy, reduction='none') * w).sum()
        if negw:
            LN = torch.cat([N @ A.T, torch.full((len(N), 1), TH)], 1) * tau
            l = l + negw * torch.nn.functional.cross_entropy(LN, rej.expand(len(N)))
        l = l + lam * (D ** 2).sum()
        l.backward()
        return l

    opt.step(loss)
    return (t + D).detach().numpy()


def ranks(X, A):
    """Uygulamadaki rankLabels: en iyi 3, eşik altı atılır."""
    S = X @ A.T
    o = np.argsort(-S, 1)[:, :TOPK]
    s = np.take_along_axis(S, o, 1)
    return np.where(s >= TH, o, -1), S.max(1)


def hits(X, y, A):
    o, _ = ranks(X, A)
    return (o[:, 0] == y), (o == y[:, None]).any(1)


def line(name, X, y, A):
    a, b = hits(X, y, A)
    u = US[y]
    f = lambda m: f'{a[m].sum()}/{m.sum()} ({a[m].mean():.0%})  {b[m].sum()}/{m.sum()} ({b[m].mean():.0%})' if m.sum() else '-'
    print(f'{name:34s} toplam {f(np.ones(len(y), bool))} | TR {f(~u)} | ABD {f(u)}')
    return a, b


def folds(u, seed, k=5):
    q = np.unique(u)
    r = np.random.default_rng(seed).permutation(len(q)) % k
    m = dict(zip(q, r))
    return np.array([m[x] for x in u])


if MODE == 'cv':
    emb = sys.argv[3] if len(sys.argv) > 3 else None
    n, X, y, u = data('train', emb)
    nn, N, _, nu = data('neg-train', emb and emb.replace('train', 'neg-train'))
    print('eğitim', len(y), 'etiket', len(np.unique(y)), 'yemek olmayan', len(N), 'etiket başına ortanca', np.median(np.bincount(y, minlength=len(ids))))
    line('bugünkü (metin)', X, y, T)
    print('   yemek olmayanda öneri çıkan', (ranks(N, T)[1] >= TH).sum(), '/', len(N))
    res = []
    for tau in (50, 100, 200):
        for lam in (0.003, 0.01, 0.03, 0.1, 0.3):
            for negw in (0.1, 0.3):
                a = np.zeros(len(y), bool); b = a.copy(); r = 0
                f, g = folds(u, 0), folds(nu, 1)
                for k in range(5):
                    A = fit(X[f != k], y[f != k], N[g != k], lam, tau, negw, 0)
                    a[f == k], b[f == k] = hits(X[f == k], y[f == k], A)
                    r += (ranks(N[g == k], A)[1] >= TH).sum()
                us = US[y]
                res.append((b.mean() + a.mean() / 2, tau, lam, negw, a.mean(), b.mean(), b[~us].mean(), b[us].mean(), r))
    for q in sorted(res, reverse=True)[:12]:
        print('tau %d lam %.3f neg %.1f  ilk1 %.3f ilk3 %.3f  TR %.3f ABD %.3f  yanlış öneri %d' % q[1:])
    ok = [q for q in res if q[8] <= (ranks(N, T)[1] >= TH).sum()]
    best = max(ok or res)
    json.dump(dict(tau=best[1], lam=best[2], negw=best[3]), open(os.path.join(W, 'best.json'), 'w'))
    print('seçilen', best[1:4])

if MODE == 'final':
    h = J(os.path.join(W, 'best.json'))
    n, X, y, u = data('train'); nn, N, _, _ = data('neg-train')
    A = fit(X, y, N, h['lam'], h['tau'], h['negw'], 0).astype('<f2')
    out = {**{k: lab[k] for k in ('model', 'revision', 'dtype', 'dim')}, 'kind': 'head', 'encoding': 'f16', 'prompts': 'scripts/ml/head-train.py',
           'labels': [{'id': k, 'emb': base64.b64encode(A[i].tobytes()).decode()} for i, k in enumerate(ids)]}
    p = os.path.join(W, 'siglip-head.json')
    json.dump(out, open(p, 'w'), separators=(',', ':'))
    out32 = {**out, 'labels': [{'id': k, 'emb': base64.b64encode(A[i].astype('<f4').tobytes()).decode()} for i, k in enumerate(ids)]}
    out32.pop('encoding'); p2 = os.path.join(W, 'siglip-labels-head.json')
    json.dump(out32, open(p2, 'w'), separators=(',', ':'))
    print(h, 'eğitim', len(y), '→', p2, os.path.getsize(p2) // 1024, 'KB (float32, bugünkü biçim);', os.path.getsize(p) // 1024, 'KB (float16)')

if MODE == 'eval':
    A = np.stack([np.frombuffer(base64.b64decode(l['emb']), '<f4') for l in J(os.path.join(W, 'siglip-labels-head.json'))['labels']])
    rng = np.random.default_rng(0)

    def compare(name, X, y):
        print(f'== {name}: {len(y)} görsel, {len(np.unique(y))} yemek')
        B, C = line('bugünkü (metin)', X, y, T), line('kendi başlığımız', X, y, A)
        for t, b, c in (('ilk 1', B[0], C[0]), ('ilk 3', B[1], C[1])):
            for g, m in (('toplam', np.ones(len(y), bool)), ('TR', ~US[y]), ('ABD', US[y])):
                d = c[m].astype(int) - b[m]
                bs = d[rng.integers(0, len(d), (10000, len(d)))].mean(1)
                p, q = (d > 0).sum(), (d < 0).sum()
                mc = min(1, 2 * sum(comb(p + q, k) for k in range(min(p, q) + 1)) / 2 ** (p + q)) if p + q else 1
                print(f'   {t} {g:7s} fark {d.mean():+.1%}  %95 GA [{np.quantile(bs, .025):+.1%}, {np.quantile(bs, .975):+.1%}]  düzelen {p}, bozulan {q}, McNemar p={mc:.3g}')

    es, ex = J(os.path.join(R, 'scripts/eval-set.json'))['gorseller'], J(os.path.join(R, 'scripts/eval-exclude.json'))
    n, X = load('eval-wasm')
    i = [k for k, f in enumerate(n) if f in es]
    compare('eski değerlendirme seti', X[i], np.array([truth(n[k]) for k in i]))
    if os.path.exists(os.path.join(W, 'eval-meta.json')):  # duyarlılık: yükleyeni eğitimde de olan görseller çıkarılınca
        eu = {e['title'].split(':', 1)[1].replace('_', ' '): e['user'] for e in J(os.path.join(W, 'eval-meta.json'))}
        tu = set(data('train')[3]) | set(data('neg-train')[3])
        k2 = [k for k in i if eu.get(es[n[k]]['baslik'].split(':', 1)[-1].replace('_', ' ')) not in tu]
        compare('eski set, yükleyeni eğitimde hiç olmayanlar', X[k2], np.array([truth(n[k]) for k in k2]))
    hn, HX, hy, _ = data('holdout')
    compare('yeni, hiç kullanılmamış set', HX, hy)
    o = [k for k, f in enumerate(n) if f in ex['kapsam_disi']]
    _, NX, _, _ = data('neg-test')
    for nme, Z in (('eski kapsam dışı görseller', X[o]), ('yeni yemek olmayan', NX)):
        print(nme, 'öneri çıkan: bugünkü', (ranks(Z, T)[1] >= TH).sum(), ' başlık', (ranks(Z, A)[1] >= TH).sum(), '/', len(Z))
    for nme, Z, yy in (('eski set', X[i], None), ('yeni set', HX, None)):
        print(nme, 'yemekte "tanınamadı": bugünkü', (ranks(Z, T)[1] < TH).sum(), ' başlık', (ranks(Z, A)[1] < TH).sum(), '/', len(Z))
