'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../scripts/abcde-core-v90.js');
const meta=(patch={})=>({category:'general',family:'cereal:rice',fvl:{value:0,min:0,max:0,estimated:false},categoryEstimated:false,ruleId:'test-evidence',...patch});
function record(label={},metadata=meta(),extra={}){
 const food={id:'one',masterId:'1',name:'Food',officialName:'Food',servingGrams:100,label:{kcal:100,energyKj:418.4,protein:3,fat:0,carbs:20,sugar:0,saturatedFat:0,fiber:0,salt:0,...label},...extra};
 return {id:'1',food,meta:metadata,values:C.safeValues(food)};
}
test('V90 zero remains a measured fact; missing values produce an interval and never a substituted zero',()=>{
 const a=record(),b=record({fiber:null}),before=JSON.stringify(b);
 assert.equal(C.classifyRecord(a).method,'calculated');
 const result=C.classifyRecord(b);assert.equal(result.grade,'A');assert.equal(result.method,'calculated-partial');assert.equal(result.score,null);assert.deepEqual(result.range,{grades:['A'],minimumScore:-5,maximumScore:0});assert.equal(b.food.label.fiber,null);assert.equal(JSON.stringify(b),before);
});
test('V90 absent category and absent nutrient evidence never receive a default letter',()=>{
 const unknown=record(Object.fromEntries(C.FIELDS.map(k=>[k,null])));
 assert.equal(C.classifyRecord(unknown).grade,null);assert.equal(C.classifyRecord(record({},meta({category:null}))).grade,null);
});
test('V90 a source conflict, quarantine, and numeric D cannot be repaired by donors',()=>{
 for(const p of [{status:'conflict_dispersion'},{quarantined:true},{grade:'D'},{status:'quarantined_audit'}]){
  let calls=0;const r=record({fiber:0},meta(),{labelProvenance:{fiber:p}});
  const result=C.classifyRecord(r,{estimate(){calls++;return {fiber:{value:0,min:0,max:0,donors:['2','3','4']}};}});
  assert.equal(result.status,'incoherent');assert.equal(result.grade,null);assert.equal(calls,0);assert.equal(result.reference.values.fiber,0);assert.deepEqual(result.reference.blocked,['fiber']);
 }
});
test('V90 source adapter matches app normalization, preserving missing, explicit zero and original units',()=>{
 const row={id:11,name:'Riso',name_en:'Rice, raw',category:'Cereals',sources:['it']};
 const detail={n:{energy_kcal:[350,'source','available',['it'],null,'','C'],fat_total:[0,'source','logical_zero',['it'],null,'','C'],sodium:[40,'source','available',['it'],null,'','C'],protein:[7,'source','available',['it'],null,'','D']},nd:{fiber:['trace_only','trace',['it']]}};
 const before=JSON.stringify(detail),food=C.sourceFood(row,detail,{runtime_version:'v',built_at:'date',numeric_values:10}),ref=C.reference(food),v=C.safeValues(food);
 assert.equal(food.masterVersion,'v|date|10');assert.equal(ref.values.salt,.1);assert.equal(ref.values.fat,0);assert.equal(ref.values.fiber,null);assert.equal(ref.values.energyKj,null);assert.equal(v.energyKj,350*4.184);assert.equal(v.protein,null);assert.deepEqual(ref.blocked,['protein']);assert.equal(JSON.stringify(detail),before);
});
test('V90 impossible sugar/fat facts stop classification without overwriting the source',()=>{
 for(const label of [{carbs:2,sugar:9},{fat:1,saturatedFat:10},{protein:-1},{energyKj:5000}]){
  const r=record(label),before=JSON.stringify(r.food);assert.equal(C.classifyRecord(r).grade,null);assert.equal(JSON.stringify(r.food),before);
 }
});
test('V90 estimated nutrients remain only in provenance, with actual donor IDs and sensitivity range',()=>{
 const r=record({saturatedFat:null,fat:5,kcal:200,energyKj:836.8}),before=JSON.stringify(r);
 const result=C.classifyRecord(r,{estimate(){return {saturatedFat:{value:1,min:.5,max:2,donors:['10','11','12'],ruleId:'median-analogues',reason:'Three comparable source foods.'}};}});
 assert.equal(result.method,'estimated');assert.ok(result.grade);assert.deepEqual(result.assumptions.find(a=>a.field==='saturatedFat').donors,['10','11','12']);assert.equal(result.reference.values.saturatedFat,null);assert.equal(JSON.stringify(r),before);
});
test('V90 unknown FVL is evaluated as an interval; no undocumented central percentage is chosen',()=>{
 const r=record({kcal:240,energyKj:1004,protein:0},meta({fvl:{value:null,min:0,max:100,estimated:true}}));
 const q=C.classifyRecord(r);assert.equal(q.grade,null);assert.ok(q.range.grades.length>1);assert.equal(q.assumptions.find(x=>x.field==='fvlPercent').value,null);
});
test('V90 exclusion is an explicit record and cannot enter classification or donor work',()=>{
 let called=false;const q=C.classifyRecord(record({},meta({excluded:'Formula per lattanti.'})),{estimate(){called=true;}});
 assert.equal(q.status,'excluded');assert.equal(q.grade,null);assert.equal(called,false);
});
test('V90 mass-based beverages require a density, while plain confirmed water has its own branch',()=>{
 const milk=record({kcal:64,energyKj:267.776,protein:3.4,fat:3.6,saturatedFat:2.3,sugar:4.8,carbs:4.8},meta({category:'beverage',sweeteners:{value:false,estimated:false}}));
 assert.equal(C.classifyRecord(milk).grade,null);assert.ok(C.classifyRecord(milk).missing.includes('basis'));
 milk.meta.density={value:1.03,min:1.02,max:1.04,estimated:true};assert.equal(C.classifyRecord(milk).method,'estimated');
 const water=record(Object.fromEntries(C.FIELDS.map(k=>[k,null])),meta({category:'beverage',water:true}));assert.equal(C.classifyRecord(water).grade,'A');
});
test('V90 density sensitivity contains all sampled scores including nutrient threshold crossings',()=>{
 const r=record({energyKj:148,protein:1.79,sugar:4.9,fat:2,saturatedFat:1.95,fiber:2.99,salt:.199},meta({category:'beverage',density:{value:1.03,min:1.01,max:1.05,estimated:true},sweeteners:{value:false}}));
 const range=C.scoreBounds(r);assert.ok(range);
 for(let i=0;i<=400;i++){const d=1.01+i*.0001;const q=C.calculate(r.meta,r.values,0,d,false);assert.ok(q.score>=range.minimumScore&&q.score<=range.maximumScore);assert.ok(range.grades.includes(q.grade));}
});
test('V90 protein-gate bounds include every sampled nutrient combination',()=>{
 const r=record({energyKj:3350,saturatedFat:null,protein:null,fiber:0},meta());
 const estimates={saturatedFat:{value:1,min:0,max:2},protein:{value:15,min:0,max:30}};const bound=C.scoreBounds(r,estimates);assert.ok(bound);
 for(const saturatedFat of [0,.5,1,1.01,2])for(const protein of [0,3,10,15,30]){const v={...r.values,saturatedFat,protein};const q=C.calculate(r.meta,v,0,1,false);assert.ok(q.score>=bound.minimumScore&&q.score<=bound.maximumScore);}
});
test('V90 unsafe or invented donor output cannot replace a known fact',()=>{
 const r=record({saturatedFat:null,fat:5});const q=C.classifyRecord(r,{estimate(){return {saturatedFat:{value:1,min:0,max:2,donors:['2']},salt:{value:20,min:20,max:20,donors:['2','3','4']}};}});
 assert.equal(q.assumptions.some(a=>a.field==='salt'),false);assert.equal(q.assumptions.some(a=>a.field==='saturatedFat'),false);assert.equal(r.food.label.salt,0);
});
test('V90 a salt conflict is retained even when the app can display a numeric sodium conversion',()=>{
 const food=C.sourceFood({id:1,name:'Rice, raw',name_en:'Rice, raw',sources:['it']},{n:{sodium:[400,'source','available',['it'],null,'','C']},nd:{salt:['conflict_dispersion','source disagreement',['it']]}},{runtime_version:'v',built_at:'date',numeric_values:1});
 assert.equal(C.reference(food).values.salt,1);assert.deepEqual(C.reference(food).blocked,['salt']);assert.equal(C.safeValues(food).salt,null);assert.equal(C.classifyRecord({food,meta:meta(),values:C.safeValues(food)}).status,'incoherent');
});
test('V90 a negative original input cannot disappear into a seemingly valid bounded calculation',()=>{
 const r=record({fiber:-1});assert.equal(C.classifyRecord(r).status,'incoherent');assert.equal(C.classifyRecord(r).grade,null);
});
test('V90 logical fibre absence is a separate explicit estimate for a qualified plain animal food only',()=>{
 const r=record({fiber:null},meta({logicalZeroFields:['fiber']})),q=C.classifyRecord(r);assert.equal(q.method,'estimated');assert.equal(q.assumptions.find(a=>a.field==='fiber').value,0);assert.equal(r.food.label.fiber,null);
 const trace=record({fiber:null},meta({logicalZeroFields:['fiber']}),{labelProvenance:{fiber:{status:'trace_only'}}});assert.equal(C.classifyRecord(trace).assumptions.some(a=>a.field==='fiber'),false);
 const generic=record({fiber:null});assert.equal(C.classifyRecord(generic).method,'calculated-partial');assert.equal(C.classifyRecord(generic).assumptions.length,0);
});
test('V90 gross energy contradictions in actual source records are blocked without rewriting facts',()=>{
 for(const label of [{kcal:149,energyKj:619,fat:32.6,saturatedFat:11.4},{kcal:212,energyKj:1703.72,fat:42.276,saturatedFat:8.5199}]){const r=record(label),before=JSON.stringify(r.food);assert.equal(C.classifyRecord(r).status,'incoherent');assert.equal(JSON.stringify(r.food),before);}
});
