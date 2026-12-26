import { describe, expect, it } from 'vitest';
import { parseLabel } from '../../src/lib/labelParser';

// Metinlerin tümü uydurmadır; gerçek ürün verisi değildir.
const join = (...rows: string[]) => rows.join('\n');

describe('parseLabel: Türkçe etiket', () => {
  it('kJ/kcal, ondalık virgül ve alt satırları okur', () => {
    const r = parseLabel(
      join('Enerji ve Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   2098/501', 'Yağ (g)   24,0', '- Doymuş yağ (g)   11,2', 'Karbonhidrat (g)   62,5', '- Şekerler (g)   30,1', 'Lif (g)   3,1', 'Protein (g)   7,4', 'Tuz (g)   0,45'),
    );
    expect(r.basis).toBe('100g');
    expect(r.per100).toEqual({ kcal: 501, protein: 7.4, carb: 62.5, fat: 24, fiber: 3.1, sugar: 30.1, satFat: 11.2, salt: 0.45 });
    expect(r).toMatchObject({ missing: [], suspect: false, doubtful: [], verified: true });
  });

  it('100 ml temelini ayırır, yazan 0 değerini 0 olarak alır', () => {
    const r = parseLabel(join('Besin Öğeleri      100 ml', 'Enerji (kJ/kcal)   186/44', 'Yağ (g)   1,5', 'Karbonhidrat (g)   4,7', 'Protein (g)   3,0', 'Lif (g)   0'));
    expect(r.basis).toBe('100ml');
    expect(r.per100).toMatchObject({ kcal: 44, fat: 1.5, carb: 4.7, protein: 3, fiber: 0 });
    expect(r.verified).toBe(true);
  });

  it('iki sütunda, sıra ne olursa olsun 100 g sütununu seçer', () => {
    const first = parseLabel(join('Enerji ve Besin Öğeleri      100 g için      1 porsiyon (30 g)', 'Enerji (kJ/kcal)      2098/501      629/150', 'Yağ (g)      24,0      7,2', 'Karbonhidrat (g)      62,5      18,8', 'Protein (g)      7,4      2,2', 'Lif (g)      3,1      0,9'));
    const second = parseLabel(join('Enerji ve Besin Öğeleri      1 porsiyon (30 g)      100 g için', 'Enerji (kJ/kcal)      629/150      2098/501', 'Yağ (g)      7,2      24,0', 'Karbonhidrat (g)      18,8      62,5', 'Protein (g)      2,2      7,4', 'Lif (g)      0,9      3,1'));
    for (const r of [first, second]) expect(r.per100).toMatchObject({ kcal: 501, fat: 24, carb: 62.5, protein: 7.4 });
  });
});

describe('parseLabel: İngilizce etiket', () => {
  it('AB biçimi: "of which" satırlarını ana değere karıştırmaz', () => {
    const r = parseLabel(join('Nutrition information      Per 100g', 'Energy   2098kJ / 501kcal', 'Fat   24g', 'of which saturates   11g', 'Carbohydrate   62g', 'of which sugars   30g', 'Fibre   3.1g', 'Protein   7.4g', 'Salt   0.45g'));
    expect(r.per100).toMatchObject({ kcal: 501, fat: 24, satFat: 11, carb: 62, sugar: 30, protein: 7.4, salt: 0.45 });
    expect(r.verified).toBe(true);
  });

  it('ABD biçimi: porsiyondan 100 g değerine çevirir ve lifi karbonhidrattan çıkarır', () => {
    const r = parseLabel(
      join('Nutrition Facts', '8 servings per container', 'Serving size   1 cup (50g)', 'Calories   200', 'Total Fat 8g   10%', 'Saturated Fat 1g   5%', 'Trans Fat 0g', 'Sodium 200mg   9%', 'Total Carbohydrate 28g   10%', 'Dietary Fiber 4g   14%', 'Total Sugars 6g', 'Includes 5g Added Sugars   10%', 'Protein 6g'),
    );
    expect(r).toMatchObject({ basis: 'serving', servingGrams: 50 });
    expect(r.per100).toMatchObject({ kcal: 400, fat: 16, carb: 48, fiber: 8, protein: 12, sugar: 12, salt: 1 });
  });

  it('porsiyon gramı okunamazsa 100 g değeri uydurmaz', () => {
    const r = parseLabel(join('Nutrition Facts', 'Serving size   1 cup', 'Calories   200', 'Total Fat 8g   10%', 'Total Carbohydrate 28g   10%', 'Protein 6g'));
    expect(r.per100).toEqual({});
    expect(r.missing).toEqual(['kcal', 'protein', 'carb', 'fat']);
    expect(r.verified).toBe(false);
  });

  it('porsiyonu adıyla anmayan satırdaki miktarı (net 250 ml) porsiyon gramı saymaz', () => {
    const r = parseLabel(join('250 ml BUTTER', 'Nutrition Facts', 'Per2tsp 109 ,', 'Calories 90', 'Total Fat 10 g   13%', 'Total Carbohydrate 0 g   0%', 'Protein 0 g'));
    expect(r.per100).toEqual({});
    expect(r.verified).toBe(false);
  });

  it('porsiyondan çevrilen değer enerji dengesi tutsa da doğrulanmış sayılmaz; gramı bağımsız okuma doğrulamazsa şüphelidir', () => {
    const page = (g: string) => join('Nutrition Facts', `Serving size   1 cup (${g})`, 'Calories   200', 'Total Fat 8g   10%', 'Total Carbohydrate 28g   10%', 'Dietary Fiber 4g   14%', 'Protein 6g');
    expect(parseLabel(page('50g'))).toMatchObject({ verified: false, suspect: true });
    expect(parseLabel([page('50g'), page('50g'), page('60g')].join('\f'))).toMatchObject({ verified: false, suspect: true });
    expect(parseLabel([page('50g'), page('50g'), page('50g')].join('\f'))).toMatchObject({ verified: false, suspect: false, servingGrams: 50 });
  });
});

describe('parseLabel: alışılmadık düzenler', () => {
  it('düz yazı biçimindeki etiketi okur', () => {
    const r = parseLabel(join('İçindekiler: un, şeker, protein (%3), tuz.', 'Enerji ve Besin Öğeleri (100 g için): Enerji 2098 kJ/501 kcal, Yağ 24 (g), Doymuş Yağ 11 (g), Karbonhidrat', '62,5 (g), Şekerler 30 (g), Lif 3,1 (g), Protein 7,4 (g), Tuz 0,45 (g)'));
    expect(r.basis).toBe('100g');
    expect(r.per100).toMatchObject({ kcal: 501, fat: 24, satFat: 11, carb: 62.5, protein: 7.4, salt: 0.45 });
  });

  it('alt alta iki tabloda 100 ml tablosunu alır, porsiyon tablosuyla karıştırmaz', () => {
    const r = parseLabel(join(' 100 ml için', 'Enerji:      180 kJ/42,5 kcal', 'Yağ:      0 g', 'Karbonhidrat:      10,1 g', 'Protein:      0 g', ' 1 porsiyon için (250 ml)      %RA', 'Enerji:      450 kJ/106 kcal      %5', 'Yağ:      0 g      %0', 'Karbonhidrat:      25 g      %10', 'Protein:      0 g      %0'));
    expect(r.basis).toBe('100ml');
    expect(r.per100).toMatchObject({ kcal: 42.5, fat: 0, carb: 10.1, protein: 0 });
  });

  it('25 g’lık porsiyonun kalorisini kJ sanmaz (100 g değeri dört katıdır)', () => {
    const r = parseLabel(join('Besin Öğeleri      1 porsiyon (25 g)      100 g', 'Enerji (kcal)      125      501', 'Yağ (g)      6,0      24,0', 'Karbonhidrat (g)      15,6      62,5', 'Lif (g)      0,8      3,1', 'Protein (g)      1,9      7,4'));
    expect(r.per100).toMatchObject({ kcal: 501, fat: 24, carb: 62.5, protein: 7.4 });
  });

  it('"2347/570" bitişik okunduysa kJ/kcal oranından ayırır', () => {
    const r = parseLabel(join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)      20981501', 'Yağ (g)      24,0', 'Karbonhidrat (g)      62,5', 'Lif (g)      3,1', 'Protein (g)      7,4'));
    expect(r.per100.kcal).toBe(501);
    // Oran tutmuyorsa ayırmaz
    expect(parseLabel(join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)      20981333', 'Yağ (g)      24,0', 'Protein (g)      7,4')).per100.kcal).toBeUndefined();
  });

  it('iki ürünün 100 g sütunları yan yanaysa ilkini alır ve şüpheli sayar', () => {
    const r = parseLabel(join('Enerji ve            Light          Klasik', 'Besin Öğeleri      100 g için     100 g için', 'Enerji (kJ/kcal)    1260/300       2585/618', 'Yağ (g)               30,0           66,3', 'Karbonhidrat (g)       5,4            4,8', 'Protein (g)            0,6            0,9'));
    expect(r.per100).toMatchObject({ kcal: 300, fat: 30, carb: 5.4, protein: 0.6 });
    expect(r).toMatchObject({ suspect: true, verified: false });
  });

  it('enerjinin adı bozuk okunsa da birimi yazıyorsa tanır', () => {
    const r = parseLabel(join('Besin Öğeleri      100 g', 'Eneni      374 kcal', '      1581 kJ/', 'Yağ      3,6 g', 'Karbonhidrat      71 g', 'Protein      8,9 g'));
    expect(r.per100.kcal).toBe(374);
  });

  it('iki satıra bölünmüş başlıktaki 100 g ve porsiyon gramını kalori sanmaz', () => {
    const r = parseLabel(join('ENERJİ ve      100 g      1 porsiyon (30 g)', 'BESİN ÖĞELERİ', 'Enerji (kJ/kcal)      1593/376      478/113', 'Yağ (g)      1,2      0,4', 'Karbonhidrat (g)      81,0      24,3', 'Protein (g)      7,6      2,3'));
    expect(r.per100).toMatchObject({ kcal: 376, fat: 1.2, carb: 81, protein: 7.6 });
  });
});

describe('parseLabel: OCR gürültüsü', () => {
  it('okunamayan değer eksik kalır, 0 sayılmaz ve sonuç doğrulanmış olmaz', () => {
    const r = parseLabel(join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   2098/501', 'Yağ (g)   ??', 'Karbonhidrat (g)   62,5', 'Protein (g)   7,4'));
    expect(r.per100.fat).toBeUndefined();
    expect(r).toMatchObject({ missing: ['fat'], verified: false, suspect: true });
  });

  it('O/0 ve l/1 karışmasını yalnız sayılarda düzeltir', () => {
    const r = parseLabel(join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   376/9O', 'Yağ (g)   O', 'Karbonhidrat (g)   2l', 'Protein (g)   l,0'));
    expect(r.per100).toMatchObject({ kcal: 90, fat: 0, carb: 21, protein: 1 });
  });

  it('virgülü kaybolan değeri ancak enerji dengesi doğrularsa düzeltir ve denetlenecek diye işaretler', () => {
    const r = parseLabel(join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   2098/501', 'Yağ (g)   24,0', 'Karbonhidrat (g)   62,5', 'Lif (g)   3,1', 'Protein (g)   74'));
    expect(r.per100.protein).toBe(7.4);
    expect(r.doubtful).toContain('protein');
  });

  it('enerji makrolarla tutmuyorsa şüpheli sayar', () => {
    const r = parseLabel(join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   2098/501', 'Yağ (g)   4,0', 'Karbonhidrat (g)   62,5', 'Protein (g)   7,4'));
    expect(r).toMatchObject({ suspect: true, verified: false });
  });

  it('100 g mı porsiyon mu belli değilse doğrulanmış saymaz', () => {
    const r = parseLabel(join('Enerji (kJ/kcal)   2098/501', 'Yağ (g)   24,0', 'Karbonhidrat (g)   62,5', 'Protein (g)   7,4', 'Lif (g)   3,1'));
    expect(r).toMatchObject({ basis: 'unknown', suspect: true, verified: false });
  });

  it('etiket olmayan metinden değer üretmez', () => {
    for (const text of ['', '\f', 'Serin ve kuru yerde saklayınız. Net 250 g', join('Kalsiyum (mg/L)   37,5', 'Magnezyum (mg/L)   1,7', 'pH   7,96')]) {
      const r = parseLabel(text);
      expect(r.per100).toEqual({});
      expect(r).toMatchObject({ verified: false, suspect: false, missing: ['kcal', 'protein', 'carb', 'fat'] });
    }
  });

  it('iki okuma uyuşmazsa alanı denetlenecek diye işaretler', () => {
    const page = (protein: string) => join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   2098/501', 'Yağ (g)   24,0', 'Karbonhidrat (g)   62,5', 'Lif (g)   3,1', `Protein (g)   ${protein}`);
    expect(parseLabel(`${page('7,4')}\f${page('8,4')}`).doubtful).toContain('protein');
    expect(parseLabel(`${page('7,4')}\f${page('7,4')}`).doubtful).toEqual([]);
  });

  it('enerji dengesinin sınayamadığı alanı (tuz) ikinci okuma doğrulamazsa işaretler', () => {
    const page = (salt: string) => join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   2098/501', 'Yağ (g)   24,0', 'Karbonhidrat (g)   62,5', 'Lif (g)   3,1', 'Protein (g)   7,4', salt);
    expect(parseLabel(`${page('Tuz (g)   1,4')}\f${page('Tuz (g)   1,4')}`).doubtful).toEqual([]);
    expect(parseLabel(`${page('Tuz (g)   1,4')}\f${page('')}`).doubtful).toEqual(['salt']);
    expect(parseLabel(page('Tuz (g)   4')).doubtful).toEqual(['salt']);
  });

  it('sayının kalanı harf olarak okunduysa ("7 A") tam sayıyı değer saymaz', () => {
    for (const cell of ['7 A', '7A', '7. A', 'TA', '7 /']) {
      const r = parseLabel(join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   2025/484', 'Yağ (g)   22,5', 'Karbonhidrat (g)   62,0', 'Lif (g)   3,2', `Protein (g)   ${cell}`));
      expect([undefined, 7.4], cell).toContain(r.per100.protein);
      expect(r.verified, cell).toBe(false);
      expect(r.suspect || r.doubtful.includes('protein'), cell).toBe(true);
    }
  });

  it('adın sonuna yapışan harfe ve hizası kaymayan satırlara rağmen yağı tanır', () => {
    const r = parseLabel(join('Besin Öğeleri      100 g', 'Enerji (kJ/kcal)   2025/484', 'Yağl(g)   22,5', 'Karbonhidrat (g)   62,0', 'Lif (g)   3,2', 'Protein (g)   7,4'));
    expect(r.per100.fat).toBe(22.5);
  });
});

describe('parseLabel: ondalık kaybı uyarısız geçmez', () => {
  type Row = [string, string];
  const labels: { head: string; energy: string; rows: Row[] }[] = [
    { head: '100 g', energy: '2025/484', rows: [['Yağ', '22,5'], ['Karbonhidrat', '61,9'], ['Lif', '3,2'], ['Protein', '7,4']] },
    { head: '100 g', energy: '1590/378', rows: [['Yağ', '9,3'], ['Karbonhidrat', '58,6'], ['Lif', '8,4'], ['Protein', '10,9']] },
    { head: '100 ml', energy: '279/66', rows: [['Yağ', '2,1'], ['Karbonhidrat', '9,4'], ['Protein', '2,7']] },
    { head: '100 ml', energy: '180/43', rows: [['Yağ', '0,2'], ['Karbonhidrat', '9,8'], ['Protein', '0,6']] },
    { head: '100 g', energy: '2389/576', rows: [['Yağ', '48,3'], ['Karbonhidrat', '11,6'], ['Lif', '7,8'], ['Protein', '19,7']] },
  ];
  const field = { Yağ: 'fat', Karbonhidrat: 'carb', Lif: 'fiber', Protein: 'protein' } as Record<string, 'fat' | 'carb' | 'fiber' | 'protein'>;
  const damage: [string, (v: string) => string][] = [
    ['ondalık düştü (7,4 → 7)', (v) => v.split(',')[0]],
    ['virgül düştü (7,4 → 74)', (v) => v.replace(',', '')],
    ['kalan harf oldu (7,4 → 7 A)', (v) => `${v.split(',')[0]} A`],
    ['birim rakam oldu (7,4 g → 7,49)', (v) => `${v}9`],
  ];

  for (const [name, broken] of damage) {
    it(name, () => {
      for (const l of labels) {
        for (const [i, [label, value]] of l.rows.entries()) {
          const text = join(`Besin Öğeleri      ${l.head}`, `Enerji (kJ/kcal)   ${l.energy}`, ...l.rows.map(([n, v], j) => `${n} (g)   ${i === j ? broken(v) : v}`));
          const r = parseLabel(text);
          const got = r.per100[field[label]];
          const right = Number(value.replace(',', '.'));
          const flagged = r.suspect || r.doubtful.includes(field[label]);
          expect(got === undefined || Math.abs(got - right) < 0.051 || flagged, `${l.energy} ${label} ${value} → ${got}`).toBe(true);
        }
      }
    });
  }
});
