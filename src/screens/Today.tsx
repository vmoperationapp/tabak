import { lang, setLang, t } from '../lib/i18n';
import { itemName } from '../data/foodNames';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { mealsForDate } from '../lib/repo';
import { addDays } from '../lib/dates';
import { fmt0, fmtDateLong, fmtG, fmtKcal } from '../lib/format';
import { dayNutrients, describePortion, mealNutrients } from '../lib/portions';
import { MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, mealTypeForTime, suggestMeals } from '../lib/suggestions';
import { BLOCK_REASON_TEXT, type TargetResult } from '../lib/nutrition';
import { href, navigate } from '../lib/router';
import { db, setSetting } from '../lib/db';
import { setPendingPhoto } from '../lib/pendingPhoto';
import type { Meal, MealType, Nutrients, Profile } from '../lib/types';
import { DIET_SHORT, dietOf } from '../lib/foodFit';
import { useAllFoods, useObjectUrl, usePhoto, useProfile, useSetting, useTargets } from '../hooks/useData';
import { useEatPlan } from '../hooks/useEatPlan';
import { MealMark, Plate } from '../components/Plate';
import { PETALS, platePetals } from '../lib/plate';
import { setTopColor } from '../lib/theme';
import { WaterPanel } from '../components/WaterPanel';
import { DayNotePanel } from '../components/DayNotePanel';
import { IconBasket, IconBook, IconCalendar, IconCamera, IconChevronLeft, IconChevronRight, IconImage, IconInfo, IconPlus } from '../components/Icons';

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
  const loading = meals === undefined || profile === undefined || onboarded === undefined;

  const nextType: MealType = useMemo(() => {
    if (!isToday) return 'ara';
    const t = mealTypeForTime(new Date());
    const logged = new Set((meals ?? []).map((m) => m.type));
    return t !== 'ara' && logged.has(t) ? 'ara' : t;
  }, [isToday, meals]);

  // Ekranın üstü koyu; telefonun durum çubuğu da aynı renge geçer
  useEffect(() => {
    setTopColor(true);
    return () => setTopColor(false);
  }, []);

  if (loading) {
    return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;
  }

  const showWelcome = isToday && profile === null && !onboarded && (meals?.length ?? 0) === 0;
  if (showWelcome) return <Welcome />;

  const ctaHref = href(`/ekle?tarih=${date}&ogun=${nextType}`);

  return (
    <>
      <div className="today-top">
      <header className="screen-head date-nav">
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
      </div>

      <MealsSection meals={meals ?? []} date={date} />

      <PlannedSection date={date} today={today} />

      {isToday && <SuggestionsSection consumed={consumed} targets={targets} profile={profile} date={date} />}

      <WaterPanel date={date} profile={profile} />

      <DayNotePanel date={date} />

      {!isToday && date !== today && (
        <p style={{ marginTop: 24 }}>
          <a href={href('/')}>{t('Bugüne dön')}</a>
        </p>
      )}

      <div className="cta-dock">
        <div className="cta-row">
          <a className="btn btn-primary btn-big btn-block" href={ctaHref}>
            <IconPlus />
            {isToday ? CTA_LABEL[nextType] : t('Bu güne öğün ekle')}
          </a>
          <label className="btn btn-limon btn-big file-btn cta-camera">
            <IconCamera />
            <input
              type="file"
              name="quick-photo"
              accept="image/*"
              capture="environment"
              aria-label={t('Fotoğrafla öğün ekle')}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setPendingPhoto(file);
                navigate(ctaHref);
              }}
            />
          </label>
        </div>
      </div>
    </>
  );
}

/** Karşılama ekranındaki örnek tabak: dört öğünün rengi sırayla */
const SAMPLE = Array.from({ length: PETALS }, (_, i) => MEAL_TYPE_ORDER[Math.floor(i / 3) % MEAL_TYPE_ORDER.length]);

function Welcome() {
  // Bugün ekranı aynı adreste açılır; yönlendirici kaydırmayı sıfırlamadığı için burada sıfırlanır
  useLayoutEffect(() => () => window.scrollTo(0, 0), []);
  return (
    <section className="today-top welcome" aria-labelledby="welcome-h">
      <Plate petals={SAMPLE} label="">
        <span aria-hidden="true">Tabak</span>
      </Plate>
      <h1 id="welcome-h">{t('Tabak’a hoş geldiniz')}</h1>
      <p>{t('Öğünlerinizi, suyunuzu ve kilonuzu kaydedin. Tüm kayıtlar yalnızca bu cihazda tutulur; hesap açmanız gerekmez.')}</p>
      <p className="muted">{t('Kısa bir profil, günlük enerji ve makro hedefinizi yaklaşık olarak hesaplamamızı sağlar. İsterseniz profil olmadan da kayıt tutabilirsiniz.')}</p>
      <div className="row-actions">
        <a className="btn btn-limon btn-big" href={href('/ayarlar/profil?ilk=1')}>{t('Profil oluştur')}</a>
        <button
          type="button"
          className="btn btn-secondary btn-big"
          onClick={async () => {
            await setSetting('onboarded', true);
            navigate('/');
          }}
        >{t('Profilsiz başla')}</button>
      </div>
      <button type="button" className="btn btn-quiet" lang={lang === 'en' ? 'tr' : 'en'} onClick={() => setLang(lang === 'en' ? 'tr' : 'en')}>
        {lang === 'en' ? 'Türkçe kullan' : 'Use in English'}
      </button>
    </section>
  );
}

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
  const dayWord = isToday ? t('Bugün') : t('Bu gün');

  // Öğünlere göre enerji: tabağın yaprakları ve ekran okuyucu metni
  const byMeal: Partial<Record<MealType, number>> = {};
  for (const m of meals) byMeal[m.type] = (byMeal[m.type] ?? 0) + mealNutrients(m).kcal;
  const petals = platePetals(byMeal, target?.kcal);
  const list = MEAL_TYPE_ORDER.filter((k) => byMeal[k]).map((k) => `${MEAL_TYPE_LABELS[k]} ${fmtKcal(byMeal[k]!)}`);
  const plateLabel = !list.length
    ? t('Gün tabağı boş')
    : target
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

  const remaining = target.kcal - consumed.kcal;
  const over = remaining < 0;

  return (
    <section aria-labelledby="hero-label">
      <Plate petals={petals} label={plateLabel}>
        <p className="hero-label" id="hero-label">
          {over ? t('Hedefin üzerinde') : t('Kalan')}
        </p>
        <p className="hero-number">
          {fmt0(Math.abs(remaining))}
          <span className="unit">{t('kcal')}</span>
        </p>
      </Plate>
      <dl className="hero-stats">
        <div>
          <dt>{t('Hedef')}</dt>
          <dd>{fmtKcal(target.kcal)}</dd>
        </div>
        <div>
          <dt>{t('Alınan')}</dt>
          <dd>{fmtKcal(consumed.kcal)}</dd>
        </div>
      </dl>
      {over && (
        <p className="note" style={{ marginTop: 14 }}>
          <IconInfo />
          <span>{t('Tek bir gün uzun vadeli gidişatı belirlemez. Öğün atlamanız ya da telafi etmeniz gerekmez.')}</span>
        </p>
      )}
      <Macros consumed={consumed} targets={targets?.hasMacroTargets ? target : undefined} />
      {targets?.mode === 'auto' && (
        <p className="muted small hero-text">{t('Hedefler yaklaşık tahmindir.')}{' '}<a href={href('/ayarlar/hakkinda')}>{t('Nasıl hesaplandı?')}</a>
        </p>
      )}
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
            <>
              <span className="bar thin" aria-hidden="true">
                <span style={{ transform: `scaleX(${Math.min(1, r.v / r.t)})` }} />
              </span>
              <span className="left">{r.v <= r.t ? t('{0} kaldı', fmtG(r.t - r.v)) : t('{0} fazla', fmtG(r.v - r.t))}</span>
            </>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function MealsSection({ meals, date }: { meals: Meal[]; date: string }) {
  const groups = MEAL_TYPE_ORDER.map((type) => ({ type, list: meals.filter((m) => m.type === type) })).filter((g) => g.list.length);
  return (
    <section className="section" aria-labelledby="meals-h">
      <div className="section-head">
        <h2 id="meals-h">{t('Öğünler')}</h2>
        {meals.length > 0 && <span className="meta">{t('{0} kayıt', meals.length)}</span>}
      </div>
      {groups.length === 0 ? (
        <div className="empty">
          <strong>{t('Henüz öğün yok.')}</strong>
          <span>{t('Yediklerinizi katalogdan seçerek ya da fotoğraf çekerek ekleyin.')}</span>
          <a className="btn btn-secondary" href={href(`/ekle?tarih=${date}`)}>{t('İlk öğünü ekle')}</a>
        </div>
      ) : (
        groups.map((g) => {
          const kcal = g.list.reduce((s, m) => s + mealNutrients(m).kcal, 0);
          return (
            <div className="meal-group" key={g.type}>
              <h3>
                <MealMark type={g.type} />
                <span>{MEAL_TYPE_LABELS[g.type]}</span>
                <span className="kcal">{fmtKcal(kcal)}</span>
              </h3>
              <ul className="list">
                {g.list.map((m) => (
                  <li key={m.id}>
                    <MealRow meal={m} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })
      )}
    </section>
  );
}

function MealRow({ meal }: { meal: Meal }) {
  const blob = usePhoto(meal.photoId);
  const url = useObjectUrl(blob);
  const n = mealNutrients(meal);
  const names = meal.items.map(itemName).join(', ') || t('Fotoğraflı öğün (yemek seçilmedi)');
  const sub = meal.items.length === 1 ? describePortion(meal.items[0]) : t('{0} kalem', meal.items.length);
  return (
    <a className="list-row" href={href(`/ogun/${meal.id}`)} aria-label={t('{0}, {1}, {2} kilokalori. Düzenle', meal.time, names, fmt0(n.kcal))}>
      {url ? (
        <img className="thumb" src={url} alt="" width={60} height={60} loading="lazy" />
      ) : meal.photoId ? (
        <span className="thumb-placeholder" aria-hidden="true">
          <IconImage />
        </span>
      ) : null}
      <span className="grow">
        <span className="title clamp">{names}</span>
        <span className="sub num">
          {meal.time}, {sub}
        </span>
      </span>
      <span className="end">{fmtKcal(n.kcal)}</span>
      <IconChevronRight className="chev" />
    </a>
  );
}

/** Bugün (veya geçmiş bir gün) için planlanan ama henüz "yedim" denmemiş öğünler */
function PlannedSection({ date, today }: { date: string; today: string }) {
  const plans = useLiveQuery(() => db.plans.where('date').equals(date).toArray(), [date]);
  const eat = useEatPlan();
  if (!plans?.length) return null;
  const sorted = [...plans].sort((a, b) => MEAL_TYPE_ORDER.indexOf(a.type) - MEAL_TYPE_ORDER.indexOf(b.type));
  return (
    <section className="section" aria-labelledby="plan-h">
      <div className="section-head">
        <h2 id="plan-h">{t('Planladıklarınız')}</h2>
        <a className="meta" href={href('/plan')}>{t('Haftalık plan')}</a>
      </div>
      <ul className="list">
        {sorted.map((p) => (
          <li key={p.id} className="list-row">
            <span className="grow">
              <span className="sub" style={{ display: 'block' }}>
                {MEAL_TYPE_LABELS[p.type]}, {fmtKcal(mealNutrients(p).kcal)}
              </span>
              <span className="title" style={{ display: 'block' }}>{p.items.map((i) => itemName(i).replace(/ \(.*\)$/, '')).join(', ')}</span>
            </span>
            {date <= today && (
              <button type="button" className="btn btn-secondary" onClick={() => void eat(p.id, today)} aria-label={t('{0}: yedim, günlüğe ekle', MEAL_TYPE_LABELS[p.type])}>
                {t('Yedim')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SuggestionsSection({
  consumed,
  targets,
  profile,
  date,
}: {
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
        vegetarian: profile?.vegetarian ?? false,
        diet: profile?.diet,
        noPork: profile?.noPork,
        allergens: profile?.allergens ?? [],
        pantry: profile?.pantry ?? [],
        foods: foods.byId,
      }),
    [consumed, targets, profile, foods.byId],
  );

  let intro: string;
  if (result.mode === 'light') {
    intro =
      result.remaining! < 0
        ? t('Bugünkü enerji hedefinizi geçtiniz; bu sorun değil. Acıkırsanız hafif seçenekler:')
        : t('Hedefinize çok yaklaştınız. Acıkırsanız hafif seçenekler:');
  } else if (result.mode === 'fit') {
    intro = t('{0} için kalan enerjinize uygun yaklaşık {1} civarı örnekler:', MEAL_TYPE_LABELS[result.mealType], fmtKcal(result.budget!));
  } else {
    intro = t('{0} için tipik porsiyonlarla örnekler:', MEAL_TYPE_LABELS[result.mealType]);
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
        <div className="list">
          {result.suggestions.map((s) => (
            <article className="suggestion" key={s.template.id} aria-labelledby={`s-${s.template.id}`}>
              <h3 id={`s-${s.template.id}`}>{lang === 'en' ? s.items.map((i) => i.name.replace(/ \(.*\)$/, '')).join(', ') : s.template.name}</h3>
              <ul>
                {s.items.map((it) => (
                  <li key={it.uid}>
                    {it.name}: {describePortion(it)}
                  </li>
                ))}
              </ul>
              <p className="facts">
                <span>
                  <strong>{fmtKcal(s.nutrients.kcal)}</strong>{' '}{t('tahmini')}</span>
                <span>{t('Protein {0}', fmtG(s.nutrients.protein))}</span>
                <span>{t('Karb. {0}', fmtG(s.nutrients.carb))}</span>
                <span>{t('Yağ {0}', fmtG(s.nutrients.fat))}</span>
              </p>
              {s.pantryMatches.length > 0 && (
                <p style={{ marginBottom: 10 }}>
                  <span className="pill">{t('Evde var: {0}', s.pantryMatches.join(', '))}</span>
                </p>
              )}
              <a
                className="btn btn-secondary"
                href={href(`/ekle?tarih=${date}&ogun=${result.mealType}&oneri=${s.template.id}&olcek=${s.scale}`)}
              >{t('Bu öğünü düzenleyip ekle')}</a>
            </article>
          ))}
        </div>
      )}
      <ul className="list tool-links" style={{ marginTop: 14 }}>
        {TOOLS.map(({ to, label, Icon }) => (
          <li key={to}>
            <a className="list-row" href={href(to)}>
              <Icon />
              <span className="grow">{label}</span>
              <IconChevronRight className="chev" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
