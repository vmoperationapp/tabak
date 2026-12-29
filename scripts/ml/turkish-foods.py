"""Prepare the public TurkishFoods-25 splits outside the shipped app.

python scripts/ml/turkish-foods.py --download
python scripts/ml/turkish-foods.py --local PATH_TO_DATA_DIRECTORY
"""
import argparse
import hashlib
import json
from pathlib import Path
from io import BytesIO

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'eval/imports/TurkishFoods-25'
SOURCE = 'yunusserhat/TurkishFoods-25'
LABELS = dict(zip(
    'asure baklava biber_dolmasi cig_kofte et_sote gozleme hamsi hunkar_begendi icli_kofte ispanak karniyarik kisir kuru_fasulye lahmacun lokum manti mucver pirinc_pilavi simit taze_fasulye yaprak_sarma'.split(),
    'asure baklava dolma-biber cig-kofte et-sote gozleme hamsi hunkar-begendi icli-kofte ispanak-yemegi karniyarik kisir kuru-fasulye lahmacun lokum manti mucver pirinc-pilavi simit taze-fasulye sarma'.split(),
    strict=True))
SPLITS = ('test', 'eval', 'train')


def check():
    ids = {v['id'] for v in json.loads((ROOT / 'scripts/ml/text-labels.json').read_text('utf8'))['labels']}
    missing = set(LABELS.values()) - ids
    if missing or len(LABELS) != 21:
        raise ValueError(f'Check catalog mapping: {missing}')
    print(f'{len(LABELS)} labels mapped. Unmapped classes are skipped.')


def prepare(source):
    import pyarrow.parquet as pq
    from PIL import Image
    seen = set()
    # Compare exact image content against locally available test files, ignoring metadata.
    def digest(data):
        with Image.open(BytesIO(data)) as image:
            if image.width * image.height > 25000000:
                raise ValueError('Image too large')
            rgb = image.convert('RGB')
            return hashlib.sha256(str(rgb.size).encode() + rgb.tobytes()).hexdigest()

    for folder in ('photos', 'plates', 'plates-blind'):
        for path in (ROOT / 'eval' / folder).glob('*.jpg'):
            seen.add(digest(path.read_bytes()))
    records = []
    for split in SPLITS:
        path = source / (split + '-00000-of-00001.parquet')
        table = pq.ParquetFile(path)
        meta = json.loads(table.schema_arrow.metadata[b'huggingface'])
        names = meta['info']['features']['label']['names']
        if len(names) != 25:
            raise ValueError('Unexpected label schema')
        for batch in table.iter_batches(batch_size=64, columns=['label', 'image']):
            for row in batch.to_pylist():
                label = names[row['label']]
                food = LABELS.get(label)
                if not food:
                    continue
                data = row['image']['bytes']
                key = digest(data)
                if key in seen:
                    continue
                seen.add(key)
                dest = OUT / split / (key + '.jpg')
                dest.parent.mkdir(parents=True, exist_ok=True)
                if not dest.exists():
                    dest.write_bytes(data)
                records.append(dict(split=split, food=food, label=label, file=dest.relative_to(OUT).as_posix()))
        if not any(r['split'] == split for r in records):
            raise ValueError(f'No matched rows in {split}')
    (OUT / 'manifest.json').write_text(json.dumps(dict(source=SOURCE, records=records)), 'utf8')
    print({s: sum(r['split'] == s for r in records) for s in SPLITS})


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check', action='store_true')
    mode.add_argument('--local', type=Path)
    mode.add_argument('--download', action='store_true')
    args = parser.parse_args()
    check()
    if args.download:
        from huggingface_hub import snapshot_download
        args.local = Path(snapshot_download(repo_id=SOURCE, repo_type='dataset', token=False,
                         allow_patterns=['data/*.parquet'], local_dir=OUT / 'source')) / 'data'
    if args.local:
        prepare(args.local)
