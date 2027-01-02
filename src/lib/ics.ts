import { t } from './i18n';
import { isValidTimeKey } from './dates';
import { getSetting } from './db';
import { logError } from './errorLog';
import { MEAL_TYPE_LABELS } from './suggestions';
import type { MealType } from './types';

/**
 * Öğün ve su hatırlatıcıları. Sunucusuz bir web uygulaması kapalıyken bildirim gönderemez; bu yüzden web
 * sürümünde kullanıcının kendi takvimine her gün yinelenen, alarmlı etkinlik olarak eklenir. iOS/Android uygulamasında
 * telefonun kendi bildirimi kullanılır (`scheduleReminders`, native.ts).
 */
export interface Reminders {
  meals: Partial<Record<MealType, string>>;
  /** Su için saatler; boş: kapalı */
  water: string[];
}

export const DEFAULT_REMINDERS: Reminders = { meals: { kahvalti: '08:30', ogle: '12:30', aksam: '19:00' }, water: [] };
export const WATER_TIMES = ['10:00', '12:00', '14:00', '16:00', '18:00'];

export interface ReminderEvent {
  uid: string;
  title: string;
  /** Bildirimde başlığın altındaki satır */
  body: string;
  time: string;
}

export function reminderEvents(r: Reminders): ReminderEvent[] {
  const meals = (Object.entries(r.meals) as [MealType, string | undefined][])
    .filter((e): e is [MealType, string] => !!e[1] && isValidTimeKey(e[1]))
    .map(([type, time]) => ({ uid: `ogun-${type}`, title: t('Yemilo: {0} zamanı', MEAL_TYPE_LABELS[type]), body: t('Öğününüzü eklemek için dokunun.'), time }));
  const water = r.water.filter(isValidTimeKey).map((time, i) => ({ uid: `su-${i + 1}`, title: t('Yemilo: su molası'), body: t('Su eklemek için dokunun.'), time }));
  return [...meals, ...water].sort((a, b) => a.time.localeCompare(b.time));
}

/** Telefon uygulamasında yedekle ya da taşımayla gelen saatleri de kurar. Ekran bunu beklemez: telefon önce bildirim izni sorabilir. */
export async function setUpReminders(say: (message: string) => void): Promise<void> {
  if (!__NATIVE__) return;
  try {
    const r = await getSetting<Reminders | null>('reminders', null);
    if (r && !(await (await import('./native')).scheduleSaved(r))) say(t('Bildirim izni kapalı. Telefon ayarlarından Yemilo için bildirimleri açın.'));
  } catch (e) {
    void logError(e);
    say(t('Hatırlatıcılar kurulamadı. Tekrar deneyin.'));
  }
}

const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
const stamp = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;

/** RFC 5545: satırlar 75 baytı geçemez; devam satırı boşlukla başlar */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** Saatler "yüzen" yerel saattir: yaz saati ve seyahatte cihazın saatine uyar. */
export function buildIcs(events: ReminderEvent[], startDate: string, now = new Date()): string {
  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Yemilo//Hatirlatici//TR',
    'CALSCALE:GREGORIAN',
    ...events.flatMap((e) => [
      'BEGIN:VEVENT',
      // Kimlik eski adla kalır: dosya yeniden eklenince takvim aynı etkinliği günceller
      `UID:${e.uid}@tabak`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${stamp(startDate, e.time)}`,
      'DURATION:PT10M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:${esc(e.title)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(e.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
