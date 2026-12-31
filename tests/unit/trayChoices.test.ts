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
