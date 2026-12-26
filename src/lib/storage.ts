/**
 * Tarayıcıdan kalıcı depolama ister; böylece disk dolduğunda veya (Safari'de) uzun süre
 * kullanılmadığında verilerin silinme olasılığı azalır. Firefox izin sorabileceği için
 * yalnızca kullanıcı ilk kaydını yaptığında çağrılır.
 */
let asked = false;

export async function requestPersistence(): Promise<boolean | undefined> {
  if (asked || !navigator.storage?.persist) return undefined;
  asked = true;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return undefined;
  }
}

export async function storageInfo(): Promise<{ persisted?: boolean; usage?: number; quota?: number }> {
  const out: { persisted?: boolean; usage?: number; quota?: number } = {};
  try {
    if (navigator.storage?.persisted) out.persisted = await navigator.storage.persisted();
    if (navigator.storage?.estimate) {
      const e = await navigator.storage.estimate();
      out.usage = e.usage;
      out.quota = e.quota;
    }
  } catch {
    /* desteklenmiyor */
  }
  return out;
}

export function isStandalone(): boolean {
  return (
    __NATIVE__ ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
