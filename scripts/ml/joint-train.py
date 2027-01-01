"""Etiket vektörlerinin son eğitimi: Commons fotoğrafları + TurkishFoods-25 birlikte (public/models/tabak-labels-5.json içindeki `labels`).

Neden: ayrı eğitilen önceki sürüm (fit-candidate.py, tabak-labels-3) 21 yemeği iyileştirirken benzerlerini bozmuştu
(mercimek köftesi, kıymalı pide, imam bayıldı, künefe, su böreği ve dünya yemekleri). Burada iki veri aynı anda görülür, başlangıç
noktası tabak-labels-2'dir ve yalnız TurkishFoods-25'te fotoğrafı olan yemeklerin vektörü değişir. Zeytinyağlı enginar ile İzmir köfte
metin gömmesinden başlar. Veri kümesinin "börek" ve "kebap" sınıfları tek yemek değildir: doğru cevap olarak ilgili etiketlerin
herhangi biri kabul edilir, model hangisi olduğunu kendi seçer.

Girdiler depo dışındadır (fotoğraf ve gömmeler depoya girmez):
  --commons  head-embed.mjs çıktısı: train.bin(.json), neg-train.bin(.json), sınama için holdout / neg-test / eval-wasm
  --tf       turkish-foods.py çıktısından gömmeler: train.npz, eval.npz, test.npz (x: [n, 768], y: sınıf adı)
Kullanım:
  python scripts/ml/joint-train.py egit  --commons K --tf T [--cikti .vitest/etiketler.json]
      (uygulama dosyasında yakın plan vektörleri de var: ardından ETIKET=.vitest/etiketler.json ile ayir/yakin.py yaz)
  python scripts/ml/joint-train.py olc   --commons K --tf T --etiket A.json [B.json ...]     # sınama fotoğraflarında, eğitimsiz
"""
import argparse, base64, json, sys
from math import comb
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8')
R = Path(__file__).resolve().parents[2]
read = lambda p: json.loads(Path(p).read_text(encoding='utf8'))
vec = lambda l: np.frombuffer(base64.b64decode(l['emb']), '<f4')
TH = .04  # MIN_SCORE (src/lib/visionConfig.ts): "hiçbiri" seçeneğinin puanı
LAM, TAU, NEG = .03, 200, .1  # eğitim bölümünde yükleyene göre 5 kat ve TurkishFoods-25 'eval' ile seçildi
TF = dict(asure='asure', baklava='baklava', biber_dolmasi='dolma-biber', cig_kofte='cig-kofte', et_sote='et-sote', gozleme='gozleme', hamsi='hamsi', hunkar_begendi='hunkar-begendi', icli_kofte='icli-kofte',
          ispanak='ispanak-yemegi', karniyarik='karniyarik', kisir='kisir', kuru_fasulye='kuru-fasulye etli-kuru-fasulye', lahmacun='lahmacun', lokum='lokum', manti='manti', mucver='mucver', pirinc_pilavi='pirinc-pilavi',
          simit='simit', taze_fasulye='taze-fasulye', yaprak_sarma='sarma etli-sarma', enginar='enginar', izmir_kofte='izmir-kofte', borek='su-boregi sigara-boregi ispanakli-borek kiymali-borek patatesli-borek',
          kebap='adana kuzu-sis et-doner iskender et-doner-durum izgara-kofte')
# Fotoğrafta ayırt edilemeyen türler doğru sayılır (src/data/visionTwins.ts)
TWINS = [('et-doner-durum', 'tavuk-doner-durum'), ('et-doner', 'tavuk-doner'), ('kuru-fasulye', 'etli-kuru-fasulye'), ('nohut', 'etli-nohut'), ('sarma', 'etli-sarma'), ('ispanakli-borek', 'kiymali-borek')]

text = read(R / 'scripts/ml/text-labels.json'); ids = [l['id'] for l in text['labels']]; ix = {k: i for i, k in enumerate(ids)}; T = np.stack([vec(l) for l in text['labels']])
SET = read(R / 'scripts/ml/train-set.json')


def labels(path):
    d = {l['id']: vec(l) for l in read(path)['labels']}
    return np.stack([d.get(k, np.zeros(T.shape[1], 'f4')) for k in ids])


def one(rows):
    M = np.zeros((len(rows), len(ids)), 'f4')
    for i, r in enumerate(rows): M[i, r] = 1
    return M


def commons(d, name, key):
    f = read(d / f'{name}.bin.json'); X = np.fromfile(d / f'{name}.bin', '<f4').reshape(len(f), -1); k = [i for i, a in enumerate(f) if a in key]
    return X[k], np.array([ix.get(f[i].rsplit('_', 1)[0], -1) for i in k])


def turkish(d, s):
    z = np.load(d / f'{s}.npz'); return z['x'], z['y']


def train(a):
    import torch
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'; c = lambda v: torch.tensor(np.asarray(v), dtype=torch.float32, device=dev)
    X, y = commons(a.commons, 'train', SET['egitim']); N, _ = commons(a.commons, 'neg-train', SET['egitim_yemek_olmayan']); Xt, yt = turkish(a.tf, 'train')
    near = np.maximum(*[(c(Xt) @ c(turkish(a.tf, s)[0]).T).max(1)[0].cpu().numpy() for s in ('eval', 'test')]); Xt, yt = Xt[near < .97], yt[near < .97]; print('sınamadakinin kopyası olduğu için atılan:', int((near >= .97).sum()))
    groups = {k: [ix[v] for v in s.split()] for k, s in TF.items()}; n = {v: (yt == v).sum() for v in set(yt)}
    start = labels(R / 'public/models/tabak-labels-2.json'); new = ~np.abs(start).any(1); start[new] = T[new]; free = new.copy(); free[sorted({i for g in groups.values() for i in g})] = True
    A, w = c(np.concatenate([X, Xt])), np.concatenate([1 / (np.bincount(y, minlength=len(ids))[y] + 2), [1 / (n[v] + 2) for v in yt]]); M, w = torch.log(c(one([[v] for v in y] + [groups[v] for v in yt]))), c(w / w.sum())
    fr = torch.tensor(np.where(free)[0], device=dev); W0, N = c(start), c(N); D = torch.zeros((len(fr), T.shape[1]), device=dev, requires_grad=True); opt = torch.optim.LBFGS([D], lr=1, max_iter=150, line_search_fn='strong_wolfe')
    logits = lambda Z, W: torch.cat([Z @ W.T, torch.full((len(Z), 1), TH, device=dev)], 1) * TAU

    def loss():
        opt.zero_grad(); W = W0.index_add(0, fr, D); L, LN = logits(A, W), logits(N, W)
        l = ((torch.logsumexp(L, 1) - torch.logsumexp(L[:, :-1] + M, 1)) * w).sum() + NEG * (torch.logsumexp(LN, 1) - LN[:, -1]).mean() + LAM * (D ** 2).sum(); l.backward(); return l
    opt.step(loss); W = W0.index_add(0, fr, D).detach().cpu().numpy()
    out = {**{k: v for k, v in text.items() if k not in ('labels', 'prompts')}, 'prompts': 'scripts/ml/joint-train.py', 'labels': [{'id': k, 'emb': base64.b64encode(W[i].astype('<f4').tobytes()).decode()} for i, k in enumerate(ids)]}
    Path(a.cikti).parent.mkdir(parents=True, exist_ok=True); Path(a.cikti).write_text(json.dumps(out, separators=(',', ':')), encoding='utf8'); print(a.cikti, len(ids), 'etiket,', int(free.sum()), 'vektör değişti')


def measure(a):
    tw = {ix[p]: [ix[p], ix[q]] for g in TWINS for p, q in (g, g[::-1])}; W = [labels(p) for p in a.etiket]; G = np.array(['DÜNYA' if k.startswith('dy-') else 'ABD' if k.startswith('us-') else 'TR' for k in ids]); G[ix['leblebi'] + 1:][G[ix['leblebi'] + 1:] == 'TR'] = 'yeni TR'
    E, ey = commons(a.commons, 'eval-wasm', read(R / 'scripts/eval-set.json')['gorseller']); H, hy = commons(a.commons, 'holdout', SET['sinama']); N, _ = commons(a.commons, 'neg-test', SET['sinama_yemek_olmayan']); X, y = turkish(a.tf, 'test')

    def show(name, Z, M):
        r = []
        for B in W: S = Z @ B.T; o = np.argsort(-S, 1)[:, :4]; ok = np.take_along_axis(M, o, 1) * (np.take_along_axis(S, o, 1) >= TH) > 0; r.append((ok[:, 0], ok.any(1)))
        d = r[-1][0].astype(int) - r[-2 if len(r) > 1 else -1][0]; p, q = int((d > 0).sum()), int((d < 0).sum()); mc = min(1, 2 * sum(comb(p + q, j) for j in range(min(p, q) + 1)) / 2 ** (p + q)) if p + q else 1
        print(f'{name:34s} n={len(Z):4d}  ilk', *[f'{v[0].sum():4d}' for v in r], '  ilk dört', *[f'{v[1].sum():4d}' for v in r], f'  son ikisi: +{p} -{q} p={mc:.2g}')
    for g in ('TR', 'yeni TR', 'ABD', 'DÜNYA'):
        for nm, Z, yy in (('eski sınama', E, ey), ('ikinci sınama', H, hy)):
            m = G[yy] == g
            if m.any(): show(f'{nm} {g}', Z[m], one([tw.get(v, [v]) for v in yy[m]]))
    M = one([[ix[v] for v in TF[k].split()] for k in y]); n2, mix = np.isin(y, ['enginar', 'izmir_kofte']), np.isin(y, ['borek', 'kebap'])
    for nm, m in (('TurkishFoods-25, 21 yemek', ~n2 & ~mix), ('enginar ve İzmir köfte', n2), ('börek ve kebap grubu', mix)): show(nm, X[m], M[m])
    print('yemek olmayan fotoğrafta öneri:', [f'{int(((N @ B.T).max(1) >= TH).sum())}/{len(N)}' for B in W])


p = argparse.ArgumentParser(); p.add_argument('kip', choices=['egit', 'olc']); p.add_argument('--commons', type=Path, required=True); p.add_argument('--tf', type=Path, required=True); p.add_argument('--etiket', nargs='+', default=[])
p.add_argument('--cikti', default=str(R / '.vitest/etiketler.json')); a = p.parse_args(); (train if a.kip == 'egit' else measure)(a)
