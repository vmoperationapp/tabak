# Uygulamadaki karar kuralının aynısı (src/lib/visionParts.ts): ikiz toplama, maske çakışması, emin/emin değil
import sys,os; from olc import *; import numpy as np
def hazirla(n,ob,mk,p,ids,K272):
    return dict(ob=ob.cpu().numpy(),mk=mk.cpu().numpy(),p=p.cpu().numpy())
def karar(f,ob,mk,P,ids,to=.2,sure=.8,opt=.35,iouT=.5,mx=8):
    """P [B,24,272] bilinen yemek olasılıkları; ids 272"""
    ix={i:k for k,i in enumerate(ids)}; main=np.array([min([k]+[ix[j] for j in tw.get(i,()) if j in ix]) for k,i in enumerate(ids)]); ad={}; gor={}; nun=0
    M=mk.reshape(len(f),24,-1); SOR=[ix[i] for i in ('lavas','mevsim-salata','dy-bratwurst','sahanda-yumurta','us-vanilyali-dondurma')]
    for b,x in enumerate(f):
        G=np.zeros((24,len(ids)),np.float32); np.add.at(G.T,main,P[b].T); C=[]
        for q in np.argsort(-ob[b]):
            if ob[b,q]<to: break
            o=np.argsort(-G[q])[:3]; C.append((q,o,G[q][o]))
        # aynı yere iki ad verilmesin: emin olan kazanır
        C.sort(key=lambda c:-c[2][0]); sec=[]
        for q,o,v in C:
            if v[0]<sure and v.sum()<opt: continue
            if any(o[0]==o2[0] for _,o2,v2 in sec if v2[0]>=sure or v[0]<sure): continue
            m=M[b,q]; 
            if any((m&M[b,q2]).sum()>iouT*max(1,(m|M[b,q2]).sum()) for q2,_,_ in sec): continue
            sec.append((q,o,v))
        sec=sec[:mx]; em=[v[0]>=sure and o[0] not in SOR for q,o,v in sec]; ad[x]=[ids[t[1][0]] for t,e in zip(sec,em) if e]; gor[x]=ad[x]+[ids[j] for t,e in zip(sec,em) if not e for j in t[1]]; nun+=sum(not e for e in em)
    return ad,gor,nun/len(f)
if __name__=='__main__':
    CK=sys.argv[1]; LI=[l['id'] for l in LAB['labels']]; 
    from egit2 import IDS; IDS=list(IDS); sel=torch.tensor([IDS.index(i) for i in LI]).cuda()
    for ad,(a,c,es) in {'ilk bakış':(20,0,0),'+4 bölge yakından':(20,40,.97)}.items():
        if CK.startswith('c') : a=0
        R={}
        for n in('dev','nm'):
            f,h=torch.load(O+f'hz-{CK}-{n}.pt',weights_only=False); p1=(h['zn']+a*h['s1']).softmax(-1); v1=p1.max(-1)[0]; bak=(h['ob']>=.2)&(v1<es); rk=torch.where(bak,h['ob'],-1.).argsort(1,descending=True).argsort(1); p=torch.where((bak&(rk<4))[...,None],(h['zn']+c*h['s2']).softmax(-1),p1); R[n]=(f,h['ob'].cpu().numpy(),h['mk'].cpu().numpy(),p[...,sel].cpu().numpy())
        for iouT in (.5,.7):
            for opt in (.35,.6):
                r=[]
                for sure in (.65,.7,.75,.8,.85):
                    s=''
                    for n in R: A,Gg,nu=karar(R[n][0],*R[n][1:],LI,sure=sure,opt=opt,iouT=iouT); x=puanla(n,A); s+=f'{x[0]}+{x[2]} ({puanla(n,Gg)[0]}; soru {nu:.1f}) / '
                    r.append(f'{sure}: '+s[:-3])
                print(ad,'iou',iouT,'seçenek',opt,' | '.join(r),flush=True)
