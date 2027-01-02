import { t } from '../lib/i18n';
import { href } from '../lib/router';
import { onOldSite } from '../lib/site';

/**
 * Uygulamanın cihaz dışına yaptığı her istek burada yazılıdır; yeni bir istek eklenirse bu sayfa da güncellenir.
 * Mağazadaki sayfa (public/privacypolicy.html) aynı bilgiyi iki dilde verir: biri değişirse öteki de değişir.
 */
export function PrivacyScreen() {
  return (
    <div className="prose">
      <p>{t('Kayıtlarınız telefonunuzda kalır. Hesap, reklam ve kullanım takibi yoktur.')}</p>

      <section className="prose">
        <h2>{t('Ne saklanır?')}</h2>
        <ul>
          <li>{t('Profil, öğün, fotoğraf, su, kilo, not ve hata kayıtları yalnız bu cihazda durur, başka cihazla paylaşılmaz.')}</li>
          <li>{t('Hastalık adı, tahlil ve ilaç sorulmaz. Yaş ve hamilelik gibi yanıtlar yalnız hedef hesabı içindir.')}</li>
        </ul>
      </section>

      <section className="prose">
        <h2>{t('Cihazdan dışarı ne gider?')}</h2>
        <ul>
          {!__NATIVE__ && <li><strong>{t('Uygulamayı açarken:')}</strong>{' '}{onOldSite ? t('dosyalar GitHub’dan gelir. GitHub IP adresinizi görür, kayıtlarınızı görmez.') : t('dosyalar Cloudflare’den gelir. Cloudflare IP adresinizi görür, kayıtlarınızı görmez. Sayfa açılamazsa tarayıcınız hatayı Cloudflare’e bildirebilir.')}</li>}
          {!__NATIVE__ && <li><strong>{t('Kayıtlarınızı eski adresten taşırsanız:')}</strong>{' '}{t('kayıtlar tarayıcınızın içinde aktarılır, internete gönderilmez.')}</li>}
          <li><strong>{t('Barkod aradığınızda:')}</strong>{' '}{t('yalnız barkod numarası Open Food Facts’e gider.')}</li>
          {!__NATIVE__ && <li><strong>{t('İnternetsiz incelemeyi ya da etiket okumayı açarsanız:')}</strong>{' '}{t('dosyaları uygulamanın adresinden bir kez iner. Fotoğraf telefonda incelenir.')}</li>}
          <li><strong>{t('Fotoğrafı internette incelemeyi açarsanız:')}</strong>{' '}{t('öğüne eklediğiniz fotoğraf Cloudflare’e gider, yemekler bulununca silinir; yapay zekâ eğitiminde kullanılmaz. Adınız ve kayıtlarınız gitmez. Ayarlar’dan kapatabilirsiniz.')}</li>
          <li><strong>{t('Söyleyerek eklerseniz:')}</strong>{' '}{t('ses cihazda çözülür. Gerekirse konuşma paketini tarayıcınız, sizin izninizle, kendi üreticisinden indirir.')}</li>
        </ul>
        <p>{t('Başka istek yapılmaz. Bu adresler de her web sitesi gibi IP adresinizi görür.')}</p>
      </section>

      <section className="prose">
        <h2>{t('İzinler')}</h2>
        <p>
          {__NATIVE__
            ? t('Kamera yalnız fotoğraf çekerken ve barkod okuturken kullanılır. Bildirim izni yalnız hatırlatıcı kurarsanız istenir. Konum ve rehber izni istenmez.')
            : t('Kamera yalnız fotoğraf çekerken ve barkod okuturken, mikrofon yalnız düğmesine dokununca kullanılır. Konum, rehber ve bildirim izni istenmez.')}
        </p>
        {__NATIVE__ && <p>{t('Siz isterseniz sağlık uygulamasından yalnız kilo ölçümleriniz okunur; oraya hiçbir şey yazılmaz. İzni telefonun ayarlarından kaldırabilirsiniz.')}</p>}
      </section>

      <section className="prose">
        <h2>{t('Kopyalama ve silme')}</h2>
        <ul>
          <li>{t('Kayıtlarınızı dosya olarak alabilir, isterseniz parolayla koruyabilirsiniz.')}</li>
          <li>{t('“Tüm kişisel kayıtları sil” her şeyi bu cihazdan kalıcı olarak siler; yalnız aldığınız yedekten geri gelir.')}</li>
          {!__NATIVE__ && <li>{t('Tarayıcı verilerini silmek kayıtlarınızı da siler.')}</li>}
        </ul>
        <a className="btn btn-secondary" href={href('/ayarlar/yedek')}>{t('Yedekleme ve silme')}</a>
      </section>
    </div>
  );
}
