'use strict';
// Real React application, complete bundled food catalogue and local arithmetic.
// Only provider responses are synthetic; this test makes no provider requests.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
process.env.NUTRITRACE_JSDOM ||= path.join(__dirname,'qa-runtime/node_modules/jsdom');
process.env.NUTRITRACE_REACT_VENDOR ||= path.join(__dirname,'qa-runtime/node_modules');
const {setup,wait,until}=require('./dom-v73.cjs');
const APP=path.resolve(__dirname,'..'),OUT=process.env.NUTRITRACE_QA_OUTPUT||path.join(APP,'../audit/qa-dom-recipe-v89.json');
const question='Ho una ricetta di brownie con 150 g di cioccolato fondente, 100 g di burro, 2 uova, 150 g di zucchero, 60 g di farina e 30 g di cacao. Vorrei ridurre le calorie di almeno il 30% a parità di peso mantenendo il più possibile gusto e consistenza. Analizza la ricetta originale, proponi una variante con quantità precise, confronta le calorie e spiegami i compromessi tecnologici.';
const firstVariant=`## Variante
| Riga | Ingrediente | Quantità (g) |
| --- | --- | --- |
| 1 | cioccolato fondente | 150 |
| 2 | burro | 30 |
| 3 | yogurt greco (0 % fett) | 20 |
| 4 | uova (2 uova) | 100 |
| 5 | zucchero | 90 |
| 6 | xilitolo | 60 |
| 7 | farina | 60 |
| 8 | cacao | 30 |

> **Nota**: la somma è 560 g, quindi il peso rimane identico a quello originale.

### Procedimento
Mescola gli ingredienti e cuoci. La minore quantità di burro modifica la consistenza.`;
const revisedVariant=`## Variante rivista
| Ingrediente | Quantità (g) |
| --- | --- |
| cioccolato fondente | 50 |
| burro | 10 |
| yogurt greco 0% | 210 |
| uova | 100 |
| zucchero | 40 |
| farina | 150 |
| cacao | 30 |

### Procedimento
Mescola gli ingredienti e cuoci. Questa proposta modifica il rapporto tra cioccolato, grassi, yogurt e farina; la consistenza va verificata in cucina.`;
const report={version:'8.9',generatedAt:new Date().toISOString(),scope:'Actual React events, production food catalogue and local recipe calculations; synthetic provider replies only.',checks:[],limitations:['Does not evaluate live model quality, deployment, account quotas or actual cooking results.','Does not verify browser layout or service-worker update lifecycle.']};
const apps=[];
const usage=(phase,prompt=120,completion=100)=>({usage:{promptTokens:prompt,completionTokens:completion,cachedTokens:0},providerCalls:[{provider:'groq',model:'synthetic-recipe-fixture',phase,status:'ok',startedAt:new Date().toISOString(),usage:{prompt_tokens:prompt,completion_tokens:completion}}]});
async function fixture({ignoreRevision=false}={}){
 const a=await setup();apps.push(a);await a.nav('Coach AI');
 a.messages=()=>{const data=a.stored('nutritrace_coach_threads_v3');return data?.threads?.find(t=>t.id===data.active)?.messages||[];};
 a.last=()=>a.messages().at(-1);
 a.api=()=>a.requests.filter(r=>r.path==='/api/coach-chat'&&!r.body?.usageOnly);
 a.chats=()=>a.api().filter(r=>!r.body.semanticV8&&!r.body.extractV81);
 a.semantics=()=>a.api().filter(r=>r.body.semanticV8);
 a.baseline={foods:JSON.stringify(a.stored('nutritrace_foods')),recipes:JSON.stringify(a.stored('nutritrace_recipes_v5')),logs:JSON.stringify(a.logs()),profile:JSON.stringify(a.profile())};
 a.w.__coachReply=body=>{
  if(body.usageOnly)return {appUsage:null,reference:null};
  if(body.semanticV8)return {items:body.semanticV8.map(job=>{
   assert.match(job.name,/xilitolo/i,'Only the actual unresolved xylitol identity needs semantics');
   const index=job.candidates.findIndex(name=>/^Xylitol \(E967\)$/i.test(name));
   return index>=0?{i:job.i,candidate:index,confidence:'high',matchType:'equivalent'}:{i:job.i,queries:['Xylitol (E967)'],confidence:'high',matchType:'equivalent'};
  }),...usage('semantic',80,30)};
  assert.ok(!body.extractV81&&!body.inventoryInterpretV89,'Recipe is not routed to image or inventory interpretation');
  const revision=String(body.question||'').includes('Verifica locale della proposta');
  if(revision){assert.equal(body.noTools,true);assert.ok(body.recipeContextV81?.items?.length===6);assert.ok(body.history?.some(m=>m.role==='assistant'&&/cioccolato fondente/.test(m.content)));}
  else assert.equal(body.question,question);
  assert.ok(a.chats().length<=2,'At most the initial generation and one revision');
  return {answer:revision&&!ignoreRevision?revisedVariant:firstVariant,toolCalls:[],finishReason:'stop',...usage('chat')};
 };
 await a.click(a.q('.coach-consents-v8 input'));
 a.send=async text=>{
  const length=a.messages().length;await a.input(a.q('textarea[aria-label="Messaggio al Coach"]'),text);await a.submit(a.q('.coach-composer'),40);
  await until(()=>!a.q('.coach-wait')&&a.messages().length>=length+2,'Recipe turn finishes',30000);await wait(70);
  assert.equal(a.last()?.role,'assistant');assert.deepEqual(a.errors,[]);return a.last();
 };
 a.assertUnchanged=()=>{for(const [key,storage] of [['foods','nutritrace_foods'],['recipes','nutritrace_recipes_v5'],['logs','nutritrace_logs'],['profile','nutritrace_profile_v23']])assert.equal(JSON.stringify(a.stored(storage)),a.baseline[key],key+' must remain unchanged without confirmation');};
 return a;
}
async function check(name,run){try{await run();report.checks.push({name,status:'PASS'});console.log('PASS '+name);}catch(error){report.checks.push({name,status:'FAIL',error:error.stack});process.exitCode=1;console.error('FAIL '+name+'\n'+error.stack);}}
const compact=d=>({source:d.source,mass:d.computed?.mass,kcal:d.computed?.kcal,partial:d.computed?.partial,items:d.items.map(i=>({name:i.name,grams:i.grams,choice:i.choice,missing:i.detailError||i.nutritionUnavailable}))});
let succeeded;
(async()=>{
 await check('Exported 540 g variant is revised once to a verified 590 g variant using real food data',async()=>{
  const a=await fixture();const m=await a.send(question);
  assert.equal(a.chats().length,2,'One automatic revision follows the initial response');
  assert.ok(a.semantics().length<=2);assert.ok(a.api().length<=4);
  assert.equal(m.recipeDrafts.length,2,'A revision replaces its failed draft; it must not duplicate the original or add a third card');
  const [original,variant]=m.recipeDrafts;assert.equal(original.items.length,6);assert.equal(original.computed.mass,590);assert.equal(variant.computed.mass,590);assert.equal(original.computed.partial,false);assert.equal(variant.computed.partial,false);
  assert.ok(original.items.every(i=>i.choice!=='db:30838'),'Cacao must not become the Portuguese fish');
  const outcome=a.w.NutriTraceCoachRecipeTargetsV89.evaluate(question,original,variant);assert.equal(outcome.met,true);assert.ok(outcome.actualReduction>=30);
  assert.equal(m.incomplete,false);assert.notEqual(m.failureCode,'COACH_RECIPE_TARGET_NOT_MET');assert.ok(m.recipePresentationV89);
  assert.match(m.content,/Obiettivo verificato/);assert.doesNotMatch(m.content,/560\s*g|la somma è 560|Obiettivo non raggiunto/);
  assert.equal((m.actions||[]).length,0,'Recipes are still reviewable drafts, not saved results');
  const traced=m.providerTrace.reduce((n,c)=>n+(c.usage?.prompt_tokens||0)+(c.usage?.completion_tokens||0),0);assert.equal(m.aiUsage.prompt+m.aiUsage.completion,traced);assert.equal(m.aiUsage.apiAttempts,a.api().length);
  a.assertUnchanged();succeeded=a;report.success={drafts:m.recipeDrafts.map(compact),outcome,chatCalls:a.chats().length,semanticCalls:a.semantics().length,endpointCalls:a.api().length,reportedFixtureTokens:traced};
 });
 await check('Ignoring the target twice stops the loop and preserves truthful failure feedback',async()=>{
  const a=await fixture({ignoreRevision:true}),m=await a.send(question);
  assert.equal(a.chats().length,2);assert.ok(a.api().length<=4,'Semantic work is bounded independently of recipe revision');
  assert.equal(m.recipeDrafts.length,2);const [original,variant]=m.recipeDrafts;assert.equal(original.computed.mass,590);assert.equal(variant.computed.mass,540);assert.equal(variant.computed.partial,false);
  assert.equal(m.failureCode,'COACH_RECIPE_TARGET_NOT_MET');assert.equal(m.incomplete,true);assert.match(m.content,/Obiettivo non raggiunto/);assert.match(m.content,/590/);assert.match(m.content,/540/);assert.doesNotMatch(m.content,/560\s*g|Obiettivo verificato/);
  assert.equal(a.w.NutriTraceCoachRecipeTargetsV89.evaluate(question,original,variant).met,false);
  await wait(100);assert.equal(a.chats().length,2,'No third automatic attempt');a.assertUnchanged();
  report.failedTarget={drafts:m.recipeDrafts.map(compact),chatCalls:a.chats().length,semanticCalls:a.semantics().length,endpointCalls:a.api().length,failureCode:m.failureCode};
 });
 await check('Editing the actual variant card refreshes the comparison and clears stale success text locally',async()=>{
  const a=succeeded;assert.ok(a&&a.last()?.recipeDrafts?.length===2,'Successful scenario must be available');
  const beforeCalls=a.api().length,originalBefore=JSON.stringify(a.last().recipeDrafts[0]);
  const lastMessage=a.all('.coach-messages .coach-message.assistant').at(-1),cards=a.all('.coach-recipe-v737',lastMessage);assert.equal(cards.length,2);
  const card=cards[1],outer=a.q('.coach-recipe-detail-v738',card);await a.click(a.q('summary',outer));
  const ingredient=a.q('.coach-ingredient-summary-v738',card);await a.click(a.q('details > summary',ingredient));
  await a.input(a.q('input[type="number"]',ingredient),'550');await a.click(a.button('Ricalcola dopo le modifiche',card));
  await until(()=>a.last().recipeDrafts[1]?.computed?.mass===1090,'Updated recipe calculation reaches the persisted conversation',20000);await wait(70);
  const m=a.last();assert.equal(JSON.stringify(m.recipeDrafts[0]),originalBefore);assert.match(m.content,/1090|1[.\s]090/);assert.match(m.content,/Obiettivo non raggiunto/);assert.doesNotMatch(m.content,/Obiettivo verificato/);
  assert.match(m.content,/\| cioccolato fondente \| 550 g \|/,'the message ingredient table reflects the edited card');
  assert.doesNotMatch(m.content,/\| cioccolato fondente \| 50 g \|/,'the old ingredient quantity cannot remain in the message');
  assert.equal((m.content.match(/\| Ingrediente \| Quantità \|/g)||[]).length,1,'one current ingredient table');
  assert.equal((m.content.match(/I valori nutrizionali verificati, le stime e le fonti sono nelle schede qui sotto\./g)||[]).length,1,'one current verification footer');
  assert.equal(m.failureCode,'COACH_RECIPE_TARGET_NOT_MET');assert.equal(m.incomplete,true);assert.equal(a.api().length,beforeCalls,'Editing quantities and recalculating is local');a.assertUnchanged();assert.deepEqual(a.errors,[]);
  report.editedTarget={mass:m.recipeDrafts[1].computed.mass,failureCode:m.failureCode,extraProviderCalls:a.api().length-beforeCalls};
 });
 report.status=report.checks.every(c=>c.status==='PASS')?'PASS':'FAIL';
 report.apps=apps.map(a=>({errors:a.errors,warnings:[...new Set(a.warnings)],api:a.api().map(r=>({phase:r.body.semanticV8?'semantic':'chat',revision:String(r.body.question||'').startsWith('Verifica locale della proposta')})),last:a.last()?{content:a.last().content,incomplete:a.last().incomplete,failureCode:a.last().failureCode,recipeDrafts:a.last().recipeDrafts?.map(compact)}:null}));
 fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(report,null,2));
 console.log(JSON.stringify({status:report.status,checks:report.checks.length,output:OUT}));for(const a of apps)a.dom.window.close();
})().catch(error=>{console.error(error.stack);process.exitCode=1;for(const a of apps)a.dom.window.close();});
