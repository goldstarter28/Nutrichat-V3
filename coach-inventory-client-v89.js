/* Conversation state for inventory. Stored plans and receipts are data, never prose to reparse. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.NutriTraceCoachInventoryClientV89=api;})(typeof window!=='undefined'?window:globalThis,function(root){
'use strict';
const Protocol=root.NutriTraceCoachInventoryV89||(typeof require==='function'?require('./coach-inventory-v89.js'):null);
const Pantry=root.NutriTracePantryV86||(typeof require==='function'?require('./pantry-v86.js'):null);
const Resolver=root.NutriTraceCoachFoodResolverV81||(typeof require==='function'?require('./coach-food-resolver-v81.js'):null);
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,' ').replace(/[^a-z0-9%]+/g,' ').trim();
const copy=x=>JSON.parse(JSON.stringify(x));
const validNumber=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100000;
const empty=(intent,target=null)=>({intent,target,scope:null,queries:[],items:[],question:'',replacesPending:false});
function actions(history){return (history||[]).flatMap(m=>m.role==='assistant'?(m.actions||[]):[]).filter(a=>a.operation==='pantry_command_v86');}
function lastAssistant(history){return [...(history||[])].reverse().find(m=>m.role==='assistant')||null;}
function pending(history){
 // Read-only turns do not consume a pending clarification. A new unrelated
 // answer or an explicit terminal state does close its conversational scope.
 const message=[...(history||[])].reverse().find(m=>m.role==='assistant'&&m.inventoryV89?.status!=='read'),state=message?.inventoryV89;
 if(state&&['clarify','pending','failed'].includes(state.status)&&Protocol.validatePlan(state.plan)){
  const active=(message.actions||[]).filter(a=>a.operation==='pantry_command_v86');
  if(active.length&&!active.some(a=>a.status==='pending'))return null;
  return {plan:copy(state.plan),request:String(state.request||'').slice(0,1200),status:state.status,messageId:message.id,actionIds:active.filter(a=>a.status==='pending').map(a=>a.id)};
 }
 const action=(message?.actions||[]).find(a=>a.operation==='pantry_command_v86'&&a.status==='pending'&&a.request?.planV89);
 if(action)return {plan:copy(action.request.planV89),request:action.request.command||'',status:'pending',messageId:message.id,actionIds:[action.id]};
 return null;
}
function names(row,snapshot){const food=(snapshot?.foods||[]).find(f=>f.id===row.foodId),aliases=(snapshot?.profile?.coachFoodAliasesV871||[]).find(x=>x.foodId===row.foodId)?.names||[];return [...new Set([...aliases,row.name,food?.name,food?.officialName,...(food?.aliases||[])].filter(Boolean))];}
function label(row,snapshot){return names(row,snapshot).find(x=>Protocol.foodName(x))||'Alimento senza nome';}
function rowsFor(snapshot,target){return target==='shopping'?snapshot?.profile?.shoppingV73?.items||[]:snapshot?.profile?.plannerV72?.pantry||[];}
function recentTarget(history){
 const p=pending(history);if(p?.plan.target)return p.plan.target;
 // A topic change ends implicit inventory context. It never borrows a recipe's foods.
 for(const message of [...(history||[])].reverse().slice(0,8)){
  if(message.role==='assistant'){
   if((message.recipeDrafts||[]).length||(message.actions||[]).some(a=>a.operation!=='pantry_command_v86'))return null;
   if(message.inventoryV89?.plan?.target)return message.inventoryV89.plan.target;
   const a=(message.actions||[]).filter(a=>a.operation==='pantry_command_v86'&&!['cancelled','superseded'].includes(a.status)).at(-1);
   if(a)return a.payload?.kind==='shopping'?'shopping':'pantry';
  }
  if(message.role==='user'){
   const q=norm(message.content);
   if(/\b(?:ricetta|ricette|diario|allenamento|kcal|calorie|metabolismo)\b/.test(q)&&!/\b(?:dispensa|spesa)\b/.test(q))return null;
   if(/\bdispensa\b/.test(q))return 'pantry';if(/\bspesa\b/.test(q))return 'shopping';
  }
 }
 return null;
}
function route(question,history=[]){
 const q=norm(question),p=pending(history),prior=recentTarget(history);
 const pantry=/\b(?:dispensa|scorte)\b/.test(q),shopping=/\b(?:spesa|acquisti)\b/.test(q);
 // Generated shopping from habits/archive and recipes keep their existing typed flows.
 if(/\b(?:ricett\w*|menu|diario|calorie|kcal)\b/.test(q)&&!/\b(?:aggiung\w*|togli\w*|rimuov\w*|metti|inserisci|imposta|correggi)\b/.test(q))return null;
 if(shopping&&/\b(?:abitudini|abituale|archivio|settimana|settimanale)\b/.test(q)&&!/(?:\d|mezzo|mezzo chilo)/.test(q))return null;
 if(pantry||shopping){
  const target=pantry&&shopping?(/\b(?:in|nella|alla|dalla) dispensa\b/.test(q)?'pantry':/\b(?:alla|nella|dalla) (?:lista della )?spesa\b/.test(q)?'shopping':null):pantry?'pantry':'shopping';
  return {target};
 }
 if(control(question,history))return {target:prior};
 if(prior&&(p||/\b(?:aggiung\w*|togli\w*|sottr\w*|rimuov\w*|mett\w*|usat\w*|utilizzat\w*|consumat\w*|rimast\w*|rimang\w*|restan\w*|corregg\w*|quant[ei oa]+|densita|intendevo|intendo)\b/.test(q)||/^(?:ora|adesso|anzi)\b/.test(q)))return {target:prior};
 return null;
}
function control(question,history=[]){
 const q=norm(question),prior=/\bspesa$/.test(q)?'shopping':/\bdispensa$/.test(q)?'pantry':recentTarget(history);
 if(!prior&&!pending(history))return null;
 if(prior&&Pantry.contextualRequest(question,history)?.kind==='redo')return empty('redo',prior);
 if(/^(?:ho cambiato idea )?(?:rifallo|rifalla|rifai|ripeti|riapplica|ripristina l operazione annullata)(?: (?:l ultima|la precedente|la) (?:azione|operazione|modifica)(?: annullata)?)?$/.test(q))return empty('redo',prior);
 if(/^(?:lascia perdere|non farlo|non farla|non procedere|cancella la proposta|annulla la proposta|annulla questa proposta|annulla il chiarimento)$/.test(q))return empty('cancel',prior);
 if(/^(?:annulla|torna indietro)(?: (?:quello che hai appena fatto|l ultima modifica|l ultima operazione|l ultima azione|la modifica|questa operazione))?(?: (?:alla|della|in|nella) (?:dispensa|spesa))?$/.test(q))return empty(pending(history)&&(q==='annulla'||q.includes('quello che hai appena fatto')||q.includes('questa operazione'))?'cancel':'undo',prior);
 return null;
}
function recentTargetWithoutPending(history){const a=actions(history).filter(a=>!['cancelled','superseded'].includes(a.status)).at(-1);return a?a.payload?.kind==='shopping'?'shopping':'pantry':null;}
function simpleRead(question,history,snapshot){
 const q=norm(question),target=/\b(?:dispensa|scorte)\b/.test(q)?'pantry':/\bspesa\b/.test(q)?'shopping':recentTarget(history)||'pantry';
 // Two scopes can express a comparison, exclusion or transfer. Let the
 // interpreter resolve their relation instead of choosing a keyword winner.
 if(/\b(?:dispensa|scorte)\b/.test(q)&&/\b(?:spesa|acquisti)\b/.test(q))return null;
 if(/\b(?:sei sicur[oa]|registrat\w*|verific\w*|controll\w*)\b/.test(q))return null;
 if(/\b(?:aggiung\w*|togli\w*|sottr\w*|rimuov\w*|elimin\w*|cancell\w*|imposta\w*|corregg\w*|calorie|kcal|ricetta|prepara)\b/.test(q))return null;
 if(!/\b(?:quant[oaie]|cosa|elenca|mostra|vedere|vedi|contenuto|lista)\b/.test(q))return null;
 if(/\b(?:dispensa|scorte|spesa)\b/.test(q)&&(/\b(?:cosa|elenca|mostra|contenuto|lista completa|tutto)\b/.test(q)||Pantry.readResource(question)))return {...empty('read',target),scope:'all'};
 if(!/\b(?:quant[oaie]|rimast[oaie]|rimangono|restano)\b/.test(q))return null;
 const hits=[];
 for(const row of rowsFor(snapshot,target)){
  const hit=names(row,snapshot).filter(x=>Protocol.foodName(x)).map(x=>({name:x,key:norm(x)})).filter(x=>x.key&&(' '+q+' ').includes(' '+x.key+' ')).sort((a,b)=>b.key.length-a.key.length)[0];
  if(hit&&!hits.some(x=>norm(x)===hit.key))hits.push(hit.name);
 }
 const specific=hits.filter(name=>{let remainder=' '+q+' ';for(const other of hits)if(norm(other)!==norm(name)&&(' '+norm(other)+' ').includes(' '+norm(name)+' '))remainder=remainder.replaceAll(' '+norm(other)+' ',' ');return remainder.includes(' '+norm(name)+' ');});
 if(specific.length&&specific.length<=10)return {...empty('read',target),scope:'items',queries:specific};
 return null;
}
function itemFromText(raw,mode=null){
 const parsed=Resolver.parseLine(raw),food=Protocol.foodName(Pantry.cleanName(parsed.name));
 if(!food)return null;
 if(validNumber(parsed.grams))return {mode,food,quantity:parsed.grams,unit:'g'};
 if(validNumber(parsed.volumeMl))return {mode,food,quantity:parsed.volumeMl,unit:'ml'};
 if(validNumber(parsed.count)&&parsed.quantityKind==='count')return {mode,food,quantity:parsed.count,unit:'piece'};
 if(parsed.quantityKind==='household'&&validNumber(parsed.count)){
  const unit=/^(?:pz\.?|pezz[io]|unita)$/i.test(parsed.measure)?'piece':/^(?:cucchiain[oi]|tsp|teaspoons?)$/i.test(parsed.measure)?'tsp':/^(?:cucchia[io]|cucchiai|tbsp|tablespoons?)$/i.test(parsed.measure)?'tbsp':null;
  if(unit)return {mode,food,quantity:parsed.count,unit};
 }
 // Legacy syntax includes trailing quantities and zero for absolute totals.
 try{const p=Pantry.parseItem(raw,{allowMissing:mode==='remove',allowZero:mode==='set'});if(p.quantityKind==='count')return {mode,food:p.name,quantity:p.count,unit:'piece'};if(validNumber(p.grams))return {mode,food:p.name,quantity:p.grams,unit:'g'};if(mode==='remove')return {mode,food:p.name,quantity:null,unit:null};}catch{}
 return mode==='remove'?{mode,food,quantity:null,unit:null}:null;
}
function localPlan(question,history=[],snapshot={}){
 const read=simpleRead(question,history,snapshot);if(read)return read;
 const ctrl=control(question,history);if(ctrl)return ctrl;
 const p=pending(history),q=norm(question),target=p?.plan.target||recentTarget(history),modes={aggiungi:'add',aggiungere:'add',aggiungili:'add',aggiungila:'add',togli:'subtract',togliere:'subtract',sottrai:'subtract',sottrarre:'subtract',rimuovi:'remove'};
 if(p&&p.plan.intent==='clarify'){
  let plan=copy(p.plan),changed=false;
  if(modes[q]){plan.items=plan.items.map(x=>x.mode===null?{...x,mode:modes[q]}:x);changed=true;}
  if(/^(?:alla|nella|in) dispensa$/.test(q)){plan.target='pantry';changed=true;}
  if(/^(?:alla|nella|in) (?:lista della )?spesa$/.test(q)){plan.target='shopping';changed=true;}
  if(changed){plan={...plan,intent:'write',question:'',replacesPending:true};if(Protocol.validatePlan(plan))return plan;}
 }
 // Capture an incomplete quantity as slots; a reply such as "aggiungi" fills
 // the missing action without asking again for a known food or quantity.
 const bare=String(question).trim().replace(/^(?:ok[, ]+)?(?:ora|adesso)\s+/i,'').replace(/[.!?]+$/,'');
 if(target&&/^\d|^(?:un[ao]?|due|tre|mezzo|mezza)\b/i.test(bare)&&!Pantry.classify(question)){
  const item=itemFromText(bare);if(item){const plan={...empty('clarify',target),items:[item],question:'Vuoi aggiungere o sottrarre '+bare+' '+(target==='pantry'?'dalla dispensa':'dalla spesa')+'?'};if(Protocol.validatePlan(plan))return plan;}
 }
 return null;
}
function context(history,snapshot,target=null){
 const p=pending(history),events=[];
 for(const a of actions(history).slice(-6)){
  const status=['applied','pending','undone'].includes(a.status)?a.status:'cancelled',verified=status==='applied'&&a.result?.verified===true;
  const changes=(a.payload?.changes||[]).slice(0,20).map(c=>{const r=(a.result?.changes||[]).find(x=>x.foodId===c.foodId),food=Protocol.foodName(c.spokenName)||Protocol.foodName(label({foodId:c.foodId,name:c.name},snapshot));return food?{food,mode:c.mode,beforeGrams:verified&&validNumber(r?.beforeGrams)?r.beforeGrams:null,afterGrams:verified&&validNumber(r?.afterGrams)?r.afterGrams:null}:null;}).filter(Boolean);
  if(changes.length)events.push({id:a.id,target:a.payload.kind==='shopping'?'shopping':'pantry',status,verified,changes});
 }
 const recent=(history||[]).filter(m=>m.role==='user'||m.role==='assistant'&&m.inventoryV89?.status==='clarify').slice(-6).map(m=>({role:m.role,content:String(m.role==='assistant'?m.inventoryV89.plan.question:m.content).slice(0,400)})).filter(m=>m.content.trim());
 const out={schema:1,target,pending:p?{plan:p.plan,request:p.request||'Richiesta da completare',status:p.status}:null,recent,inventory:target?rowsFor(snapshot,target).slice(0,40).map(x=>({name:label(x,snapshot),grams:validNumber(x.grams)?x.grams:null})):[],events};
 while(JSON.stringify(out).length>12000&&(out.recent.length||out.inventory.length||out.events.length)){if(out.recent.length>2)out.recent.shift();else if(out.inventory.length)out.inventory.pop();else if(out.events.length)out.events.shift();else out.recent.shift();}
 return Protocol.validateContext(out);
}
function countedStock(foodId,grams,history){
 let count=null,last=null;
 for(const a of actions(history)){
  if(a.status!=='applied'||a.result?.verified!==true||a.result?.status==='undone'||a.payload?.kind!=='pantry')continue;
  for(const c of a.payload.changes||[]){if(c.foodId!==foodId)continue;const r=a.result.changes?.find(x=>x.foodId===foodId);if(!r){count=null;last=null;continue;}
   const n=c.countV874;if(c.mode==='remove'){count=0;last=null;continue;}
   if(!Number.isFinite(n)||n<=0){count=null;last=r.afterGrams;continue;}
   if(c.mode==='set'||c.mode==='add'&&r.beforeGrams===null)count=n;
   else if(count!==null&&last===r.beforeGrams)count+=c.mode==='subtract'?-n:n;
   else count=null;last=r.afterGrams;
  }
 }
 return last===grams&&count!==null&&count>=0?count:null;
}
function readReply(plan,card,history=[]){
 const fmt=n=>Number(n).toLocaleString('it-IT',{maximumFractionDigits:3});
 const format=row=>{
  if(plan.target==='shopping'&&validNumber(row.grams)){
   const transferred=row.transferredGramsV86??0;if(!validNumber(transferred)||transferred>row.grams)return '**'+row.name+'**: quantità trasferita non verificabile.';
   const left=Math.round((row.grams-transferred)*1000)/1000;
   return '**'+row.name+': '+fmt(left)+' g '+(row.checked?'da trasferire':'da acquistare/trasferire')+'** (totale della lista '+fmt(row.grams)+' g; già trasferiti '+fmt(transferred)+' g).';
  }
  const count=plan.target==='pantry'?countedStock(row.foodId,row.grams,history):null;return '**'+row.name+': '+(row.grams===null?'quantità non registrata':count!==null?fmt(count)+' pezzi** ('+fmt(row.grams)+' g registrati)':fmt(row.grams)+' g**')+(row.grams===null?'**':'');
 };
 if(plan.scope==='all'){
  if(plan.target==='shopping')return null;
  const items=card.items||[];return items.length?'Ecco le quantità registrate nella dispensa'+(card.hasMore?' (prime '+items.length+' di '+card.total+')':'')+':\n\n'+items.map(x=>'- '+format(x)).join('\n')+'\n\nDati letti dall’app; nessuna modifica eseguita.':'La dispensa registrata è vuota. Nessuna modifica eseguita.';
 }
 const results=card.queryResultsV89||[],lines=[];
 for(const r of results){if(r.item)lines.push(format(r.item));else lines.push(r.ambiguous?'Ci sono più voci compatibili con '+r.query+': '+r.names.join('; ')+'. Quale intendi?':'Non risulta '+r.query+' '+(plan.target==='pantry'?'nella dispensa':'nella lista della spesa')+' attuale.');}
 return lines.join('\n\n')+'\n\nQuantità lette dai dati salvati. Nessuna modifica eseguita.';
}
function undoAction(history,target=null){return [...actions(history)].reverse().find(a=>a.status==='applied'&&a.result?.status!=='undone'&&typeof a.result?.undoToken==='string'&&(!target||a.payload?.kind===target||a.payload?.kind==='transfer'))||null;}
function redoAction(history,target=null){const last=actions(history).filter(a=>!['cancelled','superseded'].includes(a.status)).at(-1);return last?.status==='undone'&&last.result?.verified===true&&last.result?.status==='undone'&&(!target||last.payload?.kind===target)?last:null;}
return {empty,route,localPlan,pending,context,actions,names,label,rowsFor,readReply,countedStock,undoAction,redoAction,itemFromText};
});
