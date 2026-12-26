# Bölge adlandırma: bölge gömmeleriyle etiket vektörleri (W = bugünkü etiket + fark). "diger:" sınıfları listede olmayan yiyecekleri yutar.
import sys,json,base64,numpy as np,torch,torch.nn.functional as F,time
sys.path.insert(0,sys.path[0]); from olc import *
ck=sys.argv[1]; A=dict(x.split('=') for x in sys.argv[2:]); CAP=int(A.get('cap',300)); LAM=float(A.get('lam',3e-4)); TAU=float(A.get('tau',30)); OWN=float(A.get('own',1.)); SRC=A.get('src','hepsi'); SEED=0
E_=json.load(open(O+'esle.json',encoding='utf8')); cls=json.load(open(O+'indeks.json',encoding='utf8'))['cls']; dz=np.load(O+'diger.npz'); ids=[l['id'] for l in LAB['labels']]+list(dz['ids']); ix={k:i for i,k in enumerate(ids)}
T0=np.concatenate([np.stack([np.frombuffer(base64.b64decode(l['emb']),'<f4') for l in LAB['labels']]),dz['v']]).astype(np.float32)
Y=np.full(len(cls),-1); K=np.zeros((len(cls),len(ids)),bool)
for i,c in enumerate(cls):
    if c in E_['map'] and (SRC=='hepsi' or c.startswith('fr:')): v=E_['map'][c]; Y[i]=ix[v[0]]; K[i,[ix[x] for x in v]]=True
def veri(split=(0,)):
    z=np.load(O+f'bolge-{ck}.npz'); e,m=z['e'],z['m']; s=np.load(O+'indeks.npz')['split'][m[:,0].astype(int)]; k=np.isin(s,split); return e[k].astype(np.float32),m[k]
def egit(verbose=True):
    rng=np.random.default_rng(SEED); e,m=veri(); c=m[:,1].astype(int); y=np.where(c>=0,Y[c],-2); use=[]
    for i in range(len(ids)):
        j=np.where(y==i)[0]; use.append(rng.permutation(j)[:CAP])
    use=np.concatenate(use); bos=rng.permutation(np.where(c<0)[0])[:6000]
    X=torch.from_numpy(e[use]).cuda(); kab=torch.from_numpy(K[c[use]]).cuda(); yy=torch.from_numpy(y[use]).cuda()
    cnt=torch.bincount(yy,minlength=len(ids)).float(); w=1/(cnt[yy]+20); B=torch.from_numpy(e[bos]).cuda()
    # kendi fotoğraflarımız: bütün fotoğraf + en büyük bölge
    o=np.load(O+f'own-{ck}.npz',allow_pickle=True); ow=np.array([ix[f] for f in o['y']]); XO=torch.from_numpy(o['e'].astype(np.float32)).cuda(); yo=torch.from_numpy(ow).cuda(); co=torch.bincount(yo,minlength=len(ids)).float(); wo=OWN/(co[yo]+4)
    T=torch.from_numpy(T0).cuda(); D=torch.zeros_like(T,requires_grad=True); s=w.sum()+wo.sum(); w=w/s; wo=wo/s; TH=torch.full((1,),.04).cuda()
    opt=torch.optim.LBFGS([D],lr=1,max_iter=150,line_search_fn='strong_wolfe')
    def L():
        opt.zero_grad(); W=T+D
        S1=torch.cat([X@W.T,TH.expand(len(X),1)],1)*TAU; l=(-(torch.logsumexp(S1[:,:-1].masked_fill(~kab,-1e4),1)-torch.logsumexp(S1,1))*w).sum()
        S2=torch.cat([XO@W.T,TH.expand(len(XO),1)],1)*TAU; l=l+(F.cross_entropy(S2,yo,reduction='none')*wo).sum()
        S3=torch.cat([B@W.T,TH.expand(len(B),1)],1)*TAU; l=l+.1*F.cross_entropy(S3,torch.full((len(B),),len(ids)).cuda())
        l=l+LAM*(D**2).sum(); l.backward(); return l
    l=opt.step(L); return (T+D).detach(),ids
if __name__=='__main__':
    t=time.time(); W,_=egit(); e,m=veri((1,)); c=m[:,1].astype(int); k=(c>=0)&(Y[np.maximum(c,0)]>=0); s=torch.from_numpy(e[k]).cuda()@W.T; p=s.argmax(1).cpu().numpy(); dg=np.array([i.startswith('diger:') for i in ids]); a=~dg[Y[c[k]]]
    s0=(torch.from_numpy(e[k]).cuda()@torch.from_numpy(T0).cuda().T).argmax(1).cpu().numpy(); ok=lambda p:K[c[k],p]
    print('doğrulama bölgeleri',k.sum(),'uygulama yemeği doğru: önce',round(ok(s0)[a].mean(),3),'sonra',round(ok(p)[a].mean(),3),'| listede olmayan "diğer" kalan: önce',round(dg[s0[~a]].mean(),3),'sonra',round(dg[p[~a]].mean(),3),round(time.time()-t),'sn')
    np.savez(O+f'ad-{ck}.npz',W=W.cpu().numpy(),ids=np.array(ids))
