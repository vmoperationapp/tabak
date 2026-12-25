import { lang, t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { lazy, Suspense, useMemo, useState } from 'react';
import { ALLERGEN_LABELS } from '../data/catalog';
import { INGREDIENT_BY_ID } from '../data/ingredients';
import { RECIPE_BY_FOOD, RECIPES, type Recipe } from '../data/recipes';
import { db } from '../lib/db';
import { fits, foodFit } from '../lib/foodFit';
import { fmt0, fmt1, fmtG, fmtKcal } from '../lib/format';
import { sumMicros } from '../lib/micros';
import { shoppingFromItems, shoppingName } from '../lib/plan';
import { dayNutrients, describePortion, itemNutrients, makeItem } from '../lib/portions';
import { rankRecipes, recipeTotalGrams, servingGrams } from '../lib/recipes';
import { addShopping, deleteCustomFood, mealsForDate } from '../lib/repo';
import { href, navigate } from '../lib/router';
import { normalizeTr } from '../lib/search';
import type { Food, Profile } from '../lib/types';
import { useAllFoods, useCustomFoods, useProfile, useTargets } from '../hooks/useData';
import { BackHead } from '../components/BackHead';
import { Stepper } from '../components/Fields';
import { MicroTable } from '../components/MicroTable';
import { ConfirmSheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { IconBasket, IconBook, IconCalendar, IconChevronRight, IconEdit, IconInfo, IconPlus, IconTrash } from '../components/Icons';

const RecipeForm = lazy(() => import('./RecipeForm').then((m) => ({ default: m.RecipeForm })));

export function RecipesScreen({ today, id, action }: { today: string; id?: string; action?: string }) {
  const foods = useAllFoods();
  const ready = useFoodsReady();
  if (!ready) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;

  if (id === 'yeni' || action === 'duzenle') {
    return (
      <Suspense fallback={<p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>}>
        <RecipeForm key={id} source={id === 'yeni' ? undefined : foods.byId.get(id!)} />
      </Suspense>
    );
  }
  if (id) {
    const food = foods.byId.get(id);
    const library = RECIPE_BY_FOOD.get(id);
    if (!food || (!food.recipe && !library))
      return (
        <>
          <BackHead to="/tarif" toLabel={t('Tarifler')} title={t('Tarif bulunamadı')} />
          <p>{t('Silinmiş olabilir.')}</p>
        </>
      );
    return <RecipeDetail food={food} library={food.recipe ? undefined : library} foods={foods.byId} today={today} />;
  }
  return <RecipeList today={today} foods={foods.byId} />;
}

/** Kişisel tarifler yüklenmeden "bulunamadı" gösterme */
function useFoodsReady(): boolean {
  return useLiveQuery(async () => (await db.foods.count()) >= 0, []) ?? false;
}

const TOP = 3;

function RecipeList({ today, foods }: { today: string; foods: Map<string, Food> }) {
  const profile = useProfile();
  const targets = useTargets(profile);
  const mine = useCustomFoods().filter((f) => f.recipe);
  const meals = useLiveQuery(() => mealsForDate(today), [today]);
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);

  const ranked = useMemo(
    () =>
      rankRecipes({
        entries: RECIPES.flatMap((r) => {
          const food = foods.get(r.foodId);
          return food ? [{ food, names: r.ingredients.map(([i]) => INGREDIENT_BY_ID.get(i)!).flatMap((x) => [x.name, x.nameEn]) }] : [];
        }),
        pantry: profile?.pantry ?? [],
        seed: today,
        remaining: targets?.targets && meals ? targets.targets.kcal - dayNutrients(meals).kcal : undefined,
      }),
    [foods, profile, targets, meals, today],
  );

  if (profile === undefined || meals === undefined) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;

  const suitable = ranked.filter((r) => fits(foodFit(r.food, profile)));
  const hidden = ranked.length - suitable.length;
  const nq = normalizeTr(q);
  const match = (f: Food) => !nq || [f.name, f.nameEn ?? '', ...(f.aliases ?? [])].some((n) => normalizeTr(n).includes(nq));
  const shown = (all ? ranked : suitable).filter((r) => match(r.food)).sort((a, b) => a.food.name.localeCompare(b.food.name, lang));
  const picks = suitable.slice(0, TOP);

  return (
    <>
      <BackHead to="/" toLabel={t('Bugün')} title={t('Tarifler')} />
      <a className="btn btn-primary btn-block" href={href('/tarif/yeni')}>
        <IconPlus /> {t('Kendi tarifini ekle')}
      </a>

      <div className="field" style={{ marginTop: 16 }}>
        <label htmlFor="recipe-search">{t('Tarif ara')}</label>
        <input id="recipe-search" name="recipe-search" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ör. çorba, köfte…')} />
      </div>

      {mine.some(match) && (
        <section className="section" aria-labelledby="mine-h">
          <h2 id="mine-h" style={{ marginBottom: 10 }}>{t('Tariflerim')}</h2>
          <ul className="list">
            {mine.filter(match).map((f) => (
              <RecipeRow key={f.id} food={f} />
            ))}
          </ul>
        </section>
      )}

      {!nq && picks.length > 0 && (
        <section className="section" aria-labelledby="picks-h">
          <h2 id="picks-h">{t('Size uygun görünenler')}</h2>
          <p className="muted" style={{ margin: '4px 0 10px' }}>
            {profile?.pantry.length ? t('Evdeki malzemeleriniz ve bugünkü enerjiniz dikkate alındı.') : t('Evdeki malzemelerinizi eklerseniz öneriler onlara göre sıralanır.')}{' '}
            <a href={href('/ayarlar/tercihler')}>{t('Tercihler')}</a>
          </p>
          <ul className="list">
            {picks.map((r) => (
              <RecipeRow key={r.food.id} food={r.food} library={RECIPE_BY_FOOD.get(r.food.id)} pantry={r.pantryMatches} />
            ))}
          </ul>
        </section>
      )}

      <section className="section" aria-labelledby="lib-h">
        <h2 id="lib-h" style={{ marginBottom: 10 }}>{t('Ev yemekleri')}</h2>
        {shown.length === 0 ? (
          <div className="empty">{t('Bu aramaya uyan tarif yok.')}</div>
        ) : (
          <ul className="list">
            {[...shown]
              .sort((a, b) => a.food.name.localeCompare(b.food.name, 'tr'))
              .map((r) => (
                <RecipeRow key={r.food.id} food={r.food} library={RECIPE_BY_FOOD.get(r.food.id)} pantry={r.pantryMatches} profile={profile} />
              ))}
          </ul>
        )}
        {hidden > 0 && (
          <label className="choice" style={{ marginTop: 12 }}>
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            <span className="text">
              <strong>{t('Tercihlerime uymayanları da göster')}</strong>
              <span>{t('{0} tarif gizlendi', hidden)}</span>
            </span>
          </label>
        )}
      </section>
    </>
  );
}

function RecipeRow({ food, library, pantry = [], profile }: { food: Food; library?: Recipe; pantry?: string[]; profile?: Profile | null }) {
  const fit = profile ? foodFit(food, profile) : null;
  const facts = [library ? t('{0} dk', library.minutes) : '', t('{0} porsiyon', fmt1(library?.servings ?? food.recipe?.servings ?? 1)), pantry.length ? t('Evde var: {0}', pantry.join(', ')) : ''].filter(Boolean);
  return (
    <li>
      <a className="list-row" href={href(`/tarif/${food.id}`)}>
        <span className="grow">
          <span className="title" style={{ display: 'block' }}>{food.name}</span>
          <span className="sub">{facts.join(', ')}</span>
          {fit && !fits(fit) && (
            <span className="sub warn-text" style={{ display: 'block' }}>
              {fit.conflicts.length ? t('İçerir: {0}', fit.conflicts.map((a) => ALLERGEN_LABELS[a]).join(', ')) : t('Et veya balık içerir')}
            </span>
          )}
        </span>
        <span className="end">{fmtKcal((food.per100.kcal * servingGrams(food, library)) / 100)}</span>
        <IconChevronRight className="chev" />
      </a>
    </li>
  );
}

function RecipeDetail({ food, library, foods, today }: { food: Food; library?: Recipe; foods: Map<string, Food>; today: string }) {
  const profile = useProfile();
  const toast = useToast();
  const own = food.recipe;
  const servings = library?.servings ?? own!.servings;
  const total = library?.yieldGrams ?? recipeTotalGrams(own!);
  const [n, setN] = useState(servings);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const k = n / servings;

  const portion = makeItem(food, 'gram', Math.round(total / servings));
  const nutrients = itemNutrients(portion);
  const micros = sumMicros([portion]);
  const fit = foodFit(food, profile);
  const steps = library ? library.steps[lang] : (own!.steps ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
  const whole = makeItem(food, 'gram', total * k);

  return (
    <>
      <BackHead to="/tarif" toLabel={t('Tarifler')} title={food.name} />
      <p className="muted">{[library ? t('Yaklaşık {0} dakika', library.minutes) : t('Sizin tarifiniz'), t('1 porsiyon ≈ {0} g', fmt0(total / servings))].join(', ')}</p>

      {(fit.conflicts.length > 0 || fit.notVegetarian || fit.unknown) && (
        <p className="note warn" style={{ marginTop: 12 }}>
          <IconInfo />
          <span>
            {fit.conflicts.length > 0
              ? t('Kaçındığınız alerjeni içerir: {0}', fit.conflicts.map((a) => ALLERGEN_LABELS[a]).join(', '))
              : fit.notVegetarian
                ? t('Et veya balık içerir')
                : t('Alerjen bilgisi eksik; malzemeleri kontrol edin.')}
          </span>
        </p>
      )}

      <dl className="nutri-facts" aria-label={t('1 porsiyonun değerleri')}>
        <div>
          <dt>{t('Enerji')}</dt>
          <dd>{fmt0(nutrients.kcal)}</dd>
        </div>
        <div>
          <dt>{t('Protein')}</dt>
          <dd>{fmtG(nutrients.protein)}</dd>
        </div>
        <div>
          <dt>{t('Karb.')}</dt>
          <dd>{fmtG(nutrients.carb)}</dd>
        </div>
        <div>
          <dt>{t('Yağ')}</dt>
          <dd>{fmtG(nutrients.fat)}</dd>
        </div>
      </dl>
      <p className="muted small" style={{ marginTop: 6 }}>{t('1 porsiyon için yaklaşık; enerji kcal cinsinden. Kullandığınız yağa ve malzemeye göre değişir.')}</p>

      <div className="stack" style={{ marginTop: 14 }}>
        <a className="btn btn-primary btn-block" href={href(`/ekle?tarih=${today}&yemek=${encodeURIComponent(food.id)}`)}>
          <IconPlus /> {t('Öğüne ekle')}
        </a>
        <a className="btn btn-secondary btn-block" href={href(`/ekle?plan=1&tarih=${today}&yemek=${encodeURIComponent(food.id)}`)}>
          <IconCalendar /> {t('Plana ekle')}
        </a>
      </div>

      <section className="section" aria-labelledby="ing-h">
        <h2 id="ing-h" style={{ marginBottom: 8 }}>{t('Malzemeler')}</h2>
        <Stepper label={t('Kaç porsiyon?')} value={n} onChange={setN} step={1} min={1} max={50} />
        <ul className="list" style={{ marginTop: 10 }}>
          {library
            ? library.ingredients.map(([i, g]) => (
                <li key={i} className="list-row">
                  <span className="grow">{shoppingName(i, i)}</span>
                  <span className="end num">{fmt0(g * k)} g</span>
                </li>
              ))
            : own!.items.map((i) => (
                <li key={i.uid} className="list-row">
                  <span className="grow">{i.name}</span>
                  <span className="end num">{k === 1 ? describePortion(i) : `${fmt0(i.grams * k)} g`}</span>
                </li>
              ))}
        </ul>
        <button
          type="button"
          className="btn btn-secondary btn-block"
          style={{ marginTop: 12 }}
          onClick={async () => {
            const lines = shoppingFromItems([whole], foods);
            await addShopping(lines);
            toast.show(t('{0} malzeme alışveriş listesine eklendi.', lines.length), { actionLabel: t('Listeyi aç'), onAction: () => navigate('/alisveris') });
          }}
        >
          <IconBasket /> {t('Malzemeleri alışveriş listesine ekle')}
        </button>
      </section>

      {steps.length > 0 && (
        <section className="section prose" aria-labelledby="steps-h">
          <h2 id="steps-h">{t('Yapılışı')}</h2>
          <ol>
            {steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </section>
      )}

      <details className="explain">
        <summary>{t('1 porsiyondaki lif, vitamin ve mineraller')}</summary>
        <MicroTable data={micros} profile={profile} caption={t('1 porsiyondaki lif, vitamin ve mineral')} />
      </details>

      <div className="stack" style={{ marginTop: 18 }}>
        <a className="btn btn-secondary btn-block" href={href(`/tarif/${food.id}/duzenle`)}>
          {own ? <IconEdit /> : <IconBook />} {own ? t('Tarifi düzenle') : t('Kendime göre değiştirip kaydet')}
        </a>
        {own && (
          <button type="button" className="btn btn-danger-quiet btn-block" onClick={() => setConfirmDelete(true)}>
            <IconTrash /> {t('Tarifi sil')}
          </button>
        )}
      </div>

      <ConfirmSheet
        open={confirmDelete}
        title={t('Tarif silinsin mi?')}
        confirmLabel={t('Tarifi sil')}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          await deleteCustomFood(food.id);
          toast.show(t('{0} silindi.', food.name));
          navigate('/tarif', { replace: true });
        }}
      >
        <p>{t('Bu tarifle daha önce kaydettiğiniz öğünler değişmez.')}</p>
      </ConfirmSheet>
    </>
  );
}
