# FR2022 (çokgen/bitmap) ve CAFSD (kutu) etiketlerini tek dizine çevirir
from yol import KOK,DEPO
import json,os,sys,base64,zlib,io
import numpy as np
from multiprocessing import Pool
from PIL import Image,ImageDraw
V=KOK+'veri/'; O=KOK+'tab/'
G=56
def fr(a):
    d,f=a; j=json.load(open(f'{V}fr/{d}/ann/{f}.json')); W,H=j['size']['width'],j['size']['height']; r=[]
    for o in j['objects']:
        m=Image.new('L',(G*4,G*4)); q=ImageDraw.Draw(m)
        if o['geometryType']=='polygon':
            e=[(x*G*4/W,y*G*4/H) for x,y in o['points']['exterior']]
            if len(e)<3: continue
            q.polygon(e,fill=255)
            for h in o['points'].get('interior',[]):
                if len(h)>2: q.polygon([(x*G*4/W,y*G*4/H) for x,y in h],fill=0)
        elif o['geometryType']=='bitmap':
            b=Image.open(io.BytesIO(zlib.decompress(base64.b64decode(o['bitmap']['data'])))).convert('RGBA').split()[3]
            full=Image.new('L',(W,H)); full.paste(b,tuple(o['bitmap']['origin'])); m=full.resize((G*4,G*4),Image.BILINEAR).point(lambda v:255*(v>127))
        else: continue
        z=np.asarray(m)>0
        if not z.any(): continue
        ys,xs=np.where(z); x0,x1,y0,y1=xs.min()/(G*4),(xs.max()+1)/(G*4),ys.min()/(G*4),(ys.max()+1)/(G*4)
        s=z.reshape(G,4,G,4).mean((1,3))>=.5
        r.append((o['classTitle'],[x0,y0,x1,y1],np.packbits(s)))
    return f'fr/{d}/img/{f}',r
def ca(a):
    d,f=a; r=[]
    for l in open(f'{V}cafsd/CAFSD/CAFSD/{d}/labels/{f[:-4]}.txt'):
        q=l.split()
        if len(q)<5: continue
        c=int(q[0]); v=list(map(float,q[1:]))
        if len(v)==4: x,y,w,h=v; b=[x-w/2,y-h/2,x+w/2,y+h/2]
        else: b=[min(v[::2]),min(v[1::2]),max(v[::2]),max(v[1::2])]
        r.append((c,b,None))
    return f'cafsd/CAFSD/CAFSD/{d}/images/{f}',r
if __name__=='__main__':
    names=eval(open(V+'cafsd/CAFSD/data.yaml',encoding='utf8').read().split('names:')[1].strip().split('\n')[0]) 
    J=[]
    with Pool(8) as p:
        for d,s in (('training','train'),('validation','val')):
            J+=[(s,)+x for x in p.map(fr,[(d,f) for f in sorted(os.listdir(f'{V}fr/{d}/img'))],64)]
        for d,s in (('train','train'),('valid','val'),('test','test')):
            J+=[(s,)+x for x in p.map(ca,[(d,f) for f in sorted(os.listdir(f'{V}cafsd/CAFSD/CAFSD/{d}/images')) if f.lower().endswith('.jpg')],64)]
    J=[x for x in J if x[2]]
    cls=sorted({('fr:'+c if isinstance(c,str) else 'ca:'+names[c]) for x in J for c,_,_ in x[2]}); ci={c:i for i,c in enumerate(cls)}
    img=[x[1] for x in J]; sp=np.array([{'train':0,'val':1,'test':2}[x[0]] for x in J],np.int8)
    off=np.cumsum([0]+[len(x[2]) for x in J]); box=[];c=[];mask=[];hm=[]
    for x in J:
        for n,b,m in x[2]:
            c.append(ci['fr:'+n if isinstance(n,str) else 'ca:'+names[n]]); box.append(np.clip(b,0,1)); hm.append(m is not None); mask.append(m if m is not None else np.zeros(G*G//8,np.uint8))
    np.savez(O+'indeks.npz',split=sp,off=off,box=np.array(box,np.float32),cls=np.array(c,np.int16),hasmask=np.array(hm),mask=np.array(mask,np.uint8)); json.dump({'img':img,'cls':cls},open(O+'indeks.json','w',encoding='utf8'))
    from collections import Counter
    print(len(J),'görsel',len(c),'nesne',len(cls),'sınıf',Counter(sp.tolist())); k=Counter(c)
    print([(cls[i],n) for i,n in k.most_common(40)])
