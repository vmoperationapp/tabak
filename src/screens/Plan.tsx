import { lang, t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useRef, useState } from 'react';
import { itemName } from '../data/foodNames';
import { TEMPLATES } from '../data/templates';
import { db } from '../lib/db';
import { addDays, isValidDateKey } from '../lib/dates';
import { keepFocus } from '../lib/focus';
import { fmtDateLong, fmtDateShort, fmtKcal } from '../lib/format';
import { autoPlan, planDates, shoppingFromPlans } from '../lib/plan';
import { describePortion, foodFromItem, mealNutrients } from '../lib/portions';
import { addPlans, replacePlanShopping } from '../lib/repo';
import { href, navigate } from '../lib/router';
import { MEAL_TYPE_LABELS, MEAL_TYPE_ORDER } from '../lib/suggestions';
import type { MealType, PlannedMeal } from '../lib/types';
import { useAllFoods, useProfile, useTargets } from '../hooks/useData';
import { useEatPlan } from '../hooks/useEatPlan';
import { useSave } from '../hooks/useSave';
import { BackHead } from '../components/BackHead';
import { Dish, DishStack } from '../components/Dish';
import { Stepper } from '../components/Fields';
import { FitNote, MealFitNote } from '../components/FitNote';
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
  const save = useSave();
  const [busy, setBusy] = useState(false);
  const plans = useLiveQuery(() => db.plans.where('date').between(dates[0], dates[6], true, true).toArray(), [dates]);

  const [types, setTypes] = useState<MealType[]>(['kahvalti', 'ogle', 'aksam']);
  const [people, setPeople] = useState(1);
  const [badPeople, setBadPeople] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const opener = useRef<Element>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  /** Bu ekranda gösterilmiş öneriler; "başka öneri" aynı ikisi arasında gidip gelmesin */
  const shown = useRef(new Map<string, string[]>());
  const open = plans?.find((p) => p.id === openId) ?? null;

  if (plans === undefined || profile === undefined) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;

  /** Riskli profilde uygulama öğün önermez; kişi kendi planını yapar */
  const blocked = !!targets && targets.blocked.length > 0;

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
    setBusy(true);
    let ids: string[] = [];
    const ok = await save(async () => {
      // Ekrandaki liste gecikebilir; art arda dokunuşta aynı öğün iki kez planlanmasın
      const existing = await db.plans.where('date').between(dates[0], dates[6], true, true).toArray();
      ids = await addPlans(autoPlan({ ...base, dates: dates.filter((d) => d >= today), types, existing }));
    });
    setBusy(false);
    if (!ok) return;
    if (!ids.length) toast.show(t('Doldurulacak boş öğün yok.'));
    else toast.show(t('{0} öğün planlandı.', ids.length), { actionLabel: t('Geri al'), onAction: () => void save(() => db.plans.bulkDelete(ids)) });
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
    await save(() => db.plans.put({ ...p, items: next.items, templateId: next.templateId }));
  }

  async function toShopping() {
    const lines = shoppingFromPlans(plans!.filter((p) => p.date >= today), foods.byId, people);
    if (!(await save(() => replacePlanShopping(lines)))) return;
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

      {blocked && <p className="note info">{t('Bu profilde otomatik öğün planı yapılmaz. Öğünleri kendiniz ekleyebilirsiniz.')}</p>}
      {dates[6] >= today && !blocked && (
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
          <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 12 }} disabled={types.length === 0 || busy} onClick={fill}>
            <IconShuffle /> {t('Planı doldur')}
          </button>
          <p className="hint" style={{ marginTop: 8 }}>
            {targets?.targets ? t('Porsiyonlar hedefinize göre ayarlanır.') : t('Hedefiniz yok; bu plan yalnız fikir verir.')}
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
              {/* Hedefi olmayana toplam, uyulacak bir sınır gibi görünmesin */}
              {list.length > 0 && targets?.targets && <span className="meta">{fmtKcal(total)}</span>}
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
                    <button type="button" className="list-row" onClick={(e) => { opener.current = e.currentTarget; setOpenId(p.id); }}>
                      <DishStack items={p.items} d={48} max={2} />
                      <span className="grow">
                        <span className="sub num" style={{ display: 'block' }}>
                          {MEAL_TYPE_LABELS[p.type]}, {fmtKcal(mealNutrients(p).kcal)}
                        </span>
                        <span className="name">{planTitle(p)}</span>
                        <MealFitNote items={p.items} foods={foods.byId} profile={profile} />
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
          <Stepper label={t('Kaç kişi için?')} value={people} onChange={setPeople} onInvalid={setBadPeople} step={1} min={1} max={20} />
          <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 12 }} disabled={badPeople} onClick={toShopping}>
            <IconBasket /> {t('Listeyi hazırla')}
          </button>
          <button type="button" className="btn btn-danger-quiet btn-block" style={{ marginTop: 10 }} onClick={() => setConfirmClear(true)}>
            <IconTrash /> {t('Bu 7 günün planını temizle')}
          </button>
        </section>
      )}

      <p className="muted" style={{ marginTop: 22 }}>{t('“Yedim” deyene kadar günlüğe yazılmaz.')}</p>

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
                  <span className="grow">
                    <span className="title">{itemName(i)}</span>
                    <FitNote food={foods.byId.get(i.foodId) ?? foodFromItem(i)} profile={profile} />
                  </span>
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
                    keepFocus(opener.current, '.plan-day li');
                    setOpenId(null);
                    void save(() => eat(open.id, today));
                  }}
                >
                  <IconCheck /> {t('Yedim, günlüğe ekle')}
                </button>
              )}
              {open.date >= today && !blocked && (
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
                  keepFocus(opener.current, '.plan-day li');
                  setOpenId(null);
                  if (await save(() => db.plans.delete(old.id))) toast.show(t('Plandan çıkarıldı.'), { actionLabel: t('Geri al'), onAction: () => void save(() => db.plans.put(old)) });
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
          if (await save(() => db.plans.bulkDelete(plans.map((p) => p.id)))) toast.show(t('Plan temizlendi.'));
        }}
      >
        <p>{t('{0} planlanmış öğün silinir. Günlüğünüz değişmez.', plans.length)}</p>
      </ConfirmSheet>
    </>
  );
}
