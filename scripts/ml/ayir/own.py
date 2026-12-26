# Kendi 1.152 eğitim fotoğrafımız (tek yemek): bütün fotoğraf + ayırıcının en olası bölgesi. Sınama fotoğrafları (holdout, eval) KULLANILMAZ.
import sys,os,json,numpy as np,torch
sys.path.insert(0,sys.path[0]); from model import *; from olc import *
ck=sys.argv[1]; P=S+'own2/p/hepsi/'; sec=set(json.load(open(R+'scripts/ml/train-set.json',encoding='utf8'))['egitim'])
f=sorted(x for x in os.listdir(P) if x.startswith('train__') and x[7:] in sec)
if not os.path.exists(O+'set-own.npz'):
    from setler import cikar; t,p,w=cikar([P+x for x in f]); np.savez(O+'set-own.npz',t=t,p=p,wh=w,f=np.array(f))
z=np.load(O+'set-own.npz'); f=z['f']; y=np.array([x[7:].rsplit('_',1)[0] for x in f])
c=torch.load(O+ck+'.pt',map_location='cuda',weights_only=False); a=c['a']; m=Ayir(q=int(a.get('q',24)),enc=int(a.get('enc',1)),dec=int(a.get('dec',3))).cuda().eval(); m.load_state_dict(c['m']); E=[];Y=[]
with torch.inference_mode():
    for i in range(0,len(f),64):
        t=torch.from_numpy(z['t'][i:i+64]).cuda().float(); o=m(t); p=o['mask'].sigmoid(); ar=p.mean((2,3)); s=o['obj'].sigmoid()*(ar.clamp(max=.35)); j=s.argmax(1); cov=F.avg_pool2d(p,4).flatten(2)[torch.arange(len(t)),j]
        e=havuz(t,(cov+1e-3).log()); ok=(o['obj'].sigmoid()[torch.arange(len(t)),j]>.25).cpu().numpy(); E+=[F.normalize(torch.from_numpy(z['p'][i:i+64]),dim=-1).numpy(),F.normalize(e,dim=-1).cpu().numpy()[ok]]; Y+=[y[i:i+64],y[i:i+64][ok]]
np.savez(O+f'own-{ck}.npz',e=np.concatenate(E),y=np.concatenate(Y)); print(len(f),'fotoğraf',sum(map(len,Y)),'örnek')
