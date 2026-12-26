# Tabak ölçümü: bulunan/yanlış sayısı (parts-score.mjs ile aynı kurallar) + havuzlama (SigLIP son katmanı)
from yol import KOK,DEPO
import json,numpy as np,torch,torch.nn.functional as F
from transformers import SiglipVisionModel
S=KOK; R=DEPO; O=S+'tab/'
J=lambda p:json.load(open(p,encoding='utf8'))
src=open(R+'src/data/visionTwins.ts',encoding='utf8').read()
import re
TW=[re.findall(r"'([^']+)'",x) for x in re.findall(r'\[([^\[\]]+)\]',src[src.index('= ['):])]; tw={a:set(g) for g in TW for a in g}
same=lambda S_,i: i in S_ or bool(tw.get(i,set())&set(S_))
def gercek(n):
    if n=='nm': g=J(S+'nm/gercek.json'); g=g[list(g)[0]] if 'gorseller' not in g else g['gorseller']; return {k:v for k,v in g.items() if isinstance(v,dict)}
    return J(R+'scripts/ml/'+{'dev':'plate-set','kor':'plate-blind-set','zor':'plate-hard-set'}[n]+'.json')['gorseller']
def puanla(n,out,ayrinti=False):
    """out: {dosya:[kimlik,...]}"""
    G=gercek(n); tot=ok=ex=0; gr={}; yan=[]
    for f,v in G.items():
        foods=v['yiyecekler'] if isinstance(v,dict) else [{'id':i} for i in v]; want=list({x['id']:[x['id'],*x.get('kabul',[])] for x in foods}.values()); fine={i for w in want for i in w}|set(v.get('belirsiz',[]) if isinstance(v,dict) else [])
        got=set(out.get(f,[])); a=sum(any(same(got,i) for i in w) for w in want); e=[i for i in got if not same(fine,i)]; tot+=len(want); ok+=a; ex+=len(e); g=gr.setdefault(v.get('grup','') if isinstance(v,dict) else '',[0,0,0]); g[0]+=a; g[1]+=len(want); g[2]+=len(e); yan+=[(f,i) for i in e]
    return (ok,tot,ex,gr,yan) if ayrinti else (ok,tot,ex)
LAB=J(R+'public/models/tabak-labels-2.json')
_h=None
def kafa():
    global _h
    if _h is None: _h=SiglipVisionModel.from_pretrained('google/siglip2-base-patch16-224').vision_model.head.cuda().eval()
    return _h
def havuz(t,bias):
    """t [n,196,768], bias [n,196] (log ağırlık) -> [n,768]"""
    h=kafa(); a=h.attention; B=len(t); w=a.in_proj_weight; b=a.in_proj_bias; q=F.linear(h.probe,w[:768],b[:768]).view(1,12,1,64); k=F.linear(t,w[768:1536],b[768:1536]).view(B,196,12,64).transpose(1,2); v=F.linear(t,w[1536:],b[1536:]).view(B,196,12,64).transpose(1,2)
    x=(((q@k.transpose(-1,-2))/8+bias[:,None,None]).softmax(-1)@v).transpose(1,2).reshape(B,768); x=a.out_proj(x); return x+h.mlp(h.layernorm(x))
