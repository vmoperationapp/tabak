import { t } from '../lib/i18n';
import { ACTIVITY_LEVELS, BLOCK_REASON_TEXT, KCAL_PER_KG, type TargetResult } from '../lib/nutrition';
import { fmt0, fmt1, fmt2, fmtG, fmtKcal, toInputNumber } from '../lib/format';
import { href } from '../lib/router';
import { IconInfo } from './Icons';
import type { Activity } from '../lib/types';

/** Hedef sonucunu ve hesap adımlarını açıkça gösterir. */
export function TargetSummary({ result, activity }: { result: TargetResult; activity?: Activity }) {
  if (result.mode === 'none') {
    return (
      <div className="note info" role="status">
        <IconInfo />
        <div className="prose">
          <p>
            <strong>{t('{0} otomatik enerji hedefi ve kalori açığı hesaplanmaz.', result.blocked.map((b) => BLOCK_REASON_TEXT[b]).join(', '))}</strong>
          </p>
          <p>{t('Bu dönemde ihtiyaçlar kişiye özeldir. Sağlık uzmanınızın verdiği hedefleri aşağıdan elle girebilir ya da hedefsiz kayıt tutabilirsiniz.')}</p>
        </div>
      </div>
    );
  }
  const target = result.targets!;
  const d = result.details;
  return (
    <div className="panel" role="status" aria-live="polite">
      <p className="muted">{result.mode === 'manual' ? t('Elle girilen günlük hedef') : t('Tahmini günlük hedef')}</p>
      <p style={{ fontFamily: 'var(--font-display)', fontWeight: 750, fontSize: '2.2rem', lineHeight: 1.1 }} className="num">
        {fmtKcal(target.kcal)}
      </p>
      {result.hasMacroTargets && (
        <p className="num" style={{ marginTop: 4 }}>{t('Protein {0}, karbonhidrat {1}, yağ {2}', fmtG(target.protein), fmtG(target.carb), fmtG(target.fat))}</p>
      )}
      {result.notes.map((n) => (
        <p key={n} className="note" style={{ marginTop: 10 }}>
          <IconInfo />
          <span>{n}</span>
        </p>
      ))}
      {d && (
        <details className="explain">
          <summary>{t('Nasıl hesaplandı?')}</summary>
          <table>
            <tbody>
              <tr>
                <th scope="row">{t('Bazal metabolizma (Mifflin–St Jeor)')}</th>
                <td>{fmtKcal(d.bmr)}</td>
              </tr>
              <tr>
                <th scope="row">{t('Aktivite katsayısı{0}', activity ? ` (${ACTIVITY_LEVELS[activity].label})` : '')}</th>
                <td>× {toInputNumber(d.factor, 3)}</td>
              </tr>
              <tr>
                <th scope="row">{t('Tahmini toplam harcama')}</th>
                <td>{fmtKcal(d.tdee)}</td>
              </tr>
              {d.goal === 'lose' && (
                <tr>
                  <th scope="row">{t('Günlük açık (haftada {0} kg için ~{1} kcal; 1 kg ≈ {2} kcal)', fmt2(d.pace), fmt0(d.requestedDeficit), fmt0(KCAL_PER_KG))}</th>
                  <td>− {fmtKcal(d.appliedDeficit)}</td>
                </tr>
              )}
              <tr>
                <th scope="row">{t('Hedef (10’a yuvarlandı)')}</th>
                <td>{fmtKcal(target.kcal)}</td>
              </tr>
              <tr>
                <th scope="row">{t('Protein (kg başına {0} g, enerjinin %15–30’u)', fmt1(d.proteinPerKg))}</th>
                <td>{fmtG(target.protein)}</td>
              </tr>
              <tr>
                <th scope="row">{t('Yağ (enerjinin %30’u)')}</th>
                <td>{fmtG(target.fat)}</td>
              </tr>
              <tr>
                <th scope="row">{t('Karbonhidrat (kalan enerji)')}</th>
                <td>{fmtG(target.carb)}</td>
              </tr>
              <tr>
                <th scope="row">{t('Vücut kitle indeksi')}</th>
                <td>{fmt1(d.bmi)}</td>
              </tr>
            </tbody>
          </table>
          <p className="muted small" style={{ marginTop: 8 }}>{t('Denklemler grup ortalamalarına dayanır; kişisel harcama ±%10–20 farklı olabilir. Birkaç haftalık kilo eğiliminize göre hedefi uzmanınızla birlikte ayarlayın.')}{' '}<a href={href('/ayarlar/hakkinda')}>{t('Kaynaklar')}</a>
          </p>
        </details>
      )}
    </div>
  );
}
