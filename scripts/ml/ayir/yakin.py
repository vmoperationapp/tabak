# Yakın plan etiket vektörleri: uygulamanın kestiği bölge (isolateFood) tek yemek fotoğrafına benzemez; etiket vektörlerinin bu görüntüye göre düzeltilmiş kopyası.
# python yakin.py hazirla sofra-egitim.json [sofra2-egitim.json]   -> tab/yakin.npz (bölge başına 8 çoğaltılmış gömme)
# python yakin.py hazirla2 [sınıf başına en çok]   -> tab/yakin-fr.npz: Food Recognition 2022, CAFSD ve kendi tek yemekli eğitim fotoğraflarımızdan kesilen bölgeler (yalnız eğitim bölümleri)
# python yakin.py dene <lam,tau,yabancı pay,kendi pay>...   -> ayarları fotoğrafçıya ve güne göre 5 katlı çapraz doğrulamayla karşılaştırır
# python yakin.py yaz <lam,tau,yabancı pay,kendi pay> <çıktı.json> [dışarıda bırakılacak fotoğraflar.json]   -> etiket dosyasını 8 bitlik `near` listesiyle yeniden yazar; `labels` aynı kalır (başka dosyadan alınacaksa ETIKET=...)
from yol import KOK,DEPO
import sys,os,json,base64,zlib,re,numpy as np,torch
import torch.nn.functional as F
from PIL import Image,ImageOps
O=KOK+'tab/'; lab=json.load(open(os.environ.get('ETIKET',DEPO+'public/models/tabak-labels-5.json'),encoding='utf8')); IDS=[l['id'] for l in lab['labels']]; T0=np.stack([np.frombuffer(base64.b64decode(l['emb']),'<f4') for l in lab['labels']]); IX={k:i for i,k in enumerate(IDS)}
IKIZ=[set(re.findall(r"'([\w-]+)'",g)) for g in re.findall(r'^  \[(.*)\],$',open(DEPO+'src/data/visionTwins.ts',encoding='utf8').read(),re.M)]; KIN=[[IX[k] for k in next((g for g in IKIZ if i in g),{i}) if k in IX] for i in IDS]
def kes(im,M,i):
    """src/lib/visionCrop.ts isolateFood ile aynı"""
    n=56; W,H=im.size; own=M[i]; yy,xx=np.where(own); l,r,t,b=xx.min(),xx.max(),yy.min(),yy.max(); oth=np.zeros_like(own)
    for j,m in enumerate(M):
        if j!=i: oth|=m
    hide=oth&~own; w=(r+1-l)*W/n; h=(b+1-t)*H/n; s=int(np.ceil(max(w,h)*1.1)); x0=round(l*W/n+(w-s)/2); y0=round(t*H/n+(h-s)/2); out=np.full((s,s,3),128,np.uint8); X=np.arange(s)+x0; Y=np.arange(s)+y0; gx=(X>=0)&(X<W); gy=(Y>=0)&(Y<H); A=np.asarray(im)
    p=A[np.ix_(Y[gy],X[gx])].copy(); p[hide[np.ix_((Y[gy]*n//H),(X[gx]*n//W))]]=128; out[np.ix_(gy,gx)]=p; return Image.fromarray(out).resize((224,224),Image.BICUBIC)
def gom(C):
    from transformers import SiglipVisionModel
    sg=SiglipVisionModel.from_pretrained('google/siglip2-base-patch16-224',torch_dtype=torch.float16).cuda().eval(); E=[]
    with torch.inference_mode():
        for i in range(0,len(C),128): x=torch.from_numpy(np.stack(C[i:i+128])).cuda().permute(0,3,1,2).half(); E.append(F.normalize(sg(pixel_values=(x/255-.5)/.5).pooler_output.float(),dim=1).cpu().numpy())
    return np.concatenate(E)
def _bir(a):
    p,M,L,ay=a
    try: im=ImageOps.exif_transpose(Image.open(p)) if ay else Image.open(p); im.draft('RGB',(1024,1024)); im=im.convert('RGB'); im.thumbnail((1024,1024)); return [(np.asarray(kes(im,M,i)),y) for i,y in L]
    except Exception as e: print(p,e); return []
def hazirla2(EN=60):
    from multiprocessing import Pool
    J=json.load(open(O+'indeks.json',encoding='utf8')); z=np.load(O+'indeks.npz'); c,off,sp,box,hm,mask=(z[k] for k in ('cls','off','split','box','hasmask','mask')); MAP=json.load(open(O+'esle.json',encoding='utf8'))['map']; img=np.repeat(np.arange(len(sp)),np.diff(off)); r=np.random.default_rng(5); sec={}; adet=(box[:,2:]-box[:,:2]).prod(1)
    for k,ad in enumerate(J['cls']):
        if not MAP.get(ad): continue
        q=np.where((c==k)&(sp[img]==0)&(adet>.004))[0]; coklu=np.diff(off)[img[q]]>1; q=np.r_[r.permutation(q[coklu]),r.permutation(q[~coklu])][:EN]
        for i in q: sec.setdefault(int(img[i]),[]).append(int(i))
    def ms(i):
        if hm[i]: return np.unpackbits(mask[i]).reshape(56,56).astype(bool)
        b=(box[i]*56).round().astype(int); m=np.zeros((56,56),bool); m[b[1]:max(b[3],b[1]+1),b[0]:max(b[2],b[0]+1)]=True; return m
    IS=[]
    for g,L in sec.items():
        t=[i for i in range(off[g],off[g+1]) if hm[i] or i in L]; M=[ms(i) for i in t]; L=[(t.index(i),'s:'+J['cls'][c[i]]) for i in L if ms(i).any()]
        if all(hm[i] for i in t): IS.append((KOK+'veri/'+J['img'][g],M,L,False))
        else: IS+=[(KOK+'veri/'+J['img'][g],[M[a]],[(0,y)],False) for a,y in L]  # kutu: komşular örtülmez
    k=np.load(O+'kes-own.npz'); IS+=[(KOK+'own2/p/hepsi/'+f,[np.unpackbits(m).reshape(56,56).astype(bool)],[(0,'k:'+str(y))],True) for f,m,y in zip(k['f'],k['m'],np.load(O+'ad-a1.npz')['ids'][k['y']]) if str(f).startswith('train__') and m.any()]
    with Pool(8) as p: D=[x for o in p.imap(_bir,IS,16) for x in o]
    np.savez(O+'yakin-fr.npz',e=gom([d[0] for d in D]),y=np.array([d[1] for d in D])); print(len(D),'bölge',len({d[1] for d in D}),'sınıf')
def hazirla(L):
    import sofra; from concurrent.futures import ThreadPoolExecutor
    R={}; gr,yz=sofra.gruplar()
    for p in L:
        R.update(sofra.oku(sofra.liste(p)))
    X=sofra.maskeler({f:l for f,l in R.items() if l})
    def bir(a):
        f,l=a; im=sofra.ac(f); im.thumbnail((1024,1024)); M=[np.asarray(Image.fromarray((m*255).astype(np.uint8)).resize((56,56),Image.BOX))>127 for _,m in l]; r=np.random.default_rng(zlib.crc32(f.encode())); o=[]
        for i,(y,_) in enumerate(l):
            if y not in IX or not M[i].any(): continue
            for k in range(8):
                m=[q.copy() for q in M]
                if k: # ayırıcının maskesi elle çizilenden farklıdır: büyüt, küçült, kaydır; komşuların bir kısmı bulunmamış olur
                    dx,dy=r.integers(-2,3,2); m[i]=np.roll(m[i],(dy,dx),(0,1)); z=np.asarray(Image.fromarray((m[i]*255).astype(np.uint8)).resize((56,56),Image.BILINEAR,box=tuple(np.array([0,0,56,56])+r.uniform(-3,3,4).clip([0,0,-3,-3],[3,3,0,0]))))>127; m[i]=z if z.any() else M[i]; m=[q if j==i or r.random()<.7 else np.zeros_like(q) for j,q in enumerate(m)]
                c=kes(im,m,i); o.append((np.asarray(ImageOps.mirror(c) if k%2 else c),IX[y],k,f))
        return o
    with ThreadPoolExecutor(8) as ex: D=[x for o in ex.map(bir,X.items()) for x in o]
    f=np.array([d[3] for d in D]); g=np.array([gr[a] for a in f]); np.savez(O+'yakin.npz',e=gom([d[0] for d in D]),y=np.array([d[1] for d in D]),k=np.array([d[2] for d in D]),f=f,g=g,yazar=np.array([yz[a] for a in f])); print(len(D),'örnek',len(set(f)),'fotoğraf')
DIG=[str(k) for k in np.load(O+'ad-a1.npz')['ids'] if str(k).startswith('diger:')]; HEP=IDS+DIG; HX={k:i for i,k in enumerate(HEP)}
def kabul(y):
    """örnek etiketi -> doğru sayılan vektörler: 's:' veri seti sınıfı, 'k:' kendi fotoğrafımız, sayı: sofra"""
    if y.startswith('s:'): L=MAP[y[2:]]
    else: L=[y[2:]]
    return {HX[q] for k in L for q in ([IDS[j] for j in KIN[IX[k]]] if k in IX else [k])}
def ogren(E,K,w,lam,tau,epk=150):
    """logit = tau·(T0+D)·e ; D'nin karesi cezalı. K: [örnek, vektör] doğru sayılanlar"""
    z=np.load(O+'ad-a1.npz'); B=z['W'][[list(z['ids']).index(k) for k in DIG]]; B=B/np.linalg.norm(B,axis=1,keepdims=True)*np.linalg.norm(T0,axis=1).mean(); T=torch.tensor(np.r_[T0,B].astype('f4')).cuda(); e=torch.tensor(E).cuda(); K=torch.tensor(K).cuda(); w=torch.tensor(w).cuda().float(); w=w/w.sum(); D=torch.zeros_like(T,requires_grad=True); o=torch.optim.LBFGS([D],max_iter=epk,line_search_fn='strong_wolfe')
    def f(): o.zero_grad(); L=tau*(e@(T+D).T); l=-((torch.logsumexp(L.masked_fill(~K,-1e4),1)-torch.logsumexp(L,1))*w).sum()+lam*(D**2).sum(); l.backward(); return l
    o.step(f); return (T+D).detach().cpu().numpy()
def agirlik(K,pay):
    """aynı yemekten çok örnek ağır basmasın: sınıf sayısının kökü; toplam pay"""
    a=K.argmax(1); w=np.bincount(a,minlength=K.shape[1])[a]**-.5; return w/w.sum()*pay
def puan(S,Y): o=(-S).argsort(1)[:,:4]; h=np.array([[v in KIN[y] for v in r] for r,y in zip(o,Y)]); return h[:,0],h.any(1)
def cok(L): K=np.zeros((len(L),len(HEP)),bool); [K.__setitem__((i,list(kabul(y))),True) for i,y in enumerate(L)]; return K
if __name__=='__main__':
    MAP=json.load(open(O+'esle.json',encoding='utf8'))['map']
    if sys.argv[1]=='hazirla': hazirla(sys.argv[2:])
    elif sys.argv[1]=="hazirla2": hazirla2(int(sys.argv[2]) if len(sys.argv)>2 else 200)
    else:
        z=np.load(O+'yakin.npz'); E,Y,k,f,g,yz=(z[a] for a in ('e','y','k','f','g','yazar')); K=cok(['k:'+IDS[i] for i in Y]); kat=np.array([zlib.crc32(a.encode())%5 for a in g]); q=np.load(O+'yakin-fr.npz'); E2=q['e']; K2=cok(q['y'].tolist()); own=np.array([a[0]=='k' for a in q['y']]); tek=np.array(['E4024' in a for a in yz])
        def kur(m,lam,tau,p2,po): return ogren(np.r_[E[m],E2],np.r_[K[m],K2],np.r_[agirlik(K[m],1-p2-po),_w(p2,po)],lam,tau)
        def _w(p2,po): w=np.zeros(len(K2)); w[~own]=agirlik(K2[~own],p2); w[own]=agirlik(K2[own],po); return w
        if sys.argv[1]=='dene':
            t=k==0; yaz=lambda ad,h: print(f'{ad:34s}',*(f'{b} n={m.sum()} ilk {h[0][m].mean():.3f} ilk4 {h[1][m].mean():.3f} |' for b,m in (('E4024',tek[t]),('başkaları',~tek[t])) if m.any()),flush=True); yaz('bugün',puan(E[t]@T0.T,Y[t]))
            for a in sys.argv[2:]:
                lam,tau,p2,po=map(float,a.split(',')); S=np.zeros((t.sum(),len(HEP)),np.float32)
                for c in range(5): W=kur(kat!=c,lam,tau,p2,po); S[kat[t]==c]=E[t][kat[t]==c]@W.T
                yaz(a,puan(S,Y[t]))
                if (~tek).any(): W=kur(tek,lam,tau,p2,po); h=puan(E[t]@W.T,Y[t]); m=~tek[t]; print(f'   yalnız E4024 ile eğitilip başkalarında: ilk {h[0][m].mean():.3f} ilk4 {h[1][m].mean():.3f}',flush=True)
        else:
            lam,tau,p2,po=map(float,sys.argv[2].split(',')); dis=set(json.load(open(sys.argv[4],encoding='utf8'))['gorseller']) if len(sys.argv)>4 else set(); m=np.array([a not in dis for a in f]); W=kur(m,lam,tau,p2,po).astype('<f4'); q=np.abs(W).max(1)/127; json.dump({**lab,'near':[{'id':i,'scale':float(f'{s:.6g}'),'emb':base64.b64encode(np.round(v/s).clip(-127,127).astype(np.int8).tobytes()).decode()} for i,v,s in zip(HEP,W,q)]},open(sys.argv[3],'w'),separators=(',',':')); print(m.sum(),'sofra örneği ->',sys.argv[3])
