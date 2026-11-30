'use strict';
// Actual React events, application scripts, transaction adapter, bundled food DB,
// persistent storage and reload. Only remote model replies are deterministic
// fixtures: these checks do NOT establish live LLM quality or provider quotas.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setup,wait,until}=require('./dom-v73.cjs');
const APP=path.resolve(__dirname,'..'),copy=x=>JSON.parse(JSON.stringify(x));
const report={version:'8.9',generatedAt:new Date().toISOString(),scope:'Real React app, bundled database, confirmations and storage; deterministic mocked model plans.',checks:[],limitations:['Mock plans do not measure live LLM interpretation quality, quotas or deployment configuration.','jsdom does not test service-worker updates, native camera, image codecs or device layout.','Speech synthesis is mocked: the test verifies UI play/pause/resume/stop transitions, not native audio playback.']};
const apps=[];
const observations={errors:[],warnings:[],unexpected:[]};
const lifecycle=report.fixtureLifecycle={created:0,disposed:0,maxRetained:0,retainedAfterChecks:[]};
const plan=(intent,{target='pantry',scope=null,queries=[],items=[],question='',replacesPending=false}={})=>({intent,target,scope,queries,items,question,replacesPending});
const item=(mode,food,quantity=null,unit=null)=>({mode,food,quantity,unit});
const write=(items,extra={})=>plan('write',{items,...extra});
const read=(queries=[])=>plan('read',{scope:queries.length?'items':'all',queries});
function response(value){return {plan:value,usage:{promptTokens:120,completionTokens:40,cachedTokens:0},providerCalls:[{provider:'groq',model:'deterministic-inventory-fixture',phase:'pantry_semantic',status:'ok',usage:{prompt_tokens:120,completion_tokens:40,total_tokens:160}}]};}
async function fixture({saved=null,replies={},chatReplies={}}={}){
  const bootstrap=saved?`for(const [k,v] of Object.entries(${JSON.stringify(saved)}))localStorage.setItem(k,v);`:`
    const s=globalThis.NutriTraceEnvironment.storage;
    const p=JSON.parse(s.getItem('nutritrace_profile_v23'));
    p.plannerV72={...p.plannerV72,pantry:[],plans:[],shoppingCreated:false};
    delete p.shoppingV73;delete p.coachFoodAliasesV871;delete p.achievementsV86;
    s.setItem('nutritrace_profile_v23',JSON.stringify(p));
    s.removeItem('nutritrace_coach_threads_v3');s.removeItem('nutritrace_coach_operations_v73');
    s.setItem('nutritrace_coach_consent_v3','yes');
    s.setItem('nutritrace_coach_collaboration_v8','no');
    s.setItem('nutritrace_coach_sharing_v61',JSON.stringify({nutrition:true,pantry:true,recipes:false,profile:false,health:false,weight:false}));`;
  const originalRead=fs.readFileSync;
  fs.readFileSync=function(filename,...args){
    const data=originalRead.call(this,filename,...args);
    if(typeof filename==='string'&&path.resolve(filename)===path.join(APP,'app.js')){
      const text='(function(){'+bootstrap+'})();\n'+String(data)+'\n;globalThis.__qaV89Root=root;';
      return typeof data==='string'?text:Buffer.from(text);
    }
    return data;
  };
  let a;try{a=await setup();}finally{fs.readFileSync=originalRead;}
  apps.push(a);lifecycle.created++;lifecycle.maxRetained=Math.max(lifecycle.maxRetained,apps.length);a.closed=false;a.replies=replies;a.unexpected=[];
  a.close=()=>{if(a.closed)return;a.closed=true;try{a.w.__qaV89Root?.unmount();}finally{a.dom.window.close();}};
  a.w.__coachReply=body=>{
    if(body.usageOnly)return {appUsage:null,reference:null};
    if(!body.inventoryInterpretV89){
      if(Object.hasOwn(chatReplies,body.question)){const value=response(null);delete value.plan;value.answer=chatReplies[body.question];value.toolCalls=[];value.providerCalls[0].phase='chat';return value;}
      a.unexpected.push(copy(body));throw Error('Unexpected model route; inventory must not fall through to free chat');
    }
    assert.equal(body.aiConsent,true,'Synthetic inventory request has AI consent');
    const request=body.inventoryInterpretV89,reply=a.replies[request.question];
    if(reply===undefined){a.unexpected.push(copy(body));throw Error('No fixture for inventory question: '+request.question);}
    const result=typeof reply==='function'?reply(request,body):reply;
    if(result instanceof Error)throw result;
    return response(copy(result));
  };
  // Delay only the mocked network response; React controls, request ownership,
  // consent checks and usage accounting remain the application's real code.
  const network=a.w.fetch;let nextInventoryGate=null;
  a.holdNextInventory=()=>{let release;const promise=new Promise(resolve=>{release=resolve;});const gate={promise,release};nextInventoryGate=gate;return gate;};
  a.w.fetch=async(url,options={})=>{const result=await network(url,options);const body=options.body?JSON.parse(options.body):null;if(body?.inventoryInterpretV89&&nextInventoryGate){const gate=nextInventoryGate;nextInventoryGate=null;await gate.promise;}return result;};
  await a.nav('Coach AI');
  a.messages=()=>{const t=a.stored('nutritrace_coach_threads_v3');return t.threads.find(x=>x.id===t.active).messages;};
  a.last=()=>a.messages().at(-1);
  a.modelCalls=()=>a.requests.filter(r=>r.path==='/api/coach-chat'&&!r.body?.usageOnly);
  a.pantry=()=>a.profile().plannerV72.pantry;
  a.food=id=>a.stored('nutritrace_foods').find(f=>f.id===id);
  a.grams=id=>a.pantry().find(p=>p.foodId===id)?.grams;
  a.send=async text=>{
    const before=a.messages().length;
    await a.input(a.q('textarea[aria-label="Messaggio al Coach"]'),text);
    await a.submit(a.q('.coach-composer'),50);
    await until(()=>a.messages().length>=before+2||a.q('.coach-error')?.textContent,'Coach responds to '+text,20000);
    await until(()=>!a.q('.coach-wait'),'Coach settles',20000);await wait(60);
    assert.equal(a.messages().length,before+2,a.q('.coach-error')?.textContent||'Expected one user/assistant pair for '+text);
    assert.equal(a.last().role,'assistant');return a.last();
  };
  a.messageElement=id=>a.all('.coach-messages .coach-message')[a.messages().findIndex(m=>m.id===id)];
  a.cardFor=id=>{const m=a.messages().find(m=>(m.actions||[]).some(x=>x.id===id));return m?a.q('.coach-action-card',a.messageElement(m.id)):null;};
  a.action=id=>a.messages().flatMap(m=>m.actions||[]).find(x=>x.id===id);
  a.proposal=()=>{
    const action=a.last().actions?.find(x=>x.status==='pending');
    assert.ok(action,'Expected an actionable proposal: '+a.last().content);
    assert.ok(a.cardFor(action.id),'Proposal is rendered in the real UI');
    assert.doesNotMatch(a.last().content,/^\s*(?:\*\*)?(?:dispensa|lista della spesa) aggiornata/i,'Proposal is not a completed write');
    return action;
  };
  a.apply=async({double=false}={})=>{
    const action=a.proposal(),card=a.cardFor(action.id),button=a.button('Conferma e applica',card);
    assert.ok(button&&!button.disabled,'Confirmation is available');
    if(double){button.click();button.click();await wait(70);}else await a.click(button,70);
    await until(()=>a.action(action.id).status!=='pending'||a.q('.coach-error',a.cardFor(action.id)),'Action confirmation settles',20000);
    const applied=a.action(action.id);
    assert.equal(applied.status,'applied',a.q('.coach-error',a.cardFor(action.id))?.textContent||JSON.stringify(applied.result));
    assert.equal(applied.result?.verified,true,'UI write has a verified persistence receipt');
    assert.equal(applied.result?.operationId,action.id);
    return applied;
  };
  a.undo=async()=>{
    const request=a.last().undoRequestV872;assert.equal(request?.status,'pending','Natural undo is reviewed before writing');
    const card=a.q('[aria-label="Conferma annullamento"]',a.messageElement(a.last().id));
    const button=a.button('Conferma annullamento',card);assert.ok(button&&!button.disabled);
    button.click();button.click();await wait(70);
    await until(()=>a.last().undoRequestV872?.status!=='pending'||a.q('.coach-error',card),'Undo confirmation settles',20000);
    assert.equal(a.last().undoRequestV872.status,'applied',a.q('.coach-error',card)?.textContent);
    assert.equal(a.action(request.actionId).status,'undone');
    assert.equal(a.action(request.actionId).result?.verified,true);
  };
  a.saved=()=>Object.fromEntries(Array.from({length:a.w.localStorage.length},(_,i)=>a.w.localStorage.key(i)).map(k=>[k,a.w.localStorage.getItem(k)]));
  a.checkIsolation=()=>{assert.deepEqual(a.errors,[],'No uncaught React/runtime errors');assert.deepEqual(a.unexpected,[],'No unmocked or free-chat fallback request');for(const[k,v]of Object.entries(a.personal))assert.equal(a.w.localStorage.getItem(k),v,'Demo operation leaves personal storage untouched');};
  return a;
}
async function check(name,fn){
  if(process.env.NUTRITRACE_QA_FILTER&&!name.toLowerCase().includes(process.env.NUTRITRACE_QA_FILTER.toLowerCase()))return;
  let failure=null;const errors=observations.errors.length,unexpected=observations.unexpected.length;
  try{await fn();}catch(e){failure=e;}
  await disposeFixtures();
  try{assert.equal(apps.length,0,'Completed scenarios release every fixture reference');assert.equal(observations.errors.length,errors,'No runtime or teardown error is discarded with a fixture');assert.equal(observations.unexpected.length,unexpected,'No unexpected model request is discarded with a fixture');}catch(e){failure=failure||e;}
  if(failure){report.checks.push({name,status:'FAIL',error:failure.stack});console.error('FAIL '+name+'\n'+failure.stack);}
  else{report.checks.push({name,status:'PASS'});console.log('PASS '+name);}
}
async function disposeFixtures(){
  const completed=apps.splice(0);
  for(const a of completed)try{a.close();assert.ok(!a.w.document,'The completed jsdom window is closed');}catch(e){a.errors.push('Fixture teardown: '+(e.stack||e.message));}
  await wait(0);
  for(const a of completed){observations.errors.push(...a.errors.map(String));observations.warnings.push(...a.warnings.map(String));observations.unexpected.push(...copy(a.unexpected));lifecycle.disposed++;}
  lifecycle.retainedAfterChecks.push(apps.length);
}
const changes=p=>copy(p.payload.changes),modes=p=>changes(p).map(x=>x.mode);
const absentApply=(a,id)=>{const card=a.cardFor(id),button=card&&a.button('Conferma e applica',card);assert.ok(!button||button.disabled,'Cancelled or superseded proposals cannot be confirmed');};
(async()=>{
  await check('V88 conversation: first-turn purchase, contextual arithmetic, counts, cooked/raw foods, mixed change, undo/redo and reload',async()=>{
    const first='Ho appena fatto la spesa, mettimi in dispensa 500g di riso, 6 uova, un litro di latte e mezzo chilo di farina.';
    const replies={
      [first]:write([item('add','riso',500,'g'),item('add','uova',6,'piece'),item('add','latte',1,'l'),item('add','farina',500,'g')]),
      'Del riso che ti ho detto prima ne ho utilizzati 100g.':write([item('subtract','riso',100,'g')]),
      'Anzi ne ho usati altri 50.':request=>{assert.ok(request.context?.inventory?.some(x=>/riso/i.test(x.name)&&x.grams===400),'Semantic context uses actual remaining rice');return write([item('subtract','riso',50,'g')]);},
      'Ho fatto una frittata con 2 uova. Toglile':write([item('subtract','uova',2,'piece')]),
      'Quante me ne rimangono di uova?':read(['uova']),
      'In realtà di farina me ne sono rimasti soltanto due etti.':write([item('set','farina',200,'g')]),
      'Ora 100g di pasta bianca cotta.':plan('clarify',{items:[item(null,'pasta bianca cotta',100,'g')],question:'Vuoi aggiungere o sottrarre i 100 g di pasta bianca cotta?'}),
      'Aggiungere':write([item('add','pasta bianca cotta',100,'g')],{replacesPending:true}),
      'Mettici anche 200g di quella normale ancora da cuocere, tipo Barilla.':write([item('add','pasta di semola cruda',200,'g')]),
      'Ho comprato una confezione da 250ml di panna fresca liquida, quella per fare i dolci, aggiungila.':write([item('add','panna fresca liquida',250,'ml')]),
      'No scusa, di quella mettine solo 150ml.':write([item('set','panna fresca liquida',150,'ml')]),
      'Togli tutte le uova e 50g di farina, invece aggiungi 3 mele.':write([item('remove','uova'),item('subtract','farina',50,'g'),item('add','mele',3,'piece')]),
      'Annulla quello che hai appena fatto.':plan('undo'),
      'Ho cambiato idea, rifallo.':plan('redo'),
      'Dimmi esattamente cosa mi è rimasto nella dispensa.':read(),
      'cosa cè nella dispensa.':read()
    };
    const a=await fixture({replies}),initialDiary=copy(a.logs());
    await a.send(first);const initial=a.proposal(),[rice,egg,milk,flour]=changes(initial).map(x=>x.foodId);
    assert.deepEqual(changes(initial).map(x=>x.grams),[500,300,1030,500]);
    assert.equal(a.pantry().length,0,'Nothing changes before first confirmation');
    assert.ok(a.modelCalls().some(x=>x.body.inventoryInterpretV89?.question===first),'The exact first request reaches the inventory interpreter without needing repetition');
    await a.apply({double:true});assert.deepEqual([rice,egg,milk,flour].map(id=>a.grams(id)),[500,300,1030,500]);
    await a.send('Del riso che ti ho detto prima ne ho utilizzati 100g.');assert.deepEqual(modes(a.proposal()),['subtract']);assert.equal(a.grams(rice),500);await a.apply();assert.equal(a.grams(rice),400);
    await a.send('Anzi ne ho usati altri 50.');assert.equal(a.proposal().payload.changes[0].foodId,rice);await a.apply();assert.equal(a.grams(rice),350);
    await a.send('Ho fatto una frittata con 2 uova. Toglile');assert.deepEqual(modes(a.proposal()),['subtract']);await a.apply();assert.equal(a.grams(egg),200);
    const beforeRead=JSON.stringify(a.pantry());await a.send('Quante me ne rimangono di uova?');assert.match(a.last().content,/4\s*(?:pezzi|uova)/i);assert.doesNotMatch(a.last().content,/Non risulta (?:me ne|hai)/i);assert.equal(JSON.stringify(a.pantry()),beforeRead);
    await a.send('In realtà di farina me ne sono rimasti soltanto due etti.');assert.deepEqual(modes(a.proposal()),['set']);await a.apply();assert.equal(a.grams(flour),200);
    await a.send('Ora 100g di pasta bianca cotta.');
    if(!a.last().actions?.some(x=>x.status==='pending')){assert.equal(a.last().inventoryV89?.status,'clarify');await a.send('Aggiungere');}
    const cooked=a.proposal().payload.changes[0].foodId;await a.apply();assert.equal(a.grams(cooked),100);assert.match(a.food(cooked).name,/cooked|cotta|bollita/i);assert.doesNotMatch(a.food(cooked).name,/green|verde|fresh|fresca|meat|carne|sauce|sugo/i);
    const cookedAction=a.last().actions[0].id;await a.click(a.button('Annulla operazione',a.cardFor(cookedAction)),70);await until(()=>a.action(cookedAction).status==='undone','Cooked pasta UI undo');assert.equal(a.grams(cooked),undefined);
    await a.send('Mettici anche 200g di quella normale ancora da cuocere, tipo Barilla.');const raw=a.proposal().payload.changes[0].foodId;assert.notEqual(raw,cooked);await a.apply();assert.equal(a.grams(raw),200);assert.doesNotMatch(a.food(raw).name,/green|verde|fresh|fresca|meat|carne|sauce|sugo|gluten.free|senza glutine/i);assert.doesNotMatch(a.food(raw).name,/(?<!un)cooked|cotta|bollita/i);
    await a.send('Ho comprato una confezione da 250ml di panna fresca liquida, quella per fare i dolci, aggiungila.');const cream=a.proposal().payload.changes[0].foodId;assert.match(a.proposal().notes.join(' '),/stima|stimato|indicativ|densit/i);await a.apply();assert.equal(a.grams(cream),250);
    await a.send('No scusa, di quella mettine solo 150ml.');assert.deepEqual(modes(a.proposal()),['set']);await a.apply();assert.equal(a.grams(cream),150);
    await a.send('Togli tutte le uova e 50g di farina, invece aggiungi 3 mele.');const mixed=a.proposal(),apple=mixed.payload.changes[2].foodId;assert.deepEqual(modes(mixed),['remove','subtract','add']);assert.equal(a.grams(flour),200);assert.equal(a.grams(egg),200);assert.equal(a.grams(apple),undefined);await a.apply({double:true});assert.equal(a.grams(egg),undefined);assert.equal(a.grams(flour),150);assert.equal(a.grams(apple),546);
    const afterMixed=copy(a.pantry());await a.send('Annulla quello che hai appena fatto.');assert.deepEqual(copy(a.pantry()),afterMixed);await a.undo();assert.equal(a.grams(egg),200);assert.equal(a.grams(flour),200);assert.equal(a.grams(apple),undefined);
    await a.send('Ho cambiato idea, rifallo.');assert.deepEqual(modes(a.proposal()),['remove','subtract','add']);assert.equal(a.grams(flour),200);await a.apply({double:true});assert.equal(a.grams(egg),undefined);assert.equal(a.grams(flour),150);assert.equal(a.grams(apple),546);
    for(const q of ['Dimmi esattamente cosa mi è rimasto nella dispensa.','cosa cè nella dispensa.']){const before=JSON.stringify(a.pantry());await a.send(q);const card=a.last().cards?.find(c=>c.kind==='pantry');assert.ok(card,'Full inventory card is rendered');assert.equal(card.total,6);assert.equal(card.items.find(x=>x.foodId===rice).grams,350);assert.equal(card.items.find(x=>x.foodId===flour).grams,150);assert.doesNotMatch(a.last().content,/Non risulta (?:dimmi|cosa)/i);assert.equal(JSON.stringify(a.pantry()),before);}
    assert.deepEqual(copy(a.logs()),initialDiary,'Inventory changes never write diary entries');a.checkIsolation();
    const finalPantry=copy(a.pantry()),saved=a.saved(),calls=a.modelCalls().length;report.replay={finalPantry,modelRequests:calls,diaryUnchanged:true};a.close();
    const b=await fixture({saved,replies});assert.deepEqual(copy(b.pantry()),finalPantry,'Fresh app mount reads persisted quantities');await b.send('Dimmi esattamente cosa mi è rimasto nella dispensa.');assert.equal(b.last().cards.find(c=>c.kind==='pantry').total,6);assert.deepEqual(copy(b.logs()),initialDiary);b.checkIsolation();b.close();
  });
  await check('Structured clarification survives an intermediate stock question and reload; one-word answer completes only the missing operation',async()=>{
    const seed='Ho appena fatto la spesa, mettimi in dispensa 6 uova.';
    const question='Per la dispensa, ora 100 g di riso.';
    const replies={[seed]:write([item('add','uova',6,'piece')]),[question]:plan('clarify',{items:[item(null,'riso',100,'g')],question:'Vuoi aggiungere o sottrarre i 100 g di riso?'}),'Quante uova mi sono rimaste?':read(['uova']),'Aggiungere':write([item('add','riso',100,'g')],{replacesPending:true})};
    const a=await fixture({replies});await a.send(seed);const egg=a.proposal().payload.changes[0].foodId;await a.apply();await a.send(question);const state=a.last().inventoryV89;assert.equal(state?.status,'clarify');assert.deepEqual(copy(state.plan.items),[item(null,'riso',100,'g')]);assert.equal(a.pantry().length,1);await a.send('Quante uova mi sono rimaste?');assert.match(a.last().content,/6\s*(?:pezzi|uova)/i);assert.equal(a.pantry().length,1);const saved=a.saved();a.checkIsolation();a.close();
    const b=await fixture({saved,replies});await b.send('Aggiungere');const p=b.proposal();assert.equal(p.payload.changes.length,1);assert.equal(p.payload.changes[0].grams,100);assert.deepEqual(modes(p),['add']);assert.equal(b.pantry().length,1);await b.apply();assert.equal(b.grams(p.payload.changes[0].foodId),100);assert.equal(b.grams(egg),300);assert.doesNotMatch(b.last().content,/cosa (?:vuoi|intendi) aggiungere|quale quantità/i);b.checkIsolation();b.close();
  });
  await check('Replacing or cancelling an unconfirmed proposal disables old cards and preserves storage',async()=>{
    const question='Ho appena fatto la spesa, mettimi in dispensa 100 g di riso.';
    const replies={[question]:write([item('add','riso',100,'g')]),'No, facciamo 250 g invece.':request=>{assert.equal(request.context.pending.plan.items[0].quantity,100);return write([item('add','riso',250,'g')],{replacesPending:true});},'Aggiungi 100 g di farina alla dispensa.':write([item('add','farina',100,'g')]),'Lascia perdere.':plan('cancel')};
    const a=await fixture({replies});await a.send(question);const first=a.proposal().id;assert.equal(a.pantry().length,0);await a.send('No, facciamo 250 g invece.');const replacement=a.proposal();assert.equal(replacement.payload.changes[0].grams,250);assert.notEqual(replacement.id,first);assert.ok(['superseded','cancelled'].includes(a.action(first).status));absentApply(a,first);assert.equal(a.pantry().length,0);await a.apply();assert.equal(a.grams(replacement.payload.changes[0].foodId),250);
    await a.send('Aggiungi 100 g di farina alla dispensa.');const cancelled=a.proposal().id,before=copy(a.pantry());await a.send('Lascia perdere.');assert.equal(a.action(cancelled).status,'cancelled');absentApply(a,cancelled);assert.deepEqual(copy(a.pantry()),before);assert.match(a.last().content,/annullat|cancellat|scartat/i);a.checkIsolation();a.close();
  });
  await check('Provider failure stays an operational failure; no free-chat success or storage change',async()=>{
    const question='Ho appena fatto la spesa, mettimi in dispensa 100 g di riso.';
    const a=await fixture({replies:{[question]:()=>new Error('Synthetic provider unavailable')}}),before=copy(a.pantry());await a.send(question);assert.deepEqual(copy(a.pantry()),before);assert.equal(a.last().actions.length,0);assert.doesNotMatch(a.last().content,/dispensa aggiornata|ho aggiunto|aggiunta completata/i);assert.match(a.last().content,/non|nessun|errore|indisponibil|unavailable/i);assert.equal(a.modelCalls().length,1,'A failed inventory request must not produce a second free-chat call');assert.ok(a.modelCalls()[0].body.inventoryInterpretV89);a.checkIsolation();a.close();
  });
  await check('Malformed read output cannot be presented as an absent food or executed as a write',async()=>{
    const seed='Ho appena fatto la spesa, mettimi in dispensa 6 uova.';
    const question='Vorrei conoscere la disponibilità delle uova nella dispensa.';
    const a=await fixture({replies:{[seed]:write([item('add','uova',6,'piece')]),[question]:read(['hai 200 g di uova rimaste'])}});await a.send(seed);await a.apply();const before=copy(a.pantry());await a.send(question);assert.equal(a.last().actions.length,0);assert.doesNotMatch(a.last().content,/Non risulta hai|hai 200 g di uova rimaste/i);assert.deepEqual(copy(a.pantry()),before);assert.equal(a.modelCalls().filter(r=>r.body.inventoryInterpretV89?.question===question).length,1);a.checkIsolation();a.close();
  });
  await check('Typed proposal editor changes quantity and direction; confirmation uses the edited plan',async()=>{
    const seed='Ho appena fatto la spesa, mettimi in dispensa 500 g di riso.',question='Ho appena fatto la spesa, mettimi in dispensa 100 g di riso.';
    const a=await fixture({replies:{[seed]:write([item('add','riso',500,'g')]),[question]:write([item('add','riso',100,'g')])}});await a.send(seed);const rice=a.proposal().payload.changes[0].foodId;await a.apply();await a.send(question);const old=a.proposal();assert.equal(old.request.planV89.items[0].quantity,100);const beforeCalls=a.modelCalls().length;
    await a.click(a.button('Modifica proposta',a.cardFor(old.id)));const editor=a.q('.coach-action-editor',a.cardFor(old.id));assert.ok(editor,'Typed editor is visible');await a.input(a.q('input[type="number"]',editor),'150');await a.input(a.q('select',editor),'subtract');await a.click(a.button('Aggiorna anteprima',editor),80);await until(()=>!a.q('.coach-action-editor'),'Edited preview replaces editor',10000);
    const edited=a.proposal();assert.equal(edited.request.planV89.items[0].quantity,150);assert.equal(edited.request.planV89.items[0].mode,'subtract');assert.deepEqual(modes(edited),['subtract']);assert.equal(edited.payload.changes[0].grams,150);assert.equal(a.grams(rice),500,'Editing a review does not commit');await a.apply();assert.equal(a.grams(rice),350,'The old add100 command cannot override the edited typed plan');assert.equal(a.modelCalls().length,beforeCalls,'Editing and confirming uses local calculations');a.checkIsolation();a.close();
  });
  await check('Revoking AI consent or pantry sharing during an in-flight interpretation blocks proposals and keeps usage evidence',async()=>{
    for(const revoke of ['ai','pantry']){
      const question='Ho appena fatto la spesa, mettimi in dispensa 100 g di riso.';
      const a=await fixture({replies:{[question]:write([item('add','riso',100,'g')])}}),gate=a.holdNextInventory(),sending=a.send(question);let controlError=null;
      try{
        await until(()=>a.modelCalls().length===1,'Inventory request reaches the mocked network boundary',10000);
        assert.ok(a.q('.coach-wait'),'Request remains in flight while consent is changed');
        await a.click(a.q('button[aria-label="Conversazioni"]'));
        const open=a.all('button').find(b=>b.textContent.trim().startsWith('Condivisione e privacy'));await a.click(open);
        const panel=a.q('[aria-label="Condivisione e privacy"]');assert.ok(panel);
        const checkbox=revoke==='ai'?a.q('.coach-consent-row input',panel):a.q('input',a.all('.v5-coach-sharing-options label',panel).find(label=>/ingredienti disponibili in dispensa/.test(label.textContent)));
        assert.ok(checkbox?.checked,'Consent to revoke is actually enabled');await a.click(checkbox);assert.equal(checkbox.checked,false,'User revokes consent via the actual checkbox');
      }catch(error){controlError=error;}finally{gate.release();}
      await sending;if(controlError)throw controlError;
      assert.equal(a.pantry().length,0);assert.equal(a.last().actions.length,0,'A late response cannot create a confirmable action after revocation');assert.match(a.last().content,/consens|condivision|autorizz/i);assert.equal(a.last().aiUsage.prompt+a.last().aiUsage.completion,160,'Already-used provider tokens are still recorded');assert.equal(a.last().providerTrace.length,1);assert.equal(a.last().providerTrace[0].phase,'pantry_semantic');assert.equal(a.modelCalls().length,1);a.checkIsolation();a.close();
    }
  });
  await check('Shopping reads expose the remaining amount and honor explicit scope when both pantry and shopping are mentioned',async()=>{
    const seed='Aggiungi alla lista della spesa 500 g di riso.',single='Quanto riso resta nella lista della spesa?',both='Mi dici quanto riso resta nella lista della spesa, non nella dispensa?';
    const shoppingRead=plan('read',{target:'shopping',scope:'items',queries:['riso']});
    const a=await fixture({replies:{[seed]:write([item('add','riso',500,'g')],{target:'shopping'}),[single]:shoppingRead,[both]:shoppingRead}});await a.send(seed);const rice=a.proposal().payload.changes[0].foodId;await a.apply();await a.send('Ho comprato solo 300 g di riso.');assert.equal(a.proposal().payload.kind,'transfer');await a.apply();assert.equal(a.grams(rice),300);const stored=a.profile().shoppingV73.items.find(x=>x.foodId===rice);assert.equal(stored.grams,500);assert.equal(stored.transferredGramsV86,300);
    await a.send(single);assert.match(a.last().content,/200\s*g\s+da\s+(?:acquistare|trasferire)/i);assert.match(a.last().content,/totale della lista 500 g/i);assert.match(a.last().content,/già trasferiti 300 g/i);
    const before=copy(a.pantry()),beforeCalls=a.modelCalls().length;await a.send(both);assert.equal(a.modelCalls().length,beforeCalls+1,'A question with scope exclusion reaches interpretation');assert.ok(a.modelCalls().at(-1).body.inventoryInterpretV89);assert.equal(a.last().inventoryV89.plan.target,'shopping');assert.match(a.last().content,/200\s*g\s+da\s+(?:acquistare|trasferire)/i);assert.deepEqual(copy(a.pantry()),before);assert.equal(a.last().actions.length,0);a.checkIsolation();a.close();
  });
  await check('A recipe topic prevents unrelated pantry undo, TTS controls retain pause/resume, and discard closes pending slots',async()=>{
    const seed='Ho appena fatto la spesa, mettimi in dispensa 500 g di riso.',topic='Spiegami la differenza fra una ricetta e un ingrediente.',next='Ho appena fatto la spesa, mettimi in dispensa 100 g di riso.';
    const a=await fixture({replies:{[seed]:write([item('add','riso',500,'g')]),[next]:write([item('add','riso',100,'g')]),'Aggiungere':request=>{assert.equal(request.context.pending,null,'A discarded proposal has no live pending slots');return plan('clarify',{items:[item('add',null,null,null)],question:'Quale alimento e quantità vuoi aggiungere?'});}},chatReplies:{[topic]:'Una ricetta descrive ingredienti, quantità e preparazione. Un ingrediente è uno dei componenti.','Annulla.':'Non c’è una proposta di ricetta in attesa da annullare.'}});
    await a.send(seed);const original=a.proposal(),rice=original.payload.changes[0].foodId;await a.apply();await a.send(topic);
    const spoken=a.messageElement(a.last().id);await a.click(a.button('▶ Ascolta',spoken));await a.click(a.button('⏸ Pausa',spoken));await a.click(a.button('▶ Riprendi',spoken));await a.click(a.button('■ Ferma',spoken));assert.ok(a.speech.some(x=>x[0]==='speak'));assert.ok(a.speech.some(x=>x[0]==='pause'));assert.ok(a.speech.some(x=>x[0]==='resume'));assert.ok(a.speech.some(x=>x[0]==='cancel'));
    await a.send('Annulla.');assert.ok(!a.last().undoRequestV872,'A recipe discussion cannot select the earlier pantry action for undo');assert.equal(a.action(original.id).status,'applied');assert.equal(a.grams(rice),500);
    await a.send(next);const discarded=a.proposal().id;await a.click(a.button('Scarta proposta',a.cardFor(discarded)),80);assert.equal(a.action(discarded).status,'cancelled');absentApply(a,discarded);assert.equal(a.grams(rice),500);await a.send('Aggiungere');assert.equal(a.last().actions.length,0,'An incomplete new command cannot revive the discarded add100');assert.equal(a.last().inventoryV89.status,'clarify');assert.equal(a.grams(rice),500);a.checkIsolation();a.close();
  });
  await check('Final review: operational audits retain pending slots through reload and confirmation, while a topic change closes them',async()=>{
    const seed='Ho appena fatto la spesa, mettimi in dispensa 500 g di riso.',audit='Sei sicuro delle quantità in dispensa?',topic='Spiegami la differenza fra una ricetta e un ingrediente.';
    const a=await fixture({replies:{[seed]:write([item('add','riso',500,'g')])}});
    await a.send(seed);const rice=a.proposal().payload.changes[0].foodId;await a.apply();await a.send('Ora 100 g di riso.');
    const waiting=a.last().id,calls=a.modelCalls().length;
    assert.equal(a.w.NutriTraceCoachInventoryClientV89.pending(a.messages()).plan.items[0].quantity,100);
    await a.send(audit);assert.match(a.last().content,/Ho controllato lo stato locale/);assert.equal(a.last().inventoryV89.status,'read');
    const pending=a.w.NutriTraceCoachInventoryClientV89.pending(a.messages());assert.equal(pending.messageId,waiting);assert.equal(pending.plan.items[0].quantity,100);assert.equal(pending.plan.items[0].mode,null);
    assert.equal(a.modelCalls().length,calls,'The operational audit stays local');assert.equal(a.grams(rice),500);
    const saved=a.saved();a.checkIsolation();a.close();
    const b=await fixture({saved});assert.equal(b.w.NutriTraceCoachInventoryClientV89.pending(b.messages()).plan.items[0].quantity,100);
    await b.send('Aggiungere');const proposal=b.proposal();assert.equal(proposal.request.planV89.replacesPending,true);assert.deepEqual(copy(proposal.request.planV89.items),[item('add','riso',100,'g')]);
    assert.equal(b.messages().find(m=>m.id===waiting).inventoryV89.status,'superseded');assert.equal(b.grams(rice),500,'The clarification only prepares a proposal');assert.equal(b.modelCalls().length,0,'Known slots complete locally after reload');
    await b.apply({double:true});assert.equal(b.grams(rice),600);const confirmed=b.saved();b.checkIsolation();b.close();
    const c=await fixture({saved:confirmed,chatReplies:{[topic]:'Una ricetta descrive ingredienti, quantità e preparazione. Un ingrediente è uno dei componenti.'}});
    assert.equal(c.grams(rice),600);assert.equal(c.action(proposal.id).status,'applied');assert.equal(c.w.NutriTraceCoachInventoryClientV89.pending(c.messages()),null);
    await c.send('Ora 50 g di riso.');assert.equal(c.w.NutriTraceCoachInventoryClientV89.pending(c.messages()).plan.items[0].quantity,50);
    await c.send(topic);assert.equal(c.w.NutriTraceCoachInventoryClientV89.pending(c.messages()),null,'A genuine topic change must still close implicit pending context');assert.equal(c.grams(rice),600);c.checkIsolation();c.close();
  });
  await check('Final review: typed editor blocks stale confirmation, cancels draft edits and persists the reviewed plan across reload',async()=>{
    const seed='Ho appena fatto la spesa, mettimi in dispensa 500 g di riso.',next='Aggiungi 100 g di riso alla dispensa';
    const a=await fixture({replies:{[seed]:write([item('add','riso',500,'g')]),[next]:write([item('add','riso',100,'g')])}});
    await a.send(seed);const rice=a.proposal().payload.changes[0].foodId;await a.apply();await a.send(next);const original=a.proposal();
    await a.click(a.button('Modifica proposta',a.cardFor(original.id)));assert.equal(a.button('Conferma e applica',a.cardFor(original.id)).disabled,true);
    await a.input(a.q('.coach-action-editor select',a.cardFor(original.id)),'subtract');await a.input(a.q('.coach-action-editor input[type=number]',a.cardFor(original.id)),'200');
    const confirm=a.button('Conferma e applica',a.cardFor(original.id));assert.equal(confirm.disabled,true);confirm.click();await wait(60);
    assert.equal(a.action(original.id).status,'pending');assert.equal(a.grams(rice),500,'Unsaved editor changes cannot apply the previous add direction');
    await a.click(a.button('Annulla modifica',a.cardFor(original.id)));assert.equal(a.q('.coach-action-editor',a.cardFor(original.id)),null);assert.equal(a.button('Conferma e applica',a.cardFor(original.id)).disabled,false);
    await a.click(a.button('Modifica proposta',a.cardFor(original.id)));assert.equal(a.q('.coach-action-editor select',a.cardFor(original.id)).value,'add');assert.equal(a.q('.coach-action-editor input[type=number]',a.cardFor(original.id)).value,'100','Cancelling an edit restores the authoritative proposal');
    await a.input(a.q('.coach-action-editor select',a.cardFor(original.id)),'subtract');await a.input(a.q('.coach-action-editor input[type=number]',a.cardFor(original.id)),'200');await a.click(a.button('Aggiorna anteprima',a.cardFor(original.id)),80);
    const reviewed=a.proposal();assert.deepEqual(copy(reviewed.request.planV89.items),[item('subtract','riso',200,'g')]);assert.deepEqual(copy(a.last().inventoryV89.plan.items),[item('subtract','riso',200,'g')]);assert.equal(a.grams(rice),500);assert.equal(a.q('.coach-action-editor',a.cardFor(reviewed.id)),null);
    const saved=a.saved();a.checkIsolation();a.close();
    const b=await fixture({saved});assert.deepEqual(copy(b.proposal().request.planV89.items),[item('subtract','riso',200,'g')]);assert.equal(b.grams(rice),500);
    await b.apply({double:true});assert.equal(b.grams(rice),300,'The reviewed subtraction applies once after reload');assert.equal(b.modelCalls().length,0);const confirmed=b.saved();b.checkIsolation();b.close();
    const c=await fixture({saved:confirmed});assert.equal(c.grams(rice),300);assert.equal(c.action(reviewed.id).status,'applied');assert.equal(c.action(reviewed.id).result.verified,true);absentApply(c,reviewed.id);c.checkIsolation();c.close();
  });
  report.filter=process.env.NUTRITRACE_QA_FILTER||null;
  assert.equal(lifecycle.disposed,lifecycle.created,'Every created fixture was closed and released');assert.equal(apps.length,0);
  report.runtimeErrors=observations.errors;report.warnings=[...new Set(observations.warnings)];report.unexpectedRequests=observations.unexpected;
  report.status=report.checks.length&&report.checks.every(x=>x.status==='PASS')&&!report.runtimeErrors.length&&!report.unexpectedRequests.length?'PASS':'FAIL';
  const output=process.env.NUTRITRACE_QA_OUTPUT||path.join(APP,'docs/qa-dom-v89.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(x=>x.status==='PASS').length,report:output,liveModelsTested:false}));
  if(report.status!=='PASS')process.exitCode=1;
})().catch(async error=>{await disposeFixtures();console.error(error.stack);process.exitCode=1;});
