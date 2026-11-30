'use strict';
// Actual app, React state/events and 38k-row bundled DB. Provider replies and
// image decoding/canvas are fixtures; this does not measure live model quality.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setup,wait,until}=require('./dom-v73.cjs');
const recipe=`Ho trovato questa ricetta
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

Sapresti dirmi se è salutare, quante porzioni vengono fuori, quante calorie per 100g ha, e quante calorie per porzione?
Poi se non è proprio super salutare mi daresti una versione più salutare e meno calorica?`;
const variant=`È un dolce ricco di zucchero e burro; la quantità consumata conta. Ecco una variante da confrontare con il calcolo originale.

Porzioni originali: 8
Suddivisione stimata e modificabile.

## Torta di mele — variante

| Ingrediente | Quantità (g) |
|---|---:|
| Mele | 700 |
| Farina 00 | 250 |
| Zucchero | 80 |
| Burro | 50 |
| Latte scremato | 150 |
| Uova | 100 |

Porzioni: 8

Procedimento: mescola gli ingredienti e cuoci in forno. Il peso dopo cottura va misurato.`;
const usage=(phase,prompt,completion)=>({usage:{promptTokens:prompt,completionTokens:completion,cachedTokens:0},providerCalls:[{provider:'groq',model:phase==='vision'?'vision-fixture':'text-fixture',phase,status:'ok',startedAt:new Date().toISOString(),usage:{prompt_tokens:prompt,completion_tokens:completion}}]});
(async()=>{
 const a=await setup(),{w,q,all,click,input,submit,stored,nav}=a;
 const report={version:'8.1',generatedAt:new Date().toISOString(),scope:'Real React application, real bundled DB, mocked provider responses and image canvas.',checks:[],limitations:['No live model quality/token/quota measurement','No real browser visual/device camera validation','Image codec and canvas mocked; actual attachment pipeline and UI exercised']};
 const beforeRecipes=stored('nutritrace_recipes_v5').length;
 const beforePersonal=Object.fromEntries(Object.keys(a.personal).map(k=>[k,w.localStorage.getItem(k)]));
 const messages=()=>stored('nutritrace_coach_threads_v3').threads.find(t=>t.id===stored('nutritrace_coach_threads_v3').active).messages;
 const api=()=>a.requests.filter(r=>r.path==='/api/coach-chat'&&!r.body?.usageOnly);
 const send=async text=>{await input(q('textarea[aria-label="Messaggio al Coach"]'),text);await submit(q('.coach-composer'),30);await until(()=>!q('.coach-wait'),'Coach finishes',30000);await wait(50);};
 async function check(name,fn){await fn();assert.deepEqual(a.errors,[]);report.checks.push({name,status:'PASS'});console.log('PASS '+name);}
 try{
  await nav('Coach AI');
  w.__coachReply=body=>{
   if(body.usageOnly)return {appUsage:null,reference:null};
   if(body.semanticV8)return {items:body.semanticV8.map(j=>j.name==='Cannella in polvere'?{i:j.i,grams:1.3,confidence:'high',assumption:'Mezzo cucchiaino, stima di collaudo'}:j.name==='Sale fino'?{i:j.i,grams:.5,queries:['table salt'],confidence:'high',assumption:'Pizzico, stima di collaudo'}:{i:j.i,confidence:'low',queries:[]}),...usage('semantic',150,80)};
   if(body.extractV81)return {attachmentText:'Mele 700 g\nFarina 00 250 g\nZucchero 80 g',attachmentUncertainties:[],...usage('vision',2200,90)};
   return {answer:body.question===recipe?variant:'Informazione generale: le fibre sono componenti degli alimenti.',toolCalls:[],finishReason:'stop',...usage('chat',300,150)};
  };
  await check('Coach mounts, plus and microphone coexist; standalone greeting uses zero AI calls',async()=>{
   assert.ok(q('button[aria-label="Aggiungi foto o file"]'));assert.ok(q('button[aria-label="Detta a voce"]'));
   await send('Ciao!');assert.equal(api().length,0);assert.equal(messages().at(-1).localOnly,true);
   assert.doesNotMatch(q('.coach-usage-v737').textContent,/—|\//);
  });
  // Select base consent only. Semantic work must also function without optional
  // extra-provider consent; neither user source sharing nor health is enabled.
  await click(q('.coach-consents-v8 input'));
  await check('Exact incident recipe: only unresolved fields sent; edible mass and both verified cards preserved',async()=>{
   const n=api().length;await send(recipe);const calls=api().slice(n),sem=calls.filter(x=>x.body.semanticV8),chat=calls.filter(x=>!x.body.semanticV8);
   assert.equal(sem.length,1);assert.deepEqual(sem[0].body.semanticV8.map(x=>x.name),['Cannella in polvere','Sale fino']);
   assert.equal(chat.length,1);assert.equal(chat[0].body.history.length,0);assert.equal(chat[0].body.recipeContextV81.items[0].grams,700);assert.equal(chat[0].body.collaborativeV8,undefined);
   const m=messages().at(-1);assert.equal(m.incomplete,false);assert.equal(m.recipeDrafts.length,2);assert.match(m.content,/quantità consumata conta/);
   const d=m.recipeDrafts[0];assert.equal(d.items[0].grams,700);assert.equal(d.items[2].name,'Farina 00');assert.equal(d.computed.partial,false);assert.ok(d.items.every(i=>i.choice&&i.grams>0));assert.equal(d.servings,8);assert.equal(d.servingsEstimated,true);assert.equal(d.computed.perPortion,d.computed.kcal/8);
   const skim=m.recipeDrafts[1].items.find(i=>i.name==='Latte scremato');assert.ok(skim.choice);assert.doesNotMatch(skim.candidates.find(c=>c.id===skim.choice).name,/yogurt|powder|polvere/i);
   assert.equal(m.aiUsage.prompt+m.aiUsage.completion,680);assert.equal(m.aiUsage.apiAttempts,2);assert.equal(all('.coach-token-detail-v81').length,1);
   report.recipe={inputItems:d.items.length,localIdentitiesBeforeSemantic:9,semanticRows:sem[0].body.semanticV8.length,endpointRequests:calls.length,originalMass:d.computed.mass,originalKcal:d.computed.kcal,fixtureReportedTokens:680};
  });
  await check('Usage popup reports input/output and per-provider trace without a fictitious unified quota',async()=>{
   await click(q('.coach-usage-v737'));assert.ok(q('[aria-label="Consumo AI"]'));assert.match(q('.coach-usage-modal-v81').textContent,/680 token rendicontati/);assert.match(q('.coach-usage-modal-v81').textContent,/text-fixture/);await click(q('.coach-usage-modal-v81 .coach-close-v738'));
  });
  async function attach(file){const el=q('input[type="file"][aria-label="Seleziona foto o file"]');Object.defineProperty(el,'files',{configurable:true,value:[file]});el.dispatchEvent(new w.Event('change',{bubbles:true}));await until(()=>!q('.coach-attachment-status-v81'),'Attachment preparation finishes',10000);await wait(50);assert.ok(q('.coach-attachment-v81'),q('.coach-error')?.textContent);}
  await check('Text file extraction and direct transcription remain local and spend zero AI tokens',async()=>{
   const n=api().length;await attach(new File(['Mele 700 g\nFarina 00 250 g'],'ricetta.txt',{type:'text/plain'}));await send('Trascrivi il testo');assert.equal(api().length,n);assert.match(messages().at(-1).content,/Mele 700 g/);assert.equal(messages().at(-1).localOnly,true);
  });
  await check('Photo is read once; follow-up reuses text and stores no image bytes in chat/export state',async()=>{
   w.createImageBitmap=async()=>({width:2400,height:1600,close(){}});w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){},fillRect(){}});w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/jpeg;base64,/9j/2Q==';
   const n=api().length;await attach(new File([new Uint8Array([255,216,255,224,0,16,74,70,73,70,0,1,0,0,255,217])],'ricetta.jpg',{type:'image/jpeg'}));await send('Trascrivi il testo');
   assert.equal(api().length,n+1);assert.equal(api().at(-1).body.extractV81,true);assert.equal(api().at(-1).body.externalV8,false);assert.equal(messages().at(-1).aiUsage.prompt+messages().at(-1).aiUsage.completion,2290);
   assert.doesNotMatch(JSON.stringify(stored('nutritrace_coach_threads_v3')),/data:image|base64/);
   await send('Spiega la differenza fra gli ingredienti della foto');assert.equal(api().length,n+2);const follow=api().at(-1).body;assert.equal(follow.attachmentsV81,undefined);assert.equal(follow.privateV81,true);assert.match(JSON.stringify(follow.history),/Mele 700 g/);assert.doesNotMatch(JSON.stringify(follow),/data:image|base64/);
  });
  await check('Prior local diabetes declaration survives prompt pruning, blocks advice and allows information',async()=>{
   const n=api().length;await send('Ho il prediabete, fammi una dieta');assert.equal(api().length,n);assert.equal(messages().at(-1).localOnly,true);
   await send('Mi fai una torta più leggera?');assert.equal(api().length,n);assert.match(messages().at(-1).content,/professionista/);
   await send('Che cosa sono le fibre?');assert.equal(api().length,n+1);const b=api().at(-1).body;assert.equal(b.careProtectedV81,true);assert.equal(b.noTools,true);assert.deepEqual(b.context,{});assert.deepEqual(b.history,[]);assert.equal(b.memoryEnabled,undefined);assert.match(messages().at(-1).content,/Informazione generale/);
  });
  await check('All operations leave the existing user nutrition data unchanged',async()=>{for(const[k,v]of Object.entries(beforePersonal))assert.equal(w.localStorage.getItem(k),v);assert.equal(stored('nutritrace_logs').length,a.seed.recordCount);assert.equal(stored('nutritrace_recipes_v5').length,beforeRecipes);});
  report.status='PASS';
 }catch(e){report.status='FAIL';report.failure=e.stack;report.lastDrafts=messages()?.at(-1)?.recipeDrafts?.map(d=>({computed:d.computed,calculationError:d.calculationError,items:d.items.map(i=>({name:i.name,choice:i.choice,grams:i.grams,detailError:i.detailError,nutritionUnavailable:i.nutritionUnavailable}))}));report.domExcerpt=w.document.body.textContent.slice(-4500);console.error(e.stack);process.exitCode=1;}
 finally{report.errors=a.errors;report.warnings=a.warnings;report.apiSummary=api().map(r=>({phase:r.body.semanticV8?'semantic':r.body.extractV81?'vision':'chat',ingredients:r.body.semanticV8?.map(x=>x.name)}));const output=process.env.NUTRITRACE_QA_OUTPUT||path.join(__dirname,'../docs/qa-dom-v81.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks.length,errors:a.errors.length}));a.dom.window.close();}
})();
