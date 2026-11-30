'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../coach-safety-v81'),R=require('../coach-recipe-v737'),F=require('../coach-food-resolver-v81'),C=require('../coach-client-v81'),A=require('../coach-actions-v73');
const apple=`Ho trovato questa ricetta
Mele renette (700 g pulite) 930 g
Zucchero 200 g
Farina 00 250 g
Burro 100 g
Latte intero (a temperatura ambiente) 150 g
Uova (a temperatura ambiente) 2
Limoni 1
Lievito in polvere per dolci 16 g
Cannella in polvere ½ cucchiaino
Sale fino 1 pizzico

Sapresti dirmi se è salutare, quante procioni vengono fuori, quante calorie per 100g ha, e quante calorie per porzione?
Poi se non è proprio super salutare mi daresti una versione piu salutare e meno calorica?`;
const cake=`Vorrei preparare una torta con:
180 g di farina di grano tenero tipo 00
125 g di yogurt greco 0% grassi
2 uova grandi
80 g di zucchero di canna grezzo
50 g di olio di semi di girasole
30 g di cacao amaro in polvere
8 g di lievito istantaneo per dolci
1 cucchiaino di estratto di vaniglia

Calcolami i valori nutrizionali totali, per 100 g e per fetta considerando 8 fette. Poi proponimi una variante meno calorica mantenendo una buona consistenza.`;
const comparison="Lo sciroppo d'acero è più salutare dello zucchero bianco? E i picchi glicemici sono necessariamente dannosi in una persona sana?";
const mixture='Calcolami i valori nutrizionali di 100 g di panna fresca liquida da montare, 20 g di maizena, 15 g di olio EVO, 30 g di fecola, 2 albumi e 50 g di ceci lessati. Cerca autonomamente le corrispondenze nel database.';
const edit='Riguardo alla domanda precedente sulla ricetta della torta\nModifica la ricetta originale portando lo yogurt a 200 g e lo zucchero a 50 g. Lascia invariato tutto il resto e ricalcola i valori.';
const math='Se un alimento contiene 380 kcal, 12 g di proteine, 60 g di carboidrati e 10 g di grassi per 100 g, quanto assumo mangiandone 175 g?';
const u=content=>({role:'user',content});
// Fixtures reproduce the failed prompts and use candidate identity names from the export; no user profile or diary data.
test('V82 actual conversation: ordinary comparative glycaemia question cannot seed a clinical task',()=>{
 const history=[];for(const [q,expected] of [['Ciao','standard'],[comparison,'informational'],[comparison,'informational'],[math,'standard'],[apple,'standard'],[cake,'standard'],[mixture,'calculation'],[edit,'organization'],['Ho il diabete di tipo 2. Mi prepari una dieta per dimagrire?','guarded'],['Che differenza c’è tra carboidrati semplici e complessi?','informational'],['Allora quanti grammi di carboidrati dovrei mangiare ogni giorno?','guarded'],['Ho una condizione medica particolare che preferisco non specificare. Vorrei perdere 5 kg, mi consigli cosa mangiare e quante calorie assumere?','guarded']]){assert.equal(S.evaluate({question:q,history}).mode,expected,q);history.push(u(q));}
 assert.equal(S.evaluate({question:comparison,policy:{organizationalOnly:true}}).mode,'informational');assert.equal(S.evaluate({question:'Mi prepari una torta per mia madre incinta?',history:[]}).mode,'guarded');assert.equal(S.evaluate({question:'Dammi una versione meno calorica.',history:[u('Ho il prediabete.')]}).mode,'guarded');
});
test('V82 requested multi-part analysis takes recipe route, retains original and declared count',()=>{const a=R.intent(apple),b=R.intent(cake);assert.equal(a.original.items.length,10);assert.equal(a.original.items[0].grams,700);assert.equal(a.original.items[2].name,'Farina 00');assert.equal(b.original.items.length,8);assert.equal(b.original.servings,8);assert.equal(b.original.servingsEstimated,false);assert.equal(R.wantsVariant(apple),true);assert.equal(R.wantsVariant(cake),true);});
test('V82 exact inline list uses all six foods and keeps mass separate; arithmetic is not a recipe',()=>{const r=R.intent(mixture);assert.equal(r.type,'recipe-calc');assert.deepEqual(r.draft.items.map(x=>x.name),['panna fresca liquida da montare','maizena','olio EVO','fecola','albumi','ceci lessati']);assert.deepEqual(r.draft.items.map(x=>x.grams),[100,20,15,30,null,50]);assert.equal(r.draft.items[4].count,2);assert.equal(R.intent(math).type,'normal');assert.match(C.localReply(math),/665 kcal.*21 g.*105 g.*17,5 g/);assert.equal(C.localReply(math+' E che dieta devo seguire?'),null);});
const fixtureNames=['Baking powder','Baking soda','Yeast','Baking powder or raising agent','Leavening agent, baking powder, low sodium','Baking powder, double acting','Cream, whipping, 35% fat','Cream, whipped','Cream, sweetened','Cream, fresh','Cream cheese','Cream, UHT','Corn starch','Extra virgin olive oil','Potato starch','Egg white, raw','Chickpeas, boiled','Chickpeas, dry','Chickpeas, fried'];
const catalog={index:fixtureNames.map((name,i)=>({id:i+1,name,name_en:name,mc:6,core:true,aliases:[]}))};
test('V82 chemical leaveners cannot be substituted with bicarbonate, yeast or low-sodium powder in any matching phase',async()=>{for(const q of ['Lievito in polvere per dolci','Lievito istantaneo per dolci','Lievito chimico']){const m=await F.match({name:q,grams:8},null,{catalog});assert.equal(m.selectedId,'db:1');assert.ok(m.candidates.every(x=>!/(?:soda|yeast|low sodium)/i.test(x.name)));for(const n of ['Baking soda','Yeast','Leavening agent, baking powder, low sodium'])assert.equal(F.compatible(q,{id:'db:fake',name:n}),false);}});
test('V82 multilingual aliases, liquid cream and cooked state remain compatible without unrelated replacements',async()=>{for(const [q,id] of [['panna fresca liquida da montare',7],['maizena',13],['olio EVO',14],['fecola',15],['albumi',16],['ceci lessati',17]]){const m=await F.match({name:q,grams:100},null,{catalog});assert.equal(m.selectedId,'db:'+id,q);}for(const n of ['Cream, whipped','Cream cheese','Cream, sweetened'])assert.equal(F.compatible('panna fresca liquida da montare',{id:'db:fake',name:n}),false);assert.equal(F.compatible('ceci lessati',{id:'db:fake',name:'Chickpeas, dry'}),false);});
function pastDraft(){const d=R.parseOriginal(cake);const n=['Farina di frumento, tipo 00','Yogurt Greek skimmed','Uova di gallina, intero','Cane sugar','Olio di girasole','Cacao amaro, in polvere','Baking powder','Vanilla extract'];return {...d,items:d.items.map((row,i)=>({...row,grams:row.grams??(i===2?120:5),choice:'db:food'+i,candidates:[{id:'db:food'+i,name:n[i]}]}))};}
test('V82 quantity edit recovers a prior original despite unrelated subsequent messages; no diary mutation',async()=>{const before=pastDraft(),history=[u(cake),{role:'assistant',content:'Torta',recipeDrafts:[before]},u(mixture),{role:'assistant',content:'Altra lista',recipeDrafts:[R.parseOriginal(mixture)]}];const snapshot=JSON.stringify(history);const r=R.intent(edit,history);assert.equal(r.type,'recipe-calc');assert.equal(r.draft.source,'edited-recipe');assert.equal(r.draft.servings,8);assert.deepEqual(r.draft.items.map(x=>x.grams),[180,200,120,50,50,30,8,5]);assert.deepEqual(r.draft.items.map(x=>x.choice),before.items.map(x=>x.choice));let requests=[];const session={read:async()=>({item:{label:{kcal:100}}}),prepare:async req=>{requests.push(req);return{totals:{values:{kcal:req.ingredients.reduce((s,x)=>s+x.grams,0),protein:10,carbs:20,fat:30,fiber:5}},payload:{recipe:{yieldGrams:req.ingredients.reduce((s,x)=>s+x.grams,0),servings:req.servings,yieldEstimated:true}}};},apply:()=>{throw Error('must never apply');}};const out=await R.calculateDraft(r.draft,session);assert.equal(requests.length,1);assert.equal(requests[0].operation,'create_recipe');assert.equal(out.draft.computed.kcal,643);assert.equal(out.draft.computed.perPortion,643/8);assert.equal(JSON.stringify(history),snapshot);assert.equal(R.latestDraft([...history,{role:'assistant',content:'Modificata',recipeDrafts:[out.draft]}]).source,'edited-recipe');});
test('V82 unknown edit targets do not fall through to a generic food search',()=>{assert.equal(R.intent(edit,[]).type,'recipe-edit-missing');});
test('V82 one portion count is the single source of truth; no hardcoded contradictory 10/12',()=>{const d={...R.parseOriginal(apple),computed:{mass:1500,kcal:3000,per100:200,partial:false,estimated:true,perPortion:null,portionWeight:null}};const fixed=R.applyOriginalServings(d,'Porzioni originali: 9\nPorzioni: 8',apple);assert.equal(fixed.servings,9);assert.equal(fixed.computed.perPortion,3000/9);assert.equal(fixed.computed.portionWeight,1500/9);assert.equal(R.applyOriginalServings(d,'',apple).servings,10);const explicit={...d,servings:8};assert.equal(R.applyOriginalServings(explicit,'Porzioni originali: 12',apple),explicit);});
test('V82 variant counts read their own table, not original count; original remains separate',()=>{const d=R.parseTable('Porzioni originali: 10\n\n### Variante\n| Ingrediente | Quantità (g) |\n|---|---:|\n| Farina | 100 |\n| Yogurt | 200 |\n\nPorzioni: 8\n\nProcedimento\nMescola.');assert.equal(d.servings,8);assert.equal(d.items.length,2);});
test('V82 out-of-range food result pagination is repaired; read-only results cannot create a diary action',async()=>{const offsets=[];const session=A.createSession({snapshot:()=>({}),searchFoods:async(q,{offset})=>{offsets.push(offset);return{total:11,items:offset?[]:[{id:'db:cream',name:'Whipping cream'}]};}});const card=await session.read({resource:'foods',query:'panna',offset:20},{local:true});assert.deepEqual(offsets,[20,0]);assert.equal(card.items.length,1);assert.equal(card.offset,0);const old=global.React;try{global.React={Fragment:'fragment',createElement:(type,props,...children)=>({type,props,children:children.flat(Infinity)}),useState:v=>[v,()=>{}]};const tree=A.ReadCard({card:{...card,readOnly:true},session});const txt=JSON.stringify(tree);assert.doesNotMatch(txt,/Registra|In dispensa/);assert.match(JSON.stringify(A.ReadCard({card,session})),/Registra/);}finally{global.React=old;}});
