/**
 * Besin etiketi metnini (OCR çıktısı) 100 g / 100 ml değerlerine çevirir. Saf işlev, arayüz metni üretmez.
 *
 * İlke: okunamayan değer eksik kalır, 0 sayılmaz. Değerler enerji dengesiyle (4·protein + 4·karbonhidrat +
 * 9·yağ + 2·lif), kJ/kcal oranıyla, varsa porsiyon sütunuyla ve ABD etiketinde günlük değer yüzdesiyle sınanır.
 * Karbonhidrat lif HARİÇ döner: AB ve Türkiye etiketinde zaten öyledir, ABD/Kanada etiketinde lif çıkarılır.
 */

export type LabelField = 'kcal' | 'protein' | 'carb' | 'fat' | 'fiber' | 'sugar' | 'satFat' | 'salt';
export type MainField = 'kcal' | 'protein' | 'carb' | 'fat';
export type LabelBasis = '100g' | '100ml' | 'serving' | 'unknown';

export interface LabelResult {
  /** 100 g veya 100 ml için; okunamayan alan yoktur */
  per100: { [K in LabelField]?: number };
  /** Değerlerin etikette yazıldığı temel. 'serving' ise per100 porsiyon miktarından hesaplanmıştır. */
  basis: LabelBasis;
  /** Etikette yazan porsiyon miktarı (g veya ml) */
  servingGrams?: number;
  /** Okunamayan ana alanlar: kullanıcı girmeli */
  missing: MainField[];
  /** Enerji dengesi tutmuyor ya da (eksik alan, belirsiz temel veya sütun yüzünden) sınanamadı */
  suspect: boolean;
  /** Tek tek denetlenmesi gereken alanlar (ör. virgülü kayıp okunan ve enerji dengesiyle düzeltilen değer) */
  doubtful: LabelField[];
  /** Dört ana alan okundu, temel 100 g/ml (porsiyondan çevrilen hiç doğrulanmış sayılmaz), enerji dengesi tuttu ve ana alanların hiçbiri `doubtful` değil */
  verified: boolean;
}

export const MAIN_FIELDS: MainField[] = ['kcal', 'protein', 'carb', 'fat'];

type Key = LabelField | 'sodium' | 'other';

/* ---------- Metin ---------- */

/** Uzunluğu koruyarak küçük harf + aksansız yazım (sütun konumları bozulmasın) */
export function fold(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch === 'ı' || ch === 'I' || ch === 'İ' ? 'i' : ch.toLowerCase().normalize('NFD')[0];
    out += (c === 'µ' || c === 'μ' ? 'u' : c) + (ch.length > 1 ? ' '.repeat(ch.length - 1) : '');
  }
  return out;
}

const WORDS: [Key, string[]][] = [
  ['kcal', ['enerji', 'energy', 'energie', 'energia', 'calories', 'calorie', 'kalori', 'brennwert']],
  ['satFat', ['doymus', 'saturated', 'saturates', 'satures', 'saturi', 'gesattigte']],
  ['fat', ['yag', 'yaglar', 'fat', 'fett', 'lipides', 'graisse', 'matieres']],
  ['carb', ['karbonhidrat', 'karbonhidratlar', 'carbohydrate', 'carbohydrates', 'karbohidrat', 'kohlenhydrate', 'glucides', 'carb', 'carbs']],
  ['sugar', ['sekerler', 'seker', 'sugars', 'sugar', 'zucker', 'sucres']],
  ['fiber', ['lif', 'lifi', 'lifler', 'fibre', 'fiber', 'fibres', 'posa', 'ballaststoffe']],
  ['protein', ['protein', 'proteins', 'proteinler', 'proteines', 'eiweiss']],
  ['salt', ['tuz', 'salt', 'salz']],
  ['sodium', ['sodyum', 'sodium']],
  // Bunlar kendi satırlarını kapatır; değerleri başka alana yazılmasın
  [
    'other',
    [
      'trans', 'doymamis', 'tekli', 'coklu', 'polyunsaturated', 'monounsaturated', 'polyunsat', 'monounsat', 'mono', 'poly', 'added', 'ilave', 'eklenmis', 'soluble', 'insoluble',
      'cozunur', 'kolesterol', 'cholesterol', 'cholest', 'kalsiyum', 'calcium', 'vitamin', 'vitamini', 'demir', 'iron', 'potasyum', 'potassium', 'potas', 'magnezyum', 'magnesium',
      'cinko', 'zinc', 'fosfor', 'phosphorus', 'folate', 'folik', 'niacin', 'niasin', 'riboflavin', 'thiamin', 'tiamin', 'biotin', 'iyot', 'iodine', 'kafein', 'caffeine', 'nisasta', 'starch',
      'polyol', 'polyols', 'omega', 'kreatin', 'karnitin', 'laktoz', 'lactose',
    ],
  ],
];

function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length] <= max;
}

const wordCache = new Map<string, Key | null>();
function keyOfWord(w: string): Key | null {
  if (w.length < 3) return null;
  // Bitişik okunmuş "doymuşyağ"
  if (/^[do]?oymu[sg]?y/.test(w)) return 'satFat';
  if (w.length === 4 && w.endsWith('yag')) return 'fat';
  // Kıvrılan kenarda başı görünmeyen "karbonhidrat"
  if (/^[bon]{0,3}h[iy]drat/.test(w)) return 'carb';
  const hit = wordCache.get(w);
  if (hit !== undefined) return hit;
  let found: Key | null = null;
  for (const [key, list] of WORDS) if (list.includes(w)) found = key;
  if (!found && w.length >= 5) {
    let best = 9;
    for (const [key, list] of WORDS) {
      for (const e of list) {
        if (e.length < 5) continue;
        const max = e.length >= 9 ? 2 : 1;
        for (let d = 1; d <= max && d < best; d++) {
          if (within(w, e, d)) {
            best = d;
            found = key;
          }
        }
      }
    }
  }
  if (wordCache.size > 5000) wordCache.clear();
  wordCache.set(w, found);
  return found;
}

/** Metinde besin öğesi adı var mı (başlık satırı değilse)? ocr.ts satır eşlemede kullanır. */
export function nutrientOf(text: string): Key | null {
  const f = fold(text);
  if (isTitle(f)) return null;
  const l = labelsIn(f);
  return l.length ? l[0].key : null;
}

const isTitle = (f: string) => /b[eo]sin|og[ea]?l[ea]r|nutriti|facts|nahrwert|typical val|average/.test(f);

interface Label {
  key: Key;
  start: number;
  end: number;
}

/** Satırdaki besin adları. Aynı satırdaki eş anlamlılar (Yağ / Fat) tek ada iner; "doymuş yağ" yağ sayılmaz. */
function labelsIn(f: string): Label[] {
  const found: Label[] = [];
  for (const m of f.matchAll(/[a-z]+/g)) {
    let key = keyOfWord(m[0]);
    // "Yağl(g)": parantez bir kez de harf diye okunmuş
    if (!key && /[il]$/.test(m[0]) && f[m.index + m[0].length] === '(') key = keyOfWord(m[0].slice(0, -1));
    if (m[0] === 'sat' && /^\.?\s*fat/.test(f.slice(m.index + 3))) key = 'satFat';
    // "yağı", "yağsız", "şekersiz" içindekiler metnindendir; yalnız yalın ad kabul edilir
    if (key) found.push({ key, start: m.index, end: m.index + m[0].length });
  }
  const out: Label[] = [];
  for (const l of found) {
    const prev = out[out.length - 1];
    if (prev && !/\d/.test(f.slice(prev.end, l.start))) {
      const group = `${prev.key}>${l.key}`;
      // Doymuş yağ / Saturated fat, Trans yağ, Added sugars, Dietary fiber…: ilk ad belirler
      if (prev.key === l.key || group === 'satFat>fat' || prev.key === 'other') {
        prev.end = l.end;
        continue;
      }
      if (group === 'fat>satFat' && l.start - prev.end < 14) {
        prev.key = 'satFat';
        prev.end = l.end;
        continue;
      }
      if (l.key === 'other' && l.start - prev.end < 4 && prev.key !== 'kcal') {
        prev.key = 'other';
        prev.end = l.end;
        continue;
      }
    }
    out.push({ ...l });
  }
  return out;
}

/* ---------- Sayılar ---------- */

interface Num {
  /** Okunan haneler ('35.4'); ondalık ayırıcı nokta */
  digits: string;
  unit: 'g' | 'mg' | 'mcg' | 'kcal' | 'kj' | 'ml' | '%' | '';
  /** Yanında ne birim ne sözcük olan harf artığı var ("7 A" ← 7,4): sayının kalanı okunamamış */
  damaged: boolean;
  /** Parantez içinde mi? (yüzde veya porsiyon miktarı) */
  paren: boolean;
  start: number;
  end: number;
  /** Satır numarası: aynı satırda uzak duran iki sayı ayrı sütunlardır */
  row: number;
}

/** O/0, l/1, S/5 karışmalarını yalnız sayı bağlamında düzeltir; uzunluk değişmez. */
function fixDigits(f: string): string {
  return f
    .replace(/(?<![a-z\d])o(?=\s?(?:g|gr|mg|mcg|9)?(?![a-z\d]))/g, '0')
    .replace(/(?<=\d[.,]?)o(?![a-z])/g, '0')
    .replace(/(?<![a-z])o(?=[.,]?\d)/g, '0')
    .replace(/(?<![a-z\d])[li|!](?=[\d.,]|\s?g(?![a-z]))/g, '1')
    .replace(/(?<=\d[.,]?)[li|!](?![a-z])/g, '1')
    .replace(/(?<=\d[.,]?)[li](?=g(?![a-z]))/g, '1')
    .replace(/(?<=\d[.,]?)s(?![a-z])/g, '5')
    .replace(/(?<![a-z])s(?=[.,]?\d)/g, '5')
    // "2,1 9g": g harfi bir kez de 9 diye okunmuş
    .replace(/(?<=\d)(\s)9g(?![a-z])/g, '$1g ')
    .replace(/(?<=\d)[:;'"`´‘’](?=\d)/g, ',')
    // "Fat (9   11": birim parantezi kapanmadan ve g'si 9 okunmuş
    .replace(/\(9(?=\)|\s|$)/g, '(g')
    // "1.932 / 462": binlik ayırıcı (enerji üç ondalıkla yazılmaz)
    .replace(/(?<![\d.,])([1-3])[.,](\d{3})(?=\s?(?:kj)?\s?\/\s?\d)/g, '$1$2 ')
    // "193 kl": j harfi l veya i okunmuş
    .replace(/(?<=\d\s?)k[li|](?![a-z])/g, 'kj');
}

function numbersIn(row: string, index = 0): Num[] {
  const f = fixDigits(fold(row));
  const out: Num[] = [];
  const re = /(\d+(?:\s?[.,]\s?\d+)?)\s?(?:(%|kkal|kcal|kca|keal|kj|mcg|ug|mg|ml|gr(?![a-z])|g(?![a-z]))|\((kcal|kj|mcg|ug|mg|g)\)?)?/g;
  for (const m of f.matchAll(re)) {
    const start = m.index;
    let digits = m[1].replace(/\s/g, '').replace(',', '.');
    let end = start + m[0].length;
    // "0, 10" gibi satır içi listelerde virgül ayırıcıdır; ondalık yalnız bir-iki hanedir
    const list = /^(\d+)\s?[.,]\s(\d+)$/.exec(m[1]);
    if (list && (list[2].length > 2 || /\s[.,]/.test(m[1]))) {
      digits = list[1];
      end = start + list[1].length;
      re.lastIndex = end;
    }
    const u = m[2] ?? m[3] ?? '';
    const before = f.slice(0, start);
    const pct = /%\s*$/.test(before) || u === '%';
    const at = before.lastIndexOf('(');
    // "Enerji (kJ ve    181/43": kapanmamış parantezden sonra yeni sütun başlamış
    const open = at > before.lastIndexOf(')') && !/\s{3}/.test(before.slice(at));
    const damaged = u === '' && (/^\s?\/(?!\s*\d)|^[.,/]?\s?[a-z]{1,2}(?![a-z\d])/.test(f.slice(end)) || /(?:^|\s)[a-z][.,/\s]{0,2}$/.test(before));
    out.push({
      digits,
      unit: pct ? '%' : u === 'gr' || u === 'g' ? 'g' : /^k(kal|cal|ca)$|keal/.test(u) ? 'kcal' : u === 'ug' ? 'mcg' : (u as Num['unit']),
      damaged,
      paren: open,
      start,
      end,
      row: index,
    });
  }
  return out;
}

const PER100 = /(?<![\d.,])1[0o]{2}\s?(m(?=\s+ml)|[yq](?=\s)|g(?=ic[il]n)|g|gr|gram|ml|mi|m1|[978](?=\s*(?:ic[il]n|['’´`]?\s?d[ae](?![a-z])|\s{2}|$|[|/)])))(?=ic[il]n|[^a-z\d]|$)/g;
const PER100_LOOSE = /(?:per|pro|pour)\s?1[0o]{2}(?![\d.,])|(?<![\d.,])1[0o]{2}(?=ic[il]n)/g;
const SERVING = /porsiyon|portion|serving|paket|pack(?!ag)|adet|dilim|slice|servis|\bbar\b|\bcup\b|kase|bardak|sise|tuketim birimi/;

interface Header {
  x: number;
  kind: '100g' | '100ml' | 'serving';
  grams?: number;
  /** Miktar, porsiyonu adıyla anan satırda mı? ("250 ml" net miktar da olabilir) */
  named?: boolean;
}

/** Satırdaki "100 g", "1 porsiyon (30 g)" gibi sütun başlıkları */
function headersIn(f: string): Header[] {
  if (/\bnet\b|agirlik|weight/.test(f)) return [];
  const out: Header[] = [];
  const named = SERVING.test(f) || /\b(?:per|pour)(?=[\s\d])/.test(f);
  for (const re of [PER100, PER100_LOOSE]) {
    for (const m of f.matchAll(re)) {
      if (/%\s*$/.test(f.slice(0, m.index))) continue;
      const x = m.index + m[0].length / 2;
      if (!out.some((h) => Math.abs(h.x - x) < 6)) out.push({ x, kind: m[1]?.startsWith('m') ? '100ml' : '100g' });
    }
  }
  // Birimi okunamamış sütun başlığı: satırda yalnız "100"
  if (!out.length && /^\D{0,12}\s{3,}1[0o]{2}\s*$|^\s*1[0o]{2}\s*$/.test(f) && !/%/.test(f)) out.push({ x: f.indexOf('1') + 1.5, kind: '100g' });
  for (const m of f.matchAll(/(?<![\d.,/%])(\d{1,3}(?:[.,]\d)?)\s?(g|gr|ml)(?![a-z])/g)) {
    const grams = Number(m[1].replace(',', '.'));
    if (grams >= 2 && grams !== 100) out.push({ x: m.index + m[0].length / 2, kind: 'serving', grams, named });
  }
  // Birimi 9 okunmuş porsiyon: "(359)" → 35 g. Parantez içinde birimsiz sayı olamayacağı için güvenlidir.
  for (const m of f.matchAll(/\((\d{1,3})9\)/g)) {
    if (SERVING.test(f)) out.push({ x: m.index + m[0].length / 2, kind: 'serving', grams: Number(m[1]), named });
  }
  const word = SERVING.exec(f);
  if (word && !out.some((h) => h.kind === 'serving')) out.push({ x: word.index + word[0].length / 2, kind: 'serving' });
  return out.sort((a, b) => a.x - b.x);
}

/* ---------- Tablo ---------- */

interface Cell {
  key: Key;
  nums: Num[];
  /** Birim etiketin yanında yazıyor: "Yağ (g)" */
  unitInLabel: boolean;
  pct?: number;
}

interface Section {
  cells: Cell[];
  headers: Header[];
  fields: number;
}

const FIELD_KEYS = new Set<Key>(['kcal', 'protein', 'carb', 'fat', 'fiber', 'sugar', 'satFat', 'salt', 'sodium']);

/**
 * Metni besin adlarına göre böler. Tablo satırı da, "Yağ (g): 0, Karbonhidrat (g): 10" gibi düz yazı da
 * aynı yoldan geçer: sayılar kendilerinden önceki ada aittir. Yeni bir "100 g" / "porsiyon" başlığından
 * sonra aynı ad yeniden gelirse yeni bölüm başlar.
 */
function sections(rows: string[]): Section[] {
  const out: Section[] = [];
  let cur: Section = { cells: [], headers: [], fields: 0 };
  let last: Cell | null = null;
  let idle = 0;
  const has = (key: Key) => cur.cells.some((c) => c.key === key && c.nums.length > 0);
  const flush = () => {
    if (cur.cells.length) {
      cur.fields = new Set(cur.cells.filter((c) => c.nums.length && FIELD_KEYS.has(c.key)).map((c) => c.key)).size;
      out.push(cur);
    }
    cur = { cells: [], headers: [], fields: 0 };
    last = null;
  };
  /** Bölümün son değerinden sonra görülen porsiyon başlığı ("1 porsiyon için (250 ml)"): alttaki ikinci tabloya aittir */
  let pending: Header[] = [];
  const next = () => {
    const heads = pending;
    flush();
    cur.headers.push(...heads);
    pending = [];
  };
  for (const [index, raw] of rows.entries()) {
    const row = /en[eo]r|cal/i.test(raw) ? raw.replace(/(?<![\d.,/])\d{5,8}(?![\d.,/])/g, (d) => energyPair(d)?.join('/').padEnd(d.length) ?? d) : raw;
    let f = fold(row).replace(/(?<=[a-z]{3}\)?)\s7\s(?=[a-z]{4})/g, ' / ');
    // Düz metin etiket: "Enerji ve Besin Öğeleri (100 g için): Enerji 552 (kcal) Yağ 42 (g) …" başlık ve değerler aynı satırda
    const rest = f.replace(/en\w{2,5}\s?ve\s?b[eo]sin\s?og[a-z]*/g, (m) => ' '.repeat(m.length));
    const flowing = isTitle(f) && labelsIn(rest).filter((l) => FIELD_KEYS.has(l.key) && /^[^a-z\d]{0,4}\d/.test(rest.slice(l.end))).length >= 2;
    if (flowing) f = rest;
    const labels = isTitle(f) && !flowing && !/\d{2,4}\s?(kj|kcal|\/)/.test(f) ? [] : labelsIn(f);
    // İçindekiler metninde geçen "protein (%3)" gibi adlar tablodan sayılmasın: tablo başlığı temiz sayfa açar
    if (/b[eo]sin|og[ea]?l[ea]r|nutrition(?:al)?\s(?:info|val)/.test(f) && !cur.headers.length && cur.cells.filter((c) => c.nums.length && FIELD_KEYS.has(c.key)).length < 3) cur.cells = [];
    // "Eneni 374 kcal": ad bozuk okunmuş ama birimi belli
    const named = /^\s*e[a-z]{3,6}\s/.test(f) && numbersIn(row).some((n) => n.unit === 'kcal' || n.unit === 'kj');
    if (!labels.length && !has('kcal') && (named || isEnergyRow(row))) labels.push({ key: 'kcal', start: 0, end: 0 });
    const heads = headersIn(f);
    const nums = numbersIn(row, index);
    if (!labels.length) {
      if (heads.some((h) => h.kind === 'serving' && h.named) && !nums.some((n) => n.unit === 'kcal' || n.unit === 'kj')) pending = heads;
      if (heads.length && (heads.some((h) => h.kind !== 'serving') || SERVING.test(f) || !nums.some((n) => n.unit === 'kcal' || n.unit === 'kj'))) {
        if (cur.fields === 0 && cur.cells.filter((c) => c.nums.length).length >= 4 && heads.some((h) => h.kind !== 'serving')) flush();
        if (!cur.cells.some((c) => c.nums.length)) {
          cur.headers.push(...heads);
          last = null;
          continue;
        }
      }
      // Etiketsiz satır: enerjinin ikinci satırı (kcal) veya bir önceki adın alt satıra kaymış değeri
      const own = last as Cell | null;
      const vals = nums.filter((n) => n.unit !== '%' && !n.paren);
      if (own && vals.length && idle < 2 && (own.nums.length === 0 || (own.key === 'kcal' && vals.some((n) => n.unit === 'kcal' || n.unit === 'kj')))) {
        own.nums.push(...vals);
        continue;
      }
      if (++idle > 6 && cur.cells.filter((c) => c.nums.length).length >= 4) flush();
      continue;
    }
    idle = 0;
    // Ad öncesindeki sayılar bir önceki satırdan taşan addandır ("…Karbonhidrat ⏎ 60 g [Şekerler 13 g")
    const lead = nums.filter((n) => n.end <= labels[0].start && n.unit !== '%' && !n.paren);
    const own = last as Cell | null;
    if (lead.length && own && own.nums.length === 0) own.nums.push(...lead);
    // Satır içi başlık: "Enerji ve Besin Öğeleri (100 mL için): Enerji …"
    const inline = heads.filter((h) => h.kind !== 'serving' || SERVING.test(f));
    if (inline.length && f.search(/\d/) >= 0 && inline[0].x < labels[labels.length - 1].start && has('kcal') && has(labels[0].key)) next();
    if (inline.length && !cur.cells.some((c) => c.nums.length)) cur.headers.push(...inline);
    labels.forEach((l, i) => {
      const to = i + 1 < labels.length ? labels[i + 1].start : f.length;
      const text = f.slice(l.end, to);
      const mine = nums.filter((n) => n.start >= l.end && n.start < to);
      const gram = headersIn(f).some((h) => h.kind !== 'serving') ? mine.filter((n) => !(n.digits === '100' && (n.unit === 'g' || n.unit === 'ml'))) : mine;
      // "ENERJİ ve ⏎ BESİN ÖĞELERİ" başlığı iki satıra bölünmüş: yanındaki "100 g" ve porsiyon gramı kalori değildir
      const title = (n: Num) => l.key === 'kcal' && heads.some((h) => Math.abs((n.start + n.end) / 2 - h.x) < 5 && (n.digits === '100' || Number(n.digits) === h.grams));
      const cell: Cell = {
        key: l.key,
        nums: gram.filter((n) => n.unit !== '%' && !n.paren && !title(n)),
        unitInLabel: /^[^\d]*[(,\s[]\s?(g|9|q|gr|kj|kcal)\s?[)\]:,]|^\s?,\s?g\b|^[^\d]*\(g/.test(text),
        pct: Number(gram.find((n) => n.unit === '%')?.digits ?? NaN),
      };
      if (has('kcal') && l.key === 'kcal' && cell.nums.length && cur.cells.filter((c) => c.nums.length).length >= 4) next();
      if (cell.nums.length) pending = [];
      cur.cells.push(cell);
      last = cell;
    });
  }
  flush();
  return out;
}

/* ---------- Aday değerler ---------- */

interface Candidate {
  value: number;
  /** 0 = okunduğu gibi; büyüdükçe daha çok varsayım */
  cost: number;
  /** Yuvarlama payı: yazılan son hanenin yarısı */
  half: number;
}

const halfUnit = (digits: string): number => 0.5 * 10 ** -(digits.split('.')[1]?.length ?? 0);

/** Okunan haneler ne olabilir? OCR'ın sık hataları: kayıp virgül (91 ← 9,1) ve g'nin 9 okunması (359 ← 35 g). */
function candidates(n: Num, gramsInline: boolean): Candidate[] {
  const out: Candidate[] = [];
  const add = (digits: string, cost: number) => {
    const value = Number(digits);
    if (!Number.isFinite(value) || value > 100 || out.some((c) => c.value === value)) return;
    out.push({ value, cost, half: halfUnit(digits) });
  };
  const expand = (digits: string, cost: number) => {
    if (!digits) return;
    if (/^0\d+$/.test(digits)) {
      // 03 → 0,3 ve 014 → 0,14: sıfırla başlayan sayının virgülü kesin kayıptır
      add(`0.${digits.slice(1)}`, cost);
      return;
    }
    add(digits, cost);
    if (/^\d{2,3}$/.test(digits)) add(`${digits.slice(0, -1)}.${digits.slice(-1)}`, cost + 1);
  };
  const tail = n.unit === '' && gramsInline && /\d[89]$/.test(n.digits.replace('.', ''));
  if (tail) expand(n.digits.slice(0, -1).replace(/\.$/, ''), 0);
  if (n.unit === '' && gramsInline && /^0[89]$/.test(n.digits)) return [{ value: 0, cost: 0, half: 0.5 }];
  expand(n.digits, tail ? 0.6 : 0);
  return out;
}

/* ---------- Enerji ---------- */

interface Energy {
  kcal: number;
  x: number;
  /** kJ ile doğrulandı */
  paired: boolean;
}

const ratioOk = (kj: number, kcal: number) => kcal > 0 && Math.abs(kj - kcal * 4.184) <= kj * 0.03 + 3;

/** Eğik çizgisi 1 veya 7 okunmuş "23471570" → [2347, 570]; oran tek bir yerde tutmuyorsa null */
function energyPair(d: string): [number, number] | null {
  const cuts = [2, 3, 4].filter((i) => /[17]/.test(d[i] ?? '')).map((i): [number, number] => [Number(d.slice(0, i)), Number(d.slice(i + 1))]);
  const fits = cuts.filter(([kj, kcal]) => kj >= 40 && ratioOk(kj, kcal));
  return fits.length === 1 ? fits[0] : null;
}

function energies(cell: Cell): Energy[] {
  const ns = cell.nums.map((n) => ({ ...n, v: Number(n.digits) }));
  const out: Energy[] = [];
  const used = new Set<number>();
  // Bitişik okunmuş "2261/542" → 2261542 veya 22611542
  ns.forEach((n, i) => {
    if (!/^\d{5,9}$/.test(n.digits)) return;
    for (let k = 2; k < n.digits.length - 1; k++) {
      for (const skip of [0, 1]) {
        const a = Number(n.digits.slice(0, k));
        const b = Number(n.digits.slice(k + skip));
        if (b >= 10 && String(b).length === n.digits.length - k - skip && Math.abs(a - b * 4.184) <= a * 0.012) {
          if (!used.has(i)) out.push({ kcal: b, x: (n.start + n.end) / 2, paired: true });
          used.add(i);
        }
      }
    }
  });
  for (let i = 0; i < ns.length; i++) {
    if (used.has(i)) continue;
    let best = -1;
    for (let j = 0; j < ns.length; j++) {
      if (i === j || used.has(j) || ns[i].unit === 'kcal' || ns[j].unit === 'kj') continue;
      if (!ratioOk(ns[i].v, ns[j].v)) continue;
      // 25 g'lık porsiyonda 100 g'ın kalorisi porsiyonunkinin 4 katıdır, kJ/kcal oranına benzer: yalnız aynı hücredeki
      // çift sayılır. Aynı satırda uzak duran iki sayı ayrı sütunlardır.
      if (ns[i].row === ns[j].row && !ns[i].unit && !ns[j].unit && (j < i || ns[j].start - ns[i].end > 4)) continue;
      const d = (k: number) => Math.abs(ns[k].start - ns[i].start) + Math.abs(k - i);
      if (best < 0 || d(j) < d(best)) best = j;
    }
    if (best >= 0) {
      used.add(i);
      used.add(best);
      out.push({ kcal: ns[best].v, x: (ns[i].start + ns[best].end) / 2, paired: true });
    }
  }
  ns.forEach((n, i) => {
    if (used.has(i)) return;
    if (n.unit === 'kcal') out.push({ kcal: n.v, x: (n.start + n.end) / 2, paired: false });
    else if (n.unit === 'kj') out.push({ kcal: n.v / 4.184, x: (n.start + n.end) / 2, paired: false });
  });
  return out;
}

/** Adı okunamamış enerji satırı: kJ ve kcal yan yana, oranı 4,184 ("Enei 2348/561") */
function isEnergyRow(row: string): boolean {
  const ns = numbersIn(row).filter((n) => n.unit !== '%' && !n.paren && !n.digits.includes('.'));
  return ns.some((n, i) => {
    const next = ns[i + 1];
    return !!next && Number(n.digits) >= 80 && Number(n.digits) <= 3900 && /^\s?(?:kj)?\s?\/?\s*$/i.test(fold(row).slice(n.end, next.start).replace(/k[jli]/, '')) && ratioOk(Number(n.digits), Number(next.digits));
  });
}

/* ---------- Birleştirme ---------- */

const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const EMPTY: LabelResult = { per100: {}, basis: 'unknown', missing: [...MAIN_FIELDS], suspect: false, doubtful: [], verified: false };

/** ABD günlük değerleri (g; sodyum mg): yüzde sütunu değeri doğrulamak için */
const DAILY: Partial<Record<Key, number[]>> = { fat: [78, 65], satFat: [20], carb: [275, 300], fiber: [28, 25], sodium: [2300, 2400], protein: [50] };

/** "100 g" birden çok yerde yazabilir (yandaki vitamin tablosu, içindekiler): değer sütununun üstündeki seçilir */
function tableHead(s: Section, wholeText: string): Header | undefined {
  const heads = s.headers.filter((h) => h.kind !== 'serving');
  if (heads.length < 2 || !/\S {3,}\S/.test(wholeText)) return heads[0];
  const rows = s.cells.filter((c) => FIELD_KEYS.has(c.key) && c.key !== 'kcal' && c.nums.length);
  const off = (h: Header) => {
    const d = rows.map((c) => Math.min(...c.nums.map((n) => Math.abs((n.start + n.end) / 2 - h.x)))).sort((a, b) => a - b);
    return d[d.length >> 1] ?? 0;
  };
  return heads.map((h) => ({ h, d: off(h) })).reduce((a, b) => (b.d < a.d - 3 ? b : a)).h;
}

function parseSection(s: Section, wholeText: string): LabelResult {
  const f = fold(wholeText);
  // İki ürünün değerleri yan yana ("Light 100 g", "Klasik 100 g"): ilk sütun alınır ama kullanıcı denetler
  const twins = s.headers.filter((h) => h.kind !== 'serving' && s.cells.filter((c) => c.nums.length > 1 && c.nums.some((n) => Math.abs((n.start + n.end) / 2 - h.x) < 6)).length >= 3);
  const twin = twins.length > 1 && !s.headers.some((h) => h.kind === 'serving') && s.cells.filter((c) => c.nums.length > 1 && c.nums[0].digits !== c.nums[1].digits).length >= 3;
  const per100Head = twin ? twins.reduce((a, b) => (b.x < a.x ? b : a)) : tableHead(s, wholeText);
  const servingSize = /serving\s?size[^\n]*|serv\.?\s?size[^\n]*|\bper\s[^\n]*\(\s?\d+\s?(?:g|ml)\s?\)/.exec(f)?.[0];
  const us = !per100Head && (/calories|serving\s?size|daily value|total fat|amount per/.test(f) || !!servingSize);

  // Porsiyon miktarı
  const portion = s.headers.filter((h) => h.kind === 'serving' && h.grams && (per100Head || h.named));
  let serving = (portion.find((h) => h.named) ?? portion[0])?.grams;
  let servingMl = false;
  if (us && servingSize) {
    const m =
      /(\d+(?:[.,]\d+)?)\s?(g|ml)(?![a-z])/.exec(fixDigits(servingSize)) ??
      /\((\d{1,3})9[)/]/.exec(servingSize) ??
      // Yatay ABD tablosunda miktar alt satırdadır: "Serving size ⏎ 1 Tbsp (17g)"
      /\((\d{1,3})\s?(g|ml)\)/.exec(f.slice(f.indexOf(servingSize), f.indexOf(servingSize) + 600));
    serving = m ? Number(m[1].replace(',', '.')) : undefined;
    servingMl = m?.[2] === 'ml';
  }

  // Sütun seçimi: 100 g başlığının altındaki sütun; ABD'de ilk sütun (yazan porsiyon)
  const cols = [...s.headers].sort((a, b) => a.x - b.x);
  const layout = /\S {3,}\S/.test(wholeText);
  const width = (n: { start: number; end: number }) => (n.start + n.end) / 2;
  const valueCells = s.cells.filter((c) => FIELD_KEYS.has(c.key) && c.nums.length);
  const maxCols = Math.max(0, ...valueCells.filter((c) => c.key !== 'kcal').map((c) => c.nums.length));
  const energyCell = valueCells.find((c) => c.key === 'kcal' && energies(c).length) ?? valueCells.find((c) => c.key === 'kcal');
  const en = energyCell ? energies(energyCell) : [];
  const colCount = Math.max(maxCols, en.filter((e) => e.paired).length);
  const headIndex = per100Head ? cols.filter((h, i) => cols.findIndex((o) => Math.abs(o.x - h.x) < 3) === i).indexOf(per100Head) : -1;
  const apart = (h: Header) => h.kind === 'serving' && Math.abs(h.x - (per100Head?.x ?? -99)) > 5;
  // Aynı yazı tablonun üstünde de geçebilir ("110 kcal PER PORTION"); gramı yazan başlık sütunun kendisidir
  const portions = cols.filter((h) => apart(h) && h.grams);
  const second = (h: Header) => {
    // Porsiyon sütunu, "100 g" sütununun yanındakidir; paragrafta geçen "(250 ml)" başlık değildir
    const d = valueCells
      .filter((c) => c.key !== 'kcal' && c.nums.length > 1 && per100Head)
      .map((c) => [...c.nums].sort((p, q) => Math.abs(width(p) - per100Head!.x) - Math.abs(width(q) - per100Head!.x)).slice(1).map((n) => Math.abs(width(n) - h.x)))
      .map((list) => Math.min(...list))
      .sort((p, q) => p - q);
    return d[d.length >> 1] ?? 0;
  };
  const servHead = portions.length > 1 && layout ? portions.map((h) => ({ h, d: second(h) })).reduce((a, b) => (b.d < a.d - 3 ? b : a)).h : (portions[0] ?? cols.find(apart));
  let columnUnsure = twin;

  const pick = (nums: Num[]): { main?: Num; other?: Num } => {
    if (!nums.length) return {};
    if (us || colCount <= 1) return { main: nums[0] };
    if (!per100Head) {
      columnUnsure = true;
      return { main: nums[0] };
    }
    if (layout && servHead) {
      const near = (n: Num) => Math.abs(width(n) - per100Head.x) - Math.abs(width(n) - servHead.x);
      const mine = nums.filter((n) => near(n) < 0).sort((a, b) => Math.abs(width(a) - per100Head.x) - Math.abs(width(b) - per100Head.x));
      const rest = nums.filter((n) => near(n) >= 0).sort((a, b) => Math.abs(width(a) - servHead.x) - Math.abs(width(b) - servHead.x));
      if (mine.length + rest.length === 1 || (mine.length && rest.length)) return { main: mine[0], other: rest[0] };
    }
    if (layout && !servHead) {
      const [a, b] = [...nums].sort((p, q) => Math.abs(width(p) - per100Head.x) - Math.abs(width(q) - per100Head.x));
      if (!b || Math.abs(width(b) - per100Head.x) - Math.abs(width(a) - per100Head.x) > 6) return { main: a, other: b };
    }
    if (nums.length < colCount) return {}; // hangi sütun olduğu belli değil → eksik
    const i = servHead ? (per100Head.x < servHead.x ? 0 : 1) : Math.max(0, headIndex);
    if (!servHead) columnUnsure = true;
    return { main: nums[i], other: nums[1 - i] };
  };

  // Enerji
  let kcal: Energy | undefined;
  let kcalOther: Energy | undefined;
  if (energyCell) {
    const list = [...en].sort((a, b) => a.x - b.x);
    if (list.length) {
      if (us || colCount <= 1 || !per100Head) {
        kcal = list.find((e) => e.paired) ?? list[0];
        if (!us && !per100Head && list.length > 1) columnUnsure = true;
      } else if (layout && servHead) {
        const d = (e: Energy) => Math.abs(e.x - per100Head.x) - Math.abs(e.x - servHead.x);
        kcal = list.filter((e) => d(e) < 0).sort((a, b) => Number(b.paired) - Number(a.paired))[0];
        kcalOther = list.filter((e) => d(e) >= 0).sort((a, b) => Number(b.paired) - Number(a.paired))[0];
      }
      if (!kcal && servHead && per100Head && list.length >= 2) {
        const i = per100Head.x < servHead.x ? 0 : 1;
        kcal = list[i];
        kcalOther = list[1 - i];
      }
      if (!kcal && layout && !servHead && per100Head) kcal = [...list].sort((a, b) => Math.abs(a.x - per100Head.x) - Math.abs(b.x - per100Head.x))[0];
      if (!kcal && list.length === 1 && !servHead) kcal = list[0];
    } else {
      // Birim yazmıyor: "Enerji (kcal) 138 395" veya ABD "Calories 290"
      const { main, other } = pick(energyCell.nums);
      const v = main && !main.damaged ? Number(main.digits) : NaN;
      if (v >= 0 && v <= 900) kcal = { kcal: v, x: 0, paired: false };
      if (other && Number(other.digits) <= 900) kcalOther = { kcal: Number(other.digits), x: 0, paired: false };
    }
  }

  // Makrolar
  const inlineUnits = valueCells.filter((c) => c.key !== 'kcal' && !c.unitInLabel && c.nums.some((n) => n.unit === 'g')).length;
  const gramsInline = us || inlineUnits >= 2;
  const options = new Map<Key, Candidate[]>();
  const doubtful = new Set<LabelField>();
  const printed: { key: LabelField; digits: string }[] = [];
  const ratio = serving && !us ? serving / 100 : undefined;
  for (const key of ['protein', 'carb', 'fat', 'fiber', 'sugar', 'satFat', 'salt', 'sodium'] as Key[]) {
    const cell = valueCells.find((c) => c.key === key);
    if (!cell) continue;
    const { main, other } = pick(cell.nums);
    if (!main || main.damaged) continue;
    if (key === 'sodium') {
      const v = Number(main.digits) * (main.unit === 'g' ? 1000 : 1);
      if (v <= 40000) options.set(key, [{ value: v, cost: 0, half: 0.5 }]);
      continue;
    }
    if (main.unit === 'mg' || main.unit === 'mcg') {
      if (key === 'salt' && main.unit === 'mg') options.set(key, [{ value: Number(main.digits) / 1000, cost: 0, half: 0.0005 }]);
      continue;
    }
    let list = candidates(main, gramsInline && !cell.unitInLabel);
    // Diğer sütunla sınama: değer × porsiyon / 100 ≈ porsiyon sütunu
    if (other && ratio && kcalOther) {
      const others = candidates(other, gramsInline && !cell.unitInLabel);
      const fits = list.filter((c) => others.some((o) => o.cost <= 0.6 && Math.abs(c.value * ratio - o.value) <= o.half * 1.3 + c.half * ratio + 0.02 * o.value + 0.01));
      if (fits.length) list = fits.map((c) => ({ ...c, cost: Math.min(c.cost, 0.3) }));
      else if (others.length) doubtful.add(key as LabelField);
    }
    // ABD yüzdesiyle sınama
    const dv = DAILY[key];
    if (us && dv && cell.pct !== undefined && Number.isFinite(cell.pct) && key !== 'protein') {
      const pct = cell.pct;
      const fits = list.filter((c) => dv.some((d) => Math.abs((c.value / d) * 100 - pct) <= 0.8 + (c.half / d) * 100));
      if (fits.length) list = fits.map((c) => ({ ...c, cost: Math.min(c.cost, 0.3) }));
      else if (pct <= 100) doubtful.add(key as LabelField);
    }
    if (list.length) {
      options.set(key, list);
      if (!us) printed.push({ key: key as LabelField, digits: main.digits });
    }
  }
  // Yazım biçimi komşularından ayrılan değer. Enerji dengesi küçük kaymayı (7 ↔ 7,4; 22,5 ↔ 22,59) göremez;
  // bu yüzden değer değiştirilmez ama işaretlenir. Tuz ayrı tutulur: etiketlerde hep daha çok haneyle yazılır.
  const places = (d: string) => (d.includes('.') ? d.length - d.indexOf('.') - 1 : 0);
  const grams = printed.filter((v) => v.key !== 'salt');
  const salt = printed.find((v) => v.key === 'salt');
  if (salt && places(salt.digits) === 0 && Number(salt.digits) !== 0) doubtful.add('salt');
  for (const v of grams) {
    const others = grams.filter((o) => o !== v && Number(o.digits) !== 0);
    // Büyük değerler tam sayıya yuvarlanabilir; önce aynı büyüklüktekilere bakılır
    const near = others.filter((o) => Number(o.digits) < 10 === Number(v.digits) < 10);
    const peers = near.length ? near : others;
    if (!peers.length) continue;
    if (places(v.digits) === 0 && peers.every((o) => places(o.digits) > 0)) doubtful.add(v.key);
    if (places(v.digits) >= 2 && others.every((o) => places(o.digits) < places(v.digits))) doubtful.add(v.key);
  }

  // Enerji dengesi: en az varsayımla tutan birleşim
  const P = options.get('protein');
  const C = options.get('carb');
  const F = options.get('fat');
  const L = options.get('fiber') ?? [{ value: 0, cost: 0, half: 0 }];
  const chosen = new Map<Key, Candidate>();
  for (const [k, list] of options) if (list.length) chosen.set(k, [...list].sort((a, b) => a.cost - b.cost)[0]);
  let balanced = false;
  if (kcal && P && C && F) {
    interface Combo {
      p: Candidate;
      c: Candidate;
      f: Candidate;
      l: Candidate;
      cost: number;
      off: number;
    }
    const fits: Combo[] = [];
    for (const p of P) {
      for (const c of C) {
        for (const g of F) {
          for (const l of L) {
            if (p.value + c.value + g.value + (us ? 0 : l.value) > (us ? (serving ?? 100) + 2 : 101.5)) continue;
            if (us && l.value > c.value + 1) continue;
            const digestible = us ? c.value - l.value : c.value;
            const calc = 4 * p.value + 4 * digestible + 9 * g.value + 2 * l.value;
            const slack = 4 * p.half + 4 * c.half + 9 * g.half + (us ? 5 : 1) + 0.05 * kcal.kcal + (us ? 2 * l.value : 0);
            const off = Math.abs(calc - kcal.kcal);
            if (off <= slack) fits.push({ p, c, f: g, l, cost: p.cost + c.cost + g.cost + l.cost, off });
          }
        }
      }
    }
    fits.sort((a, b) => a.cost - b.cost || a.off - b.off);
    const best = fits[0];
    if (best) {
      balanced = true;
      const assumed = best.cost >= 0.5;
      // Aynı varsayım sayısıyla başka bir birleşim de tutuyorsa düzeltme belirsizdir
      const rival = assumed && fits.some((o) => o !== best && o.cost <= best.cost + 0.3 && (Math.abs(o.p.value - best.p.value) > 0.5 || Math.abs(o.c.value - best.c.value) > 0.5 || Math.abs(o.f.value - best.f.value) > 0.5));
      if (rival) balanced = false;
      else {
        const put = (k: 'protein' | 'carb' | 'fat' | 'fiber', c: Candidate) => {
          if (!options.has(k)) return;
          chosen.set(k, c);
          if (c.cost >= 0.5) doubtful.add(k);
        };
        put('protein', best.p);
        put('carb', best.c);
        put('fat', best.f);
        put('fiber', best.l);
      }
    }
  }

  // Yazdığı temele göre 100 g'a çevir
  const val = (k: Key) => chosen.get(k)?.value;
  const raw: { [K in LabelField]?: number } = {};
  if (kcal) raw.kcal = kcal.kcal;
  for (const k of ['protein', 'carb', 'fat', 'fiber', 'sugar', 'satFat'] as const) if (val(k) !== undefined) raw[k] = val(k);
  if (val('salt') !== undefined) raw.salt = val('salt');
  else if (val('sodium') !== undefined) raw.salt = (val('sodium')! * 2.5) / 1000;

  // İç tutarlılık: şeker ≤ karbonhidrat, doymuş ≤ yağ; tutmayan yan değer atılır
  if (raw.satFat !== undefined && raw.fat !== undefined && raw.satFat > raw.fat + 0.6) {
    if (!balanced) doubtful.add('fat');
    delete raw.satFat;
  }
  if (raw.sugar !== undefined && raw.carb !== undefined && raw.sugar > raw.carb + 0.6) {
    if (!balanced) doubtful.add('carb');
    delete raw.sugar;
  }
  if (us && raw.carb !== undefined && raw.carb > 0) {
    if (raw.fiber !== undefined) raw.carb = Math.max(0, raw.carb - raw.fiber);
    // Lif okunamadıysa ABD karbonhidratı lif içeriyor olabilir
    else if (!/not a significant source[^.]*fib/.test(f.replace(/\s+/g, ' '))) doubtful.add('carb');
  }

  let basis: LabelBasis = 'unknown';
  let factor: number | undefined = 1;
  if (per100Head) basis = per100Head.kind === '100ml' ? '100ml' : '100g';
  else if (us || (serving && s.headers.some((h) => h.kind === 'serving'))) {
    basis = 'serving';
    factor = serving ? 100 / serving : undefined;
  }
  const result: LabelResult = { per100: {}, basis, servingGrams: serving, missing: [], suspect: false, doubtful: [], verified: false };
  if (factor !== undefined) {
    for (const k of Object.keys(raw) as LabelField[]) {
      const v = raw[k]! * factor;
      if (v < 0 || v > (k === 'kcal' ? 930 : 100.5)) continue; // olanaksız → eksik
      result.per100[k] = round(k === 'kcal' ? v : Math.min(v, 100), k === 'salt' ? 2 : 1);
    }
  }
  if (servingMl && basis === 'serving') result.servingGrams = serving;
  result.missing = MAIN_FIELDS.filter((k) => result.per100[k] === undefined);
  for (const k of doubtful) if (result.per100[k] !== undefined) result.doubtful.push(k);
  const any = Object.keys(result.per100).length > 0;
  const mainDoubt = MAIN_FIELDS.some((k) => result.doubtful.includes(k));
  result.verified = any && result.missing.length === 0 && balanced && basis !== 'unknown' && !columnUnsure && !overEnergy(result.per100) && !mainDoubt;
  // Dengeyle doğrulanamayan her okuma şüphelidir: eksik alan varken yanlış bir değer sessizce geçmesin
  result.suspect = any && !result.verified && !(mainDoubt && balanced && basis !== 'unknown' && !columnUnsure);
  return result;
}

/** Eksik alan varken de görülebilen çelişki: okunan makrolar tek başına enerjiyi aşıyor */
function overEnergy(p: LabelResult['per100']): boolean {
  const sum = (p.protein ?? 0) + (p.carb ?? 0) + (p.fat ?? 0);
  if (sum > 101.5) return true;
  if (p.kcal === undefined) return false;
  return 4 * (p.protein ?? 0) + 4 * (p.carb ?? 0) + 9 * (p.fat ?? 0) > p.kcal * 1.12 + 12;
}

// Porsiyondan çevirmek yuvarlama hatasını büyütür: 100 g tablosu tam okunduysa o kullanılır
const rank = (r: LabelResult) => (r.verified && r.basis !== 'serving' ? 100 : 0) - r.missing.length * 10 - (r.suspect ? 5 : 0) - r.doubtful.length + Object.keys(r.per100).length * 0.1 + (r.basis === 'serving' || r.basis === 'unknown' ? -4.5 : 0);

function parseOne(text: string, _i: number, reads: string[]): LabelResult {
  const rows = text.split(/\r?\n/).filter((r) => r.trim());
  const list = sections(rows).filter((s) => s.fields >= 1);
  if (!list.length) return { ...EMPTY, missing: [...MAIN_FIELDS] };
  // Başlığı bölümün kendisinde bulunamadıysa metnin tamamındaki tek "100 g" kaydı kullanılır
  let all = rows.flatMap((r) => headersIn(fold(r)));
  // Bu okumada hiç yoksa aynı fotoğrafın öteki okumasındaki kayıt geçerlidir
  if (!all.some((h) => h.kind !== 'serving')) all = reads.flatMap((t) => t.split(/\r?\n/)).flatMap((r) => headersIn(fold(r)));
  const titled = list.some((s) => s.headers.some((h) => h.kind !== 'serving'));
  for (const s of list) {
    // Kendi porsiyon başlığı olan ikinci tablo, birincinin "100 g" başlığını almaz
    if (titled && s.headers.some((h) => h.kind === 'serving' && h.named)) continue;
    if (!s.headers.some((h) => h.kind !== 'serving')) {
      const own = all.filter((h) => h.kind !== 'serving');
      if (own.length && !/calories|daily value/.test(fold(text))) s.headers.push(own[0]);
    }
  }
  const results = list.map((s) => parseSection(s, text));
  return results.reduce((a, b) => (rank(b) > rank(a) ? b : a));
}

/** Aynı etiketin iki okuması birebir aynı olmalı: 7 ile 7,4 farklı değerdir */
const same = (a: number, b: number) => Math.abs(a - b) < 0.051;

/**
 * OCR metnini okur. Metin birden çok okuma içeriyorsa ('\f' ile ayrılmış) sonuçlar karşılaştırılır:
 * iki okumanın uyuşmadığı alan `doubtful` olur.
 */
export function parseLabel(text: string): LabelResult {
  const reads = text.split('\f').map(parseOne);
  const best = reads.reduce((a, b) => (rank(b) > rank(a) ? b : a));
  const out: LabelResult = { ...best, per100: { ...best.per100 }, doubtful: [...best.doubtful], missing: [...best.missing] };
  for (const r of reads) {
    if (r === best || r.basis !== best.basis) continue;
    for (const k of Object.keys(best.per100) as LabelField[]) {
      if (r.per100[k] !== undefined && !same(r.per100[k]!, best.per100[k]!) && !out.doubtful.includes(k)) out.doubtful.push(k);
    }
  }
  // Şeker, doymuş yağ, lif ve tuzu enerji dengesi sınayamaz: başka okumanın doğrulamadığı değer işaretlenir
  if (reads.length > 1) {
    for (const k of Object.keys(best.per100) as LabelField[]) {
      if ((MAIN_FIELDS as readonly string[]).includes(k) || out.doubtful.includes(k)) continue;
      if (!reads.some((r) => r !== best && r.basis === best.basis && r.per100[k] !== undefined && same(r.per100[k]!, best.per100[k]!))) out.doubtful.push(k);
    }
  }
  if (MAIN_FIELDS.some((k) => out.doubtful.includes(k))) out.verified = false;
  // Yanlış porsiyon gramı bütün değerleri aynı oranda kaydırır, enerji dengesi bozulmaz. Bu yüzden porsiyondan
  // çevrilen sonuç hiç "doğrulanmış" sayılmaz; gramı başka ölçekteki okuma (labelScan.ts) doğrulamazsa şüphelidir.
  if (out.basis === 'serving' && Object.keys(out.per100).length > 0) {
    const grams = reads.flatMap((r) => r.servingGrams ?? []);
    if (grams.length < 2 || grams.some((g) => g !== out.servingGrams)) out.suspect = true;
    out.verified = false;
  }
  return out;
}
