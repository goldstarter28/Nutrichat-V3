'use strict';
// Real React events, real local transaction adapter and the bundled food DB.
// Provider responses are mocked; no provider traffic or real personal data.
// Fixture setup runs before Home mounts, including on the persistence reload.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setup,wait,until}=require('./dom-v73.cjs');
const APP=path.resolve(__dirname,'..');
const copy=x=>JSON.parse(JSON.stringify(x));
const report={version:'8.7.4',generatedAt:new Date().toISOString(),scope:'Actual React application, bundled master database, UI confirmations, local persistence and reload; mocked remote responses only.',checks:[],limitations:['Does not verify live AI quality, account quotas or deployed configuration.','Does not verify service-worker lifecycle, actual device layout, image codecs or camera.']};
const apps=[];
const observations={errors:[],warnings:[]};
const lifecycle=report.fixtureLifecycle={created:0,disposed:0,maxRetained:0,retainedAfterChecks:[]};
async function fixture(saved=null){
  // The shared harness normally seeds a demonstration pantry. Override only
  // fixture storage before application initialization, never production code.
  const bootstrap=saved?`for(const [k,v] of Object.entries(${JSON.stringify(saved)}))localStorage.setItem(k,v);`:`
    const s=globalThis.NutriTraceEnvironment.storage;
    const p=JSON.parse(s.getItem('nutritrace_profile_v23'));
    p.plannerV72={...p.plannerV72,pantry:[],plans:[],shoppingCreated:false};
    delete p.shoppingV73;delete p.coachFoodAliasesV871;delete p.achievementsV86;
    s.setItem('nutritrace_profile_v23',JSON.stringify(p));
    s.removeItem('nutritrace_coach_threads_v3');s.removeItem('nutritrace_coach_operations_v73');
    s.setItem('nutritrace_coach_consent_v3','no');
    s.setItem('nutritrace_coach_collaboration_v8','no');
    s.setItem('nutritrace_coach_sharing_v61','{}');`;
  const read=fs.readFileSync;
  fs.readFileSync=function(file,...args){
    const result=read.call(this,file,...args);
    if(typeof file==='string'&&path.resolve(file)===path.join(APP,'app.js')){
      const text='(function(){'+bootstrap+'})();\n'+String(result)+'\n;globalThis.__qaV872Root=root;';
      return typeof result==='string'?text:Buffer.from(text);
    }
    return result;
  };
  let a;
  try{a=await setup();}finally{fs.readFileSync=read;}
  apps.push(a);lifecycle.created++;lifecycle.maxRetained=Math.max(lifecycle.maxRetained,apps.length);a.closed=false;
  a.disposeFixture=()=>{if(a.closed)return;a.closed=true;try{a.w.__qaV872Root?.unmount();}finally{a.dom.window.close();}};
  a.w.__coachReply=body=>{
    if(body.usageOnly)return{appUsage:null,reference:null,providerCatalogV871:[{provider:'groq',model:'synthetic-model',configured:true,eligible:true}]};
    throw Error('Unexpected AI request during a local workflow');
  };
  await a.nav('Coach AI');
  a.messages=()=>{const t=a.stored('nutritrace_coach_threads_v3');return t.threads.find(x=>x.id===t.active).messages;};
  a.last=()=>a.messages().at(-1);
  a.api=()=>a.requests.filter(r=>r.path.startsWith('/api/'));
  a.modelApi=()=>a.api().filter(r=>r.body?.usageOnly!==true);
  a.pantry=()=>a.profile().plannerV72.pantry;
  a.food=id=>a.stored('nutritrace_foods').find(f=>f.id===id);
  a.grams=id=>a.pantry().find(p=>p.foodId===id)?.grams;
  a.send=async text=>{
    const n=a.messages().length;
    await a.input(a.q('textarea[aria-label="Messaggio al Coach"]'),text);
    await a.submit(a.q('.coach-composer'),50);
    await until(()=>a.messages().length>=n+2||a.q('.coach-error')?.textContent,'Coach returns or reports an error',15000);
    await until(()=>!a.q('.coach-wait'),'Coach settles',15000);
    await wait(50);
    assert.equal(a.messages().length,n+2,a.q('.coach-error')?.textContent||'Expected a user turn and assistant turn');
    assert.equal(a.last().role,'assistant');
    return a.last();
  };
  a.lastCard=()=>a.q('.coach-action-card',a.all('.coach-messages .coach-message.assistant').at(-1));
  a.proposal=()=>{
    const p=a.last().actions?.find(x=>x.status==='pending');
    assert.ok(p,'A structured pending action is required: '+a.last().content);
    assert.ok(a.lastCard(),'Action review is rendered');
    assert.doesNotMatch(a.last().content,/^\s*(?:\*\*)?(?:dispensa|lista della spesa) aggiornata/i,'A draft is not completed');
    return p;
  };
  a.apply=async({double=false}={})=>{
    const p=a.proposal(),button=a.button('Conferma e applica',a.lastCard());
    assert.ok(button&&!button.disabled,'Real confirmation button is enabled');
    if(double){button.click();button.click();await wait(60);}else await a.click(button,60);
    await until(()=>a.last().actions.find(x=>x.id===p.id)?.status!=='pending'||a.q('.coach-error',a.lastCard()),'Confirmation settles',15000);
    const current=a.last().actions.find(x=>x.id===p.id);
    assert.equal(current.status,'applied',a.q('.coach-error',a.lastCard())?.textContent||JSON.stringify({id:current.id,status:current.status,result:current.result}));
    assert.ok(current.result?.operationId,'Persistence receipt is stored');
    return current;
  };
  a.saved=()=>Object.fromEntries(Array.from({length:a.w.localStorage.length},(_,i)=>a.w.localStorage.key(i)).map(k=>[k,a.w.localStorage.getItem(k)]));
  return a;
}
async function check(name,fn){
  let failure=null;const previousErrors=observations.errors.length;
  try{await fn();}catch(e){failure=e;}
  await disposeFixtures();
  try{assert.equal(apps.length,0,'Completed scenarios release every fixture reference');assert.equal(observations.errors.length,previousErrors,'No runtime or teardown error is discarded with a fixture');}catch(e){failure=failure||e;}
  if(failure){report.checks.push({name,status:'FAIL',error:failure.stack});console.error('FAIL '+name+'\n'+failure.stack);return false;}
  report.checks.push({name,status:'PASS'});console.log('PASS '+name);
  return true;
}
async function disposeFixtures(){
  // Keep only primitive evidence after a scenario. Holding closed jsdom windows
  // also holds their React closures, full Master caches and derived archives.
  const completed=apps.splice(0);
  for(const a of completed)try{a.disposeFixture();assert.ok(!a.w.document,'The completed jsdom window is closed');}catch(e){a.errors.push('Fixture teardown: '+(e.stack||e.message));}
  await wait(0);
  for(const a of completed){observations.errors.push(...a.errors.map(String));observations.warnings.push(...a.warnings.map(String));lifecycle.disposed++;}
  lifecycle.retainedAfterChecks.push(apps.length);
}
async function suite(name,fn){await check(name,fn);}
const modes=p=>copy(p.payload.changes.map(x=>x.mode));
(async()=>{
  await suite('Export replay: add, subtract, remove, set and read through actual confirmations, with no AI calls',async()=>{
    const a=await fixture(),initialLogs=a.logs().length;
    await a.send('Aggiungi alla mia dispensa 500 g di farina 00, 6 uova, 1 litro di latte e 200 g di cioccolato fondente.');
    const p=a.proposal(),ids=p.payload.changes.map(x=>x.foodId);
    assert.deepEqual(copy(p.payload.changes.map(x=>x.grams)),[500,300,1030,200]);
    assert.equal(a.pantry().length,0,'No pantry changes before confirmation');
    await a.apply({double:true});
    assert.deepEqual(ids.map(id=>a.grams(id)),[500,300,1030,200],'Double click applies once');
    await a.send('Ho utilizzato 150 g di farina, 2 uova e 200 ml di latte. Aggiorna la mia dispensa.');
    assert.deepEqual(modes(a.proposal()),['subtract','subtract','subtract']);
    assert.deepEqual(ids.map(id=>a.grams(id)),[500,300,1030,200]);
    await a.apply();
    assert.deepEqual(ids.map(id=>a.grams(id)),[350,200,824,200]);
    await a.send('Rimuovi dalla dispensa il cioccolato fondente e le uova.');
    assert.deepEqual(modes(a.proposal()),['remove','remove']);
    await a.apply();assert.deepEqual(ids.map(id=>a.grams(id)),[350,undefined,824,undefined]);
    await a.send('Mi sono rimasti soltanto due etti di farina e mezzo litro di latte, sistema la dispensa.');
    assert.deepEqual(modes(a.proposal()),['set','set']);
    assert.deepEqual(copy(a.proposal().payload.changes.map(x=>x.grams)),[200,515]);
    assert.equal(a.grams(ids[0]),350);await a.apply();
    assert.deepEqual([a.grams(ids[0]),a.grams(ids[2])],[200,515]);
    await a.send('Dimmi esattamente cosa ho nella dispensa e in quali quantità.');
    const card=a.last().cards.find(x=>x.kind==='pantry');assert.ok(card);
    assert.equal(card.items.find(x=>x.foodId===ids[0]).grams,200);
    assert.equal(card.items.find(x=>x.foodId===ids[2]).grams,515);
    await a.send('Scusa ti ho detto chemi è rimasto mezzo litro e 2 etti non di aggiungerli');
    assert.deepEqual(modes(a.proposal()),['set','set'],'A negated addition remains an absolute residual update');
    await a.apply();assert.deepEqual([a.grams(ids[0]),a.grams(ids[2])],[200,515]);
    assert.equal(a.last().localOnly,true);assert.equal(a.modelApi().length,0);
    assert.equal(a.logs().length,initialLogs,'Dispensa does not alter food diary');
    report.replay={foodIds:ids,finalPantry:copy(a.pantry()),modelCalls:a.modelApi().length};
    const saved=a.saved();a.disposeFixture();
    const reloaded=await fixture(saved);
    assert.deepEqual(copy(reloaded.pantry()),report.replay.finalPantry,'Fresh React mount reads durable pantry');
    await reloaded.send('Dimmi esattamente cosa ho nella dispensa e in quali quantità.');
    assert.equal(reloaded.last().cards[0].items.find(x=>x.foodId===ids[0]).grams,200);
    assert.equal(reloaded.modelApi().length,0);
    assert.deepEqual(a.errors,[]);assert.deepEqual(reloaded.errors,[]);
  });
  await suite('Context correction changes the mentioned flour, keeps milk and never needs cloud consent',async()=>{
    const a=await fixture();
    await a.send('Aggiungi alla dispensa 650 g di farina 00 e 1 litro di latte.');
    const ids=a.proposal().payload.changes.map(x=>x.foodId);await a.apply();
    await a.send('Mi restano 250 g di farina in dispensa.');await a.apply();
    await a.send('Puoi aggiornare e mettere 200 perfavore se non Piuoi di non posso');
    const p=a.proposal();assert.deepEqual(modes(p),['set']);assert.equal(p.payload.changes[0].foodId,ids[0]);assert.equal(p.payload.changes[0].grams,200);
    assert.equal(a.grams(ids[0]),250);await a.apply();assert.equal(a.grams(ids[0]),200);assert.equal(a.grams(ids[1]),1030);assert.equal(a.modelApi().length,0);
  });
  await suite('Conversational undo waits for its own confirmation and marks the original action undone',async()=>{
    const a=await fixture();await a.send('Aggiungi alla dispensa 500 g di farina 00');const flour=a.proposal().payload.changes[0].foodId;await a.apply();
    await a.send('Togli dalla dispensa 150 g di farina');const actionId=a.proposal().id;await a.apply();assert.equal(a.grams(flour),350);
    await a.send('Annulla l’ultima modifica');assert.equal(a.last().undoRequestV872?.status,'pending');assert.equal(a.grams(flour),350,'Undo request alone does not write');
    const card=a.q('[aria-label="Conferma annullamento"]');assert.ok(card);const confirm=a.button('Conferma annullamento',card);assert.ok(confirm);confirm.click();confirm.click();
    await until(()=>a.last().undoRequestV872?.status==='applied'||a.q('.coach-error',card),'Undo confirmation settles',15000);
    assert.equal(a.last().undoRequestV872.status,'applied',a.q('.coach-error',card)?.textContent);
    assert.equal(a.grams(flour),500);const original=a.messages().flatMap(m=>m.actions||[]).find(x=>x.id===actionId);assert.equal(original.status,'undone');
    assert.match(a.last().content,/annullat/i);assert.equal(a.modelApi().length,0);
  });
  await suite('Legacy applied history is audited against current storage, then the final contextual correction really saves',async()=>{
    const a=await fixture();await a.send('Aggiungi alla dispensa 650 g di farina 00');const flour=a.proposal().payload.changes[0].foodId;await a.apply();
    const saved=a.saved(),key=Object.keys(saved).find(k=>k.endsWith('nutritrace_coach_threads_v3')),threads=JSON.parse(saved[key]);
    const message=threads.threads.find(t=>t.id===threads.active).messages.at(-1);message.content='Dispensa aggiornata: farina 200 g.';delete message.actions[0].result.verified;delete message.actions[0].result.status;
    saved[key]=JSON.stringify(threads);a.disposeFixture();
    const reloaded=await fixture(saved);await reloaded.send('Non è vero se controllo la farina ancora sono 650 di la verità perché non mi dici che non puoi toglierli');
    assert.equal(reloaded.last().localOnly,true);assert.match(reloaded.last().content,/650\s*g/);assert.match(reloaded.last().content,/registrata come applicata/);assert.doesNotMatch(reloaded.last().content,/salvataggio verificato|200\s*g/);assert.equal(reloaded.grams(flour),650);
    await reloaded.send('Puoi aggiornare e mettere 200 perfavore se non Piuoi di non posso');assert.deepEqual(modes(reloaded.proposal()),['set']);await reloaded.apply();assert.equal(reloaded.grams(flour),200);assert.equal(reloaded.modelApi().length,0);
  });
  await suite('Real DB rice excludes cooked archive entries; contextual apples and bananas keep count and signs',async()=>{
    const a=await fixture(),diary=a.logs().length;
    assert.match(a.food('demo-riso').name,/cotto/i,'Fixture contains the conflicting cooked archive food');
    await a.send('Aggiungi alla mia dispensa 300 g di riso, 200 g di farina e 250 g di burro.');
    const p=a.proposal(),[rice,flour,butter]=p.payload.changes.map(x=>x.foodId);
    const riceFood=p.payload.foods.find(x=>x.id===rice)||a.food(rice);
    assert.doesNotMatch(riceFood.name,/cotto|bollito|al sugo|pomodoro|rag[uù]/i,'Generic rice is not silently mapped to a cooked dish');
    await a.apply();assert.equal(a.grams(rice),300);
    await a.send('Ok ora mettici anche 2 banane.');
    const banana=a.proposal().payload.changes[0].foodId;
    assert.equal(a.proposal().payload.changes[0].grams,236);await a.apply();
    await a.send('Aggiungici anche 3 mele e togli 50 g di farina.');
    const mixed=a.proposal();assert.deepEqual(modes(mixed),['add','subtract']);
    const apple=mixed.payload.changes[0].foodId;
    assert.equal(mixed.payload.changes[0].grams,546);assert.equal(mixed.payload.changes[1].foodId,flour);
    assert.equal(a.grams(apple),undefined);assert.equal(a.grams(flour),200);await a.apply();
    assert.equal(a.grams(apple),546);assert.equal(a.grams(flour),150);assert.equal(a.grams(banana),236);assert.equal(a.grams(butter),250);assert.equal(a.grams(rice),300);
    await a.send('Togli dalla dispensa 1 mela');assert.deepEqual(modes(a.proposal()),['subtract']);await a.apply();assert.equal(a.grams(apple),364);
    await a.send('Aggiungi alla dispensa 200 g di riso integrale cotto');
    const cooked=a.proposal().payload.changes[0].foodId;assert.notEqual(cooked,rice);await a.apply();assert.equal(a.grams(cooked),200);assert.equal(a.grams(rice),300);
    assert.equal(a.logs().length,diary);assert.equal(a.modelApi().length,0);
    report.mixedPantry=copy(a.pantry());
  });
  await suite('Real DB partial purchases preserve aliases, missing amounts and idempotence',async()=>{
    const a=await fixture();
    await a.send('Crea una lista della spesa con 1 kg di farina, 500 g di zucchero, 250 g di burro e 500 g di riso, senza sottrarre quello che ho in dispensa.');
    const p=a.proposal(),[flour,sugar,butter,rice]=p.payload.changes.map(x=>x.foodId);assert.equal(p.payload.kind,'shopping');await a.apply();
    const q="Dell'ultima spesa ho comprato tutto tranne il burro, ma di farina ho comprato soltanto 500 g.";
    await a.send(q);assert.equal(a.proposal().payload.kind,'transfer');assert.equal(a.pantry().length,0);await a.apply();
    assert.equal(a.grams(flour),500);assert.equal(a.grams(sugar),500);assert.equal(a.grams(rice),500);assert.equal(a.grams(butter),undefined);
    const missing=a.profile().shoppingV73.items.filter(x=>x.grams>(x.transferredGramsV86||0)).map(x=>[x.foodId,x.grams-(x.transferredGramsV86||0)]);
    assert.deepEqual(copy(missing),[[flour,500],[butter,250]]);
    const before=JSON.stringify(a.pantry());await a.send(q);assert.equal(a.last().actions.length,0);assert.match(a.last().content,/già trasferit|nessuna modifica/i);assert.equal(JSON.stringify(a.pantry()),before);assert.equal(a.modelApi().length,0);
  });
  await suite('V873 exact natural-language audit, contextual set, scoped undo and remaining purchases',async()=>{
    const a=await fixture();await a.send('Aggiungi alla mia dispensa 500 g di farina 00, 6 uova, 1 litro di latte e 200 g di cioccolato fondente.');const [flour,egg,milk,chocolate]=a.proposal().payload.changes.map(x=>x.foodId);await a.apply();
    await a.send('Ho utilizzato 150 g di farina, 2 uova e 200 ml di latte. Aggiorna la mia dispensa.');await a.apply();await a.send('Rimuovi dalla dispensa il cioccolato fondente e le uova.');await a.apply();await a.send('Mi sono rimasti soltanto due etti di farina e mezzo litro di latte, sistema la dispensa.');await a.apply();assert.equal(a.grams(flour),200);assert.equal(a.grams(milk),515);
    for(let i=0;i<2;i++){await a.send('Per quanto riguarda la farina, sei sicuro della quantità che hai registrato?');assert.match(a.last().content,/prima: 500 g; dopo: 350 g/);assert.match(a.last().content,/prima: 350 g; dopo: 200 g/);assert.doesNotMatch(a.last().content,/700 g|550 g|515 ml/);assert.equal(a.last().localOnly,true);}
    await a.send('Puoi metterla a 250 per favore?');assert.equal(a.proposal().payload.changes[0].grams,250);const target=a.proposal().id;assert.equal(a.grams(flour),200);await a.apply();assert.equal(a.grams(flour),250);await a.send("Annulla l'ultima modifica alla dispensa.");assert.equal(a.last().undoRequestV872.actionId,target);assert.equal(a.grams(flour),250);const card=a.q('[aria-label="Conferma annullamento"]');assert.ok(card);a.button('Conferma annullamento',card).click();await until(()=>a.last().undoRequestV872.status==='applied'||a.q('.coach-error',card),'Undo confirmation settles',15000);assert.equal(a.last().undoRequestV872.status,'applied');assert.equal(a.grams(flour),200);
    await a.send('Aggiungi 500 g di riso alla dispensa.');const rice=a.proposal().payload.changes[0].foodId;await a.apply();await a.send('Ho utilizzato 100 g di riso crudo.');assert.equal(a.proposal().payload.changes[0].foodId,rice);await a.apply();assert.equal(a.grams(rice),400);
    await a.send('Aggiungi anche 200 g di riso cotto.');const cooked=a.proposal().payload.changes[0].foodId;assert.notEqual(cooked,rice);await a.apply();assert.equal(a.grams(cooked),200);assert.equal(a.grams(rice),400);
    await a.send('Aggiungi alla lista della spesa 1 kg di farina 00, 200 g di burro e 1 litro di latte.');const butter=a.proposal().payload.changes[1].foodId;await a.apply();await a.send('Ho comprato tutto tranne il burro e ho comprato solo 500 g di farina.');assert.equal(a.proposal().payload.kind,'transfer');assert.equal(a.grams(flour),200);await a.apply();assert.equal(a.grams(flour),700);assert.equal(a.grams(milk),1545);assert.equal(a.grams(butter),undefined);
    await a.send('Cosa mi manca ancora da comprare?');assert.equal(a.last().cards[0].kind,'shopping');assert.match(a.last().content,/Burro: 200 g/i);assert.match(a.last().content,/Farina.*500 g/i);await a.send('Ho comprato anche i 500 g di farina rimanenti.');await a.apply();assert.equal(a.grams(flour),1200);await a.send('Ho già trasferito la farina nella dispensa?');assert.match(a.last().content,/tutta la quantità/);assert.equal(a.modelApi().length,0);
  });
  await suite('V874 exact quantifier, typo, count and redo with verified UI receipts',async()=>{
    const a=await fixture();await a.send('Aggiungi alla mia dispensa 6 uova e 200 g di cioccolato fondente.');const [egg,choc]=a.proposal().payload.changes.map(x=>x.foodId);await a.apply();await a.send('Ho utilizzato 2 uova.');await a.apply();assert.equal(a.grams(egg),200);
    await a.send('Ma quante uova ho in dispensa proprio il numero non i grammi');assert.match(a.last().content,/4 pezzi/);assert.equal(a.last().localOnly,true);
    await a.send('Togli dalla dispensa il cioccolato fondente e tutte le uova.');assert.deepEqual(modes(a.proposal()),['remove','remove']);await a.apply();assert.equal(a.grams(egg),undefined);assert.equal(a.grams(choc),undefined);
    await a.send('Aggiungi 500 g di riso alla dispensa.');const raw=a.proposal().payload.changes[0].foodId;await a.apply();await a.send('Aggiungi anche 200 g di riso cotto.');const cooked=a.proposal().payload.changes[0].foodId;await a.apply();await a.send("Annulla l'ultima modifica alla dispensa.");const card=a.q('[aria-label="Conferma annullamento"]');a.button('Conferma annullamento',card).click();await until(()=>a.last().undoRequestV872.status==='applied'||a.q('.coach-error',card),'Undo confirmation settles',15000);assert.equal(a.grams(cooked),undefined);
    await a.send('Ho sbagliato ad annullarla ripeti l ultima azione');assert.equal(a.proposal().payload.changes[0].foodId,cooked);assert.equal(a.grams(cooked),undefined);await a.apply({double:true});assert.equal(a.grams(cooked),200);assert.equal(a.grams(raw),500);
    await a.send('Aggiungi alla dispensa 2 uova');await a.apply();await a.send('Ok allora ora togli tute le uova');assert.equal(a.proposal().payload.changes[0].foodId,egg);await a.apply();assert.equal(a.grams(egg),undefined);assert.equal(a.modelApi().length,0);
  });
  await suite('Failed storage writes leave pantry unchanged and cannot display applied success',async()=>{
    const a=await fixture();await a.send('Aggiungi alla dispensa 500 g di farina 00');const flour=a.proposal().payload.changes[0].foodId;await a.apply();
    await a.send('Togli dalla dispensa 100 g di farina');const p=a.proposal(),before=a.w.NutriTraceEnvironment.storage.getItem('nutritrace_profile_v23');
    const proto=a.w.Storage.prototype,set=proto.setItem;let injected=false;
    proto.setItem=function(k,v){if(k.endsWith('nutritrace_profile_v23')&&!injected){injected=true;throw Error('Synthetic storage full');}return set.call(this,k,v);};
    try{await a.click(a.button('Conferma e applica',a.lastCard()),60);await until(()=>a.q('.coach-error',a.lastCard()),'Write failure is surfaced',15000);}finally{proto.setItem=set;}
    assert.ok(injected,'Storage failure was exercised');assert.equal(a.w.NutriTraceEnvironment.storage.getItem('nutritrace_profile_v23'),before);assert.equal(a.grams(flour),500);
    assert.notEqual(a.last().actions.find(x=>x.id===p.id).status,'applied');assert.match(a.lastCard().textContent,/non completato|non confermata|insufficiente|non disponibile/i);
  });
  await suite('Text-only AI success claim is blocked without a mutation receipt',async()=>{
    const a=await fixture();const input=a.q('.coach-consents-v8 input')||a.q('.coach-consent-row input');assert.ok(input);if(!input.checked)await a.click(input);
    a.w.__coachReply=body=>body.usageOnly?{appUsage:null,reference:null}:{answer:'**Dispensa aggiornata**\n\nHo impostato la farina a 200 g. Tutto fatto.',toolCalls:[],finishReason:'stop'};
    const before=JSON.stringify(a.pantry());await a.send('Descrivi brevemente come lavori con le mie richieste.');
    assert.equal(a.api().filter(x=>!x.body?.usageOnly).length,1,'The false-success mock was exercised');
    assert.equal(a.last().actions.length,0);assert.equal(JSON.stringify(a.pantry()),before);
    assert.doesNotMatch(a.last().content,/dispensa aggiornata|ho impostato la farina|tutto fatto/i);
    assert.match(a.last().content,/nessun|non.*(?:applicat|aggiornat|modifica|salvat|confermat|eseguit)/i);
  });
  await suite('A revised recipe table is preserved and verified without being mistaken for a pantry receipt',async()=>{
    const a=await fixture();const input=a.q('.coach-consents-v8 input')||a.q('.coach-consent-row input');assert.ok(input);if(!input.checked)await a.click(input);
    const beforeRecipes=JSON.stringify(a.stored('nutritrace_recipes_v5')),beforePantry=JSON.stringify(a.pantry());
    a.w.__coachReply=body=>body.usageOnly?{appUsage:null,reference:null}:body.semanticV8?{items:[],providerCalls:[]}:{answer:'Ecco la tabella aggiornata della ricetta per 4 porzioni.\n\n## Crepes\n\n| Ingrediente | Quantità |\n|---|---|\n| Farina 00 | 200 g |\n| Latte intero | 100 g |\n\nPorzioni: 4\n\nProcedimento: mescola gli ingredienti e cuoci.',toolCalls:[],finishReason:'stop',usage:{promptTokens:20,completionTokens:10},providerCalls:[{provider:'groq',model:'test-model',phase:'chat',status:'ok',usage:{prompt_tokens:20,completion_tokens:10}}]};
    await a.send('Preparami una ricetta per 4 porzioni con farina e latte.');
    assert.ok(a.last().recipeDrafts?.length,'The recipe must reach its verification card: '+a.last().content);
    assert.deepEqual(copy(a.last().recipeDrafts.at(-1).items.map(i=>i.grams)),[200,100]);
    assert.equal(a.last().incomplete,false);assert.doesNotMatch(a.last().content,/Non è stata eseguita alcuna modifica/);
    assert.equal(JSON.stringify(a.stored('nutritrace_recipes_v5')),beforeRecipes,'A recipe proposal does not save without confirmation');
    assert.equal(JSON.stringify(a.pantry()),beforePantry);
  });
  await suite('Backend rejection and unknown connection outcomes are not reported as verified AI deliveries',async()=>{
    const a=await fixture();const input=a.q('.coach-consents-v8 input')||a.q('.coach-consent-row input');assert.ok(input);if(!input.checked)await a.click(input);
    const fetch=a.w.fetch;
    a.w.__coachReply=body=>body.usageOnly?{appUsage:null,reference:null}:{code:'COACH_LOCAL_ACTION_REQUIRED',error:'La modifica richiede una proposta locale.',localOnly:true,providerCalls:[],usage:{promptTokens:0,completionTokens:0,totalTokens:0}};
    a.w.fetch=async(url,opts)=>{const result=await fetch(url,opts);const body=opts?.body?JSON.parse(opts.body):{};return String(url).startsWith('/api/coach-chat')&&!body.usageOnly?{...result,ok:false,status:409}:result;};
    await a.send('Descrivi brevemente come lavori.');
    let user=a.messages().at(-2);assert.equal(user.sentToAI,false);assert.equal(user.aiDeliveryV872,'not-sent');assert.deepEqual(copy(user.sharedScopes),[]);
    assert.equal(a.last().aiUsage.backendRequests,1);assert.equal(a.last().aiUsage.providerAttempts,0);assert.equal(a.last().providerTrace?.length||0,0);assert.equal(a.last().incomplete,true);
    a.w.fetch=fetch;a.w.__coachReply=body=>{if(body.usageOnly)return{appUsage:null,reference:null};throw new a.w.TypeError('Synthetic connection loss');};
    await a.send('Descrivi ora le funzionalità generali.');
    user=a.messages().at(-2);assert.equal(user.sentToAI,null);assert.equal(user.aiDeliveryV872,'unknown');assert.equal(a.last().aiUsage.providerAttempts,0);
    assert.equal(a.last().providerTrace[0].status,'connection_error');
    assert.match(a.all('.coach-token-detail-v81').at(-1).textContent,/non sappiamo se abbiano raggiunto un modello/);
  });
  await suite('Usage dialog keeps accounting and removes every paid-token connection probe',async()=>{
    const a=await fixture();await a.click(a.q('.coach-usage-v737'));
    let modal=a.q('[aria-label="Consumo AI"]');assert.ok(modal);
    await a.click(a.button('Aggiorna consumo',modal));modal=a.q('[aria-label="Consumo AI"]');
    assert.match(modal.textContent,/Totali app per modello|Consumo AI/);
    assert.doesNotMatch(modal.textContent,/Stato connessioni|test facoltativo|un controllo per modello|Connessione verificata/);
    assert.ok(!a.all('button',modal).some(x=>/^Verifica(?:\s|$)/.test(x.textContent.trim())));
    assert.ok(a.api().every(x=>x.body?.usageOnly===true),'Only a counter read is allowed');
    assert.ok(!a.api().some(x=>x.body?.probeV871));
    assert.equal(a.q('[data-coach-version]',modal)?.textContent,'Coach V8.9.0');
  });
  assert.equal(lifecycle.disposed,lifecycle.created,'Every created fixture was closed and released');assert.equal(apps.length,0);
  report.errors=observations.errors;report.warnings=[...new Set(observations.warnings)];
  report.status=report.checks.some(c=>c.status==='FAIL')||report.errors.length?'FAIL':'PASS';
  const output=process.env.NUTRITRACE_QA_OUTPUT||path.join(APP,'docs/qa-dom-v872.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));
  console.log(JSON.stringify({status:report.status,checks:report.checks.length,failed:report.checks.filter(c=>c.status==='FAIL').length,errors:report.errors.length}));
  if(report.status!=='PASS')process.exitCode=1;
})().catch(async e=>{console.error(e.stack);await disposeFixtures();process.exitCode=1;});
