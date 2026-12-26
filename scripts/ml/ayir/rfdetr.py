# RF-DETR-seg-nano'yu (Apache-2.0) tek sınıf "yiyecek" için ince ayarlar. PYTHONPATH=tf5
from yol import KOK,DEPO
import sys,json,time,math,numpy as np,torch,os
from PIL import Image,ImageDraw
from torch.utils.data import Dataset,DataLoader
S=KOK; O=S+'tab/'; V=S+'veri/'; N=312; MM=156
import importlib.util as _iu; _f=_iu.find_spec; _iu.find_spec=lambda n,*a: None if n.startswith('torchaudio') else _f(n,*a)
from transformers import RfDetrForInstanceSegmentation as RF
Z=np.load(O+'indeks.npz'); I=json.load(open(O+'indeks.json',encoding='utf8'))['img']; off,box,sp=Z['off'],Z['box'],Z['split']; isfr=np.array([x.startswith('fr/') for x in I])
MEAN=torch.tensor([.485,.456,.406])[None,:,None,None].cuda() if torch.cuda.is_available() else None; STD=torch.tensor([.229,.224,.225])[None,:,None,None].cuda() if torch.cuda.is_available() else None
def maskeler(p):
    import base64,zlib,io
    j=json.load(open(V+p.replace('/img/','/ann/')+'.json')); W,H=j['size']['width'],j['size']['height']; r=[]
    for o in j['objects']:
        m=Image.new('L',(MM,MM)); q=ImageDraw.Draw(m)
        if o['geometryType']=='polygon':
            e=[(x*MM/W,y*MM/H) for x,y in o['points']['exterior']]
            if len(e)<3: continue
            q.polygon(e,fill=1)
            for h in o['points'].get('interior',[]):
                if len(h)>2: q.polygon([(x*MM/W,y*MM/H) for x,y in h],fill=0)
        else:
            b=Image.open(io.BytesIO(zlib.decompress(base64.b64decode(o['bitmap']['data'])))).convert('RGBA').split()[3]; f=Image.new('L',(W,H)); f.paste(b,tuple(o['bitmap']['origin'])); m=f.resize((MM,MM),Image.BILINEAR).point(lambda v:int(v>127))
        z=np.asarray(m)>0
        if z.sum()>20: r.append(z)
    return np.stack(r) if r else np.zeros((0,MM,MM),bool)
class D(Dataset):
    def __init__(s,ix,tr): s.ix=ix; s.tr=tr
    def __len__(s): return len(s.ix)
    def __getitem__(s,k):
        p=I[s.ix[k]]; im=Image.open(V+p); im.draft('RGB',(N,N)); im=np.asarray(im.convert('RGB').resize((N,N),Image.BILINEAR)); m=maskeler(p)
        if s.tr and np.random.rand()<.5: im=im[:,::-1]; m=m[:,:,::-1]
        if s.tr and np.random.rand()<.5: im=im.transpose(1,0,2); m=m.transpose(0,2,1)
        ys=m.any(2); xs=m.any(1); b=[]
        for y,x in zip(ys,xs): a,c=np.where(y)[0][[0,-1]]; d,e=np.where(x)[0][[0,-1]]; b.append([(d+e+1)/2/MM,(a+c+1)/2/MM,(e+1-d)/MM,(c+1-a)/MM])
        return torch.from_numpy(im.copy()),{'class_labels':torch.zeros(len(b),dtype=torch.long),'boxes':torch.tensor(b,dtype=torch.float32).view(-1,4),'masks':torch.from_numpy(m.copy())}
def col(L): return torch.stack([x for x,_ in L]),[y for _,y in L]
if __name__=='__main__':
    EP,BS=int(sys.argv[1]),int(sys.argv[2]); lim=int(sys.argv[3]) if len(sys.argv)>3 else 0
    torch.backends.cuda.matmul.allow_tf32=True; m=RF.from_pretrained('Roboflow/rf-detr-seg-nano',num_labels=1,ignore_mismatched_sizes=True).cuda().train(); print(sum(p.numel() for p in m.parameters())/1e6,'M')
    tr=np.where((sp==0)&isfr)[0]; n=np.diff(off)[tr]; w=np.where(n==1,.35,1.); smp=torch.utils.data.WeightedRandomSampler(w,int(w.sum())); dl=DataLoader(D(tr,True),BS,sampler=smp,drop_last=True,num_workers=8,collate_fn=col,pin_memory=True,persistent_workers=True)
    bb=[p for k,p in m.named_parameters() if 'backbone' in k]; oth=[p for k,p in m.named_parameters() if 'backbone' not in k]; opt=torch.optim.AdamW([{'params':bb,'lr':3e-5},{'params':oth,'lr':1.5e-4}],weight_decay=1e-4); T=lim or EP*len(dl); sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda i:min(1,(i+1)/200)*(.5+.5*math.cos(math.pi*min(1,i/T)))+.01); t0=time.time(); ac=0; st=0; print('adım/epok',len(dl),flush=True)
    ema={k:v.detach().clone() for k,v in m.state_dict().items()}
    for e in range(EP):
        for x,L in dl:
            x=(x.cuda(non_blocking=True).permute(0,3,1,2).float()/255-MEAN)/STD; L=[{k:v.cuda(non_blocking=True) for k,v in y.items()} for y in L]
            for y in L: y['masks']=y['masks'].float()
            with torch.autocast('cuda',torch.bfloat16): l=m(pixel_values=x,labels=L).loss
            opt.zero_grad(); l.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(),.1); opt.step(); sch.step(); st+=1; ac=ac*.98+float(l)*.02
            dc=min(.999,st/(st+50))
            with torch.no_grad():
                for k,v in m.state_dict().items(): ema[k].lerp_(v,1-dc) if v.dtype.is_floating_point else ema[k].copy_(v)
            if st%100==0: print(e,st,round(ac,2),round(time.time()-t0),'sn',round(torch.cuda.max_memory_allocated()/1e9,1),'GB',flush=True)
            if lim and st>=lim: torch.save(ema,O+'rf.pt'); print('bitti',round(time.time()-t0),'sn',flush=True); os._exit(0)
        torch.save(ema,O+'rf.pt'); print('epok',e+1,round(time.time()-t0),'sn',flush=True)
