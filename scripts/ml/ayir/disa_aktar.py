# İki ayırıcının ortaklaşa oyunu tek ONNX dosyasına yazar: tokens [196,768] -> obj [24], mask [24,56,56], prob [24,etiket]
# Bölgeler ilk modelindir (b1). Ad puanı: ilk model + 40 x eski etiketler; ikinci model (c1) aynı bölgeyi bulduysa (IoU > .5) yarı yarıya ortalama.
# Büyük ağırlıklar kanal başına 8 bit saklanır, çalışırken float'a açılır.
import sys; ck,ck2,out=sys.argv[1:4]; sys.argv=[sys.argv[0]]
from egit2 import M2,M3,IDS; from olc import *; import onnx,os,time; from onnx import numpy_helper as NH,helper as H,TensorProto as TP; import torch.nn as nn, onnxruntime as ort
LI=[l['id'] for l in LAB['labels']]; sel=torch.tensor([list(IDS).index(i) for i in LI])
class Uc(nn.Module):
    def __init__(s,m,n,A=40.): super().__init__(); s.m=m; s.n=n; s.h=kafa(); s.Wo=nn.Parameter(n.Wo); s.A=A; s.Wm=nn.Parameter(m.W); s.Wn=nn.Parameter(n.W)
    def havuz(s,t,p):
        bias=(F.avg_pool2d(p[None],4)[0].flatten(1)+1e-3).log(); a=s.h.attention; w=a.in_proj_weight; b=a.in_proj_bias; q=F.linear(s.h.probe,w[:768],b[:768]).view(1,12,1,64); k=F.linear(t,w[768:1536],b[768:1536]).view(1,196,12,64).transpose(1,2); v=F.linear(t,w[1536:],b[1536:]).view(1,196,12,64).transpose(1,2)
        x=(((q@k.transpose(-1,-2))/8+bias[:,None,None]).softmax(-1)@v).transpose(1,2).reshape(24,768); x=a.out_proj(x); return F.normalize(x+s.h.mlp(s.h.layernorm(x)),dim=-1)
    def forward(s,tokens):
        t=tokens[None]; o=s.m.a(t); p=o['mask'][0].sigmoid(); e=s.havuz(t,p); L=(F.normalize(e+s.m.ce(o['h'][0]),dim=-1)@s.Wm.T)*s.m.lt.exp()+s.m.b+s.A*(e@s.Wo.T)
        o2=s.n.a(t); p2=o2['mask'][0].sigmoid(); e2=s.havuz(t,p2); L2=(F.normalize(e2+s.n.ce(o2['h'][0]),dim=-1)@s.Wn.T)*s.n.lt.exp()+s.n.b+s.n.k*(e2@s.Wo.T)
        a=(p>.5).float().flatten(1); b=(p2>.5).float().flatten(1); i=a@b.T; io=i/(a.sum(1)[:,None]+b.sum(1)[None]-i).clamp(1.); j=(io*o2['obj'][0].sigmoid()[None].clamp(.05)**.25).argmax(1); ok=(io.gather(1,j[:,None])>.5).float()
        L=L*(1-.5*ok)+L2[j]*(.5*ok); return o['obj'][0].sigmoid(),p,L.softmax(-1)[:,sel]
def yuk(sinif,ck): m=sinif(q=24).eval(); m.load_state_dict(torch.load(O+ck+'.pt',map_location='cpu',weights_only=False)['m']); return m
import olc as _o; _o._h=SiglipVisionModel.from_pretrained('google/siglip2-base-patch16-224').vision_model.head.eval(); u=Uc(yuk(M2,ck),yuk(M3,ck2)).eval()
z=np.load(O+'set-dev.npz')['t'][:6].astype(np.float32); x=torch.from_numpy(z[0])
torch.onnx.export(u,(x,),out,input_names=['tokens'],output_names=['obj','mask','prob'],opset_version=17,do_constant_folding=True)
g=onnx.load(out); G=g.graph; yeni=[]; nod=[]; cv={n.input[1] for n in G.node if n.op_type in('Conv','ConvTranspose')}
for t in list(G.initializer):
    a=NH.to_array(t)
    # Etiket gömmeleri 40 ile çarpılıyor, 8 bit yuvarlama adları oynatıyor: 16 bit saklanır
    if a.dtype==np.float32 and a.ndim==2 and len(IDS) in a.shape: yeni.append(NH.from_array(a.astype(np.float16),t.name+'_h')); nod.append(H.make_node('Cast',[t.name+'_h'],[t.name],to=TP.FLOAT))
    elif a.dtype==np.float32 and a.size>8000:
        ax=tuple(range(1,a.ndim)) if t.name in cv else tuple(i for i in range(a.ndim) if i!=a.ndim-1); s=np.maximum(np.abs(a).max(ax,keepdims=True),1e-9)/127
        yeni+=[NH.from_array(np.clip(np.round(a/s),-127,127).astype(np.int8),t.name+'_q'),NH.from_array(s.astype(np.float32),t.name+'_s')]; nod+=[H.make_node('Cast',[t.name+'_q'],[t.name+'_f'],to=TP.FLOAT),H.make_node('Mul',[t.name+'_f',t.name+'_s'],[t.name])]
    else: yeni.append(t)
del G.initializer[:]; G.initializer.extend(yeni); old=list(G.node); del G.node[:]; G.node.extend(nod+old); g.producer_name='tabak ayir'; g.doc_string=''; onnx.checker.check_model(g); onnx.save(g,out)
so=ort.SessionOptions(); so.intra_op_num_threads=1; s=ort.InferenceSession(out,so,providers=['CPUExecutionProvider']); far=[0,0,0]
for i in z:
    r=s.run(None,{'tokens':i})
    with torch.inference_mode(): q=u(torch.from_numpy(i))
    far=[max(f,float(np.abs(a-b.numpy()).max())) for f,a,b in zip(far,r,q)]
t=time.time(); [s.run(None,{'tokens':z[0]}) for _ in range(5)]; print(os.path.getsize(out)//1024,'KB; en büyük fark',[round(f,4) for f in far],'tek çekirdek',round((time.time()-t)*200),'ms')
