'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../scripts/abcde-core-v90.js'),I=require('../scripts/abcde-inference-v91.js');
function record(label={},metadata={}){
 const food={id:'1',officialName:'Reference food',servingGrams:100,label:{kcal:240.44,energyKj:1006,protein:0,fat:0,carbs:20,sugar:0,saturatedFat:0,fiber:0,salt:0,...label}};
 return {id:'1',food,values:C.safeValues(food),meta:{category:'general',categoryEstimated:false,ruleId:'test-evidence',fvl:{value:0,min:0,max:0,estimated:false},...metadata}};
}
const bound=(value,min,max,ruleId='test-constraint',source='https://www.fao.org/test')=>({value,min,max,ruleId,reason:'Declared test evidence.',source});

test('V91 an FVL point band is usable without inventing an ingredient percentage',()=>{
 const r=record({}, {fvl:{value:null,min:0,max:40,estimated:true}}),before=JSON.stringify(r),q=C.classifyRecord(r);
 assert.equal(C.fvlForPoints(r.meta),0);assert.equal(q.grade,'C');assert.equal(q.method,'estimated');assert.equal(q.assumptions.find(a=>a.field==='fvlPercent').value,null);
 assert.equal(JSON.stringify(r),before);
 const cross=record({}, {fvl:{value:null,min:0,max:40.01,estimated:true}}),z=C.classifyRecord(cross);
 assert.equal(C.fvlForPoints(cross.meta),null);assert.equal(z.grade,null);assert.deepEqual(z.range.grades,['B','C']);
});

test('V91 bounds-only inference can establish a letter but cannot become a nutrient point',()=>{
 const r=record({fiber:null});r.inference={estimates:{fiber:bound(null,0,1)}};
 const q=C.classifyRecord(r);assert.equal(q.grade,'C');assert.equal(q.score,null);assert.equal(q.method,'estimated');
 assert.equal(q.reference.values.fiber,null);assert.equal(q.assumptions.find(a=>a.field==='fiber').value,null);assert.ok(q.unresolved.includes('fiber'));
});

test('V91 a documented original fat interval propagates to unknown saturated fat and score bounds',()=>{
 const r=record({kcal:18,energyKj:75.3,fat:2,saturatedFat:null,carbs:0},{category:'fats-nuts-seeds'});
 r.inputRanges={fat:bound(2,0,10)};
 const ranges=C.intervals(r),q=C.scoreBounds(r);
 assert.equal(ranges.saturatedFat.max,10);assert.ok(q.grades.includes('D'));
 for(const fat of [0,2,5,10])for(const saturatedFat of [0,1,2,5,10])if(saturatedFat<=fat){
  const observed=C.calculate(r.meta,{...r.values,fat,saturatedFat},0,1,false);
  assert.ok(observed.score>=q.minimumScore&&observed.score<=q.maximumScore);
 }
});

test('V91 physically impossible fat and saturate intervals cannot yield a stable letter',()=>{
 const r=record({kcal:100,energyKj:418.4,fat:null,saturatedFat:8,carbs:0},{category:'fats-nuts-seeds'});
 r.inference={estimates:{fat:bound(null,0,3)}};
 assert.equal(C.scoreBounds(r,r.inference.estimates),null);assert.equal(C.classifyRecord(r).grade,null);
});

test('V91 category scenarios require concordant letters and retain evidence from every branch',()=>{
 const r=record({kcal:100,energyKj:418.4,protein:30,sugar:null,carbs:30},{category:null,categoryCandidates:['general','red-meat']});
 const donor={estimate(row){return {sugar:{...bound(1,0,8,'donor-'+row.meta.category),donors:row.meta.category==='general'?['2','3','4']:['5','6','7']}};}};
 const q=C.classifyRecord(r,donor);assert.equal(q.grade,'A');assert.equal(q.category,null);assert.equal(q.score,null);assert.equal(q.method,'estimated');
 assert.deepEqual(q.assumptions.filter(a=>a.field==='sugar').flatMap(a=>a.donors),['2','3','4','5','6','7']);
 const conflict=record({kcal:240.44,energyKj:1006,protein:30},{category:null,categoryCandidates:['general','red-meat']});
 assert.equal(C.classifyRecord(conflict).grade,null);
});

test('V91 unknown categories expose all missing inputs and cannot hide quarantined facts',()=>{
 const r=record({fiber:null,protein:null,kcal:null,energyKj:null},{category:null,fvl:{value:null,min:0,max:100}});
 const q=C.classifyRecord(r);for(const key of ['category','fiber','protein','energyKj','fvlPercent'])assert.ok(q.missing.includes(key));
 r.food.labelProvenance={protein:{status:'conflict_dispersion'}};r.values=C.safeValues(r.food);
 assert.equal(C.classifyRecord(r).status,'incoherent');
});

test('V91 original N/D energy remains unknown while a conversion can contribute separate bounds',()=>{
 const r=record({energyKj:null});r.food.labelProvenance={energyKj:{status:'present_unknown'}};r.values=C.safeValues(r.food);
 assert.equal(r.values.energyKj,null);r.inference=I.infer(r);const q=C.classifyRecord(r),a=q.assumptions.find(a=>a.field==='energyKj');
 assert.equal(a.value,null);assert.equal(a.originalStatus,'present_unknown');assert.equal(a.originalRemainsUnknown,true);assert.equal(q.reference.values.energyKj,null);
});

test('V91 merging constraints and donors retains both sources without clamping an incompatible point',()=>{
 const r=record({fiber:null});r.inference={estimates:{fiber:bound(null,2,100,'mass-rule','https://www.fao.org/mass')}};
 const q=C.classifyRecord(r,{estimate(){return {fiber:{...bound(3,0,4,'donor-rule','https://www.fao.org/donors'),donors:['2','3','4']}};}}),a=q.assumptions.find(a=>a.field==='fiber');
 assert.deepEqual(a.range,[2,4]);assert.equal(a.value,3);assert.deepEqual(a.contributions.map(e=>e.source),['https://www.fao.org/mass','https://www.fao.org/donors']);
 const z=C.classifyRecord(r,{estimate(){return {fiber:{...bound(1,0,4,'donor-rule'),donors:['2','3','4']}};}}).assumptions.find(a=>a.field==='fiber');
 assert.equal(z.value,null);assert.deepEqual(z.range,[2,4]);
});

test('V91 invalid metadata and original mass incoherence cannot acquire point grades',()=>{
 for(const meta of [{fvl:{value:100,min:0,max:40}}, {category:'beverage',density:{value:2,min:1,max:1.1},sweeteners:{value:false}}])assert.equal(C.classifyRecord(record({},meta)).grade,null);
 const r=record();r.inference={diagnostics:[{code:'source-proximate-mass-incoherent',minimumKnownMass:106,source:'https://www.fao.org/'}]};
 assert.equal(C.classifyRecord(r).status,'incoherent');assert.equal(C.classifyRecord(r).diagnostics[0].minimumKnownMass,106);assert.equal(r.food.label.protein,0);
});

test('V91 structural fibre absence cannot erase a positive original fibre fraction or a trace declaration',()=>{
 const r=record({fiber:null},{logicalZeroFields:['fiber']});r.detail={n:{fiber_soluble:[.2]}};
 assert.equal(C.classifyRecord(r).assumptions.some(a=>a.field==='fiber'),false);
 r.detail={n:{}};r.food.labelProvenance={fiber:{status:'trace_only'}};
 assert.equal(C.classifyRecord(r).assumptions.some(a=>a.field==='fiber'),false);
});
