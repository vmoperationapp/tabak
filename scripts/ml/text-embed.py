# Etiket istemlerinin (scripts/vision-labels.mjs) metin gömmelerini SigLIP 2'nin metin kodlayıcısıyla üretir → scripts/ml/text-labels.json
# Bu dosya head-train.py'nin başlangıç noktasıdır; uygulama onu değil, eğitilmiş public/models/tabak-labels-N.json dosyasını okur.
# Kullanım: python scripts/ml/text-embed.py     (pip install torch transformers; Node gerekir)
import base64, json, os, subprocess
import torch
from transformers import AutoModel, AutoTokenizer

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
MODEL, REV = 'google/siglip2-base-patch16-224', '75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2'
js = "const m=await import('./scripts/vision-labels.mjs');console.log(JSON.stringify([...m.LABEL_IDS,...m.US_LABEL_IDS,...m.WORLD_LABEL_IDS,...m.ADDED_LABEL_IDS].map(id=>[id,m.promptsFor(id)])))"
L = json.loads(subprocess.run(['node', '--no-warnings', '--input-type=module', '-e', js], cwd=R, capture_output=True, check=True).stdout.decode('utf8'))
m, tok = AutoModel.from_pretrained(MODEL, revision=REV).eval(), AutoTokenizer.from_pretrained(MODEL, revision=REV)
nr = lambda x: x / x.norm(dim=-1, keepdim=True)
P = [p.lower() for _, ps in L for p in ps]  # SigLIP 2 küçük harfle eğitildi
with torch.inference_mode():
    E = torch.cat([nr(m.get_text_features(**{'input_ids': tok(P[i:i + 48], padding='max_length', max_length=64, truncation=True, return_tensors='pt')['input_ids']})) for i in range(0, len(P), 48)])
T = nr(E.view(len(L), 3, -1).mean(1)).float().numpy()
json.dump({'model': MODEL, 'revision': REV, 'dim': T.shape[1], 'prompts': 'scripts/vision-labels.mjs',
           'labels': [{'id': k, 'emb': base64.b64encode(t.astype('<f4').tobytes()).decode()} for (k, _), t in zip(L, T)]},
          open(os.path.join(R, 'scripts/ml/text-labels.json'), 'w'), separators=(',', ':'))
print(len(L), 'etiket,', T.shape[1], 'boyut')
