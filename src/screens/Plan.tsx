import { lang, t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useRef, useState } from 'react';
import { itemName } from '../data/foodNames';
import { TEMPLATES } from '../data/templates';
import { db } from '../lib/db';
import { addDays, isValidDateKey } from '../lib/dates';
import { fmtDateLong, fmtDateShort, fmtKcal } from '../lib/format';
import { autoPlan, planDates, shoppingFromPlans } from '../lib/plan';
import { describePortion, mealNutrients } from '../lib/portions';
import { addPlans, replacePlanShopping } from '../lib/repo';
import { href, navigate } from '../lib/router';
import { MEAL_TYPE_LABELS, MEAL_TYPE_ORDER } from '../lib/suggestions';
import type { MealType, PlannedMeal } from '../lib/types';
import { useAllFoods, useProfile, useTargets } from '../hooks/useData';
import { useEatPlan } from '../hooks/useEatPlan';
import { BackHead } from '../components/BackHead';
import { Dish, DishStack } from '../components/Dish';
import { Stepper } from '../components/Fields';
import { ConfirmSheet, Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { IconBasket, IconCheck, IconChevronLeft, IconChevronRight, IconEdit, IconPlus, IconShuffle, IconTrash } from '../components/Icons';

export function planTitle(p: Pick<PlannedMeal, 'items' | 'templateId'>): string {
  const tpl = lang === 'tr' && p.templateId ? TEMPLATES.find((x) => x.id === p.templateId) : undefined;
  return tpl?.name ?? p.items.map((i) => itemName(i).replace(/ \(.*\)$/, '')).join(', ');
}

export function PlanScreen({ today, query }: { today: string; query: URLSearchParams }) {
  const raw = query.get('bas');
  const from = raw && isValidDateKey(raw) ? raw : today;
  const dates = useMemo(() => planDates(from), [from]);
  const profile = useProfile();
  const targets = useTargets(profile);
  const foods = useAllFoods();
  const toast = useToast();
  const eat = useEatPlan();
  const plans = useLiveQuery(() => db.plans.where('date').between(dates[0], dates[6], true, true).toArray(), [dates]);

  const [types, setTypes] = useState<MealType[]>(['kahvalti', 'ogle', 'aksam']);
  const [people, setPeople] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  /** Bu ekranda gösterilmiş öneriler; "başka öneri" aynı ikisi arasında gidip gelmesin */
  const shown = useRef(new Map<string, string[]>());
  const open = plans?.find((p) => p.id === openId) ?? null;

  if (plans === undefined || profile === undefined) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;

  const base = {
    kcalTarget: targets?.targets?.kcal,
    vegetarian: profile?.vegetarian ?? false,
    diet: profile?.diet,
    noPork: profile?.noPork,
    allergens: profile?.allergens ?? [],
    pantry: profile?.pantry ?? [],
    foods: foods.byId,
  };

  async function fill() {
    const list = autoPlan({ ...base, dates: dates.filter((d) => d >= today), types, existing: plans! });
    if (!list.length) {
      toast.show(t('Doldurulacak boş öğün yok.'));
      return;
    }
    const ids = await addPlans(list);
    toast.show(t('{0} öğün planlandı.', ids.length), { actionLabel: t('Geri al'), onAction: () => void db.plans.bulkDelete(ids) });
  }

  async function swap(p: PlannedMeal) {
    const seen = [...(shown.current.get(p.id) ?? []), p.templateId ?? ''];
    const slot = { ...base, dates: [p.date], types: [p.type], existing: plans!.filter((x) => x.date !== p.date || x.type !== p.type) };
    // Öneriler bitince baştan başla
    const [next] = autoPlan({ ...slot, avoid: seen }).concat(autoPlan({ ...slot, avoid: [p.templateId ?? ''] }));
    if (!next) {
      toast.show(t('Tercihlerinize uyan başka öneri yok.'));
      return;
    }
    shown.current.set(p.id, seen.includes(next.templateId!) ? [] : seen);
    await db.plans.put({ ...p, items: next.items, templateId: next.templateId });
  }

  async function toShopping() {
    const lines = shoppingFromPlans(plans!.filter((p) => p.date >= today), foods.byId, people);
    await replacePlanShopping(lines);
    toast.show(t('Alışveriş listesi güncellendi: {0} kalem.', lines.length));
    navigate('/alisveris');
  }

  const upcoming = plans.filter((p) => p.date >= today);

  return (
    <>
      <BackHead to="/" toLabel={t('Bugün')} title={t('Haftalık plan')} />
      <div className="date-nav period">
        <h2 className="date-title">
          {fmtDateShort(dates[0])} – {fmtDateShort(dates[6])}
        </h2>
        <nav className="arrows" aria-label={t('Dönem değiştir')}>
          <a className="icon-btn" href={href(`/plan?bas=${addDays(from, -7)}`)} aria-label={t('Önceki 7 gün')}>
            <IconChevronLeft />
          </a>
          <a className="icon-btn" href={href(`/plan?bas=${addDays(from, 7)}`)} aria-label={t('Sonraki 7 gün')}>
            <IconChevronRight />
          </a>
        </nav>
      </div>

      {dates[6] >= today && (
        <details className="explain panel" open={plans.length === 0}>
          <summary>{t('Boş öğünleri önerilerle doldur')}</summary>
          <div className="chips" role="group" aria-label={t('Planlanacak öğünler')} style={{ marginTop: 6 }}>
            {MEAL_TYPE_ORDER.map((x) => (
              <button key={x} type="button" className="chip" aria-pressed={types.includes(x)} onClick={() => setTypes((l) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]))}>
                {types.includes(x) && <IconCheck />}
                {MEAL_TYPE_LABELS[x]}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 12 }} disabled={types.length === 0} onClick={fill}>
            <IconShuffle /> {t('Planı doldur')}
          </button>
          <p className="hint" style={{ marginTop: 8 }}>
            {targets?.targets ? t('Porsiyonlar güncel enerji hedefinize göre ayarlanır; tercih ve alerjenleriniz uygulanır.') : t('Enerji hedefiniz olmadığı için tipik porsiyonlar kullanılır; tercih ve alerjenleriniz uygulanır.')}
          </p>
        </details>
      )}

      {dates.map((date) => {
        const list = plans.filter((p) => p.date === date).sort((a, b) => MEAL_TYPE_ORDER.indexOf(a.type) - MEAL_TYPE_ORDER.indexOf(b.type) || a.createdAt - b.createdAt);
        const total = list.reduce((s, p) => s + mealNutrients(p).kcal, 0);
        return (
          <section key={date} className="section plan-day" aria-labelledby={`d-${date}`}>
            <div className="section-head">
              <h3 id={`d-${date}`}>{date === today ? t('Bugün, {0}', fmtDateLong(date)) : fmtDateLong(date)}</h3>
              {list.length > 0 && <span className="meta">{fmtKcal(total)}</span>}
              {date >= today && (
                <a className="icon-btn" href={href(`/ekle?plan=1&tarih=${date}&ogun=ogle`)} aria-label={t('{0} için kendim ekleyeyim', fmtDateLong(date))}>
                  <IconPlus />
                </a>
              )}
            </div>
            {list.length > 0 && (
              <ul className="list">
                {list.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="list-row" onClick={() => setOpenId(p.id)}>
                      <DishStack items={p.items} d={48} max={2} />
                      <span className="grow">
                        <span className="sub num" style={{ display: 'block' }}>
                          {MEAL_TYPE_LABELS[p.type]}, {fmtKcal(mealNutrients(p).kcal)}
                        </span>
                        <span className="name">{planTitle(p)}</span>
                      </span>
                      <IconChevronRight className="chev" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {upcoming.length > 0 && (
        <section className="section" aria-labelledby="shop-h">
          <h2 id="shop-h">{t('Alışveriş listesine aktar')}</h2>
          <p className="muted" style={{ margin: '4px 0 12px' }}>{t('Bu 7 gündeki yemeklerin malzemeleri toplanır. Tarifi olmayan yemekler olduğu gibi yazılır.')}</p>
          <Stepper label={t('Kaç kişi için?')} value={people} onChange={(v) => setPeople(Math.max(1, Math.round(v)))} step={1} min={1} max={20} />
          <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={toShopping}>
            <IconBasket /> {t('Listeyi hazırla')}
          </button>
          <button type="button" className="btn btn-danger-quiet btn-block" style={{ marginTop: 10 }} onClick={() => setConfirmClear(true)}>
            <IconTrash /> {t('Bu 7 günün planını temizle')}
          </button>
        </section>
      )}

      <p className="muted" style={{ marginTop: 22 }}>{t('Plan yalnız bir fikirdir; “Yedim” deyene kadar günlüğe yazılmaz.')}</p>

      <Sheet open={!!open} title={open ? planTitle(open) : ''} onClose={() => setOpenId(null)}>
        {open && (
          <>
            <p className="muted">
              {fmtDateLong(open.date)}, {MEAL_TYPE_LABELS[open.type]}
            </p>
            <ul className="list" style={{ marginTop: 10 }}>
              {open.items.map((i) => (
                <li key={i.uid} className="list-row">
                  <Dish id={i.foodId} name={itemName(i)} d={44} />
                  <span className="grow title">{itemName(i)}</span>
                  <span className="sub num">{describePortion(i)}</span>
                </li>
              ))}
            </ul>
            <div className="stack" style={{ marginTop: 16 }}>
              {open.date <= today && (
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => {
                    setOpenId(null);
                    void eat(open.id, today);
                  }}
                >
                  <IconCheck /> {t('Yedim, günlüğe ekle')}
                </button>
              )}
              {open.date >= today && (
                <button type="button" className="btn btn-secondary btn-block" onClick={() => void swap(open)}>
                  <IconShuffle /> {t('Başka bir öneri getir')}
                </button>
              )}
              <a className="btn btn-secondary btn-block" href={href(`/ekle?plan=1&planid=${open.id}`)}>
                <IconEdit /> {t('Planı düzenle')}
              </a>
              <button
                type="button"
                className="btn btn-danger-quiet btn-block"
                onClick={async () => {
                  const old = open;
                  setOpenId(null);
                  await db.plans.delete(old.id);
                  toast.show(t('Plandan çıkarıldı.'), { actionLabel: t('Geri al'), onAction: () => void db.plans.put(old) });
                }}
              >
                <IconTrash /> {t('Plandan çıkar')}
              </button>
            </div>
          </>
        )}
      </Sheet>

      <ConfirmSheet
        open={confirmClear}
        title={t('Plan temizlensin mi?')}
        confirmLabel={t('Planı temizle')}
        danger
        onClose={() => setConfirmClear(false)}
        onConfirm={async () => {
          setConfirmClear(false);
          await db.plans.bulkDelete(plans.map((p) => p.id));
          toast.show(t('Plan temizlendi.'));
        }}
      >
        <p>{t('{0} planlanmış öğün silinir. Günlüğünüzdeki öğünlere dokunulmaz.', plans.length)}</p>
      </ConfirmSheet>
    </>
  );
}
