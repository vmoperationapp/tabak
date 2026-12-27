import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { itemName } from '../data/foodNames';
import { db } from '../lib/db';
import { isValidDateKey } from '../lib/dates';
import { saveFile } from '../lib/download';
import { logError } from '../lib/errorLog';
import { mealsToCsv } from '../lib/csv';
import { fmt0, fmtDateShort, fmtG, fmtKcal, fmtKg, fmtMl, fmtMonth, fmtPct } from '../lib/format';
import { buildReport, monthPeriod, shiftPeriod, weekPeriod, type Period } from '../lib/report';
import { href } from '../lib/router';
import { Dish } from '../components/Dish';
import { MealMark } from '../components/Plate';
import { MEAL_TYPE_LABELS } from '../lib/suggestions';
import { useProfile, useTargets } from '../hooks/useData';
import { useToast } from '../components/Toast';
import { BackHead } from '../components/BackHead';
import { DayBars } from '../components/DayBars';
import { MicroTable } from '../components/MicroTable';
import { IconChevronLeft, IconChevronRight, IconDownload } from '../components/Icons';

const link = (p: Period, today: string) => {
  // Bugünü içeren dönemde bağlantı kısa kalır ve hafta ↔ ay geçişi bugünde kalır
  const anchor = p.from <= today && today <= p.to ? today : p.from;
  return `/rapor?tur=${p.kind === 'week' ? 'hafta' : 'ay'}&gun=${anchor}`;
};

export function ReportScreen({ today, query }: { today: string; query: URLSearchParams }) {
  const profile = useProfile();
  const targets = useTargets(profile);
  const toast = useToast();
  const raw = query.get('gun');
  const day = raw && isValidDateKey(raw) && raw <= today ? raw : today;
  const period = useMemo(() => (query.get('tur') === 'ay' ? monthPeriod(day) : weekPeriod(day)), [query, day]);

  const data = useLiveQuery(async () => {
    const [meals, water, weights] = await Promise.all([
      db.meals.where('date').between(period.from, period.to, true, true).toArray(),
      db.water.where('date').between(period.from, period.to, true, true).toArray(),
      db.weights.toArray(),
    ]);
    return { meals, water, weights };
  }, [period.from, period.to]);
  const report = useMemo(() => (data ? buildReport({ period, today, ...data }) : null), [data, period, today]);

  const target = targets?.targets?.kcal;
  const title = period.kind === 'week' ? `${fmtDateShort(period.from)} – ${fmtDateShort(period.to)}` : fmtMonth(period.from.slice(0, 7));
  const other = period.kind === 'week' ? monthPeriod(day) : weekPeriod(day);
  const next = shiftPeriod(period, 1);

  async function exportCsv() {
    if (!data) return;
    const name = `yemilo-ogunler-${period.from}_${period.to}.csv`;
    try {
      await saveFile(new File([mealsToCsv(data.meals)], name, { type: 'text/csv;charset=utf-8' }));
      toast.show(t('Tablo hazırlandı: {0}', name));
    } catch (e) {
      void logError(e);
      toast.show(t('Tablo oluşturulamadı. Tekrar deneyin.'));
    }
  }

  return (
    <>
      <BackHead to="/gecmis" toLabel={t('Geçmiş')} title={t('Rapor')} />
      <nav className="segmented as-links" aria-label={t('Rapor dönemi')}>
        <a href={href(link(period.kind === 'week' ? period : other, today))} aria-current={period.kind === 'week' ? 'page' : undefined}>{t('Hafta')}</a>
        <a href={href(link(period.kind === 'month' ? period : other, today))} aria-current={period.kind === 'month' ? 'page' : undefined}>{t('Ay')}</a>
      </nav>

      <div className="date-nav period">
        <h2 className="date-title">{title}</h2>
        <nav className="arrows" aria-label={t('Dönem değiştir')}>
          <a className="icon-btn" href={href(link(shiftPeriod(period, -1), today))} aria-label={t('Önceki dönem')}>
            <IconChevronLeft />
          </a>
          {next.from <= today ? (
            <a className="icon-btn" href={href(link(next, today))} aria-label={t('Sonraki dönem')}>
              <IconChevronRight />
            </a>
          ) : (
            <span className="icon-btn" aria-hidden="true" style={{ opacity: 0.35 }}>
              <IconChevronRight />
            </span>
          )}
        </nav>
      </div>

      {!report || profile === undefined ? (
        <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>
      ) : report.countedDays === 0 ? (
        <div className="empty">
          <strong>{t('Bu dönemde öğün kaydı yok.')}</strong>
        </div>
      ) : (
        <>
          <section className="lead" aria-labelledby="avg-h">
            <h2 id="avg-h">{report.todayOnly ? t('Bugün şu ana kadar') : t('Günlük ortalama')}</h2>
            <p className="big num">
              <strong>{fmt0(report.avg.kcal)}</strong> {t('kcal')}
            </p>
            <p className="muted">
              {[report.todayOnly ? '' : t('{0} günün ortalaması', report.countedDays), target ? t('Hedef {0}', fmtKcal(target)) : ''].filter(Boolean).join('. ')}
            </p>
            {report.singleMealDays > 0 && <p className="muted small">{t('{0} günde yalnız bir öğün var; ortalama düşük çıkabilir.', report.singleMealDays)}</p>}
          </section>
          <div className="panel" style={{ marginTop: 18 }}>
            <DayBars days={report.days} target={target} />
          </div>

          <section className="section" aria-labelledby="macro-h">
            <h2 id="macro-h">{t('Makro besinler')}</h2>
            {report.macroShare && (
              <div className="macro-stack" aria-hidden="true">
                <span style={{ flexGrow: report.macroShare.protein, background: 'var(--protein)' }} />
                <span style={{ flexGrow: report.macroShare.carb, background: 'var(--karb)' }} />
                <span style={{ flexGrow: report.macroShare.fat, background: 'var(--yag)' }} />
              </div>
            )}
            <dl className="macro-key">
              {([['protein', t('Protein'), 'var(--protein)'], ['carb', t('Karbonhidrat'), 'var(--karb)'], ['fat', t('Yağ'), 'var(--yag)']] as const).map(([k, label, color]) => (
                <div key={k}>
                  <dt>
                    <span className="sw" style={{ background: color }} aria-hidden="true" />
                    {label}
                  </dt>
                  <dd>
                    {fmtG(report.avg[k])}
                    {report.macroShare && <small>{t('enerjinin {0}', fmtPct(report.macroShare[k]))}</small>}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="section" aria-labelledby="bymeal-h">
            <h2 id="bymeal-h">{t('Öğünlere göre')}</h2>
            <ul className="list" style={{ marginTop: 14 }}>
              {report.byMeal.map((m) => (
                <li key={m.type} className="list-row">
                  <MealMark type={m.type} />
                  <span className="grow">
                    <span className="title">{MEAL_TYPE_LABELS[m.type]}</span>
                    <span className="bar" aria-hidden="true">
                      <span style={{ transform: `scaleX(${m.share})` }} />
                    </span>
                  </span>
                  <span className="end">
                    {fmtKcal(m.kcal)}
                    <span className="sub" style={{ display: 'block' }}>{fmtPct(m.share)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="section" aria-labelledby="top-h">
            <h2 id="top-h">{t('Enerji nereden geldi')}</h2>
            <ul className="list" style={{ marginTop: 14 }}>
              {report.topFoods.map((f) => (
                <li key={f.foodId} className="list-row">
                  <Dish id={f.foodId} name={itemName(f)} d={48} />
                  <span className="grow">
                    <span className="name">{itemName(f)}</span>
                    <span className="sub num">{t('{0} kez', f.times)}</span>
                  </span>
                  <span className="end">{fmtPct(f.share)}</span>
                </li>
              ))}
            </ul>
          </section>

          {(report.waterAvg !== null || report.weight) && (
            <section className="section" aria-labelledby="ww-h">
              <h2 id="ww-h">{t('Su ve kilo')}</h2>
              <ul className="list" style={{ marginTop: 14 }}>
                {report.waterAvg !== null && (
                  <li className="list-row">
                    <span className="grow">
                      {t('Su')}
                      <span className="sub" style={{ display: 'block' }}>{t('{0} gün ortalaması', report.waterDays)}</span>
                    </span>
                    <span className="end">{fmtMl(report.waterAvg)}</span>
                  </li>
                )}
                {report.weight && (
                  <li className="list-row">
                    <span className="grow">
                      {t('Kilo (7 günlük ortalama)')}
                      <span className="sub" style={{ display: 'block' }}>{t('{0} ölçüm', report.weightCount)}</span>
                    </span>
                    <span className="end num">{`${fmtKg(report.weight.first)} → ${fmtKg(report.weight.last)}`}</span>
                  </li>
                )}
              </ul>
            </section>
          )}

          <details className="fold section">
            <summary>
              <h2>{t('Lif, vitamin ve mineraller')}</h2>
              <IconChevronRight className="chev" />
            </summary>
            <MicroTable data={report.micros} profile={profile} caption={t('Günlük ortalama lif, vitamin ve mineral')} />
            <p className="muted small" style={{ marginTop: 10 }}>{t('Referans, sağlıklı yetişkin içindir (EFSA). Yaklaşık bir özettir; eksiklik teşhisi değildir.')}</p>
          </details>

          <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 22 }} onClick={exportCsv}>
            <IconDownload /> {t('Öğünleri tabloya aktar (CSV)')}
          </button>
        </>
      )}
    </>
  );
}
