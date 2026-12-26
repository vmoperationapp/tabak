# RF-DETR çıktılarını kaydeder (yeni transformers ortamı)
from yol import KOK,DEPO
from rfdetr import *
import time as _t
sys.path.insert(0,O); from PIL import ImageOps
B_=json.load; R=DEPO
m=RF.from_pretrained('Roboflow/rf-detr-seg-nano',num_labels=1,ignore_mismatched_sizes=True).cuda().eval(); m.load_state_dict(torch.load(O+'rf.pt',weights_only=False))
va=np.where((sp!=0)&isfr)[0]; va=np.random.RandomState(0).permutation(va)[:600]
def yukle(p): im=ImageOps.exif_transpose(Image.open(p)).convert('RGB'); return np.asarray(im.resize((N,N),Image.BILINEAR))
sets={'fr':[V+I[i] for i in va],'dev':[R+'eval/plates/'+x for x in json.load(open(R+'scripts/ml/plate-set.json',encoding='utf8'))['gorseller']],'nm':[S+'nm/x/NutriMass-Real/images/'+x for x in sorted(os.listdir(S+'nm/x/NutriMass-Real/images'))]}
from concurrent.futures import ThreadPoolExecutor
for n,P in sets.items():
    with ThreadPoolExecutor(8) as ex: L=list(ex.map(yukle,P))
    so,bo,mo=[],[],[]; t=_t.time()
    for i in range(0,len(L),16):
        x=(torch.from_numpy(np.stack(L[i:i+16])).cuda().permute(0,3,1,2).float()/255-MEAN)/STD
        with torch.no_grad(),torch.autocast('cuda',torch.bfloat16): o=m(pixel_values=x)
        s=o.logits.float().sigmoid().amax(-1); k=s.topk(24,1).indices; so.append(s.gather(1,k).cpu()); bo.append(o.pred_boxes.float().gather(1,k[...,None].expand(-1,-1,4)).cpu()); mk=o.pred_masks.float(); mk=torch.stack([mk[b,k[b]] for b in range(len(k))]); mo.append((torch.nn.functional.interpolate(mk,(56,56),mode='bilinear',antialias=True)>0).cpu())
    np.savez(O+f'rf-{n}.npz',s=torch.cat(so).numpy(),b=torch.cat(bo).numpy(),m=torch.cat(mo).numpy(),f=np.array([os.path.basename(p) for p in P]),ix=va if n=='fr' else np.zeros(0)); print(n,len(L),round(_t.time()-t,1),'sn',flush=True)
