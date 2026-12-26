import math,torch,torch.nn as nn,torch.nn.functional as F
class Ayir(nn.Module):
    """Dondurulmuş SigLIP 2'nin 196 parçasından yiyecek nesneleri: yiyecek puanı, kutu ve 56x56 maske (DETR/Mask2Former düzeni, küçük)."""
    def __init__(s,d=256,q=24,enc=1,dec=3,drop=.1):
        super().__init__(); s.q=q
        s.norm=nn.LayerNorm(768); s.inp=nn.Linear(768,d); s.pos=nn.Parameter(torch.randn(196,d)*.02)
        E=lambda c:c(d,8,1024,drop,'gelu',batch_first=True,norm_first=True)
        s.enc=nn.ModuleList([E(nn.TransformerEncoderLayer) for _ in range(enc)]); s.dec=nn.ModuleList([E(nn.TransformerDecoderLayer) for _ in range(dec)])
        s.qe=nn.Parameter(torch.randn(q,d)*.02); s.dn=nn.LayerNorm(d)
        s.up=nn.Sequential(nn.Conv2d(d,128,3,padding=1),nn.GELU(),nn.ConvTranspose2d(128,96,2,2),nn.GELU(),nn.Conv2d(96,96,3,padding=1),nn.GELU(),nn.ConvTranspose2d(96,64,2,2),nn.GELU(),nn.Conv2d(64,64,3,padding=1))
        s.obj=nn.Linear(d,1); s.box=nn.Sequential(nn.Linear(d,d),nn.GELU(),nn.Linear(d,4)); s.me=nn.Sequential(nn.Linear(d,d),nn.GELU(),nn.Linear(d,65))
        nn.init.constant_(s.obj.bias,-2.); s.iou=nn.Linear(d,1)
    def forward(s,t,aux=False):
        x=s.inp(s.norm(t))+s.pos
        for l in s.enc: x=l(x)
        f=s.up(x.transpose(1,2).reshape(-1,x.shape[-1],14,14)); q=s.qe.expand(len(t),-1,-1); out=[]
        for i,l in enumerate(s.dec):
            q=l(q,x)
            if aux or i==len(s.dec)-1:
                h=s.dn(q); m=s.me(h); out.append({'obj':s.obj(h)[...,0],'box':s.box(h).sigmoid(),'mask':torch.einsum('bqc,bchw->bqhw',m[...,:64],f)/8+m[...,64:,None],'iou':s.iou(h)[...,0],'h':h})
        return out if aux else out[-1]
def xyxy(b): c,w=b[...,:2],b[...,2:]; return torch.cat([c-w/2,c+w/2],-1)
def giou(a,b,pair=False):
    if pair: a,b=a[:,None],b[None]
    A=(a[...,2:]-a[...,:2]).clamp(0).prod(-1); B=(b[...,2:]-b[...,:2]).clamp(0).prod(-1)
    i=(torch.minimum(a[...,2:],b[...,2:])-torch.maximum(a[...,:2],b[...,:2])).clamp(0).prod(-1); u=A+B-i
    e=(torch.maximum(a[...,2:],b[...,2:])-torch.minimum(a[...,:2],b[...,:2])).clamp(0).prod(-1); iou=i/u.clamp(1e-6); return iou,iou-(e-u)/e.clamp(1e-6)
