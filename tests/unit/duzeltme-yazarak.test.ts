import { describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_BY_ID } from '../../src/data/catalog';
import { UNLISTED, UNLISTED_PAIRS } from '../../src/data/foodWords';
import { INGREDIENT_FOODS } from '../../src/data/ingredientFoods';
import { USDA_BY_ID, USDA_FOODS } from '../../src/data/usda';
import { localizeFood } from '../../src/lib/foodLang';
import { normalizeTr, searchFoods } from '../../src/lib/search';
import { parseMealText } from '../../src/lib/textParse';
import type { Food } from '../../src/lib/types';

const tr = [...CATALOG, ...USDA_FOODS];
const en = tr.map((f) => localizeFood(f, 'en'));
/** `*` miktarın tahmin olduğunu, `??` sonrası "Anlaşılamayan" diye gösterileni belirtir */
const show = (text: string, lang: 'tr' | 'en', list = lang === 'tr' ? tr : en) => {
  const r = parseMealText(text, list, lang);
  return [r.items.map((x) => `${x.food.id}:${x.item.grams}${x.assumed ? '*' : ''}`).join(' '), ...r.unknown].join(' ?? ');
};
const check = (lang: 'tr' | 'en', rows: [string, string][]) => it.each(rows)('%s', (text, expected) => expect(show(text, lang)).toBe(expected));

describe('tane sayısı porsiyonla çarpılmaz', () => {
  // Tane ağırlığı bilinmeyen yemek tek tipik porsiyondur ve tahmin işareti taşır
  check('tr', [
    ['12 adet mantı', 'manti:250*'], ['12 mantı', 'manti:250*'], ['on iki tane mantı', 'manti:250*'], ['10 hamsi', 'hamsi:150*'], ['5 adet hamsi', 'hamsi:150*'], ['30 adet leblebi', 'leblebi:30*'],
    ['3 İzmir köfte', 'izmir-kofte:250*'], ['4 adet kuzu şiş', 'kuzu-sis:150*'], ['10 makarna', 'makarna:180*'], ['3 parça tavuk', 'tavuk-izgara:150*'],
  ]);
  check('en', [['15 pieces of manti', 'manti:250*'], ['10 anchovies', 'hamsi:150*'], ['3 pieces of chicken', 'tavuk-izgara:150*'], ['40 sunflower seeds', 'aycekirdegi:30*']]);

  // Tane ağırlığı USDA'dan bilinen yemek grama çevrilir
  check('tr', [
    ['15 üzüm', 'uzum:73.5'], ['20 tane üzüm', 'uzum:98'], ['10 kiraz', 'kiraz:82'], ['20 kuru üzüm', 'kuru-uzum:10'], ['15 antep fıstığı', 'antep-fistigi:9'], ['20 adet patates kızartması', 'patates-kizartmasi:100'],
    ['20 yaban mersini', 'us-yaban-mersini:40'], ['4 dilim salatalık', 'salatalik:28'], ['3 dilim domates', 'domates:60'], ['20 adet ravioli', 'dy-ravioli:760'], ['60 badem', 'us-badem:72'],
  ]);
  check('en', [['12 grapes', 'uzum:58.8'], ['5 grapes and 2 eggs', 'uzum:24.5 yumurta-haslama:100'], ['20 french fries', 'patates-kizartmasi:100'], ['10 potato chips', 'us-patates-cipsi:20'], ['15 tortilla chips', 'us-tortilla-cipsi:45'], ['10 ravioli', 'dy-ravioli:380'], ['a dozen cherries', 'kiraz:98.4']]);

  // Ölçüsü zaten tane, dilim ya da yumurta olan yemek
  check('tr', [
    ['5 adet baklava', 'baklava:200*'], ['3 adet pastırma', 'pastirma:24*'], ['3 sahanda yumurta', 'sahanda-yumurta:172.5'], ['2 dilim elma', 'elma:180*'], ['3 köfte', 'izgara-kofte:90'], ['8 adet ceviz', 'ceviz:40'],
  ]);

  // Porsiyon olabilecek sayılar porsiyon kalır
  check('tr', [
    ['2 çorba', 'mercimek-corbasi:500'], ['2 tane mercimek çorbası', 'mercimek-corbasi:500*'], ['2 döner', 'et-doner:240'], ['2 adet iskender', 'iskender:700*'], ['2 mantı', 'manti:500'], ['3 porsiyon mantı', 'manti:750'],
    ['8 kase çorba', 'mercimek-corbasi:2000'], ['6 çay', 'cay:600'], ['bir kase üzüm', 'uzum:120'], ['üzüm', 'uzum:120*'], ['2 patates kızartması', 'patates-kizartmasi:240'],
  ]);
  check('en', [['2 doner', 'et-doner:240'], ['2 bowls of lentil soup', 'mercimek-corbasi:500'], ['3 beers', 'bira:990'], ['two plates of pasta', 'makarna:360'], ['a bag of chips', 'us-patates-cipsi:57']]);

  it('tane ağırlıkları kaynaktaki değerdir', () => {
    // Kaynak: USDA FoodData Central porsiyon kayıtları (src/data/catalog.ts ve scripts/build-usda.mjs içinde numaraları yazılı)
    const piece = (id: string) => (CATALOG_BY_ID.get(id) ?? USDA_BY_ID.get(id))!.measures.find((m) => /^(adet|dilim)$/.test(m.label))?.grams;
    expect(Object.fromEntries(['uzum', 'kiraz', 'kuru-uzum', 'antep-fistigi', 'patates-kizartmasi', 'domates', 'us-yaban-mersini', 'us-patates-cipsi', 'us-tortilla-cipsi'].map((id) => [id, piece(id)]))).toEqual({
      uzum: 4.9, kiraz: 8.2, 'kuru-uzum': 0.5, 'antep-fistigi': 0.6, 'patates-kizartmasi': 5, domates: 20, 'us-yaban-mersini': 2, 'us-patates-cipsi': 2, 'us-tortilla-cipsi': 3,
    });
  });
});

describe('pişirme sözcüğü ayrı yemek değildir', () => {
  check('tr', [
    ['ızgara somon ve haşlanmış patates', 'us-somon:140* us-haslanmis-patates:167*'], ['ızgara balık', 'levrek:200*'], ['ızgara hamsi', 'hamsi:150* ?? ızgara'], ['ızgara biftek', 'us-biftek:160*'], ['ızgara sebze', ' ?? ızgara sebze'],
    ['fırında tavuk', 'tavuk-izgara:150* ?? fırında'], ['fırında makarna', 'makarna:180* ?? fırında'], ['haşlanmış tavuk', 'tavuk-izgara:150* ?? haşlanmış'], ['haşlanmış karnabahar', 'karnabahar:150*'], ['haşlanmış brokoli', 'us-brokoli:155*'],
    ['kızarmış ekmek', 'beyaz-ekmek:30*'], ['kızarmış patates', 'patates-kizartmasi:120*'], ['kızarmış balık', 'dy-kizarmis-balik:140*'], ['kızarmış tavuk', 'us-kizarmis-tavuk-gogsu:175*'], ['buharda balık', 'levrek:200* ?? buharda'],
    ['közlenmiş biber', 'us-kirmizi-biber:120* ?? közlenmiş'], ['tavada yumurta', 'sahanda-yumurta:115*'], ['patates haşlama', 'us-haslanmis-patates:167*'], ['balık buğulama', 'levrek:200* ?? buğulama'], ['somon ızgara, pilav', 'us-somon:140* pirinc-pilavi:150*'],
    ['1 porsiyon ızgara somon 150 gram', 'us-somon:150'], ['2 haşlanmış yumurta ve domates', 'yumurta-haslama:100 domates:120*'],
    // Böyle bir yemek varsa o seçilir
    ['ızgara köfte', 'izgara-kofte:180*'], ['ızgara tavuk', 'tavuk-izgara:150*'], ['ızgara levrek', 'levrek:200*'], ['haşlanmış yumurta', 'yumurta-haslama:50*'], ['fırında somon', 'us-somon:140*'], ['fırında patates', 'us-firin-patates:285*'],
    ['fırında köfte', 'izmir-kofte:250*'], ['kızarmış pirinç', 'us-kizarmis-pirinc:198*'], ['közlenmiş patlıcan', 'patlican-salatasi:120*'], ['tavuk ızgara', 'tavuk-izgara:150*'], ['kızartma', 'patates-kizartmasi:120*'],
  ]);
  check('en', [
    ['grilled salmon', 'us-somon:140*'], ['grilled steak', 'us-biftek:160*'], ['grilled chicken', 'tavuk-izgara:150*'], ['grilled vegetables', ' ?? grilled vegetables'], ['boiled potatoes', 'us-haslanmis-patates:167*'], ['boiled chicken', 'tavuk-izgara:150* ?? boiled'],
    ['boiled rice', 'us-beyaz-pirinc:158*'], ['steamed broccoli', 'us-brokoli:155*'], ['steamed rice', 'us-beyaz-pirinc:158*'], ['baked chicken', 'tavuk-izgara:150* ?? baked'], ['roasted chicken', 'tavuk-izgara:150* ?? roasted'], ['toasted bread', 'beyaz-ekmek:30*'],
    ['fried fish', 'dy-kizarmis-balik:140*'], ['fried potatoes', 'patates-kizartmasi:120*'], ['fried chicken', 'us-kizarmis-tavuk-gogsu:175*'], ['2 boiled eggs and toast', 'yumurta-haslama:100 beyaz-ekmek:30*'],
    ['boiled egg', 'yumurta-haslama:50*'], ['fried egg', 'sahanda-yumurta:115*'], ['baked potato', 'us-firin-patates:285*'], ['baked beans', 'us-baked-beans:260*'], ['grilled cheese sandwich', 'us-peynirli-tost:116*'], ['roast turkey', 'us-hindi:120*'],
    ['steamed dumplings', ' ?? steamed dumplings'], ['roasted chickpeas', 'leblebi:30*'], ['roasted eggplant', 'patlican-salatasi:120*'],
  ]);
  // Aynı hatanın kardeşleri: tek başına tutan niteleyen sözcük
  check('tr', [['çiğ badem', 'us-badem:28.4*'], ['az pişmiş biftek', 'us-biftek:160*'], ['bol soğanlı köfte', 'izgara-kofte:180* ?? soğanlı'], ['yeşil elma', 'elma:180* ?? yeşil'], ['kuru incir', 'us-kuru-incir:24*'], ['beyaz peynir', 'beyaz-peynir:30*']]);
  check('en', [['green tea', 'us-yesil-cay:240*'], ['green beans', 'taze-fasulye:200*'], ['pan fried chicken', 'us-kizarmis-tavuk-gogsu:175*'], ['fish and chips', 'dy-kizarmis-balik:140* patates-kizartmasi:120*']]);
  // Virgülsüz cümlede sözcük doğru yemeğe yazılır
  check('tr', [
    ['1 yumurta haşlanmış patates', 'yumurta-haslama:50 us-haslanmis-patates:167*'], ['somon ızgara pilav', 'us-somon:140* pirinc-pilavi:150*'], ['haşlanmış 2 yumurta', 'yumurta-haslama:100'], ['közlenmiş kırmızı biber', 'us-kirmizi-biber:120* ?? közlenmiş'],
    ['haşlanmış taze patates', 'us-haslanmis-patates:167*'], ['ızgara köfte ekmek', 'kofte-ekmek:280*'], ['balık ızgarası', 'levrek:200*'],
  ]);

  it('kullanıcının kendi yemeği önce gelir; tarifte çiğ malzeme bulunur', () => {
    const own: Food = { ...CATALOG[0], id: 'ozel-1', name: 'Izgara sebze', source: 'ozel', measures: [{ label: 'tabak', grams: 240 }] };
    expect(show('ızgara sebze', 'tr', [...tr, own])).toBe('ozel-1:240*');
    expect(show('2 haşlanmış pırasa', 'tr', [...INGREDIENT_FOODS, ...tr])).toMatch(/^malz-pirasa:/);
  });
});

describe('olumsuz cümle ve ölçü sözcükleri', () => {
  check('tr', [
    ['hiç ekmek yemedim', ''], ['ekmek yemedim, 2 yumurta yedim', 'yumurta-haslama:100'], ['öğlen çorba içtim ama ekmek yemedim', 'mercimek-corbasi:250*'], ['çay içmedim', ''], ['ekmek ve peynir yemedim', ''],
    ['2 yumurta yedim, ekmek yemiyorum', 'yumurta-haslama:100'], ['ekmek yok, bir elma', 'elma:180'], ['çay şeker olmadan', 'cay:100*'], ['simit yedim çay içmedim', 'simit:110*'],
    ['kızarmış but', 'us-kizarmis-but:85*'],
  ]);
  check('en', [
    ['no bread, 2 eggs', 'yumurta-haslama:100'], ['I did not eat bread', ''], ["I didn't eat bread but had 2 eggs", 'yumurta-haslama:100'], ['I had eggs without bread', 'yumurta-haslama:50*'], ['coffee without sugar', 'us-filtre-kahve:240*'],
    ['coffee without sugar and 2 eggs', 'us-filtre-kahve:240* yumurta-haslama:100'], ['coffee without sugar and toast', 'us-filtre-kahve:240* ?? toast'], ['never ate dessert', ''],
  ]);
  check('tr', [
    ['2 küp şeker', 'seker:6'], ['çay 2 küp şekerle', 'cay:100* seker:6'], ['2 top dondurma', 'us-vanilyali-dondurma:240'], ['4 halka kalamar', 'dy-kalamar:60'], ['2 fileto somon', 'us-somon:280'],
    ['1 kibrit kutusu peynir', 'beyaz-peynir:30'], ['halka tatlı', 'dy-churros:135*'],
  ]);
  check('en', [['2 cubes of sugar', 'seker:6'], ['2 scoops of ice cream', 'us-vanilyali-dondurma:240'], ['3 calamari rings', 'dy-kalamar:45'], ['1 fillet of salmon', 'us-somon:140']]);
});

describe('yemekten sonra yalnız ölçü ve gram söylenince gram geçerlidir', () => {
  check('tr', [
    ['somon fileto 200 gram', 'us-somon:200'], ['pizza dilim 120 g', 'us-peynirli-pizza:120'], ['kalamar halka 80 g', 'dy-kalamar:80'], ['çorba kase 300 g', 'mercimek-corbasi:300'], ['ekmek dilim', 'beyaz-ekmek:30'],
    ['ekmek 2 dilim, 60 gram peynir', 'beyaz-ekmek:60 beyaz-peynir:60'],
    ['su böreği dilim 200 gr 1 ayran', 'su-boregi:200 ayran:200'], ['kaşar 2 dilim 50 gram peynir', 'kasar:40 beyaz-peynir:50'], ['2 muz 100 gram', 'muz:240 ?? 100 gram'], ['200 gram pilav 150 gram', 'pirinc-pilavi:200 ?? 150 gram'],
  ]);
  check('en', [
    ['salmon fillet 150 g', 'us-somon:150'], ['pizza slice 120 g', 'us-peynirli-pizza:120'], ['calamari rings 80 g', 'dy-kalamar:80'], ['cheese slice 30 g', 'beyaz-peynir:30'], ['3 calamari rings', 'dy-kalamar:45'],
    ['salmon fillet, 150 g rice', 'us-somon:140 pirinc-pilavi:150'],
  ]);
});

describe('yerine başkası yenen yemek eklenmez', () => {
  check('tr', [
    ['pilav yerine salata yedim', 'coban-salatasi:200*'], ['salata yedim pilav yerine', 'coban-salatasi:200*'], ['çay yerine kahve içtim', 'turk-kahvesi:65*'], ['çorba içtim, ekmek yerine 2 simit yedim', 'mercimek-corbasi:250* simit:220'],
    ['pilav ve ekmek yerine salata yedim', 'coban-salatasi:200*'],
  ]);
  check('en', [
    ['rice instead of bread', 'pirinc-pilavi:150*'], ['instead of bread i had rice', 'pirinc-pilavi:150*'], ['salad instead of rice and a coffee', 'coban-salatasi:200* us-filtre-kahve:240'], ['i had pizza instead', 'us-peynirli-pizza:119*'], ['rice rather than bread, 2 eggs', 'pirinc-pilavi:150* yumurta-haslama:100'],
    ['i had fries instead of rice with 2 eggs', 'patates-kizartmasi:120* yumurta-haslama:100'],
  ]);
});

describe('listede olmayan yiyecek başka yemeğe dönüşmez', () => {
  const missing = {
    tr: `jambon labne pişmaniye kabak rakı hardal margarin krema kaymak çökelek hellim turp pancar lahana biber soğan sarımsak kereviz pırasası maydanoz
      ayva kiraz-suyu şalgam uskumru palamut istavrit sardalya kokoreç kavurma cin viski votka bar galeta grisini jelibon tofu kinoa kaz ördek sos fıstık`.split(/\s+/).filter((w) => !/-|ası$/.test(w)),
    en: `pickle ham tofu cod mackerel shrimp clams pepper peppers peas beet beets leek cabbage zucchini pumpkin squash radish turnip celery kale lemon lime cream stew gravy cider gin rum
      bacon-bits cottage ranch-dip mushrooms mustard sardines crab lobster duck veal cranberries coconut`.split(/\s+/).filter((w) => !w.includes('-')),
  };
  it.each(['tr', 'en'] as const)('%s: tek başına ve miktarla', (lang) => {
    const wrong = missing[lang].flatMap((w) => [w, lang === 'tr' ? `2 dilim ${w}` : `2 slices of ${w}`]).map((q) => [q, show(q, lang)]).filter(([, r]) => !r.startsWith(' ?? '));
    expect(wrong).toEqual([]);
  });
  check('tr', [
    ['bir kutu ton balığı', 'us-ton-baligi:171*'], ['kırmızı biber', 'us-kirmizi-biber:120*'], ['domates salatası', ' ?? domates salatası'], ['badem sütü', ' ?? badem sütü'], ['elma suyu', 'us-elma-suyu:209*'], ['kabak çorbası', ' ?? kabak çorbası'],
    ['2 kırmızı biber, 1 elma', 'us-kirmizi-biber:240 elma:180'], ['soya sosu', ' ?? soya sosu'], ['protein tozu', ' ?? protein tozu'], ['zeytin ezmesi', ' ?? zeytin ezmesi'], ['filtre kahve', 'us-filtre-kahve:240*'], ['biberli menemen', 'menemen:200* ?? biberli'], ['hindi göğsü', 'us-hindi:120*'], ['salatalık turşusu', 'us-salatalik-tursusu:30*'], ['lahana turşusu', 'dy-lahana-tursusu:140*'], ['kabak tatlısı', ' ?? kabak tatlısı'],
    // Aynı sözcüklerle listedeki yemekler
    ['biber dolması', 'dolma-biber:260*'], ['kabak mücveri', 'mucver:90*'], ['mısır gevreği', 'misir-gevregi:30*'], ['soğan halkası', 'us-sogan-halkasi:120*'], ['lahana sarması', 'dy-lahana-sarmasi:206*'], ['domates çorbası', 'domates-corbasi:250*'],
    ['portakal suyu', 'portakal-suyu:200*'], ['fıstık ezmesi', 'us-fistik-ezmesi:16*'], ['ton balıklı sandviç', 'us-ton-sandvic:180*'], ['mercimek', 'mercimek-corbasi:250*'], ['pırasa', 'zeytinyagli-pirasa:200*'],
  ]);
  check('tr', [['1 paket cips', 'us-patates-cipsi:57'], ['cips', 'us-patates-cipsi:57*'], ['patates kızartması', 'patates-kizartmasi:120*']]);
  check('en', [
    ['soup', 'mercimek-corbasi:250*'], ['a bowl of soup', 'mercimek-corbasi:250'], ['roast beef sandwich', ' ?? roast beef sandwich'], ['almond milk', ' ?? almond milk'], ['tomato juice', ' ?? tomato juice'], ['banana bread', ' ?? banana bread'],
    ['hot dog', 'us-dana-sosis:57*'], ['cherry pie', ' ?? cherry pie'], ['mayo', 'mayonez:14*'], ['guac and tortilla chips', 'us-guacamole:45* us-tortilla-cipsi:30*'], ['apple cider', ' ?? apple cider'], ['chocolate milk', 'us-kakaolu-sut:248*'], ['mac and cheese', 'us-mac-cheese:230*'], ['ham and cheese sandwich', 'us-jambon-sandvic:135*'], ['tuna sandwich', 'us-ton-sandvic:180*'], ['peanut butter', 'us-fistik-ezmesi:16*'], ['stuffed peppers', 'dolma-biber:260*'], ['chicken curry', 'dy-tavuk-kori:240*'], ['apple pie', 'us-elmali-turta:150*'],
  ]);
  it('listede adı geçen yemek "listede yok" sayılmaz', () => {
    const names = [...tr, ...en].map((f) => normalizeTr(f.name.replace(/\(.*\)/, '')));
    expect(names.filter((n) => UNLISTED.has(n) || UNLISTED_PAIRS.has(n))).toEqual([]);
  });
  it('aramada da en olası yemek baştadır', () => {
    expect(['soup', 'turkey', 'fish'].map((q) => searchFoods(q, en)[0].id)).toEqual(['mercimek-corbasi', 'us-hindi', 'levrek']);
    expect(['cips', 'çorba', 'pizza'].map((q) => searchFoods(q, tr)[0].id)).toEqual(['us-patates-cipsi', 'mercimek-corbasi', 'us-peynirli-pizza']);
  });
  it('kişinin kendi yemeği bulunur', () => {
    const own = (name: string): Food => ({ ...CATALOG_BY_ID.get('kasar')!, id: `ozel-${name}`, name, aliases: [], nameEn: undefined, source: 'ozel' });
    expect(show('2 dilim salam', 'tr', [...tr, own('Salam')])).toBe('ozel-Salam:40');
    expect(show('turşu', 'tr', [...tr, own('Karışık turşu')])).toContain('ozel-Karışık turşu');
    expect(show('1 bardak badem sütü', 'tr', [...tr, { ...own('Alpro badem sütü'), source: 'off' }])).toContain('ozel-Alpro badem sütü');
    expect(show('200 gram tavuk but', 'tr', [...INGREDIENT_FOODS, ...tr])).toBe('malz-tavuk-but:200');
  });
});

describe('yazım hatası', () => {
  const rows = {
    tr: `menemn=menemen mercimk_çorbası=mercimek-corbasi yogrut=yogurt yoğrt=yogurt yumrta=yumurta-haslama yumurat=yumurta-haslama peynr=beyaz-peynir penir=beyaz-peynir ekmk=beyaz-ekmek emkek=beyaz-ekmek ekmel=beyaz-ekmek
      slata=coban-salatasi pilva=pirinc-pilavi plav=pirinc-pilavi dönre=et-doner köfet=izgara-kofte köfe=izgara-kofte lahmacum=lahmacun lamacun=lahmacun karnıyark=karniyarik baklva=baklava bakalva=baklava simti=simit elam=elma
      portkal=portakal mandlina=mandalina karpz=karpuz makrna=makarna tavk=tavuk-izgara domtes=domates salatlık=salatalik zetin=siyah-zeytin ayrn=ayran iskendr=iskender şakşka=saksuka hamburgr=us-hamburger künfe=kunefe sütlaş=sutlac
      pastrma=pastirma sucku=sucuk matı=manti börk=su-boregi poğça=pogaca bulgr_pilavı=bulgur-pilavi patates_kızartmsı=patates-kizartmasi kuru_fasulya=kuru-fasulye`,
    en: `chiken=tavuk-izgara chikcen=tavuk-izgara egs=yumurta-haslama yogrt=yogurt bananna=muz bannana=muz tomatoe=domates hamberger=us-hamburger pancaks=us-pancake burito=us-burrito cofee=us-filtre-kahve coffe=us-filtre-kahve
      cheees=beyaz-peynir chese=beyaz-peynir salmn=us-somon strawbery=us-cilek oragne=portakal orenge=portakal watermellon=karpuz baklva=baklava cucmber=salatalik peanut_buter=us-fistik-ezmesi avacado=us-avokado brad=beyaz-ekmek`,
  };
  it.each(['tr', 'en'] as const)('%s: çözülmeye devam eder', (lang) => {
    const bad = rows[lang].split(/\s+/).map((x) => x.replace(/_/g, ' ').split('=')).filter(([q, id]) => parseMealText(q, lang === 'tr' ? tr : en, lang).items.map((x) => x.food.id).join() !== id);
    expect(bad).toEqual([]);
  });
});

describe('sondaki olumsuz fiil yalnız kendi yemeğini çıkarır (N-02)', () => {
  check('tr', [
    ['2 lahmacun, 1 salata ayran içmedim', 'lahmacun:320 coban-salatasi:200'], ['1 tabak makarna 1 kase yoğurt ekmek yemedim', 'makarna:180 yogurt:150'], ['mercimek çorbası salata ekmek almadım', 'mercimek-corbasi:250* coban-salatasi:200*'],
    ['ekmek ve pilav yemedim', ''], ['2 yumurta, ekmek ve peynir yemedim', 'yumurta-haslama:100'], ['simit peynir ve zeytin yemedim', 'simit:110*'], ['ekmek ve peynir yok', ''], ['2 yumurta hiç ekmek yemedim', 'yumurta-haslama:100'],
    ['yumurta salam yemedim', 'yumurta-haslama:50*'], ['çaya şeker koymadım', 'cay:100*'],
    // Kapsamı belli olmayan yemek ne eklenir ne sessizce silinir
    ['2 yumurta ve ekmek yemedim', ' ?? 2 yumurta'], ['peynir ve çay içmedim', ' ?? peynir'], ['ekmek ve peynir istemedim', ''],
  ]);
  check('en', [['coffee without sugar toast', 'us-filtre-kahve:240* ?? toast'], ['salad with no cheese or bread', 'coban-salatasi:200*']]);
});

describe('öğün adı yemek değildir (N-04)', () => {
  check('tr', [
    ['öğle yemeği: kuru fasulye', 'kuru-fasulye:220*'], ['yemek yedim', ''], ['ana yemek köfte', 'izgara-kofte:180*'], ['akşam yemeği köfte', 'izgara-kofte:180*'], ['yemekten sonra çay', 'cay:100*'], ['kuru fasulye öğle yemeği', 'kuru-fasulye:220*'],
    ['ıspanak yemeği', 'ispanak-yemegi:200*'], ['ıspanak', 'ispanak-yemegi:200*'], ['nohut yemeği', 'nohut:220*'], ['patates yemeği', ' ?? patates yemeği'], ['2 yemek kaşığı pilav', 'pirinc-pilavi:40'],
  ]);
});

describe('"ne … ne …" (N-05)', () => {
  check('tr', [['ne pilav ne ekmek yedim, sadece salata', 'coban-salatasi:200*'], ['akşam ne çay ne kahve içtim', ''], ['2 yumurta yedim ne ekmek ne peynir', 'yumurta-haslama:100'], ['ne pilav ne ekmek sadece salata yedim', 'coban-salatasi:200*'], ['ne pilav ne ekmek salata yedim', ' ?? salata']]);
  check('en', [['neither rice nor bread', ''], ['i had neither rice nor bread, just 2 eggs', 'yumurta-haslama:100'], ['neither rice nor bread just salad', 'coban-salatasi:200*']]);
});

describe('"bi dilim", "2şer dilim" (N-06)', () => {
  check('tr', [
    ['2 yumurta bi dilim ekmek', 'yumurta-haslama:100 beyaz-ekmek:30'], ['2şer dilim ekmek', 'beyaz-ekmek:60'], ["4'er tane sigara böreği", 'sigara-boregi:120'], ['ikişer dilim ekmek', 'beyaz-ekmek:60'], ['2 simit bi bardak çay', 'simit:220 cay:100'],
    ['bi de ayran', 'ayran:200*'], ['simit bir de 2 ayran', 'simit:110* ayran:400'],
  ]);
});

describe('başka bir yemeğin adının parçası olan sözcük o yemeği çağırmaz (N-03, N-07)', () => {
  check('tr', [
    ['1 bardak süte 4 yemek kaşığı yulaf', 'sut:200 yulaf:40'], ['ekmeğe bal', 'beyaz-ekmek:30* bal:10*'], ['peynirsiz tost', 'kasarli-tost:130* ?? peynirsiz'], ['kuzu güveç', 'etli-guvec:250* ?? kuzu'], ['tavuk güveç', ' ?? tavuk güveç'], ['kuzu tandır', ' ?? kuzu tandır'],
    ['kuzu sote', 'et-sote:180* ?? kuzu'], ['ton balıklı salata', 'coban-salatasi:200* ?? ton balıklı'], ['et', ' ?? et'], ['sebze', ' ?? sebze'], ['sosis', 'us-dana-sosis:57*'], ['2 dilim ıspanaklı', ' ?? 2 dilim ıspanaklı'],
    ['makarna bolonez', 'dy-bolonez:250*'], ['margarita pizza', 'us-peynirli-pizza:119*'],
    // Adının bir parçasıyla anılan yemekler bulunmaya devam eder
    ['adana', 'adana:180*'], ['ezogelin', 'ezogelin:250*'], ['çoban salata', 'coban-salatasi:200*'], ['pekmez', 'pekmez:20*'], ['güveç', 'etli-guvec:250*'], ['lazanya', 'us-lazanya:250*'], ['musakka', 'musakka:220*'], ['somon', 'us-somon:140*'],
  ]);
  check('en', [
    ['tuna salad', ' ?? tuna salad'], ['turkish tea', 'cay:100* ?? turkish'], ['turkish breakfast: 2 eggs', 'yumurta-haslama:100 ?? turkish'], ['turkish pizza', 'us-peynirli-pizza:119* ?? turkish'], ['blueberry muffin', 'us-muffin:130* ?? blueberry'],
    ['2 banana pancakes', 'us-pancake:180 ?? banana'], ['beef burrito', 'us-burrito:220* ?? beef'], ['beef tacos', 'us-taco:210* ?? beef'], ['rice with meat', 'pirinc-pilavi:150* ?? meat'], ['chicken and broccoli', 'tavuk-izgara:150* us-brokoli:155*'],
    ['coffee, black', 'us-filtre-kahve:240*'], ['2 slices whole wheat toast', 'tam-bugday-ekmegi:60'], ['spaghetti bolognese', 'dy-bolonez:250*'], ['macaroni and cheese', 'us-mac-cheese:230*'], ['cheese omelette', 'us-cirpilmis-yumurta:110* ?? cheese'], ['chili with meat', 'us-chili:255*'],
    ['fish tacos', 'us-taco:210* ?? fish'], ['fish curry', ' ?? fish curry'], ['fish burger', ' ?? fish burger'], ['fish sticks', ' ?? fish sticks'], ['fish', 'levrek:200*'], ['grilled fish', 'levrek:200*'], ['fish, rice and salad', 'levrek:200* pirinc-pilavi:150* coban-salatasi:200*'],
    ['egg fried rice', 'us-kizarmis-pirinc:198* ?? egg'], ['sweet and sour pork', ' ?? sweet ?? sour pork'], ['beef', ' ?? beef'], ['juice', ' ?? juice'],
    ['fries', 'patates-kizartmasi:120*'], ['naan', 'dy-naan:177*'], ['olives', 'siyah-zeytin:20*'], ['wings', 'tavuk-kanat:140*'], ['carrots', 'havuc:60*'],
  ]);
});

describe('söylenen boy ve ölçü (N-08)', () => {
  check('en', [['small latte', 'us-latte:240'], ['large croissant', 'dy-kruvasan:73'], ['latte', 'us-latte:480*'], ['one & a half bagels', 'us-bagel:157.5'], ['2 eggs n toast', 'yumurta-haslama:100 beyaz-ekmek:30*']]);
  check('tr', [
    ['küçük boy latte', 'us-latte:240'], ['1 latte küçük boy', 'us-latte:240'], ['yayla çorbası 2 kepçe', 'yayla:260*'], ['pizza 3 dilim kola zero', 'us-peynirli-pizza:357 us-sekersiz-kola:360*'], ['çay 2 dilim ekmek zeytin', 'cay:100* beyaz-ekmek:60 siyah-zeytin:20*'],
  ]);
});

describe('kararsız kalınca sessizce ne eklenir ne silinir', () => {
  check('tr', [
    ['kahveme şeker atmadım', 'turk-kahvesi:65*'], ['mercimek çorba pilav tavuk', 'mercimek-corbasi:250* pirinc-pilavi:150* tavuk-izgara:150*'], ['yumurta ekmek çay', 'yumurta-haslama:50* beyaz-ekmek:30* cay:100*'], ['köfte patates salata ayran', 'izgara-kofte:180* patates-kizartmasi:120* coban-salatasi:200* ayran:200*'],
    ['büyük boy pizza 2 dilim', 'us-peynirli-pizza:238'], ['yoğurtlu mantı', 'manti:250*'], ['tost (kaşarlı) 1 adet', 'kasarli-tost:130'], ['hindi sote', ' ?? hindi sote'], ['dana güveç', 'etli-guvec:250* ?? dana'],
    // Alışılmış bileşik adlar tek yemek kalır
    ['tavuk döner', 'tavuk-doner:120*'], ['kaşar tost', 'kasarli-tost:130*'], ['patates salatası', 'us-patates-salatasi:275*'], ['tavuklu pilav', 'tavuklu-pilav:300*'], ['yumurtalı ekmek', 'us-yumurtali-ekmek:65*'],
  ]);
  check('en', [
    ['shrimp fried rice', 'us-kizarmis-pirinc:198* ?? shrimp'], ['turkey club sandwich', 'us-club-sandvic:130* ?? turkey'], ['potato soup', ' ?? potato soup'], ['whole wheat bagel', 'us-bagel:105* ?? whole wheat'], ['tuna salad sandwich', 'us-ton-sandvic:180*'],
    ['eggs pancakes', 'yumurta-haslama:50* us-pancake:180*'], ['dark chocolate 20 g', 'us-bitter-cikolata:20'],
  ]);
  it('her yemeğin kendi adı Türkçede kendisini getirir', () => {
    const bad = tr.map((f) => [f.id, parseMealText(f.name.replace(/\(.*?\)/g, ' '), tr, 'tr').items.map((x) => x.food.id).join()]).filter(([id, found]) => id !== found);
    expect(bad).toEqual([]);
  });
});

describe('ayrı ya da bitişik yazılan ad (N-13)', () => {
  check('tr', [
    ['hünkar beğendi', 'hunkar-begendi:250*'], ['karnı yarık', 'karniyarik:250*'], ['2 karnı yarık ve ayran', 'karniyarik:500 ayran:200*'], ['içli köfte karnı yarık', 'icli-kofte:160* karniyarik:250*'], ['karnı yarık yemedim', ''], ['ay çekirdeği', 'aycekirdegi:30*'], ['2 şeker pare', 'sekerpare:80'], ['zeytin yağlı fasulye', 'taze-fasulye:200*'], ['portakal suyu', 'portakal-suyu:200*'],
    ['imambayıldı', 'imam-bayildi:200*'], ['çiğköfte', 'cig-kofte:200*'], ['3 sigaraböreği', 'sigara-boregi:90'], ['mercimekçorbası ve simit', 'mercimek-corbasi:250* simit:110*'],
    // Bitişik adı olmayan iki yemek iki yemek kalır
    ['ekmek peynir', 'beyaz-ekmek:30* beyaz-peynir:30*'], ['çay şeker', 'cay:100* seker:3*'], ['su böreği', 'su-boregi:150*'],
  ]);
  check('en', [['pan cakes', 'us-pancake:180*'], ['cheese burger', 'us-cheeseburger:165*'], ['icecream', 'us-vanilyali-dondurma:120*'], ['friedrice', 'us-kizarmis-pirinc:198*'], ['butter, milk', 'tereyagi:5* sut:200*'], ['meat loaf beef', 'us-meatloaf:108*']]);
});

describe('yemekle birlikte söylenen su (H-24)', () => {
  it.each([
    ['mercimek çorbası ve 2 bardak su', 'tr', true], ['1 simit, 1 bardak su', 'tr', true], ['lentil soup and 2 glasses of water', 'en', true], ['su', 'tr', true], ['2 simit su içmedim', 'tr', undefined], ['maden suyu', 'tr', undefined], ['su böreği', 'tr', undefined],
  ] as const)('%s', (text, lang, water) => {
    const r = parseMealText(text, lang === 'tr' ? tr : en, lang);
    expect(r.water).toBe(water);
    expect(r.unknown).toEqual([]);
  });
});
