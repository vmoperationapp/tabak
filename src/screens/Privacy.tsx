import { t } from '../lib/i18n';
import { href } from '../lib/router';
import { onOldSite } from '../lib/site';

/** Uygulamanın cihaz dışına yaptığı her istek burada yazılıdır; yeni bir istek eklenirse bu sayfa da güncellenir. */
export function PrivacyScreen() {
  return (
    <div className="prose">
      <p>{t('Kısacası: kayıtlarınız telefonunuzda kalır. Hesap, sunucu, reklam ve kullanım takibi yoktur.')}</p>

      <section className="prose">
        <h2>{t('Neler saklanır, nerede?')}</h2>
        <ul>
          <li>{t('Profil, öğün, fotoğraf, su, kilo ve notlarınız yalnızca bu cihazın tarayıcı veritabanında (IndexedDB) saklanır.')}</li>
          <li>{t('Hastalık adı, tahlil veya ilaç bilgisi sorulmaz. Yaş, hamilelik gibi yanıtlar yalnız otomatik hedefin uygun olup olmadığına karar vermek için kullanılır.')}</li>
          <li>{t('Beklenmeyen bir hata olursa teknik kaydı yine bu cihazda tutulur, kimseye gönderilmez.')}</li>
          <li>{t('Aynı bağlantıyı açan herkes kendi cihazında kendi kayıtlarını görür; kayıtlar cihazlar arasında paylaşılmaz.')}</li>
        </ul>
      </section>

      <section className="prose">
        <h2>{t('Cihazdan dışarı ne gider?')}</h2>
        <ul>
          {!__NATIVE__ && <li><strong>{t('Uygulamayı açarken:')}</strong>{' '}{onOldSite ? t('dosyalar GitHub Pages’ten gelir. GitHub, her web barındırıcısı gibi IP adresinizi görür; kayıtlarınızı görmez.') : t('dosyalar ziftbase.com adresinden, Cloudflare’in sunucularından gelir. Cloudflare, her web barındırıcısı gibi IP adresinizi görür; kayıtlarınızı görmez. Sayfa açılamazsa tarayıcınız bu hatayı Cloudflare’e bildirebilir.')}</li>}
          {!__NATIVE__ && <li><strong>{t('Kayıtlarınızı eski adresten taşırsanız:')}</strong>{' '}{t('kayıtlar aynı tarayıcıda bir sayfadan ötekine verilir, internete gönderilmez.')}</li>}
          <li><strong>{t('Barkod aradığınızda:')}</strong>{' '}{t('yalnız barkod numarası Open Food Facts’e gider.')}</li>
          {!__NATIVE__ && <li><strong>{t('Fotoğraftan öneriyi açarsanız:')}</strong>{' '}{t('model dosyası da uygulamayla aynı yerden, bir kez indirilir. Fotoğrafınız gönderilmez, cihazınızda incelenir.')}</li>}
          <li><strong>{t('Söyleyerek eklerseniz:')}</strong>{' '}{t('ses cihazda çözülür. Konuşma paketi eksikse, siz isterseniz onu uygulama değil tarayıcınız kendi üreticisinden indirir.')}</li>
        </ul>
        <p>{t('Bunların dışında istek yapılmaz. Bu isteklerde karşı taraf, her web sitesi gibi IP adresinizi görür.')}</p>
      </section>

      <section className="prose">
        <h2>{t('İzinler')}</h2>
        <p>
          {__NATIVE__
            ? t('Kamera yalnız siz fotoğraf çekerken veya barkod okuturken kullanılır. Bildirim izni yalnız hatırlatıcı kurarsanız, kilo okuma izni yalnız sağlık uygulamasından kilo almak isterseniz sorulur. Konum ve rehber izni istenmez.')
            : t('Kamera yalnız siz fotoğraf çekerken veya barkod okuturken, mikrofon yalnız siz mikrofon düğmesine dokununca kullanılır. Konum, rehber ve bildirim izni istenmez.')}
        </p>
      </section>

      <section className="prose">
        <h2>{t('Kopyalama ve silme')}</h2>
        <ul>
          <li>{t('Bütün kayıtlarınızı dosya olarak alabilir, isterseniz parolayla şifreleyebilirsiniz. Dosyayı nereye koyduğunuz size kalır.')}</li>
          <li>{t('“Tüm kişisel kayıtları sil” her şeyi bu cihazdan kalıcı olarak siler. Hesap olmadığı için başka bir yerde kopya kalmaz; geri getirmenin tek yolu sizin aldığınız yedektir.')}</li>
          <li>{t('Tarayıcı verilerini silmek kayıtlarınızı da siler. Düzenli yedek alın.')}</li>
        </ul>
        <a className="btn btn-secondary" href={href('/ayarlar/yedek')}>{t('Yedekleme ve silme')}</a>
      </section>
    </div>
  );
}
