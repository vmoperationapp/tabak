import { t } from '../lib/i18n';
import { useState } from 'react';
import { setSetting } from '../lib/db';
import { saveFile } from '../lib/download';
import { buildIcs, DEFAULT_REMINDERS, reminderEvents, WATER_TIMES, type Reminders } from '../lib/ics';
import { DEFAULT_TIME, MEAL_TYPE_LABELS, MEAL_TYPE_ORDER } from '../lib/suggestions';
import { useSetting } from '../hooks/useData';
import { useToast } from '../components/Toast';
import { IconCalendar, IconInfo } from '../components/Icons';

export function RemindersScreen({ today }: { today: string }) {
  const saved = useSetting<Reminders>('reminders', DEFAULT_REMINDERS);
  if (!saved) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;
  return <ReminderForm initial={saved} today={today} />;
}

function ReminderForm({ initial, today }: { initial: Reminders; today: string }) {
  const toast = useToast();
  const [r, setR] = useState(initial);
  const events = reminderEvents(r);

  async function toCalendar() {
    try {
      await setSetting('reminders', r);
      await saveFile(new File([buildIcs(events, today)], 'yemilo-hatirlatici.ics', { type: 'text/calendar;charset=utf-8' }));
      toast.show(t('Takvim dosyası hazırlandı. Açıp takviminize ekleyin.'));
    } catch {
      toast.show(t('Takvim dosyası oluşturulamadı. Tekrar deneyin.'));
    }
  }

  /** iOS/Android uygulaması: telefonun kendi bildirimi */
  async function toNotifications() {
    try {
      const { scheduleReminders } = await import('../lib/native');
      const ok = await scheduleReminders(events, t('Öğün ve su hatırlatıcıları'));
      if (!ok) return toast.show(t('Bildirim izni kapalı. Telefon ayarlarından Yemilo için bildirimleri açın.'));
      await setSetting('reminders', r);
      toast.show(events.length ? t('{0} hatırlatıcı kuruldu.', events.length) : t('Hatırlatıcılar kapatıldı.'));
    } catch {
      toast.show(t('Hatırlatıcılar kurulamadı. Tekrar deneyin.'));
    }
  }

  return (
    <>
      <p className="muted">{__NATIVE__ ? t('Seçtiğiniz saatlerde telefonunuz bildirim gösterir. Uygulama kapalıyken de çalışır.') : t('Seçtiğiniz saatler telefonunuzun takvimine her gün yinelenen, uyarılı etkinlik olarak eklenir. Uyarıyı uygulama değil takviminiz verir; bu yüzden uygulama kapalıyken de çalışır.')}</p>
      <fieldset>
        <legend>{t('Öğün hatırlatıcıları')}</legend>
        <div className="choices">
          {MEAL_TYPE_ORDER.map((type) => {
            const time = r.meals[type];
            return (
              <div key={type} className="reminder-row">
                <label className="choice">
                  <input type="checkbox" checked={!!time} onChange={(e) => setR((x) => ({ ...x, meals: { ...x.meals, [type]: e.target.checked ? DEFAULT_TIME[type] : undefined } }))} />
                  <span className="text">
                    <strong>{MEAL_TYPE_LABELS[type]}</strong>
                  </span>
                </label>
                <input
                  type="time"
                  aria-label={t('{0} saati', MEAL_TYPE_LABELS[type])}
                  value={time ?? ''}
                  disabled={!time}
                  onChange={(e) => e.target.value && setR((x) => ({ ...x, meals: { ...x.meals, [type]: e.target.value } }))}
                />
              </div>
            );
          })}
        </div>
      </fieldset>
      <label className="choice" style={{ marginTop: 14 }}>
        <input type="checkbox" checked={r.water.length > 0} onChange={(e) => setR((x) => ({ ...x, water: e.target.checked ? WATER_TIMES : [] }))} />
        <span className="text">
          <strong>{t('Su molası hatırlatıcısı')}</strong>
          <span>{t('Gün içinde {0}. Hekiminiz sıvı sınırı verdiyse açmayın.', WATER_TIMES.join(', '))}</span>
        </span>
      </label>
      {__NATIVE__ ? (
        <button type="button" className="btn btn-primary btn-block btn-big" style={{ marginTop: 18 }} onClick={toNotifications}>
          {t('Kaydet')}
        </button>
      ) : (
        <button type="button" className="btn btn-primary btn-block btn-big" style={{ marginTop: 18 }} disabled={events.length === 0} onClick={toCalendar}>
          <IconCalendar /> {t('Takvime ekle ({0} hatırlatıcı)', events.length)}
        </button>
      )}
      {!__NATIVE__ && <p className="note" style={{ marginTop: 14 }}>
        <IconInfo />
        <span>{t('iPhone’da dosyaya dokununca “Tümünü Ekle” çıkar. Android’de indirilen dosyayı takvim uygulamanızla açın. Saatleri değiştirirseniz takviminizdeki eski “Yemilo” veya “Tabak” etkinliklerini silip yeniden ekleyin; kaldırmak için de etkinliği takvimden silmeniz yeterli.')}</span>
      </p>}
    </>
  );
}
