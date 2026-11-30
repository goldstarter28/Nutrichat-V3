'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),T=require('../coach-recipe-targets-v89');
const draft=(mass,kcal,extra={})=>({computed:{mass,kcal,partial:false,estimated:true},...extra});
const q='Vorrei ridurre le calorie di almeno il 30% a parità di peso.';
test('V89 recipe target uses energy density and separately verifies the same-mass constraint',()=>{
 const r=T.evaluate(q,draft(590,2500),draft(540,1700));
 assert.equal(r.complete,true);assert.equal(r.met,false);assert.equal(r.requestedReduction,30);assert.equal(r.basis,'per100g');assert.equal(r.sameMass,false);assert.equal(r.requestedSameMass,true);
 assert.ok(r.actualReduction<30);assert.ok(r.issues.some(s=>s.includes('540')));assert.match(r.message,/non raggiunto/);
});
test('V89 fewer grams cannot pass a generic 30-percent calorie-reduction target',()=>{
 const r=T.evaluate('Proponi una variante e riduci le calorie del 30%.',draft(1000,3000),draft(600,1800));
 assert.equal(r.actualReduction,0);assert.equal(r.met,false);assert.equal(r.basis,'per100g');assert.match(r.message,/100 g/);
});
test('V89 achieved target requires complete calculations and equal mass when requested',()=>{
 const r=T.evaluate(q,draft(590,2500),draft(590,1750));assert.equal(r.complete,true);assert.equal(r.met,true);assert.ok(Math.abs(r.actualReduction-30)<1e-9);assert.equal(r.sameMass,true);assert.deepEqual(r.issues,[]);
 const greater=T.evaluate(q,draft(590,2500),draft(590,1500));assert.equal(greater.met,true);
 const onlyDensity=T.evaluate(q,draft(590,2500),draft(540,1400));assert.ok(onlyDensity.actualReduction>30);assert.equal(onlyDensity.met,false,'different mass still violates the request');
});
test('V89 missing calculations or unknown quantities never imply success',()=>{
 for(const b of [null,{},{computed:{mass:590,kcal:null}},draft(590,1700,{computed:{mass:590,kcal:1700,partial:true}}),draft(null,1700),draft(590,NaN)]){
  const r=T.evaluate(q,draft(590,2500),b);assert.equal(r.complete,false);assert.equal(r.met,false);assert.equal(r.actualReduction,null);
 }
 assert.equal(T.evaluate(q,draft(590,0),draft(590,0)).complete,false);
});
test('V89 mass estimates and measured yields are not silently compared as the same basis',()=>{
 const r=T.evaluate(q,draft(590,2500),draft(590,1700,{computed:{mass:590,kcal:1700,partial:false,estimated:false}}));
 assert.equal(r.complete,false);assert.equal(r.met,false);assert.match(r.message,/non sono omogenee/);
});
test('V89 explicit total-energy target is labelled and does not claim better energy density',()=>{
 const r=T.evaluate('Riduci le calorie totali del 30% nella variante.',draft(1000,3000),draft(600,1800));
 assert.equal(r.basis,'total');assert.equal(r.actualReduction,40);assert.equal(r.met,true);assert.match(r.message,/sul totale della ricetta/);assert.match(r.message,/1.?000 → 600 g/);
});
test('V89 per-portion comparisons require actual portion counts and equal portion weights',()=>{
 const question='Vorrei ridurre le calorie per porzione del 30%.';
 const a=draft(800,2400,{servings:8}),b=draft(800,1600,{servings:8});
 assert.equal(T.evaluate(question,a,b).met,true);
 const redivided=T.evaluate(question,a,draft(800,2400,{servings:16}));assert.equal(redivided.complete,false);assert.equal(redivided.met,false);assert.equal(redivided.actualReduction,null);assert.match(redivided.message,/pesi diversi/);
 const missing=T.evaluate(question,a,draft(800,1600));assert.equal(missing.complete,false);assert.equal(missing.met,false);
});
test('V89 recognizes the exported request and common explicit percentage forms without inventing targets',()=>{
 const requests=['Ho una ricetta di brownie. Vorrei ridurre le calorie di almeno il 30% mantenendo il più possibile gusto e consistenza.','Una variante con il 30% in meno di calorie.','Voglio -30% calorie a parità di peso.','Riduci del 30% le calorie.','Riduci le calorie del 30,5% per 100g.'];
 for(const question of requests){const r=T.evaluate(question,draft(500,2000),draft(500,1200));assert.ok(r,question);assert.equal(r.met,true,question);assert.ok([30,30.5].includes(r.requestedReduction),question);}
 for(const question of ['Fammi una variante buona.','Calcola le calorie con cioccolato al 70%.','Riduci lo zucchero del 30% e confronta le calorie.','Aumenta le calorie del 30%.','Non ridurre le calorie del 30%.','Non voglio ridurre le calorie del 30%.'])assert.equal(T.evaluate(question,draft(500,2000),draft(500,1200)),null,question);
});
test('V89 conflicting or invalid explicit targets remain unverified',()=>{
 for(const question of ['Riduci le calorie del 30% e riduci le kcal del 40%.','Riduci le calorie del 130%.','Riduci le calorie al massimo del 30%.']){const r=T.evaluate(question,draft(500,2000),draft(500,1200));assert.ok(r,question);assert.equal(r.complete,false,question);assert.equal(r.met,false,question);}
});
test('V89 same-mass-only request can be checked without fabricating a calorie-reduction goal',()=>{
 const r=T.evaluate('Mantieni lo stesso peso totale.',draft(590,null),draft(590,null));assert.equal(r.requestedReduction,null);assert.equal(r.sameMass,true);assert.equal(r.met,true);assert.equal(r.actualReduction,null);
 assert.equal(T.evaluate('Mantieni lo stesso peso totale.',draft(590,null),draft(540,null)).met,false);
});
test('V89 target basis is attached to the target rather than an unrelated request to show other totals',()=>{
 const a=draft(1000,3000,{servings:10}),b=draft(600,1800,{servings:10});
 const r=T.evaluate('Riduci le calorie totali del 30%. Poi mostrami anche i valori per porzione.',a,b);assert.equal(r.basis,'total');assert.equal(r.met,true);
 const density=T.evaluate('Riduci le calorie del 30% per 100g. Mostra anche il totale delle calorie.',a,b);assert.equal(density.basis,'per100g');assert.equal(density.met,false);
});
test('V89 one-revision context contains computed facts and never suggests that the target was met',()=>{
 const context=T.repairContext(q,draft(590,2500),draft(540,1700));assert.match(context,/"massGrams":590/);assert.match(context,/"massGrams":540/);assert.match(context,/"reductionPercent":30/);assert.match(context,/una sola revisione/);assert.match(context,/Non dichiarare raggiunto/);
 assert.equal(T.repairContext(q,draft(590,2500),draft(590,1500)),null);assert.equal(T.repairContext('Ciao',draft(590,2500),draft(590,1500)),null);
});
