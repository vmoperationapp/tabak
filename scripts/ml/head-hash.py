# Kopya denetimi (algısal özet, dHash 16×16 + 8×8 renk): eğitim, sınama ve tabak görselleri eval/photos ile ve birbirleriyle karşılaştırılır.
# Kullanım: python head-hash.py <çıktı.json> <klasör> [<klasör> ...]   (ilk klasör eval/photos olmalı)
import json, os, sys
import numpy as np
from PIL import Image, ImageOps

out, dirs = sys.argv[1], sys.argv[2:]
names, H, C = [], [], []
for d in dirs:
    for f in sorted(os.listdir(d)):
        if f.lower().endswith(('.jpg', '.png')):
            im = ImageOps.exif_transpose(Image.open(os.path.join(d, f))).convert('RGB')
            g = np.asarray(im.convert('L').resize((17, 16), Image.BILINEAR), dtype=int)
            H.append((g[:, 1:] > g[:, :-1]).ravel())
            C.append(np.asarray(im.resize((8, 8), Image.BILINEAR), dtype=float).ravel())
            names.append(f'{os.path.basename(os.path.normpath(d))}/{f}')
H, C = np.array(H), np.array(C)
pairs = []
for i in range(len(names)):
    ham = (H[i + 1:] != H[i]).sum(1)
    col = np.abs(C[i + 1:] - C[i]).mean(1)
    for j in np.where(((ham <= 50) & (col < 25)) | (ham <= 25))[0]:
        pairs.append([names[i], names[i + 1 + j], int(ham[j]), round(float(col[j]), 1)])
json.dump(pairs, open(out, 'w'), indent=0)
cross = [p for p in pairs if p[0].split('/')[0] != p[1].split('/')[0]]
print(len(names), 'görsel,', len(pairs), 'yakın çift; klasörler arası:', len(cross))
for p in cross:
    print(' ', *p)
