// Local weighed plates. Run with Node 24. Reads only the supplied manifest and local photo folder.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { CATALOG_BY_ID } from '../../src/data/catalog.ts';

export function validatePlates(records, loadPhoto) {
  if (!Array.isArray(records) || !records.length) throw Error('Empty plate dataset');
  const seen = new Set();
  const output = {};
  for (const [i,row] of records.entries()) {
    const { photo, foods, split } = row;
    if (!/^[a-z0-9_-]+\.(jpg|jpeg|webp|png)$/i.test(photo) || !['dev','test'].includes(split))
      throw Error('Invalid file or split at row ' + (i+1));
    const bytes = loadPhoto(photo);
    if (!bytes.length) throw Error('Empty photo ' + photo);
    const hash = createHash('sha256').update(bytes).digest('hex');
    if (seen.has(hash) || Object.hasOwn(output,photo)) throw Error('Duplicate photo ' + photo);
    seen.add(hash);
    if (!Array.isArray(foods) || !foods.length) throw Error('Empty plate ' + photo);
    const items = foods.map(({ id, tare, gross, pieces, kcal100, source })=>{
      if (!CATALOG_BY_ID.has(id)) throw Error('Unknown catalog ID ' + id);
      const g = Math.round((gross-tare)*10)/10;
      if (![tare,gross].every(Number.isFinite) || tare<0 || g<=0 || g>10000)
        throw Error('Invalid weights ' + photo);
      if (pieces!=null && (!Number.isSafeInteger(pieces)||pieces<1)) throw Error('Invalid count ' + photo);
      if (!Number.isFinite(kcal100)||kcal100<0||kcal100>900||typeof source!=='string'||!source.trim())
        throw Error('Provide independent energy and source for ' + photo);
      return {id,g,kcal:Math.round(g*kcal100/10)/10,pieces,source};
    });
    output[photo]={split,yiyecekler:items};
  }
  return output;
}
if (import.meta.main) {
  const dir = 'eval/imports/weighed';
  const records = JSON.parse(fs.readFileSync(path.join(dir,'records.json'),'utf8'));
  const result = validatePlates(records, name=>fs.readFileSync(path.join(dir,'photos',name)));
  for (const split of ['dev','test']) {
    const gorseller=Object.fromEntries(Object.entries(result).filter(([,r])=>r.split===split));
    fs.writeFileSync(path.join(dir,split+'.json'),JSON.stringify({gorseller},null,2));
    console.log(split,Object.keys(gorseller).length);
  }
}
