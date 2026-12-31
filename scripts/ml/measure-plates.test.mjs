import {test} from 'node:test';
import assert from 'node:assert/strict';
import {measure} from './measure-plates.mjs';
const item={id:'sushi',g:280,kcal:420,pieces:14};
const truth={a:{split:'test',yiyecekler:[item]}};
test('14 vs 6 and unrelated extra pieces',()=>{
 const m=measure(truth,{a:[{...item,pieces:6},{id:'other',g:14,kcal:21,pieces:8}]});
 assert.equal(m.pieces.mae,8); assert.equal(m.pieces.exact,0); assert.equal(m.pieces.extraCounts,1);
 assert.equal(m.grams.medianPercent,5); assert.equal(m.calories.mae,21);
});
test('missed plates stay in denominator and zero energy stays finite',()=>{
 const m=measure({...truth,b:{split:'test',yiyecekler:[{...item,kcal:0}]}},{a:[item]});
 assert.equal(m.missed,1);assert.equal(m.grams.medianPercent,50);assert.equal(m.calories.percentN,1);
 assert.equal(m.pieces.exact,1);assert.equal(m.pieces.n,2);
});
test('reject wrong split, unknown files and malformed predictions',()=>{
 assert.throws(()=>measure(truth,{b:[]}));
 assert.throws(()=>measure({a:{...truth.a,split:'dev'}},{}));
 assert.throws(()=>measure(truth,{a:[{...item,g:null}]}));
});
