import { expect, it } from 'vitest';
import { estimateRow } from '../../src/lib/pieceRow';

it.each([6,8,12,14,16])('marks %i evenly spaced items', n => {
  expect(estimateRow([[.05,.2],[.05+.9/(n-1),.2],[.95,.2]],400,300)).toHaveLength(n);
});
it('handles vertical and reversed lines on a portrait image', () => {
  expect(estimateRow([[.5,.9],[.5,.8],[.5,.1]],300,500)).toHaveLength(9);
  expect(estimateRow([[.8,.8],[.7,.7],[.2,.2]],300,500)).toHaveLength(7);
});
it('refuses overlapping, crooked, ambiguous or backward marks', () => {
  expect(estimateRow([[.1,.1],[.1,.1],[.9,.1]],400,300)).toBeNull();
  expect(estimateRow([[.1,.1],[.2,.1],[.1,.9]],400,300)).toBeNull();
  expect(estimateRow([[.1,.1],[.2,.1],[.65,.1]],400,300)).toBeNull();
  expect(estimateRow([[.7,.1],[.8,.1],[.1,.1]],400,300)).toBeNull();
});
