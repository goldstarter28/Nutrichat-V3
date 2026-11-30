'use strict';
// Usage-only telemetry. No request/hour/minute/day admission checks.
// Keys are model-specific, contain only aggregate numbers and expire after 48h.
const dayOf=(d=new Date())=>d.toISOString().slice(0,10);
const key=(model,d)=>'nutritrace:coach:v737:usage:'+model+':'+dayOf(d);
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
function normalize(usage){const prompt=count(usage?.prompt_tokens),completion=count(usage?.completion_tokens);if(prompt===null||completion===null)return null;return {prompt,completion,cached:Math.min(prompt,count(usage?.prompt_tokens_details?.cached_tokens)||0),calls:1};}
const RECORD=`local k=KEYS[1]
redis.call('HINCRBY',k,'prompt',ARGV[1]);redis.call('HINCRBY',k,'completion',ARGV[2]);redis.call('HINCRBY',k,'cached',ARGV[3]);redis.call('HINCRBY',k,'calls',1);redis.call('EXPIRE',k,172800)
if ARGV[4] and ARGV[4]~='' then local p='m:'..ARGV[4]..':' redis.call('HINCRBY',k,p..'prompt',ARGV[1]);redis.call('HINCRBY',k,p..'completion',ARGV[2]);redis.call('HINCRBY',k,p..'cached',ARGV[3]);redis.call('HINCRBY',k,p..'calls',1) end
return redis.call('HMGET',k,'prompt','completion','cached','calls')`;
function config(env){if(!env.UPSTASH_REDIS_REST_URL||!env.UPSTASH_REDIS_REST_TOKEN)return null;return {url:env.UPSTASH_REDIS_REST_URL,token:env.UPSTASH_REDIS_REST_TOKEN};}
async function command(c,body,fetcher){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),3000);try{const r=await fetcher(c.url.replace(/\/$/,'')+'/',{method:'POST',signal:ctrl.signal,headers:{Authorization:'Bearer '+c.token,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error('Usage telemetry HTTP error');const data=await r.json();if(data.error)throw Error('Usage telemetry unavailable');return data.result;}finally{clearTimeout(timer);}}
function reference(model,env){const configured=Number(env.COACH_DAILY_TOKEN_REFERENCE);return Number.isSafeInteger(configured)&&configured>0?configured:/^openai\/gpt-oss-(20b|120b)$/.test(model)?200000:null;}
function snapshot(result,model,now,env){if(!Array.isArray(result)||result.length!==4)throw Error('Invalid usage data');const values=result.map(v=>v==null?0:Number(v));if(values.some(v=>!Number.isSafeInteger(v)||v<0))throw Error('Invalid usage counters');const [prompt,completion,cached,calls]=values;return {date:dayOf(now),model,prompt,completion,cached:Math.min(prompt,cached),calls,totalTokens:prompt+completion,uncachedTokens:prompt+completion-Math.min(prompt,cached),used:prompt+completion-Math.min(prompt,cached),reference:reference(model,env),asOf:now.toISOString(),scope:'app-observed-utc',sinceVersion:'7.3.7'};}
async function record(model,usage,{env=process.env,fetcher=globalThis.fetch,now=new Date(),provider=null,providerModel=null}={}){const c=config(env),u=normalize(usage);if(!c||!u)return null;return snapshot(await command(c,['EVAL',RECORD,'1',key(model,now),String(u.prompt),String(u.completion),String(u.cached),...(/^(?:groq|zai|cloudflare|openrouter)$/.test(provider||'')&&/^[a-zA-Z0-9_@.\/:+-]{1,120}$/.test(providerModel||'')?[provider+'|'+providerModel]:[])],fetcher),model,now,env);}
async function read(model,{env=process.env,fetcher=globalThis.fetch,now=new Date()}={}){const c=config(env);if(!c)return null;return snapshot(await command(c,['HMGET',key(model,now),'prompt','completion','cached','calls'],fetcher),model,now,env);}
// V8.7.2 keeps legacy `calls` as usage reports. Provider attempts are measured
// separately, including failed calls for which the provider reported no usage.
const trackedCount = value => value == null ? null : count(Number(value));
const providerKey = (provider, model) => /^(?:groq|zai|cloudflare|openrouter)$/.test(provider || '') && /^[a-zA-Z0-9_@.\/:+-]{1,120}$/.test(model || '') ? provider + '|' + model : null;
const trackedPhase = phase => /^(?:chat|semantic|pantry_semantic|vision|review)$/.test(phase || '') ? phase : 'unknown';
function traceRows(trace) {
 const rows = [];
 for (const call of Array.isArray(trace) ? trace : []) {
  const id = providerKey(call?.provider, call?.model);
  if (!id) continue;
  const usage = normalize(call.usage);
  const status = typeof call.status === 'string' && /^(?:ok|attempted|timeout|connection|invalid_response|http_\d{3})$/.test(call.status) ? call.status : 'unknown';
  rows.push({id, phase:trackedPhase(call.phase), status, usage});
 }
 return rows;
}
const RECORD_TRACE = `local k=KEYS[1]
local rows=cjson.decode(ARGV[1])
redis.call('HSETNX',k,'attemptsSinceV872',ARGV[2])
for _,r in ipairs(rows) do
 local p='m:'..r.id..':'
 local t='p:'..r.id..'|'..r.phase..':'
 for _,prefix in ipairs({'',p,t}) do
  redis.call('HINCRBY',k,prefix..'providerAttemptsV872',1)
  if r.usage~=cjson.null then
   redis.call('HINCRBY',k,prefix..'usageReportsV872',1)
   redis.call('HINCRBY',k,prefix..'prompt',r.usage.prompt)
   redis.call('HINCRBY',k,prefix..'completion',r.usage.completion)
   redis.call('HINCRBY',k,prefix..'cached',r.usage.cached)
   redis.call('HINCRBY',k,prefix..'calls',1)
  else
   redis.call('HINCRBY',k,prefix..'unreportedAttemptsV872',1)
  end
 end
 redis.call('HSET',k,p..'lastStatusV872',r.status,t..'lastStatusV872',r.status)
end
redis.call('EXPIRE',k,172800)
return redis.call('HGETALL',k)`;
function measuredCounters(entries, prefix='') {
 const attempts = trackedCount(entries[prefix+'providerAttemptsV872']);
 return {
  providerAttempts:attempts,
  usageReports:attempts === null ? null : trackedCount(entries[prefix+'usageReportsV872']) ?? 0,
  unreportedAttempts:attempts === null ? null : trackedCount(entries[prefix+'unreportedAttemptsV872']) ?? 0,
  lastStatus:typeof entries[prefix+'lastStatusV872'] === 'string' ? entries[prefix+'lastStatusV872'] : null
 };
}
function parseBreakdown(result,model,now,env){
 const entries=Array.isArray(result)?Object.fromEntries(Array.from({length:Math.floor(result.length/2)},(_,i)=>[result[i*2],result[i*2+1]])):result;
 if(!entries||typeof entries!=='object')throw Error('Invalid usage breakdown');
 const base=snapshot(['prompt','completion','cached','calls'].map(k=>entries[k]??null),model,now,env),byModel=new Map(),phases=new Map();
 for(const [k,v] of Object.entries(entries)){
  const m=/^m:(groq|zai|cloudflare|openrouter)\|(.+):(prompt|completion|cached|calls|providerAttemptsV872|usageReportsV872|unreportedAttemptsV872|lastStatusV872)$/.exec(k);
  const p=/^p:(groq|zai|cloudflare|openrouter)\|(.+)\|(chat|semantic|pantry_semantic|vision|review|unknown):(prompt|completion|cached|calls|providerAttemptsV872|usageReportsV872|unreportedAttemptsV872|lastStatusV872)$/.exec(k);
  if(!m&&!p)continue;
  const match=m||p,metric=m?match[3]:match[4],map=m?byModel:phases,id=match[1]+'|'+match[2]+(p?'|'+match[3]:''),prefix=(m?'m:':'p:')+id+':';
  if(metric!=='lastStatusV872'&&trackedCount(v)===null)continue;
  const row=map.get(id)||{provider:match[1],model:match[2],...(p?{phase:match[3]}:{}),prompt:0,completion:0,cached:0,calls:0,...measuredCounters(entries,prefix)};
  if(['prompt','completion','cached','calls'].includes(metric))row[metric]=Number(v);
  map.set(id,row);
 }
 const measured=measuredCounters(entries),attemptsSince=typeof entries.attemptsSinceV872==='string'&&/^\d{4}-\d\d-\d\dT/.test(entries.attemptsSinceV872)?entries.attemptsSinceV872:null;
 const decorate=row=>({...row,totalTokens:row.prompt+row.completion,historicalUsageReports:Math.max(0,row.calls-(row.usageReports??0)),attemptsComplete:row.providerAttempts!==null&&row.calls===(row.usageReports??0)});
 return {...base,...measured,attemptsSince,attemptsSinceVersion:'8.7.2',historicalUsageReports:Math.max(0,base.calls-(measured.usageReports??0)),attemptsComplete:measured.providerAttempts!==null&&base.calls===(measured.usageReports??0),models:[...byModel.values()].map(decorate),phases:[...phases.values()].map(decorate)};
}
async function recordTrace(model,trace,{env=process.env,fetcher=globalThis.fetch,now=new Date()}={}){
 const c=config(env),rows=traceRows(trace);
 if(!c||!rows.length)return null;
 return parseBreakdown(await command(c,['EVAL',RECORD_TRACE,'1',key(model,now),JSON.stringify(rows),now.toISOString()],fetcher),model,now,env);
}
async function readBreakdown(model,{env=process.env,fetcher=globalThis.fetch,now=new Date()}={}){const c=config(env);if(!c)return null;return parseBreakdown(await command(c,['HGETALL',key(model,now)],fetcher),model,now,env);}
function providerLimits(response){const get=k=>response?.headers?.get?.(k),integer=k=>{const v=get(k);return v!==null&&v!==undefined&&/^\d+$/.test(String(v))?Number(v):null;};return {minuteTokens:integer('x-ratelimit-limit-tokens'),minuteRemaining:integer('x-ratelimit-remaining-tokens'),dayRequests:integer('x-ratelimit-limit-requests'),dayRequestsRemaining:integer('x-ratelimit-remaining-requests'),resetTokens:get('x-ratelimit-reset-tokens')||null,resetRequests:get('x-ratelimit-reset-requests')||null};}
module.exports={normalize,record,recordTrace,traceRows,read,readBreakdown,parseBreakdown,reference,providerLimits,key,dayOf};
