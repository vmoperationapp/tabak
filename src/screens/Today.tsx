import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { mealsForDate } from '../lib/repo';
import { addDays } from '../lib/dates';
import { fmt0, fmtDateLong, fmtG, fmtKcal } from '../lib/format';
import { dayNutrients, describePortion, mealNutrients } from '../lib/portions';
import { MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, mealTypeForTime, suggestMeals } from '../lib/suggestions';
import { BLOCK_REASON_TEXT, type TargetResult } from '../lib/nutrition';
import { href, navigate } from '../lib/router';
import { setSetting } from '../lib/db';
import type { Meal, MealType, Nutrients, Profile } from '../lib/types';
import { useAllFoods, useObjectUrl, usePhoto, useProfile, useSetting, useTargets } from '../hooks/useData';
import { WaterPanel } from '../components/WaterPanel';
import { DayNotePanel } from '../components/DayNotePanel';
import { IconChevronLeft, IconChevronRight, IconImage, IconInfo, IconPlus, LogoMark } from '../components/Icons';

const CTA_LABEL: Record<MealType, string> = {
  kahvalti: 'Kahvaltı ekle',
  ogle: 'Öğle yemeği ekle',
  aksam: 'Akşam yemeği ekle',
  ara: 'Ara öğün ekle',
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

  if (loading) {
    return <p className="muted" aria-busy="true">Yükleniyor…</p>;
  }

  const showWelcome = isToday && profile === null && !onboarded && (meals?.length ?? 0) === 0;
  if (showWelcome) return <Welcome />;

  const ctaHref = href(`/ekle?tarih=${date}&ogun=${nextType}`);

  return (
    <>
      <header className="screen-head date-nav">
        <div className="date-title">
          <h1>{isToday ? 'Bugün' : fmtDateLong(date)}</h1>
          <p className="sub">{isToday ? fmtDateLong(date) : date < today ? 'Geçmiş gün' : 'İleri tarih'}</p>
        </div>
        <nav className="arrows" aria-label="Gün değiştir">
          <a className="icon-btn" href={href(`/gun/${addDays(date, -1)}`)} aria-label="Önceki gün">
            <IconChevronLeft />
          </a>
          {isToday ? (
            <span className="icon-btn" aria-hidden="true" style={{ opacity: 0.35 }}>
              <IconChevronRight />
            </span>
          ) : (
            <a className="icon-btn" href={href(addDays(date, 1) === today ? '/' : `/gun/${addDays(date, 1)}`)} aria-label="Sonraki gün">
              <IconChevronRight />
            </a>
          )}
        </nav>
      </header>

      <Hero consumed={consumed} targets={targets} profile={profile} isToday={isToday} />

      <MealsSection meals={meals ?? []} date={date} />

      {isToday && <SuggestionsSection consumed={consumed} targets={targets} profile={profile} date={date} />}

      <WaterPanel date={date} profile={profile} />

      <DayNotePanel date={date} />

      {!isToday && date !== today && (
        <p style={{ marginTop: 24 }}>
          <a href={href('/')}>Bugüne dön</a>
        </p>
      )}

      <div className="cta-dock">
        <a className="btn btn-primary btn-big btn-block" href={ctaHref}>
          <IconPlus />
          {isToday ? CTA_LABEL[nextType] : 'Bu güne öğün ekle'}
        </a>
      </div>
    </>
  );
}

function Welcome() {
  return (
    <section className="welcome" aria-labelledby="welcome-h">
      <LogoMark className="mark" />
      <h1 id="welcome-h">Tabak’a hoş geldiniz</h1>
      <p>
        Öğünlerinizi, suyunuzu ve kilonuzu kaydedin. Tüm kayıtlar yalnızca bu cihazda tutulur; hesap açmanız gerekmez.
      </p>
      <p className="muted">
        Kısa bir profil, günlük enerji ve makro hedefinizi yaklaşık olarak hesaplamamızı sağlar. İsterseniz profil olmadan da
        kayıt tutabilirsiniz.
      </p>
      <div className="row-actions">
        <a className="btn btn-primary btn-big" href={href('/ayarlar/profil?ilk=1')}>
          Profil oluştur
        </a>
        <button
          type="button"
          className="btn btn-secondary btn-big"
          onClick={async () => {
            await setSetting('onboarded', true);
            navigate('/');
          }}
        >
          Profilsiz başla
        </button>
      </div>
    </section>
  );
}

function Hero({
  consumed,
  targets,
  profile,
  isToday,
}: {
  consumed: Nutrients;
  targets: TargetResult | null;
  profile: Profile | null;
  isToday: boolean;
}) {
  const t = targets?.targets;
  const dayWord = isToday ? 'Bugün' : 'Bu gün';

  if (!t) {
    return (
      <section className="hero" aria-labelledby="hero-label">
        <p className="hero-label" id="hero-label">
          {dayWord} alınan
        </p>
        <p className="hero-number">
          {fmt0(consumed.kcal)}
          <span className="unit">kcal</span>
        </p>
        {profile === null ? (
          <p className="muted">
            Günlük hedef görmek için <a href={href('/ayarlar/profil?ilk=1')}>profil oluşturun</a>.
          </p>
        ) : (
          <p className="muted">
            {targets?.blocked.length
              ? `${targets.blocked.map((b) => BLOCK_REASON_TEXT[b]).join(', ')} otomatik hedef üretilmiyor. `
              : ''}
            Uzmanınızın verdiği hedefi <a href={href('/ayarlar/profil')}>profil ayarlarından</a> girebilirsiniz.
          </p>
        )}
        <Macros consumed={consumed} />
      </section>
    );
  }

  const remaining = t.kcal - consumed.kcal;
  const over = remaining < 0;
  const pct = Math.min(100, (consumed.kcal / t.kcal) * 100);

  return (
    <section className="hero" aria-labelledby="hero-label">
      <p className="hero-label" id="hero-label">
        {over ? 'Hedefin üzerinde' : 'Kalan'}
      </p>
      <p className={`hero-number${over ? ' over' : ''}`}>
        {fmt0(Math.abs(remaining))}
        <span className="unit">kcal</span>
      </p>
      <div className={`bar${over ? ' over' : ''}`} aria-hidden="true">
        <span style={{ transform: `scaleX(${(pct) / 100})` }} />
      </div>
      <dl className="hero-stats">
        <div>
          <dt>Hedef</dt>
          <dd>{fmtKcal(t.kcal)}</dd>
        </div>
        <div>
          <dt>Alınan</dt>
          <dd>{fmtKcal(consumed.kcal)}</dd>
        </div>
      </dl>
      {over && (
        <p className="note" style={{ marginTop: 12 }}>
          <IconInfo />
          <span>Tek bir gün uzun vadeli gidişatı belirlemez. Öğün atlamanız ya da telafi etmeniz gerekmez.</span>
        </p>
      )}
      <Macros consumed={consumed} targets={targets?.hasMacroTargets ? t : undefined} />
      {targets?.mode === 'auto' && (
        <p className="muted small" style={{ marginTop: 12 }}>
          Hedefler yaklaşık tahmindir. <a href={href('/ayarlar/hakkinda')}>Nasıl hesaplandı?</a>
        </p>
      )}
    </section>
  );
}

function Macros({ consumed, targets }: { consumed: Nutrients; targets?: { protein: number; carb: number; fat: number } }) {
  const rows = [
    { key: 'protein', name: 'Protein', cls: 'macro-protein', v: consumed.protein, t: targets?.protein },
    { key: 'carb', name: 'Karbonhidrat', cls: 'macro-carb', v: consumed.carb, t: targets?.carb },
    { key: 'fat', name: 'Yağ', cls: 'macro-fat', v: consumed.fat, t: targets?.fat },
  ];
  return (
    <div className="macros">
      {rows.map((r) => (
        <div key={r.key} className={`macro-row ${r.cls}`}>
          <div className="top">
            <span className="name">{r.name}</span>
            <span className="val">
              <strong>{fmt0(r.v)}</strong>
              {r.t ? ` / ${fmtG(r.t)}` : ' g'}
              {r.t ? (r.v <= r.t ? `, ${fmtG(r.t - r.v)} kaldı` : `, ${fmtG(r.v - r.t)} fazla`) : ''}
            </span>
          </div>
          {r.t ? (
            <div className="bar thin" aria-hidden="true">
              <span style={{ transform: `scaleX(${(Math.min(100, (r.v / r.t) * 100)) / 100})` }} />
            </div>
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
        <h2 id="meals-h">Öğünler</h2>
        {meals.length > 0 && <span className="meta">{meals.length} kayıt</span>}
      </div>
      {groups.length === 0 ? (
        <div className="empty">
          <strong>Henüz öğün yok.</strong>
          <span>Yediklerinizi katalogdan seçerek ya da fotoğraf çekerek ekleyin.</span>
          <a className="btn btn-secondary" href={href(`/ekle?tarih=${date}`)}>
            İlk öğünü ekle
          </a>
        </div>
      ) : (
        groups.map((g) => {
          const kcal = g.list.reduce((s, m) => s + mealNutrients(m).kcal, 0);
          return (
            <div className="meal-group" key={g.type}>
              <h3>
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
  const names = meal.items.map((i) => i.name).join(', ') || 'Fotoğraflı öğün (yemek seçilmedi)';
  const sub = meal.items.length === 1 ? describePortion(meal.items[0]) : `${meal.items.length} kalem`;
  return (
    <a className="list-row" href={href(`/ogun/${meal.id}`)} aria-label={`${meal.time}, ${names}, ${fmt0(n.kcal)} kilokalori. Düzenle`}>
      {url ? (
        <img className="thumb" src={url} alt="" width={56} height={56} loading="lazy" />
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
        ? 'Bugünkü enerji hedefinizi geçtiniz; bu sorun değil. Acıkırsanız hafif seçenekler:'
        : 'Hedefinize çok yaklaştınız. Acıkırsanız hafif seçenekler:';
  } else if (result.mode === 'fit') {
    intro = `${MEAL_TYPE_LABELS[result.mealType]} için kalan enerjinize uygun yaklaşık ${fmtKcal(result.budget!)} civarı örnekler:`;
  } else {
    intro = `${MEAL_TYPE_LABELS[result.mealType]} için tipik porsiyonlarla örnekler:`;
  }

  const filters = [
    profile?.vegetarian ? 'vejetaryen' : '',
    profile?.allergens.length ? 'alerjenleriniz çıkarıldı' : '',
    profile?.pantry.length ? 'evdeki malzemeler öne alındı' : '',
  ].filter(Boolean);

  return (
    <section className="section" aria-labelledby="sugg-h">
      <div className="section-head">
        <h2 id="sugg-h">Ne yesem?</h2>
        <a className="meta" href={href('/ayarlar/tercihler')}>
          Tercihler
        </a>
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
              <h3 id={`s-${s.template.id}`}>{s.template.name}</h3>
              <ul>
                {s.items.map((it) => (
                  <li key={it.uid}>
                    {it.name}: {describePortion(it)}
                  </li>
                ))}
              </ul>
              <p className="facts">
                <span>
                  <strong>{fmtKcal(s.nutrients.kcal)}</strong> tahmini
                </span>
                <span>Protein {fmtG(s.nutrients.protein)}</span>
                <span>Karb. {fmtG(s.nutrients.carb)}</span>
                <span>Yağ {fmtG(s.nutrients.fat)}</span>
              </p>
              {s.pantryMatches.length > 0 && (
                <p style={{ marginBottom: 10 }}>
                  <span className="pill">Evde var: {s.pantryMatches.join(', ')}</span>
                </p>
              )}
              <a
                className="btn btn-secondary"
                href={href(`/ekle?tarih=${date}&ogun=${result.mealType}&oneri=${s.template.id}&olcek=${s.scale}`)}
              >
                Bu öğünü düzenleyip ekle
              </a>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
