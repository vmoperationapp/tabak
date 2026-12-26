# SigLIP 2'nin son katmanını (dikkatli havuzlama) ayrı, küçük bir ONNX dosyası yapar. Uygulama bunu fotoğrafın pencerelerine
# ayrı ayrı uygular: tek model geçişiyle tabağın farklı yerleri incelenir (src/lib/visionParts.ts).
# Kullanım: python pool-export.py <çıktı.onnx>       (pip install torch transformers==4.48.0 onnx)
# Girdi: tokens [196,768] (modelin last_hidden_state çıktısı), mask [n,196] (pencere içinde 0, dışında -1e9). Çıktı: emb [n,768].
# Ağırlıklar google/siglip2-base-patch16-224 (Apache-2.0), kanal başına 8 bit saklanır.
import os, sys
import numpy as np
import onnx
from onnx import helper as H, numpy_helper as NH, TensorProto as TP
from transformers import SiglipVisionModel

REV = '75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2'
P = SiglipVisionModel.from_pretrained('google/siglip2-base-patch16-224', revision=REV).vision_model.head.state_dict()
w = {k: v.float().numpy() for k, v in P.items()}
D, K = 768, 12
q, k, v = np.split(w['attention.in_proj_weight'], 3)
qb, kb, vb = np.split(w['attention.in_proj_bias'], 3)
soru = (w['probe'][0, 0] @ q.T + qb).reshape(K, 1, D // K) / np.sqrt(D // K)

init, node = [], []
const = lambda ad, a: (init.append(NH.from_array(np.asarray(a), ad)), ad)[1]


def agirlik(ad, a):
    """a: MatMul'un sağındaki matris; sütun başına ölçekle int8."""
    s = np.maximum(np.abs(a).max(0, keepdims=True), 1e-9) / 127
    const(ad + '_q', np.clip(np.round(a / s), -127, 127).astype(np.int8)), const(ad + '_s', s.astype(np.float32))
    node.append(H.make_node('Cast', [ad + '_q'], [ad + '_f'], to=TP.FLOAT))
    node.append(H.make_node('Mul', [ad + '_f', ad + '_s'], [ad]))
    return ad


def op(tur, girdi, cikti, **k):
    node.append(H.make_node(tur, girdi, [cikti], **k))
    return cikti


def dogrusal(x, ad, W, b):
    return op('Add', [op('MatMul', [x, agirlik(ad, W.T)], ad + '_m'), const(ad + '_b', b)], ad + '_o')


f = np.float32
# Anahtar ve değerler bütün pencereler için bir kez hesaplanır: [12, 196, 64]
bol = const('bol', np.array([196, K, D // K], np.int64))
key = op('Transpose', [op('Reshape', [dogrusal('tokens', 'k', k, kb), bol], 'k_r')], 'k_t', perm=[1, 2, 0])
val = op('Transpose', [op('Reshape', [dogrusal('tokens', 'v', v, vb), bol], 'v_r')], 'v_t', perm=[1, 0, 2])
puan = op('MatMul', [const('soru', soru.astype(f)), key], 'puan')  # [12,1,196]
m = op('Unsqueeze', ['mask', const('eks', np.array([1, 2], np.int64))], 'mask4')  # [n,1,1,196]
dik = op('Softmax', [op('Add', [puan, m], 'puan_m')], 'dik', axis=-1)  # [n,12,1,196]
a = op('Reshape', [op('MatMul', [dik, val], 'a_m'), const('duz', np.array([-1, D], np.int64))], 'a')
a = dogrusal(a, 'out', w['attention.out_proj.weight'], w['attention.out_proj.bias'])
# LayerNorm (eps 1e-6)
ort = op('ReduceMean', [a], 'ort', axes=[-1], keepdims=1)
fark = op('Sub', [a, ort], 'fark')
std = op('Sqrt', [op('Add', [op('ReduceMean', [op('Mul', [fark, fark], 'kare')], 'var', axes=[-1], keepdims=1), const('eps', f(1e-6))], 'var_e')], 'std')
ln = op('Add', [op('Mul', [op('Div', [fark, std], 'nrm'), const('ln_w', w['layernorm.weight'])], 'nrm_w'), const('ln_b', w['layernorm.bias'])], 'ln')
h = dogrusal(ln, 'fc1', w['mlp.fc1.weight'], w['mlp.fc1.bias'])
# gelu (tanh yaklaşımı): 0.5·x·(1 + tanh(√(2/π)·(x + 0.044715·x³)))
x3 = op('Mul', [op('Mul', [h, h], 'x2'), h], 'x3')
ic = op('Mul', [op('Add', [h, op('Mul', [x3, const('g1', f(0.044715))], 'x3k')], 'xx'), const('g2', f(np.sqrt(2 / np.pi)))], 'ic')
g = op('Mul', [op('Mul', [h, const('g3', f(0.5))], 'yar'), op('Add', [op('Tanh', [ic], 'th'), const('g4', f(1))], 'th1')], 'gelu')
op('Add', [a, dogrusal(g, 'fc2', w['mlp.fc2.weight'], w['mlp.fc2.bias'])], 'emb')
graph = H.make_graph(node, 'siglip-pool', [H.make_tensor_value_info('tokens', TP.FLOAT, [196, D]), H.make_tensor_value_info('mask', TP.FLOAT, ['n', 196])],
                     [H.make_tensor_value_info('emb', TP.FLOAT, ['n', D])], init)
mod = H.make_model(graph, opset_imports=[H.make_opsetid('', 13)], producer_name='tabak pool-export')
mod.ir_version = 8
onnx.checker.check_model(mod)
os.makedirs(os.path.dirname(os.path.abspath(sys.argv[1])), exist_ok=True)
onnx.save(mod, sys.argv[1])
print(sys.argv[1], os.path.getsize(sys.argv[1]) // 1024, 'KB')
