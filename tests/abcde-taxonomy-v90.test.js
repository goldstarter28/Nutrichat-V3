'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('../scripts/abcde-taxonomy-v90.js');
const food=(name,category='',extra={})=>({id:'sample',masterId:'sample',officialName:name,name,masterCategory:category,...extra});

test('V90 taxonomy preserves food identity before ingredients and processing changes FVL eligibility',()=>{
 const rows=[
  ['Apple, raw','general',100,'fruit:apple'],['Apples, powder','general',0,'fruit:apple'],
  ['Beans, flour','general',0,'legume:bean'],['Carrots, powder','general',0,'vegetable:carrot'],
  ['Almonds, flour','fats-nuts-seeds',0,'nut:almond'],['Pumpkin seeds','fats-nuts-seeds',0,'seed:pumpkin'],
  ['Jerusalem artichoke','general',0,'tuber:jerusalem-artichoke'],['Sweetcorn, boiled','general',100,'vegetable:sweetcorn'],
  ['Beef, cooked with olive oil','red-meat',null,'meat:beef']
 ];
 for(const [name,category,fvl,family] of rows){const r=T.classify(food(name));assert.equal(r.category,category,name);assert.equal(r.fvl.value,fvl,name);assert.equal(r.family,family,name);}
});

test('V90 oil exception is scoped to standalone oils and distinguishes whole edible oils',()=>{
 for(const name of ['Olive oil','Avocado oil','Soybean oil'])assert.equal(T.classify(food(name)).fvl.value,100,name);
 for(const name of ['Walnut oil','Sunflower oil','Oil, rapeseed','Oil, grapeseed'])assert.equal(T.classify(food(name)).fvl.value,0,name);
 const mix=T.classify(food('Mixed oil, olive and rapeseed','Fats and Oils'));
 assert.equal(mix.category,'fats-nuts-seeds');assert.equal(mix.fvl.value,null);assert.equal(mix.family,'oil:unknown');
 const sauce=T.classify(food('Sauce with olive oil','Fats and Oils'));
 assert.equal(sauce.category,'general');assert.equal(sauce.fvl.value,null);
});

test('V90 cheese, cream and milk exceptions do not transfer to dishes',()=>{
 const rows=[['Cheddar cheese','cheese'],['Blue cheese','cheese'],['Quark','general'],['Vegan cheese, almond','general'],['Cheese souffle','general'],['Mayonnaise','general'],['Cream, whipped','fats-nuts-seeds'],['Coffee cream','beverage'],['Milk, condensed, sweetened','general'],['Coconut milk','fats-nuts-seeds'],['Coconut drink','beverage'],['Yogurt, plain','general'],['Yogurt drink','beverage']];
 for(const [name,category] of rows)assert.equal(T.classify(food(name)).category,category,name);
});

test('V90 unknown recipe percentages are intervals and cannot become exact zero or 100',()=>{
 for(const name of ['Banana bread','Apple, baked with sugar','Strawberry jam','Chicken soup','Fruit salad','Rice with vegetables']){
  const r=T.classify(food(name,'Mixed Dishes'));
  assert.equal(r.fvl.value,null,name);assert.deepEqual([r.fvl.min,r.fvl.max],[0,100],name);assert.equal(r.fvl.estimated,true,name);
 }
 const original=food('Unspecified test food');assert.equal(T.classify(original).category,null);
});

test('V90 water exception does not include flavours, nutrients or uncertain sweeteners',()=>{
 assert.equal(T.classify(food('Water, bottled','beverages / water')).water,true);
 for(const name of ['Water, lemon flavour','Mineral water with lemon','Water with added vitamins','Coconut water'])assert.notEqual(T.classify(food(name,'beverages / water')).water,true,name);
 assert.equal(T.classify(food('Cola, sugar free','Beverages')).sweeteners.value,null);
 assert.equal(T.classify(food('Drink with aspartame','Beverages')).sweeteners.value,true);
 const polyol=T.classify(food('Soft drink','Beverages',{ingredients:'water, erythritol E968',qualityV73:{ingredientsComplete:true}}));
 assert.equal(polyol.sweeteners.value,false);
});

test('V90 milk density is a disclosed bounded estimate, not a universal beverage conversion',()=>{
 const m=T.classify(food('Whole milk','Milk and dairy products/Milk'));
 assert.deepEqual([m.density.value,m.density.min,m.density.max],[1.03,1.02,1.04]);assert.equal(m.density.estimated,true);assert.match(m.density.source,/fao.org/);
 for(const name of ['Orange juice','Almond drink','Milk, goat'])assert.equal(T.classify(food(name,'Beverages')).density,undefined,name);
 const measured=T.classify(food('Orange juice','Beverages',{qualityV73:{densityGPerMl:1.05,densityConfirmed:true}}));
 assert.equal(measured.density.estimated,false);assert.equal(measured.density.value,1.05);
});

test('V90 special purpose and unprepared beverages stay excluded, ordinary foods remain in scope',()=>{
 for(const name of ['Infant formula','Milk, human','Sports drink','Protein supplement','Milk powder','Coffee beans, roasted','Apple juice concentrate','Wine, red'])assert.ok(T.classify(food(name)).excluded,name);
 for(const name of ['Apple juice, from concentrate','Powdered milk, reconstituted','Beer, alcohol free','Wine vinegar'])assert.equal(T.classify(food(name)).excluded,undefined,name);
});

test('V90 source category mapping works for Portuguese and Swedish without confusing umbrella labels',()=>{
 const rows=[
  ['Queijo Amarelo da Beira Baixa','Leite e produtos lácteos / Queijo / Queijo curado','cheese'],
  ['Açorda à alentejana','Pratos compostos / Pratos, incl. refeições prontas a comer','general'],
  ['Lamm bog rå','Kött','red-meat'],['Majonnäs fett 90% hemlagad','Rätter','general'],
  ['Kvarg färskost fett 1%','Mejeri','general'],['Granatäpple','Frukt, bär','general'],
  ['Alternativa vegetal ao iogurte à base de soja','Produtos para dietas não padronizadas, substitutos de alimentos e suplementos alimentares / Substitutos de carne e produtos lácteos / Substitutos de produtos lácteos','general']
 ];
 for(const [name,source,category] of rows){const r=T.classify(food(name,source));assert.equal(r.category,category,name);assert.equal(r.excluded,undefined,name);}
});

test('V90 classifier is pure, reports provenance and never returns an invented grade',()=>{
 const original=food('Beans, flour','Legumes and Legume Products',{label:{protein:22,sugar:3},labelProvenance:{protein:{status:'quarantined'}},qualityV73:{sourceCategory:'Legumes'}});
 const snapshot=JSON.stringify(original);Object.freeze(original.label);Object.freeze(original);
 const r=T.classify(original);assert.equal(JSON.stringify(original),snapshot);assert.equal(r.grade,undefined);assert.ok(r.reason&&r.ruleId&&r.family);assert.equal(r.categoryEstimated,true);
});

test('V90 real Master incidents cannot use an ingredient as their food or donor family',()=>{
 const rows=[
  ['Fried chicken, mashed potatoes and vegetables','Mixed Dishes','general','composite:other',null],
  ['Egg, chicken, dried, whole','Dairy and Egg Products','general','egg:whole',0],
  ['Egg, chicken, white, pan dried, flakes','Dairy and Egg Products','general','egg:white',0],
  ['Shortening, industrial, for baking (pastry), canola','Fats and Oils','fats-nuts-seeds','fat:shortening',0],
  ['Crackers with cheese','Baked Products','general','composite:other',null],
  ['Cheese biscuit','Baked Products','general','composite:biscuit',null],
  ['Croissant cheese','Baked Products','general','composite:other',null],
  ['Milk chocolate','Sweets','general','ingredient:chocolate',null],
  ['Chocolate, milk','Sweets','general','ingredient:chocolate',null],
  ['Chocolate milk','Beverages','beverage','beverage:unknown',null]
 ];
 for(const [name,source,category,family,fvl] of rows){const r=T.classify(food(name,source));assert.equal(r.category,category,name);assert.equal(r.family,family,name);assert.equal(r.fvl.value,fvl,name);}
});

test('V90 pure animal fibre absence is labelled as an inference and never extends to mixed food',()=>{
 for(const name of ['Chicken, raw','Beef, roasted','Egg, chicken, whole','Cheddar cheese','Salmon, raw']){
  const r=T.classify(food(name));assert.deepEqual(r.logicalZeroFields,['fiber'],name);assert.match(r.logicalZeroReason,/stimata/);
 }
 for(const name of ['Chicken with vegetables','Beef in sauce','Egg salad','Cheese biscuit','Salmon, breaded'])assert.equal(T.classify(food(name)).logicalZeroFields,undefined,name);
});

test('V90 simple cereal foods use a disclosed FVL assumption without silently extending to filled breads',()=>{
 for(const name of ['Wholemeal wheat bread','Bread, white','Plain bagel']){
  const r=T.classify(food(name));assert.equal(r.category,'general',name);assert.deepEqual([r.fvl.value,r.fvl.min,r.fvl.max,r.fvl.estimated],[null,0,40,true],name);assert.match(r.reason,/stima/);
 }
 for(const name of ['Banana bread','Wholemeal bread filled with spinach','Bread, with raisins','Rice with vegetables'])assert.equal(T.classify(food(name)).fvl.value,null,name);
 assert.equal(T.classify(food('Pasta, plain, boiled')).fvl.value,0);
});

test('V90 later cream, butter, milk and oil ingredients never replace the primary food',()=>{
 const rows=[['Apple with cream','general','fruit:apple'],['Salmon with cream','general','fish:salmon'],['Rice with cream','general','cereal:rice'],['Beef with butter','red-meat','meat:beef'],['Salmon with milk','general','fish:salmon'],['Rice with milk','general','cereal:rice'],['Beef with olive oil','red-meat','meat:beef']];
 for(const [name,category,family] of rows){const r=T.classify(food(name));assert.equal(r.category,category,name);assert.equal(r.family,family,name);assert.equal(r.fvl.value,null,name);assert.equal(r.logicalZeroFields,undefined,name);}
 assert.equal(T.classify(food('Rice milk')).category,'beverage');
 assert.equal(T.classify(food('Orange juice')).category,'beverage');
});
