import { Directory, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { Health } from '@capgo/capacitor-health';
import { dateKey } from './dates';
import { t } from './i18n';
import { reminderEvents, type ReminderEvent, type Reminders } from './ics';
import { okKg } from './weight';
import type { ImportedWeight } from './weightImport';

/**
 * Yalnız iOS/Android uygulamasında yüklenen parçalar (docs/native.md). Web derlemesinde `__NATIVE__` false olduğundan bu dosya
 * pakete girmez.
 */

const toBase64 = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',', 2)[1] ?? '');
    r.onerror = () => reject(r.error ?? new Error('Dosya okunamadı'));
    r.readAsDataURL(file);
  });

const FOLDER = 'disa-aktarim';
const clearExports = () => Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(() => undefined);

/**
 * Uygulama içindeki web görünümü dosya indiremez: dosya geçici klasöre yazılıp paylaşım menüsüne verilir. Alıcı uygulama dosyayı
 * menü kapandıktan sonra da okuyabildiği için hemen silinmez; bir sonraki dışa aktarmada klasör boşaltılır.
 */
export async function shareFile(file: File, title?: string): Promise<void> {
  await clearExports();
  const { uri } = await Filesystem.writeFile({ path: `${FOLDER}/${file.name}`, data: await toBase64(file), directory: Directory.Cache, recursive: true });
  try {
    await Share.share({ title: title ?? file.name, files: [uri] });
  } catch (e) {
    // Kişi menüyü kapattıysa hata değildir
    if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e;
  }
}

/** Hatırlatıcı bildirimlerinin numaraları: başka bildirim eklenirse karışmasın */
const REMINDER_IDS = { first: 100, last: 199 };
const CHANNEL = 'hatirlatici';

/**
 * Hatırlatıcıları telefonun kendi bildirimi olarak her gün yineletir; sunucu yoktur. Önce eskileri kaldırılır, boş liste hepsini kapatır.
 * Bildirim izni verilmezse false döner ve hiçbir şey kurulmaz. Dakiklik izni (exact alarm) istenmez: telefon birkaç dakika kaydırabilir;
 * `isExactNotification: false` olmazsa eklenti "Alarmlar ve hatırlatıcılar" ayar ekranını açıyor.
 */
export async function scheduleReminders(events: ReminderEvent[], channelName: string): Promise<boolean> {
  if (events.length) {
    let { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') display = (await LocalNotifications.requestPermissions()).display;
    if (display !== 'granted') return false;
  }
  const { notifications } = await LocalNotifications.getPending();
  const old = notifications.filter((n) => n.id >= REMINDER_IDS.first && n.id <= REMINDER_IDS.last).map(({ id }) => ({ id }));
  if (old.length) await LocalNotifications.cancel({ notifications: old });
  if (!events.length) return true;
  // Kanal yalnız Android'de vardır
  await LocalNotifications.createChannel({ id: CHANNEL, name: channelName, importance: 3 }).catch(() => undefined);
  await LocalNotifications.schedule({
    notifications: events.map((e, i) => {
      const [hour, minute] = e.time.split(':').map(Number);
      return { id: REMINDER_IDS.first + i, title: e.title, body: e.body, channelId: CHANNEL, isExactNotification: false, schedule: { on: { hour, minute }, allowWhileIdle: true } };
    }),
  });
  return true;
}

/** Kişinin seçtiği saatleri kurar; yedekle ve taşımayla gelenler de buradan geçer */
export const scheduleSaved = (r: Reminders) => scheduleReminders(reminderEvents(r), t('Öğün ve su hatırlatıcıları'));

/** "Tüm verileri sil": son dışa aktarılan yedek dosyası geçici klasörde, kurulu bildirimler telefonda kalmasın */
export async function clearTraces(): Promise<void> {
  await clearExports();
  await scheduleReminders([], '');
}

/**
 * Telefonun sağlık uygulamasındaki (Health Connect ya da Apple Health) kilo ölçümleri; günün son ölçümü alınır. Yalnız kilo okunur,
 * hiçbir şey yazılmaz. `null`: sağlık uygulaması yok ya da izin verilmedi. Apple, okuma izninin reddedildiğini uygulamaya bildirmez;
 * o durumda liste boş gelir.
 */
export async function readHealthWeights(): Promise<ImportedWeight[] | null> {
  if (!(await Health.isAvailable()).available) return null;
  const status = await Health.requestAuthorization({ read: ['weight'], write: [], requestHistoryAccess: true });
  if (!status.readAuthorized.includes('weight') && status.readDenied.includes('weight')) return null;
  const { samples } = await Health.readSamples({ dataType: 'weight', startDate: new Date(2000, 0, 1).toISOString(), endDate: new Date().toISOString(), limit: 10_000, ascending: true });
  const byDay = new Map<string, number>();
  for (const s of samples) if (okKg(s.value)) byDay.set(dateKey(new Date(s.startDate)), Math.round(s.value * 10) / 10);
  return [...byDay].map(([date, kg]) => ({ date, kg }));
}
