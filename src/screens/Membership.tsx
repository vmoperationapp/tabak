import { t } from '../lib/i18n';
import { PAID_FEATURES } from '../lib/membership';
import { BackHead } from '../components/BackHead';
import { IconCheck, IconInfo } from '../components/Icons';
import { LargePhoto } from '../components/Dish';

/**
 * Üyelik ekranının TASLAĞI. `MEMBERSHIP_ENABLED` açılmadan yalnız geliştirme sürümünde görünür (App.tsx); fiyat ve satın alma yoktur.
 * Metin docs/uyelik-mimarisi.md ilkelerini izler: bugünkü özelliklerin hiçbiri ücretliye alınmaz.
 */
export function MembershipScreen() {
  return (
    <>
      <BackHead to="/ayarlar" toLabel={t('Ayarlar')} title={t('Üyelik')} />
      <p className="note" style={{ marginBottom: 16 }}>
        <IconInfo />
        <span>{t('Tasarım taslağı. Uygulamada görünmez; hesap, fiyat ve satın alma yoktur.')}</span>
      </p>

      <section className="plan-card" aria-labelledby="free-h">
        <h2 id="free-h">{t('Ücretsiz')}</h2>
        <p>{t('Bugün kullandığınız her şey. Süresi yok, reklamı yok.')}</p>
        <ul className="ticks">
          {[t('Öğün, su, kilo, plan, tarif ve raporlar'), t('Barkod ve cihazda çalışan fotoğraf önerisi'), t('Yedek alma, geri yükleme ve silme')].map((x) => (
            <li key={x}>
              <IconCheck />
              <span>{x}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="plan-card on-forest" aria-labelledby="prem-h">
        <LargePhoto id="imam-bayildi" className="plan-dish" />
        <h2 id="prem-h">{t('Premium')}</h2>
        <p>{t('Yalnız sunucu gideri olan yeni özellikler.')}</p>
        <ul className="ticks">
          <li>
            <IconCheck />
            <span>{t('Bulutta ayrıntılı tabak analizi: ayda {0} fotoğraf. Her fotoğraf için ayrı onay istenir.', PAID_FEATURES.cloudPhoto.premium)}</span>
          </li>
          <li>
            <IconCheck />
            <span>{t('{0} cihaza kadar uçtan uca şifreli eşitleme', PAID_FEATURES.sync.premium)}</span>
          </li>
        </ul>
        <button type="button" className="btn btn-primary btn-big btn-block" disabled>{t('Henüz satışta değil')}</button>
      </section>

      <section className="section prose">
        <h2>{t('Değişmeyenler')}</h2>
        <p>{t('Üyelik bitince kayıtlarınız kilitlenmez; cihazınızda kalır ve yedeğini alabilirsiniz. Sağlık kayıtlarınız üyelik sunucusuna gitmez. Kalori hedefi ve güvenlik kuralları her üyelikte aynıdır.')}</p>
      </section>
    </>
  );
}
