import { t } from '../lib/i18n';
import { BLOCK_REASON_TEXT, type TargetResult } from '../lib/nutrition';
import { fmt0, fmtG } from '../lib/format';
import { href } from '../lib/router';
import { IconInfo } from './Icons';

/** Hedef sonucu ve varsa sağlık notları. Hesabın nasıl yapıldığı ayrı sayfadadır. */
export function TargetSummary({ result }: { result: TargetResult }) {
  if (result.mode === 'none') {
    return (
      <div className="note info" role="status">
        <IconInfo />
        <div className="prose">
          <p>
            <strong>{t('{0} otomatik hedef ve kalori açığı hesaplanmaz.', BLOCK_REASON_TEXT[result.blocked[0]])}</strong>
          </p>
          <p>{t('Uzmanınızın verdiği hedefi elle girebilirsiniz.')}</p>
        </div>
      </div>
    );
  }
  const target = result.targets!;
  return (
    <div className="panel" role="status" aria-live="polite">
      <p className="muted">{result.mode === 'manual' ? t('Elle girilen günlük hedef') : t('Tahmini günlük hedef')}</p>
      <p className="big num">
        <strong>{fmt0(target.kcal)}</strong> {t('kcal')}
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
      {result.mode === 'auto' && (
        <p className="small" style={{ marginTop: 10 }}>
          <a href={href('/ayarlar/hakkinda')}>{t('Nasıl hesaplanır?')}</a>
        </p>
      )}
    </div>
  );
}
