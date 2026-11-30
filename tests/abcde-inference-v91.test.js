'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const I=require('../scripts/abcde-inference-v91.js');
const RAW={kcal:'energy_kcal',energyKj:'energy_kj',protein:'protein',fat:'fat_total',carbs:'carbohydrate_available',sugar:'sugars_total',saturatedFat:'fat_saturated',fiber:'fiber',salt:'salt'};
const fields=Object.keys(RAW);
const value=(v,source='de',status='available')=>[v,'low',status,[source],null,null,'C'];
function record(numbers={},options={}){
 const source=options.source||'de',values=Object.fromEntries(fields.map(k=>[k,numbers[k]??null])),n={},label={},labelProvenance={};
 for(const [key,v]of Object.entries(numbers)){const id=RAW[key]||key;n[id]=value(v,source);if(fields.includes(key)){label[key]=v;labelProvenance[key]={canonicalId:id,status:'available',sources:[source],grade:'C'};}}
 return {id:'test',values,sources:[source],meta:{category:'general'},food:{officialName:options.name||'Food',label,labelProvenance},detail:{n,nd:{}}};
}

test('V91 mathematics preserves original values and treats empty or malformed input as no evidence',()=>{
 assert.deepEqual(I.infer(null),{estimates:{},inputRanges:{},diagnostics:[]});
 assert.deepEqual(I.infer({}),{estimates:{},inputRanges:{},diagnostics:[]});
 const r=record({kcal:100,protein:5,fat:2,carbs:12,water:79},{source:'ca'}),before=JSON.stringify(r);I.infer(r);assert.equal(JSON.stringify(r),before);
});

test('V91 unit conversion retains a rounding interval and does not overwrite an existing energy value',()=>{
 const r=record({energyKj:418.4},{source:'ca'}),out=I.infer(r);
 assert.ok(Math.abs(out.estimates.kcal.value-100)<1e-10);assert.ok(out.estimates.kcal.min<100&&out.estimates.kcal.max>100);
 const r2=record({energyKj:418.4,kcal:99},{source:'ca'});assert.equal(I.infer(r2).estimates.kcal,undefined);
});

test('V91 physical fractions preserve documented zero but distinguish an ordinary rounded zero',()=>{
 const r=record({fat:0,carbs:0},{source:'ca'}),out=I.infer(r);
 assert.equal(out.estimates.saturatedFat.value,null);assert.equal(out.estimates.saturatedFat.max,.05);assert.equal(out.estimates.sugar.max,.05);
 for(const field of ['fat_total','carbohydrate_available'])r.detail.n[field][2]='logical_zero';
 const exact=I.infer(r);assert.equal(exact.estimates.saturatedFat.value,0);assert.equal(exact.estimates.saturatedFat.max,0);assert.equal(exact.estimates.sugar.value,0);
});

test('V91 ordinary fat and carbohydrate totals never become the same amount of saturates or sugars',()=>{
 const out=I.infer(record({fat:3,carbs:14},{source:'ca'}));
 assert.equal(out.estimates.saturatedFat.value,null);assert.equal(out.estimates.saturatedFat.max,3.05);
 assert.equal(out.estimates.sugar.value,null);assert.equal(out.estimates.sugar.max,14.05);
});

test('V91 source traces and explicit unknowns retain their declaration and receive bounds only',()=>{
 for(const status of ['trace_only','present_unknown']){
  const r=record({fat:1},{source:'ca'});r.detail.nd.fat_saturated=[status,'source declaration'];r.food.labelProvenance.saturatedFat={status};
  const e=I.infer(r).estimates.saturatedFat;assert.equal(e.value,null);assert.equal(e.originalStatus,status);assert.equal(e.originalRemainsUnknown,true);assert.equal(e.max,1.05);
  r.detail.n.fat_total=value(0,'ca','logical_zero');r.values.fat=0;r.food.label.fat=0;assert.equal(I.infer(r).estimates.saturatedFat,undefined);
 }
});

test('V91 quarantines and unsafe totals cannot be repaired by a zero shortcut',()=>{
 for(const status of ['conflict_dispersion','quarantined_audit']){
  const r=record({fat:0,carbs:0},{source:'ca'});r.detail.nd.fat_saturated=[status,'source declaration'];r.food.labelProvenance.saturatedFat={status};
  assert.equal(I.infer(r).estimates.saturatedFat,undefined,status);
 }
 const r=record({fat:1},{source:'ca'});r.detail.n.fat_total[6]='D';r.values.fat=null;r.food.labelProvenance.fat={grade:'D',quarantined:true};
 assert.equal(I.infer(r).estimates.saturatedFat,undefined);
});

test('V91 individual sugars create a lower bound; only the complete documented BLS six-sugar sum is a point',()=>{
 const r=record({carbs:30},{source:'de'});r.detail.n.glucose=value(3);r.detail.n.fructose=value(4);
 const partial=I.infer(r).estimates.sugar;assert.equal(partial.value,null);assert.ok(partial.min>=6.9);assert.ok(partial.max<=30.05);
 Object.assign(r.detail.n,{galactose:value(1),sucrose:value(5),maltose:value(2),lactose:value(6)});
 const complete=I.infer(r).estimates.sugar;assert.equal(complete.value,21);assert.ok(complete.min<=21&&complete.max>=21);
 for(const n of Object.values(r.detail.n))n[3]=['ca'];r.sources=['ca'];assert.equal(I.infer(r).estimates.sugar.value,null);
});

test('V91 component sums do not combine unrelated source observations into a false total',()=>{
 const r=record({carbs:30},{source:'ca'});r.detail.n.glucose=value(3,'ca');r.detail.n.fructose=value(4,'fr');
 const out=I.infer(r),e=out.estimates.sugar;assert.equal(e.min,0);assert.equal(e.value,null);assert.ok(out.diagnostics.some(d=>d.code==='component-basis-not-comparable'&&d.field==='sugar'));
});

test('V91 soluble and insoluble fibre cannot replace a quarantined fibre total',()=>{
 const r=record({water:90,protein:1,fat:1,carbs:5},{source:'de'});r.detail.n.fiber_soluble=value(2);r.detail.n.fiber_insoluble=value(3);r.detail.nd.fiber=['conflict_dispersion'];r.food.labelProvenance.fiber={status:'conflict_dispersion'};
 assert.equal(I.infer(r).estimates.fiber,undefined);
});

test('V91 fibre fractions never become hard bounds without a shared analytical basis',()=>{
 const r=record({water:90,protein:1,fat:1,carbs:5},{source:'ca'});r.detail.n.fiber_soluble=value(.7,'ca');r.detail.n.fiber_insoluble=value(1.6,'ca');
 const out=I.infer(r),e=out.estimates.fiber;assert.equal(e.value,null);assert.equal(e.min,0);assert.ok(e.max>2.1);assert.ok(out.diagnostics.some(d=>d.code==='component-basis-not-comparable'&&d.field==='fiber'));
});

test('V91 mass balance counts total carbohydrate and fibre once, and does not pretend the missing mass is one nutrient',()=>{
 const r=record({water:70,protein:10,fat:5,carbs:10,fiber:5,ash:1},{source:'ca'});
 delete r.detail.n.carbohydrate_available;r.detail.n.carbohydrate_total=value(10,'ca');r.food.labelProvenance.carbs.canonicalId='carbohydrate_total';
 r.values.protein=null;delete r.food.label.protein;delete r.food.labelProvenance.protein;delete r.detail.n.protein;
 const e=I.infer(r).estimates.protein;assert.equal(e.value,null);assert.ok(e.max>19&&e.max<20); // 105 minus water/fat/total-CHO/ash, no second fibre subtraction.
 const uk=structuredClone(r);uk.sources=['uk'];assert.equal(I.infer(uk).estimates.protein,undefined);
});

test('V91 an absent carbohydrate basis leaves room for total carbohydrate including fibre',()=>{
 const r=record({water:8.8,ash:7.07,protein:14.29,fat:14.01,fiber:53.2},{source:'ca'});
 const e=I.infer(r).estimates.carbs;assert.equal(e.value,null);assert.ok(e.max>=55.83); // Real CNF curry: CHO by difference already contains its 53.2 g fibre.
});

test('V91 known fibre above total-carbohydrate ranges suspends inference and retains the source conflict',()=>{
 const r=record({water:74.9,ash:2.21,protein:1,fat:17.2,fiber:6.2},{source:'dk'});r.detail.n.carbohydrate_total=value(4.69,'dk');r.values.carbs=4.69;r.food.label.carbs=4.69;
 const before=JSON.stringify(r),out=I.infer(r),d=out.diagnostics.find(x=>x.code==='source-carbohydrate-fibre-basis-conflict');
 assert.ok(d);assert.ok(d.minimumFibre>d.maximumTotalCarbs);assert.deepEqual(out.estimates,{});assert.equal(JSON.stringify(r),before);
});

test('V91 vinegar energy is not reinterpreted as invented protein',()=>{
 const r=record({kcal:22,energyKj:90,carbs:.93,sugar:.4,water:93.8,ash:.17},{source:'ca',name:'Vinegar, cider'});
 const out=I.infer(r);assert.equal(out.estimates.protein.value,null);assert.ok(out.estimates.protein.max<11);
 assert.ok(!Object.values(out.estimates).some(e=>e.ruleId==='bls-energy-balance-interval'));
});

test('V91 inconsistent original proximate mass remains visible as a diagnostic',()=>{
 const r=record({water:93.7,protein:1.138,fat:.258,carbs:7.4,fiber:2.2,ash:1.154,kcal:41,energyKj:174});
 const out=I.infer(r),d=out.diagnostics.find(x=>x.code==='source-proximate-mass-incoherent');
 assert.ok(d);assert.ok(d.minimumKnownMass>105);assert.equal(r.values.protein,1.138);
 assert.equal(d.source,I.SOURCES.checking);assert.ok(d.assumption.includes('105 g/100 g'));assert.deepEqual(out.estimates,{});
});

test('V91 general or specific Atwater sources do not silently acquire the BLS 4/4/9 formula',()=>{
 const r=record({kcal:100,protein:10,carbs:10,fiber:0,water:75},{source:'ca'});
 assert.equal(I.infer(r).estimates.fat.value,null);
 assert.ok(!Object.values(I.infer(r).estimates).some(e=>e.ruleId.startsWith('bls-energy')));
});

test('V91 BLS energy inversion uses documented components, including polyols and organic acids',()=>{
 // E=4P+9*10+4*20+2*3+7*1+3*2-1.6*5 => 181+4P.
 const r=record({kcal:241,fat:10,carbs:20,fiber:3,alcohol:1,polyols:5,organic_acids:2,water:50,ash:1});
 const e=I.infer(r).estimates.protein;assert.ok(e&&e.value!==null);assert.ok(Math.abs(e.value-15)<1e-10);assert.ok(e.min<e.value&&e.max>e.value);
 assert.ok(e.contributions.some(c=>c.source===I.SOURCES.checking&&c.ruleId==='fao-proximate-mass-envelope'));
 assert.ok(e.contributions.some(c=>c.source===I.SOURCES.bls&&c.ruleId==='bls-energy-balance-interval'));
});

test('V91 energy components left unknown stay unknown while the equation narrows a fibre interval',()=>{
 const r=record({kcal:200,protein:20,fat:10,carbs:5,water:60,ash:2});
 const out=I.infer(r);assert.equal(out.estimates.fiber.value,null);assert.ok(out.estimates.fiber.max<10);
 // Acid/ethanol energy is not transferred into a point estimate for fibre.
 assert.ok(out.estimates.fiber.min<=0);
});

test('V91 total carbohydrate cannot be fed into an available-carbohydrate BLS energy inversion',()=>{
 const r=record({kcal:180,protein:10,carbs:20,fiber:8,water:60,ash:2});
 delete r.detail.n.carbohydrate_available;r.detail.n.carbohydrate_total=value(20);r.food.labelProvenance.carbs.canonicalId='carbohydrate_total';
 assert.ok(!Object.values(I.infer(r).estimates).some(e=>e.ruleId.startsWith('bls-energy')));
});

test('V91 a BLS energy calculation produces bounds, not an exact total, if acids or polyols are missing',()=>{
 const r=record({protein:10,fat:10,carbs:20,fiber:2,water:55,ash:2});
 const e=I.infer(r).estimates.energyKj;assert.ok(e);assert.equal(e.value,null);assert.ok(e.min<e.max);
 const complete=record({protein:10,fat:10,carbs:20,fiber:2,water:55,ash:2,alcohol:0,polyols:0,organic_acids:0});
 const c=I.infer(complete).estimates.energyKj;assert.equal(c.value,896); // 170+370+340+16.
});

test('V91 impossible energy equations decline rather than clamp a negative residual into a nutrient',()=>{
 const r=record({kcal:10,protein:20,fat:20,carbs:20,fiber:2,water:30});
 const out=I.infer(r);assert.ok(out.diagnostics.some(x=>x.code==='bls-energy-equations-incompatible'));
 assert.ok(!Object.values(out.estimates).some(e=>e.ruleId==='bls-energy-balance-interval'));
});

test('V91 explicit existing Stage5C intervals survive without altering the stored number',()=>{
 const r=record({fat:34.48324111},{source:'us'});r.detail.n.fat_total=[34.48324111,'medium','available',[],null,'calculated_from_energy_balance; interval_g=[31.8294,37.1371]; nominal_factors_4_4_9_fiber2_alcohol7_polyols2.4; calculated_not_measured','B'];
 const before=JSON.stringify(r),out=I.infer(r);assert.equal(out.inputRanges.fat.value,34.48324111);assert.equal(out.inputRanges.fat.min,31.8294);assert.equal(out.inputRanges.fat.max,37.1371);assert.equal(JSON.stringify(r),before);
 r.detail.n.fat_total[5]='calculated_from_energy_balance; interval_g=[40,45]; calculated_not_measured';assert.equal(I.infer(r).inputRanges.fat,undefined);
});

test('V91 generated physical BLS compositions remain inside inverse intervals after publication rounding',()=>{
 let seed=91317;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const round=x=>Math.round(x*100)/100;
 for(let i=0;i<40;i++){
  const numbers={protein:round(1+random()*15),fat:round(1+random()*15),carbs:round(5+random()*25),fiber:round(random()*7),alcohol:round(random()*2),organic_acids:round(random()*3),ash:2};
  numbers.polyols=round(random()*numbers.carbs);numbers.water=round(100-numbers.protein-numbers.fat-numbers.carbs-numbers.fiber-numbers.alcohol-numbers.organic_acids-numbers.ash);
  numbers.kcal=Math.round(4*numbers.protein+9*numbers.fat+4*numbers.carbs+2*numbers.fiber+7*numbers.alcohol+3*numbers.organic_acids-1.6*numbers.polyols);
  numbers.energyKj=Math.round(17*numbers.protein+37*numbers.fat+17*numbers.carbs+8*numbers.fiber+29*numbers.alcohol+13*numbers.organic_acids-7*numbers.polyols);
  for(const hidden of ['protein','fat','carbs','fiber']){
   const masked={...numbers};delete masked[hidden];const out=I.infer(record(masked)),e=out.estimates[hidden];
   assert.ok(e,JSON.stringify({i,hidden,out}));assert.ok(e.min<=numbers[hidden]+1e-8&&e.max>=numbers[hidden]-1e-8,JSON.stringify({i,hidden,trueValue:numbers[hidden],e}));
  }
 }
});

test('V91 validation removes every hidden alias, converted energy and cached inference before reconstruction',()=>{
 const V=require('../scripts/validate-inference-v91.js'),manifest={runtime_version:'test'};
 const r=record({kcal:100,energyKj:418.4,carbs:15,fiber:2},{source:'ca'});r.row={id:17,name:'Test food',category:'Mixed Dishes',sources:['ca']};
 r.detail.n.carbohydrate_total=value(17,'ca');r.inference={estimates:{kcal:{value:100}}};r.inputRanges={carbs:{value:15}};
 const before=JSON.stringify(r),energy=V.maskRecord(r,'kcal',manifest),carbs=V.maskRecord(r,'carbs',manifest);
 for(const field of ['kcal','energyKj']){assert.equal(energy.values[field],null);assert.equal(energy.food.label[field],undefined);assert.equal(energy.food.labelProvenance[field],undefined);}
 for(const raw of ['energy_kcal','energy_kj'])assert.equal(energy.detail.n[raw],undefined);
 for(const raw of ['carbohydrate_available','carbohydrate_total'])assert.equal(carbs.detail.n[raw],undefined);
 assert.equal(carbs.values.carbs,null);assert.equal(carbs.inference,undefined);assert.equal(carbs.inputRanges,undefined);assert.equal(JSON.stringify(r),before);
});

test('V91 validation reports misses and identifies source inconsistency before field masking',()=>{
 const V=require('../scripts/validate-inference-v91.js'),manifest={runtime_version:'test'};
 const miss=record({water:90,ash:1,protein:1,fat:1,carbs:.1,sugar:.2},{source:'ca'});miss.id='miss';miss.row={id:'miss',name:'Test vegetable',category:'Vegetables',sources:['ca']};
 const bad=record({water:93.7,protein:1.138,fat:.258,carbs:7.4,fiber:2.2,ash:1.154,kcal:41,energyKj:174});bad.id='bad';bad.row={id:'bad',name:'Test pepper',category:'Vegetables',sources:['de']};
 const report=V.validateRecords([miss,bad],manifest);
 assert.equal(report.recordsSelected,2);assert.equal(report.recordsSkipped,1);assert.equal(report.skipped[0].id,'bad');
 assert.ok(report.skipped[0].reasons.some(x=>x.code==='source-proximate-mass-incoherent'));
 assert.ok(report.misses.some(x=>x.id==='miss'&&x.field==='sugar'&&x.original===.2));
 assert.equal(report.byField.sugar.misses,1);assert.equal(report.unknownDeclarationIntegrity,true);
 const sample=V.sampleRecords([miss,bad],2);assert.deepEqual(V.sampleRecords([bad,miss],2).map(x=>x.id),sample.map(x=>x.id));
});
