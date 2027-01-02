import { fmtKcal } from './format';
import { t } from './i18n';
import type { Activity, Goal, Pace, Profile, Sex } from './types';

/**
 * Enerji ve makro hedefi hesapları. Tüm sonuçlar yaklaşıktır.
 *
 * Yöntem:
 *  - Bazal metabolizma hızı (BMH): Mifflin–St Jeor denklemi
 *    (Mifflin MD ve ark., Am J Clin Nutr 1990;51:241–247).
 *  - Toplam enerji harcaması (TEH) = BMH × aktivite katsayısı (1,2–1,9).
 *  - Kilo verme: ~7700 kcal ≈ 1 kg vücut ağırlığı varsayımıyla haftalık hıza göre
 *    günlük açık; açık TEH'nin %25'ini aşmaz.
 *  - Hiçbir otomatik hedef, koruma hedefi de, KCAL_FLOOR alt sınırının altına inmez.
 *  - Makrolar: protein g/kg (enerjinin %15–30'u ile sınırlı), yağ enerjinin %30'u,
 *    kalan karbonhidrat. Oranlar IOM 2005 kabul edilebilir makro besin dağılım
 *    aralıklarının (protein %10–35, yağ %20–35, karbonhidrat %45–65) içindedir.
 */

export const ACTIVITY_LEVELS: Record<Activity, { factor: number; label: string; description: string }> = {
  sedentary: { factor: 1.2, label: t('Hareketsiz'), description: t('Masa başı iş, düzenli egzersiz yok') },
  light: { factor: 1.375, label: t('Hafif hareketli'), description: t('Haftada 1–3 gün hafif egzersiz veya gün içinde yürüyüş') },
  moderate: { factor: 1.55, label: t('Orta hareketli'), description: t('Haftada 3–5 gün orta yoğunlukta egzersiz') },
  active: { factor: 1.725, label: t('Çok hareketli'), description: t('Haftada 6–7 gün yoğun egzersiz') },
  very_active: { factor: 1.9, label: t('Aşırı hareketli'), description: t('Ağır bedensel iş veya günde iki antrenman') },
};

export const SEX_LABELS: Record<Sex, string> = {
  female: t('Kadın'),
  male: t('Erkek'),
  unspecified: t('Belirtmek istemiyorum'),
};

/** Hekim gözetimi olmadan önerilmeyen günlük alt sınırlar (yaygın klinik pratik). */
export const KCAL_FLOOR: Record<Sex, number> = { female: 1200, male: 1500, unspecified: 1350 };

export const KCAL_PER_KG = 7700;
export const MAX_DEFICIT_SHARE = 0.25;

export const SOURCES = [
  {
    label: t('Mifflin MD ve ark. A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr. 1990;51(2):241–247.'),
    url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/',
  },
  {
    label: t('Institute of Medicine. Dietary Reference Intakes for Energy, Carbohydrate, Fiber, Fat, Fatty Acids, Cholesterol, Protein, and Amino Acids. 2005 (makro besin dağılım aralıkları).'),
    url: 'https://nap.nationalacademies.org/catalog/10490',
  },
  {
    label: t('T.C. Sağlık Bakanlığı. Türkiye Beslenme Rehberi (TÜBER) 2022.'),
    url: 'https://hsgm.saglik.gov.tr/tr/web-yayinlar/tuber.html',
  },
  {
    label: 'EFSA. Scientific Opinion on Dietary Reference Values for water. EFSA Journal 2010;8(3):1459.',
    url: 'https://www.efsa.europa.eu/en/efsajournal/pub/1459',
  },
  {
    label: t('EFSA. Dietary Reference Values for nutrients: Summary report. 2017 (lif, vitamin ve mineral referansları); sodyum için EFSA Journal 2019;17(9):5778.'),
    url: 'https://www.efsa.europa.eu/en/supporting/pub/e15121',
  },
  {
    label: t('USDA FoodData Central: SR Legacy ve FNDDS (malzeme, vitamin ve mineral değerleri).'),
    url: 'https://fdc.nal.usda.gov/',
  },
  {
    label: t('Hall KD ve ark. Quantification of the effect of energy imbalance on bodyweight. Lancet 2011;378:826–837 (7700 kcal/kg kuralının uzun vadede kaybı abarttığı).'),
    url: 'https://pubmed.ncbi.nlm.nih.gov/21872751/',
  },
];

export function bmrMifflin(p: { sex: Sex; weightKg: number; heightCm: number; age: number }): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  const s = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78; // belirtilmemişse iki sabitin ortalaması
  return base + s;
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** Birim karışıklığını (libre yerine kilogram gibi) yakalar; kaydı engellemez, yalnız "kontrol edin" dedirtir. Gerçek uç değerler çok seyrektir. */
export function looksWrong(weightKg: number, heightCm: number): boolean {
  const b = bmi(weightKg, heightCm);
  return b < 12 || b > 45;
}

export type BlockReason = 'under18' | 'pregnancy' | 'eatingDisorder' | 'medicalDiet';

export const BLOCK_REASON_TEXT: Record<BlockReason, string> = {
  under18: t('18 yaşından küçükler için'),
  pregnancy: t('Hamilelik veya emzirme döneminde'),
  eatingDisorder: t('Yeme bozukluğu öyküsü bildirildiğinde'),
  medicalDiet: t('Özel tıbbi beslenme gereksinimi bildirildiğinde'),
};

export function blockReasons(p: Pick<Profile, 'age' | 'eligibility'>): BlockReason[] {
  const r: BlockReason[] = [];
  if (p.age < 18) r.push('under18');
  if (p.eligibility.pregnantOrBreastfeeding) r.push('pregnancy');
  if (p.eligibility.eatingDisorderHistory) r.push('eatingDisorder');
  if (p.eligibility.medicalDiet) r.push('medicalDiet');
  return r;
}

export interface Targets {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
}

export interface TargetResult {
  /** auto: hesaplandı, manual: kullanıcı/uzman girdi, none: otomatik hedef üretilmedi */
  mode: 'auto' | 'manual' | 'none';
  targets?: Targets;
  /** Manuel modda kullanıcı girmediyse makro hedefi yoktur */
  hasMacroTargets: boolean;
  blocked: BlockReason[];
  details?: {
    bmr: number;
    factor: number;
    tdee: number;
    goal: Goal;
    pace: Pace;
    requestedDeficit: number;
    appliedDeficit: number;
    floor: number;
    bmi: number;
    proteinPerKg: number;
  };
  notes: string[];
}

const round10 = (n: number) => Math.round(n / 10) * 10;

export function macroSplit(kcal: number, weightKg: number, goal: Goal): Targets & { proteinPerKg: number } {
  const proteinPerKg = goal === 'lose' ? 1.2 : 1.0;
  let protein = proteinPerKg * weightKg;
  const minP = (kcal * 0.15) / 4;
  const maxP = (kcal * 0.3) / 4;
  protein = Math.min(Math.max(protein, minP), maxP);
  const fat = (kcal * 0.3) / 9;
  const carb = (kcal - protein * 4 - fat * 9) / 4;
  return {
    kcal,
    protein: Math.round(protein),
    fat: Math.round(fat),
    carb: Math.round(carb),
    proteinPerKg,
  };
}

export function computeTargets(p: Profile): TargetResult {
  const blocked = blockReasons(p);

  if (p.targetsMode === 'manual' && p.manual && p.manual.kcal > 0) {
    const m = p.manual;
    const hasMacros = m.protein !== undefined && m.carb !== undefined && m.fat !== undefined;
    return {
      mode: 'manual',
      targets: { kcal: m.kcal, protein: m.protein ?? 0, carb: m.carb ?? 0, fat: m.fat ?? 0 },
      hasMacroTargets: hasMacros,
      blocked,
      // Hedef, risk bildirilmeden önce girilmiş olabilir
      notes: blocked.length ? [t('Bu hedefi sağlık uzmanınızla doğrulayın.')] : [],
    };
  }

  if (blocked.length > 0) return { mode: 'none', hasMacroTargets: false, blocked, notes: [] };

  const notes: string[] = [];
  const bmr = bmrMifflin(p);
  const factor = ACTIVITY_LEVELS[p.activity].factor;
  const tdee = bmr * factor;
  const b = bmi(p.weightKg, p.heightCm);
  const floor = KCAL_FLOOR[p.sex];

  let goal: Goal = p.goal;
  let requested = 0;
  let applied = 0;
  let kcal = tdee;

  if (b < 18.5) {
    notes.push(
      goal === 'lose'
        ? t('Vücut kitle indeksiniz 18,5’in altında; kilo verme hedefi üretilmedi. Bir sağlık uzmanına danışın.')
        : t('Vücut kitle indeksiniz 18,5’in altında. Bir sağlık uzmanına danışın.'),
    );
    goal = 'maintain';
  }

  if (goal === 'lose') {
    requested = (p.pace * KCAL_PER_KG) / 7;
    const share = tdee * MAX_DEFICIT_SHARE;
    const room = Math.max(0, tdee - floor);
    applied = Math.min(requested, share, room);
    kcal = tdee - applied;
    if (applied === 0) notes.push(t('Hedef, günlük {0} alt sınırında tutuldu. Kilo vermek için bir sağlık uzmanına danışın.', fmtKcal(floor)));
    else if (applied === room && room < requested) notes.push(t('Hedef, günlük {0} alt sınırında tutuldu.', fmtKcal(floor)));
    else if (applied < requested) notes.push(t('Kalori açığı, harcamanızın %25’iyle sınırlandı.'));
  } else if (tdee < floor) notes.push(t('Hedef, günlük {0} alt sınırında tutuldu.', fmtKcal(floor)));
  // Harcama alt sınırın altındaysa koruma hedefi de sınırda durur
  kcal = Math.max(kcal, floor);

  const kcalRounded = round10(kcal);
  const split = macroSplit(kcalRounded, p.weightKg, goal);

  return {
    mode: 'auto',
    targets: { kcal: kcalRounded, protein: split.protein, carb: split.carb, fat: split.fat },
    hasMacroTargets: true,
    blocked,
    details: {
      bmr,
      factor,
      tdee,
      goal,
      pace: p.pace,
      requestedDeficit: requested,
      appliedDeficit: applied,
      floor,
      bmi: b,
      proteinPerKg: split.proteinPerKg,
    },
    notes,
  };
}

export const DEFAULT_WATER_ML = 2000;
