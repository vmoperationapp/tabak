// Local-only evaluation. From the project root run node scripts/ml/tray-audit.mjs hard <folder>
// Results are written under .vitest, never to the release bundle.
// --score reuses cached crops; --labels <file> scores the same crops with another label file, --list prints each miss.
import fs from 'node:fs';
import { join } from 'node:path';
import { Embedder, openSession, loadRGBA, PREP } from './head-lib.mjs';
import { toSiglipCHW } from '../../src/lib/resize.ts';
import { pickParts, refinePart, contextualParts, openChoices } from '../../src/lib/visionParts.ts';
import { decodeLabels, rankLabels } from '../../src/lib/visionScore.ts';
import { isolateFood } from '../../src/lib/visionCrop.ts';
import { CATALOG_BY_ID } from '../../src/data/catalog.ts';
import { scoreOne } from '../../dev/ai-lab/score.ts';

const [set, dir] = process.argv.slice(2);
const flag = process.argv.includes('--score') ? '--score' : '';
const labelFile = process.argv.includes('--labels') ? process.argv[process.argv.indexOf('--labels') + 1] : 'public/models/tabak-labels-3.json';
const pack = v => Buffer.from(Float32Array.from(v).buffer).toString('base64');
const unpack = s => new Float32Array(new Uint8Array(Buffer.from(s, 'base64')).buffer);
if (!['dev','blind','hard','fresh'].includes(set) || !dir) throw Error('Expected dev|blind|hard|fresh and input folder');
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const truth = read('scripts/ml/plate' + (set === 'dev' ? '' : '-' + set) + '-set.json').gorseller;
const files = fs.readdirSync(dir).filter(f => Object.hasOwn(truth, f)).sort();
if (!files.length) throw Error('No annotated files');
fs.mkdirSync('.vitest/tray', {recursive:true});
const cache = '.vitest/tray/' + set + '-cache.json';
const rows = flag === '--score' ? read(cache) : [];
if (flag !== '--score') {
  // The splitter predicts the 272 names it was exported with, whatever label file is scored later
  const splitterIds = decodeLabels(read('public/models/tabak-labels-3.json')).map(l=>l.id);
  const e = await Embedder.open();
  const s = await openSession('public/models/tabak-ayir-1.onnx');
  for (const file of files) {
    const img = await loadRGBA(join(dir, file));
    const out = await e.session.run({ pixel_values: new e.ort.Tensor('float32', toSiglipCHW(PREP.aa(img),224), [1,3,224,224]) });
    const {obj,mask,prob} = await s.session.run({tokens:new e.ort.Tensor('float32',out.last_hidden_state.data,[196,768])});
    const masks = [];
    const parts = pickParts({obj:obj.data,mask:mask.data,prob:prob.data},splitterIds,masks);
    const row = {file, parts:[], whole:pack(out.pooler_output.data)};
    for (const [i, part] of parts.entries()) {
      const crop = isolateFood(img.data,img.width,img.height,masks,i);
      row.parts.push({part:{...part,outline:undefined},emb:pack(await e.embed(crop))});
    }
    rows.push(row);
    fs.writeFileSync(cache, JSON.stringify(rows));
  }
}
if (rows.length !== files.length || new Set(rows.map(r=>r.file)).size !== files.length ||
    rows.some(r=>!files.includes(r.file))) throw Error('Incomplete or stale cache');
const scoring = decodeLabels(read(labelFile));
for (const row of rows) for (const r of row.parts) r.scores = rankLabels(unpack(r.emb),scoring,6,.04,.07);
for (const mode of ['regions','crops']) {
  let hit=0, want=0, extra=0, guessed=0, duplicate=0, fallback=0;
  for (const row of rows) {
    const t = truth[row.file];
    const parts = mode==='regions' ? row.parts.map(r=>r.part) :
      contextualParts(row.parts.map(r=>refinePart(r.part,r.scores.slice(0,2))),CATALOG_BY_ID);
    // Evaluate region labels alone, including single detections. No whole-image guesses.
    if (parts.length < 2) fallback++;
    const ids = parts.map(p=>p.choices ? openChoices(p,parts)[0] : p.id).filter(Boolean);
    const score = scoreOne({ set, foods:t.yiyecekler.map(f=>({ids:[f.id,...(f.kabul??[])],re:'(?!)'})), ok:t.belirsiz },
      ids.map(id=>({id,name:'',g:0,kcal:0})));
    hit+=score.hit; want+=score.want; extra+=score.wrong; guessed+=ids.length;
    duplicate+=ids.length-new Set(ids).size;
    if (mode==='crops' && process.argv.includes('--list')) console.log(row.file, 'truth:', t.yiyecekler.map(f=>f.id).join(','), '| shown:', ids.join(','), `| ${score.hit}/${score.want}`);
  }
  console.log({set,mode,files:files.length,missing:Object.keys(truth).length-files.length,
    hit,want,guessed,extra,duplicate,fallback});
}
