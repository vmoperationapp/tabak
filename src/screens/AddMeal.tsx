import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../lib/db';
import { addMeal, deleteMeal, updateMeal } from '../lib/repo';
import { isValidDateKey, isValidTimeKey, timeKey } from '../lib/dates';
import { fmt0, fmtDateLong, fmtG, fmtKcal } from '../lib/format';
import { describePortion, itemNutrients, makeItem, mealNutrients } from '../lib/portions';
import { searchFoods } from '../lib/search';
import { buildTemplateItems, MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, mealTypeForTime } from '../lib/suggestions';
import { newId } from '../lib/ids';
import { PhotoError, photoBlob, resizePhoto } from '../lib/photos';
import { requestPersistence } from '../lib/storage';
import { navigate } from '../lib/router';
import { QUICK_ADDONS } from '../data/catalog';
import type { Food, Meal, MealItem, MealType, Photo } from '../lib/types';
import { useAllFoods, useObjectUrl, useSetting } from '../hooks/useData';
import { useToast } from '../components/Toast';
import { PortionSheet, foodFromItem } from '../components/PortionSheet';
import { CustomFoodSheet } from '../components/CustomFoodSheet';
import { ConfirmSheet } from '../components/Sheet';
import { FieldError } from '../components/Fields';
import { VisionSuggestions } from '../components/VisionSuggestions';
import {
  IconCamera,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconEdit,
  IconImage,
  IconPlus,
  IconSearch,
  IconTrash,
} from '../components/Icons';

const DEFAULT_TIME: Record<MealType, string> = { kahvalti: '08:30', ogle: '13:00', aksam: '19:00', ara: '16:00' };

type PhotoState = { kind: 'existing' | 'new'; id?: string; blob: Blob; width: number; height: number } | null;

export function AddMealScreen({ today, query, mealId }: { today: string; query: URLSearchParams; mealId?: string }) {
  const foods = useAllFoods();
  const toast = useToast();
  const editing = !!mealId;
  const visionEnabled = useSetting('visionEnabled', false);

  const [loaded, setLoaded] = useState(!editing);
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
  const [dirty, setDirty] = useState(false);
  const [q, setQ] = useState('');
  const [portion, setPortion] = useState<{ food: Food; initial?: MealItem } | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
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

  const recentFoods = useLiveQuery(async () => {
    const meals = await db.meals.toArray();
    meals.sort((a, b) => b.updatedAt - a.updatedAt);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const m of meals) {
      for (const it of m.items) {
        if (!seen.has(it.foodId)) {
          seen.add(it.foodId);
          out.push(it.foodId);
        }
        if (out.length >= 8) return out;
      }
    }
    return out;
  }, []);

  const results = useMemo(() => searchFoods(q, foods.list, 25), [q, foods.list]);
  const totals = useMemo(() => mealNutrients({ items }), [items]);
  const photoUrl = useObjectUrl(photo?.blob);

  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setDirty(true);
    setFormError(undefined);
  };

  function backTarget() {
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
      toast.show(`${item.name} eklendi.`);
    }
  }

  function removeItem(uid: string) {
    const removed = items.find((x) => x.uid === uid);
    const idx = items.findIndex((x) => x.uid === uid);
    setItems((l) => l.filter((x) => x.uid !== uid));
    setDirty(true);
    if (removed) {
      toast.show(`${removed.name} çıkarıldı.`, {
        actionLabel: 'Geri al',
        onAction: () =>
          setItems((l) => {
            const next = [...l];
            next.splice(Math.min(idx, next.length), 0, removed);
            return next;
          }),
      });
    }
  }

  function addQuick(foodId: string, measureIndex: number, quantity: number) {
    const f = foods.byId.get(foodId);
    if (!f) return;
    const item = makeItem(f, measureIndex, quantity);
    setItems((l) => [...l, item]);
    setDirty(true);
    setFormError(undefined);
    toast.show(`${f.name} eklendi (${describePortion(item)}).`);
  }

  async function onPickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      const r = await resizePhoto(file);
      setPhoto({ kind: 'new', ...r });
      setDirty(true);
      setFormError(undefined);
    } catch (err) {
      toast.show(err instanceof PhotoError ? err.message : 'Fotoğraf eklenemedi. Başka bir fotoğraf deneyin.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function save() {
    if (items.length === 0 && !photo) {
      setFormError('Kaydetmek için en az bir yemek seçin ya da fotoğraf ekleyin.');
      document.getElementById('food-search')?.focus();
      return;
    }
    if (!isValidDateKey(date) || !isValidTimeKey(time)) {
      setFormError('Tarih ve saati kontrol edin.');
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
      toast.show(mealId ? 'Öğün güncellendi.' : 'Öğün kaydedildi.');
      navigate(backTarget(), { replace: true });
    } catch {
      toast.show('Öğün kaydedilemedi. Cihaz depolaması dolu olabilir; tekrar deneyin.');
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
    toast.show('Öğün silindi.', {
      actionLabel: 'Geri al',
      onAction: async () => {
        if (photoRow) await db.photos.put(photoRow);
        if (old) await db.meals.put(old);
      },
    });
  }

  if (!loaded) return <p className="muted" aria-busy="true">Yükleniyor…</p>;
  if (missing)
    return (
      <div className="empty">
        <strong>Bu öğün bulunamadı.</strong>
        <span>Silinmiş olabilir.</span>
        <a className="btn btn-secondary" href="#/">
          Bugüne dön
        </a>
      </div>
    );

  const showSearchResults = q.trim().length > 0;

  return (
    <>
      <header className="screen-head">
        <button type="button" className="back-link" onClick={leave}>
          <IconChevronLeft width={22} height={22} />
          Geri
        </button>
        <h1>{editing ? 'Öğünü düzenle' : 'Öğün ekle'}</h1>
      </header>

      {/* Zaman */}
      <section aria-labelledby="when-h">
        <h2 id="when-h" className="visually-hidden">
          Öğün zamanı
        </h2>
        <fieldset style={{ marginTop: 0 }}>
          <legend>Öğün</legend>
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
            <label htmlFor="meal-date">Tarih</label>
            <input id="meal-date" name="date" type="date" value={date} max="2100-12-31" onChange={(e) => e.target.value && change(setDate)(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="meal-time">Saat</label>
            <input id="meal-time" name="time" type="time" value={time} onChange={(e) => e.target.value && change(setTime)(e.target.value)} />
          </div>
        </div>
        {date !== today && <p className="hint" style={{ marginTop: 6 }}>{fmtDateLong(date, true)} gününe kaydedilecek.</p>}
      </section>

      {/* Fotoğraf */}
      <section className="section" aria-labelledby="photo-h">
        <div className="section-head">
          <h2 id="photo-h">Fotoğraf</h2>
          <span className="meta">İsteğe bağlı, cihazda kalır</span>
        </div>
        {photo && photoUrl ? (
          <div className="photo-preview">
            <img src={photoUrl} alt="Öğün fotoğrafı önizlemesi" width={photo.width} height={photo.height} />
            <button
              type="button"
              className="icon-btn remove"
              aria-label="Fotoğrafı kaldır"
              onClick={() => {
                setPhoto(null);
                setDirty(true);
              }}
            >
              <IconClose />
            </button>
          </div>
        ) : (
          <div className="photo-pickers">
            <label className="btn btn-secondary file-btn">
              <IconCamera />
              Fotoğraf çek
              <input type="file" name="photo-camera" accept="image/*" capture="environment" onChange={onPickPhoto} aria-label="Kamerayla fotoğraf çek" />
            </label>
            <label className="btn btn-secondary file-btn">
              <IconImage />
              Galeriden seç
              <input type="file" name="photo-gallery" accept="image/*" onChange={onPickPhoto} aria-label="Galeriden fotoğraf seç" />
            </label>
          </div>
        )}
        {photoBusy && (
          <p className="muted small" role="status" style={{ marginTop: 6 }}>
            Fotoğraf küçültülüyor…
          </p>
        )}
        {photo && visionEnabled && <VisionSuggestions blob={photo.blob} foods={foods.byId} onPick={openFood} />}
        {photo && items.length === 0 && (
          <p className="hint" style={{ marginTop: 8 }}>
            Fotoğraftaki yemeği aşağıdan arayıp porsiyonunu seçin; kalori ancak yemek seçilince hesaplanır.
          </p>
        )}
      </section>

      {/* Yemek arama */}
      <section className="section" aria-labelledby="food-h">
        <div className="section-head">
          <h2 id="food-h">Yemekler</h2>
        </div>
        <div className="field">
          <label htmlFor="food-search">Yemek ara</label>
          <div className="input-unit">
            <input
              id="food-search"
              name="food-search"
              type="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              placeholder="ör. mercimek, pilav, ayran…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-describedby="food-search-hint"
              aria-controls="food-results"
            />
            <span className="unit" aria-hidden="true">
              <IconSearch width={20} height={20} />
            </span>
          </div>
          <p className="hint" id="food-search-hint">
            Türkçe karakter olmadan da yazabilirsiniz.
          </p>
        </div>

        <div id="food-results" aria-live="polite">
          {showSearchResults ? (
            results.length > 0 ? (
              <ul className="list search-results" aria-label="Arama sonuçları">
                {results.map((f) => (
                  <li key={f.id}>
                    <FoodRow food={f} onPick={openFood} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty" style={{ marginTop: 10 }}>
                <strong>“{q.trim()}” katalogda yok.</strong>
                <span>Değerlerini biliyorsanız kendi yemeğiniz olarak ekleyin; bir dahaki sefere aramada çıkar.</span>
                <button type="button" className="btn btn-secondary" onClick={() => setCustomOpen(true)}>
                  <IconPlus /> Özel yemek ekle
                </button>
              </div>
            )
          ) : (
            recentFoods &&
            recentFoods.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <h3 style={{ marginBottom: 8 }}>Son kullandıklarınız</h3>
                <div className="chips">
                  {recentFoods
                    .map((id) => foods.byId.get(id))
                    .filter((f): f is Food => !!f)
                    .map((f) => (
                      <button key={f.id} type="button" className="chip" onClick={() => openFood(f)}>
                        {f.name}
                      </button>
                    ))}
                </div>
              </div>
            )
          )}
        </div>

        {showSearchResults && results.length > 0 && (
          <p style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-quiet" onClick={() => setCustomOpen(true)}>
              <IconPlus /> Aradığınız yok mu? Özel yemek ekleyin
            </button>
          </p>
        )}
      </section>

      {/* Seçilen kalemler */}
      <section className="section selected-items" aria-labelledby="sel-h">
        <div className="section-head">
          <h2 id="sel-h">Bu öğünde</h2>
          <span className="meta">{items.length} kalem</span>
        </div>
        {items.length === 0 ? (
          <div className="empty">
            <span>Henüz yemek seçmediniz. Yukarıdan arayın ya da son kullandıklarınızdan seçin.</span>
          </div>
        ) : (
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
                      aria-label={`${it.name}, ${describePortion(it)}, ${fmt0(n.kcal)} kilokalori. Porsiyonu düzenle`}
                    >
                      <span className="grow">
                        <span className="title" style={{ display: 'block' }}>
                          {it.name}
                        </span>
                        <span className="sub">{describePortion(it)}</span>
                      </span>
                      <span className="end">{fmtKcal(n.kcal)}</span>
                      <IconEdit className="chev" />
                    </button>
                    <button type="button" className="icon-btn" aria-label={`${it.name} kalemini çıkar`} onClick={() => removeItem(it.uid)}>
                      <IconTrash />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <h3 style={{ margin: '18px 0 8px' }}>Yağ, sos ve yan ürün ekle</h3>
        <div className="addon-grid" role="group" aria-label="Hızlı ekler">
          {QUICK_ADDONS.map((a) => {
            const f = foods.byId.get(a.foodId);
            if (!f) return null;
            const m = f.measures[a.measureIndex];
            return (
              <button key={a.foodId} type="button" className="chip" onClick={() => addQuick(a.foodId, a.measureIndex, a.quantity)}>
                <IconPlus />
                <span>
                  {f.name.replace(/ \(.*\)$/, '')}
                  <span className="sub">
                    {a.quantity} {m.label}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="field">
          <label htmlFor="meal-note">Not (isteğe bağlı)</label>
          <textarea id="meal-note" name="meal-note" autoComplete="off" value={note} placeholder="ör. Dışarıda yedim, yağı fazlaydı…" onChange={(e) => change(setNote)(e.target.value)} />
        </div>
      </section>

      {editing && (
        <section className="section">
          <button type="button" className="btn btn-danger-quiet btn-block" onClick={() => setConfirmDelete(true)}>
            <IconTrash /> Öğünü sil
          </button>
        </section>
      )}

      <div className="savebar">
        <div className="savebar-inner">
          <div className="totals" aria-live="polite">
            <strong>{fmtKcal(totals.kcal)}</strong>
            <span>
              P {fmtG(totals.protein)}, K {fmtG(totals.carb)}, Y {fmtG(totals.fat)}
            </span>
          </div>
          <button type="button" className="btn btn-primary btn-big" onClick={save} disabled={saving}>
            {saving ? 'Kaydediliyor…' : editing ? 'Öğünü güncelle' : 'Öğünü kaydet'}
          </button>
        </div>
        {formError && (
          <div className="savebar-inner" style={{ marginTop: 6 }}>
            <FieldError id="save-err">{formError}</FieldError>
          </div>
        )}
      </div>

      <PortionSheet food={portion?.food ?? null} initial={portion?.initial} onSubmit={upsertItem} onClose={() => setPortion(null)} />

      <CustomFoodSheet
        open={customOpen}
        initialName={q.trim()}
        onClose={() => setCustomOpen(false)}
        onSaved={(f) => {
          setCustomOpen(false);
          toast.show(`${f.name} kendi yemekleriniz arasına eklendi.`);
          setPortion({ food: f });
        }}
      />

      <ConfirmSheet
        open={confirmLeave}
        title="Kaydetmeden çıkılsın mı?"
        confirmLabel="Kaydetmeden çık"
        danger
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => {
          setDirty(false);
          setConfirmLeave(false);
          navigate(original ? (original.date === today ? '/' : `/gun/${original.date}`) : backTarget());
        }}
      >
        <p>Bu öğünde yaptığınız değişiklikler kaybolacak.</p>
      </ConfirmSheet>

      <ConfirmSheet
        open={confirmDelete}
        title="Öğün silinsin mi?"
        confirmLabel="Öğünü sil"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
      >
        <p>Bu öğün ve fotoğrafı silinir; günün toplamları yeniden hesaplanır. Hemen ardından “Geri al” ile geri getirebilirsiniz.</p>
      </ConfirmSheet>
    </>
  );
}

function FoodRow({ food, onPick }: { food: Food; onPick: (f: Food) => void }) {
  const m = food.measures[0];
  const kcal = m ? itemNutrients(makeItem(food, 0, 1)).kcal : food.per100.kcal;
  return (
    <button type="button" className="list-row" onClick={() => onPick(food)}>
      <span className="grow">
        <span className="title" style={{ display: 'block' }}>
          {food.name}
          {food.source === 'ozel' && <span className="pill" style={{ marginLeft: 8 }}>Sizin</span>}
        </span>
        <span className="sub">{m ? `1 ${m.label} (${fmt0(m.grams)} g)` : '100 g'}</span>
      </span>
      <span className="end">{fmtKcal(kcal)}</span>
      <IconChevronRight className="chev" />
    </button>
  );
}
