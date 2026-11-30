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
        <strong>{yes ? 'İçerir: ' : 'İçermez: '}</strong>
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
      const name = backupFileName(b);
      const file = new File([json], name, { type: 'application/json' });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Tabak yedeği' });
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
      toast.show(`Yedek hazırlandı: ${name}`);
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') toast.show('Yedek oluşturulamadı. Tekrar deneyin.');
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
      setImportErrors(['Dosya okunamadı.']);
    }
  }

  async function doRestore() {
    if (!pending) return;
    setBusy(true);
    setConfirmRestore(false);
    try {
      await restoreBackup(pending.backup);
      toast.show(pending.summary.personal ? 'Yedek geri yüklendi.' : 'Özel yemekler eklendi.');
      setPending(null);
      if (pending.summary.personal) navigate('/');
    } catch {
      setImportErrors(['Geri yükleme sırasında bir hata oldu. İşlem geri alındı; mevcut kayıtlarınız değişmedi.']);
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
    toast.show('Bu cihazdaki tüm Tabak verileri silindi.');
    navigate('/');
  }

  const s = pending?.summary;
  const deleteOk = normalizeTr(deleteText) === 'sil';

  return (
    <>
      <section aria-labelledby="exp-h">
        <h2 id="exp-h">Yedek al</h2>
        <p className="muted" style={{ marginTop: 4 }}>
          Yedek, telefonunuza indirilen bir JSON dosyasıdır. Kayıtlarınızı başka bir cihaza taşımak veya korumak için kullanın.
          {lastBackup ? ` Son yedek: ${fmtDateTime(lastBackup)}.` : ''}
        </p>
        <fieldset>
          <legend>Neyi yedekleyelim?</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
              <span className="text">
                <strong>Tüm kayıtlarım</strong>
                <span>Profil, öğünler, su, kilo, notlar ve özel yemekler</span>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name="scope" checked={scope === 'foods'} onChange={() => setScope('foods')} />
              <span className="text">
                <strong>Yalnızca özel yemeklerim</strong>
                <span>Kişisel kayıt içermez; aile ve arkadaşlarla paylaşmaya uygun</span>
              </span>
            </label>
          </div>
        </fieldset>
        {personal && (
          <label className="choice" style={{ marginTop: 10 }}>
            <input type="checkbox" name="include-photos" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
            <span className="text">
              <strong>Fotoğrafları dahil et</strong>
              <span>
                {counts ? `${fmt0(counts.photos)} fotoğraf, yaklaşık ${mb(counts.photoBytes * 1.37)} ekler` : ''}
              </span>
            </span>
          </label>
        )}

        <div className="panel" style={{ marginTop: 12 }}>
          <p style={{ fontWeight: 700, marginBottom: 8 }}>Bu dosya:</p>
          <ul style={{ padding: 0, margin: 0, display: 'grid', gap: 6 }}>
            <Has yes={personal}>
              kişisel kayıtlar{counts && personal ? ` (${counts.meals} öğün, ${counts.water} su, ${counts.weights} kilo, ${counts.notes} not${counts.profile ? ', profil' : ''})` : ''}
            </Has>
            <Has yes={includePhotos}>öğün fotoğrafları{counts && includePhotos ? ` (${counts.photos})` : ''}</Has>
            <Has yes>özel yemekler{counts ? ` (${counts.foods})` : ''}</Has>
          </ul>
          {personal && (
            <p className="note warn" style={{ marginTop: 12 }}>
              <IconAlert />
              <span>Dosya sağlık bilgisi içerir ve şifrelenmez. Yalnızca güvendiğiniz bir yerde saklayın.</span>
            </p>
          )}
        </div>

        <div className="row-actions" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-primary" onClick={() => exportBackup(false)} disabled={busy}>
            <IconDownload /> {busy ? 'Hazırlanıyor…' : 'Yedeği indir'}
          </button>
          {'canShare' in navigator && (
            <button type="button" className="btn btn-secondary" onClick={() => exportBackup(true)} disabled={busy}>
              Paylaş veya Dosyalar’a kaydet
            </button>
          )}
        </div>
      </section>

      <section className="section" aria-labelledby="imp-h">
        <h2 id="imp-h">Yedekten geri yükle</h2>
        <p className="muted" style={{ marginTop: 4 }}>
          Dosya önce kontrol edilir; içeriğini görüp onaylamadan hiçbir kayıt değişmez. Hatalı dosya mevcut kayıtlarınıza dokunmaz.
        </p>
        <label className="btn btn-secondary file-btn btn-block" style={{ marginTop: 12 }}>
          <IconUpload /> Yedek dosyası seç
          <input type="file" name="backup-file" accept=".json,application/json" onChange={onPickFile} aria-label="Yedek dosyası seç" />
        </label>

        {importErrors && (
          <div className="note warn" role="alert" style={{ marginTop: 12 }}>
            <IconAlert />
            <div className="prose">
              <p>
                <strong>Bu dosya geri yüklenemedi. Mevcut kayıtlarınız değişmedi.</strong>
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
            <p className="muted small">Oluşturulma: {fmtDateTime(Date.parse(s.exportedAt))}</p>
            <ul style={{ padding: 0, margin: '10px 0 0', display: 'grid', gap: 6 }}>
              <Has yes={s.personal}>
                kişisel kayıtlar
                {s.personal
                  ? ` (${s.counts.meals} öğün, ${s.counts.water} su, ${s.counts.weights} kilo, ${s.counts.dayNotes} not${s.counts.profile ? ', profil' : ''})`
                  : ''}
              </Has>
              <Has yes={s.photos}>öğün fotoğrafları{s.photos ? ` (${s.counts.photos})` : ''}</Has>
              <Has yes={s.counts.foods > 0}>özel yemekler ({s.counts.foods})</Has>
            </ul>
            {s.firstDate && (
              <p className="small" style={{ marginTop: 8 }}>
                Tarih aralığı: {fmtDateLong(s.firstDate, true)} – {fmtDateLong(s.lastDate!, true)}
              </p>
            )}
            <p className={`note ${s.personal ? 'warn' : 'info'}`} style={{ marginTop: 12 }}>
              <IconInfo />
              <span>
                {s.personal
                  ? 'Geri yükleme bu cihazdaki tüm kayıtların yerini alır. Önce mevcut kayıtlarınızın yedeğini almanız önerilir.'
                  : 'Özel yemekler mevcut listenize eklenir; kişisel kayıtlarınız değişmez.'}
              </span>
            </p>
            <div className="row-actions" style={{ marginTop: 12 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setPending(null)}>
                Vazgeç
              </button>
              <button type="button" className="btn btn-primary" onClick={() => (s.personal ? setConfirmRestore(true) : doRestore())} disabled={busy}>
                {s.personal ? 'Geri yükle' : 'Yemekleri ekle'}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="stor-h">
        <h2 id="stor-h">Depolama</h2>
        <ul className="list" style={{ marginTop: 10 }}>
          <li className="list-row">
            <span className="grow">Kalıcı depolama</span>
            <span className="end">{storage.persisted === undefined ? 'Bilinmiyor' : storage.persisted ? 'Açık' : 'Kapalı'}</span>
          </li>
          {storage.usage !== undefined && (
            <li className="list-row">
              <span className="grow">Kullanılan alan</span>
              <span className="end">{mb(storage.usage)}</span>
            </li>
          )}
        </ul>
        <p className="hint" style={{ marginTop: 8 }}>
          iPhone’da Safari, ana ekrana eklenmemiş sitelerin verilerini uzun süre kullanılmadığında silebilir. Uygulamayı ana ekrana ekleyin ve
          düzenli yedek alın.
        </p>
      </section>

      <section className="section" aria-labelledby="del-h">
        <h2 id="del-h">Tüm verileri sil</h2>
        <p className="muted" style={{ marginTop: 4 }}>
          Profil, öğünler, fotoğraflar, su, kilo, notlar, özel yemekler ve ayarlar bu cihazdan kalıcı olarak silinir.
        </p>
        <button type="button" className="btn btn-danger-quiet btn-block" style={{ marginTop: 12 }} onClick={() => setDeleteOpen(true)}>
          <IconTrash /> Tüm kişisel kayıtları sil
        </button>
      </section>

      <ConfirmSheet
        open={confirmRestore}
        title="Kayıtlar değiştirilsin mi?"
        confirmLabel="Evet, geri yükle"
        danger
        onClose={() => setConfirmRestore(false)}
        onConfirm={doRestore}
      >
        <p>Bu cihazdaki mevcut kayıtlar silinip yedekteki kayıtlarla değiştirilecek. Bu işlem geri alınamaz.</p>
      </ConfirmSheet>

      <ConfirmSheet
        open={deleteOpen}
        title="Tüm veriler silinsin mi?"
        confirmLabel="Kalıcı olarak sil"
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
        <p>Bu işlem geri alınamaz. Yedeğiniz yoksa kayıtlarınız tamamen kaybolur.</p>
        <div className="field">
          <label htmlFor="delete-confirm">Onaylamak için SİL yazın</label>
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
