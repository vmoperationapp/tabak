import fs from 'node:fs';

function errors(values) {
  const relative = values.filter(([truth])=>truth>0)
    .map(([truth,pred])=>100*Math.abs(pred-truth)/truth).sort((a,b)=>a-b);
  const mid = Math.floor(relative.length/2);
  return {n:values.length, mae:values.length ? values.reduce((s,[a,b])=>s+Math.abs(a-b),0)/values.length : null,
    percentN:relative.length, medianPercent:relative.length ? (relative[mid]+relative[relative.length-1-mid])/2 : null};
}

// Score full plates, including extra predictions and entirely missed meals.
// Counts are grouped by catalog ID, without borrowing pieces from a different food.
export function measure(truth, predictions) {
  const grams=[], calories=[], pieces=[];
  const files=Object.keys(truth);
  if (!files.length || Object.keys(predictions).some(f=>!Object.hasOwn(truth,f))) throw Error('Check test split');
  let missed=0, extraCounts=0;
  const sum=(items,k)=>items.reduce((n,item)=>n+item[k],0);
  for (const file of files) {
    const {yiyecekler:items,split}=truth[file];
    if (split!=='test'||!items.length) throw Error('Expected weighed test plates');
    const got=Object.hasOwn(predictions,file)?predictions[file]:[];
    if (!Array.isArray(got)||got.some(p=>!p.id||![p.g,p.kcal].every(v=>Number.isFinite(v)&&v>=0)||
      (p.pieces!=null&&(!Number.isSafeInteger(p.pieces)||p.pieces<1)))) throw Error('Invalid prediction '+file);
    if (!got.length) missed++;
    grams.push([sum(items,'g'),sum(got,'g')]);
    calories.push([sum(items,'kcal'),sum(got,'kcal')]);
    for(const id of new Set(items.map(p=>p.id))) {
      const targets=items.filter(p=>p.id===id);
      if(targets.some(p=>p.pieces==null)) continue;
      const matches=got.filter(p=>p.id===id);
      pieces.push([sum(targets,'pieces'),matches.reduce((s,p)=>s+(p.pieces??0),0)]);
    }
    extraCounts+=got.filter(p=>p.pieces!=null&&!items.some(t=>t.id===p.id)).length;
  }
  return {missed,grams:errors(grams),calories:errors(calories),
    pieces:{...errors(pieces),exact:pieces.filter(([a,b])=>a===b).length,extraCounts}};
}
if(import.meta.main){
  const read=name=>JSON.parse(fs.readFileSync('eval/imports/weighed/'+name+'.json','utf8'));
  console.log(JSON.stringify(measure(read('test').gorseller,read('predictions')),null,2));
}
