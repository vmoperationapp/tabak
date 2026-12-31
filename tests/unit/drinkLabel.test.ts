import { expect, it } from 'vitest';
import { drinkId } from '../../src/lib/drinkLabel';

it('reads explicit product names and ignores brand-only or ambiguous text', () => {
  expect(drinkId('isim\nm   Ayran')).toBe('ayran');
  expect(drinkId('SÜT')).toBeUndefined();
  expect(drinkId('Tam yağlı süt')).toBeUndefined();
  expect(drinkId('YARIM YAĞLI SÜT')).toBe('sut');
  expect(drinkId('Maden Suyu')).toBe('maden-suyu');
  expect(drinkId('Kefir')).toBe('kefir');
  expect(drinkId('Coca-Cola')).toBe('kola');
  expect(drinkId('İçim')).toBeUndefined();
  expect(drinkId('Sütlü')).toBeUndefined();
  expect(drinkId('Ayran süt')).toBeUndefined();
  expect(drinkId('Şekersiz kola')).toBeUndefined();
});
