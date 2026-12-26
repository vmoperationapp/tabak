import type { MealType } from '../lib/types';

/**
 * Öğün önerileri için katalogdan kurulmuş pratik tabak örnekleri.
 * Her kalem: katalog yemek kimliği, ölçü sırası (catalog.measures dizisi) ve miktar.
 */
export interface TemplateItem {
  foodId: string;
  measureIndex: number;
  quantity: number;
}

export interface MealTemplate {
  id: string;
  name: string;
  mealTypes: MealType[];
  items: TemplateItem[];
}

const t = (foodId: string, quantity = 1, measureIndex = 0): TemplateItem => ({ foodId, measureIndex, quantity });

export const TEMPLATES: MealTemplate[] = [
  // Kahvaltı
  {
    id: 'peynirli-kahvalti',
    name: 'Peynir, yumurta ve söğüş tabağı',
    mealTypes: ['kahvalti'],
    items: [t('beyaz-peynir'), t('yumurta-haslama'), t('domates'), t('salatalik'), t('siyah-zeytin', 5), t('tam-bugday-ekmegi', 2)],
  },
  { id: 'menemen-ekmek', name: 'Menemen ve tam buğday ekmeği', mealTypes: ['kahvalti'], items: [t('menemen'), t('tam-bugday-ekmegi')] },
  {
    id: 'yulafli-yogurt',
    name: 'Muzlu, cevizli yoğurtlu yulaf',
    mealTypes: ['kahvalti', 'ara'],
    items: [t('yogurt'), t('yulaf', 4), t('muz'), t('ceviz', 2)],
  },
  { id: 'simit-peynir', name: 'Yarım simit, peynir ve domates', mealTypes: ['kahvalti'], items: [t('simit', 1, 1), t('beyaz-peynir'), t('domates')] },
  { id: 'lor-kahvalti', name: 'Lorlu tam buğday ekmeği ve söğüş', mealTypes: ['kahvalti'], items: [t('lor', 3), t('tam-bugday-ekmegi', 2), t('domates'), t('salatalik'), t('yesil-zeytin', 5)] },
  // Hayvansal ürünsüz kahvaltılar
  { id: 'zeytin-ceviz-sogus', name: 'Zeytin, ceviz ve söğüş tabağı', mealTypes: ['kahvalti'], items: [t('siyah-zeytin', 8), t('domates'), t('salatalik'), t('ceviz', 2), t('tam-bugday-ekmegi', 2)] },
  { id: 'tahin-pekmez-kahvalti', name: 'Tahin pekmez, ekmek ve portakal', mealTypes: ['kahvalti'], items: [t('tahin'), t('pekmez'), t('tam-bugday-ekmegi', 2), t('portakal')] },
  { id: 'yulaf-kayisi', name: 'Muzlu, kayısılı yulaf ve fındık', mealTypes: ['kahvalti'], items: [t('yulaf', 1, 1), t('muz'), t('kuru-kayisi', 3), t('findik', 10)] },
  { id: 'humus-kahvalti', name: 'Humus, zeytin ve söğüş tabağı', mealTypes: ['kahvalti'], items: [t('humus', 4), t('tam-bugday-ekmegi', 2), t('domates'), t('salatalik'), t('yesil-zeytin', 5)] },

  // Öğle ve akşam
  { id: 'mercimek-salata', name: 'Mercimek çorbası, salata ve ekmek', mealTypes: ['ogle', 'aksam'], items: [t('mercimek-corbasi'), t('coban-salatasi'), t('tam-bugday-ekmegi')] },
  { id: 'fasulye-pilav', name: 'Kuru fasulye, bulgur pilavı ve cacık', mealTypes: ['ogle', 'aksam'], items: [t('kuru-fasulye'), t('bulgur-pilavi', 0.5), t('cacik', 0.5)] },
  { id: 'tavuk-bulgur', name: 'Izgara tavuk, bulgur pilavı ve salata', mealTypes: ['ogle', 'aksam'], items: [t('tavuk-izgara'), t('bulgur-pilavi'), t('coban-salatasi')] },
  { id: 'kofte-salata', name: 'Izgara köfte, salata ve ekmek', mealTypes: ['ogle', 'aksam'], items: [t('izgara-kofte', 4), t('coban-salatasi'), t('tam-bugday-ekmegi')] },
  { id: 'taze-fasulye-yogurt', name: 'Zeytinyağlı taze fasulye, yoğurt ve ekmek', mealTypes: ['ogle', 'aksam'], items: [t('taze-fasulye'), t('yogurt'), t('tam-bugday-ekmegi')] },
  { id: 'nohut-pilav', name: 'Nohut yemeği, bulgur pilavı ve cacık', mealTypes: ['ogle', 'aksam'], items: [t('nohut'), t('bulgur-pilavi', 0.5), t('cacik', 0.5)] },
  { id: 'levrek-salata', name: 'Izgara levrek, salata ve ekmek', mealTypes: ['aksam', 'ogle'], items: [t('levrek'), t('coban-salatasi'), t('tam-bugday-ekmegi')] },
  { id: 'tavuk-sote-pilav', name: 'Tavuk sote ve pirinç pilavı', mealTypes: ['ogle', 'aksam'], items: [t('tavuk-sote'), t('pirinc-pilavi', 0.75)] },
  { id: 'kisir-ayran', name: 'Kısır, cacık ve ayran', mealTypes: ['ogle', 'ara'], items: [t('kisir'), t('cacik', 0.5), t('ayran')] },
  { id: 'imam-bulgur', name: 'İmam bayıldı, bulgur pilavı ve yoğurt', mealTypes: ['ogle', 'aksam'], items: [t('imam-bayildi'), t('bulgur-pilavi', 0.5), t('yogurt')] },
  { id: 'manti-salata', name: 'Yarım porsiyon mantı ve salata', mealTypes: ['ogle', 'aksam'], items: [t('manti', 0.5), t('coban-salatasi')] },
  { id: 'lahmacun-ayran', name: 'Lahmacun, ayran ve salata', mealTypes: ['ogle'], items: [t('lahmacun'), t('ayran'), t('coban-salatasi', 0.5)] },
  { id: 'yayla-mercimek-koftesi', name: 'Yayla çorbası ve mercimek köftesi', mealTypes: ['ogle', 'aksam'], items: [t('yayla'), t('mercimek-koftesi', 4), t('salatalik')] },
  { id: 'dolma-yogurt', name: 'Etli biber dolması ve yoğurt', mealTypes: ['aksam', 'ogle'], items: [t('dolma-biber', 2), t('yogurt')] },
  { id: 'sarma-yogurt', name: 'Zeytinyağlı sarma, yoğurt ve salata', mealTypes: ['ogle', 'aksam'], items: [t('sarma', 6), t('yogurt'), t('coban-salatasi', 0.5)] },
  // Hayvansal ürünsüz tabaklar
  { id: 'fasulye-salata', name: 'Kuru fasulye, salata ve ekmek', mealTypes: ['ogle', 'aksam'], items: [t('kuru-fasulye'), t('coban-salatasi'), t('tam-bugday-ekmegi')] },
  { id: 'nohut-salata', name: 'Nohut yemeği, salata ve ekmek', mealTypes: ['ogle', 'aksam'], items: [t('nohut'), t('coban-salatasi'), t('tam-bugday-ekmegi')] },
  { id: 'mercimek-koftesi-salata', name: 'Mercimek köftesi, humus ve salata', mealTypes: ['ogle', 'aksam'], items: [t('mercimek-koftesi', 5), t('humus', 2), t('coban-salatasi')] },
  { id: 'taze-fasulye-humus', name: 'Zeytinyağlı taze fasulye, humus ve ekmek', mealTypes: ['ogle', 'aksam'], items: [t('taze-fasulye'), t('humus', 3), t('tam-bugday-ekmegi')] },
  { id: 'sarma-humus', name: 'Zeytinyağlı sarma, humus ve salata', mealTypes: ['ogle', 'aksam'], items: [t('sarma', 6), t('humus', 2), t('coban-salatasi')] },
  { id: 'imam-kisir', name: 'İmam bayıldı ve kısır', mealTypes: ['ogle', 'aksam'], items: [t('imam-bayildi'), t('kisir', 0.5)] },

  // Ara öğün
  { id: 'elma-findik', name: 'Elma ve 10 fındık', mealTypes: ['ara'], items: [t('elma'), t('findik', 10)] },
  { id: 'ayran-leblebi', name: 'Ayran ve bir avuç leblebi', mealTypes: ['ara'], items: [t('ayran'), t('leblebi')] },
  { id: 'yogurt-kayisi', name: 'Yoğurt ve kuru kayısı', mealTypes: ['ara'], items: [t('yogurt'), t('kuru-kayisi', 3)] },
  { id: 'sut-muz', name: 'Süt ve muz', mealTypes: ['ara', 'kahvalti'], items: [t('sut'), t('muz')] },
  { id: 'mandalina-ceviz', name: 'Mandalina ve ceviz', mealTypes: ['ara'], items: [t('mandalina', 2), t('ceviz', 2)] },
  { id: 'leblebi-kayisi', name: 'Leblebi ve kuru kayısı', mealTypes: ['ara'], items: [t('leblebi'), t('kuru-kayisi', 3)] },
  { id: 'domates-salatalik-peynir', name: 'Söğüş ve beyaz peynir', mealTypes: ['ara'], items: [t('domates'), t('salatalik'), t('beyaz-peynir')] },
];
