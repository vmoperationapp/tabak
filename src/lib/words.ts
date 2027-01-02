// Türkçe sözcük benzerliği: ekler, ünsüz yumuşaması ve yazım hatası. Yazarak eklemede ve aramada kullanılır.
// Sözcükler önce normalizeTr'den geçmiş olmalı.
const SUFFIXES = ['larini', 'lerini', 'lari', 'leri', 'lar', 'ler', 'sini', 'suyu', 'nin', 'nun', 'dan', 'den', 'tan', 'ten', 'yla', 'yle', 'li', 'lu', 'si', 'su', 'yi', 'yu', 'ni', 'nu', 'la', 'le', 'es', 'i', 'u', 's'];

const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
/** Parmağın kaydığı komşu tuş ya da karışan ünlü: "ekmel", "orenge". Ötekiler başka sözcüktür: salam ile salad, turşu ile türlü. */
const isSlip = (a: string, b: string): boolean => {
  if (/[aeiouy]/.test(a) && /[aeiouy]/.test(b)) return true;
  const [ra, rb] = [a, b].map((c) => KEYS.findIndex((row) => row.includes(c)));
  return ra >= 0 && rb >= 0 && Math.abs(ra - rb) < 2 && Math.abs(KEYS[ra].indexOf(a) - KEYS[rb].indexOf(b)) < 2;
};

/** Uzun sözcükte karışan sesler: "yogurd", "sütlaş" */
const SOUNDS = /^(dt|td|bp|pb|gk|kg|sz|zs|cs|sc|sj|js)$/;

/** Kaç harf hatası var; ilgisiz bir harf iki hata sayılır: "ramazan" rafadan, "fındıklı" fıstıklı değildir */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const short = Math.min(a.length, b.length) < 6;
  let older: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : isSlip(a[i - 1], b[j - 1]) || (!short && SOUNDS.test(a[i - 1] + b[j - 1])) ? 1 : 2));
      // Yer değiştiren iki harf tek hatadır: "yaprka" → yaprak
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    older = prev;
    prev = row;
  }
  return prev[b.length];
}

export const stem = (w: string): string => {
  const s = SUFFIXES.find((x) => w.endsWith(x) && w.length - x.length >= 3);
  // Ünsüz yumuşaması: ekmeği → ekmek, böreği → börek, dolabı → dolap
  return s ? w.slice(0, -s.length).replace(/g$/, 'k').replace(/b$/, 'p') : w;
};

/** 0: ilgisiz, 1: tam aynı sözcük */
export function wordScore(token: string, word: string): number {
  if (token === word) return 1;
  if (token.length < 3 || word.length < 3) return 0;
  const a = stem(token);
  const b = stem(word);
  // İngilizce çoğul: eggs, apples, cherries
  if ((a === b && a.length > 3) || token === b || a === word || token === `${word}s` || word === `${token}s` || word === token.replace(/y$/, 'ies')) return 0.92;
  if (word.startsWith(token)) return 0.8;
  if (word.startsWith(a) && a.length >= 4) return 0.75;
  const max = Math.min(token.length, word.length) >= 7 ? 2 : Math.min(token.length, word.length) >= 4 ? 1 : 0;
  return max && token[0] === word[0] && (editDistance(token, word, max) <= max || (b.length > 3 && editDistance(token, b, max) <= max)) ? 0.65 : 0;
}
