import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../lib/db';
import { saveDayNote } from '../lib/repo';
import type { BloatingLevel } from '../lib/types';
import { Sheet } from './Sheet';
import { IconEdit, IconInfo } from './Icons';
import { useToast } from './Toast';

const LEVELS: { id: BloatingLevel; label: string }[] = [
  { id: 'yok', label: t('Yok') },
  { id: 'hafif', label: t('Hafif') },
  { id: 'orta', label: t('Orta') },
  { id: 'belirgin', label: t('Belirgin') },
];
const LABEL: Record<BloatingLevel, string> = { yok: t('Yok'), hafif: t('Hafif'), orta: t('Orta'), belirgin: t('Belirgin') };

/**
 * İsteğe bağlı şişkinlik notu. Uygulama bu not hakkında yorum, su, tuz, takviye ya da
 * tedavi önerisi üretmez; yalnızca kullanıcının kendi kaydıdır.
 */
export function DayNotePanel({ date }: { date: string }) {
  const note = useLiveQuery(() => db.dayNotes.get(date), [date]);
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<BloatingLevel>('yok');
  const [text, setText] = useState('');
  const toast = useToast();

  function start() {
    setLevel(note?.bloating ?? 'yok');
    setText(note?.text ?? '');
    setOpen(true);
  }

  async function save() {
    await saveDayNote({ date, bloating: level, text });
    setOpen(false);
    toast.show(t('Not kaydedildi.'));
  }

  return (
    <section className="section" aria-labelledby="note-h">
      <div className="section-head">
        <h2 id="note-h">{t('Şişkinlik notu')}</h2>
        <span className="meta">{t('İsteğe bağlı')}</span>
      </div>
      {note ? (
        <ul className="list">
          <li>
            <button type="button" className="list-row" onClick={start}>
              <span className="grow">
                <span className="title">{t('Şişkinlik: {0}', LABEL[note.bloating ?? 'yok'])}</span>
                {note.text && <span className="sub" style={{ display: 'block' }}>{note.text}</span>}
              </span>
              <IconEdit className="chev" />
              <span className="visually-hidden">{t('Notu düzenle')}</span>
            </button>
          </li>
        </ul>
      ) : (
        <button type="button" className="btn btn-secondary btn-block" onClick={start}>{t('Not ekle')}</button>
      )}

      <Sheet
        open={open}
        title={t('Şişkinlik notu')}
        onClose={() => setOpen(false)}
        footer={
          <button type="button" className="btn btn-primary" onClick={save}>{t('Notu kaydet')}</button>
        }
      >
        <fieldset style={{ marginTop: 0 }}>
          <legend>{t('Bugün şişkinlik hissettiniz mi?')}</legend>
          <div className="segmented">
            {LEVELS.map((l) => (
              <label key={l.id}>
                <input type="radio" name="bloating" value={l.id} checked={level === l.id} onChange={() => setLevel(l.id)} />
                {l.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field" style={{ marginTop: 16 }}>
          <label htmlFor="note-text">{t('Not')}</label>
          <textarea
            id="note-text"
            name="note"
            autoComplete="off"
            maxLength={2000}
            placeholder={t('ör. Akşam ayak bileklerimde hafif şişlik vardı…')}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <p className="note" style={{ marginTop: 14 }}>
          <IconInfo />
          <span>{t('Bu not yalnızca kendi takibiniz içindir; uygulama yorum veya öneri üretmez. Ani, belirgin ya da nefes darlığıyla birlikte olan şişlikte bir sağlık profesyoneline başvurun.')}</span>
        </p>
      </Sheet>
    </section>
  );
}
