# Eğitilmiş ayırıcıyı (b1 ya da c1) Türk sofralarıyla sürdürür. python egit3.py out=b2 ck=b1 [m=3] ep=3 n=20000 lr=5e-5 pay=.3 [ayri=1]
# ayri=1: fotoğrafların beşte biri (aynı gün çekilenler birlikte) eğitime girmez, ölçüm onlarda yapılır. Son ağ ayri=0 ile eğitilir.
import zlib; from egit2 import *; from egit2 import _A
z3=dict(np.load(O+'sofra.npz')); F3=z3['f']; A3={x['f']:x for x in json.load(open(DEPO+'eval/sofra/egitim.json',encoding='utf8'))}; gun=np.array([zlib.crc32((A3.get(f,{}).get('tarih') or f)[:10].encode())%5 for f in F3]); SK=len(CL)
NS=NB+len(kz['off'])-1+len(ke['f']); KB3=np.r_[KB,np.ones((1,len(IDS)),bool)]
class D3(D2):
    def __getitem__(s,j):
        i=int(s.ix[j])
        if i<NS: return super().__getitem__(j)
        if getattr(s,'S3',None) is None: s.S3=np.load(O+'tok-s.npy',mmap_mode='r')
        q=i-NS; a,b=z3['off'][q],z3['off'][q+1]; return np.array(s.S3[q]),z3['box'][a:b],np.ones(b-a,bool),np.unpackbits(z3['mask'][a:b],axis=1).reshape(-1,G,G),z3['y'][a:b].astype(int)+SK
@torch.no_grad()
def olc3(m,dl,esik=.5):
    """Eğitime girmeyen sofralar: yeri bulunan (IoU>.5), adı ilk sırada doğru, ilk 4'te, fazladan bölge"""
    m.eval(); n=yer=adl=ad=ad4=fz=0; sel=torch.tensor([i for i,k in enumerate(IDS) if not str(k).startswith('diger:')]).cuda(); KT=torch.from_numpy(KB3).cuda()
    for t,T in dl:
        t=t.cuda().float()
        with torch.autocast('cuda',torch.float16): o=m.a(t)
        P=o['obj'].float().sigmoid(); M=o['mask'].float().sigmoid()>.5
        for i,(tb,hm,tm,c) in enumerate(T):
            g=tm.cuda()>0; q=torch.where(P[i]>esik)[0]; q=q[P[i][q].argsort(descending=True)]; n+=len(g); used=set(); son=[]
            for u in q.tolist():
                if all(float((M[i,u]&M[i,v]).sum())/max(1,min(float(M[i,u].sum()),float(M[i,v].sum())))<.6 for v in son): son.append(u)
            if not son: continue
            k=torch.tensor(son).cuda(); a=M[i,k].flatten(1).float(); b=g.flatten(1).float(); it=a@b.T; iou=it/(a.sum(1)[:,None]+b.sum(1)[None]-it).clamp(1)
            with torch.autocast('cuda',torch.float16): e=m.ad(t[i:i+1],{k_:v[i:i+1] for k_,v in o.items()},torch.zeros_like(k),k)
            L=m.lojit(e.float())[:,sel].argsort(1,descending=True)[:,:4]
            for u in range(len(k)):
                v,j=iou[u].max(0); j=int(j)
                if float(v)<.5 or j in used: fz+=1; continue
                used.add(j); yer+=1; kb=KT[int(c[j])]
                if int(c[j])-SK<len(IDS) and not str(IDS[int(c[j])-SK]).startswith('diger:'): adl+=1; h=kb[sel[L[u]]]; ad+=bool(h[0]); ad4+=bool(h.any())
    m.train(); return dict(yiyecek=n,yer=yer,adli=adl,ad=ad,ilk4=ad4,fazla=fz)
def sur():
    EP=int(_A.get('ep',3)); LR=float(_A.get('lr',5e-5)); BS=128; AY=int(_A.get('ayri',1)); pay=float(_A.get('pay',.3)); N_=int(_A.get('n',20000)); torch.backends.cuda.matmul.allow_tf32=True
    tr=np.where(sp==0)[0]; n=np.diff(off)[tr]; w=np.where(n==1,.3,1.); nk=len(kz['off'])-1; no=len(ke['f']); s3=np.where((gun!=0)|(AY==0))[0]; ix=np.r_[tr,NB+np.arange(nk),NB+nk+np.arange(no),NS+s3]; r=1-pay; ww=np.r_[w/w.sum()*.5*r,np.full(nk,.42*r/nk),np.full(no,.08*r/no),np.full(len(s3),pay/len(s3))]
    K=lambda s:dict(batch_size=BS,collate_fn=col,num_workers=s,pin_memory=True,persistent_workers=True); dl=DataLoader(D3(ix),sampler=torch.utils.data.WeightedRandomSampler(ww,N_),drop_last=True,**K(6)); dv=DataLoader(D3(NS+np.where((gun==0)&(z3['k']==0))[0]),batch_size=32,collate_fn=col)
    va=np.where(sp==1)[0]; va=va[isfr[va]][::3]; vf=DataLoader(D(va),**K(1)); m=(M3 if _A.get('m')=='3' else M2)(q=24).cuda(); m.load_state_dict(torch.load(O+_A['ck']+'.pt',map_location='cuda',weights_only=False)['m']); kafa(); KT=torch.from_numpy(KB3).cuda(); cw=KT.sum(1)>0
    print('önce',olc3(m,dv),'FR',dogrula(m.a,vf),flush=True); W00=m.W.detach().clone(); g=[{'params':[m.W],'lr':LR*3,'weight_decay':0},{'params':[p for k,p in m.named_parameters() if k!='W'],'lr':LR}]; opt=torch.optim.AdamW(g,weight_decay=.02); S_=EP*len(dl); sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda i:min(1,(i+1)/60)*(.5+.5*math.cos(math.pi*min(1,i/S_)))+.01); sc=torch.amp.GradScaler('cuda'); ema={k:v.detach().clone() for k,v in m.state_dict().items()}; st=0; t0=time.time()
    for e in range(EP):
        m.train(); ac={}
        for t,T in dl:
            t=t.cuda(non_blocking=True).float()
            with torch.autocast('cuda',torch.float16): O_=m.a(t,True)
            l=0
            for x in O_: a,d=kayip(x,T); l=l+a
            o=O_[-1]
            with torch.no_grad():
                bx=xyxy(o['box'].float()); B_,Q_=bx.shape[:2]; tb=torch.cat([x[0] for x in T]).cuda().float(); tc=torch.cat([x[3] for x in T]).cuda(); ti=torch.repeat_interleave(torch.arange(B_),torch.tensor([len(x[0]) for x in T])).cuda()
                iou,_=giou(bx.flatten(0,1),tb,True); own_=torch.arange(B_).cuda().repeat_interleave(Q_)[:,None]==ti[None]; v,j=iou.masked_fill(~own_,-1).max(1); v=v.view(B_,Q_); j=j.view(B_,Q_); sk=torch.where(v>.5,o['obj'].float(),torch.full_like(v,-99.)); r_=sk.argsort(1,descending=True).argsort(1); bi,qi=torch.where((v>.5)&(r_<10)); ci=tc[j[bi,qi]]; k=cw[ci]; bi,qi,ci=bi[k],qi[k],ci[k]
            with torch.autocast('cuda',torch.float16): em=m.ad(t,o,bi,qi)
            L_=m.lojit(em.float()); ka=KT[ci]; ll=-(torch.logsumexp(L_.masked_fill(~ka,-1e4),1)-torch.logsumexp(L_,1)); wc=torch.where(ci>=SK,1.5,1.); lc=(ll*wc).mean(); l=l+2.*lc+2e-3*((m.W-W00)**2).sum(1).mean()*100
            opt.zero_grad(); sc.scale(l).backward(); sc.unscale_(opt); torch.nn.utils.clip_grad_norm_(m.parameters(),1.); sc.step(opt); sc.update(); sch.step(); st+=1
            with torch.no_grad():
                dc=min(.99,st/(st+20))
                for k_,v_ in m.state_dict().items(): ema[k_].lerp_(v_,1-dc) if v_.dtype.is_floating_point else ema[k_].copy_(v_)
            d['ad']=float(lc)
            for k_,v_ in d.items(): ac[k_]=ac.get(k_,v_)*.97+v_*.03
        cur={k:v.detach().clone() for k,v in m.state_dict().items()}; m.load_state_dict(ema); print(e+1,round(time.time()-t0),'sn',{k:round(v,3) for k,v in ac.items()},olc3(m,dv),flush=True)
        if e==EP-1: print('FR',dogrula(m.a,vf),flush=True)
        torch.save({'m':ema,'a':{'q':24}},O+_A['out']+'.pt'); m.load_state_dict(cur)
if __name__=='__main__': sur()
