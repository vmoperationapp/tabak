import { Directory, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import type { ReminderEvent } from './ics';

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

/**
 * Uygulama içindeki web görünümü dosya indiremez: dosya geçici klasöre yazılıp paylaşım menüsüne verilir. Alıcı uygulama dosyayı
 * menü kapandıktan sonra da okuyabildiği için hemen silinmez; bir sonraki dışa aktarmada klasör boşaltılır.
 */
export async function shareFile(file: File, title?: string): Promise<void> {
  await Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(() => undefined);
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
 * Bildirim izni verilmezse false döner ve hiçbir şey kurulmaz. Dakiklik izni (exact alarm) istenmez: telefon birkaç dakika kaydırabilir.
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
      return { id: REMINDER_IDS.first + i, title: e.title, body: e.body, channelId: CHANNEL, schedule: { on: { hour, minute }, allowWhileIdle: true } };
    }),
  });
  return true;
}
