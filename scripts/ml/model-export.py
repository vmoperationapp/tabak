# Uygulamanın görsel modelini hazırlar: SigLIP 2 base 16/224 görüntü kodlayıcısı (Google, Apache-2.0), ağırlıklar 8 bit.
# Neden 8 bit: aynı modelin 4 bitlik hâli fotoğraf özetini belirgin biçimde bozuyordu (docs/gorsel-model.md, "Sıkıştırma").
# Kullanım: python model-export.py <vision_model.onnx> <çıktı_klasörü>     (pip install onnxruntime==1.23.2 onnx)
# Kaynak: https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX → onnx/vision_model.onnx (tam duyarlık)
# Çıktı: 0.bin, 1.bin, … (GitHub'ın dosya sınırı için parçalı) ve model.json (parça boyları, SHA-256). Model değişirse klasör adını artır.
import hashlib, json, os, sys
import numpy as np
import onnx
from onnx import helper as H, numpy_helper as NH, TensorProto as TP
from onnxruntime.quantization import matmul_nbits_quantizer as Q

PARCA = 20_000_000
src, out = sys.argv[1:3]
M = onnx.load(src)
g = M.graph
ini = {i.name: i for i in g.initializer}


def koy(ad, a):
    g.initializer.append(NH.from_array(a, ad))


# Son katmandaki Gemm de 8 bite insin diye MatMul + Add yapılır
nodes = []
for n in g.node:
    k = {a.name: onnx.helper.get_attribute_value(a) for a in n.attribute}
    if n.op_type == 'Gemm' and n.input[1] in ini and k.get('alpha', 1) == 1 and k.get('beta', 1) == 1 and not k.get('transA', 0):
        W = NH.to_array(ini[n.input[1]])
        koy(n.input[1] + '_t', W.T.copy() if k.get('transB', 0) else W)
        nodes += [H.make_node('MatMul', [n.input[0], n.input[1] + '_t'], [n.output[0] + '_m'], name=(n.name or n.output[0]) + '_mm'),
                  H.make_node('Add', [n.output[0] + '_m', n.input[2]], [n.output[0]])]
    elif n.op_type == 'Conv' and n.input[1] in ini:  # ilk katman 16 bit saklanır, açılışta 32 bite çevrilir
        koy(n.input[1] + '_16', NH.to_array(ini[n.input[1]]).astype(np.float16))
        nodes.append(H.make_node('Cast', [n.input[1] + '_16'], [n.input[1] + '_32'], to=TP.FLOAT))
        n.input[1] += '_32'
        nodes.append(n)
    else:
        nodes.append(n)
del g.node[:]
g.node.extend(nodes)
kul = {x for n in g.node for x in n.input}
kal = [i for i in g.initializer if i.name in kul]
del g.initializer[:]
g.initializer.extend(kal)
q = Q.MatMulNBitsQuantizer(M, algo_config=Q.DefaultWeightOnlyQuantConfig(block_size=128, is_symmetric=True, accuracy_level=4, bits=8))
q.process()
b = q.model.model.SerializeToString()
os.makedirs(out, exist_ok=True)
parts = [b[i:i + PARCA] for i in range(0, len(b), PARCA)]
for i, p in enumerate(parts):
    open(os.path.join(out, f'{i}.bin'), 'wb').write(p)
json.dump({'kaynak': 'google/siglip2-base-patch16-224 (Apache-2.0)', 'bytes': len(b), 'parts': [len(p) for p in parts], 'sha256': hashlib.sha256(b).hexdigest()},
          open(os.path.join(out, 'model.json'), 'w'))
print(len(b) / 1e6, 'MB', len(parts), 'parça')
