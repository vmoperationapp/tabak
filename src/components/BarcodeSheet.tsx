import { t } from '../lib/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadScanner } from '../lib/barcode';
import { db } from '../lib/db';
import { parseDecimal, toInputNumber } from '../lib/format';
import { fetchProduct, isValidBarcode, normalizeBarcode, type OffProduct } from '../lib/openfoodfacts';
import { saveBarcodeFood } from '../lib/repo';
import type { Food, Nutrients } from '../lib/types';
import { useSave } from '../hooks/useSave';
import { FieldError, NumberField } from './Fields';
import { IconAlert, IconInfo } from './Icons';
import { Sheet } from './Sheet';
import { SheetGuard } from './SheetGuard';

const LABELS: Record<keyof Nutrients, { label: string; unit: string; max: number }> = {
  kcal: { label: t('Enerji (100 g)'), unit: 'kcal', max: 900 },
  protein: { label: t('Protein (100 g)'), unit: 'g', max: 100 },
  carb: { label: t('Karbonhidrat (100 g)'), unit: 'g', max: 100 },
  fat: { label: t('Yağ (100 g)'), unit: 'g', max: 100 },
};

const MESSAGES = {
  'not-found': t('Ürün bulunamadı. Değerleri paketten yazabilirsiniz.'),
  offline: t('İnternet yok. Bağlanıp yeniden deneyin ya da değerleri paketten yazın.'),
  error: t('Ürün bilgisi alınamadı. Yeniden deneyin ya da değerleri paketten yazın.'),
} as const;

type State = { kind: 'scan' } | { kind: 'loading' } | { kind: 'complete'; product: OffProduct } | { kind: 'message'; key: keyof typeof MESSAGES; barcode: string };

async function store(p: OffProduct, name: string, per100: Nutrients): Promise<Food> {
  return saveBarcodeFood({
    barcode: p.barcode,
    name,
    brand: p.brand,
    category: 'ana_yemek',
    per100,
    measures: p.servingGrams ? [{ label: t('porsiyon'), labelEn: 'serving', grams: p.servingGrams }] : [], // porsiyon bilinmiyorsa gramla girilir
    ...(p.micros ? { micros: p.micros } : {}),
    allergens: p.allergens,
    ...(p.allergensPartial ? { allergensPartial: true } : {}),
    vegetarian: p.vegetarian,
    ...(p.diet ? { diet: p.diet } : {}),
    ...(p.pork !== undefined ? { pork: p.pork } : {}),
  });
}

/** Barkodla ürün ekleme: kamerayla okutma veya numarayı yazma. */
export function BarcodeSheet({
  open,
  onClose,
  onFood,
  onCustom,
}: {
  open: boolean;
  onClose: () => void;
  onFood: (f: Food) => void;
  /** Ürün bulunamadı: kullanıcı değerleri kendi yazacak. Barkod yemeğe yazılsın diye verilir. */
  onCustom: (name: string, barcode?: string) => void;
}) {
  return (
    <Sheet open={open} title={t('Barkodla ekle')} onClose={onClose}>
      {open && <BarcodeBody onFood={onFood} onCustom={onCustom} />}
    </Sheet>
  );
}

function BarcodeBody({ onFood, onCustom }: { onFood: (f: Food) => void; onCustom: (name: string, barcode?: string) => void }) {
  const [state, setState] = useState<State>({ kind: 'scan' });
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const onFoodRef = useRef(onFood);
  onFoodRef.current = onFood;
  const save = useSave();

  const cancel = useRef<AbortController>(null);
  useEffect(() => {
    cancel.current = new AbortController();
    return () => cancel.current?.abort();
  }, []);

  const lookup = useCallback(async (raw: string) => {
    const barcode = normalizeBarcode(raw);
    const signal = cancel.current?.signal;
    try {
      // Daha önce eklenen ürün internetsiz de bulunur
      const saved = await db.foods.where('barcode').equals(barcode).first();
      if (saved) return onFoodRef.current(saved);
      setState({ kind: 'loading' });
      const r = await fetchProduct(barcode, fetch, signal);
      if (signal?.aborted) return; // sayfa kapatıldı
      if (r.status !== 'found') return setState({ kind: 'message', key: r.status, barcode });
      const { product } = r;
      if (product.missing.length || product.suspect || !product.name) return setState({ kind: 'complete', product });
      const ok = await save(async () => onFoodRef.current(await store(product, product.name, product.per100 as Nutrients)));
      if (!ok) setState({ kind: 'scan' });
    } catch {
      if (!signal?.aborted) setState({ kind: 'message', key: 'error', barcode });
    }
  }, [save]);

  function submitCode(e: React.FormEvent) {
    e.preventDefault();
    const c = code.replace(/\s/g, '');
    if (!isValidBarcode(c)) {
      setCodeError(t('Barkod numarasını kontrol edin; 8, 12, 13 veya 14 hane olmalı.'));
      return;
    }
    void lookup(c);
  }

  if (state.kind === 'loading') {
    return (
      <p className="muted" role="status" aria-busy="true">{t('Ürün aranıyor…')}</p>
    );
  }
  if (state.kind === 'complete') return <CompleteForm product={state.product} onFood={onFood} />;

  return (
    <>
      {state.kind === 'message' ? (
        <div role="alert" className="prose" style={{ marginBottom: 16 }}>
          <p className="note warn">
            <IconAlert />
            <span>{MESSAGES[state.key]}</span>
          </p>
          <div className="row-actions">
            <button type="button" className="btn btn-secondary" onClick={() => onCustom('', state.barcode)}>{t('Özel yemek ekle')}</button>
            <button type="button" className="btn btn-secondary" onClick={() => setState({ kind: 'scan' })}>{t('Yeniden okut')}</button>
          </div>
        </div>
      ) : (
        <CameraScanner onCode={lookup} />
      )}

      <form onSubmit={submitCode} noValidate style={{ marginTop: 16 }}>
        <NumberField
          name="barcode"
          label={t('Barkod numarası')}
          inputMode="numeric"
          value={code}
          onChange={(v) => {
            setCode(v);
            setCodeError(undefined);
          }}
          placeholder={t('ör. 8690000000000…')}
          error={codeError}
        />
        <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 12 }}>{t('Ürünü bul')}</button>
      </form>
      <p className="hint" style={{ marginTop: 14 }}>
        {t('Ürün bilgisi (ODbL):')}{' '}
        <a href="https://tr.openfoodfacts.org" target="_blank" rel="noreferrer noopener">
          Open Food Facts
        </a>
      </p>
    </>
  );
}

function CameraScanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<'starting' | 'ready' | 'denied' | 'unavailable'>('starting');

  useEffect(() => {
    let alive = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setStatus('unavailable');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      } catch (e) {
        if (alive) setStatus((e as Error)?.name === 'NotAllowedError' ? 'denied' : 'unavailable');
        return;
      }
      if (!alive || !video.current) return stream.getTracks().forEach((t) => t.stop());
      const el = video.current;
      el.srcObject = stream;
      try {
        await el.play();
        const scanner = await loadScanner();
        if (!alive) return;
        setStatus('ready');
        const tick = async () => {
          if (!alive) return;
          const raw = el.readyState >= 2 ? await scanner.detect(el).catch(() => null) : null;
          if (!alive) return;
          if (raw && isValidBarcode(raw)) return onCode(raw);
          timer = setTimeout(tick, 200);
        };
        void tick();
      } catch {
        stream.getTracks().forEach((x) => x.stop());
        if (alive) setStatus('unavailable');
      }
    })();

    return () => {
      alive = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);

  if (status === 'denied' || status === 'unavailable') {
    return (
      <p className="note" role="status">
        <IconInfo />
        <span>
          {status === 'denied'
            ? t('Kamera izni kapalı. Ayarlardan açın ya da numarayı aşağıya yazın.')
            : t('Kamera açılamadı. Numarayı aşağıya yazın.')}
        </span>
      </p>
    );
  }
  return (
    <div className="scanner">
      <video ref={video} muted playsInline aria-label={t('Barkod kamerası')} />
      <p role="status">{status === 'starting' ? t('Kamera açılıyor…') : t('Barkodu çerçeveye getirin')}</p>
    </div>
  );
}

/** Veri tabanında eksik olan değerleri kullanıcı paketten tamamlar; eksik değer 0 sayılmaz. */
function CompleteForm({ product, onFood }: { product: OffProduct; onFood: (f: Food) => void }) {
  const [name, setName] = useState(product.name);
  const [values, setValues] = useState(() =>
    Object.fromEntries((Object.keys(LABELS) as (keyof Nutrients)[]).map((k) => [k, toInputNumber(product.per100[k])])) as Record<keyof Nutrients, string>,
  );
  const [errors, setErrors] = useState<Partial<Record<keyof Nutrients | 'name' | 'total', string>>>({});
  const [saving, setSaving] = useState(false);
  const save = useSave();
  const answers = JSON.stringify([name, values]);
  const [initialAnswers] = useState(answers);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = t('Ürünün adını yazın.');
    const per100 = {} as Nutrients;
    for (const k of Object.keys(LABELS) as (keyof Nutrients)[]) {
      const v = parseDecimal(values[k]);
      if (!(v >= 0 && v <= LABELS[k].max)) next[k] = t('Paketteki değeri girin.');
      else per100[k] = v;
    }
    if (per100.protein + per100.carb + per100.fat > 100.5) next.total = t('Protein, karbonhidrat ve yağ toplamı 100 g’ı geçemez.');
    setErrors(next);
    if (Object.keys(next).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus());
      return;
    }
    setSaving(true);
    if (await save(async () => onFood(await store(product, name.trim(), per100)))) return;
    setSaving(false);
    // Ekranın altındaki bildirim bu sayfanın arkasında kalır
    setErrors({ total: t('Kaydedilemedi. Yeniden deneyin.') });
  }

  return (
    <>
    <form onSubmit={submit} noValidate>
      <p className="note warn">
        <IconAlert />
        <span>
          {product.suspect
            ? t('Değerler birbirini tutmuyor. Paketin 100 g sütununa göre düzeltin.')
            : t('Eksik değerleri paketin 100 g sütunundan yazın.')}
        </span>
      </p>
      <div className="field">
        <label htmlFor="off-name">{t('Ürün adı')}</label>
        <input id="off-name" name="product-name" type="text" maxLength={200} autoComplete="off" value={name} aria-invalid={errors.name ? true : undefined} onChange={(e) => setName(e.target.value)} />
        {errors.name && <p className="error-text">{errors.name}</p>}
      </div>
      {(Object.keys(LABELS) as (keyof Nutrients)[]).map((k) => (
        <NumberField key={k} name={`off-${k}`} label={LABELS[k].label} unit={LABELS[k].unit} value={values[k]} error={errors[k]} onChange={(v) => setValues((s) => ({ ...s, [k]: v }))} />
      ))}
      <FieldError id="off-total-err">{errors.total}</FieldError>
      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 16 }} disabled={saving}>{t('Ürünü kaydet')}</button>
    </form>
    <SheetGuard dirty={answers !== initialAnswers && !saving} />
    </>
  );
}
