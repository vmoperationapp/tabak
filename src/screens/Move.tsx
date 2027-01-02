import { useEffect, useRef, useState } from 'react';
import { lang, setLang, t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { ALLERGEN_LABELS } from '../data/catalog';
import { db } from '../lib/db';
import { backupFileName, packBackup, parseBackup } from '../lib/backup';
import { readEncrypted } from '../lib/crypt';
import { saveFile } from '../lib/download';
import { logError } from '../lib/errorLog';
import { DIET_LABELS, dietOf } from '../lib/foodFit';
import { adoptUnits, fmt0, fmtDateLong, fmtKcal, fmtMl } from '../lib/format';
import { setUpReminders } from '../lib/ics';
import { mergeBackup, openRecords, previewMerge, receiveRecords, sendRecords, type Counts, type Incoming, type Merged, type Preview, type SendState, type Side } from '../lib/move';
import { computeTargets } from '../lib/nutrition';
import { href } from '../lib/router';
import { IOS, OLD_SITE, onOldSite, setMoved, SITE } from '../lib/site';
import { isStandalone, requestPersistence } from '../lib/storage';
import { getThemeChoice, setThemeChoice } from '../lib/theme';
import type { Profile } from '../lib/types';
import { storageFull } from '../hooks/useSave';
import { BackHead } from '../components/BackHead';
import { FieldError } from '../components/Fields';
import { IconAlert, IconCheck, IconDownload, IconInfo, IconUpload } from '../components/Icons';
import { useToast } from '../components/Toast';
import { UnlockForm, type LockedFile } from '../components/UnlockForm';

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
    c.favorites > 0 && t('{0} favori', c.favorites),
    c.plans > 0 && t('{0} planlanmış öğün', c.plans),
    c.shopping > 0 && t('{0} alışveriş kalemi', c.shopping),
  ].filter((x): x is string => !!x);
  if (!lines.length) return null;
  return (
    <div className="panel" style={{ marginTop: 14 }}>
      <ul className="move-list">
        {lines.map((x) => (
          <li key={x}>
            <IconCheck /> {x}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Problem({ title, errors }: { title: string; errors?: string[] }) {
  return (
    <div className="note warn" role="alert" style={{ marginTop: 14 }}>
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
  sending: t('Kayıtlar aktarılıyor…'),
  confirm: t('Açılan sayfada onaylayın.'),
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
    favorites: await db.favorites.count(),
    plans: await db.plans.count(),
    shopping: await db.shopping.count(),
  }));
  const [state, setState] = useState<SendState | null>(null);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState<{ errors: string[]; photosTooBig?: boolean } | null>(null);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const send = () => {
    stop.current?.();
    stop.current = sendRecords((s) => {
      if (s.step === 'done') setMoved(s.at);
      setState(s);
    }, __APP_VERSION__);
  };
  const saveCopy = async (photos: boolean) => {
    setFailed(null);
    try {
      const r = await packBackup({ personal: true, photos, appVersion: __APP_VERSION__ });
      if (!r.ok) return setFailed(r);
      await saveFile(new File([r.json], backupFileName(r.backup), { type: 'application/json' }), { share: IOS, title: t('Yemilo yedeği') });
      setSaved(true);
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
      void logError(e);
      setFailed({ errors: [t('Yeniden deneyin.')] });
    }
  };

  if (!counts) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;
  const busy = state?.step === 'opening' || state?.step === 'sending' || state?.step === 'confirm';

  const byWindow = (
    <section className="section" aria-labelledby="mv-win" key="win">
      <h2 id="mv-win">{IOS ? t('Safari’de kullanacaksanız: tek dokunuşla') : t('Tek dokunuşla taşı')}</h2>
      {state?.step === 'done' ? (
        <>
          <p className="note info" role="status" style={{ marginTop: 12 }}>
            <IconCheck />
            <span>{t('Taşındı. Buradaki kopya duruyor.')}</span>
          </p>
          <a className="btn btn-primary btn-big btn-block" href={SITE}>{t('Yemilo’yu aç')}</a>
        </>
      ) : (
        <>
          <button type="button" className={`btn ${IOS ? 'btn-secondary' : 'btn-primary'} btn-big btn-block`} style={{ marginTop: 12 }} onClick={send} disabled={busy}>
            {busy ? t('Taşınıyor…') : t('Kayıtlarımı Yemilo’ya taşı')}
          </button>
          <div role="status">{busy && <p className="muted" style={{ marginTop: 10 }}>{SEND_TEXT[state.step]}</p>}</div>
          {state?.step === 'blocked' && <Problem title={t('Yeni sayfa açılamadı. Aşağıdaki gibi dosyayla taşıyın.')} />}
          {state?.step === 'silent' && <Problem title={t('Yeni sayfa yanıt vermedi. Açılmadıysa dosyayla taşıyın.')} />}
          {state?.step === 'closed' && <Problem title={t('Yeni sayfa kapandı, taşıma bitmedi. Yeniden deneyin.')} />}
          {state?.step === 'error' && <Problem title={t('Taşıma bitmedi. Buradaki kayıtlar değişmedi.')} errors={state.errors} />}
        </>
      )}
    </section>
  );
  const byFile = (
    <section className="section" aria-labelledby="mv-file" key="file">
      <h2 id="mv-file">{IOS_HOME ? t('Dosyayla taşı') : IOS ? t('Ana ekrana ekleyecekseniz: dosyayla') : t('Olmazsa: dosyayla taşı')}</h2>
      <ol className="move-steps">
        <li>
          <p>{t('Dosyayı kaydedin. Sağlık bilgisi içerir; taşıyınca silin.')}</p>
          <button type="button" className={`btn ${IOS ? 'btn-primary' : 'btn-secondary'} btn-block`} onClick={() => saveCopy(true)}>
            <IconDownload /> {saved ? t('Dosyayı yeniden kaydet') : t('Dosyayı kaydet')}
          </button>
          {failed && <Problem title={t('Dosya hazırlanamadı.')} errors={failed.errors} />}
          {failed?.photosTooBig && (
            <button type="button" className="btn btn-secondary btn-block" onClick={() => saveCopy(false)}>{t('Fotoğrafsız kaydet')}</button>
          )}
        </li>
        {IOS ? (
          <>
            {/* Ana ekrandaki uygulamadan açılan bağlantı Safari'de açılmaz; oradan ana ekrana eklenemez */}
            <li>{t('Safari’yi açıp ziftbase.com/yemilo adresine gidin.')}</li>
            <li>{t('Paylaş düğmesine (görünmüyorsa ⋯ içinde), sonra “Ana Ekrana Ekle”ye dokunun.')}</li>
            <li>{t('Yemilo’yu ana ekrandan açın. “Tabak’taki kayıtlarımı getir”e dokunup dosyayı seçin.')}</li>
          </>
        ) : (
          <>
            <li>
              {t('Yeni adresi açın:')} <a href={SITE}>ziftbase.com/yemilo</a>
            </li>
            <li>{t('“Tabak’taki kayıtlarımı getir”e dokunup dosyayı seçin.')}</li>
          </>
        )}
      </ol>
    </section>
  );

  return (
    <>
      <BackHead to="/" toLabel={t('Bugün')} title={t('Yemilo’ya taşı')} />
      <p>{t('Yeni adres: ziftbase.com/yemilo. Buradaki kayıtlar silinmez.')}</p>
      <CountList c={counts} />
      {IOS_HOME ? byFile : IOS ? [byFile, byWindow] : [byWindow, byFile]}
    </>
  );
}

/** Kişinin iki profili ayırt edip seçebilmesi için: alerjen, hedef ve su her zaman, ötekiler yalnız farklıysa */
function profileLines(p: Profile, other: Profile): string[] {
  const target = (x: Profile) => computeTargets(x).targets?.kcal;
  const water = (x: Profile) => {
    const ml = fmtMl(x.water.goalMl);
    return x.water.source === 'self' ? t('Su: {0}', ml) : x.water.doctorKind === 'max' ? t('Su: en fazla {0} (hekim)', ml) : t('Su: en az {0} (hekim)', ml);
  };
  const diet = (x: Profile) => [dietOf(x) ? DIET_LABELS[dietOf(x)!][0] : t('Her şeyi yerim'), x.noPork ? t('Domuz eti yok') : ''].filter(Boolean).join(', ');
  const health = (x: Profile) =>
    [x.eligibility.pregnantOrBreastfeeding && t('Hamilelik ya da emzirme'), x.eligibility.eatingDisorderHistory && t('Yeme bozukluğu öyküsü'), x.eligibility.medicalDiet && t('Özel tıbbi beslenme')].filter(Boolean).join(', ') || t('Sağlık durumu bildirilmemiş');
  const body = (x: Profile) => t('{0} yaş, {1} cm', x.age, fmt0(x.heightCm));
  const kcal = target(p);
  return [
    p.name && p.name !== other.name ? p.name : '',
    p.allergens.length ? t('Alerjenler: {0}', p.allergens.map((a) => ALLERGEN_LABELS[a]).join(', ')) : t('Alerjen yok'),
    kcal ? t('Hedef: {0}', fmtKcal(kcal)) : t('Kalori hedefi yok'),
    water(p),
    ...[diet, health, body].map((line) => (line(p) === line(other) ? '' : line(p))),
  ].filter(Boolean);
}

function ProfileChoice({ clash, value, onChange, error }: { clash: { old: Profile; mine: Profile }; value?: Side; onChange: (s: Side) => void; error?: string }) {
  const { old, mine } = clash;
  return (
    <fieldset>
      <legend>{t('Hangi profil kalsın?')}</legend>
      <div className="choices">
        {([['old', t('Eski profil'), profileLines(old, mine)], ['mine', t('Buradaki profil'), profileLines(mine, old)]] as const).map(([side, title, lines]) => (
          <label className="choice" key={side}>
            <input type="radio" name="keep-profile" checked={value === side} onChange={() => onChange(side)} aria-describedby={error ? 'keep-profile-err' : undefined} />
            <span className="text">
              <strong>{title}</strong>
              {lines.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </span>
          </label>
        ))}
      </div>
      <FieldError id="keep-profile-err">{error}</FieldError>
    </fieldset>
  );
}

/** Yeni adresteki yarı: eski sayfadan ya da dosyadan gelen kayıtları ekler */
function MoveIn() {
  const toast = useToast();
  // Eski sayfa kapanınca `opener` boşalır; ekran o an "dosya seç" haline dönmesin diye başta bir kez bakılır
  const [opened] = useState(() => !__NATIVE__ && !!window.opener);
  const [incoming, setIncoming] = useState<{ records: Incoming; preview: Preview } | null>(null);
  const [waiting, setWaiting] = useState<{ photos?: [number, number]; quiet?: 'silent' | 'closed' }>({});
  const [locked, setLocked] = useState<LockedFile | null>(null);
  const [keep, setKeep] = useState<Side>();
  const [keepError, setKeepError] = useState<string>();
  const [problem, setProblem] = useState<{ title: string; errors?: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(Merged & { photosLeft: number }) | null>(null);
  const reply = useRef<(ok: boolean) => void>(undefined);

  const unread = (errors?: string[]) => setProblem({ title: t('Kayıtlar alınamadı. Buradakiler değişmedi.'), errors });
  const open = async (records: Incoming) => {
    try {
      const preview = await previewMerge(records.backup, { photos: records.photos, movedAt: records.extra.movedAt });
      setKeep(undefined);
      setKeepError(undefined);
      setIncoming({ records, preview });
    } catch (e) {
      void logError(e);
      unread([t('Yeniden deneyin.')]);
    }
  };

  useEffect(() => {
    if (!opened) return;
    const link = receiveRecords((r) => {
      if ('errors' in r) return unread(r.errors);
      if ('records' in r) return void open(r.records);
      setWaiting(r);
    });
    reply.current = link.reply;
    return link.stop;
  }, [opened]);

  const read = async (text: string) => {
    setLocked(null);
    try {
      const r = parseBackup(text);
      if (!r.ok) return unread(r.errors);
      reply.current = undefined;
      await open(openRecords(r.backup, r.summary));
    } catch (e) {
      void logError(e);
      unread([t('Dosya okunamadı.')]);
    }
  };
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProblem(null);
    setLocked(null);
    try {
      const text = await file.text();
      const data = readEncrypted(text);
      if (data) setLocked({ data, name: file.name });
      else await read(text);
    } catch (x) {
      void logError(x);
      unread([t('Dosya okunamadı.')]);
    }
  };

  const take = async (opts: { photos?: boolean; revive?: boolean } = {}) => {
    if (!incoming) return;
    const { records, preview } = incoming;
    if (preview.clash && !keep) {
      setKeepError(t('Kalacak profili seçin.'));
      document.querySelector<HTMLElement>('input[name="keep-profile"]')?.focus();
      return;
    }
    const { photos = true, revive } = opts;
    setBusy(true);
    setProblem(null);
    try {
      const r = await mergeBackup(records.backup, records.extra, { photos: photos ? records.photos : [], profile: keep, revive });
      if (r.wrong) {
        reply.current?.(false);
        void logError(new Error(`merge mismatch: ${r.wrong}`));
        return setProblem({ title: t('Bazı kayıtlar yazılamadı. Yeniden deneyin.') });
      }
      const { theme, units } = records.extra;
      if (theme && getThemeChoice() === 'system') setThemeChoice(theme);
      if (units) adoptUnits(units);
      if (records.extra.reminders ?? records.backup.data.settings?.reminders) void setUpReminders((m) => toast.show(m));
      void requestPersistence();
      reply.current?.(true);
      setResult({ ...r, photosLeft: photos ? 0 : records.photos.length });
    } catch (e) {
      void logError(e);
      reply.current?.(false);
      setProblem({ title: t('Kayıtlar eklenemedi. Buradakiler değişmedi.'), errors: [storageFull(e) ? t('Telefonda yer kalmadı.') : t('Yeniden deneyin.')] });
    } finally {
      setBusy(false);
    }
  };

  if (result && incoming) {
    const { extra } = incoming.records;
    return (
      <>
        <BackHead to="/" toLabel={t('Bugün')} title={t('Kayıtlarınız burada')} />
        <p className="note info" role="status">
          <IconCheck />
          <span>
            {result.added > 0 ? t('{0} kayıt eklendi.', result.added) : t('Kayıtların hepsi zaten buradaydı.')}
            {incoming.preview.clash && keep === 'mine' && ` ${t('Buradaki profil kaldı.')}`}
          </span>
        </p>
        <CountList c={result.written} />
        {result.removed > 0 && (
          <div className="note" style={{ marginTop: 14 }}>
            <IconInfo />
            <div>
              <p>{t('Burada sildiğiniz {0} kayıt getirilmedi.', result.removed)}</p>
              <button type="button" className="btn btn-secondary" style={{ marginTop: 10 }} onClick={() => take({ revive: true })} disabled={busy}>{t('Onları da getir')}</button>
            </div>
          </div>
        )}
        {problem && <Problem {...problem} />}
        {result.photosLeft > 0 && <p style={{ marginTop: 14 }}>{t('{0} fotoğraf getirilmedi.', result.photosLeft)}</p>}
        <p style={{ marginTop: 14 }}>
          {t('Bundan sonra Yemilo’yu buradan kullanın.')}
          {/* iPhone'da ana ekrandaki uygulama bu kayıtları göremezdi */}
          {!isStandalone() && !IOS && ` ${t('Ana ekrana ekleyebilirsiniz.')}`}
        </p>
        {extra.vision && <p style={{ marginTop: 8 }}>{t('Yapay zekâyı Ayarlar’dan yeniden açın.')}</p>}
        <a className="btn btn-primary btn-big btn-block" style={{ marginTop: 18 }} href={href('/')} onClick={() => extra.lang && extra.lang !== lang && setTimeout(() => setLang(extra.lang!), 0)}>
          {t('Bugün ekranına git')}
        </a>
      </>
    );
  }

  const summary = incoming?.records.summary;
  return (
    <>
      <BackHead to="/" toLabel={t('Bugün')} title={t('Tabak’taki kayıtlarımı getir')} />
      {IOS && !IOS_HOME && !__NATIVE__ && (
        <p className="note" style={{ marginBottom: 14 }}>
          <IconInfo />
          <span>{t('Ana ekrandan kullanacaksanız önce Yemilo’yu oraya ekleyin, kayıtları orada getirin. Paylaş düğmesi görünmüyorsa ⋯ içindedir.')}</span>
        </p>
      )}
      {summary && incoming ? (
        <>
          <p>{t('Eski adresten gelen kayıtlar:')}</p>
          <CountList c={summary.counts} />
          {summary.firstDate && <p className="small muted" style={{ marginTop: 10 }}>{t('Tarih aralığı: {0} – {1}', fmtDateLong(summary.firstDate, true), fmtDateLong(summary.lastDate!, true))}</p>}
          {incoming.preview.clash && (
            <ProfileChoice
              clash={incoming.preview.clash}
              value={keep}
              error={keepError}
              onChange={(s) => {
                setKeep(s);
                setKeepError(undefined);
              }}
            />
          )}
          {incoming.preview.differs > 0 && (
            <p className="note" style={{ marginTop: 14 }}>
              <IconInfo />
              <span>{t('{0} kayıt iki yerde farklı; son düzenlenen kalır.', incoming.preview.differs)}</span>
            </p>
          )}
          {problem && <Problem {...problem} />}
          <button type="button" className="btn btn-primary btn-big btn-block" style={{ marginTop: 18 }} onClick={() => take()} disabled={busy}>
            {busy ? t('Ekleniyor…') : t('Kayıtları Yemilo’ya ekle')}
          </button>
          {problem && incoming.records.photos.length > 0 && (
            <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 10 }} onClick={() => take({ photos: false })} disabled={busy}>{t('Fotoğrafsız ekle')}</button>
          )}
        </>
      ) : (
        <>
          {problem && <Problem {...problem} />}
          {!opened ? (
            <p>
              {t('Eski adresi açıp “Taşı”ya dokunun:')} <a href={OLD_SITE} style={{ overflowWrap: 'anywhere' }}>{OLD_SITE.replace(/^https:\/\/|\/$/g, '')}</a>
            </p>
          ) : waiting.quiet ? (
            <Problem title={waiting.quiet === 'closed' ? t('Eski sayfa kapandı. Yeniden “Taşı”ya dokunun ya da dosya seçin.') : t('Eski sayfa yanıt vermedi. Orada yeniden deneyin ya da dosya seçin.')} />
          ) : (
            !problem && (
              <p role="status" aria-busy="true">
                {waiting.photos ? t('Fotoğraflar geliyor: {0} / {1}', fmt0(waiting.photos[0]), fmt0(waiting.photos[1])) : t('Eski sayfadan kayıtlarınız bekleniyor…')}
              </p>
            )
          )}
          <section className="section" aria-labelledby="mv-in">
            <h2 id="mv-in">{t('Kaydettiğiniz dosya varsa')}</h2>
            <label className="btn btn-secondary file-btn btn-block" style={{ marginTop: 12 }}>
              <IconUpload /> {t('Dosya seç')}
              <input type="file" name="move-file" accept=".json,application/json" onChange={pick} aria-label={t('Dosya seç')} />
            </label>
            {locked && <UnlockForm key={locked.name} file={locked} onOpen={(text) => void read(text)} />}
          </section>
        </>
      )}
    </>
  );
}
