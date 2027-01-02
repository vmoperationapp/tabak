// USDA kayıtlarındaki malzemelerden et, balık ve domuz bilgisini çıkaran ortak parçalar (build-usda.mjs, build-fndds.mjs).
export const MEAT = /\b(beef|veal|pork|pigs?|hogs?|boar|bacon|ham|salami|pepperoni|sausages?|frankfurters?|hot ?dogs?|bologna|mortadella|pastrami|kielbasa|kn[ao]ckwurst|bratwurst|liverwurst|lard|prosciutto|chorizo|chicken|turkey|lamb|mutton|goat|duck|goose|quail|pheasant|doves?|ostrich|venison|deer|bison|rabbit|frog legs?|turtle(?!, mature)|poultry|meat|meatballs?|hamburgers?|cheeseburgers?|livers?|gizzards?|giblets?|tongue|tripe|gravy|gelatin|tallow|suet|refried beans(?=.*traditional))\b/i;
// Worcestershire ve Sezar sosu ançüezle yapılır
export const SEA = /\b(fish|salmon|tuna|anchov\w*|cod|surimi|shrimps?|crab|clams?|mussels?|squid|octopus|crayfish|scallops?|oysters?|lobster|mollusks?|crustaceans?|seafood|worcestershire|caesar(?=.*dressing)|(?<=dressing, )caesar)\b/i;

/** Olumsuz parça tek başına atılır, kalanı okunur: "Moo Shu pork, without Chinese pancake" domuzdur, "grilled without sauce" tavuğu gizlemez */
export const withoutNegated = (x) => x.replace(/\b(without|other than|as ingredient in)\b[^,;()]*/gi, '');
/** Et ve balık aranacak metin: etsiz ürünler ve hayvan adı geçen ama et olmayanlar (sosisli ekmeği, ördek yumurtası, hindistan cevizi eti) çıkarılmış */
export const stated = (x) =>
  /meatless|vegetarian|meat substitute/i.test(x)
    ? ''
    : withoutNegated(x)
        .replace(/[^,;()]*\bnot included\b[^,;()]*|\bno (meat|dressing)\b|\bcoconut meat\b|\bcrab ?apples?\b|\bcrackers, oyster\b|\bincludes oyster\b/gi, '')
        .replace(/^rolls?, .*|\b(hamburger|hot ?dog)( or hot ?dog)? buns?\b/gi, '')
        .replace(/\b(goat|duck|goose|quail) (milk|cheese|eggs?|sauce)\b|\b(milk|cheese|eggs?|sauce), (goat|duck|goose|quail)\b/gi, '');

// Bunlar her zaman domuz sayılır; aynı metinde hindi ya da dana da geçse değişmez. Geleneksel fasulye ezmesi domuz yağıyla yapılır.
const PIG = /\bany (?:kind|type) of meat\b|\brefried beans(?=.*traditional)|\b(pork|pigs?|hogs?|boar|cerdo|lard|prosciutto|pancetta|capicola|chitterlings|cracklings?|carnitas|scrapple|headcheese|spam)\b/i;
const HAM = 'ham|bacon';
const SAUSAGE = 'sausages?|chorizo|pepperoni|salami|bologna|mortadella|frankfurters?|hot ?dogs?|wieners?|luncheon (?:meat|slices?)|kielbasa|kn[ao]ckwurst|bratwurst|liverwurst|braunschweiger|thuringer';
const OTHER = '(?:beef|turkey|chicken)(?: (?:or|and) (?:beef|turkey|chicken))*';
/** "turkey bacon", "beef sausage" */
const BY_OTHER = new RegExp(`\\b${OTHER} (?:breakfast )?(?:${HAM}|${SAUSAGE})\\b|^(?:${HAM}), ${OTHER}\\b|^${OTHER}, (?:${HAM})\\b`, 'gi');
/** "Frankfurter, beef, unheated", "Chicken, prepackaged or deli, luncheon meat": türü virgülle ayrı yazılmış */
const ONLY_OTHER = new RegExp(`^${OTHER}(?: ham)?$`, 'i');

/** Metne göre domuz: `evet`, `hayir` (yalnız başka hayvandan sosis, salam…), `belirsiz` (türü yazılmamış sosis, salam…) ya da hiçbiri */
function porkWord(x) {
  const text = stated(x);
  if (PIG.test(text)) return 'evet';
  const rest = text.replace(BY_OTHER, '');
  if (new RegExp(`\\b(${HAM})\\b`, 'i').test(rest)) return 'evet';
  if (!new RegExp(`\\b(${SAUSAGE})\\b`, 'i').test(rest)) return rest === text ? undefined : 'hayir';
  return text.split(/[,;()]/).some((part) => ONLY_OTHER.test(part.trim())) ? 'hayir' : 'belirsiz';
}

/**
 * Yemek domuz içeriyor ya da içerebilir mi? Türü yazılmamış sosis, salam, pepperoni domuz sayılır; yalnız malzemesi başka bir hayvanı açıkça yazıyorsa
 * sayılmaz ("Hot dog, NFS" kaynakta dana sosistir).
 */
export const porkOf = (byCode) =>
  function pork(f, text = f.description, seen = new Set()) {
    const own = porkWord(text);
    const below = (f?.inputFoods ?? []).map((i) => {
      const code = String(i.ingredientCode ?? '');
      const nested = seen.has(code) ? undefined : byCode.get(code);
      return pork(nested, i.ingredientDescription ?? i.foodDescription ?? '', new Set([...seen, code]));
    });
    if (own === 'evet' || below.includes(true)) return true;
    if (own === 'belirsiz') return !below.includes(false);
    return own === 'hayir' || below.includes(false) ? false : undefined;
  };

/** İç içe tarifler dahil malzeme adları */
export const ingredientsOf = (byCode) =>
  function list(f, seen = new Set()) {
    return (f.inputFoods ?? []).flatMap((i) => {
      const text = i.ingredientDescription ?? i.foodDescription ?? '';
      const code = String(i.ingredientCode ?? '');
      const nested = byCode.get(code);
      if (!nested || seen.has(code)) return [text];
      seen.add(code);
      return [text, ...list(nested, seen)];
    });
  };
