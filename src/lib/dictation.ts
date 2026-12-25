import { LOCALE } from './i18n';

/**
 * Yalnız CİHAZ ÜSTÜ konuşma tanıma. Tarayıcıların alışılmış Web Speech desteği sesi üreticinin sunucusuna
 * gönderir; bu uygulamada kullanılmaz. `processLocally` desteklenmiyorsa düğme gösterilmez ve kullanıcı
 * klavyesindeki dikte tuşuna yönlendirilir.
 */
interface Recognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  processLocally: boolean;
  start(): void;
  stop(): void;
  abort(): void;
}
interface RecognitionCtor {
  new (): Recognition;
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
}

const ctor = (): RecognitionCtor | undefined => {
  const w = globalThis as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export type LocalSpeech = 'none' | 'downloadable' | 'ready';

/** Çökme bekçisi: sorgu sırasında sekme çökerse işaret silinmeden kalır ve o cihazda bir daha denenmez. */
const GUARD = 'tabak-konusma';

/** Tarayıcıda arayüz var mı? Hizmeti SORGULAMAZ (bkz. `localSpeechStatus`). */
export function localSpeechSupported(): boolean {
  const C = ctor();
  try {
    return !!C?.available && 'processLocally' in C.prototype && localStorage.getItem(GUARD) !== 'deneniyor';
  } catch {
    return false;
  }
}

/**
 * Yalnız kullanıcı düğmeye dokununca çağrılmalı: konuşma hizmetini barındırmayan Chromium türevlerinde
 * `available()` sekmeyi çökertiyor (Playwright'ın headless Chromium 159'unda ölçüldü; Chrome ve Edge 159'da çökmüyor).
 */
export async function localSpeechStatus(): Promise<LocalSpeech> {
  if (!localSpeechSupported()) return 'none';
  try {
    localStorage.setItem(GUARD, 'deneniyor');
    const s = await ctor()!.available!({ langs: [LOCALE], processLocally: true });
    localStorage.removeItem(GUARD);
    return s === 'available' ? 'ready' : s === 'unavailable' ? 'none' : 'downloadable';
  } catch {
    localStorage.removeItem(GUARD);
    return 'none';
  }
}

export async function installLocalSpeech(): Promise<boolean> {
  try {
    return (await ctor()?.install?.({ langs: [LOCALE], processLocally: true })) ?? false;
  } catch {
    return false;
  }
}

export interface Dictation {
  stop: () => void;
}

export function startDictation(on: { text: (t: string) => void; end: () => void; error: () => void }): Dictation {
  const r = new (ctor()!)();
  r.lang = LOCALE;
  r.interimResults = true;
  r.continuous = false;
  r.processLocally = true;
  r.addEventListener('result', (e) => {
    const { results } = e as Event & { results: ArrayLike<ArrayLike<{ transcript: string }>> };
    on.text(Array.from(results, (x) => x[0].transcript).join(' ').trim());
  });
  r.addEventListener('error', () => on.error());
  r.addEventListener('end', () => on.end());
  r.start();
  return { stop: () => r.stop() };
}
