'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createEstimator,validateHeldOut,preparation}=require('../scripts/abcde-estimates-v90');
const make=(id,value,extra={})=>({id,food:{officialName:'Apple, raw',servingGrams:100,labelProvenance:{}},meta:{category:'general',family:'fruit:apple'},values:{kcal:52,protein:.3,fat:.2,carbs:12,sugar:10,saturatedFat:.03,fiber:value,salt:.01},...extra});
const donors=()=>[make(1,2),make(2,2.5),make(3,3),make(4,2.3)];
const target=()=>make(50,null);
const freeze=x=>{Object.freeze(x);for(const v of Object.values(x))if(v&&typeof v==='object'&&!Object.isFrozen(v))freeze(v);return x;};

test('V90 estimates missing inputs from original neighbors without mutating foods or assigning grades',()=>{
 const records=freeze(donors()), food=freeze(target()), before=JSON.stringify([records,food]);
 const out=createEstimator(records).estimate(food,['fiber']).fiber;
 assert.equal(out.value,2.4);assert.equal(out.min,2);assert.equal(out.max,3);assert.deepEqual(out.donors,[1,2,3,4]);
 assert.ok(out.sharedPredictors>=3);assert.match(out.reason,/non intervallo di confidenza/);assert.equal(out.grade,undefined);assert.equal(JSON.stringify([records,food]),before);
});
test('V90 missing values remain absent with too few donors, duplicates or insufficient original predictors',()=>{
 assert.deepEqual(createEstimator(donors().slice(0,2)).estimate(target(),['fiber']),{});
 assert.deepEqual(createEstimator([make(1,2),make(1,3),make(2,4)]).estimate(target(),['fiber']),{});
 const sparse={...target(),values:{kcal:52,carbs:12,fiber:null}};
 assert.deepEqual(createEstimator(donors()).estimate(sparse,['fiber']),{});
});
test('V90 donors exclude self, estimated data, quarantine, grade D and unverified broad families',()=>{
 const self=make(50,8), bad=make(1,9);bad.food.labelProvenance.fiber={status:'quarantined_audit'};
 const estimated=make(2,7);estimated.food.labelProvenance.sugar={estimated:true};
 const gradeD=make(3,6);gradeD.food.labelProvenance.salt={grade:'D'};
 assert.deepEqual(createEstimator([self,bad,estimated,gradeD]).estimate(target(),['fiber']),{});
 for(const family of ['general','source:fruit','composite:apple-pie','cheese:generic','fruit:unknown']){
  const a=donors().map(x=>({...x,meta:{...x.meta,family}})), b={...target(),meta:{category:'general',family}};
  assert.deepEqual(createEstimator(a).estimate(b,['fiber']),{});
 }
});
test('V90 protected target fields and original zero cannot be overwritten by an estimate',()=>{
 const estimator=createEstimator(donors());
 for(const status of ['quarantined_audit','conflict_dispersion','present_unknown','trace_only']){
  const t=target();t.food.labelProvenance.fiber={status};assert.deepEqual(estimator.estimate(t,['fiber']),{});
 }
 const zero=make(50,0);assert.deepEqual(estimator.estimate(zero,['fiber']),{});
 assert.deepEqual(estimator.estimate({...target(),blockedFields:['fiber']},['fiber']),{});
 assert.deepEqual(estimator.estimate(target(),['energyKj','kcal','grade']),{});
});
test('V90 raw, cooked, fried, dried, powder and concentrated foods remain distinct donor pools',()=>{
 for(const name of ['Apple, cooked','Apple, fried','Apple, dried','Apple powder','Apple concentrate','Apple juice']){
  const list=donors().map(x=>({...x,food:{...x.food,officialName:name}}));
  assert.deepEqual(createEstimator(list).estimate(target(),['fiber']),{},name);
 }
 assert.equal(preparation({food:{name:'Rice, uncooked'}}).heat,'raw');
 assert.equal(preparation({food:{name:'Rice, cooked'}}).heat,'cooked');
 assert.equal(preparation({food:{name:'Pasta cotta al vapore'}}).heat,'cooked');
 assert.equal(preparation({food:{name:'Milk, whole, powder'},meta:{category:'beverage'}}).form,'powder');
});
test('V90 explicit incompatible salt, sweetness, milk fat and lactose qualifiers cannot borrow values',()=>{
 for(const [a,b] of [['Apple, raw, unsweetened','Apple, raw, sweetened'],['Apple, raw, unsalted','Apple, raw, salted'],['Milk, skimmed','Milk, whole'],['Milk, lactose-free','Milk']]){
  const list=donors().map(x=>({...x,food:{...x.food,officialName:a}})), t=target();t.food.officialName=b;
  assert.deepEqual(createEstimator(list).estimate(t,['fiber']),{},a+' / '+b);
 }
});
test('V90 family and algorithm categories prevent unrelated foods from becoming donors',()=>{
 for(const meta of [{category:'general',family:'fruit:pear'},{category:'beverage',family:'fruit:apple'}]){
  assert.deepEqual(createEstimator(donors().map(x=>({...x,meta}))).estimate(target(),['fiber']),{});
 }
 const distant=donors().map(x=>({...x,values:{...x.values,kcal:450,carbs:80,fat:15,protein:12}}));
 assert.deepEqual(createEstimator(distant).estimate(target(),['fiber']),{});
});
test('V90 estimates preserve edible part, whole-grain identity, milk species and relevant added salt',()=>{
 for(const [name,other,field,family] of [
  ['Apple, raw, peeled','Apple, raw, with skin','fiber','fruit:apple'],
  ['Wholemeal wheat flour','White wheat flour','fiber','cereal:wheat'],
  ['Beef liver, raw','Beef, raw','protein','meat:beef'],
  ['Milk, goat','Milk, cow','saturatedFat','dairy:milk'],
  ['Apple, raw, unsalted','Apple, raw','salt','fruit:apple']
 ]){
  const list=donors().map(x=>({...x,food:{...x.food,officialName:name},meta:{category:'general',family}})), t=target();t.food.officialName=other;t.meta.family=family;t.values[field]=null;
  assert.deepEqual(createEstimator(list).estimate(t,[field]),{},name+' / '+other);
 }
});
test('V90 at most seven nearest donors contribute and selection is independent of source iteration order',()=>{
 const list=Array.from({length:20},(_,i)=>make(i+1,2+i*.05)), a=createEstimator(list).estimate(target(),['fiber']), b=createEstimator([...list].reverse()).estimate(target(),['fiber']);
 assert.deepEqual(a,b);assert.equal(a.fiber.donors.length,7);assert.deepEqual(a.fiber.donors,[1,2,3,4,5,6,7]);
});
test('V90 sugar and saturated-fat estimates never exceed known original carbohydrates and total fat',()=>{
 const list=donors().map(x=>({...x,values:{...x.values,sugar:13,saturatedFat:.4}}));
 const t=target();t.values.sugar=null;t.values.saturatedFat=null;
 const out=createEstimator(list).estimate(t,['sugar','saturatedFat']);
 assert.equal(out.sugar,undefined);assert.equal(out.saturatedFat,undefined);assert.equal(t.values.carbs,12);assert.equal(t.values.fat,.2);
});
test('V90 sparse zero profiles, heterogeneous neighbors and unknown estimates cannot manufacture support',()=>{
 const zeros=donors().map(x=>({...x,values:{kcal:0,protein:0,fat:0,carbs:0,fiber:2}}));
 assert.deepEqual(createEstimator(zeros).estimate({...target(),values:{kcal:0,protein:0,fat:0,carbs:0,fiber:null}},['fiber']),{});
 assert.deepEqual(createEstimator([make(1,0),make(2,1),make(3,50)]).estimate(target(),['fiber']),{});
});
test('V90 a held-out target is absent from its predictors and donors; internal validation reports real availability',()=>{
 const list=[make(1,2),make(2,2),make(3,2),make(4,50)];
 const held={...list[3],values:{...list[3].values,fiber:null}};
 assert.equal(createEstimator(list).estimate(held,['fiber']).fiber.value,2);
 const report=validateHeldOut(donors(),{fields:['fiber'],maxRecords:4,gradeForRecord:r=>r.values.fiber>=2?'A':'B'});
 assert.equal(report.recordsSelected,4);assert.equal(report.fields.fiber.eligible,4);assert.equal(report.fields.fiber.available,4);assert.equal(report.fields.fiber.gradeCompared,4);assert.equal(report.fields.fiber.gradeAgreement,1);assert.match(report.scope,/non validazione esterna/);
});
