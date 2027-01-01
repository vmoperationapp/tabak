import { twinsOf } from '../data/visionTwins.ts';

/**
 * Tabaktaki yiyecekleri ayırma. Görsel model fotoğrafı 14×14 parçaya bölerek bir kez okur; ek bir model (tabak-ayir-N.onnx,
 * scripts/ml/ayir/) bu parçalardan her yiyeceğin maskesini ve adının olasılığını çıkarır. Emin olunan yiyecek adıyla,
 * olunmayan "bu hangisi?" diye seçeneklerle gösterilir; hiçbiri kendiliğinden eklenmez. Ölçüm: docs/tabak-analizi.md
 */
export const QUERIES = 24;
export const MASK = 56;
/** Bir bölgenin yiyecek sayılması için gereken puan */
const MIN_OBJECT = 0.2;
/** Bu olasılığın altında ad iddia edilmez, seçenek sorulur */
export const SURE = 0.85;
/**
 * Model emin görünse de adı iddia edilmeyen, hep sorulan yemekler: geliştirme setlerinde (kör set değil) bu adların en az yarısı yanlıştı.
 * Lavaş 12, mevsim salata 8, bratwurst 7, sahanda yumurta 7, vanilyalı dondurma 3 yanlış; doğruları sırasıyla 2, 8, 1, 3, 0.
 */
const ASK_ONLY = new Set(['lavas', 'mevsim-salata', 'dy-bratwurst', 'sahanda-yumurta', 'us-vanilyali-dondurma']);
/** İlk üç adın toplam olasılığı bunun da altındaysa bölge gösterilmez */
const MIN_CHOICES = 0.35;
/** Üst üste binen iki bölgeden az emin olunan düşer (kesişim / birleşim) */
const MAX_OVERLAP = 0.5;
const CHOICES = 3;
export const MAX_PARTS = 8;

export interface Part {
  /** En olası yemek */
  id: string;
  /** Fotoğrafta aynı görünen öteki yemekler (visionTwins) */
  twins?: string[];
  /** Emin olunmadığında kullanıcıya sorulan yemekler, en olasıdan başlayarak (ilki `id`) */
  choices?: string[];
  /** Numaranın fotoğraftaki yeri: genişliğe ve yüksekliğe oran (0–1), yiyeceğin üstünde */
  x: number;
  y: number;
  /** Yiyeceğin çevresi: 1000×1000 birimlik SVG yolu */
  outline?: string;
  closeUp?: string[];
}

/** Sorulan yiyeceğin seçenekleri: tabakta başka bir yerde zaten adıyla bulunan yemek yeniden sorulmaz (hepsi öyleyse hepsi kalır) */
export function openChoices(part: Part, parts: Part[]): string[] {
  const all = [...new Set(part.choices)];
  const named = new Set(parts.filter((p) => !p.choices).flatMap((p) => [p.id, ...(p.twins ?? [])]));
  const open = all.filter((id) => !named.has(id));
  const options = open.length ? open : all;
  // Preserve choices but avoid leading with the same answer for two regions.
  const earlier = new Set<string>();
  for (const other of parts) {
    if (other === part) break;
    if (!other.choices) continue;
    const candidates = other.choices.filter(id => !named.has(id));
    const list = candidates.length ? candidates : other.choices;
    const first = list.find(id => !earlier.has(id)) ?? list[0];
    if (first) earlier.add(first);
  }
  return options.sort((a,b) => Number(earlier.has(a)) - Number(earlier.has(b)));
}

// Keep the region model's leading option when the close-up is ambiguous.
// Similarity scores are not probabilities. Never promote a question to a confirmed food.
export function refinePart(part: Part, ranked: { id: string; score: number }[]): Part {
  const [best, next] = ranked;
  if (!best || best.score < 0.10) return part;
  const clear = next && best.score - next.score > 0.025;
  if (!part.choices) {
    if (!clear || best.id === part.id || part.twins?.includes(best.id)) return part;
    return { ...part, choices: [part.id, best.id, ...(part.twins ?? [])], closeUp: [best.id] };
  }
  const nearby = ranked.slice(0, 2).filter(g => best.score - g.score <= 0.02).map(g => g.id);
  const order = clear || part.choices.includes(best.id)
    ? [best.id, ...part.choices, ...nearby]
    : [part.id, ...nearby, ...part.choices];
  const choices = [...new Set(order)].slice(0, 4);
  return { ...part, id: choices[0], choices, closeUp: nearby };
}

// When the two passes agree on a drink or soup, put the close-up's
// matching options first. Leave other choices available for correction.
export function contextualParts(parts: Part[], foods: ReadonlyMap<string, { category: string }>): Part[] {
  const local = parts.filter(p => !/^(us|dy)-/.test(p.id)).length >= 3;
  return parts.map(p => {
    if (!p.choices || !p.closeUp) return p;
    const group = foods.get(p.id)?.category;
    if (group !== 'icecek' && group !== 'corba') return p;
    const same = (id: string) => foods.get(id)?.category === group;
    const matches = p.closeUp.filter(same);
    if (!matches.length) return p;
    if (local) matches.sort((a,b) => Number(/^(us|dy)-/.test(a)) - Number(/^(us|dy)-/.test(b)));
    const choices = [...new Set([...matches, ...p.choices.filter(same), ...p.choices])].slice(0, 3);
    return { ...p, id: choices[0], choices };
  });
}

export interface Regions {
  /** [24] yiyecek puanı, 0–1 */
  obj: ArrayLike<number>;
  /** [24, 56, 56] maske olasılığı, 0–1 */
  mask: Float32Array;
  /** [24, etiket] ad olasılığı; kalanı "bilinen yemeklerden biri değil" payıdır */
  prob: Float32Array;
}

/** `labels` ayırıcının bildiğinden uzun olabilir: sonradan eklenen yemekler listenin sonundadır (VISION_LABELS_ADDED) */
export function pickParts({ obj, mask, prob }: Regions, labels: string[], masks?: Float32Array[]): Part[] {
  const L = prob.length / QUERIES;
  const ids = labels.slice(0, L);
  const AREA = MASK * MASK;
  // Aynı görünen yemeklerin olasılığı bölünmesin: hepsi listede önce gelenin hesabına yazılır
  const at = new Map(ids.map((id, i) => [id, i]));
  const twins = ids.map((id) => twinsOf(id).filter((x) => at.has(x)));
  const main = twins.map((g, i) => Math.min(i, ...g.map((id) => at.get(id)!)));

  const seen: { q: number; top: number[]; p: number[] }[] = [];
  for (let q = 0; q < QUERIES; q++) {
    if (obj[q] < MIN_OBJECT) continue;
    const sum = new Float32Array(L);
    for (let l = 0; l < L; l++) sum[main[l]] += prob[q * L + l];
    const top = [...sum.keys()].sort((a, b) => sum[b] - sum[a]).slice(0, CHOICES);
    seen.push({ q, top, p: top.map((l) => sum[l]) });
  }
  seen.sort((a, b) => b.p[0] - a.p[0]);

  const out: Part[] = [];
  const used: { q: number; top: number }[] = [];
  for (const { q, top, p } of seen) {
    if (out.length === MAX_PARTS) break;
    const sure = p[0] >= SURE && !ASK_ONLY.has(ids[top[0]]);
    if (!sure && p.reduce((s, v) => s + v, 0) < MIN_CHOICES) continue;
    if (used.some((u) => u.top === top[0])) continue;
    const mine = mask.subarray(q * AREA, (q + 1) * AREA);
    if (used.some((u) => overlap(mine, mask.subarray(u.q * AREA, (u.q + 1) * AREA)) > MAX_OVERLAP)) continue;
    const pin = pinOf(mine);
    if (!pin) continue;
    used.push({ q, top: top[0] });
    const same = twins[top[0]];
    masks?.push(mine.slice());
    out.push({
      id: ids[top[0]],
      ...(sure && same.length ? { twins: same } : {}),
      ...(sure ? {} : { choices: top.filter((_, i) => i < 2 || p[i] >= 0.03).map((l) => ids[l]) }),
      ...pin,
      outline: outlineOf(mine),
    });
  }
  return out;
}

function overlap(a: Float32Array, b: Float32Array): number {
  let both = 0;
  let any = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] > 0.5;
    const y = b[i] > 0.5;
    if (x && y) both++;
    if (x || y) any++;
  }
  return any ? both / any : 0;
}

/** Ağırlık merkezi; hilal gibi yiyeceklerde dışarıda kalabileceği için yiyeceğin en yakın noktasına çekilir. */
function pinOf(m: Float32Array): { x: number; y: number } | null {
  let n = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < m.length; i++) {
    if (m[i] <= 0.5) continue;
    n++;
    sx += i % MASK;
    sy += Math.floor(i / MASK);
  }
  if (!n) return null;
  let best = Infinity;
  let at = 0;
  for (let i = 0; i < m.length; i++) {
    if (m[i] <= 0.5) continue;
    const d = Math.hypot((i % MASK) - sx / n, Math.floor(i / MASK) - sy / n);
    if (d < best) [best, at] = [d, i];
  }
  return { x: ((at % MASK) + 0.5) / MASK, y: (Math.floor(at / MASK) + 0.5) / MASK };
}

/** Maskenin 0,5 eş yükselti çizgisi (yürüyen kareler). Fotoğrafın kenarına dayanan yiyecekte çizgi kenarda kapanır. */
export function outlineOf(m: Float32Array, size = MASK): string {
  const W = size + 2;
  const at = (r: number, c: number) => (r < 1 || c < 1 || r > size || c > size ? 0 : m[(r - 1) * size + c - 1]);
  const links = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    links.set(a, [...(links.get(a) ?? []), b]);
    links.set(b, [...(links.get(b) ?? []), a]);
  };
  // Kenar numarası: yatay (r,c)-(r,c+1) → 2(rW+c), dikey (r,c)-(r+1,c) → 2(rW+c)+1
  for (let r = 0; r < W - 1; r++)
    for (let c = 0; c < W - 1; c++) {
      const [a, b, d, e] = [at(r, c) > 0.5, at(r, c + 1) > 0.5, at(r + 1, c + 1) > 0.5, at(r + 1, c) > 0.5];
      const top = 2 * (r * W + c);
      const left = top + 1;
      const right = 2 * (r * W + c + 1) + 1;
      const bottom = 2 * ((r + 1) * W + c);
      const cut = [a !== b && top, b !== d && right, d !== e && bottom, e !== a && left].filter((x) => x !== false);
      if (cut.length === 2) link(cut[0], cut[1]);
      else if (cut.length === 4) {
        // Çapraz iki köşe: ortadaki değer hangisiyse o birleşik sayılır
        const joined = (at(r, c) + at(r, c + 1) + at(r + 1, c + 1) + at(r + 1, c)) / 4 > 0.5;
        if (joined === a) {
          link(top, right);
          link(bottom, left);
        } else {
          link(top, left);
          link(bottom, right);
        }
      }
    }
  const unit = (v: number) => Math.round(Math.min(1, Math.max(0, (v - 0.5) / size)) * 1000);
  const point = (edge: number) => {
    const r = Math.floor(edge / 2 / W);
    const c = (edge >> 1) % W;
    const vertical = edge % 2 === 1;
    const from = at(r, c);
    const to = vertical ? at(r + 1, c) : at(r, c + 1);
    const s = (0.5 - from) / (to - from);
    return `${unit(c + (vertical ? 0 : s))} ${unit(r + (vertical ? s : 0))}`;
  };
  let path = '';
  while (links.size) {
    const [start] = links.keys();
    const loop: number[] = [];
    let now: number | undefined = start;
    while (now !== undefined) {
      loop.push(now);
      const next: number[] = links.get(now) ?? [];
      links.delete(now);
      now = next.find((x) => links.has(x));
    }
    // Birkaç noktalık kırıntı çizilmez
    if (loop.length >= 8) path += `M${loop.map(point).join('L')}Z`;
  }
  return path;
}
