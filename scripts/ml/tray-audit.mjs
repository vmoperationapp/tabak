// Local-only evaluation. From the project root run node scripts/ml/tray-audit.mjs hard <folder>
// Results are written under .vitest, never to the release bundle.
// --splitter <file> measures another splitter (its own cache); --score reuses cached crops; --labels <file> scores the same crops with another label file, --list prints each miss.
// named: foods named without asking; shown: named or among the choices; namedWrong: names written for nothing on the plate.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { basename, join } from 'node:path';
import { Embedder, openSession, loadRGBA, PREP } from './head-lib.mjs';
import { toSiglipCHW } from '../../src/lib/resize.ts';
import { pickParts, nameParts, openChoices } from '../../src/lib/visionParts.ts';
import { decodeLabels, labelScores } from '../../src/lib/visionScore.ts';
import { isolateFood } from '../../src/lib/visionCrop.ts';
import { twinsOf } from '../../src/data/visionTwins.ts';
import { scoreOne } from '../../dev/ai-lab/score.ts';

const [set, dir] = process.argv.slice(2);
const flag = process.argv.includes('--score') ? '--score' : '';
const labelFile = process.argv.includes('--labels') ? process.argv[process.argv.indexOf('--labels') + 1] : 'public/models/tabak-labels-5.json';
const splitter = process.argv.includes('--splitter') ? process.argv[process.argv.indexOf('--splitter') + 1] : 'public/models/tabak-ayir-2.onnx';
const pack = v => Buffer.from(Float32Array.from(v).buffer).toString('base64');
const packMask = m => { const b = Buffer.alloc(Math.ceil(m.length / 8)); m.forEach((v, i) => { if (v > 0.5) b[i >> 3] |= 1 << (i & 7); }); return b.toString('base64'); };
const unpackMask = s => { const b = Buffer.from(s, 'base64'); return Float32Array.from({length: b.length * 8}, (_, i) => b[i >> 3] >> (i & 7) & 1); };
const unpack = s => new Float32Array(new Uint8Array(Buffer.from(s, 'base64')).buffer);
if (!['dev','blind','hard','fresh','sofra','sofra2','sofra3'].includes(set) || !dir) throw Error('Expected dev|blind|hard|fresh|sofra|sofra2|sofra3 and input folder');
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const truth = read('scripts/ml/plate' + (set === 'dev' ? '' : '-' + set) + '-set.json').gorseller;
// Photos whose twin was used in training say nothing about new photos
for (const f of Object.keys(truth)) if (truth[f].egitimde_esi_var) delete truth[f];
const files = fs.readdirSync(dir).filter(f => Object.hasOwn(truth, f)).sort();
if (!files.length) throw Error('No annotated files');
fs.mkdirSync('.vitest/tray', {recursive:true});
const cache = '.vitest/tray/' + set + '-' + basename(splitter, '.onnx') + '-cache.json';
const rows = flag === '--score' ? read(cache).filter(r => files.includes(r.file)) : [];
// Reading the photos is slow: six processes share them, each keeps its own part until all are done
const SHARE = 6;
const part = process.env.TRAY_PART;
if (flag !== '--score' && !part) {
  await Promise.all(Array.from({length:SHARE}, (_, i) => new Promise((ok, fail) =>
    spawn(process.execPath, [...process.execArgv, ...process.argv.slice(1)], {stdio:'inherit', env:{...process.env, TRAY_PART:String(i)}})
      .on('exit', code => code ? fail(Error('Part ' + i + ' failed')) : ok()))));
  for (let i = 0; i < SHARE; i++) { rows.push(...read(cache + '.' + i)); fs.rmSync(cache + '.' + i); }
  rows.sort((a, b) => a.file < b.file ? -1 : 1);
  fs.writeFileSync(cache, JSON.stringify(rows));
}
if (part) {
  // pickParts drops the names added after the splitter was exported (they are last in the file)
  const splitterIds = decodeLabels(read(labelFile)).map(l=>l.id);
  const e = await Embedder.open();
  const s = await openSession(splitter);
  for (const file of files.filter((_, i) => i % SHARE === Number(part))) {
    const img = await loadRGBA(join(dir, file));
    const out = await e.session.run({ pixel_values: new e.ort.Tensor('float32', toSiglipCHW(PREP.aa(img),224), [1,3,224,224]) });
    const {obj,mask,prob} = await s.session.run({tokens:new e.ort.Tensor('float32',out.last_hidden_state.data,[196,768])});
    const masks = [], probs = [];
    const parts = pickParts({obj:obj.data,mask:mask.data,prob:prob.data},splitterIds,masks,probs);
    const row = {file, parts:[], whole:pack(out.pooler_output.data)};
    for (const [i, part] of parts.entries()) {
      const crop = isolateFood(img.data,img.width,img.height,masks,i);
      row.parts.push({part:{...part,outline:undefined},emb:pack(await e.embed(crop)),prob:pack(probs[i]),mask:packMask(masks[i])});
    }
    rows.push(row);
  }
  fs.writeFileSync(cache + '.' + part, JSON.stringify(rows));
  process.exit(0);
}
if (rows.length !== files.length || new Set(rows.map(r=>r.file)).size !== files.length ||
    rows.some(r=>!files.includes(r.file))) throw Error('Incomplete or stale cache');
if (rows.some(r=>r.parts.some(p=>!p.prob))) throw Error('Cache has no splitter probabilities; run without --score');
const scoring = decodeLabels(read(labelFile));
// --old: without the two rules of 2 January 2027 (a topping inside a dish is not asked, pork only as the likeliest name)
const old = process.argv.includes('--old');
if (!old && rows.some(r=>r.parts.some(p=>!p.mask))) throw Error('Cache has no masks; run without --score');
const usda = read('src/data/usda.json');
const porky = new Set((Array.isArray(usda) ? usda : usda.foods ?? Object.values(usda)).filter(f=>f.pork).map(f=>f.id));
const pork = old ? undefined : id => porky.has(id);
const kin = ids => new Set(ids.flatMap(id=>[id,...twinsOf(id)]));
for (const mode of ['regions','crops']) {
  let hit=0, want=0, extra=0, guessed=0, duplicate=0, fallback=0, named=0, shown=0, namedWrong=0, questions=0;
  for (const row of rows) {
    const t = truth[row.file];
    const parts = mode==='regions' ? row.parts.map(r=>r.part) :
      row.parts.length < 2 ? row.parts.map(r=>r.part) :
      nameParts(row.parts.map(r=>r.part),row.parts.map(r=>unpack(r.prob)),row.parts.map(r=>labelScores(unpack(r.emb),scoring)),scoring.map(l=>l.id),old ? undefined : row.parts.map(r=>unpackMask(r.mask)));
    // Evaluate region labels alone, including single detections. No whole-image guesses.
    if (parts.length < 2) fallback++;
    const ids = parts.map(p=>p.choices ? openChoices(p,parts,pork)[0] : p.id).filter(Boolean);
    const score = scoreOne({ set, foods:t.yiyecekler.map(f=>({ids:[f.id,...(f.kabul??[])],re:'(?!)'})), ok:t.belirsiz },
      ids.map(id=>({id,name:'',g:0,kcal:0})));
    hit+=score.hit; want+=score.want; extra+=score.wrong; guessed+=ids.length;
    duplicate+=ids.length-new Set(ids).size;
    const foods = t.yiyecekler.map(f=>kin([f.id,...(f.kabul??[])])), fine = new Set([...foods.flatMap(s=>[...s]),...kin(t.belirsiz??[])]);
    const sure = parts.filter(p=>!p.choices).map(p=>p.id), asked = parts.filter(p=>p.choices).flatMap(p=>openChoices(p,parts,pork));
    named+=foods.filter(s=>sure.some(id=>s.has(id))).length; shown+=foods.filter(s=>[...sure,...asked].some(id=>s.has(id))).length;
    namedWrong+=sure.filter(id=>!fine.has(id)).length; questions+=parts.length-sure.length;
    if (mode==='crops' && process.argv.includes('--list')) console.log(row.file, 'truth:', t.yiyecekler.map(f=>f.id).join(','), '| shown:', ids.join(','), `| ${score.hit}/${score.want}`);
  }
  console.log({set,mode,files:files.length,missing:Object.keys(truth).length-files.length,
    hit,want,guessed,extra,duplicate,fallback,named,shown,namedWrong,questions});
}
