# Gözle ayıklama için temas sayfaları: her küçük resmin altında sıra numarası, her etiketin başında adı yazar.
# Kullanım: python head-sheets.py <foto_klasörü> <çıktı_klasörü> [satır_başına=12] [küçük_resim=150] [sayfa_satırı=8]
import collections, os, re, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps

src, out = sys.argv[1:3]
COLS, TH, ROWS = (int(x) for x in (sys.argv[3:6] + ['12', '150', '8'][len(sys.argv) - 3:]))
os.makedirs(out, exist_ok=True)
font = ImageFont.truetype('arial.ttf', 15)
groups = collections.OrderedDict()
for f in sorted(os.listdir(src)):
    m = re.match(r'(.+)_(\d+)\.jpg$', f)
    if m:
        groups.setdefault(m[1], []).append((m[2], f))
rows = []
for g, fs in groups.items():
    for i in range(0, len(fs), COLS):
        rows.append((g if i == 0 else g + ' …', fs[i:i + COLS]))
H = TH + 38
for p in range(0, len(rows), ROWS):
    part = rows[p:p + ROWS]
    im = Image.new('RGB', (COLS * (TH + 4), len(part) * H), 'white')
    d = ImageDraw.Draw(im)
    for r, (g, fs) in enumerate(part):
        d.text((4, r * H + 1), g, fill='red', font=font)
        for c, (n, f) in enumerate(fs):
            try:
                t = ImageOps.exif_transpose(Image.open(os.path.join(src, f))).convert('RGB')
            except Exception as e:
                print('açılamadı', f, e)
                continue
            t.thumbnail((TH, TH))
            im.paste(t, (c * (TH + 4) + (TH - t.width) // 2, r * H + 20))
            d.text((c * (TH + 4) + 2, r * H + 20 + TH), n, fill='black', font=font)
    im.save(os.path.join(out, f'sheet_{p // ROWS:02d}.jpg'), quality=88)
print(len(rows), 'satır', -(-len(rows) // ROWS), 'sayfa')
