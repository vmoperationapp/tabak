"""Compare a saved candidate on held-out data and the existing regression suite."""
import base64
import json
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[2]
work = root / 'eval/imports/TurkishFoods-25'


def read(path):
    return json.loads(path.read_text(encoding='utf8'))


def model(path):
    labels = read(path)['labels']
    return [r['id'] for r in labels], np.stack([
        np.frombuffer(base64.b64decode(r['emb']), '<f4') for r in labels])


ids, base = model(root / 'public/models/tabak-labels-2.json')
candidate_ids, candidate = model(work / 'candidate.json')
if ids != candidate_ids or not np.isfinite(candidate).all():
    raise ValueError('Invalid candidate')


def compare(folder, split, expected):
    names = read(folder / (split + '.bin.json'))
    if set(names) != set(expected) or len(names) != len(expected):
        raise ValueError('Mismatched evaluation files')
    x = np.fromfile(folder / (split + '.bin'), '<f4').reshape(len(names), base.shape[1])
    if not np.allclose(np.linalg.norm(x, axis=1), 1, atol=1e-4):
        raise ValueError('Invalid evaluation vectors')
    truth = np.array([ids.index(expected[n]) for n in names])
    result = {'size': len(names)}
    for key, weights in [('base', base), ('candidate', candidate)]:
        order = np.argsort(-(x @ weights.T), axis=1)
        result[key] = {str(k): int((order[:, :k] == truth[:, None]).any(axis=1).sum())
                       for k in (1, 3, 4)}
    return result


rows = read(work / 'manifest.json')['records']
report = {s: compare(work, s, {Path(r['file']).stem + '.jpg': r['food']
                                for r in rows if r['split'] == s})
          for s in ('eval', 'test')}
report['legacy'] = compare(root / '.vitest/trial', 'test', {
    n: n.rsplit('_', 1)[0] for n in read(root / 'scripts/eval-set.json')['gorseller']})
print(json.dumps(report))
(work / 'verification.json').write_text(json.dumps(report, indent=2), encoding='utf8')
