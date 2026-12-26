# PaddleOCR modellerini uygulama için küçültür (Apache-2.0; kaynak ve sürüm docs/etiket-okuma.md):
#   1. Tanıma modelinin 18.710 karakterlik çıkışı Latin harfleri, rakamlar ve etikette geçen işaretlere indirilir.
#   2. Ağırlıklar kanal başına 8 bit saklanır; model açılırken yeniden kayan noktaya çevrilir (hesap kayan noktalıdır).
# Kullanım: python ocr-shrink.py <det.onnx> <rec.onnx> <rec.yml> <çıktı_klasörü>       (pip install onnx pyyaml)
import json, os, sys
import numpy as np
import onnx
import yaml
from onnx import helper, numpy_helper, TensorProto

det, rec, conf, out = sys.argv[1:5]
os.makedirs(out, exist_ok=True)
SYMBOLS = '–—‘’“”•…€‰™≤≥≈½¼¾⅓⅔μΩ'


def prune(m, chars):
    """Son katmanda yalnız seçilen karakterlerin sütunları kalır; 0. sınıf CTC boşluğudur."""
    keep = [i for i, c in enumerate(chars) if len(c) == 1 and (ord(c) < 0x180 or c in SYMBOLS)]
    cols = [0] + [i + 1 for i in keep]
    g = m.graph
    total = len(chars) + 1
    for t in list(g.initializer):
        if t.dims and t.dims[-1] == total:
            t.CopyFrom(numpy_helper.from_array(numpy_helper.to_array(t)[..., cols], t.name))
    g.output[0].type.tensor_type.shape.dim[-1].dim_value = len(cols)
    del g.value_info[:]
    return [chars[i] for i in keep]


def pack(m):
    """Büyük ağırlıklar int8 × ölçek olur; ONNX Runtime bunu açılışta bir kez hesaplar."""
    g = m.graph
    use = {}
    for n in g.node:
        for k, i in enumerate(n.input):
            use.setdefault(i, []).append((n, k))
    nodes = []
    for t in list(g.initializer):
        w = numpy_helper.to_array(t)
        if w.dtype != np.float32 or w.size < 1024 or w.ndim < 2:
            continue
        ops = {n.op_type for n, _ in use.get(t.name, [])}
        axis = 1 if ops & {'ConvTranspose', 'MatMul'} else 0
        other = tuple(a for a in range(w.ndim) if a != axis)
        scale = np.maximum(np.abs(w).max(other, keepdims=True), 1e-9) / 127
        q = np.clip(np.round(w / scale), -127, 127).astype(np.int8)
        g.initializer.remove(t)
        g.initializer.extend([numpy_helper.from_array(q, t.name + '_q'), numpy_helper.from_array(scale.astype(np.float32), t.name + '_s')])
        nodes += [helper.make_node('Cast', [t.name + '_q'], [t.name + '_f'], to=TensorProto.FLOAT), helper.make_node('Mul', [t.name + '_f', t.name + '_s'], [t.name])]
    old = list(g.node)
    del g.node[:]
    g.node.extend(nodes + old)


chars = yaml.safe_load(open(conf, encoding='utf8'))['PostProcess']['character_dict']
chars = [str(c) for c in chars] + [' ']
for src, name in ((det, 'det.onnx'), (rec, 'rec.onnx')):
    m = onnx.load(src)
    if name == 'rec.onnx':
        kept = prune(m, chars)
        json.dump(kept, open(os.path.join(out, 'chars.json'), 'w', encoding='utf8'), ensure_ascii=False)
        print(len(kept), 'karakter:', ''.join(kept))
    pack(m)
    onnx.checker.check_model(m)
    p = os.path.join(out, name)
    onnx.save(m, p)
    print(name, os.path.getsize(src) // 1024, '→', os.path.getsize(p) // 1024, 'KB, opset', m.opset_import[0].version)
