// USDA kayıtlarındaki malzemelerden et, balık ve domuz bilgisini çıkaran ortak parçalar (build-usda.mjs, build-fndds.mjs).
export const PORK = /\b(pork|bacon|ham|salami|sausage|lard|prosciutto|chorizo)\b/i;
export const MEAT = /\b(beef|veal|pork|bacon|ham|salami|pepperoni|sausages?|frankfurter|lard|prosciutto|chorizo|chicken|turkey|lamb|poultry|meat|gravy|gelatin|tallow|suet)\b/i;
export const SEA = /\b(fish|salmon|tuna|anchov\w*|cod|surimi|shrimps?|crab|clams?|mussels?|squid|scallops?|oysters?|lobster|mollusks?|crustaceans?|seafood)\b/i;
export const NOT_MEAT = /meatless|coconut meat|without|not included|no meat|soup, (tomato|mushroom)|crab ?apple|vegetarian|meat substitute|includes oyster|crackers, oyster/i;
export const isPork = (x) => PORK.test(x) && !/beef sausage|turkey|sausage, (beef|chicken|turkey)|salami, cooked, beef/i.test(x);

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
