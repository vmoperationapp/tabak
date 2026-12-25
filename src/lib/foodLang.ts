import { FOOD_NAMES_EN, FOOD_NOTES_EN, MEASURES_EN } from '../locales/foods-en.ts';
import { lang, type Lang } from './i18n.ts';
import type { Food } from './types';

/** Gömülü yemekleri seçili dile çevirir. Öbür dildeki ad aramada ek ad olarak kalır. */
export function localizeFood(f: Food, language: Lang = lang): Food {
  const nameEn = f.nameEn ?? FOOD_NAMES_EN[f.id];
  if (language !== 'en') return { ...f, nameEn };
  return {
    ...f,
    name: nameEn ?? f.name,
    nameEn: undefined,
    aliases: [...(f.aliases ?? []), f.name].slice(0, 30),
    measures: f.measures.map((m) => ({ ...m, label: m.labelEn ?? MEASURES_EN[m.label] ?? m.label })),
    note: f.note && FOOD_NOTES_EN[f.id],
  };
}
