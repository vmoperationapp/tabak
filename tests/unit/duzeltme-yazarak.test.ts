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
    ['ızgara somon ve haşlanmış patates', 'us-somon:140* ?? haşlanmış patates'], ['ızgara balık', 'levrek:200*'], ['ızgara hamsi', 'hamsi:150*'], ['ızgara biftek', 'us-biftek:160*'], ['ızgara sebze', ' ?? ızgara sebze'],
    ['fırında tavuk', 'tavuk-izgara:150*'], ['fırında makarna', 'makarna:180*'], ['haşlanmış tavuk', 'tavuk-izgara:150*'], ['haşlanmış karnabahar', 'karnabahar:150*'], ['haşlanmış brokoli', ' ?? haşlanmış brokoli'],
    ['kızarmış ekmek', 'beyaz-ekmek:30*'], ['kızarmış patates', 'patates-kizartmasi:120*'], ['kızarmış balık', 'dy-kizarmis-balik:140*'], ['kızarmış tavuk', 'us-kizarmis-tavuk-gogsu:175*'], ['buharda balık', 'levrek:200*'],
    ['közlenmiş biber', ' ?? közlenmiş biber'], ['tavada yumurta', 'sahanda-yumurta:115*'], ['patates haşlama', ' ?? patates haşlama'], ['balık buğulama', 'levrek:200*'], ['somon ızgara, pilav', 'us-somon:140* pirinc-pilavi:150*'],
    ['1 porsiyon ızgara somon 150 gram', 'us-somon:150'], ['2 haşlanmış yumurta ve domates', 'yumurta-haslama:100 domates:120*'],
    // Böyle bir yemek varsa o seçilir
    ['ızgara köfte', 'izgara-kofte:180*'], ['ızgara tavuk', 'tavuk-izgara:150*'], ['ızgara levrek', 'levrek:200*'], ['haşlanmış yumurta', 'yumurta-haslama:50*'], ['fırında somon', 'us-somon:140*'], ['fırında patates', 'us-firin-patates:285*'],
    ['fırında köfte', 'izmir-kofte:250*'], ['kızarmış pirinç', 'us-kizarmis-pirinc:198*'], ['közlenmiş patlıcan', 'patlican-salatasi:120*'], ['tavuk ızgara', 'tavuk-izgara:150*'], ['kızartma', 'patates-kizartmasi:120*'],
  ]);
  check('en', [
    ['grilled salmon', 'us-somon:140*'], ['grilled steak', 'us-biftek:160*'], ['grilled chicken', 'tavuk-izgara:150*'], ['grilled vegetables', ' ?? grilled vegetables'], ['boiled potatoes', ' ?? boiled potatoes'], ['boiled chicken', 'tavuk-izgara:150*'],
    ['boiled rice', 'us-beyaz-pirinc:158*'], ['steamed broccoli', ' ?? steamed broccoli'], ['steamed rice', 'us-beyaz-pirinc:158*'], ['baked chicken', 'tavuk-izgara:150*'], ['roasted chicken', 'tavuk-izgara:150*'], ['toasted bread', 'beyaz-ekmek:30*'],
    ['fried fish', 'dy-kizarmis-balik:140*'], ['fried potatoes', 'patates-kizartmasi:120*'], ['fried chicken', 'us-kizarmis-tavuk-gogsu:175*'], ['2 boiled eggs and toast', 'yumurta-haslama:100 beyaz-ekmek:30*'],
    ['boiled egg', 'yumurta-haslama:50*'], ['fried egg', 'sahanda-yumurta:115*'], ['baked potato', 'us-firin-patates:285*'], ['baked beans', 'us-baked-beans:260*'], ['grilled cheese sandwich', 'us-peynirli-tost:116*'], ['roast turkey', 'us-hindi:120*'],
    ['steamed dumplings', 'dy-cin-mantisi:150*'], ['roasted chickpeas', 'leblebi:30*'], ['roasted eggplant', 'patlican-salatasi:120*'],
  ]);
  // Aynı hatanın kardeşleri: tek başına tutan niteleyen sözcük
  check('tr', [['çiğ badem', 'us-badem:28.4*'], ['az pişmiş biftek', 'us-biftek:160*'], ['bol soğanlı köfte', 'izgara-kofte:180* ?? soğanlı'], ['yeşil elma', 'elma:180* ?? yeşil'], ['kuru incir', 'incir:100* ?? kuru'], ['beyaz peynir', 'beyaz-peynir:30*']]);
  check('en', [['green tea', 'cay:100* ?? green'], ['green beans', 'taze-fasulye:200*'], ['pan fried chicken', 'us-kizarmis-tavuk-gogsu:175*'], ['fish and chips', 'dy-kizarmis-balik:140* patates-kizartmasi:120*']]);
  // Virgülsüz cümlede sözcük doğru yemeğe yazılır
  check('tr', [
    ['1 yumurta haşlanmış patates', 'yumurta-haslama:50 ?? haşlanmış patates'], ['somon ızgara pilav', 'us-somon:140* pirinc-pilavi:150*'], ['haşlanmış 2 yumurta', 'yumurta-haslama:100'], ['közlenmiş kırmızı biber', ' ?? közlenmiş kırmızı biber'],
    ['haşlanmış taze patates', ' ?? haşlanmış taze patates'], ['ızgara köfte ekmek', 'kofte-ekmek:280*'], ['balık ızgarası', 'levrek:200*'],
  ]);

  it('kullanıcının kendi yemeği önce gelir; tarifte çiğ malzeme bulunur', () => {
    const own: Food = { ...CATALOG[0], id: 'ozel-1', name: 'Izgara sebze', source: 'ozel', measures: [{ label: 'tabak', grams: 240 }] };
    expect(show('ızgara sebze', 'tr', [...tr, own])).toBe('ozel-1:240*');
    expect(show('2 haşlanmış patates', 'tr', [...INGREDIENT_FOODS, ...tr])).toMatch(/^malz-patates:/);
  });
});

describe('olumsuz cümle ve ölçü sözcükleri', () => {
  check('tr', [
    ['hiç ekmek yemedim', ''], ['ekmek yemedim, 2 yumurta yedim', 'yumurta-haslama:100'], ['öğlen çorba içtim ama ekmek yemedim', 'mercimek-corbasi:250*'], ['çay içmedim', ''], ['ekmek ve peynir yemedim', ''],
    ['2 yumurta yedim, ekmek yemiyorum', 'yumurta-haslama:100'], ['ekmek yok, bir elma', 'elma:180'], ['çay şeker olmadan', 'cay:100*'], ['simit yedim çay içmedim', 'simit:110*'],
    ['kızarmış but', 'us-kizarmis-but:85*'],
  ]);
  check('en', [
    ['no bread, 2 eggs', 'yumurta-haslama:100'], ['I did not eat bread', ''], ["I didn't eat bread but had 2 eggs", 'yumurta-haslama:100'], ['I had eggs without bread', 'yumurta-haslama:50*'], ['coffee without sugar', 'turk-kahvesi:65*'],
    ['coffee without sugar and 2 eggs', 'turk-kahvesi:65* yumurta-haslama:100'], ['coffee without sugar and toast', 'turk-kahvesi:65* ?? toast'], ['never ate dessert', ''],
  ]);
  check('tr', [
    ['2 küp şeker', 'seker:6'], ['çay 2 küp şekerle', 'cay:100* seker:6'], ['2 top dondurma', 'us-vanilyali-dondurma:240'], ['4 halka kalamar', 'dy-kalamar:60'], ['2 fileto somon', 'us-somon:280'],
    ['1 kibrit kutusu peynir', 'beyaz-peynir:30'], ['halka tatlı', 'dy-churros:135*'],
  ]);
  check('en', [['2 cubes of sugar', 'seker:6'], ['2 scoops of ice cream', 'us-vanilyali-dondurma:240'], ['3 calamari rings', 'dy-kalamar:45'], ['1 fillet of salmon', 'us-somon:140']]);
});

describe('yemekten sonra yalnız ölçü ve gram söylenince gram geçerlidir', () => {
  check('tr', [
    ['somon fileto 200 gram', 'us-somon:200'], ['pizza dilim 120 g', 'us-pepperoni-pizza:120'], ['kalamar halka 80 g', 'dy-kalamar:80'], ['çorba kase 300 g', 'mercimek-corbasi:300'], ['ekmek dilim', 'beyaz-ekmek:30'],
    ['ekmek 2 dilim, 60 gram peynir', 'beyaz-ekmek:60 beyaz-peynir:60'],
    ['su böreği dilim 200 gr 1 ayran', 'su-boregi:200 ayran:200'], ['kaşar 2 dilim 50 gram peynir', 'kasar:40 beyaz-peynir:50'], ['2 muz 100 gram', 'muz:240 ?? 100 gram'], ['200 gram pilav 150 gram', 'pirinc-pilavi:200 ?? 150 gram'],
  ]);
  check('en', [
    ['salmon fillet 150 g', 'us-somon:150'], ['pizza slice 120 g', 'us-pepperoni-pizza:120'], ['calamari rings 80 g', 'dy-kalamar:80'], ['cheese slice 30 g', 'beyaz-peynir:30'], ['3 calamari rings', 'dy-kalamar:45'],
    ['salmon fillet, 150 g rice', 'us-somon:140 pirinc-pilavi:150'],
  ]);
});

describe('yerine başkası yenen yemek eklenmez', () => {
  check('tr', [
    ['pilav yerine salata yedim', 'coban-salatasi:200*'], ['salata yedim pilav yerine', 'coban-salatasi:200*'], ['çay yerine kahve içtim', 'turk-kahvesi:65*'], ['çorba içtim, ekmek yerine 2 simit yedim', 'mercimek-corbasi:250* simit:220'],
    ['pilav ve ekmek yerine salata yedim', 'coban-salatasi:200*'],
  ]);
  check('en', [
    ['rice instead of bread', 'pirinc-pilavi:150*'], ['instead of bread i had rice', 'pirinc-pilavi:150*'], ['salad instead of rice and a coffee', 'coban-salatasi:200* turk-kahvesi:65'], ['i had pizza instead', 'us-pepperoni-pizza:102*'], ['rice rather than bread, 2 eggs', 'pirinc-pilavi:150* yumurta-haslama:100'],
    ['i had fries instead of rice with 2 eggs', 'patates-kizartmasi:120* yumurta-haslama:100'],
  ]);
});

describe('listede olmayan yiyecek başka yemeğe dönüşmez', () => {
  const missing = {
    tr: `salam turşu jambon labne pişmaniye kestane kabak mısır brokoli nescafe rakı hardal margarin krema kaymak çökelek hellim turp pancar lahana biber mantar soğan sarımsak kereviz pırasası marul roka maydanoz
      ayva kiraz-suyu şalgam uskumru palamut istavrit sardalya kokoreç kavurma kıyma cin viski votka bar kek kraker galeta grisini gofret jelibon tofu kinoa kaz ördek sos fıstık`.split(/\s+/).filter((w) => !/-|ası$/.test(w)),
    en: `pickle ham salami tofu cod tuna mackerel shrimp clams pepper peppers corn peas beet beets leek cabbage zucchini pumpkin squash radish turnip celery kale lemon lime cake cream stew gravy cider gin rum
      bacon-bits cottage ranch-dip mushrooms mustard sardines crab lobster duck veal peanuts cranberries coconut`.split(/\s+/).filter((w) => !w.includes('-')),
  };
  it.each(['tr', 'en'] as const)('%s: tek başına ve miktarla', (lang) => {
    const wrong = missing[lang].flatMap((w) => [w, lang === 'tr' ? `2 dilim ${w}` : `2 slices of ${w}`]).map((q) => [q, show(q, lang)]).filter(([, r]) => !r.startsWith(' ?? '));
    expect(wrong).toEqual([]);
  });
  check('tr', [
    ['bir kutu ton balığı', ' ?? bir kutu ton balığı'], ['kırmızı biber', ' ?? kırmızı biber'], ['domates salatası', ' ?? domates salatası'], ['badem sütü', ' ?? badem sütü'], ['elma suyu', ' ?? elma suyu'], ['kabak çorbası', ' ?? kabak çorbası'],
    ['2 kırmızı biber, 1 elma', 'elma:180 ?? 2 kırmızı biber'], ['soya sosu', ' ?? soya sosu'], ['protein tozu', ' ?? protein tozu'], ['zeytin ezmesi', ' ?? zeytin ezmesi'], ['filtre kahve', 'turk-kahvesi:65* ?? filtre'], ['hünkar beğendi', 'hunkar-begendi:250* ?? beğendi'], ['karnı yarık', 'karniyarik:250* ?? yarık'], ['biberli menemen', 'menemen:200* ?? biberli'], ['hindi göğsü', 'us-hindi:120*'], ['salatalık turşusu', ' ?? salatalık turşusu'], ['lahana turşusu', 'dy-lahana-tursusu:140*'], ['kabak tatlısı', ' ?? kabak tatlısı'],
    // Aynı sözcüklerle listedeki yemekler
    ['biber dolması', 'dolma-biber:260*'], ['kabak mücveri', 'mucver:90*'], ['mısır gevreği', 'misir-gevregi:30*'], ['soğan halkası', 'us-sogan-halkasi:120*'], ['lahana sarması', 'dy-lahana-sarmasi:206*'], ['domates çorbası', 'domates-corbasi:250*'],
    ['portakal suyu', 'portakal-suyu:200*'], ['fıstık ezmesi', 'us-fistik-ezmesi:16*'], ['ton balıklı sandviç', 'us-ton-sandvic:180*'], ['mercimek', 'mercimek-corbasi:250*'], ['pırasa', 'zeytinyagli-pirasa:200*'],
  ]);
  check('tr', [['1 paket cips', 'us-patates-cipsi:57'], ['cips', 'us-patates-cipsi:57*'], ['patates kızartması', 'patates-kizartmasi:120*']]);
  check('en', [
    ['soup', 'mercimek-corbasi:250*'], ['a bowl of soup', 'mercimek-corbasi:250'], ['roast beef sandwich', ' ?? roast beef sandwich'], ['almond milk', ' ?? almond milk'], ['tomato juice', ' ?? tomato juice'], ['banana bread', ' ?? banana bread'],
    ['hot dog', ' ?? hot dog'], ['cherry pie', ' ?? cherry pie'], ['mayo', 'mayonez:14*'], ['guac and tortilla chips', 'us-guacamole:45* us-tortilla-cipsi:30*'], ['apple cider', ' ?? apple cider'], ['chocolate milk', ' ?? chocolate milk'], ['mac and cheese', 'us-mac-cheese:230*'], ['ham and cheese sandwich', 'us-jambon-sandvic:135*'], ['tuna sandwich', 'us-ton-sandvic:180*'], ['peanut butter', 'us-fistik-ezmesi:16*'], ['stuffed peppers', 'dolma-biber:260*'], ['chicken curry', 'dy-tavuk-kori:240*'], ['apple pie', 'us-elmali-turta:150*'],
  ]);
  it('listede adı geçen yemek "listede yok" sayılmaz', () => {
    const names = [...tr, ...en].map((f) => normalizeTr(f.name.replace(/\(.*\)/, '')));
    expect(names.filter((n) => UNLISTED.has(n) || UNLISTED_PAIRS.has(n))).toEqual([]);
  });
  it('aramada da en olası yemek baştadır', () => {
    expect(['soup', 'turkey', 'fish'].map((q) => searchFoods(q, en)[0].id)).toEqual(['mercimek-corbasi', 'us-hindi', 'levrek']);
    expect(['cips', 'çorba', 'pizza'].map((q) => searchFoods(q, tr)[0].id)).toEqual(['us-patates-cipsi', 'mercimek-corbasi', 'us-pepperoni-pizza']);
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
    en: `chiken=tavuk-izgara chikcen=tavuk-izgara egs=yumurta-haslama yogrt=yogurt bananna=muz bannana=muz tomatoe=domates hamberger=us-hamburger pancaks=us-pancake burito=us-burrito cofee=turk-kahvesi coffe=turk-kahvesi
      cheees=beyaz-peynir chese=beyaz-peynir salmn=us-somon strawbery=us-cilek oragne=portakal orenge=portakal watermellon=karpuz baklva=baklava cucmber=salatalik peanut_buter=us-fistik-ezmesi avacado=us-avokado brad=beyaz-ekmek`,
  };
  it.each(['tr', 'en'] as const)('%s: çözülmeye devam eder', (lang) => {
    const bad = rows[lang].split(/\s+/).map((x) => x.replace(/_/g, ' ').split('=')).filter(([q, id]) => parseMealText(q, lang === 'tr' ? tr : en, lang).items.map((x) => x.food.id).join() !== id);
    expect(bad).toEqual([]);
  });
});
