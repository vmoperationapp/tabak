import { t } from '../lib/i18n';
import { href } from '../lib/router';

export function NotFound() {
  return (
    <div className="empty" style={{ marginTop: 24 }}>
      <h1>{t('Sayfa bulunamadı')}</h1>
      <span>{t('Bağlantı eski ya da hatalı olabilir.')}</span>
      <a className="btn btn-primary" href={href('/')}>{t('Bugün ekranına dön')}</a>
    </div>
  );
}
