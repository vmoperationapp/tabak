# Sınama setlerinin parçalarını çıkarır: dev (24 tabak), nm (88), own (kendi 2740+24 eğitim fotoğrafı), kor (28), zor (82)
from yol import KOK,DEPO
import json,sys,os,numpy as np,torch
from PIL import Image,ImageOps
from concurrent.futures import ThreadPoolExecutor
from transformers import SiglipVisionModel
S=KOK; R=DEPO; O=S+'tab/'
J=lambda p:json.load(open(p,encoding='utf8'))
sets={'dev':(R+'eval/plates/',list(J(R+'scripts/ml/plate-set.json')['gorseller'])),'kor':(S+'kor3/img/',list(J(R+'scripts/ml/plate-blind-set.json')['gorseller'])),'zor':(S+'kor4/img/',list(J(R+'scripts/ml/plate-hard-set.json')['gorseller'])),'nm':(S+'nm/x/NutriMass-Real/images/',sorted(os.listdir(S+'nm/x/NutriMass-Real/images')))}
m=SiglipVisionModel.from_pretrained('google/siglip2-base-patch16-224',torch_dtype=torch.float16).cuda().eval()
def yukle(p):
    im=ImageOps.exif_transpose(Image.open(p)).convert('RGB'); wh=im.size; k=1024/max(wh)
    if k<1: im=im.resize((round(wh[0]*k),round(wh[1]*k)),Image.LANCZOS)
    return np.asarray(im.resize((224,224),Image.BICUBIC)),wh
@torch.inference_mode()
def cikar(P):
    T=[];Q=[];W=[]
    with ThreadPoolExecutor(8) as ex: L=list(ex.map(yukle,P))
    for i in range(0,len(L),64):
        x=torch.from_numpy(np.stack([a for a,_ in L[i:i+64]])).cuda().permute(0,3,1,2).half(); o=m(pixel_values=(x/255-.5)/.5); T.append(o.last_hidden_state.cpu().numpy()); Q.append(o.pooler_output.float().cpu().numpy())
    return np.concatenate(T),np.concatenate(Q),np.array([w for _,w in L])
if __name__=='__main__':
    for n,(d,f) in sets.items():
        t,p,w=cikar([d+x for x in f]); np.savez(O+f'set-{n}.npz',t=t,p=p,wh=w,f=np.array(f)); print(n,t.shape)
