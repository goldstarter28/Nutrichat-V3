'use strict';
// Usage-only telemetry. No request/hour/minute/day admission checks.
// Keys are model-specific, contain only aggregate numbers and expire after 48h.
const dayOf=(d=new Date())=>d.toISOString().slice(0,10);
const key=(model,d)=>'nutritrace:coach:v737:usage:'+model+':'+dayOf(d);
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
function normalize(usage){const prompt=count(usage?.prompt_tokens),completion=count(usage?.completion_tokens);if(prompt===null||completion===null)return null;return {prompt,completion,cached:Math.min(prompt,count(usage?.prompt_tokens_details?.cached_tokens)||0),calls:1};}
const RECORD=`local k=KEYS[1]
redis.call('HINCRBY',k,'prompt',ARGV[1]);redis.call('HINCRBY',k,'completion',ARGV[2]);redis.call('HINCRBY',k,'cached',ARGV[3]);redis.call('HINCRBY',k,'calls',1);redis.call('EXPIRE',k,172800)
return redis.call('HMGET',k,'prompt','completion','cached','calls')`;
function config(env){if(!env.UPSTASH_REDIS_REST_URL||!env.UPSTASH_REDIS_REST_TOKEN)return null;return {url:env.UPSTASH_REDIS_REST_URL,token:env.UPSTASH_REDIS_REST_TOKEN};}
async function command(c,body,fetcher){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),3000);try{const r=await fetcher(c.url.replace(/\/$/,'')+'/',{method:'POST',signal:ctrl.signal,headers:{Authorization:'Bearer '+c.token,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error('Usage telemetry HTTP error');const data=await r.json();if(data.error)throw Error('Usage telemetry unavailable');return data.result;}finally{clearTimeout(timer);}}
function reference(model,env){const configured=Number(env.COACH_DAILY_TOKEN_REFERENCE);return Number.isSafeInteger(configured)&&configured>0?configured:/^openai\/gpt-oss-(20b|120b)$/.test(model)?200000:null;}
function snapshot(result,model,now,env){if(!Array.isArray(result)||result.length!==4)throw Error('Invalid usage data');const values=result.map(v=>v==null?0:Number(v));if(values.some(v=>!Number.isSafeInteger(v)||v<0))throw Error('Invalid usage counters');const [prompt,completion,cached,calls]=values;return {date:dayOf(now),model,prompt,completion,cached:Math.min(prompt,cached),calls,totalTokens:prompt+completion,uncachedTokens:prompt+completion-Math.min(prompt,cached),used:prompt+completion-Math.min(prompt,cached),reference:reference(model,env),asOf:now.toISOString(),scope:'app-observed-utc',sinceVersion:'7.3.7'};}
async function record(model,usage,{env=process.env,fetcher=globalThis.fetch,now=new Date()}={}){const c=config(env),u=normalize(usage);if(!c||!u)return null;return snapshot(await command(c,['EVAL',RECORD,'1',key(model,now),String(u.prompt),String(u.completion),String(u.cached)],fetcher),model,now,env);}
async function read(model,{env=process.env,fetcher=globalThis.fetch,now=new Date()}={}){const c=config(env);if(!c)return null;return snapshot(await command(c,['HMGET',key(model,now),'prompt','completion','cached','calls'],fetcher),model,now,env);}
function providerLimits(response){const get=k=>response?.headers?.get?.(k),integer=k=>{const v=get(k);return v!==null&&v!==undefined&&/^\d+$/.test(String(v))?Number(v):null;};return {minuteTokens:integer('x-ratelimit-limit-tokens'),minuteRemaining:integer('x-ratelimit-remaining-tokens'),dayRequests:integer('x-ratelimit-limit-requests'),dayRequestsRemaining:integer('x-ratelimit-remaining-requests'),resetTokens:get('x-ratelimit-reset-tokens')||null,resetRequests:get('x-ratelimit-reset-requests')||null};}
module.exports={normalize,record,read,reference,providerLimits,key,dayOf};
