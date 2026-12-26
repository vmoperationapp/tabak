# Kendi tanıma başlığı: uygulamanın ürettiği SigLIP görüntü gömmeleri üstünde, metin gömmelerinden başlayan doğrusal sınıflandırıcı.
#   skor(foto, yemek) = foto · W[yemek],  W = T + D   (T: bugünkü metin gömmesi, D: öğrenilen fark, 0'a doğru cezalı)
# "Tanınamadı" sınıfının skoru sabit 0,04'tür (MIN_SCORE); yemek olmayan görsellerle birlikte eğitilir. Böylece dosya biçimi ve
# eşik değişmez. Ayarlar YALNIZ eğitim görsellerinde, yükleyene göre 5 katlı çapraz doğrulamayla seçilir.
# Üç aşama: önce ilk 71 Türk ve ABD yemeği kendi aralarında öğrenilir, sonra onlar sabitken 64 yeni Türk yemeği, en son dünya
# mutfağı (dy-) eklenir; sonradan eklenenlerin skoru PRIOR_NEW ve PRIOR ile çarpılır. Birlikte eğitilince Türk yemeklerinde ilk sıra başarısı düşüyordu (docs/kendi-model.md).
# Kullanım: python head-train.py <çalışma_klasörü> cv|cv-dunya|cv-yeni|cv-esik|final|eval
import base64, json, os, sys
from math import comb
import numpy as np
import torch

W, MODE = sys.argv[1], sys.argv[2]
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
TH, TOPK = 0.04, 4
J = lambda p: json.load(open(p, encoding='utf8'))
lab = J(os.path.join(R, 'scripts/ml/text-labels.json'))
ids = [l['id'] for l in lab['labels']]
ix = {k: i for i, k in enumerate(ids)}
T = np.stack([np.frombuffer(base64.b64decode(l['emb']), '<f4') for l in lab['labels']])
GRP = np.array(['ABD' if k.startswith('us-') else 'DÜNYA' if k.startswith('dy-') else 'TR' for k in ids])
GROUPS = ('TR', 'ABD', 'DÜNYA')
WORLD = GRP == 'DÜNYA'
# 1.5.0'da eklenen 64 Türk yemeği: etiket dosyasında leblebi'den sonra gelen Türk yemekleri
NEW = (GRP == 'TR') & (np.arange(len(ids)) > ix['leblebi'])
OLD = ~WORLD & ~NEW
PRIOR = 0.9  # uygulama en çok Türk yemeğiyle kullanılır; cv-dunya ile seçildi
PRIOR_NEW = 0.95  # yeni Türk yemekleri eskilerin yerini almasın; cv-yeni ile seçildi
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


def fit(X, y, N, lam, tau, negw, base=None, free=None):
    """Dengeli çapraz entropi + ret sınıfı; fark (D) üzerinde L2. `free` satırları öğrenilir, kalanı `base` içinde sabittir;
    base verilmezse yalnız Türk ve ABD etiketleri vardır."""
    use = (OLD if free is None else free) if base is None else (base != 0).any(1) | free
    rows = np.where(use)[0]
    pos = np.full(len(ids), -1); pos[rows] = np.arange(len(rows))
    m = use[y]
    start = T.copy() if base is None else np.where(free[:, None], T, base)
    if base is None:
        free = None
    fr = torch.arange(len(rows)) if free is None else torch.tensor(pos[np.where(free)[0]])
    X, N, t = (torch.tensor(a, dtype=torch.float32) for a in (X[m], N, start[rows]))
    yy = torch.tensor(pos[y[m]])
    cnt = torch.bincount(yy, minlength=len(rows)).float()
    w = 1 / (cnt[yy] + 2)
    w = w / w.sum()
    D = torch.zeros((len(fr), t.shape[1]), requires_grad=True)
    opt = torch.optim.LBFGS([D], lr=1, max_iter=120, line_search_fn='strong_wolfe')
    rej = torch.full((1,), len(rows), dtype=torch.long)
    full = lambda: t.index_add(0, fr, D)

    def loss():
        opt.zero_grad()
        A = full()
        L = torch.cat([X @ A.T, torch.full((len(X), 1), TH)], 1) * tau
        l = (torch.nn.functional.cross_entropy(L, yy, reduction='none') * w).sum()
        if negw:
            LN = torch.cat([N @ A.T, torch.full((len(N), 1), TH)], 1) * tau
            l = l + negw * torch.nn.functional.cross_entropy(LN, rej.expand(len(N)))
        l = l + lam * (D ** 2).sum()
        l.backward()
        return l

    opt.step(loss)
    out = np.zeros_like(T)
    out[rows] = full().detach().numpy()
    return out


def ranks(X, A):
    """Uygulamadaki rankLabels: en iyi 4, eşik altı atılır."""
    S = X @ A.T
    o = np.argsort(-S, 1)[:, :TOPK]
    s = np.take_along_axis(S, o, 1)
    return np.where(s >= TH, o, -1), S.max(1)


def hits(X, y, A):
    o, _ = ranks(X, A)
    return (o[:, 0] == y), (o == y[:, None]).any(1)


def line(name, X, y, A):
    a, b = hits(X, y, A)
    g = GRP[y]
    f = lambda m: f'{a[m].sum()}/{m.sum()} ({a[m].mean():.0%})  {b[m].sum()}/{m.sum()} ({b[m].mean():.0%})' if m.sum() else '-'
    print(f'{name:34s} toplam {f(np.ones(len(y), bool))} | ' + ' | '.join(f'{k} {f(g == k)}' for k in GROUPS))
    return a, b


def folds(u, seed, k=5):
    q = np.unique(u)
    r = np.random.default_rng(seed).permutation(len(q)) % k
    m = dict(zip(q, r))
    return np.array([m[x] for x in u])


def cross(X, y, u, N, nu, make):
    """5 kat, yükleyene göre: görmediği görsellerin skorları"""
    f, g = folds(u, 0), folds(nu, 1)
    S, SN = np.zeros((len(y), len(ids))), np.zeros((len(N), len(ids)))
    for k in range(5):
        A = make(k, X[f != k], y[f != k], N[g != k])
        S[f == k], SN[g == k] = X[f == k] @ A.T, N[g == k] @ A.T
    return S, SN


def summary(S, y):
    o = np.argsort(-S, 1)[:, :TOPK]
    o = np.where(np.take_along_axis(S, o, 1) >= TH, o, -1)
    return o[:, 0] == y, (o == y[:, None]).any(1)


if MODE == 'cv':
    n, X, y, u = data('train')
    nn, N, _, nu = data('neg-train')
    m = ~WORLD[y]
    X, y, u = X[m], y[m], u[m]
    base = (ranks(N, T[~WORLD])[1] >= TH).sum()
    res = []
    for tau in (50, 100, 200):
        for lam in (0.003, 0.01, 0.03, 0.1, 0.3):
            for negw in (0.1, 0.3):
                S, SN = cross(X, y, u, N, nu, lambda k, X, y, N: fit(X, y, N, lam, tau, negw))
                a, b = summary(S, y)
                res.append((float(b.mean() + a.mean() / 2), tau, lam, negw, float(a.mean()), float(b.mean()), int((SN.max(1) >= TH).sum())))
    for q in sorted(res, reverse=True)[:12]:
        print('tau %d lam %.3f neg %.1f  ilk1 %.3f ilk4 %.3f  yanlış öneri %d' % q[1:])
    best = max([q for q in res if q[-1] <= base] or res)
    json.dump(dict(tau=best[1], lam=best[2], negw=best[3]), open(os.path.join(W, 'best.json'), 'w'))
    print('seçilen', best[1:4])

if MODE == 'cv-dunya':
    h = J(os.path.join(W, 'best.json'))
    n, X, y, u = data('train')
    nn, N, _, nu = data('neg-train')
    first = {}

    def stage1(k, X, y, N):
        if k not in first:
            first[k] = fit(X, y, N, h['lam'], h['tau'], h['negw'])
        return first[k]

    def show(name, S, SN):
        a, b = summary(S, y)
        print(f'{name:34s}', ' | '.join(f'{k} {a[GRP[y] == k].mean():.1%} {b[GRP[y] == k].mean():.1%}' for k in GROUPS), ' yanlış öneri', (SN.max(1) >= TH).sum(), '/', len(N), flush=True)

    show('dünya mutfağı yok', *cross(X, y, u, N, nu, stage1))
    for tau, lam in ((h['tau'], h['lam']), (200, 0.01)):
        S, SN = cross(X, y, u, N, nu, lambda k, X, y, N: fit(X, y, N, lam, tau, h['negw'], stage1(k, X, y, N), WORLD))
        for c in (1, 0.95, 0.9, 0.85):
            k = np.where(WORLD, c, 1)
            show(f'dünya tau {tau} lam {lam} çarpan {c}', S * k, SN * k)

if MODE == 'cv-yeni':
    # Yeni yemekler eskilerle birlikte mi, eskiler sabitken mi öğrenilsin; skor çarpanları ne olsun?
    h = J(os.path.join(W, 'best.json'))
    n, X, y, u = data('train')
    nn, N, _, nu = data('neg-train')
    memo = {}
    F = lambda X, y, N, *a: fit(X, y, N, h['lam'], h['tau'], h['negw'], *a)

    def once(ad, k, f):
        if (ad, k) not in memo:
            memo[ad, k] = f()
        return memo[ad, k]

    old = lambda k, X, y, N: once('eski', k, lambda: F(X, y, N))
    ways = {
        'yeni yemek yok': lambda k, X, y, N: F(X, y, N, old(k, X, y, N), WORLD),
        'yeni: yalnız metin': lambda k, X, y, N: np.where(NEW[:, None], T, F(X, y, N, old(k, X, y, N), WORLD)),
        'hepsi birlikte, sonra dünya': lambda k, X, y, N: F(X, y, N, F(X, y, N, None, ~WORLD), WORLD),
        'eski → yeni → dünya': lambda k, X, y, N: F(X, y, N, F(X, y, N, old(k, X, y, N), NEW), WORLD),
        'eski → yeni ve dünya': lambda k, X, y, N: F(X, y, N, old(k, X, y, N), WORLD | NEW),
    }
    G = (('eski TR', (GRP == 'TR') & ~NEW), ('ABD', GRP == 'ABD'), ('yeni TR', NEW), ('DÜNYA', WORLD))
    for ad, make in ways.items():
        S, SN = cross(X, y, u, N, nu, make)
        for c in ((1,) if 'yok' in ad else (1, 0.95, 0.9)):
            q = np.where(WORLD, PRIOR, np.where(NEW, c, 1))
            a, b = summary(S * q, y)
            print(f'{ad:30s} x{c:<5}', ' | '.join(f'{g} {a[m[y]].mean():.1%} {b[m[y]].mean():.1%}' for g, m in G), ' yanlış öneri', ((SN * q).max(1) >= TH).sum(), '/', len(N), flush=True)

if MODE == 'cv-esik':
    # Uygulamadaki "tanınamadı" eşiği (MIN_SCORE): görmediği eğitim fotoğraflarının en çok %0,5'ini kaybettiren en yüksek değer
    h = J(os.path.join(W, 'best.json'))
    n, X, y, u = data('train')
    nn, N, _, nu = data('neg-train')
    F = lambda X, y, N, *a: fit(X, y, N, h['lam'], h['tau'], h['negw'], *a)
    S, SN = cross(X, y, u, N, nu, lambda k, X, y, N: F(X, y, N, F(X, y, N, F(X, y, N), NEW), WORLD))
    q = np.where(WORLD, PRIOR, np.where(NEW, PRIOR_NEW, 1))
    m, mn = (S * q).max(1), (SN * q).max(1)
    for t in np.arange(.04, .101, .005):
        print(f'eşik {t:.3f}  yemekte tanınamadı {(m < t).sum()}/{len(m)} ({(m < t).mean():.2%})  yemek olmayanda öneri {(mn >= t).sum()}/{len(mn)}')

if MODE == 'final':
    h = J(os.path.join(W, 'best.json'))
    n, X, y, u = data('train'); nn, N, _, _ = data('neg-train')
    A = fit(X, y, N, h['lam'], h['tau'], h['negw'])
    A = fit(X, y, N, h['lam'], h['tau'], h['negw'], A, NEW)
    A = fit(X, y, N, h['lam'], h['tau'], h['negw'], A, WORLD)
    A[WORLD] *= PRIOR
    A[NEW] *= PRIOR_NEW
    A = A.astype('<f2')
    out = {**{k: lab[k] for k in ('model', 'revision', 'dim') if k in lab}, 'kind': 'head', 'encoding': 'f16', 'prompts': 'scripts/ml/head-train.py',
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
        B, C = line('yalnız metin', X, y, T), line('kendi başlığımız', X, y, A)
        if (~WORLD[y]).any():
            line('  dünya mutfağı kapalıyken', X, y, np.where(WORLD[:, None], 0, A))
        for t, b, c in (('ilk 1', B[0], C[0]), ('ilk 4', B[1], C[1])):
            for g, m in (('toplam', np.ones(len(y), bool)), *((k, GRP[y] == k) for k in GROUPS)):
                if not m.any():
                    continue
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
        print(nme, 'öneri çıkan: metin', (ranks(Z, T)[1] >= TH).sum(), ' başlık', (ranks(Z, A)[1] >= TH).sum(), '/', len(Z))
    for nme, Z, yy in (('eski set', X[i], None), ('yeni set', HX, None)):
        print(nme, 'yemekte "tanınamadı": metin', (ranks(Z, T)[1] < TH).sum(), ' başlık', (ranks(Z, A)[1] < TH).sum(), '/', len(Z))
