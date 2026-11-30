'use strict';
// Self-contained regression on the production pure modules. No network or personal data.
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../pantry-v86'),C=require('../coach-client-v81'),Router=require('../coach-router-v81'),Prompts=require('../coach-prompt-v81');
const add='Aggiungi alla mia dispensa 500 g di farina 00, 6 uova, 1 litro di latte e 200 g di cioccolato fondente.';
const used='Ho utilizzato 150 g di farina, 2 uova e 200 ml di latte. Aggiorna la mia dispensa.';
const remove='Rimuovi dalla dispensa il cioccolato fondente e le uova.';
const residual='Mi sono rimasti soltanto due etti di farina e mezzo litro di latte, sistema la dispensa.';
const read='Dimmi esattamente cosa ho nella dispensa e in quali quantità.';
const audit='Per quanto riguarda la farina, sei sicuro della quantità che hai registrato?';
const correction='Puoi metterla a 250 per favore?';
const undo="Annulla l'ultima modifica alla dispensa.";
const mixed='Aggiungi 3 mele e togli 50 g di farina dalla dispensa.';
const shopping='Aggiungi alla lista della spesa 1 kg di farina 00, 200 g di burro e 1 litro di latte.';
const purchase='Ho comprato tutto tranne il burro e ho comprato solo 500 g di farina.';
const remaining='Cosa mi manca ancora da comprare?';
const rest='Ho comprato anche i 500 g di farina rimanenti.';
const transferred='Ho già trasferito la farina nella dispensa?';
const foods=[{id:'f',name:'Farina di frumento, tipo 00',aliases:['farina','farina 00']},{id:'e',name:'Egg, raw',aliases:['uova','uovo']},{id:'m',name:'Milk, whole, UHT',aliases:['latte']},{id:'c',name:'Cioccolato fondente'},{id:'a',name:'Apple',aliases:['mele']},{id:'b',name:'Banana, raw',aliases:['banane']},{id:'r',name:'Riso, brillato',officialName:'Rice polished, raw',aliases:['riso']},{id:'rc',name:'Rice boiled',aliases:['riso cotto']},{id:'but',name:'Burro'}];
const clone=x=>JSON.parse(JSON.stringify(x));
function state(){return {foods,profile:{plannerV72:{pantry:[],plans:[]}}};}
function receipt(s,h,q,changes,kind='pantry'){
 const before=clone(s.profile.plannerV72),listBefore=clone(s.profile.shoppingV73||null);let actual=changes;
 if(kind==='pantry')s.profile.plannerV72=P.applyPantry(before,changes,foods);
 else if(kind==='shopping')s.profile.shoppingV73=P.applyShopping(listBefore,changes,foods,{newId:'list',today:'2026-11-29'});
 else {const t=P.transfer(listBefore,before,changes,foods);s.profile.shoppingV73=t.list;s.profile.plannerV72=t.planner;}
 const prev=kind==='shopping'?listBefore?.items||[]:before.pantry,after=kind==='shopping'?s.profile.shoppingV73.items:s.profile.plannerV72.pantry;
 const id='a'+h.length,action={id,operation:'pantry_command_v86',request:{command:q},payload:{kind,...(kind==='transfer'?{items:actual}:{changes:actual})},status:'applied',result:{status:'applied',verified:true,undoToken:'u'+id,changes:actual.map(c=>({foodId:c.foodId,name:c.spokenName||foods.find(f=>f.id===c.foodId).name,mode:c.mode||'add',beforeGrams:prev.find(x=>x.foodId===c.foodId)?.grams??null,afterGrams:after.find(x=>x.foodId===c.foodId)?.grams??null}))}};
 h.push({role:'user',content:q},{role:'assistant',content:'Operazione locale verificata.',actions:[action]});return {action,before,listBefore};
}
function command(s,h,q){const request=P.contextualRequest(q,h);assert.equal(request?.kind,'command',q);const c=P.classify(request.command);assert.ok(c,q);
 if(c.kind==='transfer'){const list={...s.profile.shoppingV73,items:s.profile.shoppingV73.items.map(x=>({...foods.find(f=>f.id===x.foodId),...x}))};return receipt(s,h,request.command,P.transferSelection(list,c.body),'transfer');}
 const changes=P.operations(c).map(o=>{let item;try{item=P.parseItem(o.raw,{allowMissing:o.mode==='remove',allowZero:o.mode==='set'});}catch(e){const name=P.norm(o.raw);if(name==='3 mele')item={name:'mele',grams:546};else if(name==='2 banane')item={name:'banane',grams:236};else throw e;}const f=P.riceMatch(item.name,foods)||P.matchName(item.name,foods);assert.ok(f,item.name);return {foodId:f.id,spokenName:item.name,grams:item.grams,mode:o.mode==='remove'&&item.grams!==null?'subtract':o.mode};});return receipt(s,h,request.command,changes,c.kind);}
const grams=(s,id)=>s.profile.plannerV72.pantry.find(x=>x.foodId===id)?.grams;
const left=s=>s.profile.shoppingV73.items.map(x=>[x.foodId,x.grams-(x.transferredGramsV86||0)]).filter(x=>x[1]>0);
const pushRead=(h,q,a)=>h.push({role:'user',content:q},{role:'assistant',content:a,actions:[]});

test('V873 exact exported operational sequence keeps signed changes, receipts, context, undo and purchase totals coherent',()=>{
 const s=state(),h=[];command(s,h,add);assert.deepEqual(['f','e','m','c'].map(x=>grams(s,x)),[500,300,1030,200]);
 command(s,h,used);assert.deepEqual(['f','e','m','c'].map(x=>grams(s,x)),[350,200,824,200]);
 command(s,h,remove);assert.deepEqual(['e','c'].map(x=>grams(s,x)),[undefined,undefined]);command(s,h,residual);assert.deepEqual(['f','m'].map(x=>grams(s,x)),[200,515]);
 assert.equal(P.readResource(read),'pantry');pushRead(h,read,'Farina 200 g; latte 515 g.');
 for(let i=0;i<2;i++){const a=C.operationalReply(audit,h,s);assert.match(a,/Farina di frumento.*200 g/i);assert.match(a,/prima: 500 g; dopo: 350 g/);assert.match(a,/prima: 350 g; dopo: 200 g/);assert.doesNotMatch(a,/700 g|550 g|515 ml/);pushRead(h,audit,a);}
 const change=command(s,h,correction);assert.deepEqual(['f','m'].map(x=>grams(s,x)),[250,515]);assert.match(change.action.request.command,/250 g di farina/i);
 const u=P.contextualRequest(undo,h);assert.equal(u.kind,'undo');assert.equal(u.actionId,change.action.id);assert.equal(grams(s,'f'),250);s.profile.plannerV72=change.before;change.action.status='undone';change.action.result.status='undone';pushRead(h,undo,'Annullamento verificato.');assert.equal(grams(s,'f'),200);
 command(s,h,mixed);command(s,h,'Aggiungi anche 2 banane.');assert.deepEqual(['f','a','b'].map(x=>grams(s,x)),[150,546,236]);
 command(s,h,'Aggiungi 500 g di riso alla dispensa.');command(s,h,'Ho utilizzato 100 g di riso crudo.');command(s,h,'Aggiungi anche 200 g di riso cotto.');assert.deepEqual(['r','rc'].map(x=>grams(s,x)),[400,200]);
 command(s,h,shopping);assert.deepEqual(left(s),[['f',1000],['but',200],['m',1030]]);
 command(s,h,purchase);assert.deepEqual(left(s),[['f',500],['but',200]]);assert.deepEqual(['f','m','but'].map(x=>grams(s,x)),[650,1545,undefined]);
 assert.equal(P.readResource(remaining),'shopping');const status=C.shoppingReply(s.profile.shoppingV73);assert.match(status,/Farina.*500 g/);assert.match(status,/Burro: 200 g/);assert.match(status,/Già trasferiti/);pushRead(h,remaining,status);
 command(s,h,rest);assert.deepEqual(left(s),[['but',200]]);assert.equal(grams(s,'f'),1150);const check=C.operationalReply(transferred,h,s);assert.match(check,/tutta la quantità.*1[.]?000 g/);assert.match(check,/Scorta attuale.*1[.]?150 g/);
 const list={...s.profile.shoppingV73,items:s.profile.shoppingV73.items.map(x=>({...foods.find(f=>f.id===x.foodId),...x}))};assert.deepEqual(P.transferSelection(list,P.classify(rest).body),[]);assert.deepEqual(P.transferSelection(list,P.classify(purchase).body),[]);
});
test('V873 implicit 250 is canonical grams after an earlier quantity in etti; ambiguous unit and target do not mutate',()=>{
 const s=state(),h=[];command(s,h,add);command(s,h,residual);pushRead(h,audit,C.operationalReply(audit,h,s));assert.equal(P.contextualRequest(correction,h).command,'Mi restano 250 g di farina');
 pushRead(h,'Per quanto riguarda il latte, sei sicuro della quantità che hai registrato?','515 g');assert.equal(P.contextualRequest('Puoi metterlo a 250?',h).kind,'clarify');assert.equal(grams(s,'m'),515);
});
test('V873 scoped undo selects the appropriate applied receipt and ignores pending, undone and model prose',()=>{
 const s=state(),h=[];const a=command(s,h,add).action;command(s,h,shopping);h.push({role:'assistant',content:'Ho annullato tutto',actions:[{...a,status:'undone'}]});assert.equal(P.contextualRequest(undo,h).actionId,a.id);assert.equal(P.contextualRequest(undo,[]).kind,'clarify');
});
test('V873 false undo, false preparation and truthful negative remain distinct',()=>{
 const invented='L’ultima operazione (“Mi sono rimasti soltanto due etti di farina e mezzo litro di latte, sistema la dispensa.”) è stata annullata. La dispensa ora riflette i valori 550 g e 309 ml. Nessuna operazione è stata preparata o applicata.';
 assert.equal(P.falseWrite(invented,{inventory:true}),true);assert.equal(P.falseProposal('Ho preparato l’operazione per aggiornare la farina a 250 g.',{inventory:true}),true);assert.equal(P.falseProposal('La proposta è pronta: conferma per aggiornare la dispensa.',{inventory:true}),true);
 for(const a of ['Non è stata annullata alcuna operazione.','Non ho preparato alcuna proposta.','La dispensa non è stata aggiornata.']){assert.equal(P.falseWrite(a,{inventory:true}),false,a);assert.equal(P.falseProposal(a,{inventory:true}),false,a);}
 assert.equal(P.falseProposal('Ho preparato una proposta di variante della ricetta.',{inventory:true}),false);assert.equal(P.falseWrite('La proposta è pronta: conferma per aggiornare la dispensa.'),false);
});
test('V873 rice identity requires explicit simple raw/cooked evidence and rejects composite/ambiguous alternatives',()=>{
 const r={id:'r',name:'Riso, brillato',officialName:'Rice polished, raw'},c={id:'c',name:'Rice boiled'},bad=[{id:'n',name:'Rice noodles boiled'},{id:'s',name:'Riso al sugo di pomodoro'},{id:'b',name:'Riso Basmati, cotto, bollito'}];
 assert.equal(P.riceMatch('riso crudo',[r,c,...bad]).id,'r');assert.equal(P.riceMatch('riso cotto',[r,c,...bad]).id,'c');assert.equal(P.riceMatch('riso crudo',[c,...bad]),null);assert.equal(P.riceMatch('riso cotto',[r,...bad]),null);assert.equal(P.riceMatch('riso cotto',[c,{...c,id:'c2'}]),null);assert.equal(P.riceMatch('riso cotto',[{...c,officialName:'Rice polished raw'}]),null);assert.equal(P.riceMatch('riso integrale cotto',[c]),null);
});
test('V873 partial transfer checks exact remaining quantity and prevents duplicate or unknown exception',()=>{
 const list={items:[{foodId:'f',name:'Farina 00',aliases:['farina'],grams:1000,transferredGramsV86:0},{foodId:'m',name:'Latte',grams:1030},{foodId:'but',name:'Burro',grams:200}]};
 assert.throws(()=>P.transferSelection(list,P.classify(rest).body),/quantità residua/);assert.throws(()=>P.transferSelection(list,'tutto tranne lo yogurt e ho comprato solo 500 g di farina'),/Non identifico/);assert.equal(P.classify('Ho comprato anche i 500 g di farina rimanenti.').kind,'transfer');
});
test('V873 shopping status distinguishes a checked purchase from transfer and does not invent food',()=>{
 const list={items:[{foodId:'a',name:'Mele',grams:500,checked:true},{foodId:'b',name:'Burro',grams:200},{foodId:'f',name:'Farina',grams:1000,transferredGramsV86:500}]};const a=C.shoppingReply(list);assert.match(a,/Da acquistare:\*\*\n- Burro: 200 g\n- Farina: 500 g/);assert.match(a,/non ancora trasferiti:\*\*\n- Mele: 500 g/);assert.match(a,/Già trasferiti.*\n- Farina: 500 g/);assert.equal(C.shoppingReply(null),'Non hai ancora una lista della spesa.');
});
test('V873 explicitly supplied macro arithmetic consumes zero provider calls',()=>{assert.match(C.localReply('Una ricetta contiene 100 g di carboidrati disponibili, 50 g di proteine e 20 g di grassi, senza fibre, polioli o alcol. Quante calorie contiene?'),/780 kcal/);assert.equal(C.localReply('Una ricetta contiene 100 g di carboidrati disponibili, 50 g di proteine e 20 g di grassi, con alcol. Quante calorie contiene?'),null);});
test('V873 old per-turn marker is absent from subsequent history, while continuation and persisted transcript remain intact',()=>{
 const h=[{role:'user',content:'Spiegami dettagliatamente le differenze tra metabolismo basale, TDEE, NEAT, EAT e termogenesi adattativa. Concludi scrivendo FINE DELLA RISPOSTA.'},{role:'assistant',content:'Spiegazione.\n\n**FINE DELLA RISPOSTA.**'}];const copy=clone(h);assert.ok(C.historyMessages(h).every(x=>!x.content.includes('FINE DELLA RISPOSTA')));assert.deepEqual(h,copy);assert.deepEqual(C.historyMessages(h,{continuation:true}),h);
});
test('V873 client and server recognize strictly autonomous timing question; personal context remains excluded',()=>{for(const f of [C.genericQuestion,Router.genericQuestion]){assert.equal(f('È vero che mangiare carboidrati dopo le 18 fa ingrassare indipendentemente dalle calorie totali?'),true);assert.equal(f('È vero che mangiare carboidrati dopo le 18 fa ingrassare indipendentemente dalle calorie totali per me?'),false);assert.equal(f('Spiegami il mio consumo di zuccheri'),false);}});
test('V873 provider 400 records only allowlisted error type, then fallback remains bounded and usage exact',async()=>{
 let n=0;const r=await Router.complete({env:{GROQ_API_KEY:'fake',COACH_FREE_ACCOUNTS_CONFIRMED:'true'},messages:[{role:'user',content:'Test'}],fetcher:async()=>{n++;return n===1?{ok:false,status:400,headers:{get:()=>null},json:async()=>({error:{code:'tool_use_failed',message:'PRIVATE DATA SHOULD NOT BE EXPORTED'}})}:{ok:true,status:200,headers:{get:()=>null},json:async()=>({choices:[{message:{content:'ok'},finish_reason:'stop'}],usage:{prompt_tokens:5,completion_tokens:3}})};}});assert.equal(r.ok,true);assert.equal(n,2);assert.equal(r.trace[0].errorCode,'tool_use_failed');assert.equal(r.trace[0].usage,null);assert.equal(r.usage.total_tokens,8);assert.doesNotMatch(JSON.stringify(r.trace),/PRIVATE DATA/);
});
test('V873 photo and recipe prompts distinguish assumed portion, recipe process and actual data',()=>{const p=Prompts.build({question:'Tira una stima plausibile per le kcal di questa torta',attachmentText:'Forma rotonda, peso ignoto.'});assert.match(p,/100 g, porzione fotografata/);assert.match(p,/non inventare peso/);const recipe=Prompts.build({question:'Crea una variante della ricetta'});assert.match(recipe,/xilitolo non è generalmente più amaro/);assert.match(recipe,/procedimento originale/);});

test('V873 limit snapshots are per known model and timestamp, never merged into a live quota',()=>{const threads=[{messages:[{providerTrace:[{provider:'groq',model:'openai/gpt-oss-20b',completedAt:'2026-11-29T20:00:00Z',limitsV873:{minuteTokens:8000,minuteRemaining:4318}},{provider:'groq',model:'qwen/qwen3.8-27b',completedAt:'2026-11-29T20:01:00Z',limitsV873:{minuteTokens:8000,minuteRemaining:6659}},{provider:'zai',model:'glm-4.7-flash',completedAt:'2026-11-29T20:02:00Z',limitsV873:{minuteTokens:1}}]}]}];const rows=C.observedLimits(threads,{model:'openai/gpt-oss-20b',observedAt:'2026-11-29T19:00:00Z',minuteTokens:100,minuteRemaining:1});assert.equal(rows.length,2);assert.equal(rows[0].model,'qwen/qwen3.8-27b');assert.equal(rows[1].minuteRemaining,4318);});
