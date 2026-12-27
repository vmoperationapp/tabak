import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { t } from '../lib/i18n';
import { href } from '../lib/router';
import { movedAt, SITE } from '../lib/site';

/** Yalnız eski adreste: yeni adrese taşımayı önerir; taşındıysa oraya götürür ve burada sonradan eklenen kaydı haber verir. */
export function MoveBanner() {
  const at = movedAt();
  const state = useLiveQuery(async () => {
    const some = (await Promise.all([db.profile.count(), db.meals.count(), db.water.count(), db.weights.count(), db.foods.count()])).some((n) => n > 0);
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
            ? t('Tabak artık Yemilo. Kayıtlarınızı yeni adresine taşıyın; buradakiler silinmez.')
            : state.later > 0
              ? t('Taşıdıktan sonra burada {0} kayıt eklendi veya değişti. Onları da taşıyın.', state.later)
              : t('Kayıtlarınız Yemilo’ya taşındı. Bundan sonra yeni adresi kullanın.')}
      </span>
      {move ? (
        <a className="btn btn-secondary" href={href('/tasi')}>{t('Taşı')}</a>
      ) : (
        <a className="btn btn-secondary" href={SITE}>{t('Yemilo’yu aç')}</a>
      )}
    </div>
  );
}
