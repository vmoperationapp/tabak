import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { fmtDateTime } from '../lib/format';
import { useToast } from '../components/Toast';
import { IconTrash } from '../components/Icons';

export function ErrorLogScreen() {
  const toast = useToast();
  const rows = useLiveQuery(async () => (await db.errors.orderBy('id').toArray()).reverse(), []);
  if (!rows) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;

  async function copy() {
    const text = rows!.map((r) => `${new Date(r.at).toISOString()} v${r.version} [${r.screen}]\n${r.stack ?? r.message}`).join('\n\n');
    try {
      await navigator.clipboard.writeText(`${text}\n\n${navigator.userAgent}`);
      toast.show(t('Hata kayıtları kopyalandı.'));
    } catch {
      toast.show(t('Kopyalanamadı.'));
    }
  }

  return (
    <>
      <p className="muted">{t('Uygulamada bir sorun çıkarsa ayrıntısı yalnız bu cihaza yazılır; hiçbir yere gönderilmez. İsterseniz kopyalayıp geliştiriciye kendiniz iletebilirsiniz; göndermeden önce metne göz atın.')}</p>
      {rows.length === 0 ? (
        <div className="empty" style={{ marginTop: 14 }}>
          <strong>{t('Hata kaydı yok.')}</strong>
        </div>
      ) : (
        <>
          <ul className="list" style={{ marginTop: 14 }}>
            {rows.map((r) => (
              <li key={r.id} className="list-row">
                <span className="grow">
                  <span className="title" style={{ display: 'block', overflowWrap: 'anywhere' }}>{r.message}</span>
                  <span className="sub">{fmtDateTime(r.at)}, {r.screen}, {r.version}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="stack" style={{ marginTop: 16 }}>
            <button type="button" className="btn btn-secondary btn-block" onClick={copy}>{t('Tümünü kopyala')}</button>
            <button type="button" className="btn btn-danger-quiet btn-block" onClick={() => void db.errors.clear()}>
              <IconTrash /> {t('Hata kayıtlarını sil')}
            </button>
          </div>
        </>
      )}
    </>
  );
}
