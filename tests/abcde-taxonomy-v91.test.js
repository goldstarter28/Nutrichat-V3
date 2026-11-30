'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('../scripts/abcde-taxonomy-v90.js');
const food=(name,category='',extra={})=>({id:'sample',masterId:'sample',officialName:name,name,masterCategory:category,...extra});
const classify=(name,category='',extra={})=>T.classify(food(name,category,extra));

test('V91 dairy descriptors recover plain ricotta and cream without zeroing their proteins or fats',()=>{
 for(const name of ['Cheese, ricotta, with whole milk','Cheese, ricotta, with partly skimmed milk','Yogourt, goat, plain','Quark, with skimmed milk','Cream, whipped','Panna montata','Vispgrädde fett 40%']){
  const r=classify(name);assert.equal(r.fvl.value,0,name);assert.deepEqual(r.logicalZeroFields,['fiber'],name);assert.match(r.logicalZeroReason,/stimata/);assert.ok(r.logicalZeroSource);
 }
 assert.equal(classify('Yogourt, goat, plain').category,'general');
 assert.equal(classify('Cheese, ricotta, with whole milk').category,'cheese');
 assert.equal(classify('Cream, whipped').category,'fats-nuts-seeds');
 for(const name of ['Yogurt with fruit','Ricotta with inulin','Cream with guar gum','Yogurt with resistant starch','Cream with cocoa'])assert.equal(classify(name).logicalZeroFields,undefined,name);
});

test('V91 isolated nutrient absence is transparent and never implies vinegar has no protein',()=>{
 for(const name of ['Vinegar, distilled','Wine vinegar','Aceto di vino','Vinegar, cider']){
  const r=classify(name);assert.equal(r.category,'general',name);assert.equal(r.fvl.value,0,name);assert.deepEqual(r.logicalZeroFields,['fat','saturatedFat','fiber']);assert.match(r.logicalZeroSource,/matvaretabellen/);
 }
 for(const name of ['Balsamic vinegar','Vinegar, unfiltered, with mother','Vinegar dressing','Apple vinegar drink'])assert.equal(classify(name).logicalZeroFields,undefined,name);
 const oil=classify('Olive oil');assert.deepEqual(oil.logicalZeroFields,['protein','sugar','fiber']);assert.ok(!oil.logicalZeroFields.includes('saturatedFat'));
 assert.deepEqual(classify('White sugar').logicalZeroFields,['protein','fat','saturatedFat','fiber']);
 assert.equal(classify('Sugar with inulin').logicalZeroFields,undefined);
});

test('V91 structural metadata never overwrites a source field or a source missing-value state',()=>{
 const f=food('Cheese, ricotta, with whole milk','Dairy and Egg Products',{label:{fiber:null,protein:11.2},labelProvenance:{fiber:{status:'trace_only'}},ingredients:''});
 const before=JSON.stringify(f);Object.freeze(f.label);Object.freeze(f.labelProvenance.fiber);Object.freeze(f.labelProvenance);Object.freeze(f);
 const r=T.classify(f);assert.equal(JSON.stringify(f),before);assert.equal(f.label.fiber,null);assert.equal(f.labelProvenance.fiber.status,'trace_only');assert.equal(r.grade,undefined);
 // Permission to infer is metadata; the core separately decides whether source
 // provenance permits it. An ingredient contradicting absence removes permission.
 assert.equal(classify('Ricotta','',{ingredients:'milk, inulin'}).logicalZeroFields,undefined);
 assert.equal(classify('Yogurt, plain','',{ingredients:'milk, cherry puree'}).fvl.value,null);
 assert.equal(classify('Ricotta','',{ingredients:'milk, hazelnuts'}).logicalZeroFields,undefined);
 assert.equal(classify('Vinegar, distilled','',{ingredients:'vinegar, spices'}).logicalZeroFields,undefined);
 assert.equal(classify('Olive oil','',{ingredients:'olive oil, soy protein'}).logicalZeroFields,undefined);
});

test('V91 base recipe assumptions use an equivalent FVL band, never an invented point percentage',()=>{
 for(const name of ['Plain croissant','Vanilla ice cream','Chocolate custard','Cereal, ready to eat, with almonds','Porridge, oats, cooked with milk','Rice pudding']){
  const r=classify(name);assert.equal(r.category,'general',name);assert.deepEqual([r.fvl.value,r.fvl.min,r.fvl.max,r.fvl.estimated],[null,0,40,true],name);assert.match(r.fvl.reason,/Ipotesi locale/);
 }
 for(const name of ['Banana bread','Carrot cake','Oat cereal with raisins','Porridge with fruit','Bread filled with spinach','Almond cake with apple puree','Cereal, ready to eat, fruit juice sweetened corn flakes']){
  const r=classify(name);assert.equal(r.fvl.value,null,name);assert.equal(r.fvl.max,100,name);
 }
});

test('V91 category exceptions apply to the product and never a later ingredient',()=>{
 for(const name of ['Burrito with cheese','Taco, beef, cheese','Cereal, ready to eat, with almonds','Wafer with milk and hazelnut cream','Doughnut with cream','Cream of wheat'])assert.equal(classify(name).category,'general',name);
 assert.equal(classify('Cream of tartar').category,'general');
 assert.equal(classify('Peanut butter').category,'fats-nuts-seeds');
 assert.equal(classify('Cream cheese').category,'cheese');
 assert.equal(classify('Coffee cream').category,'beverage');
});

test('V91 nuts roasted in oil remain nuts; updated oil FVL exception is narrow',()=>{
 for(const name of ['Almonds, oil roasted','Peanuts, roasted in oil','Walnuts, dry roasted','Pumpkin seeds, roasted']){
  const r=classify(name);assert.equal(r.category,'fats-nuts-seeds',name);assert.match(r.family,/^(?:nut|seed):/);
 }
 assert.equal(classify('Almonds, oil roasted').fvl.value,null);
 for(const name of ['Olive oil','Avocado oil','Soya oil'])assert.equal(classify(name).fvl.value,100,name);
 for(const name of ['Rapeseed oil/canola oil','Walnut oil','Sunflower oil'])assert.equal(classify(name).fvl.value,0,name);
 assert.equal(classify('Mixed oil, olive and rapeseed').fvl.value,null);
 for(const name of ['Coconut flour','Almond flour','Sesame powder'])assert.equal(classify(name).category,'fats-nuts-seeds',name);
 for(const name of ['Apple powder','Carrot powder','Chickpea flour'])assert.equal(classify(name).fvl.value,0,name);
 assert.equal(classify('Raisins, dried').fvl.value,100);
});

test('V91 solid foods do not become beverages from water, milk or juice ingredients',()=>{
 for(const name of ['Apricot, canned halves with skin, water pack, solids and liquid','Cereal, ready to eat, fruit juice sweetened corn flakes','Porridge, oats, prepared with water','Jelly, made with juice','Lollies, with real fruit juice','Ice lolly, with fruit juice','Bun low fat milk','Dulce de leche (caramelized milk)'])assert.equal(classify(name).category,'general',name);
 const spinach=classify('Swamp cabbage (skunk cabbage, water convulvolus), raw');assert.equal(spinach.category,'general');assert.equal(spinach.fvl.value,100);
 const star=classify('Star apple or milk fruit, raw');assert.equal(star.category,'general');assert.equal(star.fvl.value,100);
 for(const name of ['Cereal drink','Rice milk','Milkshake with vanilla ice cream','Yogurt drink'])assert.equal(classify(name).category,'beverage',name);
});

test('V91 plain liquid milk is recognized before its animal species and flavours revoke plain assumptions',()=>{
 for(const name of ['Goat milk, whole','Milk, goat, raw','Whole goat milk','Sheep milk']){
  const r=classify(name);assert.equal(r.category,'beverage',name);assert.equal(r.fvl.value,0);assert.equal(r.density,undefined,name);
 }
 for(const name of ['Milk, flavoured','Milk drink with banana','Milk with beetroot, apple and lime']){
  const r=classify(name,'Beverages');assert.equal(r.category,'beverage',name);assert.equal(r.fvl.value,null,name);assert.notEqual(r.sweeteners?.value,false,name);assert.equal(r.density,undefined,name);
 }
 assert.equal(classify('Cultured milk, banana, Skyr').category,'general');
 assert.equal(classify('Goat meat in milk sauce','Meat').category,'red-meat');
});

test('V91 juice dilution, sweetening and use as an ingredient never inherit pure-juice 100 percent',()=>{
 for(const name of ['Grape juice, frozen concentrate, sugar and vitamin C added, diluted','Fruit juice, sugar added','Black tea (infusion) with lemon juice and sugar','MINERAL WATER WITH JUICE','Juice, diluted, with little sugar']){
  const r=classify(name,'Beverages');assert.equal(r.category,'beverage',name);assert.equal(r.fvl.value,null,name);assert.equal(r.fvl.max,100,name);
 }
 assert.equal(classify('Fruit juice diluted (average, 60% juice - 40% water), no sugar added').fvl.value,60);
 assert.equal(classify('Juice, diluted with water (ratio 1:1)').fvl.value,50);
 assert.equal(classify('Orange juice').fvl.value,100);
 assert.equal(classify('Apple juice, from concentrate').fvl.value,100);
});

test('V91 negative sweetener declarations do not become evidence that a sweetener is present',()=>{
 for(const name of ['Apple juice, without aspartame','Tea, brewed, not sweetened with aspartame','Drink, without aspartame and sucralose','Drink, no artificial sweetener'])assert.notEqual(classify(name,'Beverages').sweeteners?.value,true,name);
 for(const name of ['Tea with aspartame and without added sugar','Drink without sugar and with aspartame','Drink with sucralose'])assert.equal(classify(name,'Beverages').sweeteners.value,true,name);
 for(const name of ['Diet drink','Sugar free drink'])assert.equal(classify(name,'Beverages').sweeteners.value,null,name);
});

test('V91 unknown meat species and red-meat proportions remain explicit alternative branches',()=>{
 for(const name of ['Sausage, pork and chicken','Sausage, grilled','Falukorv']){
  const r=classify(name,'Meat');assert.equal(r.category,null,name);assert.deepEqual(r.categoryCandidates,['general','red-meat']);assert.match(r.reason,/20%/);
 }
 assert.equal(classify('Nöt ryggbiff rå','Kött').category,'red-meat');
 assert.equal(classify('Gris kotlett rå','Kött').category,'red-meat');
 assert.equal(classify('Ham, cooked').category,'red-meat');
 assert.equal(classify('Turkey ham').category,'general');
 assert.equal(classify('Beef, breaded','Meat').category,'red-meat');
 assert.equal(classify('Chicken, breaded','Poultry').category,'general');
 assert.equal(classify('Salmon, breaded','Fish').category,'general');
 assert.equal(classify('Beef with rice','Meat').category,'general');
 assert.equal(classify('Hamburger with beef and cheese','Fast Foods').category,'general');
});

test('V91 additional species and culinary families do not conflate powders, nuts, spices or preparations',()=>{
 for(const name of ['Pike, raw','Ling, raw','Tilapia, steamed','Sturgeon, raw'])assert.equal(classify(name).category,'general',name);
 for(const name of ['Starfruit, raw','Pomelo, raw','Greengage, raw'])assert.equal(classify(name).fvl.value,100,name);
 for(const name of ['Ginger, fresh','Cinnamon, ground','Capers','Soy protein isolate'])assert.equal(classify(name).fvl.value,0,name);
 assert.equal(classify('Cinnamon, ground').logicalZeroFields,undefined);
 assert.equal(classify('Raw rice').family,'cereal:rice');assert.equal(classify('Cooked rice').family,'cereal:rice');
 assert.equal(classify('Raw rice').fvl.value,0);assert.equal(classify('Cooked rice with beans').fvl.value,null);
});

test('V91 audit regressions retain whole dishes, animal fats and dairy commodities',()=>{
 for(const name of ['Macaroni and cheese, canned entree','Egg pasta Tortelloni (ricotta and spinach filling) dried','Egg pasta with four cheeses','Roll white hard with cheese, ham, egg and vegetables','Scrambled eggs with ham, prepared','Flour omelette with bacon, prepared','Spaghetti and meatballs, restaurant prepared','Beans, baked, canned, with wieners','Meat stock with diced egg custard','Beef stock canned','Meat lasagne, prepared','Meat loaf with tomato sauce, mashed potatoes and peas']){
  const r=classify(name,'Mixed Dishes');assert.equal(r.category,'general',name);assert.equal(r.categoryCandidates,undefined,name);
 }
 for(const name of ['Fish oil, cod liver','Oil, fish','Pork, separable fat, raw','Veal, fat, raw','Beef tallow/fat','Veal kidney fat, deep-frozen','Butter blend, with cooked ham'])assert.equal(classify(name).category,'fats-nuts-seeds',name);
 for(const name of ['Meatless, bacon','Wiener (frankfurter), meatless','Vegetarian meat loaf or patty'])assert.equal(classify(name).category,'general',name);
 assert.equal(classify('Cream, cereal (half and half), 10% M.F.','Dairy and Egg Products').category,'fats-nuts-seeds');
 assert.equal(classify('Cottage cheese, with natural yoghurt').category,'cheese');
 assert.equal(classify('Salmon-cream cheese with dill weed').category,'cheese');
 assert.equal(classify("Goat's milk min. 3 % fat").category,'beverage');
 assert.equal(classify('Poultry, mechanically deboned, raw','Poultry Products').category,'general');
 assert.equal(classify('Coffee substitute, cereal grain beverage, powder','Beverages').excluded!==undefined,true);
 assert.equal(classify('Natural barbecue sausage, in pig intestine, cooked').category,null);
 assert.equal(classify('Cheddar cheese, vegetarian rennet').category,'cheese');
});

test('V91 independent audit closes ambiguous cream, nut coatings, dairy heads and infant scope',()=>{
 assert.equal(classify('Yoghurt smoothie, with banana, strawberries and muesli').category,'beverage');
 for(const name of ['Potato pockets with cream cheese filling','Baguette, coarse, with cheese and ham'])assert.equal(classify(name).category,'general',name);
 for(const name of ['Chocolate-nut cream','Vanilla cream simple','Peanuts, chocolate covered','Mjölkchoklad med hasselnötter','Nougat with peanuts and chocolate']){
  const r=classify(name);assert.equal(r.category,null,name);assert.deepEqual(r.categoryCandidates,['general','fats-nuts-seeds'],name);assert.equal(r.logicalZeroFields,undefined,name);
 }
 assert.equal(classify('Chocolate cream with gelatine and rum').category,'general');
 assert.equal(classify('Vanilla cream, whipped').category,'fats-nuts-seeds');
 assert.deepEqual(classify('Sausage made from poultry and pork').categoryCandidates,['general','red-meat']);
 assert.equal(classify('Egg pate').category,'general');
 assert.equal(classify('Fresh goat’s cheese, spreadable').category,'cheese');
 assert.equal(classify('Yogurt butter').category,'fats-nuts-seeds');
 assert.equal(classify('Cream, table (coffee), 18% M.F.').category,'beverage');
 assert.ok(classify('Whey protein powder','Toidulisandid, ilma lisatud suhkruta').excluded);
 assert.ok(classify('Breakfast cereal porridge, wheat and rye, 8+ months').excluded);
 assert.equal(classify('Cheddar cheese, matured 18 months').excluded,undefined);
});

test('V91 beverages require positive product identity before processing or packing liquids',()=>{
 const rows=[['Squash, summer, zucchini in tomato juice, canned','general'],['Game meat, water buffalo, raw','red-meat'],['Game meat, water buffalo, roasted','red-meat'],['Roll, dinner, plain, homemade, with 2% milk','general'],['Icing (frosting), white, fluffy, dry mix, prepared with water','general'],['Soy protein concentrate (prepared with acid and water wash)','general'],['Nuts, coconut milk, liquid expressed from grated meat and water','fats-nuts-seeds'],['Nuts, coconut milk, raw, pressed from pulp and water','fats-nuts-seeds']];
 for(const [name,category] of rows){const r=classify(name);assert.equal(r.category,category,name);assert.equal(r.excluded,undefined,name);assert.equal(r.density,undefined,name);}
 for(const name of ['Orange juice','Fruit juice','Carrot juice','Almond milk','Milk, goat','Beverages, coffee, brewed','Water, bottled','Coconut drink','Coconut water'])assert.equal(classify(name).category,'beverage',name);
 for(const name of ['Milk powder','Coffee beans, roasted','Apple juice concentrate'])assert.ok(classify(name).excluded,name);
});
