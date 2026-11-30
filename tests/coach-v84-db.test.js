'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('../food-lexicon');require('../portion-learning-v731');
const F=require('../coach-food-resolver-v81'),S=require('../coach-semantic-v8'),R=require('../coach-recipe-v737');
const base=path.join(__dirname,'../data/master'),index=require('../data/master/index.json'),manifest=require('../data/master/manifest.json');
const catalog={index,manifest,lexicon:global.NutriTraceFoodLexicon.create(require('../data/food-lexicon-it-en.json')),portions:require('../config/standard-portions.json')};
const byId=new Map(index.map(r=>[String(r.id),r]));
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const source=app.match(/function masterPick\(detail,ids\)\{[^\n]+\}/)?.[0];
assert.ok(source,'exercise the actual app Master adapter');
const masterPick=Function('masterGrade','masterWarning',source+'; return masterPick;')(a=>String(a?.[6]||'C'),a=>String(a?.[5]||''));
function detail(id){const row=byId.get(String(id));return JSON.parse(fs.readFileSync(path.join(base,'chunks',String(row.chunk).padStart(2,'0')+'.json'),'utf8'))[id];}
function value(d,ids){return masterPick(d,ids)?.arr[0]??null;}

test('V84 actual Master: every recorded numeric zero survives the application adapter',()=>{
 let foods=0,numeric=0,zeros=0,nd=0;
 for(const filename of fs.readdirSync(path.join(base,'chunks')).filter(n=>/\.json$/.test(n))){
  const chunk=JSON.parse(fs.readFileSync(path.join(base,'chunks',filename),'utf8'));
  for(const d of Object.values(chunk)){
   foods++;nd+=Object.keys(d.nd||{}).length;
   for(const [key,a] of Object.entries(d.n||{})){
    numeric++;assert.equal(typeof a[0],'number');assert.ok(Number.isFinite(a[0]));
    if(a[0]===0){zeros++;assert.equal(value(d,[key]),0,'zero must stay numeric: '+d.id+' '+key);}
   }
  }
 }
 assert.equal(foods,manifest.food_count);assert.equal(numeric,manifest.numeric_values);assert.equal(nd,manifest.explicit_nd_values);assert.ok(zeros>0);
});

test('V84 incident real records distinguish zero, small positive fat and missing values',()=>{
 const oil=detail(6674),vanilla=detail(174),sugar=detail(13898);
 assert.equal(value(oil,['carbohydrate_available','carbohydrate_total']),0);assert.equal(value(oil,['fiber']),0);
 assert.equal(value(vanilla,['fat_total']),0.06);assert.equal(value(vanilla,['fiber']),null);
 assert.equal(value(sugar,['energy_kcal']),399.52);assert.equal(value(sugar,['carbohydrate_available']),99.88);
 for(const k of ['protein','fat_total','fiber'])assert.equal(value(sugar,[k]),null);
});

test('V84 quarantined sugar carbohydrates remain unavailable, never inferred to zero',()=>{
 const sugar=detail(6673);assert.equal(value(sugar,['carbohydrate_available','carbohydrate_total']),null);
 assert.equal(sugar.nd.carbohydrate_available[0],'runtime_stage5_quarantine');
 assert.match(sugar.nd.carbohydrate_available[1],/physically_impossible/);
});

test('V84 cultured product identity is retained across local, cached and semantic matching',()=>{
 for(const [query,name] of [['Yogurt greco 0%','Skyr skimmed plain'],['Skyr','Greek yogurt nonfat'],['Kefir','Yoghurt, natural'],['Quark','Kefir'],['Yogurt','Yogurt and Skyr blend']])assert.equal(F.compatible(query,{id:'db:1',name}),false,query+' => '+name);
 for(const [query,name] of [['Yogurt greco 0%','Greek yoghurt nonfat'],['Yogurt','Yogourt plain'],['Skyr','Skyr skimmed plain'],['Kefir','Kefyr plain'],['Quark','Quarg']])assert.equal(F.compatible(query,{id:'db:1',name}),true,query+' => '+name);
});

test('V84 actual catalogue resolves the exported Greek yogurt 0% grassi locally and does not memorize Skyr as its synonym',async()=>{
 const item={name:'yogurt greco 0% grassi',grams:125,raw:'125 g'};
 assert.equal(F.remember(item,{id:'db:28657',name:'Skyr skimmed plain'},{catalog}),false);
 const result=await F.match(item,async()=>({candidates:[],selectedId:''}),{catalog});
 assert.equal(result.selectedId,'db:38174');assert.equal(result.attempts,0);
 assert.equal(result.candidates.some(c=>c.id==='db:28657'),false);
 const picked=result.candidates.find(c=>c.id===result.selectedId);assert.match(picked.name,/Yogurt greco, 0% lipidi/);
});

test('V84 fat percentage labels are equivalent across food names while percentages remain constraints',()=>{
 const c={index:[{id:900001,name:'Alimento X 10% lipidi',name_en:'Food X 10% fat',mc:5,core:true}],manifest:{version:'identity-label-fixture'}};
 const result=F.rank('Alimento X 10% grassi',c);assert.equal(result[0]?.id,'db:900001');assert.equal(result[0]?.safe,true);
 assert.equal(F.rank('Alimento X 20% grassi',c).length,0);
});

test('V84 high model confidence cannot override an incompatible product identity',async()=>{
 let calls=0;const item={name:'yogurt greco 0% grassi',grams:125,raw:'125 g',choice:'',candidates:[{id:'db:28657',name:'Skyr skimmed plain'}]};
 const result=await S.improve({items:[item]},async()=>{calls++;return [{i:0,candidate:0,confidence:'high'}];},async()=>({candidates:[],selectedId:''}));
 assert.equal(result.items[0].choice,'');assert.equal(calls,1);
});

test('V84 recalculating a historical automatic Skyr card replaces the incompatible source locally',async()=>{
 const old={name:'Ricetta originale',items:[{name:'yogurt greco 0% grassi',grams:125,choice:'db:28657',candidates:[{id:'db:28657',name:'Skyr skimmed plain'}],manualNutrients:{fat:0},manualNutritionFor:'db:28657'}]};
 const before=JSON.stringify(old),reads=[],prepared=[];
 const macros={kcal:['energy_kcal'],protein:['protein'],carbs:['carbohydrate_available','carbohydrate_total'],fat:['fat_total'],fiber:['fiber']};
 function label(id){const d=detail(id.replace(/^db:/,''));return Object.fromEntries(Object.entries(macros).map(([key,ids])=>[key,value(d,ids)]));}
 const session={read:async(q,opts)=>{assert.equal(opts.local,true);reads.push(q.id);return {item:{label:label(q.id)}};},prepare:async(req,opts)=>{
  assert.equal(opts.local,true);prepared.push(req);const mass=req.ingredients.reduce((n,i)=>n+i.grams,0),values={};
  for(const key of Object.keys(macros)){const known=req.ingredients.map(i=>({value:label(i.foodId)[key],grams:i.grams}));values[key]=known.some(x=>x.value===null)?null:known.reduce((n,x)=>n+x.value*x.grams/100,0);}
  return {totals:{values},payload:{recipe:{yieldGrams:mass,yieldEstimated:true}}};
 },apply:()=>{throw Error('must not save automatically');}};
 const result=await R.calculateDraft(old,session,{catalog});
 assert.equal(result.draft.items[0].choice,'db:38174');assert.ok(reads.includes('db:38174'));assert.ok(!reads.includes('db:28657'));
 assert.deepEqual(prepared[0].ingredients.map(i=>i.foodId),['db:38174']);assert.equal(result.draft.computed.kcal,63.75);
 assert.equal(result.draft.items[0].manualNutrients,undefined);assert.equal(result.draft.items[0].manualNutritionFor,undefined);
 assert.match(result.draft.items[0].matchAssumption,/identità/);assert.equal(JSON.stringify(old),before);
});
