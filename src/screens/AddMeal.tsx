import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db, setSetting } from '../lib/db';
import { addMeal, deleteMeal, keepUsdaFood, savePlan, updateMeal } from '../lib/repo';
import { fits, foodFit, hasPrefs } from '../lib/foodFit';
import { daysBetween, isValidDateKey, isValidTimeKey, timeKey } from '../lib/dates';
import { fmt0, fmtDateLong, fmtG, fmtKcal } from '../lib/format';
import { asGuess, describePortion, itemNutrients, kcalRange, makeItem, mealNutrients, resizeGuess } from '../lib/portions';
import { searchFoods } from '../lib/search';
import { buildTemplateItems, DEFAULT_TIME, MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, mealTypeForTime } from '../lib/suggestions';
import { newId } from '../lib/ids';
import { PhotoError, photoBlob, resizePhoto } from '../lib/photos';
import { requestPersistence } from '../lib/storage';
import { navigate } from '../lib/router';
import { takePendingPhoto } from '../lib/pendingPhoto';
import { tapSquare, type Spot } from '../lib/visionCrop';
import { ALLERGEN_LABELS, QUICK_ADDONS } from '../data/catalog';
import { itemName } from '../data/foodNames';
import { typicalPortion } from '../data/typical';
import type { Food, Meal, MealItem, MealType, Photo, PortionGuess, Profile } from '../lib/types';
import { useAllFoods, useFavorites, useObjectUrl, useProfile, useSetting } from '../hooks/useData';
import { useToast } from '../components/Toast';
import { PortionSheet, foodFromItem } from '../components/PortionSheet';
import { CustomFoodSheet } from '../components/CustomFoodSheet';
import { BarcodeSheet } from '../components/BarcodeSheet';
import { ConfirmSheet } from '../components/Sheet';
import { FieldError } from '../components/Fields';
import { TextAddSheet } from '../components/TextAddSheet';
import { UsdaSearch } from '../components/UsdaSearch';
import { VisionSuggestions } from '../components/VisionSuggestions';
import type { Part } from '../lib/visionParts';
import {
  IconBarcode,
  IconCamera,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconEdit,
  IconImage,
  IconPlus,
  IconSearch,
  IconText,
  IconTrash,
} from '../components/Icons';

type PhotoState = { kind: 'existing' | 'new'; id?: string; blob: Blob; width: number; height: number } | null;

/** Miktarı bilinmeyen kalem için tek dokunuşluk seçenekler (`resizeGuess`) */
const SIZE_LABELS = { small: t('Az'), medium: t('Orta'), large: t('Bol') };

export function AddMealScreen({ today, query, mealId }: { today: string; query: URLSearchParams; mealId?: string }) {
  const foods = useAllFoods();
  const toast = useToast();
  const editing = !!mealId;
  /** plan=1: öğün günlüğe değil haftalık plana yazılır; planid varsa o kayıt düzenlenir */
  const planMode = !editing && query.get('plan') === '1';
  const planId = planMode ? query.get('planid') : null;
  const profile = useProfile();
  const hideUnfit = useSetting('hideUnfit', false) ?? false;
  const visionEnabled = useSetting('visionEnabled', false);

  const [loaded, setLoaded] = useState(!editing && !planId);
  const [missing, setMissing] = useState(false);
  const [original, setOriginal] = useState<Meal>();
  const [date, setDate] = useState(() => {
    const d = query.get('tarih');
    return d && isValidDateKey(d) ? d : today;
  });
  const [type, setType] = useState<MealType>(() => {
    const t = query.get('ogun') as MealType | null;
    return t && MEAL_TYPE_ORDER.includes(t) ? t : mealTypeForTime(new Date());
  });
  const [time, setTime] = useState(() => (date === today ? timeKey(new Date()) : DEFAULT_TIME[type]));
  const [items, setItems] = useState<MealItem[]>([]);
  const [photo, setPhoto] = useState<PhotoState>(null);
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [q, setQ] = useState('');
  const [portion, setPortion] = useState<{ food: Food; initial?: MealItem } | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  /** Fotoğrafta dokunarak tanıma: açık mı, nereye dokunuldu */
  const [picking, setPicking] = useState(false);
  const [spot, setSpot] = useState<Spot>();
  const [found, setFound] = useState<{ blob: Blob; parts: Part[] }>();
  const favorites = useFavorites();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const prefilled = useRef(false);

  // Düzenleme: mevcut öğünü yükle
  useEffect(() => {
    if (!mealId) return;
    let alive = true;
    (async () => {
      const m = await db.meals.get(mealId);
      if (!alive) return;
      if (!m) {
        setMissing(true);
        setLoaded(true);
        return;
      }
      setOriginal(m);
      setDate(m.date);
      setType(m.type);
      setTime(m.time);
      setItems(m.items);
      setNote(m.note ?? '');
      setNoteOpen(!!m.note);
      if (m.photoId) {
        const p = await db.photos.get(m.photoId);
        if (p && alive) setPhoto({ kind: 'existing', id: p.id, blob: photoBlob(p), width: p.width, height: p.height });
      }
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [mealId]);

  // Plan düzenleme: planlanan öğünü yükle
  useEffect(() => {
    if (!planId) return;
    let alive = true;
    void db.plans.get(planId).then((p) => {
      if (!alive) return;
      if (p) {
        setDate(p.date);
        setType(p.type);
        setItems(p.items);
      } else setMissing(true);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [planId]);

  // Tarif ekranından gelindiyse porsiyon seçimini aç
  const wanted = query.get('yemek');
  useEffect(() => {
    if (!wanted || prefilled.current) return;
    const f = foods.byId.get(wanted);
    if (!f) return;
    prefilled.current = true;
    setPortion({ food: f });
  }, [wanted, foods.byId]);

  // Öneriden gelindiyse kalemleri doldur
  useEffect(() => {
    if (editing || prefilled.current) return;
    const tpl = query.get('oneri');
    if (!tpl) return;
    const scale = Number(query.get('olcek') ?? '1');
    const built = buildTemplateItems(tpl, scale, foods.byId);
    if (built) {
      prefilled.current = true;
      setItems(built);
      setDirty(true);
    }
  }, [editing, query, foods.byId]);

  // Kaydedilmemiş değişiklik varken sayfa kapanırsa uyar
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  /** Her yemeğin en son yenen miktarı, yeniden eskiye */
  const lastItems = useLiveQuery(async () => {
    const meals = await db.meals.toArray();
    meals.sort((a, b) => b.updatedAt - a.updatedAt);
    const out = new Map<string, MealItem>();
    for (const m of meals) for (const it of m.items) if (!out.has(it.foodId)) out.set(it.foodId, it);
    return out;
  }, []);
  const recentFoods = useMemo(() => [...(lastItems?.keys() ?? [])].slice(0, 8), [lastItems]);

  const pool = useMemo(() => (hideUnfit ? foods.list.filter((f) => fits(foodFit(f, profile))) : foods.list), [hideUnfit, foods.list, profile]);
  const results = useMemo(() => searchFoods(q, pool, 25), [q, pool]);
  const hiddenCount = useMemo(() => (hideUnfit && q.trim() ? searchFoods(q, foods.list, 200).length - searchFoods(q, pool, 200).length : 0), [hideUnfit, q, foods.list, pool]);
  const totals = useMemo(() => mealNutrients({ items }), [items]);
  const range = useMemo(() => kcalRange(items), [items]);
  const photoUrl = useObjectUrl(photo?.blob);
  const parts = !picking && found && found.blob === photo?.blob ? found.parts : [];
  const isPicked = (p: Part) => items.some((x) => x.foodId === p.id || p.twins?.includes(x.foodId) || p.choices?.includes(x.foodId));

  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setDirty(true);
    setFormError(undefined);
  };

  function backTarget() {
    if (planMode) return '/plan';
    return date === today ? '/' : `/gun/${date}`;
  }

  function leave() {
    if (dirty) setConfirmLeave(true);
    else navigate(original ? (original.date === today ? '/' : `/gun/${original.date}`) : backTarget());
  }

  function openFood(food: Food) {
    setPortion({ food });
  }

  function upsertItem(item: MealItem) {
    if (portion) void keepUsdaFood(portion.food);
    setItems((list) => {
      const i = list.findIndex((x) => x.uid === item.uid);
      if (i >= 0) {
        const next = [...list];
        next[i] = item;
        return next;
      }
      return [...list, item];
    });
    setDirty(true);
    setFormError(undefined);
    const wasEdit = !!portion?.initial;
    setPortion(null);
    if (!wasEdit) {
      setQ('');
      toast.show(t('{0} eklendi.', item.name));
    }
  }

  function removeItem(uid: string) {
    const removed = items.find((x) => x.uid === uid);
    const idx = items.findIndex((x) => x.uid === uid);
    setItems((l) => l.filter((x) => x.uid !== uid));
    setDirty(true);
    if (removed) {
      toast.show(t('{0} çıkarıldı.', removed.name), {
        actionLabel: t('Geri al'),
        onAction: () =>
          setItems((l) => {
            const next = [...l];
            next.splice(Math.min(idx, next.length), 0, removed);
            return next;
          }),
      });
    }
  }

  /** Fotoğraf önerisi: dokununca tipik porsiyonla ekler, yeniden dokununca çıkarır. */
  function toggleSuggested(food: Food) {
    const existing = items.filter((i) => i.foodId === food.id);
    if (existing.length) {
      const before = items;
      setItems((l) => l.filter((i) => i.foodId !== food.id));
      toast.show(t('{0} çıkarıldı.', food.name), { actionLabel: t('Geri al'), onAction: () => setItems(before) });
    } else {
      const p = typicalPortion(food);
      setItems((l) => [...l, asGuess(makeItem(food, p.measure, p.quantity))]);
    }
    setDirty(true);
    setFormError(undefined);
  }

  /** Tabaktaki miktarı tek dokunuşla düzeltir */
  function resize(uid: string, guess: PortionGuess) {
    setItems((l) => l.map((i) => (i.uid === uid ? resizeGuess(i, guess) : i)));
    setDirty(true);
  }

  /** Favori ya da son yenen: en son yediği miktarla ekler; hiç yenmediyse tipik porsiyonla (tahmin diye işaretli) */
  function addAgain(food: Food) {
    const last = lastItems?.get(food.id);
    const p = typicalPortion(food);
    const base = last ?? asGuess(makeItem(food, p.measure, p.quantity));
    const item: MealItem = { ...base, uid: newId(), name: food.name, per100: { ...food.per100 }, ...(food.micros ? { micros: food.micros } : {}) };
    setItems((l) => [...l, item]);
    setDirty(true);
    setFormError(undefined);
    toast.show(t('{0} eklendi ({1}).', food.name, describePortion(item)), { actionLabel: t('Geri al'), onAction: () => setItems((l) => l.filter((x) => x.uid !== item.uid)) });
  }

  function addQuick(foodId: string, measureIndex: number, quantity: number) {
    const f = foods.byId.get(foodId);
    if (!f) return;
    const item = makeItem(f, measureIndex, quantity);
    setItems((l) => [...l, item]);
    setDirty(true);
    setFormError(undefined);
    toast.show(t('{0} eklendi ({1}).', f.name, describePortion(item)));
  }

  // Bugün ekranındaki kamera düğmesiyle gelindiyse fotoğraf hazırdır
  useEffect(() => {
    const file = takePendingPhoto();
    if (file) void loadPhoto(file);
  }, []);

  function onPickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void loadPhoto(file);
  }

  async function loadPhoto(file: File) {
    setPhotoBusy(true);
    try {
      const r = await resizePhoto(file);
      setPhoto({ kind: 'new', ...r });
      setPicking(false);
      setSpot(undefined);
      setDirty(true);
      setFormError(undefined);
    } catch (err) {
      toast.show(err instanceof PhotoError ? err.message : t('Fotoğraf eklenemedi. Başka bir fotoğraf deneyin.'));
    } finally {
      setPhotoBusy(false);
    }
  }

  function togglePicking(on: boolean) {
    setPicking(on);
    setSpot(undefined);
  }

  function pickSpot(e: React.MouseEvent<HTMLButtonElement>) {
    // Klavyeyle basılınca yer bilgisi gelmez: ortası incelenir
    const r = e.currentTarget.getBoundingClientRect();
    setSpot(e.detail === 0 ? { x: 0.5, y: 0.5 } : { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
  }

  function addParsed(list: MealItem[]) {
    setItems((l) => [...l, ...list]);
    setTextOpen(false);
    setDirty(true);
    setFormError(undefined);
    toast.show(t('{0} yemek eklendi.', list.length));
  }

  async function save() {
    if (planMode) {
      if (!items.length) {
        setFormError(t('Plana yazmak için en az bir yemek seçin.'));
        document.getElementById('food-search')?.focus();
        return;
      }
      setSaving(true);
      try {
        await savePlan({ date, type, items }, planId ?? undefined);
        setDirty(false);
        toast.show(t('Plana eklendi.'));
        navigate(date >= today && daysBetween(today, date) >= 7 ? `/plan?bas=${date}` : '/plan', { replace: true });
      } catch {
        toast.show(t('Plan kaydedilemedi. Tekrar deneyin.'));
      } finally {
        setSaving(false);
      }
      return;
    }
    if (items.length === 0 && !photo) {
      setFormError(t('Kaydetmek için en az bir yemek seçin ya da fotoğraf ekleyin.'));
      document.getElementById('food-search')?.focus();
      return;
    }
    if (!isValidDateKey(date) || !isValidTimeKey(time)) {
      setFormError(t('Tarih ve saati kontrol edin.'));
      return;
    }
    setSaving(true);
    try {
      let photoId: string | undefined;
      if (photo?.kind === 'existing') photoId = photo.id;
      if (photo?.kind === 'new') {
        const p: Photo = { id: newId(), data: await photo.blob.arrayBuffer(), mime: 'image/jpeg', width: photo.width, height: photo.height, createdAt: Date.now() };
        await db.photos.add(p);
        photoId = p.id;
      }
      const input = { date, time, type, items, photoId, note: note.trim() || undefined };
      if (mealId) await updateMeal(mealId, input);
      else await addMeal(input);
      void requestPersistence();
      setDirty(false);
      toast.show(mealId ? t('Öğün güncellendi.') : t('Öğün kaydedildi.'));
      navigate(backTarget(), { replace: true });
    } catch {
      toast.show(t('Öğün kaydedilemedi. Cihaz depolaması dolu olabilir; tekrar deneyin.'));
    } finally {
      setSaving(false);
    }
  }

  async function doDelete() {
    if (!mealId) return;
    const photoRow = original?.photoId ? await db.photos.get(original.photoId) : undefined;
    const old = await deleteMeal(mealId);
    setConfirmDelete(false);
    setDirty(false);
    navigate(backTarget(), { replace: true });
    toast.show(t('Öğün silindi.'), {
      actionLabel: t('Geri al'),
      onAction: async () => {
        if (photoRow) await db.photos.put(photoRow);
        if (old) await db.meals.put(old);
      },
    });
  }

  if (!loaded) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;
  if (missing)
    return (
      <div className="empty">
        <strong>{t('Bu öğün bulunamadı.')}</strong>
        <span>{t('Silinmiş olabilir.')}</span>
        <a className="btn btn-secondary" href="#/">{t('Bugüne dön')}</a>
      </div>
    );

  const showSearchResults = q.trim().length > 0;

  // Öğün, tarih ve saat çoğunlukla doğru gelir: tek satırda özetlenir, dokununca açılır
  const whenSection = (
    <details className="when" open={planMode && !planId}>
      <summary>
        <span>
          <strong>{MEAL_TYPE_LABELS[type]}</strong>, {date === today ? t('bugün') : fmtDateLong(date, date.slice(0, 4) !== today.slice(0, 4))}
          {!planMode && ` ${time}`}
        </span>
        <span className="act">{t('Değiştir')}</span>
      </summary>
      <fieldset>
        <legend className="visually-hidden">{t('Öğün')}</legend>
        <div className="segmented">
          {MEAL_TYPE_ORDER.map((t) => (
            <label key={t}>
              <input type="radio" name="meal-type" value={t} checked={type === t} onChange={() => change(setType)(t)} />
              {MEAL_TYPE_LABELS[t]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid-2" style={{ marginTop: 14 }}>
        <div className="field">
          <label htmlFor="meal-date">{t('Tarih')}</label>
          <input id="meal-date" name="date" type="date" value={date} max="2100-12-31" onChange={(e) => e.target.value && change(setDate)(e.target.value)} />
        </div>
        {!planMode && (
          <div className="field">
            <label htmlFor="meal-time">{t('Saat')}</label>
            <input id="meal-time" name="time" type="time" value={time} onChange={(e) => e.target.value && change(setTime)(e.target.value)} />
          </div>
        )}
      </div>
    </details>
  );
  const photoSection = photo && photoUrl && (
      <section className="photo-section" aria-labelledby="photo-h">
        <h2 id="photo-h" className="visually-hidden">{t('Fotoğraf')}</h2>
        <div className={picking || parts.length ? 'photo-preview whole' : 'photo-preview'}>
            <img src={photoUrl} alt={t('Öğün fotoğrafı önizlemesi')} width={photo.width} height={photo.height} />
            {/* Yerler aşağıdaki listede aynı numarayla yazılıdır */}
            {parts.length > 0 && (
              <svg className="part-lines" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
                {parts.map((p, i) => p.outline && <path key={i} className={isPicked(p) ? 'on' : undefined} d={p.outline} />)}
              </svg>
            )}
            {parts.map((p, i) => (
              <span key={i} className={isPicked(p) ? 'part-pin on' : 'part-pin'} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} aria-hidden="true">{i + 1}</span>
            ))}
            {picking && (
              <button type="button" className="spot-layer" aria-label={t('Fotoğraf: tanınacak yiyeceğe dokunun')} onClick={pickSpot}>
                {spot && <SpotFrame photo={photo} spot={spot} />}
              </button>
            )}
            <button
              type="button"
              className="icon-btn remove"
              aria-label={t('Fotoğrafı kaldır')}
              onClick={() => {
                setPhoto(null);
                setDirty(true);
              }}
            >
              <IconClose />
            </button>
          </div>
        {visionEnabled && <VisionSuggestions blob={photo.blob} foods={foods.byId} selected={new Set(items.map((i) => i.foodId))} spot={spot} picking={picking} onPicking={togglePicking} onToggle={toggleSuggested} onParts={(blob, parts) => setFound({ blob, parts })} />}
        {!visionEnabled && items.length === 0 && (
          <p className="hint" style={{ marginTop: 8 }}>{t('Kalori, fotoğraftaki yemeği aşağıdan seçince hesaplanır.')}</p>
        )}
      </section>
  );

  const itemsSection = items.length > 0 && (
      <section className="section selected-items" aria-labelledby="sel-h">
        <div className="section-head">
          <h2 id="sel-h">{t('Bu öğünde')}</h2>
          <span className="meta">{t('{0} kalem', items.length)}</span>
        </div>
          <ul className="list">
            {items.map((it) => {
              const n = itemNutrients(it);
              return (
                <li key={it.uid}>
                  <div className="list-row">
                    <button
                      type="button"
                      className="list-row"
                      style={{ padding: 0, minHeight: 48 }}
                      onClick={() => setPortion({ food: foods.byId.get(it.foodId) ?? foodFromItem(it), initial: it })}
                      aria-label={t('{0}, {1}, {2} kilokalori. Porsiyonu düzenle', itemName(it), describePortion(it), fmt0(n.kcal))}
                    >
                      <span className="grow">
                        <span className="title" style={{ display: 'block' }}>
                          {itemName(it)}
                        </span>
                        <span className="sub">
                          {it.guess ? t('yaklaşık {0}', describePortion(it)) : describePortion(it)}
                        </span>
                      </span>
                      <span className="end">{fmtKcal(n.kcal)}</span>
                      <IconEdit className="chev" />
                    </button>
                    <button type="button" className="icon-btn" aria-label={t('{0} kalemini çıkar', itemName(it))} onClick={() => removeItem(it.uid)}>
                      <IconTrash />
                    </button>
                  </div>
                  {it.guess && (
                    <div className="sizes" role="group" aria-label={t('{0}: tabaktaki miktar', itemName(it))}>
                      {(['small', 'medium', 'large'] as const).map((g) => (
                        <button key={g} type="button" className="chip" aria-pressed={it.guess === g} onClick={() => resize(it.uid, g)}>
                          {SIZE_LABELS[g]}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

        <div className="addons" role="group" aria-label={t('Yağ, sos ve yan ürün ekle')}>
          {QUICK_ADDONS.map((a) => {
            const f = foods.byId.get(a.foodId);
            if (!f) return null;
            return (
              <button key={a.foodId} type="button" className="chip" onClick={() => addQuick(a.foodId, a.measureIndex, a.quantity)}>
                <IconPlus />
                {f.name.replace(/ \(.*\)$/, '')}
              </button>
            );
          })}
        </div>
      </section>
  );

  return (
    <>
      <header className="screen-head">
        <button type="button" className="back-link" onClick={leave}>
          <IconChevronLeft width={22} height={22} />{t('Geri')}</button>
        <h1>{editing ? t('Öğünü düzenle') : planMode ? (planId ? t('Planı düzenle') : t('Plana öğün ekle')) : t('Öğün ekle')}</h1>
      </header>

      {whenSection}
      {photoBusy && <p className="muted" role="status">{t('Fotoğraf küçültülüyor…')}</p>}
      {photoSection}
      {photo && itemsSection}

      {/* Yemek arama */}
      <section className={photo ? 'section' : 'food-section'} aria-labelledby="food-h">
        <h2 id="food-h" className="visually-hidden">{t('Yemekler')}</h2>
        <div className="field">
          <label htmlFor="food-search" className="visually-hidden">{t('Yemek ara')}</label>
          <div className="input-unit">
            <input
              id="food-search"
              name="food-search"
              type="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              placeholder={t('Yemek ara: mercimek, pilav…')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-controls="food-results"
            />
            <span className="unit" aria-hidden="true">
              <IconSearch width={20} height={20} />
            </span>
          </div>
        </div>


        <div id="food-results" aria-live="polite">
          {!showSearchResults && <FoodChips title={t('Favorileriniz')} ids={favorites} foods={foods.byId} onPick={addAgain} />}
          {showSearchResults ? (
            results.length > 0 ? (
              <ul className="list search-results" aria-label={t('Arama sonuçları')}>
                {results.map((f) => (
                  <li key={f.id}>
                    <FoodRow food={f} profile={profile} onPick={openFood} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty" style={{ marginTop: 10 }}>
                <strong>{t('“{0}” katalogda yok.', q.trim())}</strong>
                <span>{t('Değerlerini biliyorsanız kendi yemeğiniz olarak ekleyin; bir dahaki sefere aramada çıkar.')}</span>
                <button type="button" className="btn btn-secondary" onClick={() => setCustomOpen(true)}>
                  <IconPlus />{' '}{t('Özel yemek ekle')}</button>
              </div>
            )
          ) : (
            <FoodChips title={t('Son kullandıklarınız')} ids={recentFoods.filter((id) => !favorites.includes(id))} foods={foods.byId} onPick={addAgain} />
          )}
        </div>

        {!showSearchResults && (
          <div className="entry-ways">
            {!planMode && !photo && (
              <>
                <label className="way file-btn">
                  <IconCamera />
                  <span>{t('Fotoğraf')}</span>
                  <input type="file" name="photo-camera" accept="image/*" capture="environment" onChange={onPickPhoto} aria-label={t('Kamerayla fotoğraf çek')} />
                </label>
                <label className="way file-btn">
                  <IconImage />
                  <span>{t('Galeri')}</span>
                  <input type="file" name="photo-gallery" accept="image/*" onChange={onPickPhoto} aria-label={t('Galeriden fotoğraf seç')} />
                </label>
              </>
            )}
            <button type="button" className="way" onClick={() => setBarcodeOpen(true)}>
              <IconBarcode />
              <span>{t('Barkod')}</span>
            </button>
            <button type="button" className="way" onClick={() => setTextOpen(true)}>
              <IconText />
              <span>{t('Yaz, söyle')}</span>
            </button>
          </div>
        )}

        {showSearchResults && <UsdaSearch query={q} render={(f) => <FoodRow food={f} profile={profile} onPick={openFood} />} hide={(f) => foods.byId.has(f.id) || (hideUnfit && !fits(foodFit(f, profile)))} />}

        {showSearchResults && hasPrefs(profile) && (
          <label className="choice" style={{ marginTop: 10 }}>
            <input type="checkbox" name="hide-unfit" checked={hideUnfit} onChange={(e) => void setSetting('hideUnfit', e.target.checked)} />
            <span className="text">
              <strong>{t('Tercihlerime uymayanları gizle')}</strong>
              <span>{hiddenCount > 0 ? t('{0} sonuç gizlendi', hiddenCount) : t('Alerjen bilgisi olmayan yemekler gizlenmez, işaretlenir')}</span>
            </span>
          </label>
        )}

        {showSearchResults && results.length > 0 && (
          <p style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-quiet" onClick={() => setCustomOpen(true)}>
              <IconPlus />{' '}{t('Aradığınız yok mu? Özel yemek ekleyin')}</button>
          </p>
        )}
      </section>

      {!photo && itemsSection}

      {!planMode && (
        <details className="note-row" open={noteOpen} onToggle={(e) => setNoteOpen(e.currentTarget.open)}>
          <summary>
            <IconEdit /> {t('Not ekle')}
          </summary>
          <label htmlFor="meal-note" className="visually-hidden">{t('Not')}</label>
          <textarea id="meal-note" name="meal-note" maxLength={2000} autoComplete="off" value={note} placeholder={t('ör. Dışarıda yedim, yağı fazlaydı…')} onChange={(e) => change(setNote)(e.target.value)} />
        </details>
      )}

      {editing && (
        <section className="section">
          <button type="button" className="btn btn-danger-quiet btn-block" onClick={() => setConfirmDelete(true)}>
            <IconTrash />{' '}{t('Öğünü sil')}</button>
        </section>
      )}

      <div className="savebar">
        <div className="savebar-inner">
          <div className="totals" aria-live="polite">
            <strong>{fmtKcal(totals.kcal)}</strong>
            {range ? (
              <span className="range">{t('tahmini, {0}–{1} arası olabilir', fmt0(range[0]), fmt0(range[1]))}</span>
            ) : (
              <span>{t('P {0}, K {1}, Y {2}', fmtG(totals.protein), fmtG(totals.carb), fmtG(totals.fat))}</span>
            )}
          </div>
          <button type="button" className={`btn btn-big ${items.length || photo ? 'btn-primary' : 'btn-secondary'}`} onClick={save} disabled={saving || photoBusy}>
            {saving ? t('Kaydediliyor…') : editing ? t('Öğünü güncelle') : planMode ? t('Plana kaydet') : t('Öğünü kaydet')}
          </button>
        </div>
        {formError && (
          <div className="savebar-inner" style={{ marginTop: 6 }}>
            <FieldError id="save-err">{formError}</FieldError>
          </div>
        )}
      </div>

      <TextAddSheet open={textOpen} foods={foods.list} onClose={() => setTextOpen(false)} onAdd={addParsed} />

      <PortionSheet food={portion?.food ?? null} initial={portion?.initial} onSubmit={upsertItem} onClose={() => setPortion(null)} />

      <CustomFoodSheet
        open={customOpen}
        initialName={q.trim()}
        onClose={() => setCustomOpen(false)}
        onSaved={(f) => {
          setCustomOpen(false);
          toast.show(t('{0} kendi yemekleriniz arasına eklendi.', f.name));
          setPortion({ food: f });
        }}
      />

      <BarcodeSheet
        open={barcodeOpen}
        onClose={() => setBarcodeOpen(false)}
        onFood={(f) => {
          setBarcodeOpen(false);
          setPortion({ food: f });
        }}
        onCustom={() => {
          setBarcodeOpen(false);
          setCustomOpen(true);
        }}
      />

      <ConfirmSheet
        open={confirmLeave}
        title={t('Kaydetmeden çıkılsın mı?')}
        confirmLabel={t('Kaydetmeden çık')}
        danger
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => {
          setDirty(false);
          setConfirmLeave(false);
          navigate(original ? (original.date === today ? '/' : `/gun/${original.date}`) : backTarget());
        }}
      >
        <p>{t('Bu öğünde yaptığınız değişiklikler kaybolacak.')}</p>
      </ConfirmSheet>

      <ConfirmSheet
        open={confirmDelete}
        title={t('Öğün silinsin mi?')}
        confirmLabel={t('Öğünü sil')}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
      >
        <p>{t('Bu öğün ve fotoğrafı silinir; günün toplamları yeniden hesaplanır. Hemen ardından “Geri al” ile geri getirebilirsiniz.')}</p>
      </ConfirmSheet>
    </>
  );
}

function FoodChips({ title, ids, foods, onPick }: { title: string; ids: string[]; foods: Map<string, Food>; onPick: (f: Food) => void }) {
  const list = ids.map((id) => foods.get(id)).filter((f): f is Food => !!f);
  if (list.length === 0) return null;
  return (
    <div style={{ marginTop: 14 }}>
      <h3 style={{ marginBottom: 8 }}>{title}</h3>
      <div className="chips">
        {list.map((f) => (
          <button key={f.id} type="button" className="chip" onClick={() => onPick(f)}>
            <IconPlus />
            {f.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Dokunulan yerde incelenen kare */
function SpotFrame({ photo, spot }: { photo: { width: number; height: number }; spot: Spot }) {
  const { x, y, size } = tapSquare(photo.width, photo.height, spot);
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return <span className="spot" style={{ left: pct(x, photo.width), top: pct(y, photo.height), width: pct(size, photo.width), height: pct(size, photo.height) }} />;
}

function FoodRow({ food, profile, onPick }: { food: Food; profile: Profile | null | undefined; onPick: (f: Food) => void }) {
  const fit = foodFit(food, profile);
  const m = food.measures[0];
  const kcal = m ? itemNutrients(makeItem(food, 0, 1)).kcal : food.per100.kcal;
  return (
    <button type="button" className="list-row" onClick={() => onPick(food)}>
      <span className="grow">
        <span className="title" style={{ display: 'block' }}>
          {food.name}
          {food.source === 'ozel' && <span className="pill" style={{ marginLeft: 8 }}>{food.recipe ? t('Tarifiniz') : t('Sizin')}</span>}
        </span>
        <span className="sub">
          {food.brand ? `${food.brand}, ` : ''}
          {m ? `1 ${m.label} (${fmt0(m.grams)} g)` : '100 g'}
          {food.source === 'usda' ? ', USDA' : food.source === 'off' ? ', Open Food Facts' : ''}
        </span>
        {!fits(fit) && (
          <span className="sub warn-text" style={{ display: 'block' }}>
            {fit.conflicts.length > 0 ? t('İçerir: {0}', fit.conflicts.map((a) => ALLERGEN_LABELS[a]).join(', ')) : fit.diet}
          </span>
        )}
        {fit.unknown && <span className="sub" style={{ display: 'block' }}>{fit.unknown}</span>}
      </span>
      <span className="end">{fmtKcal(kcal)}</span>
      <IconChevronRight className="chev" />
    </button>
  );
}
