import { lang, setLang, t } from '../lib/i18n';
import { itemName } from '../data/foodNames';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { mealsForDate } from '../lib/repo';
import { addDays } from '../lib/dates';
import { fmt0, fmtDateLong, fmtG, fmtKcal } from '../lib/format';
import { dayNutrients, describePortion, mealNutrients } from '../lib/portions';
import { MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, suggestMeals } from '../lib/suggestions';
import { BLOCK_REASON_TEXT, type TargetResult } from '../lib/nutrition';
import { href } from '../lib/router';
import { db, setSetting } from '../lib/db';
import type { Meal, MealType, Nutrients, Profile } from '../lib/types';
import { DIET_SHORT, dietOf } from '../lib/foodFit';
import { useAllFoods, useObjectUrl, usePhoto, useProfile, useSetting, useTargets } from '../hooks/useData';
import { useSave } from '../hooks/useSave';
import { useEatPlan } from '../hooks/useEatPlan';
import { nextMealType } from '../hooks/useNextMeal';
import { AiCard, useAiOffer } from '../components/AiCard';
import { Brand } from '../components/Brand';
import { MealMark, Plate } from '../components/Plate';
import { DishStack, LargePhoto } from '../components/Dish';
import { MealFitNote } from '../components/FitNote';
import { platePetals } from '../lib/plate';
import { setTopColor } from '../lib/theme';
import { onOldSite } from '../lib/site';
import { WaterPanel } from '../components/WaterPanel';
import { DayNoteRow } from '../components/DayNoteRow';
import { IconBasket, IconBook, IconCalendar, IconChevronLeft, IconChevronRight, IconImage, IconInfo, IconPlus } from '../components/Icons';

const TOOLS = [
  { to: '/tarif', label: t('Tarifler'), Icon: IconBook },
  { to: '/plan', label: t('Haftalık plan'), Icon: IconCalendar },
  { to: '/alisveris', label: t('Alışveriş listesi'), Icon: IconBasket },
];

const CTA_LABEL: Record<MealType, string> = {
  kahvalti: t('Kahvaltı ekle'),
  ogle: t('Öğle yemeği ekle'),
  aksam: t('Akşam yemeği ekle'),
  ara: t('Ara öğün ekle'),
};

export function TodayScreen({ date, today }: { date: string; today: string }) {
  const profile = useProfile();
  const targets = useTargets(profile);
  const onboarded = useSetting('onboarded', false);
  const meals = useLiveQuery(() => mealsForDate(date), [date]);
  const isToday = date === today;

  const consumed = useMemo(() => dayNutrients(meals ?? []), [meals]);
  const offer = useAiOffer();
  const loading = meals === undefined || profile === undefined || onboarded === undefined || !offer;

  if (loading) {
    return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;
  }

  const showWelcome = isToday && profile === null && !onboarded && (meals?.length ?? 0) === 0;
  if (showWelcome) return <Welcome offer={offer} />;

  const nextType = nextMealType(meals ?? [], isToday);

  return (
    <>
      <header className="date-nav today-head">
        <div className="date-title">
          <h1>{isToday ? t('Bugün') : fmtDateLong(date)}</h1>
          <p className="sub">{isToday ? fmtDateLong(date) : date < today ? t('Geçmiş gün') : t('İleri tarih')}</p>
        </div>
        <nav className="arrows" aria-label={t('Gün değiştir')}>
          <a className="icon-btn" href={href(`/gun/${addDays(date, -1)}`)} aria-label={t('Önceki gün')}>
            <IconChevronLeft />
          </a>
          {isToday ? (
            <span className="icon-btn" aria-hidden="true" style={{ opacity: 0.35 }}>
              <IconChevronRight />
            </span>
          ) : (
            <a className="icon-btn" href={href(addDays(date, 1) === today ? '/' : `/gun/${addDays(date, 1)}`)} aria-label={t('Sonraki gün')}>
              <IconChevronRight />
            </a>
          )}
        </nav>
      </header>

      <Hero meals={meals ?? []} consumed={consumed} targets={targets} profile={profile} isToday={isToday} />

      <p className="add-next">
        <a className="btn btn-primary btn-big btn-block" href={href(`/ekle?tarih=${date}&ogun=${nextType}`)}>
          <IconPlus />
          {isToday ? CTA_LABEL[nextType] : t('Bu güne öğün ekle')}
        </a>
      </p>

      {/* Düğmenin altında: kısa telefonda düğmeyi sekme çubuğunun arkasına itmesin */}
      {targets?.targets && !isGentle(targets) && Math.round(consumed.kcal) > Math.round(targets.targets.kcal) && (
        <p className="note" style={{ marginTop: 14 }}>
          <IconInfo />
          <span>{t('Tek gün belirleyici değildir. Öğün atlamanız ya da telafi etmeniz gerekmez.')}</span>
        </p>
      )}

      {isToday && <AiCard place="today" offer={offer} />}

      <MealsSection meals={meals ?? []} date={date} />

      <WaterPanel date={date} profile={profile} />

      <PlannedSection date={date} today={today} profile={profile} />

      {isToday && <SuggestionsSection meals={meals ?? []} consumed={consumed} targets={targets} profile={profile} date={date} />}

      {isToday && (
        <nav className="tiles section" aria-label={t('Mutfak')}>
          {TOOLS.map(({ to, label, Icon }) => (
            <a key={to} href={href(to)}>
              <Icon />
              <span>{label}</span>
            </a>
          ))}
        </nav>
      )}

      <div className="day-note">
        <DayNoteRow date={date} />
      </div>

      {!isToday && (
        <p style={{ marginTop: 24 }}>
          <a href={href('/')}>{t('Bugüne dön')}</a>
        </p>
      )}
    </>
  );
}

/** Karşılama sofrası: tabakların yeri ve çapı, sofranın genişliğine oranla (yüzde) */
const TABLE = [
  { id: 'karniyarik', x: 50, y: 47, d: 52 },
  { id: 'mevsim-salata', x: 4, y: 30, d: 38 },
  { id: 'mercimek-corbasi', x: 93, y: 22, d: 40 },
  { id: 'baklava', x: 96, y: 74, d: 32 },
  { id: 'cay', x: 14, y: 79, d: 25 },
  { id: 'simit', x: 47, y: 3, d: 30 },
];

function Welcome({ offer }: { offer: ReturnType<typeof useAiOffer> }) {
  const save = useSave();
  useEffect(() => {
    setTopColor(true);
    return () => setTopColor(false);
  }, []);
  // Bugün ekranı aynı adreste açılır; yönlendirici kaydırmayı sıfırlamadığı için burada sıfırlanır
  useLayoutEffect(() => () => window.scrollTo(0, 0), []);
  return (
    <section className="welcome on-forest" aria-labelledby="welcome-h">
      <div className="table" aria-hidden="true">
        {TABLE.map((p) => (
          <span key={p.id} style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.d}%` }}>
            <LargePhoto id={p.id} />
          </span>
        ))}
      </div>
      <div className="welcome-text">
        <Brand />
        <h1 id="welcome-h">{t('Bugün ne yediniz?')}</h1>
        <p>{t('Öğün, su ve kilo defteriniz.')}</p>
        <div className="stack">
          <a className="btn btn-primary btn-big" href={href('/ayarlar/profil?ilk=1')}>{t('Profil oluştur')}</a>
          <button
            type="button"
            className="btn btn-secondary btn-big"
            onClick={() => void save(() => setSetting('onboarded', true))}
          >{t('Profilsiz başla')}</button>
        </div>
        <AiCard place="welcome" offer={offer} />
        <div className="welcome-more">
          <button type="button" className="btn btn-quiet" lang={lang === 'en' ? 'tr' : 'en'} onClick={() => setLang(lang === 'en' ? 'tr' : 'en')}>
            {lang === 'en' ? 'Türkçe kullan' : 'Use in English'}
          </button>
          <a className="btn btn-quiet" href={href('/ayarlar/yedek?geri=1')}>{t('Yedekten geri yükle')}</a>
          {!onOldSite && <a className="btn btn-quiet" href={href('/tasi')}>{t('Tabak’taki kayıtlarımı getir')}</a>}
        </div>
      </div>
    </section>
  );
}

/** Yeme bozukluğu öyküsü bildirilmişse uzman hedefi yalnız yazılır: kalan, aşma ve yüzde gösterilmez */
const isGentle = (targets: TargetResult | null) => !!targets?.blocked.includes('eatingDisorder');

function Hero({
  meals,
  consumed,
  targets,
  profile,
  isToday,
}: {
  meals: Meal[];
  consumed: Nutrients;
  targets: TargetResult | null;
  profile: Profile | null;
  isToday: boolean;
}) {
  const target = targets?.targets;
  const gentle = isGentle(targets);
  const dayWord = isToday ? t('Bugün') : t('Bu gün');

  // Öğünlere göre enerji: tabağın yaprakları ve ekran okuyucu metni
  const byMeal: Partial<Record<MealType, number>> = {};
  for (const m of meals) byMeal[m.type] = (byMeal[m.type] ?? 0) + mealNutrients(m).kcal;
  const petals = platePetals(byMeal, gentle ? undefined : target?.kcal);
  const list = MEAL_TYPE_ORDER.filter((k) => byMeal[k]).map((k) => `${MEAL_TYPE_LABELS[k]} ${fmtKcal(byMeal[k]!)}`);
  const plateLabel = !list.length
    ? t('Gün tabağı boş')
    : target && !gentle
      ? t('Gün tabağı, hedefin yüzde {0} kadarı: {1}', fmt0((consumed.kcal / target.kcal) * 100), list.join(', '))
      : t('Gün tabağı, öğünlerin payı: {0}', list.join(', '));

  if (!target) {
    return (
      <section aria-labelledby="hero-label">
        <Plate petals={petals} label={plateLabel}>
          <p className="hero-label" id="hero-label">{t('{0} alınan', dayWord)}</p>
          <p className="hero-number">
            {fmt0(consumed.kcal)}
            <span className="unit">{t('kcal')}</span>
          </p>
        </Plate>
        {profile === null ? (
          <p className="muted hero-text">{t('Günlük hedef görmek için')}{' '}<a href={href('/ayarlar/profil?ilk=1')}>{t('profil oluşturun')}</a>.
          </p>
        ) : (
          <p className="muted hero-text">{t('{0}Uzmanınızın verdiği hedefi', targets?.blocked.length
              ? t('{0} otomatik hedef üretilmiyor. ', targets.blocked.map((b) => BLOCK_REASON_TEXT[b]).join(', '))
              : '')}{' '}<a href={href('/ayarlar/profil')}>{t('profil ayarlarından')}</a>{' '}{t('girebilirsiniz.')}</p>
        )}
        <Macros consumed={consumed} />
      </section>
    );
  }

  // Ekranda yazan alınan ile kalanın toplamı, yazan hedefi tutsun
  const remaining = Math.round(target.kcal) - Math.round(consumed.kcal);
  const over = remaining < 0;
  const sum = (
    <span>
      {gentle ? t('Uzman hedefi') : <><strong className="eaten">{fmt0(consumed.kcal)}</strong> {targets?.mode === 'auto' ? t('alındı, hedef yaklaşık') : t('alındı, hedef')}</>}{' '}
      <strong className="goal">{fmtKcal(target.kcal)}</strong>
    </span>
  );

  return (
    <section aria-labelledby="hero-label">
      <Plate petals={petals} label={plateLabel}>
        <p className="hero-label" id="hero-label">
          {gentle ? t('{0} alınan', dayWord) : over ? t('Hedefin üzerinde') : t('Kalan')}
        </p>
        <p className="hero-number">
          {fmt0(gentle ? consumed.kcal : Math.abs(remaining))}
          <span className="unit">{t('kcal')}</span>
        </p>
      </Plate>
      {targets?.mode === 'auto' ? (
        <a className="hero-sum" href={href('/ayarlar/hakkinda')}>
          {sum}
          <IconInfo />
          <span className="visually-hidden">{t('Nasıl hesaplandı?')}</span>
        </a>
      ) : (
        <p className="hero-sum">{sum}</p>
      )}
      <Macros consumed={consumed} targets={targets?.hasMacroTargets ? target : undefined} />
    </section>
  );
}

function Macros({ consumed, targets }: { consumed: Nutrients; targets?: { protein: number; carb: number; fat: number } }) {
  const rows = [
    { key: 'protein', name: t('Protein'), v: consumed.protein, t: targets?.protein },
    { key: 'carb', name: t('Karbonhidrat'), v: consumed.carb, t: targets?.carb },
    { key: 'fat', name: t('Yağ'), v: consumed.fat, t: targets?.fat },
  ];
  return (
    <div className="macros">
      {rows.map((r) => (
        <div key={r.key} className={`macro-row macro-${r.key}`}>
          <span className="name">{r.name}</span>
          <span className="val">
            <strong>{fmt0(r.v)}</strong>
            {r.t ? ` / ${fmtG(r.t)}` : ' g'}
          </span>
          {r.t ? (
            <span className="bar" aria-hidden="true">
              <span style={{ transform: `scaleX(${Math.min(1, r.v / r.t)})` }} />
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function MealsSection({ meals, date }: { meals: Meal[]; date: string }) {
  const add = (type: MealType) => href(`/ekle?tarih=${date}&ogun=${type}`);
  const groups = MEAL_TYPE_ORDER.map((type) => ({ type, list: meals.filter((m) => m.type === type) }));
  const open = groups.filter((g) => !g.list.length);
  return (
    <section className="section" aria-labelledby="meals-h">
      <div className="section-head">
        <h2 id="meals-h">{t('Öğünler')}</h2>
        {meals.length === 0 && <span className="meta">{t('Henüz öğün yok.')}</span>}
      </div>
      {groups
        .filter((g) => g.list.length)
        .map((g) => (
          <div className="meal-card" key={g.type}>
            <div className="meal-head">
              <MealMark type={g.type} />
              <h3>{MEAL_TYPE_LABELS[g.type]}</h3>
              <span className="kcal">{fmtKcal(g.list.reduce((s, m) => s + mealNutrients(m).kcal, 0))}</span>
              <a className="icon-btn" href={add(g.type)} aria-label={t('{0}: yeni kayıt ekle', MEAL_TYPE_LABELS[g.type])}>
                <IconPlus />
              </a>
            </div>
            <ul>
              {g.list.map((m) => (
                <li key={m.id}>
                  <MealRow meal={m} single={g.list.length === 1} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      {open.length > 0 && (
        <div className="slots">
          {open.map((g) => (
            <a key={g.type} className="slot" href={add(g.type)} aria-label={CTA_LABEL[g.type]}>
              <MealMark type={g.type} />
              <span>{MEAL_TYPE_LABELS[g.type]}</span>
              <IconPlus />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

/** single: öğünün tek kaydıysa enerjisi başlıkta yazıyor, satırda yinelenmez */
function MealRow({ meal, single }: { meal: Meal; single: boolean }) {
  const blob = usePhoto(meal.photoId);
  const url = useObjectUrl(blob);
  const n = mealNutrients(meal);
  const names = meal.items.map(itemName).join(', ') || t('Fotoğraflı öğün (yemek seçilmedi)');
  const sub = meal.items.length === 1 ? describePortion(meal.items[0]) : t('{0} kalem', meal.items.length);
  return (
    <a className={url ? 'list-row with-photo' : 'list-row'} href={href(`/ogun/${meal.id}`)} aria-label={t('{0}, {1}, {2} kilokalori. Düzenle', meal.time, names, fmt0(n.kcal))}>
      {url ? (
        <img className="thumb" src={url} alt="" loading="lazy" />
      ) : meal.items.length ? (
        <DishStack items={meal.items} d={60} />
      ) : (
        <span className="row-icon" aria-hidden="true">
          <IconImage />
        </span>
      )}
      <span className="grow">
        <span className="dish-name clamp">{names}</span>
        <span className="sub num">
          {meal.time}, {sub}
          {!single && <>, <strong>{fmtKcal(n.kcal)}</strong></>}
          {meal.items.some((i) => i.guess) && t(', miktar tahmini')}
        </span>
      </span>
      <IconChevronRight className="chev" />
    </a>
  );
}

/** Bugün (veya geçmiş bir gün) için planlanan ama henüz "yedim" denmemiş öğünler */
function PlannedSection({ date, today, profile }: { date: string; today: string; profile: Profile | null }) {
  const plans = useLiveQuery(() => db.plans.where('date').equals(date).toArray(), [date]);
  const eat = useEatPlan();
  const foods = useAllFoods();
  if (!plans?.length) return null;
  const sorted = [...plans].sort((a, b) => MEAL_TYPE_ORDER.indexOf(a.type) - MEAL_TYPE_ORDER.indexOf(b.type));
  return (
    <section className="section" aria-labelledby="plan-h">
      <div className="section-head">
        <h2 id="plan-h">{t('Planladıklarınız')}</h2>
        <a className="meta" href={href('/plan')}>{t('Haftalık plan')}</a>
      </div>
      {/* Kesik çizgi: henüz yenmedi, toplama girmez */}
      {sorted.map((p) => (
        <div key={p.id} className="meal-card planned">
          <div className="meal-head">
            <MealMark type={p.type} />
            <h3>{MEAL_TYPE_LABELS[p.type]}</h3>
            {date <= today ? (
              <button type="button" className="btn btn-primary" onClick={() => void eat(p.id, today)} aria-label={t('{0}: yedim, günlüğe ekle', MEAL_TYPE_LABELS[p.type])}>
                {t('Yedim')}
              </button>
            ) : null}
          </div>
          <p className="planned-food">
            <DishStack items={p.items} d={60} />
            <span className="grow">
              <span className="dish-name">{p.items.map((i) => itemName(i).replace(/ \(.*\)$/, '')).join(', ')}</span>
              <span className="sub num">{fmtKcal(mealNutrients(p).kcal)}</span>
              <MealFitNote items={p.items} foods={foods.byId} profile={profile} />
            </span>
          </p>
        </div>
      ))}
    </section>
  );
}

function SuggestionsSection({
  meals,
  consumed,
  targets,
  profile,
  date,
}: {
  meals: Meal[];
  consumed: Nutrients;
  targets: TargetResult | null;
  profile: Profile | null;
  date: string;
}) {
  const foods = useAllFoods();
  const result = useMemo(
    () =>
      suggestMeals({
        now: new Date(),
        targets: targets?.targets,
        hasMacroTargets: targets?.hasMacroTargets,
        consumed,
        eaten: meals.map((m) => m.type),
        vegetarian: profile?.vegetarian ?? false,
        diet: profile?.diet,
        noPork: profile?.noPork,
        allergens: profile?.allergens ?? [],
        pantry: profile?.pantry ?? [],
        foods: foods.byId,
        neverLight: isGentle(targets),
      }),
    [meals, consumed, targets, profile, foods.byId],
  );

  let intro: string;
  if (result.mode === 'light') {
    intro =
      result.remaining! < 0
        ? t('Hedefinizi geçtiniz, sorun değil. Acıkırsanız hafif seçenekler:')
        : t('Acıkırsanız hafif seçenekler:');
  } else if (result.mode === 'fit') {
    intro = t('{0} için yaklaşık {1}', MEAL_TYPE_LABELS[result.mealType], fmtKcal(result.budget!));
  } else {
    intro = t('{0} için, tipik porsiyonlarla', MEAL_TYPE_LABELS[result.mealType]);
  }

  const filters = [
    profile && dietOf(profile) ? DIET_SHORT[dietOf(profile)!] : '',
    profile?.noPork ? t('domuz eti yok') : '',
    profile?.allergens.length ? t('alerjenleriniz çıkarıldı') : '',
    profile?.pantry.length ? t('evdeki malzemeler öne alındı') : '',
  ].filter(Boolean);

  return (
    <section className="section" aria-labelledby="sugg-h">
      <div className="section-head">
        <h2 id="sugg-h">{t('Ne yesem?')}</h2>
        <a className="meta" href={href('/ayarlar/tercihler')}>{t('Tercihler')}</a>
      </div>
      <p className="muted" style={{ marginBottom: 10 }}>
        {intro}
        {filters.length > 0 && ` (${filters.join(', ')})`}
      </p>
      {result.suggestions.length === 0 ? (
        <div className="empty">{result.emptyReason}</div>
      ) : (
        <ul className="sugg-row">
          {result.suggestions.map((s) => (
            <li key={s.template.id}>
              <a className="suggestion" href={href(`/ekle?tarih=${date}&ogun=${result.mealType}&oneri=${s.template.id}&olcek=${s.scale}`)}>
                <DishStack items={s.items} d={84} />
                <span className="dish-name">{lang === 'en' ? s.items.map((i) => i.name.replace(/ \(.*\)$/, '')).join(', ') : s.template.name}</span>
                <span className="sub">{s.items.map((i) => `${itemName(i).replace(/ \(.*\)$/, '')} ${describePortion(i)}`).join(', ')}</span>
                {s.pantryMatches.length > 0 && <span className="sub">{t('Evde var: {0}', s.pantryMatches.join(', '))}</span>}
                <span className="sugg-foot num">
                  {t('{0}, protein {1}', fmtKcal(s.nutrients.kcal), fmtG(s.nutrients.protein))}
                  <span className="visually-hidden">{t('Düzenleyip ekle')}</span>
                  <span className="tick" aria-hidden="true"><IconPlus /></span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
