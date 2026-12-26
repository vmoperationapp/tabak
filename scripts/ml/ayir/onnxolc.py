# Yazılan ONNX dosyasını uygulamadaki kuralla ölçer
import sys; F_,SURE=sys.argv[1],[float(x) for x in sys.argv[2].split(',')]; sys.argv=[sys.argv[0],'b1']
from karar import *; import onnxruntime as ort
from concurrent.futures import ThreadPoolExecutor
LI=[l['id'] for l in LAB['labels']]; so=ort.SessionOptions(); so.intra_op_num_threads=1; s=ort.InferenceSession(F_,so,providers=['CPUExecutionProvider'])
for n in ('dev','nm'):
    z=np.load(O+f'set-{n}.npz'); f=[str(x) for x in z['f']]; T=z['t']
    with ThreadPoolExecutor(5) as p: r=list(p.map(lambda i:s.run(None,{'tokens':T[i].astype(np.float32)}),range(len(f))))
    ob,mk,pr=[np.stack(x) for x in zip(*r)]
    for q in SURE: A,G_,nu=karar(f,ob,mk>.5,pr,LI,sure=q); x=puanla(n,A); print(n,q,f'{x[0]}+{x[2]} / {x[1]}  gösterilen {puanla(n,G_)[0]} soru {nu:.1f}')
