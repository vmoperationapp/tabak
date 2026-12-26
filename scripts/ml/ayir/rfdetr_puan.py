import sys; sys.argv=['x','out=x']; from egit import *; import egit; from olc import havuz,puanla,LAB; from egit2 import M2
def ap(S_,Bx,Mk,T):
    R=[];n=0
    for i,(tb,hm,tm) in enumerate(T):
        n+=len(tb)
        if not len(tb): continue
        iou,_=giou(torch.tensor(Bx[i]),tb,True); a=torch.tensor(Mk[i]).flatten(1).float(); c=tm.float().flatten(1); it=a@c.T; mi=it/(a.sum(1)[:,None]+c.sum(1)[None]-it).clamp(1); u=set();um=set()
        for j in np.argsort(-S_[i]):
            v=iou[j].clone(); v[list(u)]=-1; k=int(v.argmax()); h=float(v[k])>=.5; u|={k} if h else set(); w=mi[j].clone(); w[list(um)]=-1; k=int(w.argmax()); h2=float(w[k])>=.5; um|={k} if h2 else set(); R.append((float(S_[i][j]),h,h2))
    R.sort(reverse=True); r=[]
    for q in (1,2): h=np.array([x[q] for x in R]); tp=np.cumsum(h); pr=tp/np.arange(1,len(h)+1); rec=tp/n; mp=np.maximum.accumulate(pr[::-1])[::-1]; f1=2*tp/(np.arange(1,len(h)+1)+n); r+=[round(float(np.sum(np.diff(np.r_[0,rec])*mp)),3),round(float(f1.max()),3)]
    return dict(kutu_ap50=r[0],kutu_f1=r[1],maske_ap50=r[2],maske_f1=r[3],thr=round(R[int(f1.argmax())][0],3))
m=M2(q=24).cuda().eval(); m.load_state_dict(torch.load(O+'b1.pt',weights_only=False)['m']); from egit2 import M3; c=M3(q=24); c.load_state_dict(torch.load(O+'c1.pt',map_location='cpu',weights_only=False)['m']); Wo=c.Wo.detach().cuda()
from egit2 import IDS; LI=[l['id'] for l in LAB['labels']]; sel=[list(IDS).index(i) for i in LI]; W=Wo[sel]
z=np.load(O+'rf-fr.npz'); ds=D(z['ix']); X=[ds[i] for i in range(len(ds))]; T=[tuple(torch.from_numpy(np.asarray(y)) for y in x[1:]) for x in X]; tk=torch.from_numpy(np.stack([x[0] for x in X]))
def bizim(t):
    o=[]; 
    with torch.no_grad(): 
        for i in range(0,len(t),64): y=m.a(t[i:i+64].cuda().float()); o.append(((y['obj'].sigmoid()).cpu().numpy(),xyxy(y['box']).cpu().numpy(),(y['mask']>0).cpu().numpy()))
    return [np.concatenate(x) for x in zip(*o)]
rb=lambda b:np.concatenate([b[...,:2]-b[...,2:]/2,b[...,:2]+b[...,2:]/2],-1)
print('FR2022 600 | RF-DETR-seg-nano',ap(z['s'],rb(z['b']),z['m'],T),'| bizim',ap(*bizim(tk),T),flush=True)
for n in('dev','nm'):
    q=np.load(O+f'set-{n}.npz'); r=np.load(O+f'rf-{n}.npz'); f=[str(x) for x in q['f']]; g=[str(x) for x in r['f']]; o=[g.index(x) for x in f]; r={k:r[k][o] for k in 'sbm'}; t=torch.from_numpy(q['t']); s2,_,m2=bizim(t)
    for ad,(ss,mm,ths) in {'RF-DETR':(r['s'],r['m'],(.2,.3,.4,.5)),'bizim':(s2,m2,(.2,.3,.4,.5))}.items():
        out=[]
        for th in ths:
            A={x:[] for x in f}; bi,qi=np.where(ss>=th); M=torch.from_numpy(mm[bi,qi]).float().cuda(); bias=(F.avg_pool2d(M[None],4)[0].flatten(1)+1e-3).log()
            with torch.no_grad(): e=F.normalize(torch.cat([havuz(t[bi[i:i+256]].cuda().float(),bias[i:i+256]) for i in range(0,len(bi),256)]),dim=-1); v,k=(e@W.T).max(-1)
            for b_,v_,k_ in zip(bi,v.tolist(),k.tolist()): A[f[b_]].append(LI[k_])
            x=puanla(n,A); out.append(f'{th}: {x[0]}/{x[1]} +{x[2]}')
        print(n,ad,'(adı eski etiketlerle)',' | '.join(out),flush=True)
