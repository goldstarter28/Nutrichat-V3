'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../scripts/abcde-beverages-v91.js');
const row=(name,meta={})=>({food:{officialName:name},meta:{category:'beverage',fvl:{value:null,min:0,max:100},...meta}});
test('V91 beverage references preserve original records and distinguish physical preparation',()=>{
 const record=row('Coffee, brewed, prepared with tap water'),before=JSON.stringify(record),m=B.enrich(record);
 assert.equal(JSON.stringify(record),before);assert.equal(m.density.value,1);assert.equal(m.density.estimated,true);assert.deepEqual([m.density.min,m.density.max],[.99,1.01]);assert.equal(m.fvl.value,0);assert.equal(m.sweeteners.value,false);
 for(const name of ['Coffee, dry powder','Orange juice, concentrate, undiluted','Orange juice, concentrate, prepared, undiluted','Orange juice, concentrate, dilute to taste','Milk, powder','Tea leaves','Orange juice, concentrate, prepared commercially'])assert.equal(B.enrich(row(name)).density,undefined,name);
 const reconstituted=B.enrich(row('Orange juice, frozen concentrate, diluted'));assert.equal(reconstituted.density.value,1.038);
 assert.equal(B.enrich(row('Orange juice, chilled, includes from concentrate')).density.value,1.038);
});
test('V91 nutrient density never follows an ingredient word into a solid food',()=>{
 for(const name of ['Cereal, fruit juice sweetened corn flakes','Apricot, canned, juice pack, solids and liquid','Porridge with milk','Coffee cake','Milk, non dairy, coffee whitener'])assert.equal(B.enrich(row(name)).density,undefined,name);
 assert.equal(B.enrich(row('Orange juice',{category:'general'})).density,undefined);
 assert.equal(B.enrich(row('Apple juice',{excluded:'not prepared'})).density,undefined);
});
test('V91 declared densities take priority and juice families retain separate references',()=>{
 const original={value:1.123,min:1.123,max:1.123,estimated:false};assert.equal(B.enrich(row('Apple juice',{density:original})).density,original);
 const apple=B.enrich(row('Apple juice, raw',{fvl:{value:100,min:100,max:100}})),grape=B.enrich(row('Grape juice, bottled',{fvl:{value:100,min:100,max:100}}));
 assert.equal(apple.density.value,1.04);assert.equal(grape.density.value,1.06);assert.equal(apple.sweeteners.value,false);assert.match(apple.density.source,/fao.org/);
});
test('V91 unknown sweeteners remain unknown despite diet, sugar-free or ordinary sugar wording',()=>{
 for(const name of ['Cola, diet','Cola, sugar free','Milk, chocolate, sugar added','Juice drink, orange','Coffee, brewed, with milk and sugar','Apple juice, without aspartame']){
  const m=B.enrich(row(name));assert.notEqual(m.sweeteners?.value,false,name);assert.notEqual(m.sweeteners?.value,true,name);
 }
 assert.equal(B.enrich(row('Cola, with aspartame',{sweeteners:{value:true}})).sweeteners.value,true);
 assert.equal(B.enrich(row('Tea, brewed, not sweetened with aspartame')).sweeteners,undefined);
 assert.equal(B.enrich(row('Cola, with xylitol')).sweeteners,undefined);
 assert.equal(B.enrich(row('Apple juice, raw',{sweeteners:{value:true},fvl:{value:100,min:100,max:100}})).sweeteners.value,true);
});
test('V91 infusion additions require a recipe instead of silently becoming plain water extracts',()=>{
 for(const name of ['Tea, brewed, with raspberry puree','Coffee, brewed, coconut oil','Tea, brewed, plus ginger syrup','Tea, brewed, with distilled water and peach pulp']){
  const m=B.enrich(row(name));assert.equal(m.density,undefined,name);assert.equal(m.fvl.value,null,name);assert.equal(m.sweeteners,undefined,name);
 }
 assert.equal(B.enrich(row('Tea, brewed, with distilled water')).density.value,1);
 assert.equal(B.enrich(row('Coffee, brewed, espresso, restaurant prepared')).density.value,1);
 assert.equal(B.enrich(row('Coffee, brewed, prepared with municipal water, decaffeinated')).density.value,1);
 assert.equal(B.enrich(row('Tea, brewed, herb')).density.value,1);
});
test('V91 a juice ingredient, dilution or mixed juice cannot borrow a pure single-fruit reference',()=>{
 for(const name of ['Black tea (infusion) with lemon juice and sugar','Lollies, with real fruit juice','Jelly, made with juice','MINERAL WATER WITH JUICE','Ice lolly, with fruit juice'])assert.equal(B.enrich(row(name)).density,undefined,name);
 const mixed=B.enrich(row('Apple and grape juice'));assert.equal(mixed.density.value,1.06);assert.match(mixed.density.reference,/famiglia/);
 assert.ok(B.enrich(row('Tangerine (mandarin) juice, raw')).density);
 assert.equal(B.enrich(row('Fruit juice, sugar added',{fvl:{value:100,min:100,max:100}})).sweeteners,undefined);
 const goat=B.enrich(row('Milk, goat, whole'));assert.equal(goat.density.value,1.03);assert.equal(goat.density.source,B.DAIRY);
});
