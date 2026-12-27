import { useLiveQuery } from 'dexie-react-hooks';
import { db, PERSONAL_TABLES } from '../lib/db';
import { t } from '../lib/i18n';
import { href } from '../lib/router';
import { movedAt, SITE } from '../lib/site';

/** Yalnız eski adreste: yeni adrese taşımayı önerir; taşındıysa oraya götürür ve burada sonradan eklenen kaydı haber verir. */
export function MoveBanner() {
  const at = movedAt();
  const state = useLiveQuery(async () => {
    // Birinde kayıt varsa taşınacak bir şey vardır; yalnız plan ya da not yazan da haberdar olsun
    const some = (await Promise.all([...PERSONAL_TABLES, 'foods' as const].map((name) => db.table(name).count()))).some((n) => n > 0);
    const later = at ? await import('../lib/move').then((m) => m.changedSince(at)) : 0;
    return { some, later };
  }, [at]);
  if (!state) return null;
  const move = state.some && (!at || state.later > 0);
  return (
    <div className="banner move" role="status">
      <span className="grow">
        {!state.some
          ? t('Tabak artık Yemilo. Yeni adresi: ziftbase.com/yemilo')
          : !at
            ? t('Tabak artık Yemilo. Kayıtlarınızı yeni adrese taşıyın.')
            : state.later > 0
              ? t('Taşıdıktan sonra burada {0} kayıt değişti. Onları da taşıyın.', state.later)
              : t('Kayıtlarınız taşındı. Artık yeni adresi kullanın.')}
      </span>
      {move ? (
        <a className="btn btn-secondary" href={href('/tasi')}>{t('Taşı')}</a>
      ) : (
        <a className="btn btn-secondary" href={SITE}>{t('Yemilo’yu aç')}</a>
      )}
    </div>
  );
}
