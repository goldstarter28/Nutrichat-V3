/* V8.9 inventory protocol. Interpretation is data; only confirmed local actions write. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.NutriTraceCoachInventoryV89=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const INTENTS=['write','read','clarify','undo','redo','cancel','other'];
const TARGETS=['pantry','shopping'];
const MODES=['add','subtract','remove','set'];
const UNITS=['g','kg','ml','l','piece','tsp','tbsp'];
const PLAN_KEYS=['intent','target','scope','queries','items','question','replacesPending'];
const ITEM_KEYS=['mode','food','quantity','unit'];
const LIMITS=Object.freeze({question:1200,context:12000,recent:6,recentText:400,inventory:40,events:6,changes:20,items:20,queries:10,food:140,grams:100000});
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const shape=(x,keys)=>object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const bounded=(x,max,{empty=false,multiline=false}={})=>typeof x==='string'&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x)&&(multiline||!/[\r\n]/.test(x))&&(empty||!!x.trim());
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,' ').replace(/\s+/g,' ').trim();
const quantity=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=LIMITS.grams;
function foodName(x){
 if(!bounded(x,LIMITS.food)||!/[\p{L}]/u.test(x)||/[!?;{}<>]|https?:|\b(?:db|archive):|@/i.test(x))return null;
 const name=x.trim().replace(/\s+/g,' '),s=norm(name);
 // A label may contain a grade/percentage, but cannot be the model's reply,
 // an unresolved pronoun, a destination, an ID, or a command.
 if(/^(?:me ne|ne|me|lo|la|li|le|quest[oaie]|quell[oaie]|tutto|tutti|alimento|cibo)$/.test(s)||/\b(?:dispensa|spesa|diario|ricetta|menu)\b/.test(s)||/^(?:hai|ho|sono|e rimast|ti|mi|non risulta|dimmi|aggiung\w*|togli\w*|rimuov\w*|imposta\w*|quant[oaie])\b/.test(s)||/\b(?:rimast[oaie]|rimangono|restano|registrat[oaie]|salvat[oaie]|aggiornat[oaie])\b/.test(s))return null;
 return name;
}
const schema={type:'object',additionalProperties:false,properties:{
 intent:{type:'string',enum:INTENTS},target:{type:['string','null'],enum:[...TARGETS,null]},scope:{type:['string','null'],enum:['all','items',null]},
 queries:{type:'array',items:{type:'string'}},
 items:{type:'array',items:{type:'object',additionalProperties:false,properties:{mode:{type:['string','null'],enum:[...MODES,null]},food:{type:['string','null']},quantity:{type:['number','null']},unit:{type:['string','null'],enum:[...UNITS,null]}},required:ITEM_KEYS}},
 question:{type:'string'},replacesPending:{type:'boolean'}},required:PLAN_KEYS};
function validateItem(item,partial){
 if(!shape(item,ITEM_KEYS)||item.mode!==null&&!MODES.includes(item.mode)||item.unit!==null&&!UNITS.includes(item.unit)||item.quantity!==null&&!quantity(item.quantity))return null;
 const food=item.food===null?null:foodName(item.food);if(item.food!==null&&!food)return null;
 let mode=item.mode;
 if(mode==='remove'&&item.quantity!==null)mode='subtract';
 if(item.quantity===0&&mode!=='set')return null;
 if(item.quantity!==null&&item.unit!==null){const scale=item.unit==='kg'||item.unit==='l'?1000:1;if(item.quantity*scale>LIMITS.grams||['piece','tsp','tbsp'].includes(item.unit)&&item.quantity>10000)return null;}
 if(!partial){
  if(!mode||!food)return null;
  if(mode==='remove'){if(item.quantity!==null||item.unit!==null)return null;}
  else if(item.quantity===null||item.unit===null)return null;
 }
 return {mode,food,quantity:item.quantity,unit:item.unit};
}
function validatePlan(value){
 if(!shape(value,PLAN_KEYS)||!INTENTS.includes(value.intent)||value.target!==null&&!TARGETS.includes(value.target)||!['all','items',null].includes(value.scope)||!Array.isArray(value.queries)||value.queries.length>LIMITS.queries||!Array.isArray(value.items)||value.items.length>LIMITS.items||!bounded(value.question,300,{empty:true})||typeof value.replacesPending!=='boolean')return null;
 const plan={intent:value.intent,target:value.target,scope:value.scope,queries:[],items:[],question:value.question.trim(),replacesPending:value.replacesPending};
 for(const query of value.queries){const food=foodName(query);if(!food)return null;plan.queries.push(food);}
 if(new Set(plan.queries.map(norm)).size!==plan.queries.length)return null;
 for(const item of value.items){const clean=validateItem(item,value.intent==='clarify');if(!clean)return null;plan.items.push(clean);}
 if(plan.intent==='write'){
  if(!TARGETS.includes(plan.target)||plan.scope!==null||plan.queries.length||!plan.items.length||plan.question)return null;
 }else if(plan.intent==='read'){
  if(!TARGETS.includes(plan.target)||plan.items.length||plan.question||plan.scope==='all'&&plan.queries.length||plan.scope==='items'&&!plan.queries.length||plan.scope===null)return null;
 }else if(plan.intent==='clarify'){
  if(plan.scope!==null||plan.queries.length||!plan.question)return null;
 }else if(plan.scope!==null||plan.queries.length||plan.items.length||plan.question)return null;
 if(plan.replacesPending&&!['write','clarify'].includes(plan.intent))return null;
 return plan;
}
function validateContext(value){
 if(!shape(value,['schema','target','pending','recent','inventory','events'])||value.schema!==1||value.target!==null&&!TARGETS.includes(value.target)||!Array.isArray(value.recent)||value.recent.length>LIMITS.recent||!Array.isArray(value.inventory)||value.inventory.length>LIMITS.inventory||!Array.isArray(value.events)||value.events.length>LIMITS.events)return null;
 const out={schema:1,target:value.target,pending:null,recent:[],inventory:[],events:[]};
 if(value.pending!==null){
  const p=value.pending;if(!shape(p,['plan','request','status'])||!bounded(p.request,LIMITS.question,{multiline:true})||!['clarify','pending','failed','cancelled'].includes(p.status))return null;
  const plan=validatePlan(p.plan);if(!plan||!['write','clarify'].includes(plan.intent))return null;
  out.pending={plan,request:p.request.trim(),status:p.status};
 }
 for(const row of value.recent){if(!shape(row,['role','content'])||!['user','assistant'].includes(row.role)||!bounded(row.content,LIMITS.recentText,{multiline:true}))return null;out.recent.push({role:row.role,content:row.content.trim()});}
 for(const row of value.inventory){const name=foodName(row?.name);if(!shape(row,['name','grams'])||!name||row.grams!==null&&!quantity(row.grams))return null;out.inventory.push({name,grams:row.grams});}
 for(const event of value.events){
  if(!shape(event,['id','target','status','verified','changes'])||!bounded(event.id,120)||!TARGETS.includes(event.target)||!['applied','pending','undone','cancelled'].includes(event.status)||typeof event.verified!=='boolean'||!Array.isArray(event.changes)||!event.changes.length||event.changes.length>LIMITS.changes)return null;
  const verified=event.status==='applied'&&event.verified,clean={id:event.id,target:event.target,status:event.status,verified,changes:[]};
  for(const row of event.changes){const food=foodName(row?.food);if(!shape(row,['food','mode','beforeGrams','afterGrams'])||!food||!MODES.includes(row.mode)||row.beforeGrams!==null&&!quantity(row.beforeGrams)||row.afterGrams!==null&&!quantity(row.afterGrams))return null;
   clean.changes.push({food,mode:row.mode,beforeGrams:verified?row.beforeGrams:null,afterGrams:verified?row.afterGrams:null});
  }
  out.events.push(clean);
 }
 try{if(JSON.stringify(out).length>LIMITS.context)return null;}catch{return null;}
 return out;
}
return {schema,validatePlan,validateContext,foodName,LIMITS};
});
