import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { USDA_FOODS } from '../../src/data/usda';
import { fnddsIndex, searchFndds, type FnddsRow } from '../../src/lib/fndds';
import { localizeFood } from '../../src/lib/foodLang';
import { GENERIC, normalizeTr, PORK_SAID, searchFoods } from '../../src/lib/search';
import { parseMealText } from '../../src/lib/textParse';
import type { Food } from '../../src/lib/types';

const tr = [...CATALOG, ...USDA_FOODS];
const pools = { tr, en: tr.map((f) => localizeFood(f, 'en')) };
type L = 'tr' | 'en';
const byId = new Map(tr.map((f) => [f.id, f]));
const parse = (text: string, l: L, list: Food[] = pools[l]) => parseMealText(text, list, l);
/** `*` miktarın tahmin olduğunu, `??` sonrası "Anlaşılamayan" diye gösterileni belirtir */
const show = (text: string, l: L, list?: Food[]) => {
  const r = parse(text, l, list);
  return [r.items.map((x) => x.food.id).join(' '), ...r.unknown].join(' ?? ');
};
const check = (l: L, rows: [string, string][]) => it.each(rows)('%s', (text, expected) => expect(show(text, l)).toBe(expected));

describe('domuz içeren yemek genel sözcükle seçilmez (N-15)', () => {
  /** Yemeğin adları, parantez içi olmadan */
  const namesOf = (f: Food) => [f.name, f.nameEn ?? '', ...(f.aliases ?? [])].map((n) => normalizeTr(n.replace(/\(.*?\)/g, ' ').split(',')[0])).filter(Boolean);
  const saysPork = (s: string) => s.split(' ').some((w) => PORK_SAID.has(w));

  it.each(['tr', 'en'] as const)('%s: adın ayırt edici sözcüğü olmayan hiçbir parçası domuzlu yemek getirmez', (l) => {
    const bad: string[] = [];
    for (const f of pools[l].filter((x) => x.pork)) {
      const names = namesOf(f);
      for (const words of names.map((n) => n.split(' '))) {
        for (let i = 0; i < words.length; i++) {
          for (let j = i + 1; j <= words.length; j++) {
            const part = words.slice(i, j).join(' ');
            // Birkaç sözcüklük adın tamamı yemeği ayırt eder ("fried rice"); tek sözcük ("noodle") etmez
            if (saysPork(part) || names.some((n) => n.includes(' ') && part.includes(n)) || /^(lahana sarmasi|with .*|.* with)$/.test(part)) continue;
            const got = parse(part, l).items.filter((x) => x.food.pork);
            if (got.length) bad.push(`${part} → ${got.map((x) => x.food.id)}`);
            // Aramada başka uyan yemek varsa o önce gelir
            const found = searchFoods(part, pools[l]);
            if (found[0]?.pork && found.some((x) => !x.pork)) bad.push(`ara: ${part} → ${found[0].id}`);
          }
        }
      }
    }
    expect([...new Set(bad)]).toEqual([]);
  });

  it.each(['tr', 'en'] as const)('%s: domuzsuz yemeklerin adındaki hiçbir sözcük domuzlu yemek getirmez', (l) => {
    const words = new Set(pools[l].filter((f) => !f.pork).flatMap((f) => normalizeTr(f.name.replace(/\(.*?\)/g, ' ')).split(' ')).filter((w) => w.length > 2 && !PORK_SAID.has(w)));
    const bad = [...words].flatMap((w) => parse(w, l).items.filter((x) => x.food.pork).map((x) => `${w} → ${x.food.id}`));
    for (const w of words) {
      const found = searchFoods(w, pools[l]);
      if (found[0]?.pork && found.some((x) => !x.pork)) bad.push(`ara: ${w} → ${found[0].id}`);
    }
    expect(bad).toEqual([]);
  });

  it('genel adların hiçbiri domuzlu yemeğe bağlı değildir', () => {
    expect(Object.entries(GENERIC).filter(([, id]) => byId.get(id)!.pork)).toEqual([]);
  });

  it.each(['tr', 'en'] as const)('%s: domuzlu yemek kendi adıyla bulunur', (l) => {
    for (const f of pools[l].filter((x) => x.pork)) {
      const name = f.name.replace(/\(.*?\)/g, ' ').split(',')[0].trim();
      expect(parse(name, l).items.map((x) => x.food.id), name).toEqual([f.id]);
      expect(searchFoods(name, pools[l])[0].id, name).toBe(f.id);
    }
  });

  check('tr', [
    ['pizza', 'us-peynirli-pizza'], ['2 dilim pizza', 'us-peynirli-pizza'], ['büyük boy pizza 2 dilim', 'us-peynirli-pizza'], ['peynirli sandviç', ' ?? peynirli sandviç'], ['sucuklu pizza', 'sucuk us-peynirli-pizza'],
    ['pepperonili pizza', 'us-pepperoni-pizza'], ['jambonlu sandviç', 'us-jambon-sandvic'], ['jambonlu peynirli sandviç', 'us-jambon-sandvic'], ['lahana sarması', 'dy-lahana-sarmasi'], ['kaburga', ' ?? kaburga'], ['ramen', 'us-ramen'],
  ]);
  check('en', [
    ['pizza', 'us-peynirli-pizza'], ['two slices of pizza', 'us-peynirli-pizza'], ['pepperoni pizza', 'us-pepperoni-pizza'], ['ham sandwich', 'us-jambon-sandvic'], ['ham and cheese sandwich', 'us-jambon-sandvic'],
    ['bacon', 'us-bacon'], ['pork ribs', 'us-domuz-kaburga'], ['ribs', ' ?? ribs'], ['sausage', ' ?? sausage'], ['pork sausage', 'us-domuz-sosisi'], ['club sandwich', 'us-club-sandvic'], ['fried rice', 'us-kizarmis-pirinc'], ['2 egg rolls', 'us-egg-roll'],
    ['wonton soup', 'dy-wonton-corbasi'], ['baked beans', 'us-baked-beans'], ['clam chowder', 'us-clam-chowder'],
  ]);

  it('domuzlu çeşit "Bu değilse" seçeneklerinde durur', () => {
    const [x] = parse('pizza', 'tr').items;
    expect(x.alternatives.map((f) => f.id)).toContain('us-pepperoni-pizza');
  });

  it('yazım hatası domuzlu yemeğe götürmez', () => {
    expect(searchFoods('kavurma', tr).filter((f) => f.pork)).toEqual([]);
    expect(searchFoods('peperoni', tr)[0].id).toBe('us-pepperoni-pizza');
  });

  it("USDA'nın tam listesinde de ilk sonuç, domuz söylenmedikçe domuzlu değildir", () => {
    const index = fnddsIndex((JSON.parse(readFileSync('src/data/fndds.json', 'utf8')) as { foods: FnddsRow[] }).foods);
    const first = (q: string) => searchFndds(q, index)[0];
    for (const q of ['pizza', 'sandwich', 'sausage', 'ribs', 'sandviç', 'sosis', 'pastırma', 'taco', 'soup']) expect(first(q)[8] & 4, `${q} → ${first(q)[1]}`).toBe(0);
    for (const q of ['ham', 'pork', 'bacon', 'jambon', 'domuz']) expect(first(q)[8] & 4, `${q} → ${first(q)[1]}`).toBe(4);
    expect(searchFndds('sausage', index).some((r) => r[1] === 'Sausage, NFS')).toBe(true);
  });

  it('kişinin kendi domuzlu yemeği ve okuttuğu ürün adıyla bulunur', () => {
    const own: Food = { ...byId.get('us-pepperoni-pizza')!, id: 'ozel-1', source: 'ozel', name: 'Pizza', nameEn: undefined, aliases: [] };
    expect(show('pizza', 'tr', [own, ...tr])).toBe('ozel-1');
    expect(searchFoods('pizza', [own, ...tr])[0].id).toBe('ozel-1');
  });
});

describe('adı söylenen yemek başka yemeğe dönüşmez (N-14, N-15)', () => {
  check('tr', [
    ['çırpılmış yumurta', 'us-cirpilmis-yumurta'], ['2 çırpılmış yumurta', 'us-cirpilmis-yumurta'], ['omlet', 'us-cirpilmis-yumurta'], ['3 yumurtalı omlet', 'us-cirpilmis-yumurta'], ['pirinçli pilav', 'pirinc-pilavi'], ['çipura', 'levrek'], ['tavukgöğsü tatlısı', ' ?? tavukgöğsü tatlısı'], ['helva', 'irmik-helvasi'],
    // İki sözcüğü de aynı yemeğin adı
    ['barbunya pilaki', 'barbunya-pilaki'], ['zeytinyağlı barbunya pilaki', 'barbunya-pilaki'], ['zeytinyağlı çoban salata', 'zeytinyagi coban-salatasi'],
    // Bilinen sözcük yazım hatası değildir
    ['ramazan pidesi', ' ?? ramazan pidesi'], ['bakla', ' ?? bakla'], ['dil peyniri', ' ?? dil peyniri'], ['erişte', ' ?? erişte'], ['noodle', ' ?? noodle'],
    // Başka hayvanın eti
    ['tavuk ciğeri', ' ?? tavuk ciğeri'], ['tavuk pirzola', ' ?? tavuk pirzola'], ['hindi pirzola', ' ?? hindi pirzola'], ['dana ciğeri', 'dana-cigeri'], ['tavuk kanat', 'tavuk-kanat'], ['tavuk pilav', 'tavuk-izgara pirinc-pilavi'],
    // İçindeki tahıl, ceviz ayrıca yenmemiştir; yanına konan eklenir
    ['yulaflı bisküvi', 'biskuvi ?? yulaflı'], ['yulaflı kurabiye', 'us-cikolatali-kurabiye ?? yulaflı'], ['cevizli ekmek', 'beyaz-ekmek ?? cevizli'], ['tereyağlı ekmek', 'tereyagi beyaz-ekmek'], ['cevizli yoğurt', 'yogurt ?? cevizli'], ['yulaflı yoğurt', 'yulaf yogurt'],
    // Dolgusu başka olan
    ['yumurtalı sandviç', ' ?? yumurtalı sandviç'], ['kaşarlı sandviç', ' ?? kaşarlı sandviç'], ['peynirli domatesli sandviç', ' ?? peynirli domatesli sandviç'], ['2 peynirli pide ve ayran', 'ayran ?? 2 peynirli pide'], ['kaşarlı pide', ' ?? kaşarlı pide'], ['sandviç', 'us-hindi-sandvic'], ['pide', 'kiymali-pide'],
    ['sucuklu tost', 'sucuk kasarli-tost'], ['ton balıklı sandviç', 'us-ton-sandvic'], ['kuşbaşılı pide', 'kiymali-pide ?? kuşbaşılı'],
    // Yemeği değiştiren nitelik söylenir
    ['karışık kızartma', 'patates-kizartmasi ?? karışık'], ['karışık tost', 'kasarli-tost ?? karışık'], ['karışık kuruyemiş', 'us-trail-mix'], ['karışık kumpir', 'kumpir'], ['künefe tatlısı', 'kunefe'], ['şekersiz reçel', 'recel ?? şekersiz'], ['şekersiz limonata', 'limonata ?? şekersiz'], ['şekersiz çay', 'cay'], ['şekersiz türk kahvesi', 'turk-kahvesi'],
    ['az yağlı yoğurt', 'yogurt ?? az yağlı'], ['yarım yağlı süt', 'sut'], ['meyve suyu', ' ?? meyve suyu'], ['portakal suyu', 'portakal-suyu'],
    // Listedeki pişirilişi başka
    ['midye tava', 'dy-midye ?? tava'], ['haşlanmış havuç', 'havuc ?? haşlanmış'], ['fırında tavuk', 'tavuk-izgara ?? fırında'], ['haşlanmış tavuk', 'tavuk-izgara ?? haşlanmış'], ['ızgara hamsi', 'hamsi ?? ızgara'], ['çiğ ıspanak', 'ispanak-yemegi ?? çiğ'],
    ['ızgara tavuk', 'tavuk-izgara'], ['mangalda tavuk', 'tavuk-izgara'], ['hamsi tava', 'hamsi'], ['ızgara somon', 'us-somon'], ['kızarmış ekmek', 'beyaz-ekmek'], ['çiğ havuç', 'havuc'],
  ]);
  check('en', [
    ['scrambled eggs', 'us-cirpilmis-yumurta'], ['omelet', 'us-cirpilmis-yumurta'], ['fruit juice', ' ?? fruit juice'], ['boiled chicken', 'tavuk-izgara ?? boiled'], ['grilled chicken', 'tavuk-izgara'], ['grilled salmon', 'us-somon'], ['mixed fries', 'patates-kizartmasi ?? mixed'],
    ['unsweetened lemonade', 'limonata ?? unsweetened'], ['unsweetened tea', 'cay'], ['chicken liver', ' ?? chicken liver'], ['sugar free lemonade', 'limonata ?? sugarfree'], ['pork chops', ' ?? pork chops'],
  ]);

  it('"Bu değilse" öteki helvayı da gösterir', () => {
    expect(parse('helva', 'tr').items[0].alternatives.map((f) => f.id)).toContain('tahin-helvasi');
  });
});

describe('yağ sessizce düşmez', () => {
  const named = (f: Food) => /zeytinya|olive oil/i.test(f.name);
  it.each([['tr', (n: string) => `zeytinyağlı ${n}`], ['tr', (n: string) => `tavuk, limonlu zeytinyağlı ${n}`], ['en', (n: string) => `${n} with olive oil`], ['en', (n: string) => `fresh ${n} in olive oil`]] as [L, (n: string) => string][])('%s %#', (l, of) => {
    const bad = pools[l].filter((_, i) => i % 5 === 0).map((f) => of(f.name.replace(/\(.*?\)/g, ' ').split(',')[0].split(' / ')[0].trim())).filter((text) => {
      const r = parse(text, l);
      return !r.items.some((x) => x.food.id === 'zeytinyagi' || named(x.food)) && !r.unknown.some((u) => /zeytinya|olive oil/i.test(u));
    });
    expect(bad).toEqual([]);
  });
});
