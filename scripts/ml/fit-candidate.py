"""Train an offline candidate only. Never update the app's bundled weights."""
import argparse
import base64
import json
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--replay', action='store_true')
args = parser.parse_args()
work = root / ('.vitest/trial' if args.replay else 'eval/imports/TurkishFoods-25')


def read(path):
    return json.loads(path.read_text(encoding='utf8'))


model = read(root / 'public/models/tabak-labels-2.json')
ids = [r['id'] for r in model['labels']]
base = np.stack([np.frombuffer(base64.b64decode(r['emb']), '<f4') for r in model['labels']])
if args.replay:
    credits = read(root / 'src/data/foodPhotoCredits.json')
    training = read(root / 'scripts/ml/train-set.json')['egitim']
    approved = {(name.split('_')[0], row[0]) for name, row in training.items()}
    train = {k+'.webp': k for k, row in credits.items() if (k, 'File:'+row[0]) in approved}
    test = {k: k.rsplit('_', 1)[0] for k in read(root / 'scripts/eval-set.json')['gorseller']}
else:
    rows = read(work / 'manifest.json')['records']
    def mapping(split):
        return {Path(r['file']).stem+'.jpg': r['food'] for r in rows if r['split'] == split}
    train, test = mapping('train'), mapping('test')
    if set(train) & set(test):
        raise ValueError('Duplicate image across splits')


def vectors(split, mapping):
    files = read(work / (split+'.bin.json'))
    x = np.fromfile(work / (split+'.bin'), '<f4').reshape(len(files), len(base[0]))
    if (len(set(files)) != len(files) or set(mapping) - set(files)
            or not np.isfinite(x).all() or not np.allclose(np.linalg.norm(x, axis=1), 1, atol=1e-4)):
        raise ValueError('Missing or invalid embeddings')
    use = [i for i, f in enumerate(files) if mapping.get(f) in ids]
    if not use or len(use) != len(mapping):
        raise ValueError('Missing class or no usable samples')
    return x[use], np.array([ids.index(mapping[files[i]]) for i in use])


# Fit a regularized update to the existing classifier. No tuning on the test set.
x, y = vectors('train', train)
w = base.copy()
active = np.unique(y)
weights = 1 / np.bincount(y)[y]
for step in range(20):
    scores = x @ w.T * 60
    prob = np.exp(scores - scores.max(axis=1, keepdims=True))
    prob /= prob.sum(axis=1, keepdims=True)
    prob[np.arange(len(x)), y] -= 1
    grad = (prob[:, active] * weights[:, None]).T @ x
    w[active] -= 0.004 * (grad + 10 * (w[active] - base[active]))
if not np.isfinite(w).all():
    raise ValueError('Invalid weights')

xt, yt = vectors('test', test)
if set(map(bytes, x)) & set(map(bytes, xt)):
    raise ValueError('Repeated embedding across splits')
def measure(matrix):
    scores = xt @ matrix.T
    ranks = np.argsort(-scores, axis=1)
    return {str(k): int((ranks[:, :k] == yt[:, None]).any(axis=1).sum()) for k in (1, 4)}

report = dict(replay=args.replay, training=len(x), classes=len(active), test=len(xt),
              baseline=measure(base), candidate=measure(w), metric='raw exact-label top-k')
old = (xt @ base.T).argmax(axis=1)
new = (xt @ w.T).argmax(axis=1)
report['gained'] = int(((old != yt) & (new == yt)).sum())
report['lost'] = int(((old == yt) & (new != yt)).sum())
report['changed'] = int((new != old).sum())
print(json.dumps(report))
for row, vector in zip(model['labels'], w):
    row['emb'] = base64.b64encode(vector.astype('<f4').tobytes()).decode()
model['prompts'] = 'scripts/ml/fit-candidate.py'
(work / 'candidate.json').write_text(json.dumps(model), encoding='utf8')
(work / 'comparison.json').write_text(json.dumps(report, indent=2), encoding='utf8')
