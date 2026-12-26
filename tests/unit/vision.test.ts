import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TAP_SQUARE, tapSquare } from '../../src/lib/visionCrop';
import { decodeLabels, rankLabels } from '../../src/lib/visionScore';
import { resizeBicubicRGB, toSiglipCHW } from '../../src/lib/resize';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID } from '../../src/data/usda';
import { VISION_LABELS, VISION_LABELS_US, VISION_LABELS_WORLD } from '../../src/data/visionLabels';
import { VISION_MODEL } from '../../src/lib/visionConfig';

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

  it('eşiğin altındaki ikincil adayları atar', () => {
    const r = rankLabels([1, 0, 0.01], labels, 3, 0.5);
    expect(r.map((x) => x.id)).toEqual(['a', 'c']);
  });

  it('boyutu tutmayan gömme reddedilir', () => {
    expect(() => decodeLabels({ dim: 4, labels: [{ id: 'x', emb: enc([1, 2, 3]) }] })).toThrow();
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
  const json = JSON.parse(readFileSync('public/models/tabak-labels.json', 'utf8'));

  it('yapılandırılmış modelle ve katalogla tutarlıdır', () => {
    expect(json.model).toBe(VISION_MODEL.id);
    expect(json.revision).toBe(VISION_MODEL.revision);
    expect(json.dtype).toBe(VISION_MODEL.dtype);
    const ids = json.labels.map((l: { id: string }) => l.id);
    expect(ids).toEqual([...Object.keys(VISION_LABELS), ...Object.keys(VISION_LABELS_US), ...Object.keys(VISION_LABELS_WORLD)]);
    for (const id of ids) expect(CATALOG_BY_ID.has(id) || USDA_BY_ID.has(id), id).toBe(true);
  });

  it('gömmelerin boyu 1’e yakındır (fotoğraflarla düzeltilen vektörler tam birim değildir)', () => {
    for (const l of decodeLabels(json)) {
      const n = Math.hypot(...l.v);
      // Dünya mutfağının skoru bilerek 0,9 ile çarpılır (scripts/ml/head-train.py, PRIOR)
      const k = l.id.startsWith('dy-') ? 0.9 : 1;
      expect(n / k, l.id).toBeGreaterThan(0.95);
      expect(n / k, l.id).toBeLessThan(1.05);
    }
  });
});
