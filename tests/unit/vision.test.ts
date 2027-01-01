import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TAP_SQUARE, tapSquare, isolateFood } from '../../src/lib/visionCrop';
import { decodeLabels, rankLabels } from '../../src/lib/visionScore';
import { resizeBicubicRGB, toSiglipCHW } from '../../src/lib/resize';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID } from '../../src/data/usda';
import { VISION_LABELS, VISION_LABELS_ADDED, VISION_LABELS_US, VISION_LABELS_WORLD } from '../../src/data/visionLabels';
import { LABELS_FILE, MODEL_CACHE, VISION_MODEL } from '../../src/lib/visionConfig';
import { isVisionModelCached, loadModel } from '../../src/lib/visionDownload';

const enc = (v: number[]) => Buffer.from(Float32Array.from(v).buffer).toString('base64');

describe('görsel puanlama', () => {
  const labels = decodeLabels({
    dim: 3,
    labels: [
      { id: 'a', emb: enc([1, 0, 0]) },
      { id: 'b', emb: enc([0, 1, 0]) },
      { id: 'c', emb: enc([0.6, 0.8, 0]) },
    ],
  });

  it('kosinüs benzerliğine göre sıralar ve ilk k sonucu verir', () => {
    const r = rankLabels([2, 0.2, 0], labels, 2, 0.1);
    expect(r.map((x) => x.id)).toEqual(['a', 'c']);
    expect(r[0].score).toBeCloseTo(2 / Math.hypot(2, 0.2), 6);
  });

  it('en iyi skor eşiğin altındaysa hiçbir öneri vermez (sahte sonuç üretmez)', () => {
    expect(rankLabels([0, 0, 1], labels, 3, 0.04)).toEqual([]);
  });

  it('ilk öneri kendi eşiğini geçemezse sonraki eşikler önemsizdir', () => {
    const weak = [0.05, 0, 1];
    expect(rankLabels(weak, labels, 3, 0.04).length).toBeGreaterThan(0);
    expect(rankLabels(weak, labels, 3, 0.04, 0.07)).toEqual([]);
  });

  it('eşiğin altındaki ikincil adayları atar', () => {
    const r = rankLabels([1, 0, 0.01], labels, 3, 0.5);
    expect(r.map((x) => x.id)).toEqual(['a', 'c']);
  });

  it('boyutu tutmayan gömme reddedilir', () => {
    expect(() => decodeLabels({ dim: 4, labels: [{ id: 'x', emb: enc([1, 2, 3]) }] })).toThrow();
  });
});

describe('fotoğrafta ayırt edilemeyen yemekler', () => {
  it('tek öneri olur, boşalan yere sıradaki yemek gelir', () => {
    const labels = decodeLabels({ dim: 3, labels: [
      { id: 'et-doner-durum', emb: enc([1, 0, 0]) }, { id: 'tavuk-doner-durum', emb: enc([0.99, 0.1, 0]) },
      { id: 'lahmacun', emb: enc([0.8, 0.6, 0]) }, { id: 'simit', emb: enc([0.7, 0.7, 0]) } ] });
    const r = rankLabels([1, 0, 0], labels, 2, 0.04);
    expect(r.map((x) => x.id)).toEqual(['et-doner-durum', 'lahmacun']);
    expect(r[0].twins).toEqual(['tavuk-doner-durum']);
    expect(r[1].twins).toBeUndefined();
  });
});

describe('model indirme', () => {
  const files: Record<string, Uint8Array> = { '/m/0.bin': Uint8Array.from([1, 2, 3]), '/m/1.bin': Uint8Array.from([4, 5]) };
  const manifest = JSON.stringify({ bytes: 5, parts: [3, 2], sha256: createHash('sha256').update(Uint8Array.from([1, 2, 3, 4, 5])).digest('hex') });
  let store: Map<string, Uint8Array | string>;
  let asked: string[];
  let broken = '';

  beforeEach(() => {
    store = new Map();
    asked = [];
    broken = '';
    const cache = {
      match: async (u: string) => (store.has(u) ? new Response(store.get(u) as BodyInit) : undefined),
      put: async (u: string, r: Response) => void store.set(u, new Uint8Array(await r.arrayBuffer())),
      keys: async () => [...store.keys()].map((url) => ({ url })),
    };
    vi.stubGlobal('caches', { open: async () => cache, delete: async (n: string) => (n === MODEL_CACHE && store.clear(), true) });
    vi.stubGlobal('fetch', async (u: string) => {
      asked.push(u);
      if (u === broken) throw new TypeError('ağ koptu');
      return new Response(u.endsWith('.json') ? manifest : (files[u] as BodyInit));
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('yarım parçayı baştan alır, öncekini tekrar indirmez', async () => {
    let requests = 0;
    vi.stubGlobal('fetch', async (u: string) => {
      asked.push(u);
      if (u.endsWith('1.bin') && ++requests === 1) return new Response(new Uint8Array([99]));
      return new Response(u.endsWith('.json') ? manifest : (files[u] as BodyInit));
    });
    expect([...(await loadModel('/m/', () => {}))]).toEqual([1,2,3,4,5]);
    expect(asked).toEqual(['/m/model.json','/m/0.bin','/m/1.bin','/m/1.bin']);
  });

  it('yarıda kalan indirme bittiği parçadan sürer; tamamlanmadan indirilmiş sayılmaz', async () => {
    broken = '/m/1.bin';
    await expect(loadModel('/m/', () => {})).rejects.toThrow();
    expect(await isVisionModelCached()).toBe(false);
    broken = '';
    asked = [];
    const seen: number[] = [];
    expect([...(await loadModel('/m/', (n) => seen.push(n)))]).toEqual([1, 2, 3, 4, 5]);
    expect(asked).toEqual(['/m/model.json', '/m/1.bin']);
    expect(seen.at(-1)).toBe(5);
    expect(await isVisionModelCached()).toBe(true);
    asked = [];
    await loadModel('/m/', () => {});
    expect(asked).toEqual([]); // çevrimdışı
  });

  it('bozuk inen model saklanmaz', async () => {
    const good = files['/m/1.bin'];
    files['/m/1.bin'] = Uint8Array.from([4, 9]);
    await expect(loadModel('/m/', () => {})).rejects.toThrow('bozuk');
    expect(store.size).toBe(0);
    files['/m/1.bin'] = good;
  });

  it('depodaki model dosyaları kendi künyesiyle tutarlıdır', () => {
    const dir = `public/models/${VISION_MODEL.dir}/`;
    const m = JSON.parse(readFileSync(`${dir}model.json`, 'utf8'));
    const hash = createHash('sha256');
    for (const [i, size] of m.parts.entries()) {
      const b = readFileSync(`${dir}${i}.bin`);
      expect(b.length).toBe(size);
      hash.update(b);
    }
    expect(hash.digest('hex')).toBe(m.sha256);
  });
});

describe('dokunulan yerin karesi', () => {
  it('dokunulan noktayı ortalar', () => {
    expect(tapSquare(1000, 800, { x: 0.5, y: 0.5 })).toEqual({ x: 500 - 140, y: 400 - 140, size: 800 * TAP_SQUARE });
  });
  it('kenarda fotoğrafın dışına taşmaz', () => {
    for (const [x, y] of [[0, 0], [1, 1], [0, 1], [1, 0]]) {
      const s = tapSquare(640, 480, { x, y });
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.x + s.size).toBeLessThanOrEqual(640);
      expect(s.y + s.size).toBeLessThanOrEqual(480);
    }
  });
  it('bir piksellik görselde de geçerlidir', () => {
    expect(tapSquare(1, 1, { x: 0.5, y: 0.5 })).toEqual({ x: 0, y: 0, size: 1 });
  });
});

describe('SigLIP ön işleme', () => {
  it('bicubic küçültme Pillow (Image.BICUBIC) ile aynı sonucu verir', () => {
    const W = 9;
    const H = 7;
    const src = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const p = (y * W + x) * 4;
        src[p] = (x * 37 + y * 11) % 256;
        src[p + 1] = (x * 5 + y * 53) % 256;
        src[p + 2] = (x * x * 3 + y * 7) % 256;
        src[p + 3] = 255;
      }
    // Pillow 12: Image.resize((4, 5), Image.BICUBIC) çıktısı
    const expected = [
      28, 16, 4, 109, 27, 26, 188, 39, 83, 57, 50, 163, 42, 86, 13, 123, 97, 35, 204, 109, 92, 72, 120, 172, 58, 175, 23, 140, 186, 45,
      207, 198, 102, 80, 209, 182, 74, 128, 33, 163, 139, 55, 152, 151, 112, 52, 162, 192, 88, 39, 42, 177, 50, 64, 168, 62, 121, 67, 73,
      201,
    ];
    expect(Array.from(resizeBicubicRGB(src, W, H, 4, 5))).toEqual(expected);
  });

  it('normalizasyon (x/255 − 0,5) / 0,5 ve CHW düzeni', () => {
    // 1×1 görüntü: R=0, G=127,5, B=255 → kanal başına [-1, 0, 1]
    expect(Array.from(toSiglipCHW(Float32Array.from([0, 127.5, 255]), 1))).toEqual([-1, 0, 1]);
    // 2×2 görüntü: dört piksel, kanal blokları ardışık (önce tüm R, sonra G, sonra B)
    const px = [255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255];
    const chw = Array.from(toSiglipCHW(Float32Array.from(px), 2));
    expect(chw.slice(0, 4)).toEqual([1, -1, -1, 1]);
    expect(chw.slice(4, 8)).toEqual([-1, 1, -1, 1]);
    expect(chw.slice(8, 12)).toEqual([-1, -1, 1, 1]);
  });
});

describe('etiket dosyası', () => {
  const json = JSON.parse(readFileSync(`public/models/${LABELS_FILE}`, 'utf8'));

  it('yapılandırılmış modelle ve katalogla tutarlıdır', () => {
    expect(json.model).toBe(VISION_MODEL.id);
    const ids = json.labels.map((l: { id: string }) => l.id);
    expect(ids).toEqual([...Object.keys(VISION_LABELS), ...Object.keys(VISION_LABELS_US), ...Object.keys(VISION_LABELS_WORLD), ...Object.keys(VISION_LABELS_ADDED)]);
    for (const id of ids) expect(CATALOG_BY_ID.has(id) || USDA_BY_ID.has(id), id).toBe(true);
  });

  it('gömmelerin boyu 1’e yakındır (fotoğraflarla düzeltilen vektörler tam birim değildir)', () => {
    const turkish = Object.keys(VISION_LABELS);
    for (const l of decodeLabels(json)) {
      const n = Math.hypot(...l.v);
      // Dünya mutfağının skoru bilerek 0,9, yeni Türk yemeklerininki 0,95 ile çarpılır (scripts/ml/head-train.py)
      const k = l.id.startsWith('dy-') ? 0.9 : l.id.startsWith('us-') || l.id in VISION_LABELS_ADDED || turkish.indexOf(l.id) <= turkish.indexOf('leblebi') ? 1 : 0.95;
      expect(n / k, l.id).toBeGreaterThan(0.95);
      expect(n / k, l.id).toBeLessThan(1.05);
    }
  });
});

import { contextualParts, refinePart } from '../../src/lib/visionParts';

it('yakın plan belirsiz adayları sıralar, kesin yemekleri değiştirmez', () => {
  const part = { id: 'makarna', x: 0.4, y: 0.5 };
  const ask = { ...part, choices: ['makarna', 'taze-fasulye'] };
  const ranks = [{ id: 'taze-fasulye', score: 0.17 }, { id: 'sarma', score: 0.1 }];
  expect(refinePart(part, ranks).id).toBe(part.id);
  expect(refinePart(ask, ranks).choices).toEqual(['taze-fasulye', 'makarna']);
  expect(refinePart(ask, [{ id: 'sarma', score: 0.06 }])).toBe(ask);
  expect(refinePart(ask, [{ id: 'ayran', score: 0.13 }, { id: 'yogurt', score: 0.12 }]).choices)
    .toEqual(['makarna', 'ayran', 'yogurt', 'taze-fasulye']);
});
it('içecek bölgesinde iki modelin ortak kategorisini öne alır', () => {
  const p = { id: 'kola', x: 0.5, y: 0.5, choices: ['kola','yogurt','ayran','sut'], closeUp: ['yogurt','ayran'] };
  expect(contextualParts([p], CATALOG_BY_ID)[0].choices).toEqual(['ayran','kola','sut']);
});

it('isolates neighboring food without modifying the source pixels', () => {
  const pixels = new Uint8ClampedArray(8 * 8 * 4).fill(42);
  const masks = [new Float32Array([1,0,1,0]), new Float32Array([0,1,0,1])];
  const crop = isolateFood(pixels, 8, 8, masks, 0);
  expect(crop.data[(4 * crop.width + 4) * 4]).toBe(42);
  expect(crop.data[(4 * crop.width + 7) * 4]).toBe(128);
  expect(pixels.every(v => v === 42)).toBe(true);
});
it('asks for confirmation when a strong independent crop contradicts a named part', () => {
  const part = { x: .3, y: .5, id: 'kola' };
  expect(refinePart(part, [{id:'ayran',score:.18},{id:'sut',score:.11}]).choices).toEqual(['kola','ayran']);
});
