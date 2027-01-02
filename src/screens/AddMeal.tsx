import { personalGrams } from '../lib/portions';
import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db, setSetting } from '../lib/db';
import { addMeal, deleteMeal, keepUsdaFood, saveCustomFood, savePlan, updateMeal } from '../lib/repo';
import { fits, foodFit, hasPrefs } from '../lib/foodFit';
import { daysBetween, isValidDateKey, isValidTimeKey, timeKey } from '../lib/dates';
import { fmt0, fmtDateLong, fmtG, fmtKcal } from '../lib/format';
import { photoWindow } from '../lib/photoWindow';
import { asGuess, describePortion, foodFromItem, guessBase, itemNutrients, kcalRange, makeItem, MAX_MEAL_ITEMS, mealNutrients, nudge, oneMeasure, renamedFood, replaceFood, resizeGuess } from '../lib/portions';
import { searchFoods } from '../lib/search';
import { buildTemplateItems, DEFAULT_TIME, MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, mealTypeForTime } from '../lib/suggestions';
import { newId } from '../lib/ids';
import { PhotoError, photoBlob, resizePhoto } from '../lib/photos';
import { requestPersistence } from '../lib/storage';
import { navigate } from '../lib/router';
import { takePendingPhoto } from '../lib/pendingPhoto';
import { tapSquare, type Spot } from '../lib/visionCrop';
import { QUICK_ADDONS } from '../data/catalog';
import { itemName } from '../data/foodNames';
import { askCount, typicalPortion } from '../data/typical';
import { withMeasure, portionError } from '../lib/portions';
import type { Food, Meal, MealItem, MealType, Photo, PortionGuess, Profile } from '../lib/types';
import { useAllFoods, useFavorites, useObjectUrl, useProfile, useSetting } from '../hooks/useData';
import { useLeaveGuard } from '../hooks/useLeaveGuard';
import { keepFocus } from '../lib/focus';
import { useSave } from '../hooks/useSave';
import { useToast } from '../components/Toast';
import { AiCard, CloudAsk, CloudOpen, useAiOffer } from '../components/AiCard';
import { FitNote, MealFitNote } from '../components/FitNote';
import { PortionSheet } from '../components/PortionSheet';
import { PieceSheet } from '../components/PieceSheet';
import { CustomFoodSheet } from '../components/CustomFoodSheet';
import { BarcodeSheet } from '../components/BarcodeSheet';
import { ConfirmSheet } from '../components/Sheet';
import { FieldError } from '../components/Fields';
import { TextAddSheet } from '../components/TextAddSheet';
import { UsdaSearch } from '../components/UsdaSearch';
import { CloudFoods } from '../components/CloudFoods';
import { Pic, VisionSuggestions } from '../components/VisionSuggestions';
import { Dish, DishStack, LargePhoto, PhotoCut } from '../components/Dish';
import { MealMark } from '../components/Plate';
import { SwapSheet } from '../components/SwapSheet';
import { CLOUD_SETTING, type CloudFailure, type FoundFood } from '../lib/cloudPhoto';
import { openChoices, type Part } from '../lib/visionParts';
import {
  IconBarcode,
  IconCamera,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconEdit,
  IconImage,
  IconMinus,
  IconPlus,
  IconSearch,
  IconText,
  IconTrash,
} from '../components/Icons';

type PhotoState = { original?: Blob; kind: 'existing' | 'new'; id?: string; blob: Blob; width: number; height: number } | null;

/** Miktarı bilinmeyen kalem için tek dokunuşluk seçenekler (`resizeGuess`) */
const SIZE_LABELS = { small: t('Az'), medium: t('Orta'), large: t('Bol') };

export function AddMealScreen({ today, query, mealId }: { today: string; query: URLSearchParams; mealId?: string }) {
  const foods = useAllFoods();
  const toast = useToast();
  const write = useSave();
  const editing = !!mealId;
  /** plan=1: öğün günlüğe değil haftalık plana yazılır; planid varsa o kayıt düzenlenir */
  const planMode = !editing && query.get('plan') === '1';
  const planId = planMode ? query.get('planid') : null;
  const profile = useProfile();
  const hideUnfit = useSetting('hideUnfit', false) ?? false;
  const visionEnabled = useSetting('visionEnabled', false);
  const cloudOn = useSetting(CLOUD_SETTING, false);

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
  const offer = useAiOffer();
  /** İnternette incelenemeyen fotoğraf: telefondaki model bakar */
  const [localOnly, setLocalOnly] = useState<{ blob: Blob; reason: CloudFailure }>();
  /** Kayıtlı öğünün fotoğrafı: öğünü açmak onu göndermez, kişi ister */
  const [askedFor, setAskedFor] = useState<Blob>();
  const failed = cloudOn && photo && localOnly?.blob === photo.blob ? localOnly.reason : undefined;
  const online = !!cloudOn && !!photo && (photo.kind === 'new' || askedFor === photo.blob) && !failed;
  // Telefondaki model daha az isabetli: internette inceleme sorulurken ya da kişi onu henüz istemeden kendiliğinden bakmaz
  const askFirst = !!offer?.better && photo?.kind === 'new';
  const onRequest = !!cloudOn && !failed && photo?.kind === 'existing' && original?.items.length === 0;
  const local = !!offer && !!visionEnabled && !online && !askFirst && !onRequest;
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [q, setQ] = useState('');
  const [portion, setPortion] = useState<{ food: Food; initial?: MealItem } | null>(null);
  /** Elle girilen yemek; barkodu bulunamadıysa numarası da yemeğe yazılır */
  const [custom, setCustom] = useState<{ name: string; barcode?: string } | null>(null);
  const [textOpen, setTextOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  /** Fotoğrafta dokunarak tanıma: açık mı, nereye dokunuldu */
  const [picking, setPicking] = useState(false);
  const [spot, setSpot] = useState<Spot>();
  const stageRef = useRef<HTMLElement>(null);
  const [pickSlot, setPickSlot] = useState<HTMLElement | null>(null);
  // Uzun fotoğraf açılınca boyu değişir; dokunulacak yer ekranın dışında kalmasın
  useEffect(() => {
    if (picking) stageRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    // Basılan düğme yerini ötekine bırakır; klavye odağı sayfanın başına düşmesin
    if (document.activeElement === document.body) (picking ? stageRef.current?.querySelector<HTMLElement>('.spot-layer') : pickSlot?.querySelector('button'))?.focus({ preventScroll: true });
  }, [picking]);
  const [found, setFound] = useState<{ blob: Blob; parts: Part[]; ids: string[] }>();
  /** Yemeği düzeltilen kalem */
  const [swapping, setSwapping] = useState<MealItem | null>(null);
  const [counting, setCounting] = useState<{ food: Food; replace?: string } | null>(null);
  /** Miktarı tahminle başlayan kalemlerin tipik porsiyonu: gramla oynansa da "Az, Orta, Bol" kalır ve buna göre hesaplanır */
  const [sized, setSized] = useState<ReadonlyMap<string, ReturnType<typeof guessBase>>>(new Map());
  const favorites = useFavorites();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const prefilled = useRef(false);
  const { sheet: leaveSheet, ask } = useLeaveGuard(dirty, t('Bu öğünde yaptığınız değişiklikler kaybolacak.'));

  // Boş ekran gece açık kalırsa sabah eklenen öğün düne yazılmasın. Başlanmış öğün ve elle seçilen tarih değişmez.
  const empty = items.length === 0 && !photo && !note;
  const setFor = useRef(editing || planMode || date !== today ? null : today);
  const own = useRef({ type: false, time: false });
  const started = useRef(false);
  useEffect(() => {
    if (!setFor.current || (started.current && !empty)) return;
    started.current = !empty;
    if (setFor.current === today) return;
    const now = new Date();
    setDate(today);
    if (!own.current.type) setType(mealTypeForTime(now));
    if (!own.current.time) setTime(timeKey(now));
  }, [today, empty]);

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

  /** Her yemeğin en son yenen miktarı (yeniden eskiye) ve birden çok yemekli farklı öğünler */
  const past = useLiveQuery(async () => {
    const meals = (await db.meals.toArray()).filter((m) => m.items.length);
    const last = new Map<string, MealItem>();
    for (const m of [...meals].sort((a, b) => b.updatedAt - a.updatedAt)) for (const it of m.items) if (!last.has(it.foodId)) last.set(it.foodId, it);
    const tables = new Map<string, Meal>();
    const priorMeals: Meal[] = [];
    const previousGrams = new Map<string, number>();
    for (const m of meals.sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`))) {
      if (m.id !== mealId && (m.date < date || (m.date === date && m.time <= time))) {
        priorMeals.push(m);
        for (const item of m.items) {
          if (!item.guess && item.measureLabel === 'gram' && !portionError(item.grams, 1) && !previousGrams.has(item.foodId))
            previousGrams.set(item.foodId, item.grams);
        }
      }
      const key = [...new Set(m.items.map((i) => i.foodId))].sort().join();
      if (m.id !== mealId && key.includes(',') && !tables.has(key)) tables.set(key, m);
    }
    return { last, previousGrams, usual: personalGrams(priorMeals), tables: [...tables.values()] };
  }, [mealId, date, time]);
  const lastItems = past?.last;
  const recentFoods = useMemo(() => [...(lastItems?.keys() ?? [])].filter((id) => foods.byId.has(id)).slice(0, 8), [lastItems, foods.byId]);
  /** Önce aynı öğünde yenenler */
  const pastMeals = useMemo(() => [...(past?.tables ?? [])].sort((a, b) => Number(b.type === type) - Number(a.type === type)).slice(0, 6), [past, type]);

  const pool = useMemo(() => (hideUnfit ? foods.list.filter((f) => fits(foodFit(f, profile))) : foods.list), [hideUnfit, foods.list, profile]);
  const results = useMemo(() => searchFoods(q, pool, 25), [q, pool]);
  const hiddenCount = useMemo(() => (hideUnfit && q.trim() ? searchFoods(q, foods.list, 200).length - searchFoods(q, pool, 200).length : 0), [hideUnfit, q, foods.list, pool]);
  const totals = useMemo(() => mealNutrients({ items }), [items]);
  const range = useMemo(() => kcalRange(items), [items]);
  const photoUrl = useObjectUrl(photo?.blob);
  const parts = !picking && found && found.blob === photo?.blob ? found.parts : [];
  const isPart = (p: Part, foodId: string) => (p.choices ? openChoices(p, parts).includes(foodId) : foodId === p.id || !!p.twins?.includes(foodId));
  const isPicked = (p: Part) => items.some((x) => isPart(p, x.foodId));
  const cut = (p: Part) => photo && photoUrl && <PhotoCut url={photoUrl} x={p.x} y={p.y} ratio={photo.width / photo.height} d={52} />;

  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setDirty(true);
    setFormError(undefined);
  };

  function backTarget() {
    if (planMode) return '/plan';
    return date === today ? '/' : `/gun/${date}`;
  }

  const leave = () => ask(() => navigate(original ? (original.date === today ? '/' : `/gun/${original.date}`) : backTarget()));

  function openFood(food: Food) {
    if (food.id === 'us-sushi') return setCounting({ food });
    setPortion({ food });
  }

  /** Yemekleri öğüne ekler; öğün dolduysa eklemez ve nedenini yazar */
  function add(list: MealItem[]): boolean {
    if (items.length + list.length > MAX_MEAL_ITEMS) {
      setFormError(t('Bir öğüne en çok {0} yemek eklenebilir.', MAX_MEAL_ITEMS));
      return false;
    }
    setItems((l) => [...l, ...list]);
    setDirty(true);
    setFormError(undefined);
    return true;
  }

  function upsertItem(item: MealItem) {
    if (portion) void keepUsdaFood(portion.food);
    setPortion(null);
    if (portion?.initial) {
      setItems((l) => l.map((x) => (x.uid === item.uid ? item : x)));
      setDirty(true);
      return;
    }
    if (!add([item])) return;
    setQ('');
    toast.show(t('{0} eklendi.', item.name));
    // Dokunulan arama sonucu artık yok: odak sayfanın başına düşmesin. Dokunmatikte arama kutusuna gitmez, klavye açılıp kaydet düğmesini örterdi
    requestAnimationFrame(() => document.getElementById(window.matchMedia('(pointer: fine)').matches ? 'food-search' : 'sel-h')?.focus({ preventScroll: true }));
  }

  function removeItem(uid: string, from: Element) {
    keepFocus(from);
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
    } else if (askCount(food)) {
      setCounting({ food });
      return;
    } else {
      const p = typicalPortion(food);
      if (!add([asGuess(makeItem(food, p.measure, p.quantity))])) return;
    }
    setDirty(true);
    setFormError(undefined);
  }

  /** İnternette bulunan yiyecek: modelin gram tahminiyle ekler, yeniden dokununca çıkarır */
  const foundItem = ({ food, grams }: FoundFood) => asGuess(makeItem(food, 'gram', grams));
  function toggleFound(found: FoundFood) {
    if (items.some((i) => i.foodId === found.food.id)) toggleSuggested(found.food);
    else add([foundItem(found)]);
  }
  function addFound(list: FoundFood[]) {
    if (!add(list.map(foundItem))) return;
    // Basılan düğme kalktı; odak sayfanın başına düşmesin
    requestAnimationFrame(() => document.getElementById('sel-h')?.focus({ preventScroll: true }));
  }

  /** Tabaktaki miktarı tek dokunuşla düzeltir */
  function resize(uid: string, guess: PortionGuess) {
    setItems((l) => l.map((i) => (i.uid === uid ? resizeGuess(i, guess, sized.get(uid)) : i)));
    setDirty(true);
  }

  /** Eksi ve artı: porsiyonu bir adım değiştirir */
  function step(item: MealItem, dir: 1 | -1) {
    if (item.guess) setSized((s) => new Map(s).set(item.uid, guessBase(item)));
    setItems((l) => l.map((i) => (i.uid === item.uid ? nudge(i, dir) : i)));
    setDirty(true);
  }

  function swapFood(food: Food) {
    const uid = swapping?.uid;
    if (food.id === 'us-sushi') {
      setCounting({ food, replace: uid });
      setSwapping(null);
      return;
    }
    void keepUsdaFood(food);
    setItems((l) => l.map((i) => (i.uid === uid ? replaceFood(i, food, typicalPortion(food)) : i)));
    // Eski yemeğin tipik porsiyonu yenisine uymaz
    setSized((s) => new Map([...s].filter(([id]) => id !== uid)));
    setSwapping(null);
    setDirty(true);
    toast.show(t('Yemek değişti: {0}.', food.name));
  }

  /** Adı elle yazılan yemek: aynı değerlerle kullanıcının kendi yemeği olur */
  async function renameFood(name: string) {
    if (!swapping) return;
    const food = renamedFood(foods.byId.get(swapping.foodId) ?? foodFromItem(swapping), name, newId());
    if (!(await write(() => saveCustomFood(food)))) return;
    setItems((l) => l.map((i) => (i.uid === swapping.uid ? { ...i, foodId: food.id, name } : i)));
    setSwapping(null);
    setDirty(true);
    toast.show(t('Yemek değişti: {0}.', name));
  }

  /** Önceki bir öğünün bütün yemeklerini aynı miktarlarla ekler */
  function addPastMeal(meal: Meal) {
    const list = meal.items.map((i) => ({ ...i, uid: newId() }));
    const ids = new Set(list.map((i) => i.uid));
    if (!add(list)) return;
    toast.show(t('{0} yemek eklendi.', list.length), { actionLabel: t('Geri al'), onAction: () => setItems((l) => l.filter((i) => !ids.has(i.uid))) });
  }

  /** Favori ya da son yenen: en son yediği miktarla ekler; hiç yenmediyse tipik porsiyonla (tahmin diye işaretli) */
  function addAgain(food: Food) {
    if (food.id === 'us-sushi') return setCounting({ food });
    const last = lastItems?.get(food.id);
    const p = typicalPortion(food);
    const base = last ?? asGuess(makeItem(food, p.measure, p.quantity));
    const item: MealItem = { ...base, uid: newId(), name: food.name, per100: { ...food.per100 }, ...(food.micros ? { micros: food.micros } : {}) };
    if (!add([item])) return;
    toast.show(t('{0} eklendi.', food.name), { actionLabel: t('Geri al'), onAction: () => setItems((l) => l.filter((x) => x.uid !== item.uid)) });
  }

  function addQuick(foodId: string, measureIndex: number, quantity: number) {
    const f = foods.byId.get(foodId);
    if (!f) return;
    const item = makeItem(f, measureIndex, quantity);
    if (!add([item])) return;
    toast.show(t('{0} eklendi.', f.name));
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
      setPhoto({ kind: 'new', ...r, original: file });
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
    setTextOpen(false);
    if (add(list)) toast.show(t('{0} yemek eklendi.', list.length));
  }

  async function save() {
    // "Geri al" sınırı aşmış olabilir
    if (items.length > MAX_MEAL_ITEMS) {
      setFormError(t('Bir öğüne en çok {0} yemek eklenebilir.', MAX_MEAL_ITEMS));
      return;
    }
    if (planMode) {
      if (!items.length) {
        setFormError(t('Plana yazmak için en az bir yemek seçin.'));
        document.getElementById('food-search')?.focus();
        return;
      }
      setSaving(true);
      const ok = await write(() => savePlan({ date, type, items }, planId ?? undefined));
      setSaving(false);
      if (!ok) return;
      setDirty(false);
      toast.show(t('Plana eklendi.'));
      navigate(date >= today && daysBetween(today, date) >= 7 ? `/plan?bas=${date}` : '/plan', { replace: true });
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
    let renewed = false;
    const ok = await write(async () => {
      let photoId = photo?.id;
      // Düzenlenirken başka sekmede öğünle birlikte silinen fotoğraf da yeniden yazılır
      if (photo && !(photoId && (await db.photos.get(photoId)))) {
        const p: Photo = { id: newId(), data: await photo.blob.arrayBuffer(), mime: 'image/jpeg', width: photo.width, height: photo.height, createdAt: Date.now() };
        await db.photos.add(p);
        photoId = p.id;
      }
      const input = { date, time, type, items, photoId, note: note.trim() || undefined };
      if (mealId) renewed = (await updateMeal(mealId, input)).id !== mealId;
      else await addMeal(input);
    });
    setSaving(false);
    if (!ok) return;
    void requestPersistence();
    setDirty(false);
    toast.show(mealId && !renewed ? t('Öğün güncellendi.') : t('Öğün kaydedildi.'));
    navigate(backTarget(), { replace: true });
  }

  async function doDelete() {
    if (!mealId) return;
    // Önce kapanır: aynı düğmeye ikinci dokunuş silineni bir daha silip "Geri al"ı boşa çıkarıyordu
    setConfirmDelete(false);
    let photoRow: Photo | undefined;
    let old: Meal | undefined;
    const ok = await write(async () => {
      photoRow = original?.photoId ? await db.photos.get(original.photoId) : undefined;
      old = await deleteMeal(mealId);
    });
    if (!ok) return;
    setDirty(false);
    navigate(backTarget(), { replace: true });
    toast.show(t('Öğün silindi.'), {
      actionLabel: t('Geri al'),
      onAction: () =>
        void write(async () => {
          if (photoRow) await db.photos.put(photoRow);
          if (old) await db.meals.put(old);
        }),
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
        <MealMark type={type} />
        <span className="grow">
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
              <input type="radio" name="meal-type" value={t} checked={type === t} onChange={() => { own.current.type = true; change(setType)(t); }} />
              {MEAL_TYPE_LABELS[t]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid-2" style={{ marginTop: 14 }}>
        <div className="field">
          <label htmlFor="meal-date">{t('Tarih')}</label>
          <input id="meal-date" name="date" type="date" value={date} max="2100-12-31" onChange={(e) => { if (!e.target.value) return; setFor.current = null; change(setDate)(e.target.value); }} />
        </div>
        {!planMode && (
          <div className="field">
            <label htmlFor="meal-time">{t('Saat')}</label>
            <input id="meal-time" name="time" type="time" value={time} onChange={(e) => { if (!e.target.value) return; own.current.time = true; change(setTime)(e.target.value); }} />
          </div>
        )}
      </div>
    </details>
  );
  const view = photo ? photoWindow(photo.width, photo.height, parts, picking) : null;
  // Yapay zekâ kapalıyken fotoğrafta seçilecek bir şey yok: küçük ekranda indirme düğmesi ve arama aşağıda kalmasın
  if (view && visionEnabled === false && !online && view.height > 0.6) {
    view.offset += (view.height - 0.6) / 2;
    view.height = 0.6;
  }
  const stage = photo && photoUrl && view && (
    <section ref={stageRef} className="stage" aria-labelledby="photo-h">
      <h2 id="photo-h" className="visually-hidden">{t('Fotoğraf')}</h2>
      <div className="stage-window" style={{ aspectRatio: `1 / ${view.height}` }}>
        <div className="stage-photo" style={{ top: `${(-view.offset / view.height) * 100}%` }}>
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
        </div>
      </div>
      {/* Dokunarak seçerken köşedeki yiyeceğe dokunan kişi fotoğrafı silmesin */}
      {!picking && (
        <>
          <button type="button" className="icon-btn stage-back" onClick={leave} aria-label={t('Geri')}>
            <IconChevronLeft />
          </button>
          <button
            type="button"
            className="icon-btn stage-remove"
            aria-label={t('Fotoğrafı kaldır')}
            onClick={(e) => {
              keepFocus(e.currentTarget);
              setPhoto(null);
              setDirty(true);
            }}
          >
            <IconTrash />
          </button>
        </>
      )}
    </section>
  );
  const vision = photo && online ? (
    <CloudFoods
      blob={photo.blob}
      foods={foods.byId}
      selected={new Set(items.map((i) => i.foodId))}
      fallback={!!visionEnabled}
      onFallback={(reason) => setLocalOnly({ blob: photo.blob, reason })}
      onToggle={toggleFound}
      onAddAll={addFound}
    />
  ) : photo && local && (
    <VisionSuggestions
      blob={photo.blob}
      original={photo.original}
      foods={foods.byId}
      selected={new Set(items.map((i) => i.foodId))}
      spot={spot}
      picking={picking}
      onPicking={togglePicking}
      pickSlot={pickSlot}
      onToggle={toggleSuggested}
      onFound={(blob, parts, guesses) => setFound({ blob, parts, ids: guesses.flatMap((g) => [g.id, ...(g.twins ?? [])]) })}
      cut={cut}
    />
  );

  /** Fotoğrafın bu kalem için düşündüğü öteki yemekler */
  const alternatives = (item: MealItem): Food[] => {
    if (!photo || found?.blob !== photo.blob) return [];
    const part = found.parts.find((p) => isPart(p, item.foodId));
    const ids = [...(part ? [part.id, ...(part.twins ?? []), ...(part.choices ?? [])] : []), ...found.ids];
    return [...new Set(ids)].filter((id) => id !== item.foodId).map((id) => foods.byId.get(id)).filter((f) => f !== undefined).slice(0, 6);
  };

  const itemCard = (it: MealItem) => {
    const previous = past?.previousGrams.get(it.foodId);
    const usual = past?.usual.get(it.foodId);
    const name = itemName(it);
    const kcal = itemNutrients(it).kcal;
    const at = parts.findIndex((p) => isPart(p, it.foodId));
    const edit = () => setPortion({ food: foods.byId.get(it.foodId) ?? foodFromItem(it), initial: it });
    return (
      <li key={it.uid} className="item">
        <div className="item-top">
          <Pic mark={at >= 0 ? at + 1 : undefined}>{at >= 0 ? cut(parts[at]) : <Dish id={it.foodId} name={name} d={52} />}</Pic>
          <button type="button" className="item-name" aria-label={t('{0}: düzenle', name)} onClick={edit}>
            <span className="dish-name">{name}</span>
            <IconEdit />
          </button>
          <button type="button" className="icon-btn" aria-label={t('{0} kalemini çıkar', name)} onClick={(e) => removeItem(it.uid, e.currentTarget)}>
            <IconClose />
          </button>
        </div>
        <div className="item-amount">
          <button type="button" className="icon-btn" aria-label={t('{0}: azalt', name)} onClick={() => step(it, -1)}>
            <IconMinus />
          </button>
          <button
            type="button"
            className="item-portion num"
            onClick={edit}
            aria-label={t('{0}, {1}, {2} kilokalori. Porsiyonu düzenle', name, describePortion(it), fmt0(kcal))}
          >
            <strong>{it.guess ? t('yaklaşık {0}', describePortion(it)) : describePortion(it)}</strong>
            <span>{fmtKcal(kcal)}</span>
          </button>
          <button type="button" className="icon-btn" aria-label={t('{0}: artır', name)} onClick={() => step(it, 1)}>
            <IconPlus />
          </button>
        </div>
        {it.guess && usual !== undefined && usual !== previous && (
          <button type="button" className="btn btn-quiet btn-block" onClick={() => {
            setSized(s => new Map(s).set(it.uid, guessBase(it)));
            setItems(rows => rows.map(row => row.uid === it.uid ? withMeasure(row, 'gram', 1, usual) : row));
            setDirty(true);
          }}>{t('Son kayıtlarıma göre: {0} kullan', fmtG(usual))}</button>
        )}
        {it.guess && previous !== undefined && (
          <button type="button" className="btn btn-quiet btn-block" onClick={() => {
            setSized(s => new Map(s).set(it.uid, guessBase(it)));
            setItems(rows => rows.map(row => row.uid === it.uid ? withMeasure(row, 'gram', 1, previous) : row));
            setDirty(true);
          }}>{t('Önceki miktarı kullan: {0}', fmtG(previous))}</button>
        )}
        {(it.guess || sized.has(it.uid)) && (
          <div className="sizes" role="group" aria-label={t('{0}: tabaktaki miktar', name)}>
            {(['small', 'medium', 'large'] as const).map((g) => (
              <button key={g} type="button" className="chip" aria-pressed={it.guess === g} onClick={() => resize(it.uid, g)}>
                {SIZE_LABELS[g]}
              </button>
            ))}
          </div>
        )}
      </li>
    );
  };

  const itemsSection = items.length > 0 && (
    <section className="section selected-items" aria-labelledby="sel-h">
      <div className="section-head">
        <h2 id="sel-h" tabIndex={-1}>{t('Bu öğünde')}</h2>
        <span className="meta">{t('{0} kalem', items.length)}</span>
      </div>
      <ul className="list items">{items.map(itemCard)}</ul>

      <div className="addons" role="group" aria-label={t('Yağ, sos ve yan ürün ekle')}>
        {QUICK_ADDONS.map((a) => {
          const f = foods.byId.get(a.foodId);
          if (!f) return null;
          return (
            <button key={a.foodId} type="button" className="chip" onClick={() => addQuick(a.foodId, a.measureIndex, a.quantity)}>
              <IconPlus />
              <span>
                {f.name.replace(/ \(.*\)$/, '')}
                <FitNote food={f} profile={profile} />
              </span>
            </button>
          );
        })}
      </div>

      {range && (
        <div className="estimate">
          <h3>{t('Tahmini değer')}</h3>
          <p className="estimate-kcal num">
            <strong>{`${fmt0(range[0])}–${fmt0(range[1])}`}</strong> {t('kcal')}
          </p>
          <p className="num">{t('Protein {0}, karbonhidrat {1}, yağ {2}', fmtG(totals.protein), fmtG(totals.carb), fmtG(totals.fat))}</p>
          <p className="hint">{t('Miktarlar tahminidir. Az, Orta ya da Bol’a dokunarak düzeltin.')}</p>
        </div>
      )}
    </section>
  );

  const title = editing ? t('Öğünü düzenle') : planMode ? (planId ? t('Planı düzenle') : t('Plana öğün ekle')) : t('Öğün ekle');
  const pickers = (cls: string) => (
    <>
      <label className={`${cls === 'btn' ? 'btn btn-primary' : cls} file-btn`}>
        <IconCamera />
        <span>{cls === 'btn' ? t('Fotoğraf çek') : t('Fotoğraf')}</span>
        <input type="file" name="photo-camera" accept="image/*" capture="environment" onChange={onPickPhoto} aria-label={t('Kamerayla fotoğraf çek')} />
      </label>
      <label className={`${cls === 'btn' ? 'btn btn-secondary' : cls} file-btn`}>
        <IconImage />
        <span>{t('Galeri')}</span>
        <input type="file" name="photo-gallery" accept="image/*" onChange={onPickPhoto} aria-label={t('Galeriden fotoğraf seç')} />
      </label>
    </>
  );
  /** Fotoğraf çağrısı yalnız öğün boşken büyüktür */
  const invite = !planMode && !photo && items.length === 0;

  return (
    <>
      {stage}
      {stage && local && <div ref={setPickSlot} className="stage-pick" />}
      {stage ? (
        <h1 className="stage-title">{title}</h1>
      ) : (
        <header className="screen-head">
          <button type="button" className="back-link" onClick={leave}>
            <IconChevronLeft />
            <span className="visually-hidden">{t('Geri')}</span>
          </button>
          <h1>{title}</h1>
        </header>
      )}

      {whenSection}
      {photoBusy && <p className="muted" role="status">{t('Fotoğraf hazırlanıyor…')}</p>}
      {/* Sonucun telefondaki modelden geldiği, daha isabetlisinin nasıl alınacağı listeden önce görünür */}
      {photo && local && items.length === 0 && !cloudOn && <CloudOpen className="btn-secondary btn-block" label={t('İnternette incele')} onOpen={() => setAskedFor(photo.blob)} />}
      {photo && local && failed && (
        <div className="fell-back" role="status">
          <p>{failed === 'quota' ? t('Bugünkü inceleme hakkı doldu, telefondaki yapay zekâ baktı.') : t('İnternette incelenemedi, telefondaki yapay zekâ baktı.')}</p>
          {failed !== 'quota' && <button type="button" className="btn btn-secondary btn-block" onClick={(e) => { keepFocus(e.currentTarget); setAskedFor(photo.blob); setLocalOnly(undefined); }}>{t('Yeniden dene')}</button>}
        </div>
      )}
      {vision}
      <CloudAsk open={askFirst} />
      {/* İnince ayar açılır, `vision` aynı fotoğrafı hemen inceler */}
      {photo && items.length === 0 && <AiCard place="photo" offer={offer} onOnline={() => setAskedFor(photo.blob)} />}
      {photo && items.length === 0 && cloudOn && !online && !local && (
        <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={(e) => { keepFocus(e.currentTarget); setAskedFor(photo.blob); }}>{t('Yemekleri bul')}</button>
      )}
      {photo && itemsSection}

      {/* Yemek arama */}
      <section className={photo ? 'section' : 'food-section'} aria-labelledby="food-h">
        <h2 id="food-h" className={photo ? 'after-photo' : 'visually-hidden'}>{!photo ? t('Yemekler') : items.length > 0 || local || online ? t('Başka ne vardı?') : t('Tabakta ne var?')}</h2>
        <div className="field search-field">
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
              <IconSearch width={21} height={21} />
            </span>
          </div>
        </div>

        {showSearchResults ? (
          <>
            <div id="food-results" aria-live="polite">
              {results.length > 0 ? (
                <ul className="list search-results" aria-label={t('Arama sonuçları')}>
                  {results.map((f) => (
                    <li key={f.id}>
                      <FoodRow food={f} profile={profile} onPick={openFood} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ marginTop: 12 }}>
                  <strong>{t('“{0}” listede yok.', q.trim())}</strong>
                </p>
              )}
            </div>
            <UsdaSearch query={q} render={(f) => <FoodRow food={f} profile={profile} onPick={openFood} />} hide={(f) => foods.byId.has(f.id) || (hideUnfit && !fits(foodFit(f, profile)))} />
            {hasPrefs(profile) && (
              <label className="choice" style={{ marginTop: 10 }}>
                <input type="checkbox" name="hide-unfit" checked={hideUnfit} onChange={(e) => void write(() => setSetting('hideUnfit', e.target.checked))} />
                <span className="text">
                  <strong>{t('Tercihlerime uymayanları gizle')}</strong>
                  <span>{hiddenCount > 0 ? t('{0} sonuç gizlendi', hiddenCount) : t('Alerjen bilgisi olmayan yemekler gizlenmez, işaretlenir')}</span>
                </span>
              </label>
            )}
            <p style={{ marginTop: 10 }}>
              <button type="button" className="btn btn-quiet" onClick={() => setCustom({ name: q.trim() })}>
                <IconPlus />{' '}{t('Özel yemek ekle')}</button>
            </p>
          </>
        ) : (
          <div className="ways">
            {!planMode && !photo && !invite && pickers('way')}
            <button type="button" className="way" onClick={() => setBarcodeOpen(true)}>
              <IconBarcode />
              <span>{t('Barkod')}</span>
            </button>
            <button type="button" className="way" onClick={() => setTextOpen(true)}>
              <IconText />
              <span>{t('Yaz, söyle')}</span>
            </button>
            <button type="button" className="way" onClick={() => setCustom({ name: '' })}>
              <IconEdit />
              <span>{t('Elle gir')}</span>
            </button>
          </div>
        )}
      </section>

      {!photo && itemsSection}

      {!showSearchResults && (
        <div id="food-results">
          {invite && (
            <div className="shoot on-forest">
              <LargePhoto id="kuru-fasulye" className="shoot-dish" />
              <h2>{t('Tabağınızı gösterin')}</h2>
              <div className="shoot-btns">{pickers('btn')}</div>
            </div>
          )}
          <Favorites ids={favorites} foods={foods.byId} profile={profile} onPick={addAgain} />
          {pastMeals.length > 0 && items.length === 0 && (
            <section className="section" aria-labelledby="past-h">
              <h2 id="past-h">{t('Önceki öğünler')}</h2>
              <ul className="past-row">
                {pastMeals.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => addPastMeal(m)}>
                      <DishStack items={m.items} d={60} />
                      <span className="title">{m.items.map((i) => itemName(i).replace(/ \(.*\)$/, '')).join(', ')}</span>
                      <span className="sub num">{MEAL_TYPE_LABELS[m.type]}, {fmtKcal(mealNutrients(m).kcal)}</span>
                      <MealFitNote items={m.items} foods={foods.byId} profile={profile} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Recents ids={recentFoods.filter((id) => !favorites.includes(id))} foods={foods.byId} profile={profile} last={lastItems} onPick={addAgain} />
        </div>
      )}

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

      {(items.length > 0 || photo || editing || planId || formError) && (
        <div className="savebar on-forest">
          <div className="savebar-inner">
            <div className="totals" aria-live="polite">
              <strong>{fmtKcal(totals.kcal)}</strong>
              {range ? (
                <span className="range">{t('tahmini, {0}–{1} arası olabilir', fmt0(range[0]), fmt0(range[1]))}</span>
              ) : (
                items.length > 0 && <span>{t('P {0}, K {1}, Y {2}', fmtG(totals.protein), fmtG(totals.carb), fmtG(totals.fat))}</span>
              )}
            </div>
            <button type="button" className={`btn btn-big ${items.length ? 'btn-primary' : 'btn-secondary'}`} onClick={save} disabled={saving || photoBusy}>
              {saving ? t('Kaydediliyor…') : editing ? t('Öğünü güncelle') : planMode ? t('Plana kaydet') : photo && !items.length ? t('Yalnız fotoğrafı kaydet') : t('Öğünü kaydet')}
            </button>
          </div>
          {formError && (
            <div className="savebar-inner" style={{ marginTop: 6 }}>
              <FieldError id="save-err">{formError}</FieldError>
            </div>
          )}
        </div>
      )}

      <TextAddSheet open={textOpen} foods={foods.list} onClose={() => setTextOpen(false)} onAdd={addParsed} />

      {counting && <PieceSheet food={counting.food} url={photoUrl} onClose={() => setCounting(null)}
        onPick={(f, count) => {
          const row = makeItem(f, 0, count);
          const uid = counting.replace;
          if (uid) {
            setItems(rows => rows.map(i => i.uid === uid ? { ...row, uid } : i));
            setSized(s => new Map([...s].filter(([key]) => key !== uid)));
            setDirty(true);
          } else if (!add([row])) { setCounting(null); return; }
          void keepUsdaFood(f);
          setCounting(null);
          setQ('');
        }} />}
      <PortionSheet
        food={portion?.food ?? null}
        initial={portion?.initial}
        onSubmit={upsertItem}
        onSwap={
          portion?.initial &&
          (() => {
            setSwapping(portion.initial!);
            setPortion(null);
          })
        }
        onClose={() => setPortion(null)}
      />

      <SwapSheet item={swapping} alternatives={swapping ? alternatives(swapping) : []} pool={pool} onSwap={swapFood} onRename={(name) => void renameFood(name)} onClose={() => setSwapping(null)} />

      <CustomFoodSheet
        open={!!custom}
        initialName={custom?.name}
        barcode={custom?.barcode}
        onClose={() => setCustom(null)}
        onSaved={(f) => {
          setCustom(null);
          toast.show(t('{0} kaydedildi.', f.name));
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
        onCustom={(name, barcode) => {
          setBarcodeOpen(false);
          setCustom({ name, barcode });
        }}
      />

      {leaveSheet}

      <ConfirmSheet
        open={confirmDelete}
        title={t('Öğün silinsin mi?')}
        confirmLabel={t('Öğünü sil')}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
      >
        <p>{original?.photoId ? t('Fotoğrafı da silinir. Hemen ardından geri alabilirsiniz.') : t('Hemen ardından geri alabilirsiniz.')}</p>
      </ConfirmSheet>
    </>
  );
}

/** Favoriler: yana kayan tabaklar; dokununca en son yenen miktarla eklenir */
function Favorites({ ids, foods, profile, onPick }: { ids: string[]; foods: Map<string, Food>; profile: Profile | null | undefined; onPick: (f: Food) => void }) {
  const list = ids.map((id) => foods.get(id)).filter((f) => f !== undefined);
  if (list.length === 0) return null;
  return (
    <section className="section" aria-labelledby="fav-h">
      <h2 id="fav-h">{t('Favorileriniz')}</h2>
      <ul className="dish-row">
        {list.map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => onPick(f)}>
              <Dish id={f.id} name={f.name} d={76} />
              <span>{f.name.replace(/ \(.*\)$/, '')}</span>
              <FitNote food={f} profile={profile} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Son yenenler: satırda eklenecek miktar yazar, tek dokunuşla eklenir */
function Recents({ ids, foods, profile, last, onPick }: { ids: string[]; foods: Map<string, Food>; profile: Profile | null | undefined; last?: Map<string, MealItem>; onPick: (f: Food) => void }) {
  const list = ids.map((id) => foods.get(id)).filter((f) => f !== undefined);
  if (list.length === 0) return null;
  return (
    <section className="section" aria-labelledby="recent-h">
      <h2 id="recent-h" style={{ marginBottom: 12 }}>{t('Son yedikleriniz')}</h2>
      <ul className="list">
        {list.map((f) => {
          const it = last?.get(f.id);
          return (
            <li key={f.id}>
              <button type="button" className="list-row" onClick={() => onPick(f)}>
                <Dish id={f.id} name={f.name} d={52} />
                <span className="grow">
                  <span className="dish-name">{f.name}</span>
                  {it && <span className="sub num">{describePortion(it)}, {fmtKcal(itemNutrients({ ...it, per100: f.per100 }).kcal)}</span>}
                  <FitNote food={f} profile={profile} />
                </span>
                <span className="tick" aria-hidden="true">
                  <IconPlus />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Dokunulan yerde incelenen kare */
function SpotFrame({ photo, spot }: { photo: { width: number; height: number }; spot: Spot }) {
  const { x, y, size } = tapSquare(photo.width, photo.height, spot);
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return <span className="spot" style={{ left: pct(x, photo.width), top: pct(y, photo.height), width: pct(size, photo.width), height: pct(size, photo.height) }} />;
}

function FoodRow({ food, profile, onPick }: { food: Food; profile: Profile | null | undefined; onPick: (f: Food) => void }) {
  const m = food.measures[0];
  const kcal = m ? itemNutrients(makeItem(food, 0, 1)).kcal : food.per100.kcal;
  return (
    <button type="button" className="list-row" onClick={() => onPick(food)}>
      <Dish id={food.id} name={food.name} d={52} />
      <span className="grow">
        <span className="dish-name">
          {food.name}
          {food.source === 'ozel' && <span className="pill" style={{ marginLeft: 8 }}>{food.recipe ? t('Tarifiniz') : t('Sizin')}</span>}
        </span>
        <span className="sub">
          {food.brand ? `${food.brand}, ` : ''}
          {m ? oneMeasure(m) : '100 g'}
          {food.source === 'usda' ? ', USDA' : food.source === 'off' ? ', Open Food Facts' : ''}
        </span>
        <FitNote food={food} profile={profile} />
      </span>
      <span className="end">{fmtKcal(kcal)}</span>
      <IconChevronRight className="chev" />
    </button>
  );
}
