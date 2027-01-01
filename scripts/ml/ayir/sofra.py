# Elle kutulanmış Türk sofrası fotoğrafları -> parçalar: kutudan maske (SAM), çoğaltma (kırpma, ayna, renk), SigLIP 2 parçaları
# python sofra.py <çoğaltma sayısı> sofra-egitim.json sofra2-egitim.json | etiket.txt ...   girdi: eval/sofra/egitim ve eval/sofra2/egitim fotoğrafları ; çıktı: tab/tok-s.npy, tab/sofra.npz
# etiket satırı: dosya: kimlik x0 y0 x1 y1; ...  (fotoğraf kenarının yüzdesi). "?" yiyecek var ama uygulamada adı yok. Aynı ad tek bölgedir; ' eklenirse ayrı bölge.
from yol import KOK,DEPO
import sys,os,json,numpy as np,torch
from PIL import Image,ImageOps,ImageEnhance,ImageFilter
from concurrent.futures import ThreadPoolExecutor
E=DEPO+'eval/sofra/'; O=KOK+'tab/'; N=224; G=56; SAM=os.environ.get('SAM','facebook/sam-vit-large')
def gruplar():
    """fotoğraf -> birlikte ayrılacak grup: çekim günü, yoksa fotoğrafı çeken"""
    import glob; Y={f:v[2] for p in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)),'sofra*-egitim.json')) for f,v in json.load(open(p,encoding='utf8'))['gorseller'].items()}
    T={x['f']:(x.get('tarih') or '')[:10] for x in json.load(open(E+'egitim.json',encoding='utf8'))}; return {f:T.get(f) or y for f,y in Y.items()},Y
def oku(p):
    R={}; L=(f'{f[:-4]}: {v[3]}' for f,v in json.load(open(p,encoding='utf8'))['gorseller'].items()) if p.endswith('.json') else open(p,encoding='utf8')
    for l in L:
        l=l.split('#')[0].strip()
        if not l: continue
        f,r=l.split(':',1); R[f+'.jpg']=[(a[0],[float(v)/100 for v in a[1:]]) for a in (x.split() for x in r.split(';')) if len(a)==5]
    return R
yer=lambda f: next(p for p in (E+'egitim/'+f,DEPO+'eval/sofra2/egitim/'+f) if os.path.exists(p))
ac=lambda f: ImageOps.exif_transpose(Image.open(yer(f))).convert('RGB')
liste=lambda p: next(q for q in (os.path.join(os.path.dirname(os.path.abspath(__file__)),p),E+p,p) if os.path.exists(q))
def maskeler(R):
    """Her kutunun maskesi 224x224; hesaplananlar dosyada kalır"""
    Z=E+'maske.npz'; C={}
    if os.path.exists(Z): z=np.load(Z); C=dict(zip(z['k'].tolist(),z['m']))
    an=lambda f,b: f+' '+' '.join(f'{v:.3f}' for v in b); yeni=[f for f,L in R.items() if any(an(f,b) not in C for _,b in L)]
    if yeni:
        from transformers import SamModel,SamProcessor
        m=SamModel.from_pretrained(SAM,torch_dtype=torch.float16).cuda().eval(); pr=SamProcessor.from_pretrained(SAM)
        for f in yeni:
            im=ac(f); W,H=im.size; B=[[b[0]*W,b[1]*H,b[2]*W,b[3]*H] for _,b in R[f]]; i=pr(im,input_boxes=[B],return_tensors='pt').to('cuda'); i['pixel_values']=i['pixel_values'].half(); i['input_boxes']=i['input_boxes'].half()
            with torch.inference_mode(): o=m(**i,multimask_output=True)
            M=pr.image_processor.post_process_masks(o.pred_masks.float().cpu(),i['original_sizes'].cpu(),i['reshaped_input_sizes'].cpu())[0].numpy(); q=o.iou_scores[0].float().cpu().numpy()
            for k,(_,b) in enumerate(R[f]):
                kut=np.zeros((H,W),bool); kut[int(b[1]*H):int(b[3]*H)+1,int(b[0]*W):int(b[2]*W)+1]=True; dol=[(M[k,j]&kut).sum()/kut.sum() for j in range(3)]; j=max(range(3),key=lambda j:q[k,j]+(.25 if dol[j]>.35 else 0)+.1*dol[j]); z=M[k,j]&kut
                if z.sum()<.25*kut.sum(): yy,xx=np.mgrid[0:H,0:W]; z=(((xx/W-(b[0]+b[2])/2)/((b[2]-b[0])/2))**2+((yy/H-(b[1]+b[3])/2)/((b[3]-b[1])/2))**2)<=1  # dağınık yiyecek: elips
                C[an(f,b)]=np.packbits(np.asarray(Image.fromarray((z*255).astype(np.uint8)).resize((N,N),Image.BOX))>127)
        np.savez(Z,k=np.array(list(C)),m=np.stack(list(C.values())))
    X={}
    for f,L in R.items():
        d={}
        for y,b in L: m=np.unpackbits(C[an(f,b)]).reshape(N,N).astype(bool); d[y]=d.get(y,np.zeros((N,N),bool))|m
        k=list(d)
        for i,a in enumerate(k):  # üst üste binen yerde küçük yiyecek üsttedir (pilavın üstündeki fasulye)
            for b in k: 
                if a!=b and d[b].sum()<d[a].sum() and (d[a]&d[b]).sum()>.5*d[b].sum(): d[a]=d[a]&~d[b]
        X[f]=[(y.rstrip("'"),m) for y,m in d.items()]
    return X
def cogalt(a):
    f,L,n,tohum=a; im=ac(f); im.thumbnail((900,900)); W,H=im.size; r=np.random.default_rng(tohum); out=[]; M=[np.pad(m,0) for _,m in L]
    for k in range(n):
        x0,y0,x1,y1=0.,0.,1.,1.
        if k and r.random()<.8: s=r.uniform(.5,1); o=np.exp(r.uniform(-.25,.25)); w=min(1,(s**.5)*o); h=min(1,(s**.5)/o); x0=r.uniform(0,1-w); y0=r.uniform(0,1-h); x1=x0+w; y1=y0+h
        p=im.resize((N,N),Image.BICUBIC,box=(x0*W,y0*H,x1*W,y1*H)); ay=k and r.random()<.5
        if ay: p=ImageOps.mirror(p)
        if k:
            for en,g in ((ImageEnhance.Brightness,.3),(ImageEnhance.Contrast,.25),(ImageEnhance.Color,.3)): p=en(p).enhance(r.uniform(1-g,1+g))
            p=np.clip(np.asarray(p).astype(np.float32)*r.uniform(.9,1.1,3),0,255).astype(np.uint8)
            if r.random()<.15: p=np.asarray(Image.fromarray(p).filter(ImageFilter.GaussianBlur(r.uniform(.4,1.2))))
        B=[];K=[];Y=[]
        for (y,m),q in zip(L,M):
            z=np.asarray(Image.fromarray((q*255).astype(np.uint8)).resize((G*2,G*2),Image.BILINEAR,box=(x0*N,y0*N,x1*N,y1*N)))>127
            if ay: z=z[:,::-1]
            gor=z.sum()/(4*G*G)*(x1-x0)*(y1-y0)/max(1e-6,q.mean())
            if gor<.35 or z.mean()<.0015: continue
            yy,xx=np.where(z); B.append([xx.min()/(2*G),yy.min()/(2*G),(xx.max()+1)/(2*G),(yy.max()+1)/(2*G)]); K.append(np.packbits(np.asarray(Image.fromarray((z*255).astype(np.uint8)).resize((G,G),Image.BOX))>127)); Y.append(y)
        if B: out.append((np.asarray(p),B,K,Y,k))
    return f,out
def bilinen(f): return f
if __name__=='__main__':
    n=int(sys.argv[1]); R={}; [R.update(oku(liste(p))) for p in sys.argv[2:]]; X=maskeler({f:L for f,L in R.items() if L}); IDS=list(np.load(O+'ad-a1.npz')['ids']); kot={y for L in X.values() for y,_ in L if y!='?' and y not in IDS}
    if kot: print('ayırıcıda adı olmayan (? sayılır):',kot)
    from transformers import SiglipVisionModel
    with ThreadPoolExecutor(8) as ex: P=list(ex.map(cogalt,[(f,L,n,i) for i,(f,L) in enumerate(X.items())]))
    D=[(f,*a) for f,o in P for a in o]; T=np.lib.format.open_memmap(O+'tok-s.npy','w+',np.float16,(len(D),196,768)); sg=SiglipVisionModel.from_pretrained('google/siglip2-base-patch16-224',torch_dtype=torch.float16).cuda().eval()
    with torch.inference_mode():
        for i in range(0,len(D),128): x=torch.from_numpy(np.stack([d[1] for d in D[i:i+128]])).cuda().permute(0,3,1,2).half(); T[i:i+len(x)]=sg(pixel_values=(x/255-.5)/.5).last_hidden_state.cpu().numpy()
    T.flush(); ix={k:i for i,k in enumerate(IDS)}; np.savez(O+'sofra.npz',f=np.array([d[0] for d in D]),k=np.array([d[5] for d in D]),off=np.cumsum([0]+[len(d[2]) for d in D]),box=np.array([b for d in D for b in d[2]],np.float32),mask=np.stack([m for d in D for m in d[3]]),y=np.array([ix.get(y,len(IDS)) for d in D for y in d[4]]))
    print(len(X),'fotoğraf',sum(map(len,X.values())),'yiyecek',len(D),'örnek')
