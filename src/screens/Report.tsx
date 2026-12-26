import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { itemName } from '../data/foodNames';
import { db } from '../lib/db';
import { isValidDateKey } from '../lib/dates';
import { saveFile } from '../lib/download';
import { mealsToCsv } from '../lib/csv';
import { fmtDateLong, fmtDateShort, fmtG, fmtKcal, fmtKg, fmtMl, fmtMonth, fmtPct } from '../lib/format';
import { buildReport, monthPeriod, shiftPeriod, weekPeriod, type Period } from '../lib/report';
import { href } from '../lib/router';
import { MealMark } from '../components/Plate';
import { MEAL_TYPE_LABELS } from '../lib/suggestions';
import { useProfile, useTargets } from '../hooks/useData';
import { useToast } from '../components/Toast';
import { BackHead } from '../components/BackHead';
import { DayBars } from '../components/DayBars';
import { MicroTable } from '../components/MicroTable';
import { IconChevronLeft, IconChevronRight, IconDownload, IconInfo } from '../components/Icons';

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
    const name = `tabak-ogunler-${period.from}_${period.to}.csv`;
    try {
      await saveFile(new File([mealsToCsv(data.meals)], name, { type: 'text/csv;charset=utf-8' }));
      toast.show(t('Tablo hazırlandı: {0}', name));
    } catch {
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

      <div className="date-nav" style={{ margin: '18px 0 10px' }}>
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
          <span>{t('Öğün ekledikçe ortalamalar burada görünür.')}</span>
        </div>
      ) : (
        <>
          <DayBars days={report.days} target={target} />

          <section className="section" aria-labelledby="avg-h">
            <h2 id="avg-h">{t('Günlük ortalama')}</h2>
            <p className="muted" style={{ marginTop: 4 }}>{t('Yalnız öğün kaydı olan {0} günden hesaplandı; boş günler ve bitmemiş bugün katılmaz.', report.countedDays)}</p>
            <dl className="stat-line">
              <div>
                <dt>{t('Enerji')}</dt>
                <dd>
                  {fmtKcal(report.avg.kcal)}
                  {target ? <small>{t('güncel hedef {0}', fmtKcal(target))}</small> : null}
                </dd>
              </div>
              <div>
                <dt>{t('Protein')}</dt>
                <dd>{fmtG(report.avg.protein)}</dd>
              </div>
              <div>
                <dt>{t('Karb.')}</dt>
                <dd>{fmtG(report.avg.carb)}</dd>
              </div>
              <div>
                <dt>{t('Yağ')}</dt>
                <dd>{fmtG(report.avg.fat)}</dd>
              </div>
            </dl>
            {report.macroShare && (
              <>
                <div className="macro-stack" aria-hidden="true">
                  <span style={{ flexGrow: report.macroShare.protein, background: 'var(--protein)' }} />
                  <span style={{ flexGrow: report.macroShare.carb, background: 'var(--karb)' }} />
                  <span style={{ flexGrow: report.macroShare.fat, background: 'var(--yag)' }} />
                </div>
                <p className="muted small num" style={{ marginTop: 6 }}>
                  {t('Enerji dağılımı: protein {0}, karbonhidrat {1}, yağ {2}.', fmtPct(report.macroShare.protein), fmtPct(report.macroShare.carb), fmtPct(report.macroShare.fat))}
                </p>
              </>
            )}
          </section>

          <section className="section" aria-labelledby="bymeal-h">
            <h2 id="bymeal-h">{t('Öğünlere göre')}</h2>
            <ul className="list" style={{ marginTop: 10 }}>
              {report.byMeal.map((m) => (
                <li key={m.type} className="list-row">
                  <MealMark type={m.type} />
                  <span className="grow">{MEAL_TYPE_LABELS[m.type]}</span>
                  <span className="sub num">{fmtPct(m.share)}</span>
                  <span className="end">{fmtKcal(m.kcal)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="section" aria-labelledby="top-h">
            <h2 id="top-h">{t('En çok enerji aldığınız yemekler')}</h2>
            <ul className="list" style={{ marginTop: 10 }}>
              {report.topFoods.map((f) => (
                <li key={f.foodId} className="list-row">
                  <span className="grow">
                    <span className="title" style={{ display: 'block' }}>{itemName(f)}</span>
                    <span className="sub num">{t('{0} kez', f.times)}</span>
                  </span>
                  <span className="end">{fmtPct(f.share)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="section" aria-labelledby="ww-h">
            <h2 id="ww-h">{t('Su ve kilo')}</h2>
            <ul className="list" style={{ marginTop: 10 }}>
              <li className="list-row">
                <span className="grow">
                  {t('Su')}
                  {report.waterDays > 0 && <span className="sub" style={{ display: 'block' }}>{t('{0} gün ortalaması', report.waterDays)}</span>}
                </span>
                <span className="end">{report.waterAvg === null ? t('Kayıt yok') : fmtMl(report.waterAvg)}</span>
              </li>
              <li className="list-row">
                <span className="grow">
                  {t('Kilo (7 günlük ortalama)')}
                  <span className="sub" style={{ display: 'block' }}>{t('{0} ölçüm', report.weightCount)}</span>
                </span>
                <span className="end num">{report.weight ? `${fmtKg(report.weight.first)} → ${fmtKg(report.weight.last)}` : t('Yeterli ölçüm yok')}</span>
              </li>
            </ul>
          </section>

          <section className="section" aria-labelledby="micro-h">
            <h2 id="micro-h">{t('Lif, vitamin ve mineraller')}</h2>
            <p className="muted" style={{ margin: '4px 0 10px' }}>{t('Günlük ortalama. “Veri” sütunu, aldığınız enerjinin yüzde kaçında bu değerin bilindiğini gösterir; bilinmeyen yemekler toplama girmez.')}</p>
            <MicroTable data={report.micros} profile={profile} caption={t('Günlük ortalama lif, vitamin ve mineral')} />
            <p className="note" style={{ marginTop: 12 }}>
              <IconInfo />
              <span>{t('Referanslar EFSA’nın sağlıklı yetişkin değerleridir. Bu tablo yaklaşık bir özettir; eksiklik teşhisi koymaz ve takviye önermez.')}</span>
            </p>
          </section>

          <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 22 }} onClick={exportCsv}>
            <IconDownload /> {t('Öğünleri tabloya aktar (CSV)')}
          </button>
          <p className="hint" style={{ marginTop: 8 }}>{t('Dosya cihazınıza iner; Excel veya Google E-Tablolar’da açılır. {0} – {1} arasındaki öğünleri içerir.', fmtDateLong(period.from), fmtDateLong(period.to))}</p>
        </>
      )}
    </>
  );
}
