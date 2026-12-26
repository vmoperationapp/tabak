# Dondurulmuş SigLIP 2'nin 196 parçalık çıktısını önbelleğe alır (fp16)
from yol import KOK,DEPO
import json,sys,time
import numpy as np,torch
from PIL import Image
from torch.utils.data import Dataset,DataLoader
from transformers import SiglipVisionModel
S=KOK; O=S+'tab/'; V=S+'veri/'
I=json.load(open(O+'indeks.json',encoding='utf8'))['img']
class D(Dataset):
    def __len__(s): return len(I)
    def __getitem__(s,i):
        try:
            im=Image.open(V+I[i]); wh=im.size; im.draft('RGB',(480,480)); im=im.convert('RGB').resize((224,224),Image.BICUBIC)
        except Exception as e: print('bozuk',I[i],e); wh=(1,1); im=Image.new('RGB',(224,224))
        return i,torch.from_numpy(np.asarray(im).copy()),torch.tensor(wh)
if __name__=='__main__':
    m=SiglipVisionModel.from_pretrained('google/siglip2-base-patch16-224',torch_dtype=torch.float16).cuda().eval()
    T=np.lib.format.open_memmap(O+'tok.npy','w+',np.float16,(len(I),196,768)); P=np.zeros((len(I),768),np.float32); WH=np.zeros((len(I),2),np.int32); t=time.time(); n=0
    with torch.inference_mode():
        for i,x,wh in DataLoader(D(),batch_size=96,num_workers=8,pin_memory=True):
            x=(x.cuda(non_blocking=True).permute(0,3,1,2).half()/255-.5)/.5; o=m(pixel_values=x); j=i.numpy()
            T[j[0]:j[-1]+1]=o.last_hidden_state.cpu().numpy(); P[j]=o.pooler_output.float().cpu().numpy(); WH[j]=wh.numpy(); n+=len(j)
            if n%9600==0: print(n,round(n/(time.time()-t)),'görsel/sn',flush=True)
    T.flush(); np.save(O+'ozet.npy',P); np.save(O+'wh.npy',WH); print('bitti',n,round(time.time()-t),'sn')
