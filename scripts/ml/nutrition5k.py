# -*- coding: utf-8 -*-
# Fotoğraftan gram ve kalori tahmini gerçek veriyle işe yarıyor mu? Nutrition5k üzerinde ölçüm.
# Sonuç ve yorum: docs/nutrition5k.md
#
# Kurulum (depo dışında bir çalışma klasöründe; <W> o klasör):
#   python -m venv <W>/venv
#   <W>/venv/Scripts/python -m pip install torch transformers==4.48.0 scikit-learn opencv-python scipy numpy pillow
# Çalıştırma (sırayla; her adım yarıda kalırsa yeniden çalıştırılabilir):
#   <W>/venv/Scripts/python scripts/ml/nutrition5k.py indir   --veri <W>/data            (~700 MB, 181 GB'lık arşiv DEĞİL)
#   <W>/venv/Scripts/python scripts/ml/nutrition5k.py ozellik --veri <W>/data --hf <W>/hf (CUDA ile ~15 dk, ~1,5 GB GPU)
#   <W>/venv/Scripts/python scripts/ml/nutrition5k.py olc     --veri <W>/data            (yalnız işlemci, ~10 dk)
#   <W>/venv/Scripts/python scripts/ml/nutrition5k.py kiyas   --veri <W>/data            (yöntemler arası eşli farklar)
#
# Veri: Nutrition5k, Google Research, CC BY 4.0. Görseller depoya GİRMEZ.
# Modeller: SigLIP base, Depth Anything V2 Small, CLIPSeg (üçü de Apache-2.0).
import argparse
import csv
import json
import os
import random
import sys
import time
import urllib.error
import urllib.request
import warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

KOK = 'https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset/'
META = ['metadata/dish_metadata_cafe1.csv', 'metadata/dish_metadata_cafe2.csv',
        'dish_ids/splits/depth_train_ids.txt', 'dish_ids/splits/depth_test_ids.txt']
MODELLER = {
    'siglip': ('google/siglip-base-patch16-224', '7fd15f0689c79d79e38b1c2e2e2370a7bf2761ed'),
    'derinlik': ('depth-anything/Depth-Anything-V2-Small-hf', '5426e4f0f36572d16453bbda7a8389317b1bef99'),
    'maske': ('CIDAS/clipseg-rd64-refined', '999e0328d9e10b484360c477313983f9afdd7050'),
}
# Makaleden (Thames ve ark. 2021): kamera–düzlem uzaklığı ve o uzaklıkta bir pikselin alanı
KAMERA_CM, PIKSEL_CM2 = 35.9, 5.957e-3
ZOOM = (0.7, 1.4)          # bilinmeyen uzaklık benzetimi: log-düzgün dağılım
EGITIM_ZOOM, TEST_ZOOM = 4, 5  # tabak başına rastgele yakınlaştırma sayısı
GRI = 128                  # silinen arka planın rengi
AZAMI_GRAM = 1500          # üstü etiket hatası sayılır (örnekte tek kayıt: 3051 g)
W, H = 640, 480


# ---------- veri ----------

def getir(yol, hedef):
    if hedef.exists() and hedef.stat().st_size > 0:
        return True
    hedef.parent.mkdir(parents=True, exist_ok=True)
    for deneme in range(4):
        try:
            with urllib.request.urlopen(KOK + yol, timeout=60) as r:
                veri = r.read()
            gecici = hedef.with_suffix(hedef.suffix + '.tmp')
            gecici.write_bytes(veri)
            gecici.replace(hedef)
            return True
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return False
        except OSError:
            pass
        time.sleep(1 + deneme * 2)
    return False


def meta_oku(veri):
    kayit = {}
    for y in META[:2]:
        with open(veri / 'meta' / Path(y).name, encoding='utf-8') as f:
            for r in csv.reader(f):
                malz = [(r[i], r[i + 1], float(r[i + 2]), float(r[i + 3])) for i in range(6, len(r) - 6, 7)]
                kayit[r[0]] = dict(kcal=float(r[1]), g=float(r[2]), malz=malz)
    return kayit


def bolum_idleri(veri, bolum):
    return [s.strip() for s in open(veri / 'meta' / f'depth_{bolum}_ids.txt') if s.strip()]


def grupla(kayit, idler, pencere=900, oran=0.5):
    """Aynı tabağın ardışık taramalarını birleştirir: 15 dk içinde, hafif olanın kütlesinin en az yarısı
    birebir aynı (malzeme, gram) çiftlerinden oluşuyorsa aynı gruptur."""
    an = lambda d: int(d.split('_')[1])
    ust = {d: d for d in idler}

    def kok(x):
        while ust[x] != x:
            ust[x] = ust[ust[x]]
            x = ust[x]
        return x

    sirali = sorted(idler, key=an)
    malz = {d: {(m[0], round(m[2], 1)): m[2] for m in kayit[d]['malz']} for d in idler}
    for i, d in enumerate(sirali):
        for e in reversed(sirali[:i]):
            if an(d) - an(e) > pencere:
                break
            ortak = sum(malz[d][q] for q in malz[d].keys() & malz[e].keys())
            if ortak >= oran * min(kayit[d]['g'], kayit[e]['g']):
                ust[kok(d)] = kok(e)
    return {d: kok(d) for d in idler}


def indir(a):
    veri = Path(a.veri)
    for y in META:
        if not getir(y, veri / 'meta' / Path(y).name):
            sys.exit('indirilemedi: ' + y)
    kayit = meta_oku(veri)
    ornek, atlanan = {}, {}
    for bolum, adet in (('train', a.egitim), ('test', a.test)):
        idler = bolum_idleri(veri, bolum)
        random.Random(a.tohum).shuffle(idler)
        secilen, atla = [], []
        while len(secilen) < adet and idler:
            n = adet - len(secilen)
            parti, idler = idler[:n], idler[n:]
            uygun = []
            for d in parti:
                k = kayit.get(d)
                if not k or k['g'] <= 0 or k['kcal'] <= 0:
                    atla.append((d, 'kütle/kcal 0 veya kayıt yok'))
                else:
                    uygun.append(d)
            isler = [(d, f) for d in uygun for f in ('rgb.png', 'depth_raw.png')]
            with ThreadPoolExecutor(16) as h:
                sonuc = list(h.map(lambda t: getir(f'imagery/realsense_overhead/{t[0]}/{t[1]}',
                                                   veri / 'img' / t[0] / t[1]), isler))
            for i, d in enumerate(uygun):
                if sonuc[2 * i] and sonuc[2 * i + 1]:
                    secilen.append(d)
                else:
                    atla.append((d, 'dosya yok'))
        ornek[bolum], atlanan[bolum] = secilen, atla
        print(bolum, len(secilen), 'atlanan', atla, flush=True)
    json.dump(dict(tohum=a.tohum, ornek=ornek, atlanan=atlanan), open(veri / 'ornek.json', 'w'))


# ---------- görüntü özellikleri ----------

def yakinlastir(img, s, merkez, dolgu):
    """s>1: 1/s boyutunda pencere kesilip büyütülür (telefon yakın). s<1: görüntü küçülür, çevresi `dolgu`
    ile dolar (telefon uzak). Pencere yemeğin ortasına alınır, s>1 iken görüntü dışına taşmaz."""
    import cv2
    w, h = W / s, H / s
    if s >= 1:
        cx = min(max(merkez[0], w / 2), W - w / 2)
        cy = min(max(merkez[1], h / 2), H - h / 2)
    else:
        cx, cy = W / 2, H / 2
    M = np.array([[s, 0, W / 2 - s * cx], [0, s, H / 2 - s * cy]], np.float64)
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=dolgu)


def duzlem(deger, maske):
    """Yemek olmayan tabak piksellerine düzlem oturtur (iki tur, aykırıları atarak). Yetersizse None."""
    ys, xs = np.nonzero(maske)
    if len(ys) < 500:
        return None
    ys, xs = ys[::max(len(ys) // 8000, 1)], xs[::max(len(xs) // 8000, 1)]
    A = np.c_[xs, ys, np.ones(len(xs))].astype(np.float64)
    z = deger[ys, xs].astype(np.float64)
    tut = np.abs(z - np.median(z)) <= 3 * (np.median(np.abs(z - np.median(z))) * 1.48 + 1e-6)
    for _ in range(2):
        k, *_r = np.linalg.lstsq(A[tut], z[tut], rcond=None)
        art = z - A @ k
        tut = np.abs(art) <= 3 * (np.median(np.abs(art)) * 1.48 + 1e-6)
    yy, xx = np.mgrid[0:H, 0:W]
    return k[0] * xx + k[1] * yy + k[2]


def maskeler(p_yemek, p_tabak):
    import cv2
    y = (p_yemek > 0.4).astype(np.uint8)
    n, et, ist, _ = cv2.connectedComponentsWithStats(y)
    if n > 1:  # en büyük parçanın %10'undan küçük lekeler atılır
        alan = ist[1:, cv2.CC_STAT_AREA]
        y = np.isin(et, 1 + np.nonzero(alan >= 0.1 * alan.max())[0])
    y = y.astype(bool)
    bos_tabak = (p_tabak > 0.5) & (p_yemek < 0.2)
    # Tabak: tabak + yemek bölgesinin en büyük parçasının dışbükey zarfı
    birlik = ((p_tabak > 0.4) | y).astype(np.uint8)
    kont, _ = cv2.findContours(birlik, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    zarf = np.zeros((H, W), np.uint8)
    if kont:
        cv2.fillConvexPoly(zarf, cv2.convexHull(max(kont, key=cv2.contourArea)), 1)
    return y, bos_tabak, zarf


def geometri(p_yemek, p_tabak, D):
    """Yalnız RGB'den: alan, tabak alanı, tahmini derinlikten hacim benzeri ölçüler."""
    y, bos, tabak = maskeler(p_yemek, p_tabak)
    alan, yumusak = y.sum() / 1e4, p_yemek[p_yemek > 0.1].sum() / 1e4
    tabak = max(tabak.sum() / 1e4, 0.5)
    P = duzlem(D, bos)
    if P is None:
        P = np.full((H, W), np.percentile(D[y], 5) if y.any() else np.median(D))
    h = np.clip(D - P, 0, None)[y] if y.any() else np.zeros(1)
    d0 = max(float(np.median(P[y])) if y.any() else float(np.median(D)), 1e-3)
    hac = h.sum() / 1e4
    return [alan, yumusak, tabak, alan / tabak, hac, hac / d0, hac / d0 / tabak, h.mean(), h.mean() / d0,
            np.percentile(h, 90), np.percentile(h, 90) / d0, d0]


def olculen(depth_raw, p_yemek, p_tabak):
    """RealSense derinliğinden cm² ve cm³. Birim: 10.000 = 1 m. 0 ve 4000 geçersizdir, en yakın geçerliyle dolar."""
    from scipy.ndimage import distance_transform_edt
    y, bos, _ = maskeler(p_yemek, p_tabak)
    gecerli = (depth_raw > 1500) & (depth_raw < 4000)
    z = depth_raw.astype(np.float64) / 100  # cm
    if gecerli.any():
        ix = distance_transform_edt(~gecerli, return_distances=False, return_indices=True)
        z = z[ix[0], ix[1]]
    P = duzlem(z, bos & gecerli)
    if P is None:
        P = np.full((H, W), KAMERA_CM)
    if not y.any():
        return [0.0] * 6
    a = PIKSEL_CM2 * (z[y] / KAMERA_CM) ** 2
    h_sabit, h_yerel = np.clip(KAMERA_CM - z[y], 0, None), np.clip(P[y] - z[y], 0, None)
    return [a.sum(), (h_sabit * a).sum(), (h_yerel * a).sum(), h_yerel.mean(), np.percentile(h_yerel, 90),
            float((~gecerli)[y].mean())]


class Modeller:
    def __init__(self, hf):
        if hf:
            os.environ['HF_HOME'] = hf
        import torch
        from transformers import AutoTokenizer, CLIPSegForImageSegmentation, DepthAnythingForDepthEstimation, SiglipVisionModel
        self.t = torch
        self.d = 'cuda' if torch.cuda.is_available() else 'cpu'
        tip = torch.float16 if self.d == 'cuda' else torch.float32
        yukle = lambda S, ad: S.from_pretrained(MODELLER[ad][0], revision=MODELLER[ad][1], torch_dtype=tip).to(self.d).eval()
        self.siglip, self.da, self.cs = yukle(SiglipVisionModel, 'siglip'), yukle(DepthAnythingForDepthEstimation, 'derinlik'), yukle(CLIPSegForImageSegmentation, 'maske')
        tk = AutoTokenizer.from_pretrained(MODELLER['maske'][0], revision=MODELLER['maske'][1])
        self.metin = tk(['food', 'a white plate'], return_tensors='pt', padding=True).to(self.d)
        self.tip = tip

    def hazirla(self, x, boy, ort, std):
        F = self.t.nn.functional
        x = F.interpolate(x, size=boy, mode='bicubic', align_corners=False, antialias=True).clamp(0, 1)
        o, s = (self.t.tensor(v, device=self.d).view(1, 3, 1, 1) for v in (ort, std))
        return ((x - o) / s).to(self.tip)

    def __call__(self, goruntuler, yalniz_maske=False):
        t = self.t
        IM = ([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
        with t.inference_mode():
            x = t.from_numpy(np.stack(goruntuler)).to(self.d).permute(0, 3, 1, 2).float() / 255
            n = len(x)
            p = self.hazirla(x, (352, 352), *IM).repeat_interleave(2, 0)
            m = self.cs(pixel_values=p, input_ids=self.metin.input_ids.repeat(n, 1), attention_mask=self.metin.attention_mask.repeat(n, 1)).logits
            m = t.nn.functional.interpolate(m.float().sigmoid().view(n, 2, 352, 352), size=(H, W), mode='bilinear').cpu().numpy()
            # Yemek haritası kendi tepe değerine bölünür: küçük porsiyonlarda yer doğru, mutlak olasılık düşük (eğitimde %7 boş maske)
            m[:, 0] /= np.maximum(m[:, 0].max((1, 2), keepdims=True), 1e-3)
            if yalniz_maske:
                return m
            D = self.da(pixel_values=self.hazirla(x, (518, 686), *IM)).predicted_depth.float()
            D = t.nn.functional.interpolate(D[:, None], size=(H, W), mode='bilinear')[:, 0].cpu().numpy()
            # Uygulamadaki gibi: bütün kare 224×224'e sıkıştırılır, (x-0.5)/0.5
            e = self.siglip(pixel_values=self.hazirla(x, (224, 224), [0.5] * 3, [0.5] * 3)).pooler_output.float().cpu().numpy()
        return m, D, e


def gorunumler(kz):
    """Görünüm sıraları: (özgün, tabaklı s=1, tabaklı yakınlaştırmalar, tabaksız s=1, tabaksız yakınlaştırmalar)."""
    return [0], [1], list(range(2, kz + 2)), [kz + 2], list(range(kz + 3, 2 * kz + 3))


def ozellik(a):
    import cv2
    veri = Path(a.veri)
    ornek = json.load(open(veri / 'ornek.json'))['ornek']
    M, havuz = Modeller(a.hf), ThreadPoolExecutor(6)
    for bolum, kz in (('train', EGITIM_ZOOM), ('test', TEST_ZOOM)):
        cikti = veri / f'ozellik_{bolum}.npz'
        if cikti.exists():
            print(bolum, 'hazır')
            continue
        rng = np.random.default_rng([a.tohum, len(bolum)])
        idler, t0 = ornek[bolum], time.time()
        geo, emb, zoomlar, olc, disarida = [], [], [], [], []
        for i in range(0, len(idler), 4):
            parti = idler[i:i + 4]
            rgb = [cv2.imread(str(veri / 'img' / d / 'rgb.png'))[:, :, ::-1] for d in parti]
            m0 = M(rgb, yalniz_maske=True)
            gor, z = [], []
            for r, m, d in zip(rgb, m0, parti):
                y, _, zarf = maskeler(*m)
                ys, xs = np.nonzero(y)
                mrk = ((xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2) if len(xs) else (W / 2, H / 2)
                # Görünümler (bkz. gorunumler): özgün kare; tabağın dışı düz gri + rastgele yakınlaştırılmışları;
                # yemeğin dışı düz gri + aynı yakınlaştırmalar. Düzeneğin çerçevesi ölçeği ele verdiği için
                # bilinmeyen ölçek deneyinde silinir; veri setinde birkaç tabak türü olduğundan tabak da cetvel
                # görevi görür, bu yüzden tabağın silindiği hâl ayrıca ölçülür.
                gri = []
                for mk in (zarf, y.astype(np.uint8)):
                    q = r.copy()
                    q[cv2.dilate(mk, np.ones((11, 11), np.uint8)) == 0] = GRI
                    gri.append(q)
                zz = [1.0] + list(np.exp(rng.uniform(np.log(ZOOM[0]), np.log(ZOOM[1]), kz)))
                ss = [1.0] + zz + zz
                gor += [np.ascontiguousarray(r)] + [yakinlastir(q, s, mrk, (GRI,) * 3) for q in gri for s in zz]
                z.append(ss)
                bek = [max(y.sum() * s * s, 1) for s in ss]
                kal = [y.sum()] + [min((yakinlastir(y.astype(np.float32), s, mrk, 0) > 0.5).sum(), b) for s, b in zip(ss[1:], bek[1:])]
                disarida.append([1 - k / b if s >= 1 else 0 for k, b, s in zip(kal, bek, ss)])
                olc.append(olculen(cv2.imread(str(veri / 'img' / d / 'depth_raw.png'), cv2.IMREAD_UNCHANGED), *m))
            g, e = [], []
            for j in range(0, len(gor), 12):
                m, D, v = M(gor[j:j + 12])
                g += list(havuz.map(lambda q: geometri(q[0][0], q[0][1], q[1]), zip(m, D)))
                e.append(v)
            geo.append(np.array(g).reshape(len(parti), 2 * kz + 3, -1))
            emb.append(np.concatenate(e).reshape(len(parti), 2 * kz + 3, -1))
            zoomlar += z
            if (i // 4) % 25 == 0:
                print(bolum, i, round(time.time() - t0), 'sn', flush=True)
        np.savez(cikti, id=np.array(idler), geo=np.concatenate(geo), emb=np.concatenate(emb).astype(np.float32),
                 zoom=np.array(zoomlar), olc=np.array(olc), disarida=np.array(disarida))
    if M.d == 'cuda':
        print('en çok GPU belleği', round(M.t.cuda.max_memory_allocated() / 1e9, 2), 'GB')


# ---------- regresyon ve ölçüm ----------

DONUSUM = {'ham': (lambda y: y, lambda t: t), 'karekok': (np.sqrt, np.square), 'log': (np.log1p, np.expm1)}
ALAN, TABAK, DERINLIK = [0, 1], [0, 1, 2, 3], list(range(12))


def tahmin_et(aday, bloklar, y, yeni):
    """bloklar/yeni: aynı sırada öznitelik blokları. Ölçekleme yalnız eğitim satırlarından öğrenilir."""
    from sklearn.ensemble import HistGradientBoostingRegressor
    from sklearn.linear_model import Ridge
    from sklearn.metrics.pairwise import rbf_kernel
    from sklearn.neural_network import MLPRegressor
    from sklearn.svm import SVR
    warnings.filterwarnings('ignore', message='.*Maximum iterations.*')  # MLP bilerek 60 turda durur
    tur, ayar, don, agirlik = aday
    X, Z = [], []
    for b, z, w in zip(bloklar, yeni, agirlik):
        o, s = b.mean(0), b.std(0) + 1e-6
        X.append((b - o) / s * w / np.sqrt(b.shape[1]))
        Z.append((z - o) / s * w / np.sqrt(b.shape[1]))
    X, Z = np.hstack(X), np.hstack(Z)
    ileri, geri = DONUSUM[don]
    t = ileri(y)
    to, ts = t.mean(), t.std()
    t = (t - to) / ts
    if tur == 'ridge':
        m = Ridge(alpha=ayar)
    elif tur == 'svr':  # RBF çekirdeği önceden hesaplanır: aynı sonuç, 768 boyutta çok daha hızlı
        m = SVR(kernel='precomputed', C=ayar[0], epsilon=0.1, cache_size=500)
        X, Z = rbf_kernel(X, gamma=ayar[1]), rbf_kernel(Z, X, gamma=ayar[1])
    elif tur == 'agac':
        m = HistGradientBoostingRegressor(loss='absolute_error', max_leaf_nodes=ayar, learning_rate=0.05,
                                          max_iter=150, min_samples_leaf=20, random_state=0)
    else:
        X, Z = X * np.sqrt(X.shape[1]), Z * np.sqrt(X.shape[1])
        m = MLPRegressor(hidden_layer_sizes=(64,), alpha=ayar, max_iter=60, learning_rate_init=1e-3, random_state=0)
    m.fit(X, t)
    alt, ust = t.min() * ts + to, t.max() * ts + to  # eğitimde görülen aralığın dışına taşma
    return np.maximum(geri(np.clip(m.predict(Z) * ts + to, alt, ust)), 0)


def adaylar(kucuk, blok):
    c = []
    if blok == 1:
        c += [('ridge', x, d, (1,)) for x in (.03, .3, 3, 30) for d in DONUSUM]
        c += [('svr', (C, g), d, (1,)) for C in (1, 3, 10) for g in (.3, 1, 3) for d in ('log', 'karekok')]
        c += [('agac', n, d, (1,)) for n in (7, 15) for d in ('ham', 'log')] if kucuk else [('mlp', x, 'log', (1,)) for x in (1, 10)]
    else:
        for w in (.5, 1, 2):
            c += [('ridge', x, d, (1, w)) for x in (.3, 3) for d in ('log', 'karekok')]
            c += [('svr', (C, g), d, (1, w)) for C in (3, 10) for g in (.3, 1) for d in ('log',)]
    return c


def olc(a):
    from joblib import Parallel, delayed
    from sklearn.model_selection import GroupKFold
    veri = Path(a.veri)
    kayit = meta_oku(veri)
    V = {b: dict(np.load(veri / f'ozellik_{b}.npz')) for b in ('train', 'test')}
    # Bölünme sızıntısı: resmi bölünmede bazı tabakların taramaları hem eğitimde hem testte. Eğitimden çıkarılır.
    grup = grupla(kayit, [d for b in ('train', 'test') for d in bolum_idleri(veri, b) if kayit[d]['g'] > 0])
    test_grup = {grup[d] for d in V['test']['id']}
    sizinti = np.array([grup[d] in test_grup for d in V['train']['id']])
    agir = np.array([kayit[d]['g'] > AZAMI_GRAM for d in V['train']['id']])
    tut = ~sizinti & ~agir
    V['train'] = {k: v[tut] for k, v in V['train'].items()}
    for b in V.values():
        b['g'] = np.array([kayit[d]['g'] for d in b['id']])
        b['kcal'] = np.array([kayit[d]['kcal'] for d in b['id']])
        b['yog'] = b['kcal'] / b['g']
        b['grup'] = np.unique([grup[d] for d in b['id']], return_inverse=True)[1]
    E, T = V['train'], V['test']
    n, nt = len(E['id']), len(T['id'])
    bilgi = dict(egitim=n, test=nt, sizinti=int(sizinti.sum()), agir=int(agir.sum()), egitim_grup=int(E['grup'].max() + 1),
                 test_grup=int(T['grup'].max() + 1), ort_g=float(T['g'].mean()), ort_kcal=float(T['kcal'].mean()),
                 tasan=float((T['disarida'][:, gorunumler(TEST_ZOOM)[2]] > .05).mean()),
                 zoom=[float(T['zoom'][:, 2:].min()), float(T['zoom'][:, 2:].max())])
    print(bilgi, flush=True)

    # --- hatalar ve güven aralıkları (tabak gruplarını yeniden örnekleyerek) ---
    rng = np.random.default_rng(a.tohum)
    ng = T['grup'].max() + 1
    cek = np.stack([np.bincount(rng.integers(0, ng, ng), minlength=ng) for _ in range(10000)]).astype(np.float64)
    say = np.bincount(T['grup'])

    def aralik(e):
        s = np.bincount(T['grup'], weights=e)
        o = (cek @ s) / (cek @ say)
        return [float(x) for x in np.percentile(o, [2.5, 97.5])]

    def olcut(p, y, taban=None):
        p = np.asarray(p).reshape(nt, -1)
        h = np.abs(p - y[:, None])
        e, yz = h.mean(1), h / y[:, None]
        r = dict(mae=float(e.mean()), ga=aralik(e), yuzde=float(100 * e.mean() / y.mean()), medyan_yuzde=float(100 * np.median(yz)),
                 pay20=float(100 * (yz <= .2).mean()), hata=e)
        if taban is not None:
            r['azalma'] = float(100 * (1 - e.mean() / taban.mean()))
            r['fark_ga'] = aralik(e - taban)
        return r

    # --- karşılaştırma tabanları ---
    sonuc = {}
    tab = {'g': np.median(E['g']), 'kcal': np.median(E['kcal'])}
    for ad, f in (('Taban: hep ortalama', np.mean), ('Taban: hep ortanca (eşik buna göre)', np.median)):
        sonuc[ad] = {k: {'g': olcut(np.full(nt, f(E['g'])), T['g']), 'kcal': olcut(np.full(nt, f(E['kcal'])), T['kcal']),
                         'kcal_tur': olcut(f(E['g']) * T['yog'], T['kcal'])} for k in ('sabit', 'saf', 'bilinmeyen', 'tabaksiz')}
    ana = sonuc['Taban: hep ortanca (eşik buna göre)']['sabit']
    th = {k: ana[k]['hata'] for k in ('g', 'kcal', 'kcal_tur')}
    # Uygulamanın bugünkü hâline benzer: yiyecekler doğru seçilmiş, her biri kendi tipik (ortanca) gramıyla
    gram = {}
    for d in E['id']:
        for m in kayit[d]['malz']:
            gram.setdefault(m[0], []).append(m[2])
    genel = np.median(np.concatenate([np.array(v) for v in gram.values()]))
    tg, tk = [], []
    for d in T['id']:
        q = [(np.median(gram[m[0]]) if m[0] in gram else genel, m[3] / m[2] if m[2] > 0 else 0) for m in kayit[d]['malz']]
        tg.append(sum(x for x, _ in q))
        tk.append(sum(x * y for x, y in q))
    r = {'g': olcut(tg, T['g'], th['g']), 'kcal': olcut(tk, T['kcal'], th['kcal'])}
    r['kcal_tur'] = r['kcal']
    sonuc['Tipik porsiyon, her yiyeceğe ayrı (yiyecekler doğru seçilmiş)'] = {k: r for k in ('sabit', 'saf', 'bilinmeyen', 'tabaksiz')}

    # --- yöntemler ---
    ek = lambda X: np.concatenate([X, np.log(np.maximum(X, 0) + 1e-3)], -1)
    geo = {b: V[b]['geo'].astype(np.float64) for b in V}
    olcu = {b: np.repeat(V[b]['olc'][:, None, :5], geo[b].shape[1], 1).astype(np.float64) for b in V}
    emb = {b: V[b]['emb'].astype(np.float64) for b in V}
    emb = {b: x / np.linalg.norm(x, axis=-1, keepdims=True) for b, x in emb.items()}
    blk = {
        '2. Yemek alanı': [{b: ek(geo[b][..., ALAN]) for b in V}],
        '2b. Yemek alanı + tabak cetvel': [{b: ek(geo[b][..., TABAK]) for b in V}],
        '3. Alan + ölçülen derinlik (RealSense)': [{b: ek(olcu[b]) for b in V}],
        '4. Alan + tahmini derinlik (Depth Anything V2 S)': [{b: ek(geo[b][..., DERINLIK]) for b in V}],
        '5. SigLIP gömmesi': [emb],
        '6. SigLIP + tahmini derinlik': [emb, {b: ek(geo[b][..., DERINLIK]) for b in V}],
        '7. SigLIP + ölçülen derinlik (yalnız laboratuvar)': [emb, {b: ek(olcu[b]) for b in V}],
    }
    kat = list(GroupKFold(5).split(np.zeros(n), groups=E['grup']))
    duz = lambda X, ix, g: X[ix][:, g].reshape(len(ix) * len(g), -1)
    # Koşul: (eğitim görünümleri, çapraz doğrulamada ölçülen görünümler, test görünümleri)
    (e0, e1, ez, f1, fz), (_, _, tz, _, uz) = gorunumler(EGITIM_ZOOM), gorunumler(TEST_ZOOM)
    KOSUL = {'sabit': (e0, e0, e0), 'saf': (e1, e1, tz), 'bilinmeyen': (e1 + ez, ez, tz), 'tabaksiz': (f1 + fz, fz, uz)}
    # Sıkı denetim: aynı gün çekilenler (aynı mutfak, aynı yemek) eğitimden çıkarılarak yeniden tahmin
    gun = {b: np.array([int(d.split('_')[1]) // 86400 for d in V[b]['id']]) for b in V}
    gun_kat = [(~np.isin(gun['train'], k), np.isin(gun['test'], k)) for k in np.array_split(rng.permutation(np.unique(gun['test'])), 5)]
    oof_kayit = {}
    with Parallel(n_jobs=a.is_sayisi) as par:
        for ad, B in blk.items():
            sonuc[ad] = {}
            for kosul in ('sabit',) if 'ölçülen' in ad else KOSUL:  # ölçülen derinlikte ölçek zaten bilinir
                eg, dg, tg_ = KOSUL[kosul]
                hedefler = ('g', 'kcal') + (('yog',) if ad.startswith('5') else ())
                for hd in hedefler:
                    t0 = time.time()
                    C = adaylar(len(B) == 1 and B[0]['train'].shape[-1] < 100, len(B))
                    y = E[hd]
                    out = par(delayed(tahmin_et)(c, [duz(b['train'], i, eg) for b in B], np.repeat(y[i], len(eg)),
                                                 [duz(b['train'], j, dg) for b in B]) for c in C for i, j in kat)
                    oof = np.zeros((len(C), n, len(dg)))
                    for q, o in enumerate(out):
                        j = kat[q % 5][1]
                        oof[q // 5, j] = o.reshape(len(j), len(dg))
                    skor = np.abs(oof - y[None, :, None]).mean((1, 2))
                    en = int(skor.argmin())
                    isler = [(np.arange(n), np.arange(nt))] + [(np.nonzero(i)[0], np.nonzero(j)[0]) for i, j in gun_kat]
                    son = par(delayed(tahmin_et)(C[en], [duz(b['train'], i, eg) for b in B], np.repeat(y[i], len(eg)),
                                                 [duz(b['test'], j, tg_) for b in B]) for i, j in isler)
                    p, pg = son[0].reshape(nt, -1), np.zeros((nt, len(tg_)))
                    for (_, j), o in zip(isler[1:], son[1:]):
                        pg[j] = o.reshape(len(j), -1)
                    cv, secim = skor[en], str(C[en])
                    if ad.startswith('6'):  # ikinci seçenek: 4 ve 5'in tahminlerini geometrik ortalama ile birleştir
                        o4, p4, g4 = oof_kayit['4', kosul, hd]
                        o5, p5, g5 = oof_kayit['5', kosul, hd]
                        kar = lambda u, v, w: np.exp(w * np.log(u + 1) + (1 - w) * np.log(v + 1)) - 1
                        ws = np.linspace(0, 1, 11)
                        sk = [np.abs(kar(o4, o5, w) - y[:, None]).mean() for w in ws]
                        if min(sk) < cv:
                            w = ws[int(np.argmin(sk))]
                            p, pg, cv, secim = kar(p4, p5, w), kar(g4, g5, w), min(sk), f'karışım, derinlik payı {w:.1f}'
                    oof_kayit[ad[0], kosul, hd] = (oof[en], p, pg)
                    r = sonuc[ad].setdefault(kosul, {})
                    if hd == 'yog':
                        r['kcal_gram'] = olcut(p * T['g'][:, None], T['kcal'], olcut(np.median(E['yog']) * T['g'], T['kcal'])['hata'])
                    else:
                        r[hd] = olcut(p, T[hd], th[hd])
                        r[hd + '_gun'] = olcut(pg, T[hd], th[hd])
                    if hd == 'g':
                        r['kcal_tur'] = olcut(p * T['yog'][:, None], T['kcal'], th['kcal_tur'])
                    print(f'{ad[:34]:34} {kosul:10} {hd:4} CV {cv:7.2f}  {secim}  {time.time() - t0:.0f} sn', flush=True)
    sonuc['Gram bilinseydi: ortanca kcal/g'] = {'sabit': {'kcal_gram': olcut(np.median(E['yog']) * T['g'], T['kcal'])}}

    # --- çıktı ---
    for kosul, bas in (('sabit', 'SABİT ÖLÇEK'), ('saf', 'BİLİNMEYEN ÖLÇEK, sabit ölçekle eğitilmiş'), ('bilinmeyen', 'BİLİNMEYEN ÖLÇEK, rastgele ölçekle eğitilmiş'),
                       ('tabaksiz', 'BİLİNMEYEN ÖLÇEK, tabak da silinmiş')):
        for olcu_ad, birim in (('g', 'g'), ('kcal', 'kcal'), ('g_gun', 'g, aynı gün eğitimde yok'), ('kcal_gun', 'kcal, aynı gün eğitimde yok'), ('kcal_tur', 'kcal, tür biliniyor'), ('kcal_gram', 'kcal, gram biliniyor')):
            sat = [(ad, s[kosul][olcu_ad]) for ad, s in sonuc.items() if kosul in s and olcu_ad in s[kosul]]
            if not sat:
                continue
            print(f'\n### {bas} — {birim}\n| Yöntem | MAE (%95 GA) | Ort. % | Medyan % | ±%20 içinde | Tabana göre azalma (fark %95 GA) |\n|---|---|---|---|---|---|')
            for ad, r in sat:
                f = f"%{r['azalma']:.0f} ({r['fark_ga'][0]:.1f}; {r['fark_ga'][1]:.1f})" if 'azalma' in r else '–'
                print(f"| {ad} | {r['mae']:.1f} ({r['ga'][0]:.1f}–{r['ga'][1]:.1f}) | %{r['yuzde']:.0f} | %{r['medyan_yuzde']:.0f} | %{r['pay20']:.0f} | {f} |")
    json.dump(dict(bilgi=bilgi, sonuc=sonuc), open(veri / 'sonuc.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1,
              default=lambda o: o.tolist())


def kiyas(a):
    """sonuc.json'daki tabak başına hatalardan eşli farklar: a − b, %95 GA, b'ye göre değişim."""
    veri = Path(a.veri)
    kayit = meta_oku(veri)
    s = json.load(open(veri / 'sonuc.json', encoding='utf-8'))['sonuc']
    grup = grupla(kayit, [d for b in ('train', 'test') for d in bolum_idleri(veri, b) if kayit[d]['g'] > 0])
    G = np.unique([grup[d] for d in np.load(veri / 'ozellik_test.npz')['id']], return_inverse=True)[1]
    rng, ng = np.random.default_rng(1), G.max() + 1
    cek = np.stack([np.bincount(rng.integers(0, ng, ng), minlength=ng) for _ in range(10000)]).astype(np.float64)
    bul = lambda on: next(v for k, v in s.items() if k.startswith(on))

    def yaz(ad, x, y):
        e = np.array(x['hata']) - np.array(y['hata'])
        lo, hi = np.percentile((cek @ np.bincount(G, weights=e)) / (cek @ np.bincount(G)), [2.5, 97.5])
        print(f"{ad}: {e.mean():.1f} ({lo:.1f}; {hi:.1f}), %{100 * e.mean() / np.mean(y['hata']):.0f}")

    for o in ('g', 'kcal'):
        for k in ('bilinmeyen', 'tabaksiz'):
            for m in '456':
                yaz(f'{o:4} {k:10} {m} (aynı gün eğitimde yok) − yiyecek başına tipik', bul(m + '.')[k][o + '_gun'], bul('Tipik')[k][o])
            yaz(f'{o:4} {k:10} 6 − 5 (tahmini derinliğin katkısı)', bul('6.')[k][o], bul('5.')[k][o])
        yaz(f'{o:4} sabit      7 − 5 (ölçülen derinliğin katkısı)', bul('7.')['sabit'][o], bul('5.')['sabit'][o])


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('adim', choices=['indir', 'ozellik', 'olc', 'kiyas'])
    p.add_argument('--veri', required=True)
    p.add_argument('--hf', help='Hugging Face önbellek klasörü')
    p.add_argument('--egitim', type=int, default=900)
    p.add_argument('--test', type=int, default=250)
    p.add_argument('--tohum', type=int, default=20261225)
    p.add_argument('--is-sayisi', type=int, default=10)
    a = p.parse_args()
    {'indir': indir, 'ozellik': ozellik, 'olc': olc, 'kiyas': kiyas}[a.adim](a)
