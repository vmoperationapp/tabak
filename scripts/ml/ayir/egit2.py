# Ayırıcı + adlandırma birlikte: FR2022 + (CAFSD) + sentetik tepsiler + kendi tek yemekli fotoğraflarımız. ck: başlangıç ağırlığı
import sys; from egit import *; from egit import A as _A
import olc; from olc import havuz,kafa
E_=json.load(open(O+'esle.json',encoding='utf8')); CL=json.load(open(O+'indeks.json',encoding='utf8'))['cls']; W0=np.load(O+'ad-a1.npz'); IDS=list(W0['ids']); IX={k:i for i,k in enumerate(IDS)}
KB=np.zeros((len(CL)+len(IDS),len(IDS)),bool)   # sınıf -> kabul edilen adlar; ilk bölüm veri seti sınıfları, sonra kendi kimliklerimiz
for i,c in enumerate(CL):
    for x in E_['map'].get(c,[]): KB[i,IX[x]]=True
TW=olc.tw
for i,k in enumerate(IDS):
    for x in {k}|{y for y in TW.get(k,())}: KB[len(CL)+i,IX[x]]=True
kz=dict(np.load(O+'kolaj.npz')) if len(sys.argv)>1 else None; NB=len(I); ke=dict(np.load(O+'kes-own.npz')); own=np.load(O+'set-own.npz'); ZC=Z['cls'].astype(int)  # npz her erişimde diskten okur; bellekte tut
class D2(Dataset):
    """k: 0..NB-1 gerçek, NB.. sentetik, sonra kendi fotoğraflarımız"""
    def __init__(s,ix): s.ix=ix; s.T=None
    def __len__(s): return len(s.ix)
    def __getitem__(s,j):
        if s.T is None: s.T=np.load(O+'tok.npy',mmap_mode='r'); s.K=np.load(O+'tok-k.npy',mmap_mode='r'); s.o=own['t']; s.of={f:i for i,f in enumerate(own['f'])}
        i=int(s.ix[j])
        if i<NB: a,b=off[i],off[i+1]; t,bb,hm,mk,c=s.T[i],box[a:b],hasm[a:b],mask[a:b],ZC[a:b]
        elif i<NB+len(kz['off'])-1: q=i-NB; a,b=kz['off'][q],kz['off'][q+1]; t,bb,mk,c=s.K[q],kz['box'][a:b],kz['mask'][a:b],kz['y'][a:b].astype(int)+len(CL); hm=np.ones(b-a,bool)
        else: q=i-NB-len(kz['off'])+1; t=s.o[s.of[ke['f'][q]]]; bb,mk,c,hm=ke['b'][q:q+1],ke['m'][q:q+1],np.array([ke['y'][q]+len(CL)]),np.ones(1,bool)
        wh=bb[:,2:]-bb[:,:2]; ok=wh.prod(1)>.0008
        return np.array(t),bb[ok],hm[ok],np.unpackbits(mk[ok],axis=1).reshape(-1,G,G),c[ok]
def eskiW():
    Wn=F.normalize(torch.from_numpy(W0['W']).float(),dim=-1); L=olc.LAB['labels']; import base64
    for l in L: Wn[IX[l['id']]]=torch.from_numpy(np.frombuffer(base64.b64decode(l['emb']),np.float32).copy())
    return Wn
class M3(nn.Module):
    """M2 + eski etiketlerin bölge puanı (kalıntı öğrenme): yeni baş yalnız düzeltmeyi öğrenir"""
    def __init__(s,**k):
        super().__init__(); s.a=Ayir(**k); d=256; s.ce=nn.Sequential(nn.Dropout(.15),nn.Linear(d,512),nn.GELU(),nn.Dropout(.15),nn.Linear(512,768)); nn.init.zeros_(s.ce[4].weight); nn.init.zeros_(s.ce[4].bias); s.W=nn.Parameter(torch.from_numpy(W0['W']).clone()); s.b=nn.Parameter(torch.zeros(len(W0['W']))); s.lt=nn.Parameter(torch.tensor(2.8)); s.k=nn.Parameter(torch.tensor(20.)); s.register_buffer('Wo',eskiW())
    def ad(s,t,o,bi,qi):
        e=M2.havuzla(t,o,bi,qi); s.s1=e@s.Wo.T; return e+s.ce(o['h'][bi,qi])
    def lojit(s,e): return (F.normalize(e,dim=-1)@s.W.T)*s.lt.exp()+s.b+s.k*s.s1
class M2(nn.Module):
    def __init__(s,**k):
        super().__init__(); s.a=Ayir(**k); d=256; s.ce=nn.Sequential(nn.Linear(d,512),nn.GELU(),nn.Linear(512,768)); nn.init.zeros_(s.ce[2].weight); nn.init.zeros_(s.ce[2].bias); s.W=nn.Parameter(torch.from_numpy(W0['W']).clone()); s.b=nn.Parameter(torch.zeros(len(W0['W']))); s.lt=nn.Parameter(torch.tensor(3.2)); s.im=nn.Linear(768,768,bias=False); nn.init.zeros_(s.im.weight)
    @staticmethod
    def havuzla(t,o,bi,qi):
        with torch.no_grad(): # havuzlama katmanı donuktur; sorgu tek olduğu için ağırlıklar fotoğraf başına bir kez hesaplanır
            h=kafa(); a=h.attention; w,b=a.in_proj_weight,a.in_proj_bias; B=len(t); t_=t.to(w.dtype); cov=F.avg_pool2d(o['mask'].float().sigmoid(),4).flatten(2)
            q=F.linear(h.probe,w[:768],b[:768]).view(1,12,1,64); k=F.linear(t_,w[768:1536],b[768:1536]).view(B,196,12,64).transpose(1,2); v=F.linear(t_,w[1536:],b[1536:]).view(B,196,12,64).transpose(1,2)
            L=((q@k.transpose(-1,-2))/8).float()+(cov+1e-3).log()[:,None]; x=(L.softmax(-1).to(v.dtype)@v).transpose(1,2).reshape(B,-1,768); x=a.out_proj(x[bi,qi]); e=(x+h.mlp(h.layernorm(x))).float()
        return F.normalize(e,dim=-1)
    def ad(s,t,o,bi,qi): return s.havuzla(t,o,bi,qi)+s.ce(o['h'][bi,qi])
    def lojit(s,e): return (F.normalize(e,dim=-1)@s.W.T)*s.lt.exp()+s.b
import torch.nn as nn
def egitim():
    SRC=_A.get('src','hepsi'); FRZ=int(_A.get('frz',0)); OUT=_A['out']; EP=int(_A.get('ep',10)); LR=float(_A.get('lr',2e-4)); BS=128
    if not hasattr(torch,'x'): torch.backends.cuda.matmul.allow_tf32=True
    tr=np.where((sp==0)&(isfr if SRC=='fr' else True))[0]; n=np.diff(off)[tr]; w=np.where(n==1,.3,1.); nk=len(kz['off'])-1; no=len(ke['f']); ix=np.r_[tr,NB+np.arange(nk),NB+nk+np.arange(no)]; ww=np.r_[w/w.sum()*.5,np.full(nk,.42/nk),np.full(no,.08/no)]
    N_=int(_A.get('n',44000)); smp=torch.utils.data.WeightedRandomSampler(ww,N_); K=lambda s:dict(batch_size=BS,collate_fn=col,num_workers=s,pin_memory=True,persistent_workers=True); dl=DataLoader(D2(ix),sampler=smp,drop_last=True,**K(6))
    va=np.where(sp==1)[0]; dv=[DataLoader(D(x),**K(1)) for x in (va[isfr[va]],va[~isfr[va]])]
    m=(M3 if _A.get('m')=='3' else M2)(q=24).cuda(); c=torch.load(O+_A.get('ck','a1')+'.pt',map_location='cuda',weights_only=False); m.a.load_state_dict(c['m'] if 'W' not in c['m'] else {k[2:]:v for k,v in c['m'].items() if k.startswith('a.')}); kafa()
    KT=torch.from_numpy(KB).cuda(); cw=KT.sum(1)>0
    W00=m.W.detach().clone(); g=[{'params':[p for k,p in m.named_parameters() if k in('W',)],'lr':LR*3,'weight_decay':0},{'params':[p for k,p in m.named_parameters() if k!='W'],'lr':LR}]; opt=torch.optim.AdamW(g,weight_decay=.02); S_=EP*len(dl); sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda i:min(1,i/200)*(.5+.5*math.cos(math.pi*min(1,i/S_)))+.01); sc=torch.amp.GradScaler('cuda'); t0=time.time(); ema={k:v.detach().clone() for k,v in m.state_dict().items()}; st=0; print('adım/epok',len(dl),'sentetik',nk,'kendi',no,flush=True)
    # sık sınıflar ağır basmasın: etkin sayının kökü
    for e in range(EP):
        ac={}; m.train()
        for t,T in dl:
            t=t.cuda(non_blocking=True).float()
            if m.training: t=t*(1+.0*t)
            with torch.autocast('cuda',torch.float16): O_=m.a(t,True)
            l=0
            for x in O_: a,d=kayip(x,T); l=l+a
            o=O_[-1]
            with torch.no_grad():
                bx=xyxy(o['box'].float()); B_,Q_=bx.shape[:2]; tb=torch.cat([x[0] for x in T]).cuda().float(); tc=torch.cat([x[3] for x in T]).cuda(); ti=torch.repeat_interleave(torch.arange(B_),torch.tensor([len(x[0]) for x in T])).cuda()
                iou,_=giou(bx.flatten(0,1),tb,True); own_=torch.arange(B_).cuda().repeat_interleave(Q_)[:,None]==ti[None]; v,j=iou.masked_fill(~own_,-1).max(1); v=v.view(B_,Q_); j=j.view(B_,Q_); sk=torch.where(v>.5,o['obj'].float(),torch.full_like(v,-99.)); r_=sk.argsort(1,descending=True).argsort(1); bi,qi=torch.where((v>.5)&(r_<10)); ci=tc[j[bi,qi]]
                k=cw[ci]; bi,qi,ci=bi[k],qi[k],ci[k]
            with torch.autocast('cuda',torch.float16): em=m.ad(t,o,bi,qi)
            L_=m.lojit(em.float()); ka=KT[ci]; ll=-(torch.logsumexp(L_.masked_fill(~ka,-1e4),1)-torch.logsumexp(L_,1)); wc=torch.where(ci>=len(CL),1.5,1.); lc=(ll*wc).mean(); l=l+float(_A.get('wc',2.))*lc+2e-3*((m.W-W00)**2).sum(1).mean()*100
            opt.zero_grad(); sc.scale(l).backward(); sc.unscale_(opt); torch.nn.utils.clip_grad_norm_(m.parameters(),1.); sc.step(opt); sc.update(); sch.step(); st+=1
            with torch.no_grad():
                dc=min(.998,st/(st+50))
                for k_,v_ in m.state_dict().items(): ema[k_].lerp_(v_,1-dc) if v_.dtype.is_floating_point else ema[k_].copy_(v_)
            d['ad']=float(lc); d['isabet']=float(ka.gather(1,L_.argmax(1,True)).float().mean())
            for k_,v_ in d.items(): ac[k_]=ac.get(k_,v_)*.98+v_*.02
            if st in(30,130): print('adım',st,round(time.time()-t0,1),'sn',round(torch.cuda.max_memory_reserved()/1e9,1),'GB',flush=True)
        torch.save({'m':ema,'a':{'q':24}},O+OUT+'.pt'); print(e+1,round(time.time()-t0),'sn',{k:round(v,3) for k,v in ac.items()},flush=True)
        if e==EP-1: cur=None; m.load_state_dict(ema); m.eval(); print('FR',dogrula(m.a,dv[0]),'CA',dogrula(m.a,dv[1]),flush=True)
if __name__=='__main__': egitim()
