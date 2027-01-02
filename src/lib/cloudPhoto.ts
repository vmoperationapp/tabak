import { lang } from './i18n';
import { onOldSite, SITE } from './site';
import type { Food, Nutrients } from './types';

/**
 * Fotoğrafı internette inceleme. Her cihazda KAPALI gelir; kişi açınca (`CLOUD_SETTING`) öğüne eklenen fotoğraf, küçültülmüş ve konum
 * bilgisi silinmiş olarak, uygulamanın kendi adresindeki uca gider (server/analyse.mjs, Cloudflare Workers AI'ın ücretsiz hakkı). Ad, profil
 * ya da kayıt gitmez. Hak bitince, internet yokken ya da hata olunca telefondaki model devralır (docs/hibrit-mimari.md).
 */
export const CLOUD_SETTING = 'cloudPhoto';
const ENDPOINT = `${__NATIVE__ || onOldSite ? SITE : import.meta.env.BASE_URL}api/foto`;
const TIMEOUT_MS = 25_000;

/** Fotoğrafta bulunan yiyecek; gram modelin tahminidir ve ekranda öyle işaretlenir */
export interface FoundFood {
  food: Food;
  grams: number;
}
export type CloudFailure = 'offline' | 'quota' | 'failed';
export class CloudError extends Error {
  constructor(readonly reason: CloudFailure) {
    super(`fotoğraf: ${reason}`);
  }
}

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const slug = (name: string) => name.toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50);

/** Alkolün enerjisi protein, karbonhidrat ve yağda görünmez */
const ALCOHOL = /rakı|şarap|viski|votka|(?<!\p{L})cin(?!\p{L})|likör|(?<!\p{L})rom(?!\p{L})|tekila|konyak|kokteyl|şampanya|(?<!\p{L})bira|wine|whisk|vodka|(?<!\p{L})gin(?!\p{L})|(?<!\p{L})rum(?!\p{L})|liqueur|tequila|brandy|cocktail|champagne|(?<!\p{L})beer/iu;

/** Listede olmayan yiyecek: modelin verdiği besin değerleriyle. Alerjeni ve beslenme biçimi bilinmez, "yok" sayılmaz. */
function unlisted(x: Record<string, unknown>, grams: number): Food | null {
  const { name, kcal, protein, carb, fat } = x;
  if (typeof name !== 'string' || !slug(name) || !num(kcal) || !num(protein) || !num(carb) || !num(fat)) return null;
  // Makrolar enerjiyi tutmuyorsa besin değeri uydurulmuş demektir
  const fromMacros = 4 * protein + 4 * carb + 9 * fat;
  const spirit = ALCOHOL.test(name.toLocaleLowerCase('tr')) && kcal >= fromMacros && kcal <= fromMacros + grams * 3.5;
  if (!spirit && Math.abs(fromMacros - kcal) > Math.max(25, kcal * 0.35)) return null;
  const per = (v: number) => Math.round((v / grams) * 1000) / 10;
  const per100: Nutrients = { kcal: per(kcal), protein: per(protein), carb: per(carb), fat: per(fat) };
  const title = name.trim();
  const id = `ai-${slug(name)}`;
  return { id, name: title.charAt(0).toLocaleUpperCase(lang) + title.slice(1), category: 'ana_yemek', per100, measures: [], vegetarian: false, source: 'ozel' };
}

/** Sunucunun yanıtını uygulamanın yemeklerine çevirir; bozuk kalem atılır, aynı yemek bir kez gelir */
export function readFoods(list: unknown[], foods: ReadonlyMap<string, Food>): FoundFood[] {
  const out = new Map<string, FoundFood>();
  for (const x of list as (Record<string, unknown> | null)[]) {
    if (!x || !num(x.grams) || x.grams < 1 || x.grams > 2000) continue;
    const made = typeof x.id === 'string' ? foods.get(x.id) : unlisted(x, x.grams);
    // Favoriye eklenip düzenlenmiş olabilir: kişinin kaydı önce gelir
    const food = made && (foods.get(made.id) ?? made);
    if (food && !out.has(food.id)) out.set(food.id, { food, grams: Math.round(x.grams) });
  }
  return [...out.values()];
}

async function send(photo: Blob): Promise<unknown[]> {
  if (!navigator.onLine) throw new CloudError('offline');
  const res = await fetch(`${ENDPOINT}?dil=${lang}`, {
    method: 'POST',
    body: photo,
    headers: { 'Content-Type': 'image/jpeg' },
    credentials: 'omit',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {
    throw new CloudError(navigator.onLine ? 'failed' : 'offline');
  });
  if (res.status === 429) throw new CloudError('quota');
  const body = res.ok ? ((await res.json().catch(() => null)) as { foods?: unknown } | null) : null;
  if (!Array.isArray(body?.foods)) throw new CloudError('failed');
  return body.foods;
}

/** Aynı fotoğraf iki kez gönderilmez: ekran yeniden çizilse de ilk yanıt kullanılır */
const asked = new WeakMap<Blob, Promise<unknown[]>>();

export async function lookOnline(photo: Blob, foods: ReadonlyMap<string, Food>): Promise<FoundFood[]> {
  let answer = asked.get(photo);
  if (!answer) {
    answer = send(photo);
    asked.set(photo, answer);
    answer.catch(() => asked.delete(photo));
  }
  return readFoods(await answer, foods);
}
