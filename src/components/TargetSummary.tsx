import { ACTIVITY_LEVELS, BLOCK_REASON_TEXT, KCAL_PER_KG, type TargetResult } from '../lib/nutrition';
import { fmt0, fmt1, fmt2, fmtG, fmtKcal } from '../lib/format';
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
            <strong>{result.blocked.map((b) => BLOCK_REASON_TEXT[b]).join(', ')} otomatik enerji hedefi ve kalori açığı hesaplanmaz.</strong>
          </p>
          <p>Bu dönemde ihtiyaçlar kişiye özeldir. Sağlık uzmanınızın verdiği hedefleri aşağıdan elle girebilir ya da hedefsiz kayıt tutabilirsiniz.</p>
        </div>
      </div>
    );
  }
  const t = result.targets!;
  const d = result.details;
  return (
    <div className="panel" role="status" aria-live="polite">
      <p className="muted">{result.mode === 'manual' ? 'Elle girilen günlük hedef' : 'Tahmini günlük hedef'}</p>
      <p style={{ fontFamily: 'var(--font-display)', fontWeight: 750, fontSize: '2.2rem', lineHeight: 1.1 }} className="num">
        {fmtKcal(t.kcal)}
      </p>
      {result.hasMacroTargets && (
        <p className="num" style={{ marginTop: 4 }}>
          Protein {fmtG(t.protein)}, karbonhidrat {fmtG(t.carb)}, yağ {fmtG(t.fat)}
        </p>
      )}
      {result.notes.map((n) => (
        <p key={n} className="note" style={{ marginTop: 10 }}>
          <IconInfo />
          <span>{n}</span>
        </p>
      ))}
      {d && (
        <details className="explain">
          <summary>Nasıl hesaplandı?</summary>
          <table>
            <tbody>
              <tr>
                <th scope="row">Bazal metabolizma (Mifflin–St Jeor)</th>
                <td>{fmtKcal(d.bmr)}</td>
              </tr>
              <tr>
                <th scope="row">Aktivite katsayısı{activity ? ` (${ACTIVITY_LEVELS[activity].label})` : ''}</th>
                <td>× {String(d.factor).replace('.', ',')}</td>
              </tr>
              <tr>
                <th scope="row">Tahmini toplam harcama</th>
                <td>{fmtKcal(d.tdee)}</td>
              </tr>
              {d.goal === 'lose' && (
                <tr>
                  <th scope="row">
                    Günlük açık (haftada {fmt2(d.pace)} kg için ~{fmt0(d.requestedDeficit)} kcal; 1 kg ≈ {fmt0(KCAL_PER_KG)} kcal)
                  </th>
                  <td>− {fmtKcal(d.appliedDeficit)}</td>
                </tr>
              )}
              <tr>
                <th scope="row">Hedef (10’a yuvarlandı)</th>
                <td>{fmtKcal(t.kcal)}</td>
              </tr>
              <tr>
                <th scope="row">Protein (kg başına {fmt1(d.proteinPerKg)} g, enerjinin %15–30’u)</th>
                <td>{fmtG(t.protein)}</td>
              </tr>
              <tr>
                <th scope="row">Yağ (enerjinin %30’u)</th>
                <td>{fmtG(t.fat)}</td>
              </tr>
              <tr>
                <th scope="row">Karbonhidrat (kalan enerji)</th>
                <td>{fmtG(t.carb)}</td>
              </tr>
              <tr>
                <th scope="row">Vücut kitle indeksi</th>
                <td>{fmt1(d.bmi)}</td>
              </tr>
            </tbody>
          </table>
          <p className="muted small" style={{ marginTop: 8 }}>
            Denklemler grup ortalamalarına dayanır; kişisel harcama ±%10–20 farklı olabilir. Birkaç haftalık kilo eğiliminize göre hedefi
            uzmanınızla birlikte ayarlayın. <a href={href('/ayarlar/hakkinda')}>Kaynaklar</a>
          </p>
        </details>
      )}
    </div>
  );
}
