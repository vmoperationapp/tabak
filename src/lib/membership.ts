/**
 * Üyelik katmanı (docs/uyelik-mimarisi.md). ŞU ANDA KAPALI: `MEMBERSHIP_ENABLED` false iken her özellik herkese açıktır, hiçbir
 * ekranda fiyat veya kilit görünmez, hiçbir yere istek gitmez. Açmak ayrı bir karar ister.
 *
 * Kural: bugün ücretsiz olan hiçbir özellik ücretliye alınmaz. Ücretli olabilecekler yalnız her kullanımında bize gider yazan
 * (sunucu, yapay zekâ servisi) yeni özelliklerdir. Güvenlik kuralları, yedek alma ve silme hiçbir zaman üyeliğe bağlanmaz.
 */
export const MEMBERSHIP_ENABLED: boolean = false;

export type Tier = 'free' | 'premium';

/** Üyeliğe bağlanabilecek özellikler. Listede olmayan her şey ücretsizdir ve öyle kalır. */
export const PAID_FEATURES = {
  /** Fotoğrafı, kişi her seferinde onaylarsa bulut modeline gönderen ayrıntılı tabak analizi. Sınır: ayda kaç analiz */
  cloudPhoto: { free: 5, premium: 150 },
  /** Cihazlar arası uçtan uca şifreli eşitleme. Sınır: kaç cihaz (1 = yalnız bu cihaz, yani eşitleme yok) */
  sync: { free: 1, premium: 5 },
} as const satisfies Record<string, Record<Tier, number>>;
export type PaidFeature = keyof typeof PAID_FEATURES;

/** Sunucunun imzaladığı üyelik belgesinin içeriği. Ad, e-posta veya sağlık bilgisi taşımaz. */
export interface Membership {
  /** Rastgele üretilmiş hesap kimliği */
  sub: string;
  tier: Tier;
  /** Geçerlilik sonu (saniye). Kısa tutulur; uygulama çevrimiçi oldukça yenilenir. */
  exp: number;
}

/** Üyelik belgesinin süresi dolduktan sonra çevrimdışı kalan kişiye tanınan süre */
const GRACE_SECONDS = 7 * 86_400;

const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/**
 * Belgeyi (`başlık.içerik.imza`, ES256) cihazda, açık anahtarla doğrular: çevrimdışıyken de çalışır, cihazda değiştirilen belge
 * geçersiz sayılır. Geçersiz, süresi dolmuş veya bozuk belge hata vermez; kişi ücretsiz üye sayılır.
 */
export async function readMembership(token: string | undefined, publicKey: CryptoKey, now = Date.now()): Promise<Membership | null> {
  try {
    const [head, body, sig, extra] = (token ?? '').split('.');
    if (!sig || extra !== undefined) return null;
    if (JSON.parse(new TextDecoder().decode(fromBase64Url(head))).alg !== 'ES256') return null;
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, fromBase64Url(sig), new TextEncoder().encode(`${head}.${body}`));
    if (!ok) return null;
    const m = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as Membership;
    if ((m.tier !== 'free' && m.tier !== 'premium') || typeof m.sub !== 'string' || !Number.isFinite(m.exp)) return null;
    return now / 1000 <= m.exp + GRACE_SECONDS ? { sub: m.sub, tier: m.tier, exp: m.exp } : null;
  } catch {
    return null;
  }
}

export interface Access {
  allowed: boolean;
  /** Kalan hak; sınır yoksa Infinity */
  left: number;
}

/**
 * Bir özellik şu anda kullanılabilir mi? Cihazdaki sayaç yalnız ekranda göstermek içindir; bağlayıcı sınır sunucudadır, çünkü
 * tarayıcı verisini silen kişi cihazdaki sayacı sıfırlar.
 */
export function access(feature: PaidFeature, used: number, membership: Membership | null, enabled = MEMBERSHIP_ENABLED): Access {
  if (!enabled) return { allowed: true, left: Infinity };
  const left = Math.max(0, PAID_FEATURES[feature][membership?.tier ?? 'free'] - used);
  return { allowed: left > 0, left };
}
