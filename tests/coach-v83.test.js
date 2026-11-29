'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../coach-recipe-v737'),C=require('../coach-client-v81'),A=require('../coach-actions-v73'),U=require('../coach-usage-v737'),P=require('../coach-prompt-v81');
// Regression fixtures are anonymized excerpts/shape of the V8.2 live export; nutrient labels below are synthetic.
const original={name:'Ricetta originale',source:'user-text',servings:8,items:[{name:'Farina 00',grams:180,choice:'db:1',candidates:[{id:'db:1',name:'Farina di frumento, tipo 00'}]},{name:'Yogurt greco 0%',grams:125,choice:'db:2',candidates:[{id:'db:2',name:'Yogurt greco, 0% lipidi'}]},{name:'Zucchero',grams:80,choice:'db:3',candidates:[{id:'db:3',name:'Sugar, white'}]},{name:'Olio EVO',grams:50,choice:'db:4',candidates:[{id:'db:4',name:'Extra virgin olive oil'}]}]};
const appleAnswer=`**Valutazione della ricetta originale**

| Ingrediente | Quantità (g) |
|-------------|--------------|
| Mele renette | 700 |
| Zucchero | 200 |
| Farina 00 | 250 |
| Burro | 100 |

*Totale massa*: 1 576,3 g
*Totale kcal*: 2 951,5 kcal
*Porzioni originali*: **8** (stima culinaria)

## Versione più salutare e meno calorica

**Principali modifiche**
- Riduci lo zucchero.
- Sostituisci in parte la farina.

| Ingrediente | Quantità (g) |
|-------------|--------------|
| Mele renette | 700 |
| Zucchero di canna | 100 |
| Farina integrale | 200 |
| Farina di avena | 100 |
| Burro | 50 |

*Totale kcal* (approssimato): 2 200 kcal
*Porzioni originali*: **8**

### Procedimento (versione salutare)
Mescola. Cuoci a 180 °C.

**Nota**: le quantità di acqua possono cambiare.`;
const delta=`Ridurre gli zuccheri aggiunti e mantenere parte dell'olio può conservare la struttura.
Porzioni originali: 8
## Variante
| Riga | Ingrediente | Quantità (g) |
|---|---|---:|
| 2 | Yogurt greco 0% | 200 |
| 3 | Zucchero | 50 |
| 4 | Olio EVO | 30 |
| + | Farina di avena | 20 |

Porzioni: 8
### Procedimento
Mescola e cuoci.`;
test('V83 live two-table failure: heading survives intervening bullet list, variant chosen and original 8 portions parsed',()=>{const d=R.parseTable(appleAnswer,{variantOnly:true,originalDraft:original});assert.ok(d);assert.equal(d.name,'Variante');assert.deepEqual(d.items.map(x=>x.grams),[700,100,200,100,50]);assert.match(d.notes,/Mescola/);const a=R.applyOriginalServings({source:'user-text',computed:{mass:1576.3,kcal:2951.54,partial:false}},appleAnswer,'Quante porzioni?');assert.equal(a.servings,8);assert.equal(a.computed.perPortion,2951.54/8);const prose=C.recipeAnswer(appleAnswer,d);assert.doesNotMatch(prose,/2 951|2 200|Porzioni originali|\| Zucchero \| 200/);assert.match(prose,/Zucchero di canna \| 100 g/);});
test('V83 compact edit table clones unchanged ingredients and quantities; unchanged identities reused, original immutable',()=>{const before=JSON.stringify(original),d=R.parseTable(delta,{variantOnly:true,originalDraft:original});assert.ok(d.variantChanges);assert.deepEqual(d.items.map(x=>x.grams),[180,200,50,30,20]);assert.deepEqual(d.items.map(x=>x.choice||''),['db:1','db:2','db:3','db:4','']);assert.equal(d.servings,8);assert.equal(d.items[0].reuseVerified,true);assert.match(d.notes,/Mescola/);assert.equal(JSON.stringify(original),before);});
test('V83 invalid delta or ambiguous old table fails safely without interpreting an original as a variant',()=>{for(const t of [delta.replace('| 3 | Zucchero | 50 |','| 2 | Zucchero | 50 |'),delta.replace('| 3 | Zucchero | 50 |','| 8 | Zucchero | 50 |'),delta.replace('| 3 | Zucchero | 50 |','| 3 | Miele | 0 |'),delta.replace('| 3 | Zucchero | 50 |','| 3 | Zucchero o miele | 50 |')])assert.equal(R.parseTable(t,{variantOnly:true,originalDraft:original}),null);assert.equal(R.parseTable('## Ricetta originale\n| Ingrediente | Quantità (g) |\n|---|---|\n| Farina | 100 |\n| Zucchero | 20 |',{variantOnly:true,originalDraft:original}),null);const d=R.parseTable(delta.replace('| 3 | Zucchero | 50 |','| 3 | Zucchero | 0 |'),{variantOnly:true,originalDraft:original});assert.ok(!d.items.some(i=>i.name==='Zucchero'));const n=R.parseTable(delta.replace('| 3 | Zucchero | 50 |','| 3 | Miele | 50 |'),{variantOnly:true,originalDraft:original});assert.equal(n.items[2].name,'Miele');assert.equal(n.items[2].choice,undefined);});
test('V83 old unstructured substitutions without final quantities do not fabricate verified macros',()=>{const a='## Variante meno calorica\n| Modifica | Motivazione | Impatto |\n|---|---|---|\n| Yogurt 2% | Morbidezza | +10 kcal |\n| Zucchero 50 g | Dolcezza | -120 kcal |\n\nEnergia: ~1520 kcal';assert.equal(R.parseTable(a,{variantOnly:true,originalDraft:original}),null);assert.doesNotMatch(C.recipeAnswer(a,null),/1520|120 kcal/);});
function food(id,name,label){return {id,name,servingGrams:100,label};}
const foods={
 'db:1':food('f1','Sugar, white',{kcal:400,protein:null,carbs:100,fat:null,fiber:null}),
 'db:2':food('f2','Sugar, white',{kcal:399,protein:0,carbs:100,fat:0,fiber:0}),
 'db:3':food('f3','Wheat flour',{kcal:350,protein:10,carbs:70,fat:1,fiber:3}),
 'db:4':food('f4','Sugar, white',{kcal:400,protein:0,carbs:50,fat:20,fiber:0})
};
function setup(){let mutations=0,reads=[];const session=A.createSession({snapshot:()=>({revision:'test',today:'2026-11-29',foods:[],recipes:[],meals:[],profile:{}}),resolveFood:async id=>{reads.push(id);return foods[id];},commit:()=>{mutations++;throw Error('must not commit');}},()=>({}),()=>({}));return {session,reads,mutations:()=>mutations};}
const incomplete={name:'Test',servings:2,items:[{name:'Sugar, white',choice:'db:1',grams:100,candidates:[{id:'db:1',name:'Sugar, white'}]},{name:'Wheat flour',choice:'db:3',grams:200,candidates:[{id:'db:3',name:'Wheat flour'}]}]};
test('V83 per-nutrient missing coverage retains a known subtotal, never turns null into zero',async()=>{const {session,mutations}=setup();const r=await R.calculateDraft(incomplete,session);assert.equal(r.draft.computed.kcal,1100);assert.equal(r.draft.computed.nutrients.protein,null);assert.equal(r.draft.computed.knownNutrients.protein,20);assert.deepEqual(r.draft.computed.missingNutrients.protein,['Sugar, white']);assert.equal(r.draft.computed.coverage.protein,0.667);assert.equal(r.draft.computed.nutrients.carbs,240);assert.equal(r.draft.computed.perPortion,550);assert.equal(mutations(),0);});
test('V83 compatible complete DB alternative is preferred locally, inconsistent candidate rejected',async()=>{const {session,reads,mutations}=setup();const d={...incomplete,items:[{...incomplete.items[0],candidates:[...incomplete.items[0].candidates,{id:'db:4',name:'Sugar, white',safe:true},{id:'db:2',name:'Sugar, white',safe:true}]},incomplete.items[1]]};const r=await R.calculateDraft(d,session);assert.equal(r.draft.items[0].choice,'db:2');assert.equal(r.draft.computed.nutrients.protein,20);assert.equal(r.draft.computed.nutrients.fat,2);assert.equal(r.draft.computed.nutrients.fiber,6);assert.match(r.draft.items[0].matchAssumption,/più nutrienti documentati/);assert.equal(r.draft.computed.coverage.protein,1);assert.equal(r.proposal.payload.recipe.ingredients[0].foodId,'f2');assert.equal(d.items[0].choice,'db:1');assert.equal(mutations(),0);assert.ok(reads.includes('db:4'));});
test('V83 manual choice is not overwritten to gain coverage; alternative food remains unselected',async()=>{const {session}=setup();const d={...incomplete,items:[{...incomplete.items[0],manualChoice:true,candidates:[...incomplete.items[0].candidates,{id:'db:2',name:'Sugar, white',safe:true}]},incomplete.items[1]]};const r=await R.calculateDraft(d,session);assert.equal(r.draft.items[0].choice,'db:1');assert.equal(r.draft.computed.nutrients.protein,null);assert.equal(r.draft.computed.knownNutrients.protein,20);});
test('V83 old global aggregate remains intact; breakdown and historical residual reconcile without double counting',()=>{const date='2026-11-29',now=new Date(date+'T12:00Z');const data=U.parseBreakdown(['prompt','20000','completion','10000','cached','2000','calls','12','m:groq|openai/gpt-oss-20b:prompt','4000','m:groq|openai/gpt-oss-20b:completion','1000','m:groq|openai/gpt-oss-20b:calls','3','m:groq|qwen/qwen3.8-27b:prompt','3000','m:groq|qwen/qwen3.8-27b:completion','1000','m:groq|qwen/qwen3.8-27b:calls','4'],'coach-v8',now,{});const b=C.usageBreakdown(data,{total:7863,providers:[]},date);assert.equal(b.total,30000);assert.equal(b.attributed,9000);assert.equal(b.unattributed,21000);assert.equal(b.localTotal,7863);assert.equal(b.consistent,true);assert.equal(data.models.length,2);assert.equal(C.usageBreakdown({date,totalTokens:30000},{total:7863},date).unattributed,30000);});
test('V83 Redis per-model fields update in same EVAL, no new keys or second write; HGETALL read uses no AI',async()=>{const calls=[],env={UPSTASH_REDIS_REST_URL:'https://redis.example',UPSTASH_REDIS_REST_TOKEN:'fake'},now=new Date('2026-11-29T12:00Z'),fetcher=async(url,o)=>{const body=JSON.parse(o.body);calls.push(body);return {ok:true,json:async()=>({result:body[0]==='EVAL'?['100','50','0','1']:['prompt','100','completion','50','calls','1','m:groq|openai/gpt-oss-20b:prompt','100','m:groq|openai/gpt-oss-20b:completion','50']})};};const opts={env,now,fetcher,provider:'groq',providerModel:'openai/gpt-oss-20b'};await U.record('coach-v8',{prompt_tokens:100,completion_tokens:50},opts);assert.equal(calls.length,1);assert.equal(calls[0][0],'EVAL');assert.equal(calls[0][2],'1');assert.equal(calls[0].at(-1),'groq|openai/gpt-oss-20b');assert.match(calls[0][1],/HINCRBY.*p\.\.'prompt'/);const v=await U.readBreakdown('coach-v8',opts);assert.equal(v.totalTokens,150);assert.equal(v.models[0].prompt+v.models[0].completion,150);assert.equal(calls[1][0],'HGETALL');assert.equal(calls[0][3],calls[1][1]);});
test('V83 prompt asks compact variant deltas and rejects numerical inventions, with bounded instruction length',()=>{const s=P.build({question:'Ricetta e variante più leggera'});assert.match(s,/Riga=1\.\.N/);assert.match(s,/righe omesse invariate/);assert.match(s,/Niente kcal, macro, totali/);assert.ok(s.length<1900);});
