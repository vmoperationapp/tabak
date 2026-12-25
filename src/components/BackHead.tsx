import { t } from '../lib/i18n';
import { href } from '../lib/router';
import { IconChevronLeft } from './Icons';

/** Alt ekranların başlığı: geri bağlantısı ve ekran adı */
export function BackHead({ to, toLabel, title }: { to: string; toLabel: string; title: string }) {
  return (
    <>
      <header className="screen-head">
        <a className="back-link" href={href(to)}>
          <IconChevronLeft width={22} height={22} />
          <span className="visually-hidden">{t('Geri:')}{' '}</span>
          {toLabel}
        </a>
      </header>
      <h1 style={{ marginBottom: 14 }}>{title}</h1>
    </>
  );
}
