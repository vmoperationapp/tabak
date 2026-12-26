from yol import KOK,DEPO
import sys,time,json,math,numpy as np,torch,torch.nn.functional as F
from torch.utils.data import Dataset,DataLoader
from scipy.optimize import linear_sum_assignment as LSA
sys.path.insert(0,sys.path[0]); from model import *
O=KOK+'tab/'
A=dict(x.split('=') for x in sys.argv[1:] if '=' in x); EP=int(A.get('ep',12)); OUT=A.get('out','a1'); SRC=A.get('src','hepsi'); BS=128; LR=float(A.get('lr',3e-4))
Z=np.load(O+'indeks.npz'); off,box,hasm,mask,sp=Z['off'],Z['box'],Z['hasmask'],Z['mask'],Z['split']; I=json.load(open(O+'indeks.json',encoding='utf8'))['img']
isfr=np.array([x.startswith('fr/') for x in I]); G=56
class D(Dataset):
    def __init__(s,ix): s.ix=ix; s.T=None
    def __len__(s): return len(s.ix)
    def __getitem__(s,k):
        if s.T is None: s.T=np.load(O+'tok.npy',mmap_mode='r')
        i=s.ix[k]; a,b=off[i],off[i+1]; bb=box[a:b]; wh=bb[:,2:]-bb[:,:2]; ok=wh.prod(1)>.0008
        return np.array(s.T[i]),bb[ok],hasm[a:b][ok],np.unpackbits(mask[a:b][ok],axis=1).reshape(-1,G,G)
def col(L): return torch.from_numpy(np.stack([x[0] for x in L])),[tuple(torch.from_numpy(np.asarray(y)) for y in x[1:]) for x in L]
def dice(p,t): p=p.flatten(1); t=t.flatten(1); return 1-(2*(p*t).sum(1)+1)/(p.sum(1)+t.sum(1)+1)
def kayip(out,T):
    B,Q=out['obj'].shape; L={}; bx=xyxy(out['box'].float()); n=[len(t[0]) for t in T]; tb=torch.cat([t[0] for t in T]).cuda().float(); hm=torch.cat([t[1] for t in T]).cuda(); tm=torch.cat([t[2] for t in T]).cuda().float()
    with torch.no_grad():
        p=out['obj'].float().sigmoid().flatten(); _,g=giou(bx.flatten(0,1),tb,True); C=-2*p[:,None]-2*g+4*torch.cdist(bx.flatten(0,1),tb,1); C=C.view(B,Q,-1).cpu().numpy()
    qi=[];ti=[];s=0
    for b in range(B):
        r,c=LSA(C[b,:,s:s+n[b]]); qi+=(r+b*Q).tolist(); ti+=(c+s).tolist(); s+=n[b]
    qi=torch.tensor(qi).cuda(); ti=torch.tensor(ti).cuda(); N=max(1,len(qi)); t=torch.zeros(B*Q).cuda(); mb=bx.flatten(0,1)[qi]; iou,g=giou(mb,tb[ti]); t[qi]=1
    o=out['obj'].float().flatten(); pr=o.sigmoid(); L['obj']=2*(F.binary_cross_entropy_with_logits(o,t,reduction='none')*(t*.6+(1-t)*.4)*(t-pr).abs()**1.5).sum()/N*2
    L['box']=3*(mb-tb[ti]).abs().sum(1).mean()+1.5*(1-g).mean()
    ml=out['mask'].float().flatten(0,1)[qi]; h=hm[ti]; mp=ml.sigmoid()
    if h.any(): L['mask']=2*dice(mp[h],tm[ti][h]).mean()+3*F.binary_cross_entropy_with_logits(ml[h],tm[ti][h],reduction='none').mean()
    with torch.no_grad(): miou=((mp>.5)&(tm[ti]>.5)).flatten(1).sum(1)/((mp>.5)|(tm[ti]>.5)).flatten(1).sum(1).clamp(1); q=torch.where(h,miou.float(),iou)
    if (~h).any():  # kutudan zayıf gözetim: maskenin izdüşümü kutuya uymalı
        g_=(torch.arange(G).cuda()+.5)/G; b_=tb[ti][~h]; X=((g_[None]>b_[:,:1])&(g_[None]<b_[:,2:3])).float(); Y=((g_[None]>b_[:,1:2])&(g_[None]<b_[:,3:4])).float(); k=mp[~h]; L['proj']=dice(k.amax(1),X).mean()+dice(k.amax(2),Y).mean()
    L['iou']=F.binary_cross_entropy_with_logits(out['iou'].float().flatten()[qi],q)
    return sum(L.values()),{k:float(v) for k,v in L.items()}
@torch.no_grad()
def dogrula(m,dl):
    m.eval(); R=[];n=0
    for t,T in dl:
        with torch.autocast('cuda',torch.float16): o=m(t.cuda().float())
        s=(o['obj'].float().sigmoid()*o['iou'].float().sigmoid()).cpu(); b=xyxy(o['box'].float()).cpu(); mk=(o['mask'].float()>0).cpu()
        for i,(tb,hm,tm) in enumerate(T):
            n+=len(tb); 
            if not len(tb): continue
            iou,_=giou(b[i],tb,True); 
            if hm.all(): a=mk[i].flatten(1).float(); c=tm.float().flatten(1); it=a@c.T; miou=it/(a.sum(1)[:,None]+c.sum(1)[None]-it).clamp(1)
            else: miou=iou*0
            used=set();um=set()
            for j in s[i].argsort(descending=True).tolist():
                v=iou[j].clone(); v[list(used)]=-1; k=int(v.argmax()); hit=float(v[k])>=.5
                if hit: used.add(k)
                w=miou[j].clone(); w[list(um)]=-1; k=int(w.argmax()); hi2=float(w[k])>=.5
                if hi2: um.add(k)
                R.append((float(s[i,j]),hit,hi2))
    R.sort(reverse=True); a=np.array([x[1] for x in R]); b_=np.array([x[2] for x in R]); r=[]
    for h in (a,b_): tp=np.cumsum(h); pr=tp/np.arange(1,len(h)+1); rec=tp/n; mp=np.maximum.accumulate(pr[::-1])[::-1]; r.append(float(np.sum(np.diff(np.r_[0,rec])*mp)))
    f1=2*np.cumsum(a)/(np.arange(1,len(a)+1)+n); k=int(f1.argmax()); m.train(); return dict(ap50=round(r[0],3),map50=round(r[1],3),f1=round(float(f1[k]),3),thr=round(R[k][0],3))
if __name__=='__main__':
    torch.backends.cuda.matmul.allow_tf32=True
    tr=np.where((sp==0)&(isfr if SRC=='fr' else True))[0]; rng=np.random.default_rng(0); va=np.where(sp==1)[0]; vf=va[isfr[va]]; vc=va[~isfr[va]]
    # aynı nesne sayısı dengelensin: tek yiyecekli fotoğraflar seyreltilir
    n=np.diff(off)[tr]; w=np.where(n==1,.35,1.); K=lambda s:dict(batch_size=BS,collate_fn=col,num_workers=s,pin_memory=True,persistent_workers=True)
    smp=torch.utils.data.WeightedRandomSampler(w,int(w.sum())); dl=DataLoader(D(tr),sampler=smp,drop_last=True,**K(6)); dv=[DataLoader(D(x),**K(1)) for x in (vf,vc)]
    m=Ayir(q=int(A.get('q',24)),enc=int(A.get('enc',1)),dec=int(A.get('dec',3))).cuda(); print('parametre',sum(p.numel() for p in m.parameters())/1e6,'M; eğitim',len(tr),'adım/epok',len(dl),flush=True)
    opt=torch.optim.AdamW(m.parameters(),LR,weight_decay=.02); S=EP*len(dl); sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda i:min(1,i/300)*(.5+.5*math.cos(math.pi*min(1,i/S)))+.01); sc=torch.amp.GradScaler('cuda'); t0=time.time()
    ema={k:v.detach().clone() for k,v in m.state_dict().items()}; st=0
    for e in range(EP):
        ac={}
        for t,T in dl:
            t=t.cuda(non_blocking=True).float()
            with torch.autocast('cuda',torch.float16): o=m(t,True)
            l=0
            for x in o: a,d=kayip(x,T); l=l+a
            opt.zero_grad(); sc.scale(l).backward(); sc.unscale_(opt); torch.nn.utils.clip_grad_norm_(m.parameters(),1.); sc.step(opt); sc.update(); sch.step(); st+=1
            with torch.no_grad():
                dc=min(.999,st/(st+100))
                for k,v in m.state_dict().items(): ema[k].lerp_(v,1-dc) if v.dtype.is_floating_point else ema[k].copy_(v)
            for k,v in d.items(): ac[k]=ac.get(k,0)*.98+v*.02
        if e%2==1 or e==EP-1:
            cur={k:v.clone() for k,v in m.state_dict().items()}; m.load_state_dict(ema); r=[dogrula(m,x) for x in dv]; torch.save({'m':ema,'a':A},O+OUT+'.pt'); m.load_state_dict(cur); print(e+1,round(time.time()-t0),'sn',{k:round(v,3) for k,v in ac.items()},'FR',r[0],'CA',r[1],flush=True)
