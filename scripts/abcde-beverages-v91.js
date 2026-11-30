'use strict';
// Build-time reference densities. These are explicit family estimates, never a
// measured density or a change to the source food's 100-g nutrient declaration.
const SOURCE='https://www.fao.org/fileadmin/templates/food_composition/documents/density_DB_v2_0_01.pdf';
const ALGORITHM='https://www.santepubliquefrance.fr/sites/default/files/rdd/document/FAQ-updatedAlgo-V11.pdf';
const DAIRY='https://www.fao.org/4/i0980e/i0980e00.pdf';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9%]+/g,' ').trim();
const has=(s,r)=>r.test(s);
function density(value,min,max,reference,source=SOURCE){return {value,min,max,estimated:true,ruleId:'fao-density-reference-v91',source,reference,reason:'Densità di riferimento per '+reference+' (fonte FAO), non misurata per questo record. L’intervallo è uno scenario NutriTrace di sensibilità alla variante e alla temperatura, non un intervallo di confidenza.'};}
function enrich(record){
 const original=record.meta||{};
 if(original.category!=='beverage'||original.excluded||original.water)return original;
 const name=String(record.food?.officialName||record.food?.name||''),text=norm(name),head=norm(name.replace(/^beverages?\s*,\s*/i,'').replace(/\([^()]*\)/g,' ').split(/[,;]/)[0]),meta={...original};
 const prepared=has(text,/\b(?:brewed|espresso|expresso|prepared|reconstituted|diluted|ready to drink|ready prepared|infusion|infuso|bevanda pronta)\b/);
 if(has(text,/\b(?:unprepared|undiluted|dilute to taste|to be diluted)\b/))return original;
 // "Prepared commercially" describes manufacture, not necessarily dilution.
 const reconstituted=has(text,/\b(?:reconstituted|diluted|ready to drink|ready prepared|prepared with (?:tap |drinking |hot |cold )?water|ricostituito|diluito)\b/)||has(text,/\bfrom concentrate\b/)&&has(text,/\b(?:chilled|bottled|canned)\b/);
 if(has(text,/\b(?:dehydrated|dry mix|dry powder|concentrated|concentrate|powder|powdered|syrup|cordial)\b/)&&!reconstituted)return original;
 const solid=has(text,/\b(?:cereal|porridge|oatmeal|flakes|biscuit|cake|bread|muffin|ice cream|sauce|soup|solids and liquid|juice pack|water pack|cream topping|whitener)\b/);
 if(solid)return original;
 const tea=has(text,/\b(?:tea|te|the|tee)\b/),coffee=has(text,/\b(?:coffee|caffe|kaffee|espresso|expresso)\b/);
 const added=has(text,/\b(?:milk|cream|latte|panna|sugar|honey|syrup|sweetened|sweetener|aspartame|sucralose|stevia|acesulfame|saccharin|fruit|juice|chocolate|cocoa|mocha|latte macchiato|cappuccino|sorbet|smoothie)\b/);
 const infusionWords=new Set('beverage beverages tea te the tee coffee caffe kaffee espresso expresso brewed prepared instant powder powdered dry mix decaffeinated decaf black green white red herb herbs herbal chamomile peppermint mint rooibos hibiscus regular only unsweetened without caffeine from leaves leaf filtered filter tap municipal distilled drinking hot cold boiling plain water with in restaurant commercially'.split(' '));
 const plainInfusion=(tea||coffee)&&prepared&&!added&&text.split(' ').every(word=>infusionWords.has(word));
 const juice=has(head,/\b(?:juice|succo|jus|saft)\b/)&&!has(head,/\b(?:tea|coffee|water|jelly|lolly|lollies|candy|ice|cereal|porridge|smoothie|shot)\b/),juiceDrink=has(text,/\b(?:drink|beverage|cocktail|nectar|nectare|nettare|cordial|diluted with water)\b/);
 const fruitMatches=['apple|mela|apfel|pomme','orange|arancia|apfelsine','grape|uva|raisin','lemon|limone','lime','pineapple|ananas','carrot|carota','pear|pera','cranberry','grapefruit','ginger|zenzero','mango','peach|pesca','tomato|pomodoro','raspberry','strawberry'].filter(pattern=>new RegExp('\\b(?:'+pattern+')\\b').test(text)).length;
 const singleFruit=fruitMatches===1&&!has(text,/\b(?:blend|mixed|mixture|and|with|con|avec)\b/);
 const dairyMilk=has(text,/\b(?:milk|latte|milch|lait)\b/)&&!has(text,/\b(?:soy|soya|soja|oat|almond|coconut|rice|hazelnut|non dairy|whitener|evaporated|condensed|concentrated)\b/);
 if(!meta.density){
  if(plainInfusion)meta.density=density(1,.99,1.01,tea?'tè in infusione':'caffè preparato');
  else if(has(text,/\b(?:iced tea|ice tea|tea iced)\b/))meta.density=density(1.03,1.00,1.06,'tè pronto da bere');
  else if(juice&&!juiceDrink){
   if(singleFruit&&has(text,/\b(?:apple|mela|apfel|pomme)\b/))meta.density=density(1.04,1.02,1.07,'succo di mela');
   else if(singleFruit&&has(text,/\b(?:orange|arancia|apfelsine)\b/))meta.density=density(1.038,1.02,1.07,'succo di arancia');
   else if(singleFruit&&has(text,/\b(?:grape|uva|raisin)\b/))meta.density=density(1.06,1.03,1.09,'succo di uva');
   else meta.density=density(1.06,1.00,1.15,'succhi pronti da bere; valore rappresentativo della famiglia');
  }else if(juice&&juiceDrink)meta.density=density(1.04,1.00,1.12,'bevande a base di succo pronte da bere');
  else if(has(text,/\b(?:soy|soya|soja)\b/)&&has(text,/\b(?:drink|beverage|milk|bevanda|boisson)\b/))meta.density=density(1.08,1.00,1.12,'bevanda di soia');
  else if(has(text,/\b(?:milk shake|milkshake|frappe)\b/))meta.density=density(1,.96,1.10,'frappè a base di latte');
  else if(dairyMilk&&has(text,/\b(?:chocolate|cocoa|cioccolato|kakao)\b/))meta.density=density(1.056,1.02,1.09,'latte al cioccolato');
  else if(has(text,/\b(?:buttermilk|latticello|babeurre)\b/))meta.density=density(1.022,1.00,1.05,'latticello');
  else if(dairyMilk&&has(text,/\b(?:acidophilus|cultured|fermented)\b/))meta.density=density(1.01,.98,1.06,'latte fermentato');
  else if(dairyMilk&&has(text,/\b(?:goat|capra|chevre|ziege)\b/))meta.density=density(1.03,1.02,1.05,'latte di capra; peso specifico di riferimento a 20 °C, FAO Milk Testing 2009, allegato 3',DAIRY);
  else if(has(text,/\b(?:carbonated|soft drink|soda|cola|tonic water|lemonade)\b/)){
   if(has(text,/\b(?:diet|zero|sugar free)\b/))meta.density=density(.988,.98,1.03,'bibita a ridotto contenuto energetico');
   else if(has(text,/\btonic\b/))meta.density=density(1.02,1.00,1.05,'acqua tonica');
   else meta.density=density(1.04,1.00,1.08,'bibita pronta da bere');
  }
 }
 // Infer absence only from a positively identified simple preparation. Sugar
 // free, low calorie, or a missing ingredient list never means NNS absent.
 if(typeof meta.sweeteners?.value!=='boolean'){
  if(plainInfusion||(juice&&!juiceDrink&&meta.fvl?.value===100&&!has(text,/\b(?:sugar|honey|syrup|sweetened|sweetener|aspartame|sucralose|stevia|acesulfame|saccharin|diet|low calorie|reduced sugar|sugar free)\b/)))meta.sweeteners={value:false,estimated:true,source:ALGORITHM,reason:'Assenza di edulcoranti ipotizzata per una preparazione semplice identificata (infusione o succo puro), non dedotta da zero zuccheri né da un elenco ingredienti mancante.'};
 }
 if(plainInfusion)meta.fvl={value:0,min:0,max:0,estimated:true,source:ALGORITHM,reason:'Infusione semplice: foglie o caffè estratti non sono una quota di frutta, verdura o legumi qualificante.'};
 return meta;
}
module.exports={enrich,SOURCE,ALGORITHM,DAIRY};
