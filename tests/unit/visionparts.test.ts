import { describe, expect, it } from 'vitest';
import { MAX_PARTS, partWindows, pickParts } from '../../src/lib/visionParts';
import type { LabelVector } from '../../src/lib/visionScore';

const DIM = 768;
const axis = (i: number, scale = 1) => {
  const v = new Float32Array(DIM);
  v[i] = scale;
  return v;
};
/** Birbirine dik etiketler: hangi pencerenin neye benzediği elle kurulabilsin */
const labels = ['pilav', 'fasulye', 'cacik', 'simit', 'ayran', 'baklava'].map((id, i) => ({ id, v: axis(i) }) as LabelVector);
const { centers } = partWindows(1000, 1000);
/** Her pencereye, merkezinin yerine göre bir etiket verir; `null` hiçbir yemeğe benzemez */
const scene = (at: (x: number, y: number) => number | null) => {
  const emb = new Float32Array(centers.length * DIM);
  centers.forEach((c, w) => {
    const l = at(c.x, c.y);
    emb.set(l === null ? axis(500) : axis(l, 3), w * DIM);
  });
  return emb;
};

describe('tabaktaki yiyecekleri ayırma', () => {
  it('pencereler fotoğrafın içinde ve en-boy oranına uygun', () => {
    for (const [w, h] of [[1000, 1000], [1600, 900], [600, 1200]] as const) {
      const p = partWindows(w, h);
      expect(p.mask).toHaveLength(p.count * 196);
      expect(p.centers).toHaveLength(p.count);
      expect(p.count).toBeLessThan(400);
      for (let i = 0; i < p.count; i++) {
        const open = p.mask.subarray(i * 196, (i + 1) * 196).filter((v) => v === 0).length;
        expect(open).toBeGreaterThanOrEqual(4);
      }
      expect(p.centers.every((c) => c.x > 0 && c.x < 1 && c.y > 0 && c.y < 1)).toBe(true);
    }
  });

  it('yan yana iki yiyeceği yeriyle bulur', () => {
    const got = pickParts(scene((x) => (x < 0.5 ? 0 : 1)), centers, labels);
    expect(got.map((p) => p.id).sort()).toEqual(['fasulye', 'pilav']);
    expect(got.find((p) => p.id === 'pilav')!.x).toBeLessThan(0.45);
    expect(got.find((p) => p.id === 'fasulye')!.x).toBeGreaterThan(0.55);
  });

  it('tek yiyecekli fotoğrafta tek sonuç, yemeğe benzemeyende hiç sonuç vermez', () => {
    expect(pickParts(scene(() => 2), centers, labels).map((p) => p.id)).toEqual(['cacik']);
    expect(pickParts(scene(() => null), centers, labels)).toEqual([]);
  });

  it(`en çok ${MAX_PARTS} yiyecek verir ve aynısını iki kez yazmaz`, () => {
    const got = pickParts(scene((x, y) => (y < 0.5 ? 0 : 3) + Math.min(2, Math.floor(x * 3))), centers, labels);
    expect(got.length).toBeLessThanOrEqual(MAX_PARTS);
    expect(new Set(got.map((p) => p.id)).size).toBe(got.length);
  });
});
