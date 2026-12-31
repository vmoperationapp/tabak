import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validatePlates} from './weighed.mjs';
const food={id:'pirinc-pilavi', tare:210,gross:370,kcal100:150,source:'synthetic'};
const record={photo:'a.jpg',split:'test',foods:[food]};
const read=()=>Buffer.from('fixture');
test('net and energy',()=>assert.deepEqual(validatePlates([record],read)['a.jpg'].yiyecekler[0],
  {id:food.id,g:160,kcal:240,pieces:undefined,source:'synthetic'}));
test('duplicates cannot leak across splits',()=>assert.throws(()=>validatePlates([record,{...record,split:'dev',photo:'b.jpg'}],read)));
test('invalid measurements',()=>{
 for (const bad of [{gross:100},{gross:210},{pieces:2.5},{tare:-1},{source:''},{kcal100:null},{id:'unknown'}])
  assert.throws(()=>validatePlates([{...record,foods:[{...food,...bad}]}],read));
});
