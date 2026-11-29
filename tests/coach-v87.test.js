const test=require('node:test'),assert=require('node:assert/strict');const P=require('../pantry-v86'),R=require('../coach-router-v81');
const history=[{role:'assistant',actions:[{operation:'pantry_command_v86',status:'applied',payload:{kind:'pantry'}}]}];
test('pantry follow-up retains destination',()=>assert.equal(P.contextualCommand('Ok ora mettici anche 2 banane',history),'Aggiungi alla dispensa 2 banane'));
test('no stale context or recipe override',()=>{assert.equal(P.contextualCommand('mettici anche 2 banane',[]),null);assert.equal(P.contextualCommand('mettici anche 2 banane nella ricetta',history),null);});
test('false pantry write detected',()=>assert.equal(P.falseWrite('Ho aggiornato la dispensa con le 2 banane.'),true));
test('Groq fallback includes both GPT models on confirmed free account',()=>{const p=R.candidates({GROQ_API_KEY:'fake',COACH_FREE_ACCOUNTS_CONFIRMED:'true'});assert(p.some(x=>x.model==='openai/gpt-oss-120b'));assert(p.some(x=>x.model==='openai/gpt-oss-20b'));});
test('external providers stay excluded by default',()=>assert(R.candidates({GROQ_API_KEY:'fake',ZAI_API_KEY:'fake',OPENROUTER_API_KEY:'fake'}).every(x=>x.provider==='groq')));

test('fit alone keeps 20B while complex analysis selects 120B',async()=>{for(const [question,expected] of [['Una ricetta fit','openai/gpt-oss-20b'],['Analizza questa ricetta e dammi una variante fit','openai/gpt-oss-20b'],['Analisi approfondita delle evidenze','openai/gpt-oss-120b']]){const r=await R.complete({env:{GROQ_API_KEY:'fake',COACH_FREE_ACCOUNTS_CONFIRMED:'true'},question,messages:[],fetcher:async(url,opts)=>({ok:true,status:200,headers:new Headers(),json:async()=>({choices:[{message:{content:'ok'},finish_reason:'stop'}]})})});assert.equal(r.data.model,expected);assert.equal(r.trace.length,1);}});
