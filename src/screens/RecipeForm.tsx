import { lang, t } from '../lib/i18n';
import { useMemo, useState } from 'react';
import { INGREDIENT_FOOD_BY_ID, INGREDIENT_FOODS } from '../data/ingredientFoods';
import { RECIPE_BY_FOOD } from '../data/recipes';
import { fmt0, fmtG, fmtKcal, parseDecimal, toInputNumber } from '../lib/format';
import { keepFocus } from '../lib/focus';
import { newId } from '../lib/ids';
import { describePortion, foodFromItem, itemNutrients, makeItem } from '../lib/portions';
import { recipeToFood, recipeTotalGrams, searchForRecipe, yieldLooksWrong } from '../lib/recipes';
import { saveCustomFood } from '../lib/repo';
import { navigate } from '../lib/router';
import type { Food, MealItem } from '../lib/types';
import { useAllFoods, useProfile } from '../hooks/useData';
import { useLeaveGuard } from '../hooks/useLeaveGuard';
import { useSave } from '../hooks/useSave';
import { BackHead } from '../components/BackHead';
import { FieldError, NumberField } from '../components/Fields';
import { FitNote } from '../components/FitNote';
import { PortionSheet, QuantityField } from '../components/PortionSheet';
import { useToast } from '../components/Toast';
import { IconChevronRight, IconText, IconTrash } from '../components/Icons';
import { TextAddSheet } from '../components/TextAddSheet';

const MAX_ITEMS = 60;
const MAX_SERVINGS = 50;

/** Hazır tarif düzenlenirse kopyası oluşturulur; kişisel tarif yerinde güncellenir. */
function startFrom(source: Food | undefined) {
  if (!source) return { name: '', servings: 4, items: [] as MealItem[], yieldText: '', steps: '' };
  if (source.recipe) {
    const r = source.recipe;
    return { name: source.name, servings: r.servings, items: r.items, yieldText: toInputNumber(r.yieldGrams), steps: r.steps ?? '' };
  }
  const r = RECIPE_BY_FOOD.get(source.id)!;
  return {
    name: t('{0} (benim tarifim)', source.name),
    servings: r.servings,
    items: r.ingredients.flatMap(([id, grams]) => {
      const f = INGREDIENT_FOOD_BY_ID.get(`malz-${id}`);
      return f ? [makeItem(f, 'gram', grams)] : [];
    }),
    yieldText: String(r.yieldGrams),
    steps: r.steps[lang].join('\n'),
  };
}

export function RecipeForm({ source }: { source?: Food }) {
  const all = useAllFoods();
  const profile = useProfile();
  const toast = useToast();
  const write = useSave();
  const own = source?.recipe ? source : undefined;
  const [init] = useState(() => startFrom(source));
  const [name, setName] = useState(init.name);
  const [servingsText, setServingsText] = useState(toInputNumber(init.servings));
  const [items, setItems] = useState(init.items);
  const [yieldText, setYieldText] = useState(init.yieldText);
  const [steps, setSteps] = useState(init.steps);
  const [q, setQ] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [portion, setPortion] = useState<{ food: Food; initial?: MealItem } | null>(null);
  const [errors, setErrors] = useState<{ name?: string; servings?: string; items?: string; yield?: string }>({});
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { sheet: leaveSheet } = useLeaveGuard(dirty, t('Bu tarifte yaptığınız değişiklikler kaybolacak.'));

  // Önce çiğ malzemeler; tarifin kendisi malzeme olamaz
  const pool = useMemo(() => [...INGREDIENT_FOODS, ...all.list.filter((f) => f.id !== own?.id)], [all.list, own?.id]);
  const byId = useMemo(() => new Map(pool.map((f) => [f.id, f])), [pool]);
  const results = useMemo(() => searchForRecipe(q, pool), [q, pool]);

  const raw = items.reduce((s, i) => s + i.grams, 0);
  const y = parseDecimal(yieldText);
  const yieldGrams = Number.isFinite(y) && y > 0 ? y : undefined;
  const count = parseDecimal(servingsText);
  const servings = count >= 1 && count <= MAX_SERVINGS ? count : 0;
  const preview = items.length && servings ? recipeToFood('x', 'x', { servings, items, yieldGrams }, byId, own) : null;
  const perServing = preview ? itemNutrients(makeItem(preview as Food, 0, 1)) : null;

  function touch() {
    setDirty(true);
    setErrors({});
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const err: typeof errors = {};
    if (!name.trim()) err.name = t('Tarifin adını yazın.');
    if (!servings) err.servings = t('1 ile {0} arasında bir sayı yazın.', MAX_SERVINGS);
    if (!items.length) err.items = t('En az bir malzeme ekleyin.');
    if (yieldText.trim() && !yieldGrams) err.yield = t('Geçerli bir sayı girin.');
    else if (yieldGrams && items.length && yieldLooksWrong(items, yieldGrams)) err.yield = t('Malzemeler {0} g. Bu ağırlığı kontrol edin.', fmt0(raw));
    if (Object.keys(err).length) {
      setErrors(err);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('main [aria-invalid="true"]')?.focus());
      return;
    }
    setSaving(true);
    const food = recipeToFood(own?.id ?? `ozel-${newId()}`, name.trim(), { servings, items, yieldGrams, steps: steps.trim() || undefined }, byId, own);
    const ok = await write(() => saveCustomFood(food));
    setSaving(false);
    if (!ok) return;
    setDirty(false);
    toast.show(t('{0} kaydedildi.', food.name));
    navigate(`/tarif/${food.id}`, { replace: true });
  }

  const tooMany = () => setErrors({ items: t('Bir tarife en çok {0} malzeme eklenebilir.', MAX_ITEMS) });
  function addItems(list: MealItem[]) {
    setItems((l) => [...l, ...list].slice(0, MAX_ITEMS));
    touch();
    if (items.length + list.length > MAX_ITEMS) tooMany();
  }

  return (
    <>
    <form onSubmit={save} noValidate>
      <BackHead to={source ? `/tarif/${source.id}` : '/tarif'} toLabel={source ? source.name : t('Tarifler')} title={own ? t('Tarifi düzenle') : t('Yeni tarif')} />
      <div className="field">
        <label htmlFor="r-name">{t('Tarifin adı')}</label>
        <input
          id="r-name"
          name="recipe-name"
          type="text"
          maxLength={200}
          autoComplete="off"
          value={name}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'r-name-err' : undefined}
          onChange={(e) => {
            setName(e.target.value);
            touch();
          }}
        />
        <FieldError id="r-name-err">{errors.name}</FieldError>
      </div>
      <div style={{ marginTop: 16 }}>
        <QuantityField
          label={t('Kaç porsiyon çıkar?')}
          value={servingsText}
          onChange={(v) => {
            setServingsText(v);
            touch();
          }}
          step={1}
          min={1}
          error={errors.servings}
        />
      </div>

      <section className="section" aria-labelledby="ri-h">
        <h2 id="ri-h" style={{ marginBottom: 8 }}>{t('Malzemeler')}</h2>
        {items.length > 0 && (
          <ul className="list" style={{ marginBottom: 12 }}>
            {items.map((it) => (
              <li key={it.uid} className="list-row">
                <button type="button" className="list-row grow" style={{ padding: 0, minHeight: 48 }} onClick={() => setPortion({ food: byId.get(it.foodId) ?? foodFromItem(it), initial: it })} aria-label={t('{0}, {1}. Miktarı düzenle', it.name, describePortion(it))}>
                  <span className="grow">
                    <span className="title" style={{ display: 'block' }}>{it.name}</span>
                    <span className="sub">{describePortion(it)}</span>
                  </span>
                  <span className="end">{fmtKcal(itemNutrients(it).kcal)}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t('{0} malzemesini çıkar', it.name)}
                  onClick={(e) => {
                    keepFocus(e.currentTarget);
                    setItems((l) => l.filter((x) => x.uid !== it.uid));
                    touch();
                  }}
                >
                  <IconTrash />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="field">
          <label htmlFor="r-search">{t('Malzeme ekle')}</label>
          <input id="r-search" name="ingredient-search" type="search" autoComplete="off" value={q} placeholder={t('ör. soğan, pirinç, zeytinyağı…')} aria-invalid={errors.items ? true : undefined} aria-describedby={errors.items ? 'r-items-err' : undefined} onChange={(e) => setQ(e.target.value)} />
          <FieldError id="r-items-err">{errors.items}</FieldError>
        </div>
        {!q.trim() && (
          <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 10 }} onClick={() => setListOpen(true)}>
            <IconText /> {t('Listeyi yazın ya da yapıştırın')}
          </button>
        )}
        {q.trim() && (
          <ul className="list search-results" aria-label={t('Arama sonuçları')}>
            {results.map((f) => (
              <li key={f.id}>
                <button type="button" className="list-row" onClick={() => (items.length < MAX_ITEMS ? setPortion({ food: f }) : tooMany())}>
                  <span className="grow">
                    <span className="title" style={{ display: 'block' }}>{f.name}</span>
                    <span className="sub">{t('100 g: {0}', fmtKcal(f.per100.kcal))}</span>
                    <FitNote food={f} profile={profile} />
                  </span>
                  <IconChevronRight className="chev" />
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="list-row muted">{t('Bulunamadı. Önce öğün ekranında özel yemek olarak ekleyin.')}</li>}
          </ul>
        )}
      </section>

      <section className="section">
        <NumberField
          name="cooked-weight"
          label={t('Pişmiş toplam ağırlık (isteğe bağlı)')}
          unit="g"
          value={yieldText}
          onChange={(v) => {
            setYieldText(v);
            touch();
          }}
          error={errors.yield}
          hint={items.length ? t('Boş bırakırsanız {0} g sayılır.', fmt0(raw)) : undefined}
        />
        <div className="field" style={{ marginTop: 16 }}>
          <label htmlFor="r-steps">{t('Yapılışı (isteğe bağlı)')}</label>
          <textarea
            id="r-steps"
            name="steps"
            maxLength={5000}
            rows={5}
            value={steps}
            placeholder={t('Her adımı ayrı satıra yazın…')}
            onChange={(e) => {
              setSteps(e.target.value);
              touch();
            }}
          />
        </div>
      </section>

      {preview && perServing && (
        <p className="panel num" style={{ marginTop: 18 }} role="status">
          <strong>{t('1 porsiyon ≈ {0} g: {1}', fmt0(recipeTotalGrams({ items, yieldGrams }) / servings), fmtKcal(perServing.kcal))}</strong>
          <br />
          {t('P {0}, K {1}, Y {2}', fmtG(perServing.protein), fmtG(perServing.carb), fmtG(perServing.fat))}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 16 }} disabled={saving}>
        {saving ? t('Kaydediliyor…') : t('Tarifi kaydet')}
      </button>

    </form>
      {/* Formun DIŞINDA: porsiyon sayfasının kendi formu var, iç içe form sayfayı yeniler */}
      <PortionSheet
        food={portion?.food ?? null}
        initial={portion?.initial}
        submitLabel={portion?.initial ? undefined : t('Tarife ekle')}
        onSubmit={(item) => {
          if (portion?.initial) {
            setItems((l) => l.map((x) => (x.uid === item.uid ? item : x)));
            touch();
          } else addItems([item]);
          setPortion(null);
          setQ('');
        }}
        onClose={() => setPortion(null)}
      />
      <TextAddSheet
        recipe
        open={listOpen}
        foods={pool}
        onClose={() => setListOpen(false)}
        onAdd={(list) => {
          // Tarifte "az, orta, bol" yoktur: miktarı yazılmamış malzeme sıradan kalem olur, listede düzeltilir
          addItems(list.map(({ guess: _, ...i }) => i));
          setListOpen(false);
        }}
      />
      {leaveSheet}
    </>
  );
}
