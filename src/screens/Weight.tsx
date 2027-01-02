import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { db } from '../lib/db';
import { addDays, isValidDateKey } from '../lib/dates';
import { fmt1, fmtDateLong, fmtKg, getUnits, kgFromUnit, kgInUnit, parseDecimal, toInputNumber, weightUnit } from '../lib/format';
import { keepFocus } from '../lib/focus';
import { deleteWeight, saveWeight } from '../lib/repo';
import { requestPersistence } from '../lib/storage';
import { AVG_MIN_COUNT, averageSeries, filterRange, KG_RANGE, okKg, rollingAverage, weeklyChange } from '../lib/weight';
import { useSave } from '../hooks/useSave';
import { WeightImportSheet } from '../components/WeightImportSheet';
import { WeightChart } from '../components/WeightChart';
import { NumberField, UnitPicker } from '../components/Fields';
import { IconEdit, IconInfo, IconTrash, IconUpload } from '../components/Icons';
import { useToast } from '../components/Toast';
import type { WeightEntry } from '../lib/types';

type Range = 30 | 90 | 'all';

/** Listede ilk görünen ölçüm sayısı */
const LATEST = 10;

export function WeightScreen({ today }: { today: string }) {
  const entries = useLiveQuery(() => db.weights.orderBy('date').toArray(), []);
  const toast = useToast();
  const save = useSave();
  const list = useRef<HTMLUListElement>(null);
  const [units, setUnits] = useState(getUnits);
  // Tarih elle seçilmediyse bugündür; ekran gece yarısını geçerse sabah tartısı dünün üzerine yazılmasın
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const [kg, setKg] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [range, setRange] = useState<Range>(30);
  const [importOpen, setImportOpen] = useState(false);
  const [listAll, setListAll] = useState(false);

  const all = entries ?? [];
  const existing = all.find((e) => e.date === date);
  const latest = all[all.length - 1];
  const avgNow = useMemo(() => rollingAverage(all, today), [all, today]);
  const change = useMemo(() => weeklyChange(all, today), [all, today]);
  // Ekrandaki basamağa yuvarlanır: 0,03 kg fark "0 kg arttı" diye yazılmasın
  const diff = change ? Math.round(kgInUnit(change.diff) * 10) / 10 : 0;

  const inRange = useMemo(() => filterRange(all, today, range), [all, today, range]);
  const averages = useMemo(() => {
    const series = averageSeries(all);
    return inRange.length ? series.filter((a) => a.date >= inRange[0].date && a.date <= today) : [];
  }, [all, inRange, today]);
  const from = range === 'all' ? (inRange[0]?.date ?? today) : addDays(today, -(range - 1));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = kgFromUnit(parseDecimal(kg));
    if (!isValidDateKey(date) || date > today) {
      setError(t('Bugün ya da geçmiş bir tarih seçin.'));
      return;
    }
    if (!okKg(v)) {
      setError(t('{0} arasında bir kilo girin.', KG_RANGE[units]));
      document.getElementById('weight-kg')?.focus();
      return;
    }
    setBusy(true);
    const ok = await save(() => saveWeight(date, v));
    setBusy(false);
    if (!ok) return;
    void requestPersistence();
    if (existing) {
      const { kg: old } = existing;
      toast.show(t('{0} yerine {1} yazıldı.', fmtKg(old), fmtKg(v)), { actionLabel: t('Geri al'), onAction: () => void save(() => saveWeight(date, old)) });
    } else toast.show(t('Kilo kaydedildi.'));
    setKg('');
    setError(undefined);
    setPicked(null);
  }

  async function remove(e: WeightEntry, from: Element) {
    keepFocus(from);
    if (!(await save(() => deleteWeight(e.date)))) return;
    toast.show(t('Kilo kaydı silindi.'), { actionLabel: t('Geri al'), onAction: () => void save(() => saveWeight(e.date, e.kg)) });
  }

  return (
    <>
      <header className="screen-head">
        <h1>{t('Kilo')}</h1>
      </header>

      {latest && (
        <section className="weight-lead" aria-labelledby="w-sum">
          <h2 id="w-sum" className="visually-hidden">{t('Özet')}</h2>
          <dl className="stat-line">
            <div>
              <dt>{t('Son ölçüm')}</dt>
              <dd>
                {fmt1(kgInUnit(latest.kg))} <span className="unit">{weightUnit()}</span>
                <small>{fmtDateLong(latest.date)}</small>
              </dd>
            </div>
            <div>
              <dt>{t('7 günlük ortalama')}</dt>
              <dd>
                {avgNow ? fmt1(kgInUnit(avgNow.avg)) : '–'} {avgNow && <span className="unit">{weightUnit()}</span>}
                <small>{avgNow ? t('{0} ölçüm', avgNow.count) : t('Son 7 günde en az {0} ölçüm gerekir', AVG_MIN_COUNT)}</small>
              </dd>
            </div>
          </dl>
          {change && (
            <p>{t('7 günlük ortalamanız bir hafta öncekine göre')}{' '}<strong className="num">
                {diff === 0 ? t('değişmedi') : `${fmt1(Math.abs(diff))} ${weightUnit()} ${diff < 0 ? t('azaldı') : t('arttı')}`}
              </strong>
              .
            </p>
          )}
        </section>
      )}

      <form className="panel" onSubmit={submit} noValidate>
        <div className="grid-2 kg-date">
          <NumberField id="weight-kg" name="weight" label={t('Kilo')} unit={weightUnit()} value={kg} onChange={(v) => { setKg(v); setError(undefined); }} placeholder={t('ör. {0}…', toInputNumber(units === 'us' ? 159.6 : 72.4))} error={error} />
          <div className="field">
            <label htmlFor="weight-date">{t('Tarih')}</label>
            <input id="weight-date" name="weight-date" type="date" value={date} max={today} onChange={(e) => e.target.value && setPicked(e.target.value)} />
          </div>
        </div>
        {existing && (
          <p className="hint" style={{ marginTop: 8 }}>{t('Bu gün için {0} kayıtlı. Kaydederseniz onun yerine geçer.', fmtKg(existing.kg))}</p>
        )}
        <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 14 }} disabled={busy}>{t('Kiloyu kaydet')}</button>
      </form>

      {entries === undefined ? null : all.length === 0 ? (
        <div className="empty" style={{ marginTop: 20 }}>
          <strong>{t('Henüz kilo kaydı yok.')}</strong>
          <span>{t('Sabahları, haftada birkaç kez tartılmanız yeterli.')}</span>
        </div>
      ) : (
        <>
          <section style={{ marginTop: 18 }} aria-label={t('Tartı hakkında')}>
            <p className="note" style={{ marginTop: 10 }}>
              <IconInfo />
              <span>{t('Tek günlük değişim yağ kaybı ya da artışı anlamına gelmez; ortalamayı izleyin.')}</span>
            </p>
          </section>

          <section className="section" aria-labelledby="w-chart">
            <div className="section-head">
              <h2 id="w-chart">{t('Grafik')}</h2>
            </div>
            <fieldset style={{ marginTop: 0, marginBottom: 12 }}>
              <legend className="visually-hidden">{t('Zaman aralığı')}</legend>
              <div className="segmented">
                {([30, 90, 'all'] as Range[]).map((r) => (
                  <label key={String(r)}>
                    <input type="radio" name="range" checked={range === r} onChange={() => setRange(r)} />
                    {r === 'all' ? t('Tümü') : t('{0} gün', r)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="panel">
              {inRange.length === 0 ? (
                <p className="muted">{t('Bu aralıkta ölçüm yok.')}</p>
              ) : (
                <WeightChart entries={inRange} averages={averages} from={from} to={today} />
              )}
            </div>
          </section>

          <section className="section" aria-labelledby="w-list">
            <div className="section-head">
              <h2 id="w-list">{t('Ölçümler')}</h2>
              <span className="meta">{t('{0} kayıt', all.length)}</span>
            </div>
            <ul className="list long-list" ref={list}>
              {[...all].reverse().slice(0, listAll ? undefined : LATEST).map((e) => (
                <li key={e.date}>
                  <div className="list-row">
                    <span className="grow">
                      <span className="title" style={{ display: 'block' }}>
                        {fmtKg(e.kg)}
                      </span>
                      <span className="sub">{fmtDateLong(e.date, e.date.slice(0, 4) !== today.slice(0, 4))}</span>
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('{0} kaydını düzenle', fmtDateLong(e.date))}
                      onClick={() => {
                        setPicked(e.date);
                        setKg(toInputNumber(kgInUnit(e.kg)));
                        window.scrollTo({ top: 0 });
                        document.getElementById('weight-kg')?.focus();
                      }}
                    >
                      <IconEdit />
                    </button>
                    <button type="button" className="icon-btn" aria-label={t('{0} kaydını sil', fmtDateLong(e.date))} onClick={(ev) => remove(e, ev.currentTarget)}>
                      <IconTrash />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {all.length > LATEST && !listAll && (
              <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 10 }} onClick={() => {
                // Düğme kaybolunca odak yeni açılan ilk satıra geçer
                flushSync(() => setListAll(true));
                const row = list.current?.children[LATEST] as HTMLElement | undefined;
                if (row) row.tabIndex = -1;
                row?.focus({ preventScroll: true });
              }}>
                {t('Tümünü göster')}
              </button>
            )}
          </section>
        </>
      )}
      {entries && (
        <button type="button" className="btn btn-quiet" style={{ marginTop: 16 }} onClick={() => setImportOpen(true)}>
          <IconUpload /> {t('Kilo kayıtlarını içe aktar')}
        </button>
      )}
      <UnitPicker
        value={units}
        onChange={(u) => {
          setUnits(u);
          setKg('');
        }}
      />
      <WeightImportSheet open={importOpen} today={today} onClose={() => setImportOpen(false)} />
    </>
  );
}
