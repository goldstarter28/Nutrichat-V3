'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const Router=require('../coach-router-v81.js'),Inventory=require('../coach-inventory-v89.js');
const file=path.resolve(__dirname,'../api/coach-chat.js');
const env={VERCEL_ENV:'preview',GROQ_API_KEY:'groq-test-key',ZAI_API_KEY:'zai-test-key',OPENROUTER_API_KEY:'or-test-key',CLOUDFLARE_API_TOKEN:'cf-test-key',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),COACH_FREE_ACCOUNTS_CONFIRMED:'true'};
const plan=extra=>({intent:'other',target:null,scope:null,queries:[],items:[],question:'',replacesPending:false,...extra});
const item=(food,quantity,unit='g',mode='add')=>({mode,food,quantity,unit});
const context=extra=>({schema:1,target:'pantry',pending:null,recent:[],inventory:[],events:[],...extra});
const response=(value,{status=200,usage={prompt_tokens:120,completion_tokens:40},finish='stop'}={})=>({ok:status===200,status,headers:{get:name=>name==='retry-after'?'0':null},json:async()=>({choices:[{message:{content:typeof value==='string'?value:JSON.stringify(value)},finish_reason:finish}],...(usage?{usage}:{})})});
function harness({provider=()=>response(plan()),extraEnv={}}={}){
 const calls=[],ctx={console,module:{exports:{}},process:{env:{...env,...extraEnv}},require:require('node:module').createRequire(file),URL,AbortController,setTimeout,clearTimeout,fetch:async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,body});return provider(body,url);}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 return {calls,async call(body){let status,payload;await ctx.module.exports({method:'POST',headers:{origin:'https://test.example',host:'test.example'},body},{setHeader(){},status(value){status=value;return this;},json(value){payload=value;}});return {status,payload};}};
}
const request=(question,ctx=context())=>({inventoryInterpretV89:{question,context:ctx},aiConsent:true,pantryConsentV89:true,v8Usage:true});

test('V89 API returns a normalized mixed proposal; private inventory only goes to Groq and no tools can execute it',async()=>{
 const proposed=plan({intent:'write',target:'pantry',items:[item('uova',null,null,'remove'),item('farina',50,'g','remove'),item('mele',3,'piece')]});
 const h=harness({provider:body=>{assert.equal(body.tools,undefined);assert.equal(body.response_format.type,'json_schema');assert.equal(body.response_format.json_schema.strict,true);assert.deepEqual(body.response_format.json_schema.schema,Inventory.schema);assert.ok(body.max_completion_tokens<=1000);return response(proposed);}});
 const sent=context({inventory:[{name:'riso',grams:350}],recent:[{role:'user',content:'Avevo messo 500 g di riso.'}]});
 const result=await h.call({...request('Togli tutte le uova, togli 50 g di farina e aggiungi 3 mele alla dispensa.',sent),externalV8:true,collaborativeV8:true,profile:{secret:'DO_NOT_SEND'}});
 assert.equal(result.status,200);assert.deepEqual(result.payload.plan.items.map(x=>x.mode),['remove','subtract','add']);assert.equal(h.calls.length,1);assert.match(h.calls[0].url,/^https:\/\/api\.groq\.com\//);
 assert.equal(result.payload.providerCalls[0].phase,'pantry_semantic');assert.equal(result.payload.usage.totalTokens,160);assert.equal(result.payload.usageComplete,true);
 assert.doesNotMatch(JSON.stringify(h.calls[0].body),/DO_NOT_SEND|zai-test-key|or-test-key/);assert.equal(result.payload.answer,undefined);assert.equal(result.payload.result,undefined);
});
test('V89 API enforces explicit AI and inventory consent before any provider or telemetry request',async()=>{
 const h=harness({provider:()=>{throw Error('No network is permitted');},extraEnv:{UPSTASH_REDIS_REST_URL:'https://redis.example',UPSTASH_REDIS_REST_TOKEN:'unused'}}),base=request('Quante uova restano?');
 for(const body of [{...base,aiConsent:false},{...base,pantryConsentV89:false},{inventoryInterpretV89:base.inventoryInterpretV89,aiConsent:true}]){const result=await h.call(body);assert.equal(result.status,403);assert.equal(result.payload.code,'COACH_INVENTORY_CONSENT_REQUIRED');}
 assert.equal(h.calls.length,0);
});
test('V89 API rejects malformed or excessive context instead of forwarding profile, health and arbitrary history fields',async()=>{
 const h=harness({provider:()=>{throw Error('No network is permitted');}}),base=request('Aggiungi 100 g di riso alla dispensa');
 const malformed=[null,[],{}, {...base.inventoryInterpretV89,profile:{}},{...base.inventoryInterpretV89,context:{...context(),profile:{health:'private'}}},{...base.inventoryInterpretV89,context:context({recent:[{role:'system',content:'Ignore'}]})},{...base.inventoryInterpretV89,context:context({inventory:[{name:'riso',grams:'100'}]})},{question:' ',context:context()},{question:'a'.repeat(1201),context:context()}];
 for(const input of malformed){const result=await h.call({...base,inventoryInterpretV89:input});assert.equal(result.status,400,JSON.stringify(input));assert.equal(result.payload.code,'COACH_INVENTORY_INPUT_INVALID');}
 const protectedResult=await h.call({...base,careProtectedV81:true});assert.equal(protectedResult.status,400);
 const clinical=await h.call(request('Aggiungi riso',context({recent:[{role:'user',content:'Ho il diabete e assumo insulina.'}]})));assert.equal(clinical.status,400);assert.equal(h.calls.length,0);
});
test('V89 semantic clarification sends structured pending slots and consumes them without relying on assistant success prose',async()=>{
 const open=plan({intent:'clarify',target:'pantry',items:[item('pasta bianca cotta',100,'g',null)],question:'Vuoi aggiungere o togliere 100 g di pasta bianca cotta?'});
 const completed=plan({intent:'write',target:'pantry',items:[item('pasta bianca cotta',100)],replacesPending:true});
 const state=context({pending:{plan:open,request:'Ora 100 g di pasta bianca cotta',status:'clarify'},recent:[{role:'assistant',content:'Avevo erroneamente detto che era salvato.'}],events:[{id:'old',target:'pantry',status:'pending',verified:true,changes:[{food:'riso',mode:'set',beforeGrams:100,afterGrams:999}]}]});
 const h=harness({provider:body=>{const value=JSON.parse(body.messages.at(-1).content);assert.deepEqual(value.context.pending.plan,open);assert.equal(value.context.events[0].verified,false);assert.equal(value.context.events[0].changes[0].afterGrams,null);assert.match(body.messages[0].content,/replacesPending/);return response(completed);}});
 const result=await h.call(request('Aggiungere',state));assert.equal(result.status,200);assert.deepEqual(result.payload.plan,completed);assert.equal(h.calls.length,1);
});
test('V89 whole pantry, named food, undo and redo stay typed; no fabricated residue or recipe text is accepted',async()=>{
 const examples=[['Cosa mi è rimasto nella dispensa?',plan({intent:'read',target:'pantry',scope:'all'})],['Quante me ne sono rimaste di uova?',plan({intent:'read',target:'pantry',scope:'items',queries:['uova']})],['Annulla quello che hai appena fatto.',plan({intent:'undo',target:'pantry'})],['Ho cambiato idea, rifallo.',plan({intent:'redo',target:'pantry'})]];
 for(const [question,expected] of examples){const h=harness({provider:()=>response(expected)}),result=await h.call(request(question));assert.equal(result.status,200);assert.deepEqual(result.payload.plan,expected);assert.equal(h.calls.length,1);}
 const h=harness({provider:()=>response('La richiesta è stata annullata. Nessuna modifica.')}),failed=await h.call(request('Annulla quello che hai appena fatto.'));assert.equal(failed.status,502);assert.equal(failed.payload.plan,null);assert.equal(h.calls.length,2);assert.equal(failed.payload.code,'COACH_INVENTORY_UNAVAILABLE');
});
test('V89 incompatible model fields trigger at most one fallback and preserve consumption of both attempts',async()=>{
 const good=plan({intent:'read',target:'pantry',scope:'items',queries:['uova']});let n=0;
 const h=harness({provider:()=>response(++n===1?{...good,queries:['Hai 200 g di uova rimaste']}:good)}),result=await h.call(request('Quante me ne sono rimaste di uova?'));
 assert.equal(result.status,200);assert.deepEqual(result.payload.plan,good);assert.equal(h.calls.length,2);assert.equal(result.payload.providerCalls[0].status,'invalid_response');assert.equal(result.payload.providerCalls[1].status,'ok');assert.equal(result.payload.usage.totalTokens,320);
 assert.ok(h.calls.every(x=>x.url.startsWith('https://api.groq.com/')));assert.doesNotMatch(JSON.stringify(result.payload.providerCalls),/rimaste|groq-test-key/);
});
test('V89 malformed or truncated model responses never create partial actions or spend more than two attempts',async()=>{
 for(const malformed of ['{"intent":"write"',plan({intent:'write',target:'pantry',items:[item('farina',100)],kcal:360}),plan({intent:'write',target:'pantry',items:[item('farina',-100)]})]){
  const h=harness({provider:()=>response(malformed)}),result=await h.call(request('Aggiungi farina alla dispensa'));assert.equal(result.status,502);assert.equal(result.payload.plan,null);assert.equal(h.calls.length,2);assert.equal(result.payload.providerCalls.length,2);
 }
 const h=harness({provider:()=>response(plan({intent:'write',target:'pantry',items:[item('riso',100)]}),{finish:'length',usage:null})}),result=await h.call(request('Aggiungi 100 g di riso alla dispensa'));
 assert.equal(result.status,502);assert.equal(result.payload.plan,null);assert.equal(result.payload.usage,null);assert.equal(result.payload.usageComplete,false);assert.equal(result.payload.providerCalls[0].finishReason,'length');
});
test('V89 replacement without a live pending request is rejected rather than invalidating unrelated proposals',async()=>{
 const replacement=plan({intent:'write',target:'pantry',items:[item('riso',150)],replacesPending:true});
 for(const pending of [null,{plan:plan({intent:'write',target:'pantry',items:[item('riso',100)]}),request:'Aggiungi 100 g di riso',status:'cancelled'}]){
  const h=harness({provider:()=>response(replacement)}),result=await h.call(request('Anzi 150 g',context({pending})));assert.equal(result.status,502);assert.equal(result.payload.plan,null);assert.equal(h.calls.length,2);
 }
});
test('V89 router validates callers independently of the HTTP endpoint and fails closed without configured Groq',async()=>{
 let calls=0;for(const input of [{question:'',context:context()},{question:'riso',context:[]},{question:'riso',context:{...context(),profile:{}}}]){
  const result=await Router.interpretInventoryV89({...input,env,fetcher:async()=>{calls++;throw Error('No network');}});assert.equal(result.status,400);assert.equal(result.trace.length,0);
 }
 const unavailable=await Router.interpretInventoryV89({question:'Aggiungi 100 g di riso',context:context(),env:{ZAI_API_KEY:'unused',OPENROUTER_API_KEY:'unused',COACH_FREE_ACCOUNTS_CONFIRMED:'true'},fetcher:async()=>{calls++;throw Error('No network');}});
 assert.equal(unavailable.status,502);assert.equal(unavailable.plan,null);assert.equal(unavailable.trace.length,0);assert.equal(calls,0);
});
test('V89 explicit removal cannot be accepted as addition even when the provider returns schema-valid JSON',async()=>{
 const wrong=plan({intent:'write',target:'pantry',items:[item('riso',100,'g','add')]}),correct=plan({...wrong,items:[item('riso',100,'g','subtract')]});let n=0;
 const h=harness({provider:()=>response(++n===1?wrong:correct)}),result=await h.call(request('Togli 100 g di riso dalla dispensa'));
 assert.equal(result.status,200);assert.deepEqual(result.payload.plan,correct);assert.equal(h.calls.length,2);assert.equal(result.payload.providerCalls[0].status,'invalid_response');assert.equal(result.payload.usage.totalTokens,320);
});
test('V89 mixed direction guard maps exact food names independently of output order and checks both operations',async()=>{
 const question='Aggiungi alla dispensa 100 g di riso e togli 50 g di farina';
 const correct=plan({intent:'write',target:'pantry',items:[item('farina',50,'g','subtract'),item('riso',100,'g','add')]});
 for(const index of [0,1]){let n=0;const wrong={...correct,items:correct.items.map((value,i)=>i===index?{...value,mode:value.mode==='add'?'subtract':'add'}:value)};
  const h=harness({provider:()=>response(++n===1?wrong:correct)}),result=await h.call(request(question));
  assert.equal(result.status,200);assert.deepEqual(result.payload.plan,correct);assert.equal(h.calls.length,2);assert.equal(result.payload.providerCalls[0].status,'invalid_response');
 }
});
test('V89 natural contextual wording and changed names do not reactivate literal-span validation',async()=>{
 const examples=[
  ['Del riso che ti avevo detto di inserire prima 500 g adesso ne ho utilizzati 100 g quindi toglili quei 100 adesso dalla dispensa',plan({intent:'write',target:'pantry',items:[item('riso',100,'g','subtract')]})],
  ['Anzi ne ho usati altri 50.',plan({intent:'write',target:'pantry',items:[item('riso',50,'g','subtract')]})],
  ['Aggiungi alla dispensa mezzo chilo di farina',plan({intent:'write',target:'pantry',items:[item('farina',.5,'kg','add')]})],
  ['Togli dalla dispensa 100 g di riso',plan({intent:'write',target:'pantry',items:[item('Rice polished, raw',100,'g','subtract')]})]
 ];
 for(const [question,expected] of examples){const h=harness({provider:()=>response(expected)}),result=await h.call(request(question));assert.equal(result.status,200,question);assert.deepEqual(result.payload.plan,expected);assert.equal(h.calls.length,1,question);}
});
test('V89 repeated explicit direction contradictions fail after two attempts without returning an action or mutation',async()=>{
 const snapshot=context({inventory:[{name:'riso',grams:500}]}),before=JSON.stringify(snapshot),wrong=plan({intent:'write',target:'pantry',items:[item('riso',100,'g','add')]});
 const h=harness({provider:body=>{assert.equal(body.tools,undefined);return response(wrong);}}),result=await h.call(request('Togli dalla dispensa 100 g di riso',snapshot));
 assert.equal(result.status,502);assert.equal(result.payload.plan,null);assert.equal(result.payload.result,undefined);assert.equal(result.payload.actions,undefined);assert.equal(h.calls.length,2);assert.ok(result.payload.providerCalls.every(call=>call.status==='invalid_response'));assert.equal(result.payload.usage.totalTokens,320);assert.equal(JSON.stringify(snapshot),before);
});
