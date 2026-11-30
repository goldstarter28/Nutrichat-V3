'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../coach-client-v81');
const state={foods:[],profile:{plannerV72:{pantry:[{foodId:'f',name:'Farina',grams:650},{foodId:'m',name:'Latte',grams:1236}]}}};
const proposal={id:'a',operation:'pantry_command_v86',payload:{kind:'pantry',changes:[{mode:'add',foodId:'f',spokenName:'Farina',grams:150}]},status:'pending'};
const history=[{role:'user',content:'Ho utilizzato 150 g di farina. Aggiorna la dispensa.',localOnly:true},{role:'assistant',content:'Dispensa aggiornata a 350 g!',localOnly:true,actions:[{...proposal,status:'applied',result:{message:'Dispensa aggiornata.',undoToken:'u'}}]}];
test('V872 history grounds facts in action payload and actual inventory, not contradictory model prose',()=>{
 const facts=C.operationalContext(history,state,'Perché la farina nella dispensa è ancora a 650?',{nutrition:true,pantry:true});
 assert.equal(facts.current.pantry[0].grams,650);assert.equal(facts.events[0].changes[0].mode,'add');
 assert.equal(facts.events[0].request,history[0].content);assert.equal(facts.events[0].receiptVerified,false);
 assert.doesNotMatch(JSON.stringify(facts),/350 g!/);
});
test('V872 private action facts require explicit scopes and a relevant question',()=>{
 for(const scopes of [{},{pantry:true},{nutrition:true,pantry:false}])assert.equal(C.operationalContext(history,state,'Cosa è successo nella dispensa?',scopes),null);
 assert.equal(C.operationalContext(history,state,'Spiegami i carboidrati',{nutrition:true,pantry:true}),null);
});
test('V872 local dispute response does not invent user speech, consumption or saved corrections',()=>{
 const answer=C.operationalReply('Non è vero, stai continuando a mentire',history,state);
 assert.match(answer,/650 g/);assert.match(answer,/aggiunta di Farina — 150 g/);
 assert.doesNotMatch(answer,/Hai detto.*650|350|salvataggio verificato/);
 assert.equal(C.operationalReply('Perché lo zucchero si scioglie?',[],state),null);
});
test('V872 UI keeps pending proposals distinct from actual receipts and undo',()=>{
 let message={content:'Ho preparato la modifica.',actions:[proposal]};
 message=C.actionMessage(message,0,proposal);assert.match(message.content,/da confermare/);assert.doesNotMatch(message.content,/Dispensa aggiornata/);
 message=C.actionMessage(message,0,{...proposal,status:'applied',result:{verified:true,message:'Dispensa aggiornata.'}});assert.match(message.content,/Dispensa aggiornata/);
 message=C.actionMessage(message,0,{...proposal,status:'undone',result:{verified:true,message:'Operazione annullata.'}});assert.match(message.content,/annullate/);
});
test('V872 operation context is bounded, numeric, and does not include private unrelated source fields',()=>{
 const long=Array.from({length:12},(_,i)=>[{role:'user',content:'x'.repeat(2000)},{role:'assistant',actions:[{...proposal,id:String(i),payload:{...proposal.payload,changes:Array.from({length:20},()=>({...proposal.payload.changes[0],spokenName:'y'.repeat(300)}))}}]}]).flat();
 const facts=C.operationalContext(long,{...state,profile:{...state.profile,email:'secret@example.test'}},'Cronologia dispensa',{nutrition:true,pantry:true});
 assert.ok(JSON.stringify(facts).length<=4000);assert.ok(facts.events.length<=6);assert.doesNotMatch(JSON.stringify(facts),/secret@example/);
});
test('V872 photo usage sums vision and chat without counting reasoning twice',()=>{
 const rows=[{provider:'groq',model:'vision',phase:'vision',status:'ok',usage:{prompt_tokens:1800,completion_tokens:304,total_tokens:2104}},{provider:'groq',model:'text',phase:'chat',status:'ok',usage:{prompt_tokens:1000,completion_tokens:276,total_tokens:1276,completion_tokens_details:{reasoning_tokens:40}}}];
 const stats=C.traceStats(rows);assert.equal(stats.total,3380);assert.equal(stats.reasoning,40);assert.deepEqual(stats.phases.map(x=>x.tokens),[2104,1276]);assert.equal(stats.providers.reduce((n,x)=>n+x.calls,0),2);
});
test('V872 provider attempts preserve the historical lower bound on mixed days',()=>{
 assert.equal(C.attemptsLabel({providerAttempts:3,historicalUsageReports:4,attemptsComplete:false}), '≥ 7');
 assert.equal(C.attemptsLabel({providerAttempts:3,historicalUsageReports:0,attemptsComplete:true}), '3');
 assert.equal(C.attemptsLabel({calls:4}), '≥ 4');
 assert.equal(C.attemptsLabel({calls:0}), '—');
});
test('V872 a service request without a provider result is not a verified model call',()=>{
 const failed={provider:'non disponibile',model:'non disponibile',phase:'chat',status:'connection_error',usage:null};
 assert.equal(C.deliveryState([]),'not-sent');
 assert.equal(C.deliveryState([failed]),'unknown');
 assert.equal(C.deliveryState([failed,{provider:'groq',usage:null}]),'provider');
 const stats=C.traceStats([failed]);
 assert.equal(stats.unresolvedRequests,1);assert.equal(stats.providers.length,0);assert.equal(stats.phases.length,0);assert.equal(stats.total,0);assert.equal(stats.complete,false);
 const known=C.traceStats([{provider:'groq',model:'model',phase:'vision',status:'quota_exceeded',usage:null}]);
 assert.equal(known.providers[0].calls,1);assert.equal(known.providers[0].unknown,1);assert.equal(known.unresolvedRequests,0);
});
test('V872 truncated pantry context is explicitly partial both remotely and in the local audit',()=>{
 const crowded={foods:[],profile:{plannerV72:{pantry:Array.from({length:50},(_,i)=>({foodId:String(i),name:'Alimento '+i,grams:i+1}))}}};
 const facts=C.operationalContext(history,crowded,'Cosa è successo nella dispensa?',{nutrition:true,pantry:true});
 assert.equal(facts.current.partial,true);assert.ok(facts.current.pantry.length<=30);
 assert.match(C.operationalReply('Non è vero, controlla la dispensa',history,crowded),/mostro 30 di 50 alimenti/);
});
