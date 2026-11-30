'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../food-lexicon');require('../portion-learning-v731');
const F=require('../coach-food-resolver-v81'),R=require('../coach-recipe-v737'),P=require('../pantry-v86');
const catalog={index:require('../data/master/index.json'),manifest:require('../data/master/manifest.json'),lexicon:global.NutriTraceFoodLexicon.create(require('../data/food-lexicon-it-en.json')),portions:require('../config/standard-portions.json')};
const row=id=>catalog.index.find(x=>String(x.id)===String(id));
const candidate=id=>({...row(id),id:'db:'+id});
const match=name=>F.match({name,grams:100},null,{catalog});
const original=()=>R.parseOriginal('150 g di cioccolato fondente\n100 g di burro\n2 uova\n150 g di zucchero\n60 g di farina\n30 g di cacao');
const numbered=`| Riga | Ingrediente | Quantità (g) |
| --- | --- | --- |
| 1 | cioccolato fondente | 150 |
| 2 | burro | 30 |
| 3 | yogurt greco (0 % fett) | 20 |
| 4 | uova (2 uova) | 100 |
| 5 | zucchero | 90 |
| 6 | xilitolo | 60 |
| 7 | farina | 60 |
| 8 | cacao | 30 |`;

test('V89 production cacao never resolves the accent-folding collision with Portuguese fish',async()=>{
 assert.equal(F.norm('Cação'),'cacao','reproduces the old spelling collision');
 const fish=candidate(30838);assert.match(fish.category,/Peixe/);
 assert.equal(F.compatible('cacao',fish),false);
 assert.equal(F.compatible('cacao',{id:'archive:bad',name:'Cação cru'}),false);
 assert.equal(F.compatible('cacao',{id:'db:bad',name:'Cocoa powder',category:fish.category}),false,'category contradiction cannot be hidden by a translated name');
 assert.equal(F.remember({name:'cacao'},fish,{catalog}),false);
 assert.equal((await match('Cação cru')).selectedId,'db:30838','the genuine Portuguese fish entry remains usable under its own identity');
 for(const q of ['cacao','cacao amaro','cacao amaro in polvere']){
  const result=await match(q),chosen=result.candidates.find(c=>c.id===result.selectedId);
  assert.ok(chosen,q);assert.match(chosen.name,/cocoa|cacao/i);assert.match(chosen.name,/powder|polvere/i);
  assert.ok(result.candidates.every(c=>!/^db:3083[89]$/.test(c.id)));
  assert.match(result.assumption,/Riferimento del DB/);
 }
 for(const name of ['Cocoa butter','Cocoa beverage with milk','Cocoa powder sweetened','Porridge with cocoa powder','Cocoa powder for baby beverage'])assert.equal(F.compatible('cacao',{id:'db:other',name}),false,name);
});

test('V89 real catalogue resolves ordinary raw and cooked pasta independently of misleading dishes',async()=>{
 for(const q of ['pasta','pasta cruda','pasta secca','pasta bianca cruda']){
  const result=await match(q),chosen=result.candidates.find(c=>c.id===result.selectedId);
  assert.ok(chosen,q);assert.equal(F.plainStaple(chosen.name).state,'raw');assert.equal(P.riceState(q),'pasta-raw');
  assert.ok(result.candidates.every(c=>F.stapleCandidate(q,c)));
 }
 const cooked=await match('pasta bianca cotta');assert.equal(cooked.selectedId,'db:29861');
 assert.equal(P.riceMatch('pasta normale cotta',[candidate(29857),candidate(29861),candidate(14017)]).id,'db:29861');
 for(const wrong of [candidate(29857),candidate(27241),candidate(36334),{id:'db:dish',name:'Pasta with meat sauce'},{id:'db:marzipan',name:'Marzipan raw paste'},{id:'db:dough',name:'Pastry dough, raw'}]){
  assert.equal(F.compatible('pasta cruda',wrong),false,wrong.name);
  assert.equal(P.riceMatch('pasta cruda',[wrong]),null,wrong.name);
 }
 const semolina=await match('pasta di semola');assert.equal(semolina.selectedId,'db:37633','declared semolina identity survives generic translations');
 const boiledSemolina=await match('pasta di semola cotta');assert.equal(boiledSemolina.selectedId,'db:37634','official water preparation does not erase the specified grain');
 assert.equal(F.compatible('pasta cotta',candidate(36341)),true,'dried pasta subsequently boiled is cooked, not a contradiction');
 assert.equal(P.riceState('pasta integrale cotta'),null,'specific varieties do not become plain pasta');
 assert.equal(P.riceState('pasta barilla'),null,'a brand is not silently discarded');
});

test('V89 official preparation states and conflicting categories cannot be overridden by aliases',async()=>{
 for(const [q,id] of [['riso',6500],['riso cotto',10378]]){
  const result=await match(q);assert.equal(result.selectedId,'db:'+id);
 }
 assert.equal(P.riceMatch('riso cotto',[{id:'x',name:'Riso cotto',officialName:'Rice polished raw'}]),null);
 assert.equal(F.compatible('pasta cruda',{id:'x',name:'Pasta, raw',category:'Prepared dishes',aliases:['Pasta']}),false);
 assert.equal(P.riceMatch('riso cotto',[candidate(10378),{...candidate(10378),id:'db:duplicate'}]),null,'genuinely duplicate matches remain ambiguous');
});

test('V89 typed natural units use the attributed portion catalogue without reparsing a sentence',async()=>{
 for(const [name,count,expected] of [['mele',3,546],['banane',2,236]]){
  const result=await match(name),chosen=result.candidates.find(c=>c.id===result.selectedId);
  assert.ok(chosen,name);
  const mass=F.mass({name,quantityKind:'count',count,grams:null},chosen,catalog);
  assert.equal(mass.grams,expected);assert.equal(mass.estimate,true);assert.equal(mass.massSource,'catalogue');assert.match(mass.assumption,/stima del catalogo/);
 }
});

test('V89 exported eight-row numbered variant is a complete recipe, not edits into six original rows',()=>{
 const base=original(),before=JSON.stringify(base);
 const variant=R.parseTable(numbered,{variantOnly:true,originalDraft:base});
 assert.ok(variant);assert.equal(variant.items.length,8);assert.equal(variant.variantChanges,undefined);
 assert.deepEqual(variant.items.map(i=>i.grams),[150,30,20,100,90,60,60,30]);
 assert.equal(variant.items.reduce((n,i)=>n+i.grams,0),540);assert.equal(base.items.reduce((n,i)=>n+i.grams,0),590);
 assert.equal(JSON.stringify(base),before);assert.equal(R.parseVariantChanges(numbered,base),null);
 assert.equal(R.parseTable(numbered).items.length,8,'full numbered recipes do not require an original');
});

test('V89 explicit original-row edits preserve omitted ingredients and reject invalid references',()=>{
 const base=original();
 const edit='| Riga originale | Ingrediente | Quantità finale (g) |\n|---|---|---|\n| 1 | cioccolato fondente | 120 |\n| 2 | burro | 30 |';
 const d=R.parseTable(edit,{variantOnly:true,originalDraft:base});assert.equal(d.items.length,6);assert.equal(d.items[2].grams,100);assert.equal(d.variantChanges,true);
 assert.equal(R.parseTable(edit.replace('| 2 |','| 9 |'),{variantOnly:true,originalDraft:base}),null);
 assert.equal(R.parseTable(numbered.replace('| 2 | burro | 30 |','| 2 | burro | -30 |'),{variantOnly:true,originalDraft:base}),null);
});

test('V89 original brownie resolves all six ingredients from the actual catalogue and contains no fish',async()=>{
 const base=original(),d=await R.verifiedDraft(base,i=>R.autoMatch(i,null,{catalog}));
 assert.equal(d.items.length,6);assert.ok(d.items.every(i=>i.choice));
 const cocoa=d.items.find(i=>i.name==='cacao');assert.notEqual(cocoa.choice,'db:30838');assert.match(cocoa.candidates.find(c=>c.id===cocoa.choice).name,/powder|polvere/i);
 assert.ok(d.items.every(i=>!String(row(i.choice.replace(/^db:/,''))?.category).match(/Peixe|fish/i)));
 assert.equal(d.items.reduce((n,i)=>n+i.grams,0),590);
});

test('V89 complete exported variant retains percentage identity inside parentheses',async()=>{
 const d=await R.verifiedDraft(R.parseTable(numbered,{variantOnly:true,originalDraft:original()}),i=>R.autoMatch(i,null,{catalog}));
 assert.equal(d.items.length,8);assert.equal(d.items[2].choice,'db:38174');
 assert.match(F.ingredientName('Yogurt greco (0% grassi)'),/0%/);
 assert.equal(d.items[3].grams,100);assert.ok(d.items[3].choice);
 assert.equal(F.compatible(d.items[3].name,d.items[3].candidates.find(c=>c.id===d.items[3].choice)),true,'recalculation must retain the verified egg identity: a repeated count is not a flour grade');
 assert.equal(F.compatible('uova (2\u202fuova)',{id:'archive:eggs',name:'Uova'}),true,'the same identity rule applies to a previously selected personal record');
 assert.equal(F.compatible('farina (tipo 2)',{id:'db:generic',name:'Farina di frumento'}),false,'an actual flour grade remains an identity constraint');
 assert.equal(d.items.reduce((n,i)=>n+i.grams,0),540);
});

test('V89 recalculating an old automatic cacao-to-fish card repairs identity before reading nutrients',async()=>{
 const previous={name:'Ricetta originale',items:[{name:'cacao',grams:30,choice:'db:30838',candidates:[candidate(30838)],manualNutrients:{fat:0},manualNutritionFor:'db:30838'}]};
 const reads=[],prepared=[];
 const session={read:async q=>{reads.push(q.id);const r=row(q.id.replace(/^db:/,'')),d=require('../data/master/chunks/'+String(r.chunk).padStart(2,'0')+'.json')[r.id];return {item:{label:{kcal:d.n.energy_kcal[0],protein:d.n.protein?.[0]??null,carbs:d.n.carbohydrate_available?.[0]??d.n.carbohydrate_total?.[0]??null,fat:d.n.fat_total?.[0]??null,fiber:d.n.fiber?.[0]??null}}};},prepare:async q=>{prepared.push(q);return {totals:{values:{kcal:70}},payload:{recipe:{yieldGrams:30,yieldEstimated:false}}};}};
 const result=await R.calculateDraft(previous,session,{catalog});
 assert.ok(reads.length);assert.ok(!reads.includes('db:30838'));assert.ok(!prepared[0].ingredients.some(i=>i.foodId==='db:30838'));
 assert.equal(result.draft.items[0].manualNutrients,undefined);assert.match(result.draft.items[0].matchAssumption,/identità/);
 assert.equal(previous.items[0].choice,'db:30838','source history is not silently rewritten');
});
