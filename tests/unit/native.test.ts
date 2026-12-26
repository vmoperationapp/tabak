import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const permissions = (xml: string) => [...xml.matchAll(/<uses-permission\s[^>]*?android:name="([^"]+)"([^>]*)/g)].map((m) => ({ name: m[1], removed: /tools:node="remove"/.test(m[2]) }));

describe('telefon uygulamasının sağlık izinleri', () => {
  it('yalnız kilo okunur: eklentinin getirdiği öteki sağlık izinleri çıkarılmıştır', () => {
    const app = permissions(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8'));
    const plugin = permissions(readFileSync('node_modules/@capgo/capacitor-health/android/src/main/AndroidManifest.xml', 'utf8')).map((p) => p.name);
    const removed = new Set(app.filter((p) => p.removed).map((p) => p.name));
    expect(plugin.length).toBeGreaterThan(10);
    expect(plugin.filter((p) => p.includes('.health.') && !removed.has(p))).toEqual(['android.permission.health.READ_WEIGHT']);
    expect(app.filter((p) => p.name.includes('.health.') && !p.removed).map((p) => p.name)).toEqual(['android.permission.health.READ_WEIGHT', 'android.permission.health.READ_HEALTH_DATA_HISTORY']);
  });
});

const health = vi.hoisted(() => ({ isAvailable: vi.fn(), requestAuthorization: vi.fn(), readSamples: vi.fn() }));
vi.mock('@capgo/capacitor-health', () => ({ Health: health }));

describe('sağlık uygulamasından kilo', () => {
  it('günün son ölçümünü yerel güne yazar, akıl dışı değeri atar', async () => {
    const { readHealthWeights } = await import('../../src/lib/native');
    health.isAvailable.mockResolvedValue({ available: true });
    health.requestAuthorization.mockResolvedValue({ readAuthorized: ['weight'], readDenied: [], writeAuthorized: [], writeDenied: [] });
    health.readSamples.mockResolvedValue({
      samples: [
        { value: 71.24, startDate: '2026-12-20T05:00:00.000Z' },
        { value: 71.5, startDate: '2026-12-20T18:00:00.000Z' },
        { value: 70.96, startDate: '2026-12-20T22:30:00.000Z' }, // İstanbul'da ertesi gün 01.30
        { value: 0, startDate: '2026-12-22T05:00:00.000Z' },
      ],
    });
    expect(await readHealthWeights()).toEqual([{ date: '2026-12-20', kg: 71.5 }, { date: '2026-12-21', kg: 71 }]);
    expect(health.requestAuthorization).toHaveBeenCalledWith({ read: ['weight'], write: [], requestHistoryAccess: true });
  });
  it('sağlık uygulaması yoksa ya da izin verilmezse veri uydurmaz', async () => {
    const { readHealthWeights } = await import('../../src/lib/native');
    health.isAvailable.mockResolvedValue({ available: false });
    expect(await readHealthWeights()).toBeNull();
    health.isAvailable.mockResolvedValue({ available: true });
    health.requestAuthorization.mockResolvedValue({ readAuthorized: [], readDenied: ['weight'], writeAuthorized: [], writeDenied: [] });
    expect(await readHealthWeights()).toBeNull();
  });
});
