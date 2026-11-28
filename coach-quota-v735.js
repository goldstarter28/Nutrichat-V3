'use strict';
// Free-only quota guard. Atomic Redis reservations protect concurrent requests;
// reconcile only when Groq reports real usage. Missing usage remains conservative.
const crypto=require('node:crypto');
const MINUTE_TOKENS=7500,DAY_TOKENS=180000;
const RESERVE=`local g=tonumber(redis.call('GET',KEYS[1]) or '0')
local u=tonumber(redis.call('GET',KEYS[2]) or '0')
local d=tonumber(redis.call('GET',KEYS[3]) or '0')
local m=tonumber(redis.call('GET',KEYS[4]) or '0')
local cost=tonumber(ARGV[3])
if g>=tonumber(ARGV[1]) then return -1 end
if u>=tonumber(ARGV[2]) then return -2 end
if d+cost>tonumber(ARGV[4]) then return -3 end
if m+cost>tonumber(ARGV[5]) then return -4 end
redis.call('INCR',KEYS[1]);redis.call('EXPIRE',KEYS[1],172800)
redis.call('INCR',KEYS[2]);redis.call('EXPIRE',KEYS[2],7200)
redis.call('INCRBY',KEYS[3],cost);redis.call('EXPIRE',KEYS[3],172800)
redis.call('INCRBY',KEYS[4],cost);redis.call('EXPIRE',KEYS[4],120)
return 1`;
// Fixed window keys belong to this reservation, not the current time. INCRBY
// keeps expiration. Never recreate expired keys or make their balance negative.
const SETTLE=`local delta=tonumber(ARGV[1])
for i=1,2 do
 local v=redis.call('GET',KEYS[i])
 if v then
  local n=tonumber(v)
  local change=delta
  if n+change<0 then change=-n end
  redis.call('INCRBY',KEYS[i],change)
 end
end
return 1`;
function setting(value,fallback,max){const n=Number(value||fallback);if(!Number.isSafeInteger(n)||n<1||n>max)throw Error('Invalid Coach quota setting');return n;}
function config(env){const url=env.UPSTASH_REDIS_REST_URL,token=env.UPSTASH_REDIS_REST_TOKEN,secret=env.COACH_QUOTA_HASH_SECRET;if(!url||!token||!secret||secret.length<32)throw Error('Quota config missing');return {url,token,secret,globalLimit:setting(env.COACH_GLOBAL_DAILY_LIMIT,100,10000),ipLimit:setting(env.COACH_IP_HOURLY_LIMIT,20,1000)};}
function windows(ip,secret,now){const iso=now.toISOString(),day=iso.slice(0,10),hour=iso.slice(0,13),minute=iso.slice(0,16),hash=crypto.createHmac('sha256',secret).update(String(ip)).digest('hex').slice(0,32);return ['nutritrace:coach:day:'+day,'nutritrace:coach:hour:'+hour+':'+hash,'nutritrace:coach:tokens-day:'+day,'nutritrace:coach:tokens-minute:'+minute];}
async function command(c,body,fetcher){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);try{const r=await fetcher(c.url.replace(/\/$/,'')+'/',{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+c.token,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error('Redis HTTP '+r.status);const data=await r.json();if(data.error)throw Error('Redis quota command failed');return data.result;}finally{clearTimeout(timer);}}
function secondsTo(now,ms){return Math.max(1,Math.ceil((ms-now.getTime()%ms)/1000));}
function denial(code,now){switch(code){case -1:return{code:'COACH_DAILY_REQUEST_LIMIT',error:'Limite giornaliero delle richieste gratuite dell’app raggiunto.',retryAfter:secondsTo(now,86400000)};case -2:return{code:'COACH_USER_HOUR_LIMIT',error:'Limite orario di richieste AI per questo accesso raggiunto.',retryAfter:secondsTo(now,3600000)};case -3:return{code:'COACH_DAILY_TOKEN_LIMIT',error:'Budget giornaliero gratuito di token dell’app raggiunto.',retryAfter:secondsTo(now,86400000)};case -4:return{code:'COACH_MINUTE_TOKEN_LIMIT',error:'Budget di token AI di questo minuto raggiunto. Puoi riprovare al rinnovo.',retryAfter:secondsTo(now,60000)};default:return{code:'COACH_QUOTA_LIMIT',error:'Budget gratuito dell’app temporaneamente non disponibile.',retryAfter:secondsTo(now,60000)};}}
async function reserve({ip,estimatedTokens,env=process.env,fetcher=globalThis.fetch,now=new Date()}){if(!Number.isSafeInteger(estimatedTokens)||estimatedTokens<1||estimatedTokens>MINUTE_TOKENS)throw Error('Invalid reservation');const c=config(env),keys=windows(ip,c.secret,now);const raw=await command(c,['EVAL',RESERVE,'4',...keys,String(c.globalLimit),String(c.ipLimit),String(estimatedTokens),String(DAY_TOKENS),String(MINUTE_TOKENS)],fetcher);if(![1,0,-1,-2,-3,-4,'1','0','-1','-2','-3','-4'].includes(raw))throw Error('Invalid Redis quota response');const code=Number(raw);return code===1?{allowed:true,keys,estimatedTokens}:{allowed:false,...denial(code,now)};}
function usageTokens(usage){if(!usage||typeof usage!=='object')return null;const p=usage.prompt_tokens,c=usage.completion_tokens;let total=usage.total_tokens;if(!Number.isSafeInteger(total)&&Number.isSafeInteger(p)&&p>=0&&Number.isSafeInteger(c)&&c>=0)total=p+c;if(!Number.isSafeInteger(total)||total<0)return null;const cached=usage.prompt_tokens_details?.cached_tokens;return total-(Number.isSafeInteger(cached)&&cached>=0&&cached<=total&&(!Number.isSafeInteger(p)||cached<=p)?cached:0);}
async function reconcile(reservation,usage,{env=process.env,fetcher=globalThis.fetch}={}){if(!reservation?.allowed)return false;const actual=usageTokens(usage);if(actual===null)return false;const delta=actual-reservation.estimatedTokens;if(!delta)return true;const c=config(env),result=await command(c,['EVAL',SETTLE,'2',reservation.keys[2],reservation.keys[3],String(delta)],fetcher);if(![1,'1'].includes(result))throw Error('Invalid Redis settlement response');return true;}
function estimate(messages,tools,output=1600){const input=Buffer.byteLength(JSON.stringify(messages),'utf8')+(tools?Buffer.byteLength(JSON.stringify(tools),'utf8'):0);return Math.ceil(input/3)+128+output;}
function retryAfter(response){const raw=response?.headers?.get?.('retry-after');if(raw==null||raw==='')return null;const n=Number(raw);if(Number.isFinite(n)&&n>=0)return Math.max(1,Math.min(86400,Math.ceil(n)));const d=Date.parse(raw);return Number.isFinite(d)?Math.max(1,Math.min(86400,Math.ceil((d-Date.now())/1000))):null;}
module.exports={reserve,reconcile,estimate,usageTokens,denial,retryAfter,windows,MINUTE_TOKENS,DAY_TOKENS};
