import { lang, t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, setSetting } from '../lib/db';
import { backupFileName, deleteAllData, packBackup, parseBackup, restoreBackup, type Backup, type BackupSummary } from '../lib/backup';
import { encryptText, MIN_PASSWORD, readEncrypted } from '../lib/crypt';
import { saveFile } from '../lib/download';
import { logError } from '../lib/errorLog';
import { fmt0, fmt1, fmtDateLong, fmtDateTime } from '../lib/format';
import { setUpReminders } from '../lib/ics';
import { navigate } from '../lib/router';
import { normalizeTr } from '../lib/search';
import { IOS } from '../lib/site';
import { isStandalone, storageInfo } from '../lib/storage';
import { useSetting } from '../hooks/useData';
import { storageFull } from '../hooks/useSave';
import { ConfirmSheet } from '../components/Sheet';
import { FieldError } from '../components/Fields';
import { useToast } from '../components/Toast';
import { UnlockForm, type LockedFile } from '../components/UnlockForm';
import { IconAlert, IconCheck, IconClose, IconDownload, IconInfo, IconTrash, IconUpload } from '../components/Icons';

function Has({ yes, children }: { yes: boolean; children: React.ReactNode }) {
  return (
    <li style={{ display: 'flex', gap: 8, alignItems: 'flex-start', listStyle: 'none' }}>
      {yes ? <IconCheck width={20} height={20} style={{ color: 'var(--accent)', flex: 'none' }} /> : <IconClose width={20} height={20} style={{ color: 'var(--ink-2)', flex: 'none' }} />}
      <span>
        <strong>{yes ? t('İçerir: ') : t('İçermez: ')}</strong>
        {children}
      </span>
    </li>
  );
}

const hasPrefs = (p: Backup['data']['settings']) => !!p?.reminders || p?.hideUnfit !== undefined;
const mb = (bytes: number) => `${fmt1(bytes / (1024 * 1024))} MB`;

/** `restore`: karşılama ekranından gelindi, sayfa geri yükleme bölümünde açılır */
export function BackupScreen({ restore = false }: { restore?: boolean }) {
  const toast = useToast();
  const counts = useLiveQuery(async () => {
    let photoBytes = 0;
    // Hepsi birden belleğe alınmaz: yüzlerce fotoğraf olabilir
    await db.photos.each((p) => void (photoBytes += p.data.byteLength));
    return {
      profile: (await db.profile.count()) > 0,
      meals: await db.meals.count(),
      water: await db.water.count(),
      weights: await db.weights.count(),
      notes: await db.dayNotes.count(),
      foods: await db.foods.count(),
      plans: await db.plans.count(),
      shopping: await db.shopping.count(),
      photos: await db.photos.count(),
      photoBytes,
    };
  }, []);
  const lastBackup = useSetting<number | null>('lastBackupAt', null);
  const [scope, setScope] = useState<'all' | 'foods'>('all');
  const [withPhotos, setWithPhotos] = useState(true);
  const [encrypt, setEncrypt] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordAgain, setPasswordAgain] = useState('');
  const [passwordError, setPasswordError] = useState<string>();
  /** Seçilen şifreli dosya; parola girilince açılır */
  const [locked, setLocked] = useState<LockedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [importErrors, setImportErrors] = useState<string[] | null>(null);
  const [exportFailed, setExportFailed] = useState<{ errors: string[]; photosTooBig?: boolean } | null>(null);
  const [pending, setPending] = useState<{ backup: Backup; summary: BackupSummary; fileName: string } | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [storage, setStorage] = useState<{ usage?: number }>({});

  useEffect(() => {
    void storageInfo().then(setStorage);
  }, [counts]);

  const ready = !!counts && lastBackup !== undefined;
  useEffect(() => {
    if (restore && ready) document.getElementById('imp-h')?.scrollIntoView();
  }, [restore, ready]);

  const personal = scope === 'all';
  const includePhotos = personal && withPhotos;

  const locking = personal && encrypt;

  async function exportBackup(share: boolean) {
    if (locking) {
      const err = password.length < MIN_PASSWORD ? t('Parola en az {0} karakter olmalı.', MIN_PASSWORD) : password !== passwordAgain ? t('İki parola aynı değil.') : undefined;
      setPasswordError(err);
      if (err) {
        document.getElementById(password.length < MIN_PASSWORD ? 'backup-pass' : 'backup-pass2')?.focus();
        return;
      }
    }
    setBusy(true);
    try {
      const r = await packBackup({ personal, photos: includePhotos, appVersion: __APP_VERSION__ });
      if (!r.ok) {
        setExportFailed(r);
        return;
      }
      setExportFailed(null);
      const name = locking ? backupFileName(r.backup).replace('.json', '-sifreli.json') : backupFileName(r.backup);
      const body = locking ? await encryptText(r.json, password, r.backup.exportedAt) : r.json;
      await saveFile(new File([body], name, { type: 'application/json' }), { share, title: t('Yemilo yedeği') });
      setPassword('');
      setPasswordAgain('');
      // Dosya kaydedildi: tarihi yazılamazsa "yedek alınamadı" denmez
      if (personal) await setSetting('lastBackupAt', Date.now()).catch(logError);
      toast.show(t('Yedek hazırlandı.'));
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') {
        void logError(e);
        toast.show(t('Yedek alınamadı. Yeniden deneyin.'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    setPending(null);
    setImportErrors(null);
    setLocked(null);
    if (!file) return;
    try {
      const text = await file.text();
      const encrypted = readEncrypted(text);
      if (encrypted) setLocked({ data: encrypted, name: file.name });
      else openBackup(text, file.name);
    } catch (x) {
      void logError(x);
      setImportErrors([t('Dosya okunamadı.')]);
    }
  }

  function openBackup(text: string, fileName: string) {
    const r = parseBackup(text);
    if (!r.ok) setImportErrors(r.errors);
    else setPending({ backup: r.backup, summary: r.summary, fileName });
  }

  async function doRestore() {
    if (!pending) return;
    setBusy(true);
    setConfirmRestore(false);
    try {
      await restoreBackup(pending.backup);
      toast.show(pending.summary.personal ? t('Yedek geri yüklendi.') : t('Yemekler eklendi.'));
      setPending(null);
      if (pending.backup.data.settings?.reminders) void setUpReminders((m) => toast.show(m));
      if (pending.summary.personal) navigate('/');
    } catch (e) {
      void logError(e);
      setImportErrors([storageFull(e) ? t('Telefonda yer kalmadı.') : t('Yeniden deneyin.')]);
    } finally {
      setBusy(false);
    }
  }

  async function doDeleteAll() {
    setBusy(true);
    try {
      await deleteAllData();
      setDeleteOpen(false);
      setDeleteText('');
      toast.show(t('Bütün kayıtlar silindi.'));
      navigate('/');
    } catch (e) {
      void logError(e);
      toast.show(t('Silinemedi. Yeniden deneyin.'));
    } finally {
      setBusy(false);
    }
  }

  const s = pending?.summary;
  /** Fotoğrafsız yedek, cihazdaki fotoğrafların da yerini alır */
  const lostPhotos = s?.personal && !s.photos && counts?.photos ? t('Bu yedekte fotoğraf yok; cihazdaki {0} fotoğraf silinir.', fmt0(counts.photos)) : '';
  // Bozuk tarih yazan bir dosya ekranı düşürmesin
  const madeAt = s ? Date.parse(s.exportedAt) : NaN;
  const deleteOk = normalizeTr(deleteText) === (lang === 'en' ? 'delete' : 'sil');

  // Sayılar sonradan gelirse sayfa kayar ve dokunuş yanlış yere düşer (WebKit'te ölçüldü)
  if (!counts || lastBackup === undefined) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;

  return (
    <>
      <section aria-labelledby="exp-h">
        <h2 id="exp-h">{t('Yedek al')}</h2>
        {/* Satır hep durur: yedek inince sayfa kayıp dokunuşu boşa düşürmesin */}
        <p className="muted" style={{ marginTop: 4 }}>{lastBackup ? t('Son yedek: {0}', fmtDateTime(lastBackup)) : t('Henüz yedek alınmadı')}</p>
        <fieldset>
          <legend>{t('Neyi yedekleyelim?')}</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
              <span className="text">
                <strong>{t('Tüm kayıtlarım')}</strong>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name="scope" checked={scope === 'foods'} onChange={() => setScope('foods')} />
              <span className="text">
                <strong>{t('Yalnızca özel yemeklerim')}</strong>
                <span>{t('Aile ve arkadaşlarla paylaşmak için')}</span>
              </span>
            </label>
          </div>
        </fieldset>
        {personal && (
          <label className="choice" style={{ marginTop: 10 }}>
            <input type="checkbox" name="include-photos" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
            <span className="text">
              <strong>{t('Fotoğrafları dahil et')}</strong>
              <span>{t('{0} fotoğraf, yaklaşık {1}', fmt0(counts.photos), mb(counts.photoBytes * 1.37))}</span>
            </span>
          </label>
        )}

        {personal && (
          <>
            <label className="choice" style={{ marginTop: 10 }}>
              <input type="checkbox" name="encrypt" checked={encrypt} onChange={(e) => setEncrypt(e.target.checked)} />
              <span className="text">
                <strong>{t('Parola ile şifrele')}</strong>
                <span>{t('Bulutta saklayacaksanız önerilir')}</span>
              </span>
            </label>
            {encrypt && (
              <div className="panel" style={{ marginTop: 10 }}>
                <div className="field">
                  <label htmlFor="backup-pass">{t('Parola')}</label>
                  <input id="backup-pass" name="backup-pass" type="password" autoComplete="new-password" value={password} aria-invalid={passwordError ? true : undefined} aria-describedby="backup-pass-hint" onChange={(e) => { setPassword(e.target.value); setPasswordError(undefined); }} />
                </div>
                <div className="field">
                  <label htmlFor="backup-pass2">{t('Parola (yeniden)')}</label>
                  <input id="backup-pass2" name="backup-pass2" type="password" autoComplete="new-password" value={passwordAgain} aria-invalid={passwordError ? true : undefined} onChange={(e) => { setPasswordAgain(e.target.value); setPasswordError(undefined); }} />
                </div>
                <FieldError id="backup-pass-err">{passwordError}</FieldError>
                <p className="hint" id="backup-pass-hint" style={{ marginTop: 8 }}>{t('Parolayı unutursanız bu yedek açılamaz.')}</p>
              </div>
            )}
          </>
        )}

        <div className="panel" style={{ marginTop: 12 }}>
          <p style={{ fontWeight: 700, marginBottom: 8 }}>{t('Bu dosya:')}</p>
          <ul style={{ padding: 0, margin: 0, display: 'grid', gap: 6 }}>
            <Has yes={personal}>{t('kişisel kayıtlar{0}', counts && personal ? t(' ({0} öğün, {1} su, {2} kilo, {3} not{4})', counts.meals, counts.water, counts.weights, counts.notes, counts.profile ? t(', profil') : '') : '')}</Has>
            <Has yes={includePhotos}>{t('öğün fotoğrafları{0}', counts && includePhotos ? ` (${counts.photos})` : '')}</Has>
            {personal && <Has yes>{t('haftalık plan ({0} öğün) ve alışveriş listesi ({1} kalem)', counts?.plans ?? 0, counts?.shopping ?? 0)}</Has>}
            {personal && <Has yes>{t('hatırlatıcı saatleri ve “Tercihlerime uymayanları gizle” seçimi')}</Has>}
            <Has yes>{t('özel yemekler ve tarifler{0}', counts ? ` (${counts.foods})` : '')}</Has>
          </ul>
          {personal && !encrypt && (
            <p className="note warn" style={{ marginTop: 12 }}>
              <IconAlert />
              <span>{t('Dosya sağlık bilgisi içerir. Güvendiğiniz bir yerde saklayın.')}</span>
            </p>
          )}
        </div>

        <div className="row-actions" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-primary" onClick={() => exportBackup(false)} disabled={busy}>
            <IconDownload /> {busy ? t('Hazırlanıyor…') : t('Yedeği indir')}
          </button>
          {'canShare' in navigator && (
            <button type="button" className="btn btn-secondary" onClick={() => exportBackup(true)} disabled={busy}>{t('Paylaş veya Dosyalar’a kaydet')}</button>
          )}
        </div>
        {exportFailed && (
          <div className="note warn" role="alert" style={{ marginTop: 12 }}>
            <IconAlert />
            <div className="prose">
              <p>
                <strong>{t('Yedek alınamadı.')}</strong>
              </p>
              <ul>
                {exportFailed.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              <p>{exportFailed.photosTooBig ? t('Fotoğrafları çıkarıp yeniden deneyin.') : t('Bu kaydı düzeltin ya da silin, sonra yeniden deneyin.')}</p>
            </div>
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="imp-h">
        <h2 id="imp-h">{t('Yedekten geri yükle')}</h2>
        <label className="btn btn-secondary file-btn btn-block" style={{ marginTop: 12 }}>
          <IconUpload />{' '}{t('Yedek dosyası seç')}<input type="file" name="backup-file" accept=".json,application/json" onChange={onPickFile} aria-label={t('Yedek dosyası seç')} />
        </label>

        {locked && (
          <UnlockForm
            key={locked.name}
            file={locked}
            onOpen={(text) => {
              setLocked(null);
              openBackup(text, locked.name);
            }}
          />
        )}

        {importErrors && (
          <div className="note warn" role="alert" style={{ marginTop: 12 }}>
            <IconAlert />
            <div className="prose">
              <p>
                <strong>{t('Bu dosya yüklenemedi. Kayıtlarınız değişmedi.')}</strong>
              </p>
              <ul>
                {importErrors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {s && pending && (
          <div className="panel" style={{ marginTop: 12 }} role="status">
            <p style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{pending.fileName}</p>
            {!Number.isNaN(madeAt) && <p className="muted small">{t('Oluşturulma: {0}', fmtDateTime(madeAt))}</p>}
            <ul style={{ padding: 0, margin: '10px 0 0', display: 'grid', gap: 6 }}>
              <Has yes={s.personal}>{t('kişisel kayıtlar{0}', s.personal
                  ? t(' ({0} öğün, {1} su, {2} kilo, {3} not{4})', s.counts.meals, s.counts.water, s.counts.weights, s.counts.dayNotes, s.counts.profile ? t(', profil') : '')
                  : '')}</Has>
              <Has yes={s.photos}>{t('öğün fotoğrafları{0}', s.photos ? ` (${s.counts.photos})` : '')}</Has>
              {s.personal && <Has yes={s.counts.plans + s.counts.shopping > 0}>{t('haftalık plan ({0} öğün) ve alışveriş listesi ({1} kalem)', s.counts.plans, s.counts.shopping)}</Has>}
              {s.personal && <Has yes={hasPrefs(pending.backup.data.settings)}>{t('hatırlatıcı saatleri ve “Tercihlerime uymayanları gizle” seçimi')}</Has>}
              <Has yes={s.counts.foods > 0}>{t('özel yemekler ve tarifler ({0})', s.counts.foods)}</Has>
            </ul>
            {s.firstDate && (
              <p className="small" style={{ marginTop: 8 }}>{t('Tarih aralığı: {0} – {1}', fmtDateLong(s.firstDate, true), fmtDateLong(s.lastDate!, true))}</p>
            )}
            <p className={`note ${s.personal ? 'warn' : 'info'}`} style={{ marginTop: 12 }}>
              <IconInfo />
              <span>
                {s.personal ? t('Geri yükleme bu cihazdaki tüm kayıtların yerini alır.') : t('Yemekler listenize eklenir; kayıtlarınız değişmez.')} {lostPhotos}
              </span>
            </p>
            <div className="row-actions" style={{ marginTop: 12 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setPending(null)}>{t('Vazgeç')}</button>
              <button type="button" className="btn btn-primary" onClick={() => (s.personal ? setConfirmRestore(true) : doRestore())} disabled={busy}>
                {s.personal ? t('Geri yükle') : t('Yemekleri ekle')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="stor-h">
        <h2 id="stor-h">{t('Depolama')}</h2>
        <ul className="list" style={{ marginTop: 10 }}>
          <li className="list-row">
            <span className="grow">{t('Kullanılan alan')}</span>
            <span className="end">{storage.usage === undefined ? t('Bilinmiyor') : mb(storage.usage)}</span>
          </li>
        </ul>
        {IOS && !isStandalone() && <p className="hint" style={{ marginTop: 8 }}>{t('Safari, uzun süre açılmayan sitenin kayıtlarını silebilir. Düzenli yedek alın.')}</p>}
      </section>

      <section className="section" aria-labelledby="del-h">
        <h2 id="del-h">{t('Tüm verileri sil')}</h2>
        <p className="muted" style={{ marginTop: 4 }}>{t('Bütün kayıtlar, fotoğraflar ve ayarlar bu cihazdan kalıcı olarak silinir.')}</p>
        <button type="button" className="btn btn-danger-quiet btn-block" style={{ marginTop: 12 }} onClick={() => setDeleteOpen(true)}>
          <IconTrash />{' '}{t('Tüm kişisel kayıtları sil')}</button>
      </section>

      <ConfirmSheet
        open={confirmRestore}
        title={t('Kayıtlar değiştirilsin mi?')}
        confirmLabel={t('Evet, geri yükle')}
        danger
        onClose={() => setConfirmRestore(false)}
        onConfirm={doRestore}
      >
        <p>
          {t('Bu cihazdaki kayıtlar silinir, yedektekiler gelir. Geri alınamaz.')} {lostPhotos}
        </p>
      </ConfirmSheet>

      <ConfirmSheet
        open={deleteOpen}
        title={t('Tüm veriler silinsin mi?')}
        confirmLabel={t('Kalıcı olarak sil')}
        danger
        onClose={() => {
          setDeleteOpen(false);
          setDeleteText('');
        }}
        onConfirm={() => {
          if (deleteOk) void doDeleteAll();
          else document.getElementById('delete-confirm')?.focus();
        }}
      >
        <p>{t('Geri alınamaz. Yedeğiniz yoksa kayıtlarınız kaybolur.')}</p>
        <div className="field">
          <label htmlFor="delete-confirm">{t('Onaylamak için SİL yazın')}</label>
          <input
            id="delete-confirm"
            name="delete-confirm"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={deleteText}
            aria-invalid={deleteText !== '' && !deleteOk ? true : undefined}
            onChange={(e) => setDeleteText(e.target.value)}
          />
        </div>
      </ConfirmSheet>
    </>
  );
}
