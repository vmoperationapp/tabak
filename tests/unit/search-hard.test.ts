import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { USDA_FOODS } from '../../src/data/usda';
import { searchFoods } from '../../src/lib/search';

// Zor arama listesi: aramanın kodu yazılmadan önce hazırlandı. Yazım hatası, eklemeli söyleyiş, bitişik ve ayrı yazım.
// Beklenen yemek ilk üç sonuçta olmalı. (Listede bir de "zeytinyağlı enginar" vardı: yemek katalogda yok, arama sorunu değil.)
// 1.5.0'da 44 aramanın 13'ü buluyordu.
const HARD: [query: string, expected: RegExp][] = [
  ['lahmacum', /lahmacun/], ['karnıyarik', /karnıyarık/], ['mercimk çorbası', /mercimek çorbası/], ['mercimek corbsı', /mercimek çorbası/], ['imambayıldı', /imam bayıldı/],
  ['menemn', /menemen/], ['kısr', /kısır/], ['humuz', /humus/], ['cacığı', /cacık/], ['böreği', /börek|böreği/],
  ['mantıyı', /mantı/], ['tarhanaa', /tarhana/], ['ezogelın', /ezogelin/], ['ezo gelin', /ezogelin/], ['su böreyi', /su böreği/],
  ['iskendr', /iskender/], ['adana kebab', /adana/], ['baklva', /baklava/], ['sütlaç', /sütlaç/], ['sutlac', /sütlaç/],
  ['sutlaç', /sütlaç/], ['pirinc pilavi', /pirinç pilavı/], ['bulgr pilavı', /bulgur pilavı/], ['kuru fasulya', /kuru fasulye/], ['kurufasulye', /kuru fasulye/],
  ['taze fasülye', /taze fasulye/], ['yaprak sarması', /sarma/], ['yaprka sarma', /sarma/], ['çoban salatsı', /çoban/],
  ['ayrann', /ayran/], ['türkkahvesi', /türk kahvesi/], ['simitt', /simit/], ['pogaca', /poğaça/], ['poaça', /poğaça/],
  ['sigara böreyi', /sigara böreği/], ['kaşarlı tosd', /tost/], ['yogurd', /yoğurt/], ['peynır', /peynir/], ['yumrta', /yumurta/],
  ['pattes kızartması', /patates kızartması/], ['spagetti', /spagetti|makarna/], ['hamburgr', /hamburger/], ['pizaa', /pizza/], ['tavk ızgara', /tavuk/],
];
const foods = [...CATALOG, ...USDA_FOODS];

describe('zor aramalar', () => {
  it.each(HARD)('%s', (q, expected) => {
    const top = searchFoods(q, foods, 25).slice(0, 3).map((f) => f.name);
    expect(top.some((n) => expected.test(n.toLocaleLowerCase('tr'))), top.join(' | ')).toBe(true);
  });

  it('ilgisiz sözcük uydurma sonuç getirmez', () => {
    for (const q of ['zürafa', 'bilgisayar', 'qwerty', 'anahtar', 'pencere']) expect(searchFoods(q, foods, 25).map((f) => f.name), q).toEqual([]);
  });
});
