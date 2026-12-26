import { beforeAll, describe, expect, it } from 'vitest';
import { access, MEMBERSHIP_ENABLED, readMembership } from '../../src/lib/membership';

const b64 = (b: Uint8Array | string) => Buffer.from(b).toString('base64url');
let keys: CryptoKeyPair;
const sign = async (body: object, head: object = { alg: 'ES256', typ: 'JWT' }) => {
  const text = `${b64(JSON.stringify(head))}.${b64(JSON.stringify(body))}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, new TextEncoder().encode(text));
  return `${text}.${b64(new Uint8Array(sig))}`;
};
const NOW = Date.UTC(2027, 0, 1);
const premium = { sub: 'rastgele-kimlik', tier: 'premium', exp: NOW / 1000 + 3600 };

beforeAll(async () => {
  keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])) as CryptoKeyPair;
});

describe('üyelik katmanı', () => {
  it('yayımlanan sürümde kapalıdır: sınır yok, herkese açık', () => {
    expect(MEMBERSHIP_ENABLED).toBe(false);
    expect(access('cloudPhoto', 10_000, null)).toEqual({ allowed: true, left: Infinity });
  });

  it('açılırsa sınırı üyeliğe göre uygular', () => {
    expect(access('cloudPhoto', 4, null, true)).toEqual({ allowed: true, left: 1 });
    expect(access('cloudPhoto', 5, null, true)).toEqual({ allowed: false, left: 0 });
    expect(access('cloudPhoto', 9, premium as never, true).allowed).toBe(true);
  });

  it('imzalı belgeyi çevrimdışı doğrular', async () => {
    expect(await readMembership(await sign(premium), keys.publicKey, NOW)).toEqual(premium);
  });

  it('cihazda değiştirilen belge geçersizdir', async () => {
    const [h, , s] = (await sign({ ...premium, tier: 'free' })).split('.');
    expect(await readMembership(`${h}.${b64(JSON.stringify(premium))}.${s}`, keys.publicKey, NOW)).toBeNull();
    const none = `${b64(JSON.stringify({ alg: 'none' }))}.${b64(JSON.stringify(premium))}.`;
    expect(await readMembership(none, keys.publicKey, NOW)).toBeNull();
    expect(await readMembership(await sign(premium, { alg: 'none' }), keys.publicKey, NOW)).toBeNull();
  });

  it('süresi dolunca 7 gün daha geçer, sonra ücretsiz üyeliğe döner', async () => {
    const t = await sign(premium);
    expect(await readMembership(t, keys.publicKey, NOW + 6 * 86_400_000)).not.toBeNull();
    expect(await readMembership(t, keys.publicKey, NOW + 8 * 86_400_000)).toBeNull();
  });

  it('bozuk veya eksik belgede hata fırlatmaz', async () => {
    for (const t of [undefined, '', 'a.b.c', 'a.b.c.d', 'yalnızca metin', await sign({ tier: 'altın', sub: 'x', exp: 1 })])
      expect(await readMembership(t, keys.publicKey, NOW)).toBeNull();
  });
});
