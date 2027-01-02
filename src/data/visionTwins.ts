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

/**
 * Çorbalar ve içecekler: üstünde ya da içinde görünen şey (biber, nane, limon) ayrı bir yemek değildir. Öteki yemeklerde öyle değil,
 * pilavın üstündeki tavuk ayrı yazılır. Modelin tanıdığı `corba` ve `icecek` türündeki yemeklerin tamamı; eksiği testte yakalanır.
 */
export const LIQUID = new Set([
  'mercimek-corbasi', 'ezogelin', 'tarhana', 'yayla', 'tavuk-corbasi', 'domates-corbasi', 'sebze-corbasi',
  'us-ramen', 'us-tavuk-eriste-corbasi', 'us-clam-chowder', 'dy-minestrone', 'dy-miso', 'dy-wonton-corbasi', 'dy-dal', 'dy-pho', 'dy-gazpacho', 'dy-sogan-corbasi', 'dy-borscht',
  'sut', 'ayran', 'cay', 'turk-kahvesi', 'portakal-suyu', 'kola', 'us-latte', 'us-milkshake', 'us-smoothie',
]);

/** Aynı görünen öteki yemekler; yoksa boş */
export const twinsOf = (id: string): string[] => (BY_ID.get(id) ?? []).filter((x) => x !== id);
