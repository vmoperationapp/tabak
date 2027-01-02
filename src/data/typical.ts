import type { Food } from '../lib/types';

/**
 * Kaç tane yendiği sorulan yiyecekler. Ölçünün adına bakılmaz: aynı ölçü bir dilde "adet", ötekinde "crepe" yazar. Dilimle ve kaşıkla
 * yenenler burada yoktur.
 */
const COUNTED = new Set([
  'us-sushi', 'siyah-zeytin', 'yesil-zeytin', 'sarma', 'dolma-biber', 'mercimek-koftesi', 'mandalina', 'kuru-kayisi', 'sigara-boregi', 'mucver',
  'icli-kofte', 'tavuk-kanat', 'midye-dolma', 'sekerpare', 'lokum', 'incir', 'erik', 'hurma', 'biskuvi', 'us-nugget', 'us-taco', 'us-enchilada',
  'us-pancake', 'us-domuz-sosisi', 'us-domuz-kaburga', 'us-cikolatali-kurabiye', 'dy-cin-mantisi', 'dy-idli', 'dy-falafel', 'dy-churros', 'dy-tamale',
  'dy-krep', 'dy-pierogi', 'dy-patates-mucveri', 'dy-lahana-sarmasi', 'dy-midye',
]);
export const askCount = (food: Food): boolean => COUNTED.has(food.id);

/**
 * Fotoğraf önerisine dokununca eklenen tipik miktar: [ölçü sırası, miktar].
 * Adetle yenen yemeklerde tek adet yanıltıcı olur (1 sarma, 1 nugget); listede olmayan
 * yemekte ilk ölçüden bir tane kullanılır. Bunlar varsayımdır ve ekranda öyle işaretlenir.
 */
const TYPICAL: Record<string, [measure: number, quantity: number]> = {
  sarma: [0, 6],
  'izgara-kofte': [1, 1],
  'mercimek-koftesi': [0, 4],
  'dolma-biber': [0, 2],
  'siyah-zeytin': [0, 5],
  'yesil-zeytin': [0, 5],
  'kuru-kayisi': [0, 4],
  lor: [0, 3],
  humus: [0, 3],
  baklava: [0, 2],
  findik: [1, 1],
  ceviz: [1, 1],
  yulaf: [1, 1],
  mandalina: [0, 2],
  sucuk: [1, 1],
  pastirma: [0, 3],
  'sigara-boregi': [0, 3],
  'midye-dolma': [0, 5],
  'etli-sarma': [1, 1],
  'cig-kofte': [1, 1],
  mucver: [0, 2],
  'icli-kofte': [0, 2],
  'tavuk-kanat': [0, 4],
  sekerpare: [0, 2],
  lokum: [0, 2],
  haydari: [0, 3],
  'acili-ezme': [0, 3],
  'patlican-salatasi': [1, 1],
  erik: [0, 3],
  incir: [0, 2],
  'us-nugget': [0, 6],
  'us-taco': [0, 2],
  'us-enchilada': [0, 2],
  'us-pancake': [0, 2],
  'us-bacon': [0, 3],
  'us-domuz-sosisi': [0, 2],
  'us-cirpilmis-yumurta': [0, 2],
  'us-domuz-kaburga': [0, 4],
  'us-sogan-halkasi': [1, 1],
  'us-cikolatali-kurabiye': [0, 2],
  'us-guacamole': [0, 3],
  'us-badem': [1, 1],
  'us-cilek': [1, 1],
  'us-avokado': [0, 4],
  'us-hindi': [0, 2],
  'dy-bruschetta': [0, 2],
  'dy-cin-mantisi': [0, 6],
  'dy-idli': [0, 2],
  'dy-falafel': [0, 4],
  'dy-patatesli-omlet': [0, 2],
  'dy-churros': [0, 3],
  'dy-tamale': [0, 2],
  'dy-plantain': [0, 4],
  'dy-krep': [0, 2],
  'dy-pierogi': [0, 6],
  'dy-patates-mucveri': [0, 2],
  'dy-lahana-sarmasi': [0, 2],
  'dy-midye': [0, 10],
  hurma: [0, 3],
  biskuvi: [0, 4],
  'kuzu-pirzola': [1, 1],
  'us-dana-salam': [0, 2],
  'us-hindi-salam': [0, 2],
  'us-hindi-fume': [0, 2],
  'us-tost-ekmegi': [0, 2],
  'us-marul': [0, 4],
  'us-ton-baligi': [0, 0.5],
  'us-kayisi': [0, 3],
  'us-kuru-incir': [0, 3],
  'us-kuru-erik': [0, 4],
  'us-kestane': [0, 6],
  'us-tuzlu-kraker': [0, 6],
  'malz-limon': [0, 0.5],
  'malz-taze-sogan': [0, 2],
  'malz-maydanoz': [3, 1],
  'malz-nane': [1, 2],
  'malz-dereotu': [1, 2],
  'malz-cam-fistigi': [2, 1],
};

export function typicalPortion(food: Food): { measure: number | 'gram'; quantity: number } {
  const [measure, quantity] = TYPICAL[food.id] ?? [0, 1];
  return food.measures[measure] ? { measure, quantity } : { measure: 'gram', quantity: 100 };
}
