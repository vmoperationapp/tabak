import { z } from 'zod';

/**
 * Parola ile şifreli yedek (AES-256-GCM, PBKDF2-SHA-256). Kullanıcı dosyayı kendi bulut klasöründe
 * güvenle tutabilir ya da telefonlar arasında taşıyabilir. Parola hiçbir yerde saklanmaz.
 */
export const ENCRYPTED_FORMAT = 'tabak-sifreli';
/** OWASP'ın PBKDF2-HMAC-SHA256 için önerdiği tur sayısı (2023) */
const ITERATIONS = 600_000;
export const MIN_PASSWORD = 8;

const b64 = z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/);
const envelope = z.object({
  format: z.literal(ENCRYPTED_FORMAT),
  version: z.literal(1),
  exportedAt: z.string().max(40),
  kdf: z.object({ name: z.literal('PBKDF2'), hash: z.literal('SHA-256'), iterations: z.number().int().min(100_000).max(5_000_000), salt: b64.max(100) }),
  iv: b64.max(100),
  data: b64,
});
export type Encrypted = z.infer<typeof envelope>;

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const fromBase64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  // NFC: aynı parola iPhone ve Android klavyesinde farklı baytlarla gelebilir
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptText(text: string, password: string, exportedAt = new Date().toISOString()): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  const out: Encrypted = {
    format: ENCRYPTED_FORMAT,
    version: 1,
    exportedAt,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: toBase64(salt) },
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(data)),
  };
  return JSON.stringify(out);
}

/** Şifreli dosyaysa zarfı, değilse null döndürür. */
export function readEncrypted(text: string): Encrypted | null {
  if (!text.slice(0, 200).includes(ENCRYPTED_FORMAT)) return null;
  try {
    const r = envelope.safeParse(JSON.parse(text));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** Parola yanlışsa ya da dosya bozulmuşsa null (GCM ikisini ayırt etmez). */
export async function decryptText(e: Encrypted, password: string): Promise<string | null> {
  try {
    const key = await deriveKey(password, fromBase64(e.kdf.salt), e.kdf.iterations);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(e.iv) }, key, fromBase64(e.data)));
  } catch {
    return null;
  }
}
