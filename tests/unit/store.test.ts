import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { RECIPES } from '../../src/data/recipes';

// docs/magaza.md: mağaza alanlarının uzunluk sınırları ve metindeki sayılar
it('mağaza metinleri sınırları aşmaz ve sayıları doğrudur', () => {
  const md = readFileSync('docs/magaza.md', 'utf8');
  const rows = [...md.matchAll(/^\| [^|]+ \| (\d+) \| ([^|]+) \| ([^|]+) \|$/gm)];
  expect(rows).toHaveLength(4);
  for (const [, max, tr, en] of rows) for (const text of [tr.trim(), en.trim()]) expect(text.length, text).toBeLessThanOrEqual(Number(max));
  expect(md).toContain(`Türk mutfağından ${CATALOG.filter((f) => !/^(us|dy)-/.test(f.id)).length} yemek`);
  expect(md).toContain(`${RECIPES.length} ev yemeği tarifi`);
  const app = JSON.parse(readFileSync('capacitor.config.json', 'utf8'));
  expect(md).toContain(app.appId);
});
