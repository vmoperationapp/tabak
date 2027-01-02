import { expect, it } from 'vitest';
import { openChoices, type Part } from '../../src/lib/visionParts';

it('demotes repeated first choices but keeps them selectable', () => {
  const parts: Part[] = [
    {id:'ayran', x:.1,y:.2},
    {id:'ayran', x:.4,y:.2,choices:['ayran','sut','kefir']},
    {id:'sut', x:.8,y:.2,choices:['sut','kefir','ayran']},
  ];
  expect(openChoices(parts[1],parts)).toEqual(['sut','kefir']);
  expect(openChoices(parts[2],parts)).toEqual(['kefir','sut']);
  expect(parts[2].choices).toEqual(['sut','kefir','ayran']);
});

// Kişinin közlenmiş domatesine "Bratwurst (Alman domuz sosisi)" önerildi
it('domuzlu yemek yalnız en olası adsa seçenek olur', () => {
  const pork = (id: string) => id === 'dy-bratwurst';
  const ask = (choices: string[]): Part => ({ id: choices[0], x: .5, y: .5, choices });
  const tomato = ask(['domates', 'recel', 'dy-bratwurst', 'siyah-zeytin']);
  expect(openChoices(tomato, [tomato], pork)).toEqual(['domates', 'recel', 'siyah-zeytin']);
  const sausage = ask(['dy-bratwurst', 'sucuk']);
  expect(openChoices(sausage, [sausage], pork)).toEqual(['dy-bratwurst', 'sucuk']);
});
