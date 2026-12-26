# Sentetik tepsiler: kendi tek yemekli eğitim fotoğraflarımızdan ve FR2022'den kesilen yiyecekler, tabak/tepsi zeminine dizilir. Parçaları doğrudan önbelleğe yazılır.
from yol import KOK,DEPO
import sys,os,json,time,numpy as np,torch
from PIL import Image,ImageDraw,ImageFilter,ImageEnhance,ImageOps
from multiprocessing import Pool
S=KOK; O=S+'tab/'; V=S+'veri/'; OWN=S+'own2/p/hepsi/'; N=336; G=56; MX=8
_c={}
def yukle():
    if _c: return _c
    z=np.load(O+'kes-own.npz',allow_pickle=True); _c['of'],_c['oy'],_c['om'],_c['ob']=z['f'],z['y'],z['m'],z['b']
    e=json.load(open(O+'esle.json',encoding='utf8')); I=json.load(open(O+'indeks.json',encoding='utf8')); q=np.load(O+'indeks.npz'); _c['img']=I['img']; ids=list(np.load(O+'ad-a1.npz')['ids']); ix={k:i for i,k in enumerate(ids)}
    y=np.array([ix[e['map'][c][0]] if c in e['map'] and c.startswith('fr:') else -1 for c in I['cls']]); k=np.where((q['split'][np.searchsorted(q['off'],np.arange(len(q['cls'])),'right')-1]==0)&q['hasmask']&(y[q['cls']]>=0))[0]; im=np.searchsorted(q['off'],k,'right')-1; b=q['box'][k]; ar=(b[:,2:]-b[:,:2]).prod(1); k,im=k[ar>.04],im[ar>.04]
    _c.update(fk=k,fi=im,fy=y[q['cls'][k]],fb=q['box'][k],fm=q['mask'][k]); _c['fc']=[np.where(_c['fy']==i)[0] for i in np.unique(_c['fy'])]; tr=np.array([not i.startswith(('us-','dy-')) for i in ids]); u=np.unique(_c['oy']); _c['ot']=[np.where(_c['oy']==i)[0] for i in u if tr[i]]; _c['od']=[np.where(_c['oy']==i)[0] for i in u if not tr[i]]
    return _c
def parca(rng):
    c=yukle(); r=rng.random()
    if r<.8: L=c['ot'] if r<.62 else c['od']; a=L[rng.integers(len(L))]; j=a[rng.integers(len(a))]; p=OWN+str(c['of'][j]); y,m,b=c['oy'][j],c['om'][j],c['ob'][j]
    else: a=c['fc'][rng.integers(len(c['fc']))]; j=a[rng.integers(len(a))]; p=V+c['img'][c['fi'][j]]; y,m,b=c['fy'][j],c['fm'][j],c['fb'][j]
    im=Image.open(p); im.draft('RGB',(512,512)); im=im.convert('RGB'); W,H=im.size; M=Image.fromarray(np.unpackbits(m).reshape(G,G)*255).resize((W,H),Image.BILINEAR); bx=tuple(int(v) for v in (b[0]*W,b[1]*H,b[2]*W,b[3]*H))
    if bx[2]-bx[0]<12 or bx[3]-bx[1]<12: return parca(rng)
    im=im.crop(bx); M=M.crop(bx)
    if rng.random()<.5: im,M=ImageOps.mirror(im),ImageOps.mirror(M)
    im=ImageEnhance.Brightness(im).enhance(rng.uniform(.75,1.2)); im=ImageEnhance.Color(im).enhance(rng.uniform(.8,1.2)); k=int(rng.integers(0,4)) if rng.random()<.3 else 0
    if k: im,M=im.rotate(90*k,expand=True),M.rotate(90*k,expand=True)
    return im,M,int(y)
def zemin(rng):
    c=yukle(); r=rng.random()
    if r<.55:
        im=Image.open(V+c['img'][rng.integers(len(c['img']))]); im.draft('RGB',(N,N)); im=im.convert('RGB').resize((N,N)).filter(ImageFilter.GaussianBlur(rng.uniform(18,45)))
        return im
    a=np.ones((N,N,3))*rng.choice([[235,235,230],[190,195,200],[150,110,75],[90,60,40],[60,70,80],[220,205,180],[180,40,40],[40,80,60]])*rng.uniform(.8,1.1); a+=np.cumsum(rng.normal(0,1.2,(N,1,3)),0)*(r<.8)+rng.normal(0,4,(N,N,1)); return Image.fromarray(a.clip(0,255).astype(np.uint8))
def tepsi(seed):
    rng=np.random.default_rng(seed); im=zemin(rng); n=int(rng.choice([1,2,3,4,5,6,7,8],p=[.08,.17,.2,.2,.15,.1,.06,.04])); Y=[];B=[];K=[]
    if rng.random()<.6: # ızgara düzeni
        g=2 if n<=4 else 3; cel=[(i,j) for i in range(g) for j in range(g)]; rng.shuffle(cel); yer=[((j+.5+rng.uniform(-.08,.08))/g,(i+.5+rng.uniform(-.08,.08))/g,rng.uniform(.7,1.05)/g) for i,j in cel[:n]]
    else: # büyük bir yemek, çevresinde küçükler
        yer=[(rng.uniform(.35,.65),rng.uniform(.35,.65),rng.uniform(.5,.8))]
        for _ in range(n-1): t=rng.uniform(0,6.28); yer.append((.5+.38*np.cos(t)+rng.uniform(-.05,.05),.5+.38*np.sin(t)+rng.uniform(-.05,.05),rng.uniform(.16,.36)))
    top=np.zeros((N,N),np.int16)-1
    for x,y,s in yer:
        P,M,c=parca(rng); k=s*N/max(P.size); w,h=max(8,int(P.size[0]*k)),max(8,int(P.size[1]*k)); P=P.resize((w,h),Image.BICUBIC); M=M.resize((w,h),Image.BILINEAR); x0,y0=int(x*N-w/2),int(y*N-h/2)
        if rng.random()<.45: # altına tabak
            d=rng.uniform(1.12,1.35); q=ImageDraw.Draw(im); cx,cy=x0+w/2,y0+h/2; q.ellipse((cx-w*d/2,cy-h*d/2,cx+w*d/2,cy+h*d/2),fill=tuple(int(v) for v in (np.array([245,244,240])*rng.uniform(.8,1.03)).clip(0,255)))
        if rng.random()<.25: M=Image.new('L',(w,h),0); ImageDraw.Draw(M).ellipse((0,0,w-1,h-1),fill=255)
        im.paste(P,(x0,y0),M.filter(ImageFilter.GaussianBlur(rng.uniform(.3,1.5)))); f=Image.new('L',(N,N)); f.paste(M,(x0,y0)); top[np.asarray(f)>127]=len(Y); Y.append(c); K.append((np.asarray(f)>127).sum())
    if rng.random()<.3: im=im.filter(ImageFilter.GaussianBlur(rng.uniform(.3,1.2)))
    out=[]
    for i,c in enumerate(Y):
        z=top==i
        if z.sum()<.35*max(1,K[i]) or z.sum()<120: continue
        ys,xs=np.where(z); out.append((c,(xs.min()/N,ys.min()/N,(xs.max()+1)/N,(ys.max()+1)/N),np.packbits(np.asarray(Image.fromarray((z*255).astype(np.uint8)).resize((G,G),Image.BOX))>127)))
    return np.asarray(im.resize((224,224),Image.BICUBIC)),out
if __name__=='__main__':
    if sys.argv[1]=='kes':
        sys.path.insert(0,O); sys.argv=[sys.argv[0]]; from model import *
        z=np.load(O+'set-own.npz'); ids=list(np.load(O+'ad-a1.npz')['ids']); c=torch.load(O+'a1.pt',map_location='cuda',weights_only=False); m=Ayir().cuda().eval(); m.load_state_dict(c['m']); R=[[],[],[],[]]
        with torch.inference_mode():
            for i in range(0,len(z['f']),64):
                o=m(torch.from_numpy(z['t'][i:i+64]).cuda().float()); p=o['mask'].sigmoid()>.5; ar=p.float().mean((2,3)); s=o['obj'].sigmoid()*(ar.clamp(max=.35)); j=s.argmax(1); b=xyxy(o['box']).clamp(0,1)
                for k in range(len(j)):
                    if o['obj'].sigmoid()[k,j[k]]<.25 or ar[k,j[k]]<.05: continue
                    f=str(z['f'][i+k]); R[0].append(f); R[1].append(ids.index(f[7:].rsplit('_',1)[0])); R[2].append(np.packbits(p[k,j[k]].cpu().numpy())); R[3].append(b[k,j[k]].cpu().numpy())
        np.savez(O+'kes-own.npz',f=np.array(R[0]),y=np.array(R[1]),m=np.array(R[2]),b=np.array(R[3])); print(len(R[0]),'kesit',len(set(R[1])),'yemek')
    elif sys.argv[1]=='bak':
        with Pool(8) as p: L=p.map(tepsi,range(24))
        w=Image.new('RGB',(8*228,3*228)); [w.paste(Image.fromarray(a),(i%8*228,i//8*228)) for i,(a,_) in enumerate(L)]; w.save(O+'kolaj.jpg'); print([len(b) for _,b in L])
    else:
        from transformers import SiglipVisionModel
        T=int(sys.argv[1]); m=SiglipVisionModel.from_pretrained('google/siglip2-base-patch16-224',torch_dtype=torch.float16).cuda().eval(); t0=time.time(); tok=np.lib.format.open_memmap(O+'tok-k.npy','w+',np.float16,(T,196,768)); off=[0];Y=[];B=[];M=[];buf=[];n=0
        def bas():
            global n
            x=torch.from_numpy(np.stack(buf)).cuda().permute(0,3,1,2).half()
            with torch.inference_mode(): tok[n:n+len(buf)]=m(pixel_values=(x/255-.5)/.5).last_hidden_state.cpu().numpy()
            n+=len(buf); buf.clear()
        with Pool(10) as p:
            for a,o in p.imap(tepsi,range(1000,1000+T),16):
                buf.append(a); [ (Y.append(c),B.append(b),M.append(k)) for c,b,k in o ]; off.append(len(Y))
                if len(buf)==128: bas()
                if len(off)%5000==0: print(len(off),round(time.time()-t0),'sn',flush=True)
        if buf: bas()
        tok.flush(); np.savez(O+'kolaj.npz',off=np.array(off),y=np.array(Y,np.int16),box=np.array(B,np.float32),mask=np.array(M)); print('bitti',n,len(Y),round(time.time()-t0),'sn')
