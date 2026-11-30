import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../lib/db';
import { addDays, isValidDateKey } from '../lib/dates';
import { fmt1, fmtDateLong, fmtKg, parseDecimal, toInputNumber } from '../lib/format';
import { deleteWeight, saveWeight } from '../lib/repo';
import { requestPersistence } from '../lib/storage';
import { AVG_MIN_COUNT, averageSeries, filterRange, rollingAverage, weeklyChange } from '../lib/weight';
import { WeightChart } from '../components/WeightChart';
import { NumberField } from '../components/Fields';
import { IconEdit, IconInfo, IconTrash } from '../components/Icons';
import { useToast } from '../components/Toast';
import type { WeightEntry } from '../lib/types';

type Range = 30 | 90 | 'all';

export function WeightScreen({ today }: { today: string }) {
  const entries = useLiveQuery(() => db.weights.orderBy('date').toArray(), []);
  const toast = useToast();
  const [date, setDate] = useState(today);
  const [kg, setKg] = useState('');
  const [error, setError] = useState<string>();
  const [range, setRange] = useState<Range>(30);

  const all = entries ?? [];
  const existing = all.find((e) => e.date === date);
  const latest = all[all.length - 1];
  const avgNow = useMemo(() => rollingAverage(all, today), [all, today]);
  const change = useMemo(() => weeklyChange(all, today), [all, today]);

  const inRange = useMemo(() => filterRange(all, today, range), [all, today, range]);
  const averages = useMemo(() => {
    const series = averageSeries(all);
    return inRange.length ? series.filter((a) => a.date >= inRange[0].date && a.date <= today) : [];
  }, [all, inRange, today]);
  const from = range === 'all' ? (inRange[0]?.date ?? today) : addDays(today, -(range - 1));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = parseDecimal(kg);
    if (!isValidDateKey(date) || date > today) {
      setError('Bugün ya da geçmiş bir tarih seçin.');
      return;
    }
    if (!Number.isFinite(v) || v < 20 || v > 400) {
      setError('20 ile 400 kg arasında bir değer girin (ör. 72,4).');
      document.getElementById('weight-kg')?.focus();
      return;
    }
    await saveWeight(date, Math.round(v * 10) / 10);
    void requestPersistence();
    toast.show(existing ? 'Kilo kaydı güncellendi.' : 'Kilo kaydedildi.');
    setKg('');
    setError(undefined);
    setDate(today);
  }

  async function remove(e: WeightEntry) {
    await deleteWeight(e.date);
    toast.show('Kilo kaydı silindi.', { actionLabel: 'Geri al', onAction: () => void saveWeight(e.date, e.kg) });
  }

  return (
    <>
      <header className="screen-head">
        <h1>Kilo</h1>
      </header>

      <form className="panel" onSubmit={submit} noValidate>
        <div className="grid-2">
          <NumberField id="weight-kg" name="weight" label="Kilo" unit="kg" value={kg} onChange={(v) => { setKg(v); setError(undefined); }} placeholder="ör. 72,4…" error={error} />
          <div className="field">
            <label htmlFor="weight-date">Tarih</label>
            <input id="weight-date" name="weight-date" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </div>
        </div>
        {existing && (
          <p className="hint" style={{ marginTop: 8 }}>
            Bu tarihte {fmtKg(existing.kg)} kaydı var; kaydederseniz üzerine yazılır.
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 14 }}>
          Kiloyu kaydet
        </button>
      </form>

      {entries === undefined ? null : all.length === 0 ? (
        <div className="empty" style={{ marginTop: 20 }}>
          <strong>Henüz kilo kaydı yok.</strong>
          <span>Haftada birkaç kez, tercihen sabah aynı koşullarda tartılmak eğilimi daha net gösterir.</span>
        </div>
      ) : (
        <>
          <section className="section" aria-labelledby="w-sum">
            <h2 id="w-sum" className="visually-hidden">
              Özet
            </h2>
            <dl className="stat-line panel">
              <div>
                <dt>Son ölçüm</dt>
                <dd>
                  {fmt1(latest.kg)}
                  <small>kg, {fmtDateLong(latest.date)}</small>
                </dd>
              </div>
              <div>
                <dt>7 günlük ortalama</dt>
                <dd>
                  {avgNow ? fmt1(avgNow.avg) : '–'}
                  <small>{avgNow ? `kg, ${avgNow.count} ölçüm` : `Son 7 günde en az ${AVG_MIN_COUNT} ölçüm gerekir`}</small>
                </dd>
              </div>
            </dl>
            {change && (
              <p style={{ marginTop: 10 }}>
                7 günlük ortalamanız bir hafta öncekine göre{' '}
                <strong className="num">
                  {change.diff === 0 ? 'değişmedi' : `${fmt1(Math.abs(change.diff))} kg ${change.diff < 0 ? 'azaldı' : 'arttı'}`}
                </strong>
                .
              </p>
            )}
            <p className="note" style={{ marginTop: 10 }}>
              <IconInfo />
              <span>
                Tartı günden güne su, tuz, sindirim ve döngüsel nedenlerle 1–2 kg oynayabilir. Tek günlük değişim yağ kaybı ya da artışı
                anlamına gelmez; eğilimi ortalamadan izleyin.
              </span>
            </p>
          </section>

          <section className="section" aria-labelledby="w-chart">
            <div className="section-head">
              <h2 id="w-chart">Grafik</h2>
            </div>
            <fieldset style={{ marginTop: 0, marginBottom: 12 }}>
              <legend className="visually-hidden">Zaman aralığı</legend>
              <div className="segmented">
                {([30, 90, 'all'] as Range[]).map((r) => (
                  <label key={String(r)}>
                    <input type="radio" name="range" checked={range === r} onChange={() => setRange(r)} />
                    {r === 'all' ? 'Tümü' : `${r} gün`}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="panel">
              {inRange.length === 0 ? (
                <p className="muted">Bu aralıkta ölçüm yok.</p>
              ) : (
                <WeightChart entries={inRange} averages={averages} from={from} to={today} />
              )}
            </div>
          </section>

          <section className="section" aria-labelledby="w-list">
            <div className="section-head">
              <h2 id="w-list">Ölçümler</h2>
              <span className="meta">{all.length} kayıt</span>
            </div>
            <ul className="list long-list">
              {[...all].reverse().map((e) => (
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
                      aria-label={`${fmtDateLong(e.date)} kaydını düzenle`}
                      onClick={() => {
                        setDate(e.date);
                        setKg(toInputNumber(e.kg));
                        window.scrollTo({ top: 0 });
                        document.getElementById('weight-kg')?.focus();
                      }}
                    >
                      <IconEdit />
                    </button>
                    <button type="button" className="icon-btn" aria-label={`${fmtDateLong(e.date)} kaydını sil`} onClick={() => remove(e)}>
                      <IconTrash />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
