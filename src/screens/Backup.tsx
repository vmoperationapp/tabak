import { lang, t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, setSetting } from '../lib/db';
import { backupFileName, createBackup, deleteAllData, parseBackup, restoreBackup, type Backup, type BackupSummary } from '../lib/backup';
import { fmt0, fmt1, fmtDateLong, fmtDateTime } from '../lib/format';
import { navigate } from '../lib/router';
import { normalizeTr } from '../lib/search';
import { storageInfo } from '../lib/storage';
import { useSetting } from '../hooks/useData';
import { ConfirmSheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { IconAlert, IconCheck, IconClose, IconDownload, IconInfo, IconTrash, IconUpload } from '../components/Icons';

function Has({ yes, children }: { yes: boolean; children: React.ReactNode }) {
  return (
    <li style={{ display: 'flex', gap: 8, alignItems: 'flex-start', listStyle: 'none' }}>
      {yes ? <IconCheck width={20} height={20} style={{ color: 'var(--firuze)', flex: 'none' }} /> : <IconClose width={20} height={20} style={{ color: 'var(--ink-2)', flex: 'none' }} />}
      <span>
        <strong>{yes ? t('İçerir: ') : t('İçermez: ')}</strong>
        {children}
      </span>
    </li>
  );
}

const mb = (bytes: number) => `${fmt1(bytes / (1024 * 1024))} MB`;

export function BackupScreen() {
  const toast = useToast();
  const counts = useLiveQuery(async () => {
    const photos = await db.photos.toArray();
    return {
      profile: (await db.profile.count()) > 0,
      meals: await db.meals.count(),
      water: await db.water.count(),
      weights: await db.weights.count(),
      notes: await db.dayNotes.count(),
      foods: await db.foods.count(),
      photos: photos.length,
      photoBytes: photos.reduce((s, p) => s + p.data.byteLength, 0),
    };
  }, []);
  const lastBackup = useSetting<number | null>('lastBackupAt', null);
  const [scope, setScope] = useState<'all' | 'foods'>('all');
  const [withPhotos, setWithPhotos] = useState(true);
  const [busy, setBusy] = useState(false);
  const [importErrors, setImportErrors] = useState<string[] | null>(null);
  const [exportErrors, setExportErrors] = useState<string[] | null>(null);
  const [pending, setPending] = useState<{ backup: Backup; summary: BackupSummary; fileName: string } | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [storage, setStorage] = useState<{ persisted?: boolean; usage?: number; quota?: number }>({});

  useEffect(() => {
    void storageInfo().then(setStorage);
  }, [counts]);

  const personal = scope === 'all';
  const includePhotos = personal && withPhotos;

  async function exportBackup(share: boolean) {
    setBusy(true);
    try {
      const b = await createBackup({ personal, photos: includePhotos, appVersion: __APP_VERSION__ });
      const json = JSON.stringify(b);
      // Geri yüklenemeyecek bir yedeği kullanıcıya verme: aynı doğrulamadan burada geçir
      const check = parseBackup(json);
      if (!check.ok) {
        setExportErrors(check.errors);
        return;
      }
      setExportErrors(null);
      const name = backupFileName(b);
      const file = new File([json], name, { type: 'application/json' });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: t('Tabak yedeği') });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
      if (personal) await setSetting('lastBackupAt', Date.now());
      toast.show(t('Yedek hazırlandı: {0}', name));
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') toast.show(t('Yedek oluşturulamadı. Tekrar deneyin.'));
    } finally {
      setBusy(false);
    }
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    setPending(null);
    setImportErrors(null);
    if (!file) return;
    try {
      const text = await file.text();
      const r = parseBackup(text);
      if (!r.ok) setImportErrors(r.errors);
      else setPending({ backup: r.backup, summary: r.summary, fileName: file.name });
    } catch {
      setImportErrors([t('Dosya okunamadı.')]);
    }
  }

  async function doRestore() {
    if (!pending) return;
    setBusy(true);
    setConfirmRestore(false);
    try {
      await restoreBackup(pending.backup);
      toast.show(pending.summary.personal ? t('Yedek geri yüklendi.') : t('Özel yemekler eklendi.'));
      setPending(null);
      if (pending.summary.personal) navigate('/');
    } catch {
      setImportErrors([t('Geri yükleme sırasında bir hata oldu. İşlem geri alındı; mevcut kayıtlarınız değişmedi.')]);
    } finally {
      setBusy(false);
    }
  }

  async function doDeleteAll() {
    setBusy(true);
    await deleteAllData();
    setDeleteOpen(false);
    setDeleteText('');
    setBusy(false);
    toast.show(t('Bu cihazdaki tüm Tabak verileri silindi.'));
    navigate('/');
  }

  const s = pending?.summary;
  const deleteOk = normalizeTr(deleteText) === (lang === 'en' ? 'delete' : 'sil');

  return (
    <>
      <section aria-labelledby="exp-h">
        <h2 id="exp-h">{t('Yedek al')}</h2>
        <p className="muted" style={{ marginTop: 4 }}>{t('Yedek, telefonunuza indirilen bir JSON dosyasıdır. Kayıtlarınızı başka bir cihaza taşımak veya korumak için kullanın.{0}', lastBackup ? t(' Son yedek: {0}.', fmtDateTime(lastBackup)) : '')}</p>
        <fieldset>
          <legend>{t('Neyi yedekleyelim?')}</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
              <span className="text">
                <strong>{t('Tüm kayıtlarım')}</strong>
                <span>{t('Profil, öğünler, su, kilo, notlar ve özel yemekler')}</span>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name="scope" checked={scope === 'foods'} onChange={() => setScope('foods')} />
              <span className="text">
                <strong>{t('Yalnızca özel yemeklerim')}</strong>
                <span>{t('Kişisel kayıt içermez; aile ve arkadaşlarla paylaşmaya uygun')}</span>
              </span>
            </label>
          </div>
        </fieldset>
        {personal && (
          <label className="choice" style={{ marginTop: 10 }}>
            <input type="checkbox" name="include-photos" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
            <span className="text">
              <strong>{t('Fotoğrafları dahil et')}</strong>
              <span>
                {counts ? t('{0} fotoğraf, yaklaşık {1} ekler', fmt0(counts.photos), mb(counts.photoBytes * 1.37)) : ''}
              </span>
            </span>
          </label>
        )}

        <div className="panel" style={{ marginTop: 12 }}>
          <p style={{ fontWeight: 700, marginBottom: 8 }}>{t('Bu dosya:')}</p>
          <ul style={{ padding: 0, margin: 0, display: 'grid', gap: 6 }}>
            <Has yes={personal}>{t('kişisel kayıtlar{0}', counts && personal ? t(' ({0} öğün, {1} su, {2} kilo, {3} not{4})', counts.meals, counts.water, counts.weights, counts.notes, counts.profile ? t(', profil') : '') : '')}</Has>
            <Has yes={includePhotos}>{t('öğün fotoğrafları{0}', counts && includePhotos ? ` (${counts.photos})` : '')}</Has>
            <Has yes>{t('özel yemekler{0}', counts ? ` (${counts.foods})` : '')}</Has>
          </ul>
          {personal && (
            <p className="note warn" style={{ marginTop: 12 }}>
              <IconAlert />
              <span>{t('Dosya sağlık bilgisi içerir ve şifrelenmez. Yalnızca güvendiğiniz bir yerde saklayın.')}</span>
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
        {exportErrors && (
          <div className="note warn" role="alert" style={{ marginTop: 12 }}>
            <IconAlert />
            <div className="prose">
              <p>
                <strong>{t('Yedek oluşturulmadı, çünkü geri yüklenemezdi.')}</strong>
              </p>
              <ul>
                {exportErrors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              {withPhotos && <p>{t('Fotoğrafları dahil etmeden yeniden deneyin.')}</p>}
            </div>
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="imp-h">
        <h2 id="imp-h">{t('Yedekten geri yükle')}</h2>
        <p className="muted" style={{ marginTop: 4 }}>{t('Dosya önce kontrol edilir; içeriğini görüp onaylamadan hiçbir kayıt değişmez. Hatalı dosya mevcut kayıtlarınıza dokunmaz.')}</p>
        <label className="btn btn-secondary file-btn btn-block" style={{ marginTop: 12 }}>
          <IconUpload />{' '}{t('Yedek dosyası seç')}<input type="file" name="backup-file" accept=".json,application/json" onChange={onPickFile} aria-label={t('Yedek dosyası seç')} />
        </label>

        {importErrors && (
          <div className="note warn" role="alert" style={{ marginTop: 12 }}>
            <IconAlert />
            <div className="prose">
              <p>
                <strong>{t('Bu dosya geri yüklenemedi. Mevcut kayıtlarınız değişmedi.')}</strong>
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
            <p className="muted small">{t('Oluşturulma: {0}', fmtDateTime(Date.parse(s.exportedAt)))}</p>
            <ul style={{ padding: 0, margin: '10px 0 0', display: 'grid', gap: 6 }}>
              <Has yes={s.personal}>{t('kişisel kayıtlar{0}', s.personal
                  ? t(' ({0} öğün, {1} su, {2} kilo, {3} not{4})', s.counts.meals, s.counts.water, s.counts.weights, s.counts.dayNotes, s.counts.profile ? t(', profil') : '')
                  : '')}</Has>
              <Has yes={s.photos}>{t('öğün fotoğrafları{0}', s.photos ? ` (${s.counts.photos})` : '')}</Has>
              <Has yes={s.counts.foods > 0}>{t('özel yemekler ({0})', s.counts.foods)}</Has>
            </ul>
            {s.firstDate && (
              <p className="small" style={{ marginTop: 8 }}>{t('Tarih aralığı: {0} – {1}', fmtDateLong(s.firstDate, true), fmtDateLong(s.lastDate!, true))}</p>
            )}
            <p className={`note ${s.personal ? 'warn' : 'info'}`} style={{ marginTop: 12 }}>
              <IconInfo />
              <span>
                {s.personal
                  ? t('Geri yükleme bu cihazdaki tüm kayıtların yerini alır. Önce mevcut kayıtlarınızın yedeğini almanız önerilir.')
                  : t('Özel yemekler mevcut listenize eklenir; kişisel kayıtlarınız değişmez.')}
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
            <span className="grow">{t('Kalıcı depolama')}</span>
            <span className="end">{storage.persisted === undefined ? t('Bilinmiyor') : storage.persisted ? t('Açık') : t('Kapalı')}</span>
          </li>
          {storage.usage !== undefined && (
            <li className="list-row">
              <span className="grow">{t('Kullanılan alan')}</span>
              <span className="end">{mb(storage.usage)}</span>
            </li>
          )}
        </ul>
        <p className="hint" style={{ marginTop: 8 }}>{t('iPhone’da Safari, ana ekrana eklenmemiş sitelerin verilerini uzun süre kullanılmadığında silebilir. Uygulamayı ana ekrana ekleyin ve düzenli yedek alın.')}</p>
      </section>

      <section className="section" aria-labelledby="del-h">
        <h2 id="del-h">{t('Tüm verileri sil')}</h2>
        <p className="muted" style={{ marginTop: 4 }}>{t('Profil, öğünler, fotoğraflar, su, kilo, notlar, özel yemekler ve ayarlar bu cihazdan kalıcı olarak silinir.')}</p>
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
        <p>{t('Bu cihazdaki mevcut kayıtlar silinip yedekteki kayıtlarla değiştirilecek. Bu işlem geri alınamaz.')}</p>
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
        <p>{t('Bu işlem geri alınamaz. Yedeğiniz yoksa kayıtlarınız tamamen kaybolur.')}</p>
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
