"""Türk kataloğunu iki resmî besin tablosuyla karşılaştırır -> docs/katalog-resmi.json

BLS 4.0: Max Rubner-Institut (2025), Bundeslebensmittelschlüssel, DOI 10.25826/Data20251217-134202-0, CC BY 4.0 (blsdb.de/download)
CoFID 2021: McCance and Widdowson's Composition of Foods Integrated Dataset, Open Government Licence v3.0 (gov.uk)

Çalıştırma: python -I scripts/compare-official.py <BLS_4_0_Daten_2025_DE.xlsx> <CoFID 2021.xlsx>
Tablolar depoda değildir. İkisinde de karbonhidrat lif hariçtir, kataloğumuzla aynı tanım."""
import json, re, statistics, subprocess, sys, zipfile
import xml.etree.ElementTree as ET

N = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
# katalog kimliği: (BLS kodu, CoFID kodu). Yalnız aynı yemek ya da aynı malzeme eşlendi; benzeyeni olmayan yazılmadı.
PAIRS = {
    'beyaz-peynir': ('M012200', '12-525'), 'siyah-zeytin': ('H520800', None), 'yesil-zeytin': ('H510802', '14-340'),
    'yumurta-haslama': ('E111132', '12-940'), 'sahanda-yumurta': ('Y710162', '12-944'), 'beyaz-ekmek': ('B311000', '11-1145'),
    'tam-bugday-ekmegi': ('B111000', '11-981'), 'yulaf': ('C133000', None), 'bal': ('S120000', '17-050'), 'recel': ('S132000', None),
    'tahin': ('Q901000', '14-847'), 'tereyagi': ('Q611000', '17-685'), 'yogurt': ('M141300', '12-184'), 'sut': ('M111200', '12-313'),
    'ayran': ('M2S8300', None), 'seker': ('S111000', None), 'portakal-suyu': ('F603600', None), 'kola': ('N330000', '17-175'),
    'mercimek-corbasi': ('X4A8070', '17-808'), 'domates-corbasi': ('X444343', None), 'sebze-corbasi': ('X416713', '17-684'),
    'dolma-biber': (None, '19-632'), 'sarma': (None, '15-823'), 'musakka': (None, '19-609'), 'pirinc-pilavi': (None, '11-968'),
    'bulgur-pilavi': ('X987612', None), 'makarna': ('E401032', '11-720'), 'patates-kizartmasi': ('K130492', None),
    'tavuk-izgara': ('V4A6172', '18-323'), 'tavuk-kanat': ('V417172', None), 'izgara-kofte': (None, '19-642'), 'kuzu-sis': (None, '19-150'),
    'tavuk-doner': ('V422072', None), 'et-doner': (None, '19-539'), 'tavuk-doner-durum': ('Y921162', None), 'et-doner-durum': ('Y921062', '19-526'),
    'levrek': (None, '16-386'), 'hamsi': ('T104162', None), 'lahmacun': ('Y9A1070', None), 'ispanakli-borek': ('X9A3000', None),
    'mucver': ('X558312', None), 'humus': ('H960000', None), 'cacik': (None, '12-547'), 'baklava': ('D702000', '11-842'), 'sutlac': ('X810033', None),
    'irmik-helvasi': (None, '17-799'), 'lokum': (None, '17-122'), 'domates': ('G561100', None), 'salatalik': ('G520100', None),
    'elma': ('F110100', None), 'muz': ('F503100', None), 'portakal': ('F603100', None), 'mandalina': ('F606100', None), 'kuru-kayisi': ('F201400', '14-031'),
    'karpuz': ('F535100', None), 'kavun': ('F533100', None), 'uzum': ('F310100', None), 'seftali': ('F203100', None), 'kiraz': ('F211100', None),
    'armut': ('F130100', None), 'incir': ('F505100', '14-091'), 'erik': ('F220100', None), 'nar': ('F506100', '14-226'),
    'ceviz': ('H120100', '14-879'), 'findik': ('H130100', '14-874'), 'antep-fistigi': ('H250700', None), 'aycekirdegi': ('H430100', '14-846'),
    'kabak-cekirdegi': ('H310100', '14-842'), 'zeytinyagi': ('Q120000', None), 'aycicek-yagi': ('Q320000', None), 'salca': ('R160000', None),
    'ketcap': ('R141100', '17-709'), 'mayonez': ('Q991000', None),
}


def rows(path, sheet):
    z = zipfile.ZipFile(path)
    shared = [''.join(t.text or '' for t in si.iter(N + 't')) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).iter(N + 'si')]
    for _, r in ET.iterparse(z.open(f'xl/worksheets/sheet{sheet}.xml')):
        if r.tag != N + 'row':
            continue
        out = {}
        for c in r.iter(N + 'c'):
            k = 0
            for ch in re.match('[A-Z]+', c.get('r'))[0]:
                k = k * 26 + ord(ch) - 64
            v = c.find(N + 'v')
            out[k - 1] = shared[int(v.text)] if c.get('t') == 's' and v is not None else ''.join(x.text or '' for x in c.iter(N + 't')) if c.get('t') == 'inlineStr' else (v.text if v is not None else '')
        yield out
        r.clear()


def num(v):
    try:
        return round(float(v), 1)
    except (TypeError, ValueError):
        return 0.0  # "Tr", "TR", "<LOD": iz miktar


bls = {r.get(0): (r.get(1), [num(r.get(i)) for i in (6, 12, 18, 15)]) for r in rows(sys.argv[1], 1)}
uk = {r.get(0): (r.get(1), [num(r.get(i)) for i in (12, 9, 11, 10)]) for r in rows(sys.argv[2], 4)}
js = "import('./src/data/catalog.ts').then(({CATALOG})=>console.log(JSON.stringify(CATALOG.map(f=>[f.id,f.name,f.per100.kcal,f.per100.protein,f.per100.carb,f.per100.fat]))))"
catalog = {r[0]: r for r in json.loads(subprocess.run(['node', '--no-warnings', '-e', js], capture_output=True, encoding='utf8', check=True).stdout)}
out = []
for food, (b, u) in PAIRS.items():
    _, name, *own = catalog[food]
    refs = {}
    if b:
        refs['bls'] = {'kod': b, 'ad': bls[b][0], 'deger': bls[b][1]}
    if u:
        refs['cofid'] = {'kod': u, 'ad': uk[u][0], 'deger': uk[u][1]}
    for r in refs.values():
        r['kcalFark'] = round((own[0] / r['deger'][0] - 1) * 100) if r['deger'][0] else None
    out.append({'id': food, 'ad': name, 'katalog': own, **refs})
    print(food.ljust(20), str(own).ljust(24), ' | '.join(f"{k} {r['deger']} %{r['kcalFark']:+d}" for k, r in refs.items() if r['kcalFark'] is not None))
note = '100 g başına [kcal, protein, karbonhidrat (lif hariç), yağ]. kcalFark: kataloğumuz tabloya göre yüzde kaç farklı. BLS 4.0: Max Rubner-Institut 2025, CC BY 4.0, DOI 10.25826/Data20251217-134202-0. CoFID 2021: Open Government Licence v3.0.'
open('docs/katalog-resmi.json', 'w', encoding='utf8', newline='\n').write(json.dumps({'not': note, 'yemekler': out}, ensure_ascii=False, indent=1) + '\n')
# Tek sayı için iki tablonun ortalaması alınır; bize en yakın olanı seçmek sonucu olduğundan iyi gösterirdi
diff = []
for f in out:
    v = [f[k]['deger'][0] for k in ('bls', 'cofid') if k in f and f[k]['deger'][0]]
    if v:
        diff.append((abs(f['katalog'][0] / statistics.mean(v) - 1) * 100, f['id']))
print(len(diff), 'yemek; ortanca fark %', round(statistics.median(d for d, _ in diff)), '; %10 içinde', sum(d <= 10 for d, _ in diff), '; %20 içinde', sum(d <= 20 for d, _ in diff))
print('%20 dışında:', ', '.join(f'{i} {d:.0f}' for d, i in sorted(diff, reverse=True) if d > 20))
