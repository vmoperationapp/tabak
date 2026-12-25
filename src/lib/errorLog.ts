import { db } from './db';
import { parseHash } from './router';

/**
 * Hata kaydı yalnız bu cihazda durur; harici analiz servisi yoktur ve hiçbir yere gönderilmez.
 * Kullanıcı isterse Ayarlar > Hata kayıtları'ndan metni kopyalayıp kendisi paylaşır.
 * Ekran adı dışında adres (tarih, kayıt kimliği) yazılmaz.
 */
export const MAX_ERRORS = 50;
/** Aynı hata döngüye girerse kaydı doldurmasın */
const recent = new Map<string, number>();
const REPEAT_MS = 10_000;

export async function logError(error: unknown, now = Date.now()): Promise<void> {
  const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Bilinmeyen hata');
  if (e.name === 'AbortError') return;
  const message = `${e.name}: ${e.message}`.slice(0, 500);
  if (now - (recent.get(message) ?? -Infinity) < REPEAT_MS) return;
  recent.set(message, now);
  const screen = parseHash(globalThis.location?.hash ?? '').segments[0] ?? 'bugun';
  try {
    await db.errors.add({ at: now, message, stack: e.stack?.slice(0, 3000), screen, version: __APP_VERSION__ });
    const extra = (await db.errors.count()) - MAX_ERRORS;
    if (extra > 0) await db.errors.bulkDelete(await db.errors.orderBy('id').limit(extra).primaryKeys());
  } catch {
    /* Veritabanı açılamıyorsa kayıt da tutulamaz; konsol yeterli */
  }
}

export function watchErrors(): void {
  window.addEventListener('error', (e) => void logError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => void logError(e.reason));
}
