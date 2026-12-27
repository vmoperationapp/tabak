import { useEffect, useRef, useState } from 'react';
import { lang, setLang, t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { backupFileName, createBackup, parseBackup } from '../lib/backup';
import { readEncrypted } from '../lib/crypt';
import { saveFile } from '../lib/download';
import { fmtDateLong } from '../lib/format';
import { mergeBackup, receiveRecords, sendRecords, type Counts, type Incoming, type Merged, type SendState } from '../lib/move';
import { href } from '../lib/router';
import { OLD_SITE, onOldSite, setMoved, SITE } from '../lib/site';
import { isStandalone, requestPersistence } from '../lib/storage';
import { getThemeChoice, setThemeChoice } from '../lib/theme';
import { BackHead } from '../components/BackHead';
import { IconAlert, IconCheck, IconDownload, IconInfo, IconUpload } from '../components/Icons';

const IOS = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

/**
 * iPhone ana ekrandaki her uygulamaya ayrı kayıt alanı verir. Oradan açılan yeni sayfa da ayrı bir pencerededir; kayıtlar ona taşınsa
 * kişi bir daha göremezdi. Bu yüzden ana ekrandan açıldıysa yalnız dosya yolu sunulur.
 */
const IOS_HOME = IOS && isStandalone();

export function MoveScreen() {
  return onOldSite ? <MoveOut /> : <MoveIn />;
}

function CountList({ c }: { c: Counts }) {
  const lines = [
    c.profile && t('Profil ve hedefler'),
    c.meals > 0 && t('{0} öğün', c.meals),
    c.photos > 0 && t('{0} öğün fotoğrafı', c.photos),
    c.water > 0 && t('{0} su kaydı', c.water),
    c.weights > 0 && t('{0} kilo ölçümü', c.weights),
    c.dayNotes > 0 && t('{0} gün notu', c.dayNotes),
    c.foods > 0 && t('{0} özel yemek veya tarif', c.foods),
    c.plans > 0 && t('{0} planlanmış öğün', c.plans),
    c.shopping > 0 && t('{0} alışveriş kalemi', c.shopping),
  ].filter((x): x is string => !!x);
  return (
    <ul className="move-list">
      {lines.map((x) => (
        <li key={x}>
          <IconCheck /> {x}
        </li>
      ))}
    </ul>
  );
}

function Problem({ title, errors }: { title: string; errors?: string[] }) {
  return (
    <div className="note warn" role="alert">
      <IconAlert />
      <div className="prose">
        <p>
          <strong>{title}</strong>
        </p>
        {!!errors?.length && (
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const SEND_TEXT: Record<'opening' | 'sending' | 'confirm', string> = {
  opening: t('Yemilo açılıyor…'),
  sending: t('Kayıtlar yeni sayfaya veriliyor…'),
  confirm: t('Kayıtlar Yemilo’ya ulaştı. Açılan sayfada onaylayın.'),
};

/** Eski adresteki yarı: kayıtları yeni adrese verir */
function MoveOut() {
  const counts = useLiveQuery(async (): Promise<Counts> => ({
    profile: (await db.profile.count()) > 0,
    meals: await db.meals.count(),
    photos: await db.photos.count(),
    water: await db.water.count(),
    weights: await db.weights.count(),
    dayNotes: await db.dayNotes.count(),
    foods: await db.foods.count(),
    plans: await db.plans.count(),
    shopping: await db.shopping.count(),
  }));
  const [state, setState] = useState<SendState | null>(null);
  const [saved, setSaved] = useState(false);
  const [fileErrors, setFileErrors] = useState<string[] | null>(null);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const send = () => {
    stop.current?.();
    stop.current = sendRecords((s) => {
      if (s.step === 'done') setMoved(s.at);
      setState(s);
    }, __APP_VERSION__);
  };
  const saveCopy = async () => {
    setFileErrors(null);
    try {
      const b = await createBackup({ personal: true, photos: true, appVersion: __APP_VERSION__ });
      const json = JSON.stringify(b);
      const check = parseBackup(json);
      if (!check.ok) return setFileErrors(check.errors);
      await saveFile(new File([json], backupFileName(b), { type: 'application/json' }), { share: IOS, title: t('Yemilo yedeği') });
      setSaved(true);
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setFileErrors([t('Yedek oluşturulamadı. Tekrar deneyin.')]);
    }
  };

  if (!counts) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;
  const busy = state?.step === 'opening' || state?.step === 'sending' || state?.step === 'confirm';

  const byWindow = (
    <section className="section" aria-labelledby="mv-win" key="win">
      <h2 id="mv-win">{IOS ? t('Safari’de kullanacaksanız: tek dokunuşla') : t('Tek dokunuşla taşı')}</h2>
      <p className="muted">{t('Yemilo yeni bir sayfada açılır ve kayıtlarınızı buradan alır. Hiçbir şey internete gönderilmez.')}</p>
      {state?.step === 'done' ? (
        <>
          <p className="note info" role="status">
            <IconCheck />
            <span>{t('Taşındı. Yemilo bütün kayıtları tek tek karşılaştırıp doğruladı. Buradaki kopya duruyor.')}</span>
          </p>
          <a className="btn btn-primary btn-big btn-block" href={SITE}>{t('Yemilo’yu aç')}</a>
        </>
      ) : (
        <>
          <button type="button" className={`btn ${IOS ? 'btn-secondary' : 'btn-primary'} btn-big btn-block`} onClick={send} disabled={busy}>
            {busy ? t('Taşınıyor…') : t('Kayıtlarımı Yemilo’ya taşı')}
          </button>
          <div role="status">{busy && <p className="muted">{SEND_TEXT[state.step as 'opening']}</p>}</div>
          {state?.step === 'blocked' && <Problem title={t('Tarayıcı yeni sayfayı açtırmadı. Aşağıdaki gibi dosyayla taşıyın.')} />}
          {state?.step === 'silent' && <Problem title={t('Yeni sayfadan ses gelmedi. Açılmadıysa aşağıdaki gibi dosyayla taşıyın.')} />}
          {state?.step === 'closed' && <Problem title={t('Yemilo sayfası taşıma bitmeden kapandı. Buradaki kayıtlarınız duruyor; yeniden deneyin ya da dosyayla taşıyın.')} />}
          {state?.step === 'error' && <Problem title={t('Taşıma tamamlanamadı. Buradaki kayıtlarınız değişmedi.')} errors={state.errors} />}
        </>
      )}
    </section>
  );
  const byFile = (
    <section className="section" aria-labelledby="mv-file" key="file">
      <h2 id="mv-file">{IOS_HOME ? t('Dosyayla taşı') : IOS ? t('Ana ekrana ekleyecekseniz: dosyayla') : t('Olmazsa: dosyayla taşı')}</h2>
      {IOS && <p className="muted">{t('iPhone, ana ekrandaki uygulamanın kayıtlarını Safari’dekinden ayrı tutar. Bu yol ikisinde de çalışır.')}</p>}
      <ol className="move-steps">
        <li>
          <p>{t('Kayıtlarınızı dosya olarak kaydedin. Dosya sağlık bilgisi içerir; taşıdıktan sonra silebilirsiniz.')}</p>
          <button type="button" className={`btn ${IOS ? 'btn-primary' : 'btn-secondary'} btn-block`} onClick={saveCopy}>
            <IconDownload /> {saved ? t('Dosyayı yeniden kaydet') : t('Dosyayı kaydet')}
          </button>
          {fileErrors && <Problem title={t('Yedek oluşturulmadı, çünkü geri yüklenemezdi.')} errors={fileErrors} />}
        </li>
        <li>
          <p>
            {t('Yeni adresi açın:')} <a href={SITE}>ziftbase.com/yemilo</a>
            {IOS && ` ${t('Safari’de Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokunun ve Yemilo’yu ana ekrandan açın.')}`}
          </p>
        </li>
        <li>
          <p>{t('İlk ekranda “Tabak’taki kayıtlarımı getir”e dokunup dosyayı seçin.')}</p>
        </li>
      </ol>
    </section>
  );

  return (
    <>
      <BackHead to="/" toLabel={t('Bugün')} title={t('Yemilo’ya taşı')} />
      <p>{t('Uygulamanın yeni adı Yemilo, yeni adresi ziftbase.com/yemilo. Tarayıcı kayıtları adrese bağlı tuttuğu için bir kez taşımanız gerekir. Buradaki kayıtlar silinmez.')}</p>
      <div className="panel" style={{ marginTop: 14 }}>
        <CountList c={counts} />
      </div>
      {IOS_HOME ? byFile : IOS ? [byFile, byWindow] : [byWindow, byFile]}
    </>
  );
}

/** Yeni adresteki yarı: eski sayfadan ya da dosyadan gelen kayıtları ekler */
function MoveIn() {
  const opened = !__NATIVE__ && !!window.opener;
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [errors, setErrors] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Merged | null>(null);
  const reply = useRef<(ok: boolean) => void>(undefined);
  const has = useLiveQuery(async () => (await db.meals.count()) + (await db.water.count()) + (await db.weights.count()) + (await db.profile.count()) > 0, []);

  useEffect(() => {
    if (!opened) return;
    const link = receiveRecords((r) => ('errors' in r ? setErrors(r.errors) : setIncoming(r)));
    reply.current = link.reply;
    return link.stop;
  }, [opened]);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrors(null);
    try {
      const text = await file.text();
      if (readEncrypted(text)) return setErrors([t('Bu dosya parolalı. Ayarlar > Yedekleme ekranından parolasıyla açın.')]);
      const r = parseBackup(text);
      if (!r.ok) return setErrors(r.errors);
      reply.current = undefined;
      setIncoming({ backup: r.backup, summary: r.summary, extra: {} });
    } catch {
      setErrors([t('Dosya okunamadı.')]);
    }
  };

  const take = async () => {
    if (!incoming) return;
    setBusy(true);
    setErrors(null);
    try {
      const r = await mergeBackup(incoming.backup, incoming.extra);
      if (r.wrong) throw new Error(`${r.wrong}`);
      const { theme } = incoming.extra;
      if (theme && getThemeChoice() === 'system') setThemeChoice(theme);
      void requestPersistence();
      reply.current?.(true);
      setResult(r);
    } catch {
      reply.current?.(false);
      setErrors([t('Kayıtlar yazılamadı ya da doğrulanamadı. Eski adresteki kayıtlarınız duruyor; yeniden deneyin.')]);
    } finally {
      setBusy(false);
    }
  };

  if (result && incoming) {
    const { extra } = incoming;
    return (
      <>
        <BackHead to="/" toLabel={t('Bugün')} title={t('Kayıtlarınız burada')} />
        <p className="note info" role="status">
          <IconCheck />
          <span>
            {result.added > 0 ? t('{0} kayıt eklendi ve tek tek doğrulandı.', result.added) : t('Bütün kayıtlar zaten buradaydı; doğrulandı.')}
            {result.added > 0 && result.kept > 0 && ` ${t('{0} kayıt zaten buradaydı.', result.kept)}`}
          </span>
        </p>
        <div className="panel" style={{ marginTop: 14 }}>
          <CountList c={incoming.summary.counts} />
        </div>
        <p style={{ marginTop: 14 }}>{IOS && !IOS_HOME ? t('Bundan sonra Safari’de bu adresi kullanın. Eski uygulamadaki kopya durur.') : t('Bundan sonra bu adresi kullanın ve ana ekrana ekleyin. Eski uygulamadaki kopya durur.')}</p>
        {(extra.vision || extra.reminders) && (
          <ul className="prose">
            {extra.vision && <li>{t('Fotoğraftan öneriyi kullanıyordunuz. Model yeni adrese bir kez daha indirilir; Ayarlar’dan açın.')}</li>}
            {extra.reminders && <li>{t('Hatırlatıcı saatleriniz geldi. Takviminizdeki etkinlikler çalışmayı sürdürür.')}</li>}
          </ul>
        )}
        <a className="btn btn-primary btn-big btn-block" style={{ marginTop: 18 }} href={href('/')} onClick={() => extra.lang && extra.lang !== lang && setTimeout(() => setLang(extra.lang!), 0)}>
          {t('Bugün ekranına git')}
        </a>
      </>
    );
  }

  return (
    <>
      <BackHead to="/" toLabel={t('Bugün')} title={t('Tabak’taki kayıtlarımı getir')} />
      {IOS && !IOS_HOME && !__NATIVE__ && (
        <p className="note" style={{ marginBottom: 14 }}>
          <IconInfo />
          <span>{t('iPhone, ana ekrandaki uygulamanın kayıtlarını Safari’den ayrı tutar. Ana ekrandan kullanacaksanız önce Yemilo’yu oraya ekleyin, kayıtlarınızı orada getirin.')}</span>
        </p>
      )}
      {errors && <Problem title={t('Kayıtlar alınamadı. Buradaki kayıtlarınız değişmedi.')} errors={errors} />}
      {incoming ? (
        <>
          <p>{t('Eski adresten gelen kayıtlar:')}</p>
          <div className="panel" style={{ marginTop: 14 }}>
            <CountList c={incoming.summary.counts} />
            {incoming.summary.firstDate && <p className="small muted" style={{ marginTop: 10 }}>{t('Tarih aralığı: {0} – {1}', fmtDateLong(incoming.summary.firstDate, true), fmtDateLong(incoming.summary.lastDate!, true))}</p>}
          </div>
          {has && (
            <p className="note" style={{ marginTop: 14 }}>
              <IconInfo />
              <span>{t('Buradaki kayıtlarınız silinmez. Aynı kayıt iki yerde de varsa son düzenlenen kalır.')}</span>
            </p>
          )}
          <button type="button" className="btn btn-primary btn-big btn-block" style={{ marginTop: 18 }} onClick={take} disabled={busy}>
            {busy ? t('Ekleniyor…') : t('Kayıtları Yemilo’ya ekle')}
          </button>
        </>
      ) : (
        <>
          {opened && !errors ? (
            <p role="status" aria-busy="true">{t('Eski sayfadan kayıtlarınız bekleniyor…')}</p>
          ) : (
            <p>
              {t('Tabak’ı kullandığınız telefonda eski adresi açıp “Taşı”ya dokunun:')} <a href={OLD_SITE}>{OLD_SITE.replace(/^https:\/\/|\/$/g, '')}</a>
            </p>
          )}
          <section className="section" aria-labelledby="mv-in">
            <h2 id="mv-in">{t('Kaydettiğiniz dosya varsa')}</h2>
            <p className="muted">{t('Eski uygulamadan aldığınız yedek dosyasını seçin. Önce içeriği gösterilir, onaylamadan hiçbir şey eklenmez.')}</p>
            <label className="btn btn-secondary file-btn btn-block" style={{ marginTop: 12 }}>
              <IconUpload /> {t('Dosya seç')}
              <input type="file" name="move-file" accept=".json,application/json" onChange={pick} aria-label={t('Dosya seç')} />
            </label>
          </section>
        </>
      )}
    </>
  );
}
