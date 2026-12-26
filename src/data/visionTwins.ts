/**
 * Fotoğrafta birbirinden ayrılamayan yemekler: eti görünmeyen dürüm, içi görünmeyen börek, eti altta kalan kuru fasulye.
 * Model hangisi olduğunu bilemez; ikisini ayrı ayrı önermek dört öneriden ikisini aynı görüntüye harcar. Öneri listesinde tek
 * satır olurlar, türünü kullanıcı seçer (src/components/VisionSuggestions.tsx).
 */
const TWINS = [
  ['et-doner-durum', 'tavuk-doner-durum'],
  ['et-doner', 'tavuk-doner'],
  ['kuru-fasulye', 'etli-kuru-fasulye'],
  ['nohut', 'etli-nohut'],
  ['sarma', 'etli-sarma'],
  ['ispanakli-borek', 'kiymali-borek'],
];

const BY_ID = new Map(TWINS.flatMap((g) => g.map((id) => [id, g] as const)));

/** Aynı görünen öteki yemekler; yoksa boş */
export const twinsOf = (id: string): string[] => (BY_ID.get(id) ?? []).filter((x) => x !== id);
