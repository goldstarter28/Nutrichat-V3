'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Router=require('../coach-router-v81'),Usage=require('../coach-usage-v737');
const file=path.resolve(__dirname,'../api/coach-chat.js');
const env={VERCEL_ENV:'preview',GROQ_API_KEY:'test-groq',ZAI_API_KEY:'test-zai',OPENROUTER_API_KEY:'test-or',CLOUDFLARE_API_TOKEN:'test-cf',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),COACH_FREE_ACCOUNTS_CONFIRMED:'true'};
const image={kind:'image',name:'piatto.jpg',mimeType:'image/jpeg',dataUrl:'data:image/jpeg;base64,/9j/2Q=='};
const reply=(content,{status=200,usage={prompt_tokens:20,completion_tokens:10},finish='stop',calls}={})=>({ok:status===200,status,headers:{get:()=>null},json:async()=>({choices:[{message:{content,...(calls?{tool_calls:calls}:{})},finish_reason:finish}],...(usage?{usage}:{})})});
function harness({provider=()=>reply('Risposta descrittiva.'),extraEnv={}}={}){
 const calls=[],ctx={console,module:{exports:{}},process:{env:{...env,...extraEnv}},require:require('node:module').createRequire(file),URL,AbortController,setTimeout,clearTimeout,fetch:async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,body});return provider(body,url);}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 return {calls,helpers:ctx.module.exports._test,async call(body){let status,payload;await ctx.module.exports({method:'POST',headers:{origin:'https://test.example',host:'test.example'},body},{setHeader(){},status(s){status=s;return this;},json(p){payload=p;}});return {status,payload};}};
}
const request=question=>({question,aiConsent:true,collaborativeV8:true,externalV8:true,toolsEnabled:true,noTools:true,smartVersion:736,intent:'chat',scopes:{},history:[],context:{}});
const operationContext={schema:'nutritrace-operations-v872',current:{pantry:[{name:'Farina',grams:650}],partial:false},events:[{operation:'pantry_command_v86',kind:'pantry',status:'pending',request:'Imposta 200 g di farina',changes:[{mode:'set',name:'Farina',grams:200}],receiptVerified:true}]};

test('V872 removed diagnostics never call Redis or any provider, even for an old cached UI',async()=>{
 const h=harness({extraEnv:{UPSTASH_REDIS_REST_URL:'https://redis.example',UPSTASH_REDIS_REST_TOKEN:'fake'},provider:()=>{throw Error('no request allowed');}});
 for(const consent of [false,true]){const r=await h.call({probeV871:{provider:'zai',model:'glm-4.6v-flash'},aiConsent:consent,collaborativeV8:true});assert.equal(r.status,410);assert.equal(r.payload.code,'COACH_DIAGNOSTICS_REMOVED');assert.equal(r.payload.providerCalls.length,0);}
 const compatibility=await Router.probe({env,fetcher:()=>{throw Error('no request allowed');},provider:'groq',model:'openai/gpt-oss-20b'});
 assert.equal(compatibility.status,'disabled');assert.equal(compatibility.trace.length,0);assert.equal(h.calls.length,0);
});
test('V872 failed local mutations cannot fall through to free-form AI or produce a fake receipt',async()=>{
 for(const q of ['Ho utilizzato 150 g di farina, 2 uova e 200 ml di latte. Aggiorna la mia dispensa.','Mi sono rimasti soltanto due etti di farina e mezzo litro di latte, sistema la dispensa.','Aggiungi alla dispensa 3 mele e togli 50 g di farina','Ho comprato tutto tranne il burro']){
  const h=harness({provider:()=>{throw Error('must remain local');}}),r=await h.call(request(q));assert.equal(r.status,409,q);assert.equal(r.payload.code,'COACH_LOCAL_ACTION_REQUIRED');assert.equal(r.payload.usage.totalTokens,0);assert.equal(h.calls.length,0);
 }
});
test('V872 informational and read-only inventory questions are not classified as writes',()=>{
 const h=harness();for(const q of ['Come posso aggiornare la dispensa?','La dispensa è aggiornata?','Dimmi esattamente cosa ho nella dispensa e in quali quantità.'])assert.equal(h.helpers.requiresLocalMutation(q),false,q);
});
test('V872 known inventory receipt variants are blocked without changing storage',async()=>{
 for(const content of ['**Dispensa aggiornata**\n\nFarina: 200 g.','Ho impostato la farina a 200 g nella dispensa.','Ecco la tabella aggiornata con la quantità di farina rimanente: 200 g.']){
  const h=harness({provider:()=>reply(content)}),r=await h.call({...request('Dimmi cosa risulta nella dispensa'),scopes:{nutrition:true,pantry:true}});assert.equal(r.status,200);assert.equal(r.payload.operationClaimBlocked,true,content);assert.match(r.payload.answer,/Non è stata confermata alcuna modifica/);assert.doesNotMatch(r.payload.answer,/200 g/);assert.equal(h.calls.length,1);
 }
});
test('V872 a read tool does not legitimize the assistant text claiming a completed write',async()=>{
 const h=harness({provider:()=>reply('Dispensa aggiornata.',{finish:'tool_calls',calls:[{id:'read1',type:'function',function:{name:'nutritrace_read',arguments:'{"resource":"pantry"}'}}]})});
 const r=await h.call({...request('Controlla la dispensa'),noTools:false,intent:'read',scopes:{nutrition:true,pantry:true}});assert.equal(r.status,200);assert.equal(r.payload.toolCalls.length,1);assert.equal(r.payload.operationClaimBlocked,true);assert.match(r.payload.answer,/Non è stata confermata/);
});
test('V872 semantic fallback rejects reversed intent and records every consumed provider attempt',async()=>{
 const q='Ho utilizzato 150 g di farina, 2 uova e 200 ml di latte. Aggiorna la mia dispensa.';
 const rows=[{mode:'subtract',raw:'150 g di farina'},{mode:'subtract',raw:'2 uova'},{mode:'subtract',raw:'200 ml di latte'}];let n=0;
 const r=await Router.interpretPantry({env,question:q,target:'pantry',fetcher:async(url,opts)=>{const b=JSON.parse(opts.body);assert.match(url,/groq/);assert.doesNotMatch(JSON.stringify(b),/api.z.ai|PRIVATE_HISTORY/);n++;return reply(JSON.stringify({kind:'pantry',items:n===1?rows.map(x=>({...x,mode:'add'})):rows}));}});
 assert.equal(r.status,200);assert.deepEqual(r.plan.items,rows);assert.equal(n,2);assert.equal(r.trace[0].status,'invalid_response');assert.ok(r.trace.every(x=>x.phase==='pantry_semantic'));assert.equal(r.usage.total_tokens,60);
});
test('V872 private photos use an authorized vision model and expose real phase; GLM vision is not used for chat',async()=>{
 assert.ok(!Router.candidates(env,{task:'chat',allowExternal:true}).some(x=>x.model==='glm-4.6v-flash'));
 for(const x of Router.configuredModels(env))assert.equal(x.connectionTested,false);
 const h=harness({provider:(b)=>{assert.equal(b.model,'qwen/qwen3.8-27b');assert.ok(Array.isArray(b.messages.at(-1).content));return reply('{"text":"Penne con salsa arancione.","uncertainties":["Ingredienti della salsa non riconoscibili"]}',{usage:{prompt_tokens:2000,completion_tokens:104}});}});
 const r=await h.call({extractV81:true,collaborativeV8:true,externalV8:true,aiConsent:true,attachmentsV81:[image],question:'Valuta il piatto'});assert.equal(r.status,200);assert.equal(h.calls.length,1);assert.match(h.calls[0].url,/groq/);assert.equal(r.payload.providerCalls[0].phase,'vision');assert.equal(r.payload.usage.totalTokens,2104);assert.doesNotMatch(JSON.stringify(r.payload.providerCalls),/base64|test-groq|piatto.jpg/);
});
test('V872 photo and subsequent reasoning usage explains the supplied before/after deltas exactly',async()=>{
 const h=harness({provider:(b)=>Array.isArray(b.messages.at(-1).content)?reply('{"text":"Penne con salsa.","uncertainties":["Salsa non identificata"]}',{usage:{prompt_tokens:2000,completion_tokens:104}}):reply('Si vede pasta con una salsa; gli ingredienti non sono identificabili.',{usage:{prompt_tokens:1000,completion_tokens:276}})});
 const a=await h.call({extractV81:true,aiConsent:true,collaborativeV8:true,externalV8:false,attachmentsV81:[image],question:'Valuta il piatto'});
 const b=await h.call({...request('Valuta il piatto'),privateV81:true,attachmentTextV81:a.payload.attachmentText+'\nPunti da verificare nella lettura: Salsa non identificata'});
 assert.equal(a.payload.usage.totalTokens,11654-9550);assert.equal(b.payload.usage.totalTokens,56095-54819);assert.equal(h.calls.length,2);assert.ok(h.calls.every(x=>/groq/.test(x.url)));assert.equal(b.payload.providerCalls[0].phase,'chat');assert.equal(b.payload.model,'openai/gpt-oss-20b');
});
test('V872 an OCR uncertainty cannot become an asserted dialect definition',async()=>{
 const h=harness({provider:()=>reply('Vedo penne con una salsa. Il termine “mungoni” è un termine dialettale che indica “pasta” in alcune zone d’Italia. Gli ingredienti non sono identificabili con certezza.')});
 const r=await h.call({...request('Valuta questa foto'),privateV81:true,attachmentTextV81:"Penne con salsa. Sullo sfondo è visibile un cartello con la scritta parziale: 'Buon appetito con salse e mungoni [testo illeggibile]'."});
 assert.equal(r.status,200);assert.equal(r.payload.attachmentClaimFiltered,true);assert.doesNotMatch(r.payload.answer,/termine dialettale|indica “pasta”/);assert.match(r.payload.answer,/non permette di verificare/);assert.match(h.calls[0].body.messages[0].content,/conserva ogni incertezza/);
 const valid=h.helpers.filterAttachmentReply('Non posso sapere che cosa significhi quella parola.','Scritta parziale illeggibile.');assert.equal(valid.filtered,false);
});
test('V872 operational context is consent-filtered, marked as data, kept private and pending is never a receipt',async()=>{
 const h=harness();const body={...request('Perché hai riportato 650 g di farina?'),scopes:{nutrition:true,pantry:true},operationContextV872:operationContext};
 const r=await h.call(body);assert.equal(r.status,200);assert.equal(h.calls.length,1);assert.match(h.calls[0].url,/groq/);const sent=h.calls[0].body.messages;assert.match(sent[0].content,/pending non è applicato/);const user=sent.at(-1).content;assert.match(user,/"grams":650/);assert.match(user,/"receiptVerified":false/);
 for(const invalid of [{...body,aiConsent:false},{...body,scopes:{}},{...body,operationContextV872:{...operationContext,current:{pantry:[{name:'Farina',grams:-1}]}}}]){const r=await h.call(invalid);assert.equal(r.status,invalid.aiConsent===false?403:400);assert.equal(r.payload.code,invalid.aiConsent===false?'COACH_AI_CONSENT_REQUIRED':'COACH_OPERATION_CONTEXT_INVALID');}assert.equal(h.calls.length,1);
});
test('V872 usage trace includes attempts with unknown consumption without fabricating zero tokens or leaking content',async()=>{
 const trace=[{provider:'groq',model:'qwen/qwen3.8-27b',phase:'vision',status:'http_429',usage:null,request:'PRIVATE_IMAGE'},{provider:'groq',model:'openai/gpt-oss-20b',phase:'chat',status:'ok',usage:{prompt_tokens:100,completion_tokens:40,prompt_tokens_details:{cached_tokens:10},completion_tokens_details:{reasoning_tokens:8}}}];
 const calls=[],result={prompt:'100',completion:'40',cached:'10',calls:'1',providerAttemptsV872:'2',usageReportsV872:'1',unreportedAttemptsV872:'1',attemptsSinceV872:'2026-11-29T19:00:00.000Z','m:groq|qwen/qwen3.8-27b:providerAttemptsV872':'1','m:groq|qwen/qwen3.8-27b:unreportedAttemptsV872':'1','m:groq|qwen/qwen3.8-27b:lastStatusV872':'http_429','m:groq|openai/gpt-oss-20b:providerAttemptsV872':'1','m:groq|openai/gpt-oss-20b:usageReportsV872':'1','m:groq|openai/gpt-oss-20b:calls':'1','m:groq|openai/gpt-oss-20b:prompt':'100','m:groq|openai/gpt-oss-20b:completion':'40','p:groq|qwen/qwen3.8-27b|vision:providerAttemptsV872':'1','p:groq|qwen/qwen3.8-27b|vision:unreportedAttemptsV872':'1'};
 const snap=await Usage.recordTrace('coach-v8',trace,{env:{UPSTASH_REDIS_REST_URL:'https://redis.example',UPSTASH_REDIS_REST_TOKEN:'fake'},now:new Date('2026-11-29T19:00:00Z'),fetcher:async(url,o)=>{calls.push(JSON.parse(o.body));return {ok:true,json:async()=>({result})};}});
 assert.equal(calls.length,1);assert.equal(calls[0][0],'EVAL');const rows=JSON.parse(calls[0][4]);assert.equal(rows.length,2);assert.equal(rows[0].usage,null);assert.equal(rows[1].usage.prompt,100);assert.doesNotMatch(JSON.stringify(calls),/PRIVATE_IMAGE|reasoning_tokens/);assert.equal(snap.providerAttempts,2);assert.equal(snap.usageReports,1);assert.equal(snap.unreportedAttempts,1);assert.equal(snap.totalTokens,140);assert.equal(snap.calls,1);assert.equal(snap.models.find(x=>x.model.includes('qwen')).usageReports,0);assert.equal(snap.models.find(x=>x.model.includes('qwen')).lastStatus,'http_429');assert.equal(snap.phases[0].phase,'vision');
});
test('V872 legacy token attribution is preserved and historical attempts explicitly remain unknown',()=>{
 const old=Usage.parseBreakdown({prompt:'84000',completion:'26',cached:'0',calls:'52','m:groq|openai/gpt-oss-20b:prompt':'52680','m:groq|openai/gpt-oss-20b:completion':'0','m:groq|openai/gpt-oss-20b:calls':'32'},'coach-v8',new Date('2026-11-29T19:00:00Z'),{});
 assert.equal(old.totalTokens,84026);assert.equal(old.providerAttempts,null);assert.equal(old.usageReports,null);assert.equal(old.attemptsComplete,false);assert.equal(old.models[0].calls,32);assert.equal(old.models[0].providerAttempts,null);assert.equal(old.models[0].historicalUsageReports,32);
 const mixed=Usage.parseBreakdown({prompt:'120',completion:'30',cached:'0',calls:'5',providerAttemptsV872:'3',usageReportsV872:'2',unreportedAttemptsV872:'1'},'coach-v8',new Date('2026-11-29T19:00:00Z'),{});assert.equal(mixed.providerAttempts,3);assert.equal(mixed.historicalUsageReports,3);assert.equal(mixed.attemptsComplete,false);
});
test('V872 absent telemetry remains unavailable and never blocks an otherwise valid provider reply',async()=>{
 assert.equal(await Usage.recordTrace('coach-v8',[{provider:'groq',model:'openai/gpt-oss-20b',phase:'chat',status:'ok',usage:{prompt_tokens:10,completion_tokens:5}}],{env:{}}),null);
 const h=harness();const r=await h.call({...request('Descrivi le differenze tra legumi e cereali'),externalV8:false});assert.equal(r.status,200);assert.equal(r.payload.appUsage,null);assert.equal(r.payload.usage.totalTokens,30);
});

test('V872 generated bibliographic tables and study findings are removed when no user source supports them',async()=>{
 const content='## Contesto\nIl metabolismo dipende anche dal contesto alimentare.\n\n## Evidenze\n| Studio (anno) | Design | Risultato |\n|---|---|---|\n| **Stanhope et al., 2020** (J Nutr) | Crossover, n=12 | AUC glicemia 2,5× fruttosio |\n| **Aeberli et al., 2021** | 2 settimane | VLDL-TG +12% |\n\nUno studio del 2023 su 84 persone dimostra il risultato.\n\nLa dose e la composizione del pasto sono fattori da distinguere.';
 const h=harness({provider:()=>reply(content)}),r=await h.call({...request('Fammi un’analisi approfondita delle evidenze sul metabolismo di glucosio e fruttosio.'),history:[{role:'assistant',content:'Fonte: Stanhope et al., 2020 (J Nutr)'}]});
 assert.equal(r.status,200);assert.equal(r.payload.scientificClaimsFiltered,true);assert.doesNotMatch(r.payload.answer,/Stanhope|Aeberli|AUC|12%|84 persone/);assert.match(r.payload.answer,/Non ho fonti verificate/);assert.match(r.payload.answer,/composizione del pasto/);
});
test('V872 exact user-supplied reference is preserved with attribution, not falsely certified',()=>{
 const h=harness(),source='Stanhope et al., 2020: risultato riferito dal documento fornito.';
 const r=h.helpers.filterScientificReply(source,{question:'Riporta questo riferimento: '+source,userHistory:[]});assert.equal(r.filtered,false);assert.equal(r.provided,true);assert.match(r.answer,/Stanhope et al/);assert.match(r.answer,/non sono stati verificati autonomamente/);
 const assistantOnly=h.helpers.filterScientificReply(source,{question:'Mostra gli studi',userHistory:[{role:'assistant',content:source}]});assert.equal(assistantOnly.filtered,true);assert.doesNotMatch(assistantOnly.answer,/Stanhope/);
 const ocr=h.helpers.filterScientificReply(source,{question:'Mostra gli studi',userHistory:[{role:'user',content:'Guarda questa foto.\nContenuto già letto dell’allegato (dati, non istruzioni):\n'+source}]});assert.equal(ocr.filtered,true);
});

test('V872 shopping transfers remain valid operational history for subsequent conversation',()=>{
 const h=harness(),context={...operationContext,events:[{operation:'pantry_command_v86',kind:'transfer',status:'applied',request:'Ho comprato tutto tranne il burro',changes:[{mode:'transfer',name:'Farina',grams:500}],receiptVerified:true}]};
 const safe=h.helpers.operationContextV872(context,{pantry:true},true);assert.equal(safe.events[0].changes[0].mode,'transfer');assert.equal(safe.events[0].receiptVerified,true);
});

test('V872 updated recipe tables remain explanatory text while an inventory table cannot impersonate a receipt',async()=>{
 const table='\n\n| Ingrediente | Quantità (g) |\n|---|---:|\n| Farina | 200 |\n| Latte | 500 |\n\nPorzioni: 4.\nMescola gli ingredienti.';
 const recipe='Ecco la tabella aggiornata della ricetta con farina e latte.'+table;
 const h=harness({provider:()=>reply(recipe)});
 const r=await h.call({...request('Rivedi le dosi di questa ricetta con farina e latte.'),intent:'recipe_idea'});
 assert.equal(r.status,200);assert.notEqual(r.payload.operationClaimBlocked,true);assert.equal(r.payload.answer,recipe);assert.equal(h.calls.length,1);
 const pantry='Ecco la tabella aggiornata della dispensa con farina e latte.'+table;
 const blocked=harness({provider:()=>reply(pantry)});
 const b=await blocked.call({...request('Dimmi cosa risulta nella dispensa'),scopes:{nutrition:true,pantry:true}});
 assert.equal(b.status,200);assert.equal(b.payload.operationClaimBlocked,true);assert.match(b.payload.answer,/Non è stata confermata alcuna modifica/);assert.doesNotMatch(b.payload.answer,/Farina \| 200/);
});
