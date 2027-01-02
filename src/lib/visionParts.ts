import { LIQUID, twinsOf } from '../data/visionTwins.ts';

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
/**
 * Bölgenin adı iki bilgiden çıkar: ayırıcının olasılığı p ve yakın planın etiketlere benzerliği s. Puan NEAR·s + SPLIT·ln p, payı softmax'tır.
 * NAMED'i geçen ad sorulmadan yazılır; ilk üç adın payı ASKED'in altındaysa bölge sorulmaz. Seçimi ve ölçümü: docs/tabak-analizi.md
 */
const SPLIT = 0.7;
const NEAR = 20;
const NAMED = 0.5;
const ASKED = 0.35;
const NEAR_CHOICES = 4;
/** Adından emin olunmayan bölgenin en az bu kadarı bir çorbanın ya da içeceğin içindeyse ayrı yemek değil, onun parçasıdır: üstündeki biber, nane */
const INSIDE = 0.7;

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
}

/**
 * Sorulan yiyeceğin seçenekleri: tabakta başka bir yerde zaten adıyla bulunan yemek yeniden sorulmaz (hepsi öyleyse hepsi kalır).
 * `pork` domuzlu yemeği tanır: böyle bir ad yalnız en olası adsa seçenek olur.
 */
export function openChoices(part: Part, parts: Part[], pork?: (id: string) => boolean): string[] {
  const all = [...new Set(part.choices)].filter((id, i) => !i || !pork?.(id));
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

/**
 * Ayırıcının kararını yakın planla birleştirir. `probs`: pickParts'ın verdiği ad olasılıkları; `near`: bölgenin yakın planının her etikete benzerliği
 * (çıkarılamadıysa null, o bölgede ayırıcının kararı kalır); `masks`: bölgelerin maskesi, çorbanın içindeki parçayı ayrı sormamak için.
 * Ayırıcının bilmediği yeni yemekler (`ids`in sonu) yalnız yakın plandan gelir.
 */
export function nameParts(parts: Part[], probs: Float32Array[], near: (Float32Array | null)[], ids: string[], masks?: Float32Array[]): Part[] {
  const { twins, main } = twinGroups(ids);
  const seen = parts.map((part, i) => {
    const s = near[i];
    if (!s) return { i, part, share: null, order: [], own: [], top: 0 };
    const z = ids.map((_, l) => NEAR * s[l] + SPLIT * Math.log((probs[i][l] ?? 0) + 1e-3));
    const max = Math.max(...z);
    const e = z.map((v) => Math.exp(v - max));
    const all = e.reduce((a, v) => a + v, 0);
    const share = new Float64Array(ids.length);
    e.forEach((v, l) => (share[main[l]] += v / all));
    const order = [...share.keys()].sort((a, b) => share[b] - share[a]);
    // İki bilginin kendi ilk adları: birleşik puanda geride kalsalar da seçeneklerde yer bulur
    const alone = new Float64Array(ids.length);
    probs[i].forEach((p, l) => (alone[main[l]] += p));
    const [first, second] = [...alone.keys()].sort((a, b) => alone[b] - alone[a]);
    const own = [first, main[s.indexOf(Math.max(...s))], second];
    return { i, part, share, order, own, top: share[order[0]] };
  });
  seen.sort((a, b) => b.top - a.top);

  const named = new Set<number>();
  const sure = seen.map(({ share, order: [l] }) => {
    if (!share || share[l] < NAMED || ASK_ONLY.has(ids[l]) || named.has(l)) return false;
    named.add(l);
    return true;
  });
  const wet = new Set(seen.filter(({ part, order }) => LIQUID.has(order.length ? ids[order[0]] : part.id)).map((v) => v.i));
  const out = seen.flatMap(({ part, share, order, own, i: at }, i) => {
    if (masks && !sure[i] && (share || part.choices) && isInside(at, masks, wet)) return [];
    if (!share) return { part, vague: false };
    const { x, y, outline } = part;
    const [l] = order;
    if (sure[i]) return { part: { id: ids[l], ...(twins[l].length ? { twins: twins[l] } : {}), x, y, outline }, vague: false };
    // Adı başka yerde yazılan yemek yeniden sorulmaz; yerine sıradaki gelir
    const choices = [...new Set([...order.slice(0, 2), ...own, ...order])].filter((k) => !named.has(k) && main[k] === k).slice(0, NEAR_CHOICES).map((k) => ids[k]);
    return { part: { id: choices[0], choices, x, y, outline }, vague: order.slice(0, 3).reduce((a, k) => a + share[k], 0) < ASKED };
  });
  // Ekran bölgeleri ancak en az iki tane varsa gösterir: eleme, bulunanları da gizlemesin
  const clear = out.filter((o) => !o.vague);
  return (clear.length > 1 ? clear : out).map((o) => o.part);
}

/** Fotoğrafta aynı görünen yemeklerin olasılığı bölünmesin: hepsi listede önce gelenin (`main`) hesabına yazılır */
function twinGroups(ids: string[]) {
  const at = new Map(ids.map((id, i) => [id, i]));
  const twins = ids.map((id) => twinsOf(id).filter((x) => at.has(x)));
  return { twins, main: twins.map((g, i) => Math.min(i, ...g.map((id) => at.get(id)!))) };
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
export function pickParts({ obj, mask, prob }: Regions, labels: string[], masks?: Float32Array[], probs?: Float32Array[]): Part[] {
  const L = prob.length / QUERIES;
  const ids = labels.slice(0, L);
  const AREA = MASK * MASK;
  const { twins, main } = twinGroups(ids);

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
    probs?.push(prob.slice(q * L, (q + 1) * L));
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

/** Bölgenin çoğu, kendinden büyük bir başka bölgenin (`among`) içinde mi */
function isInside(at: number, masks: Float32Array[], among: Set<number>): boolean {
  const on = masks[at].reduce((n, v) => n + Number(v > 0.5), 0);
  return masks.some((m, j) => {
    if (j === at || !among.has(j) || m.reduce((n, v) => n + Number(v > 0.5), 0) <= on) return false;
    return masks[at].reduce((n, v, i) => n + Number(v > 0.5 && m[i] > 0.5), 0) >= INSIDE * on;
  });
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
