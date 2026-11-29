/* Local transactional adapter. No network or AI in this module. */
(function(root){'use strict';
 const clone=x=>JSON.parse(JSON.stringify(x));
 const Pantry=root.NutriTracePantryV86||(typeof module==='object'&&module.exports?require('./pantry-v86.js'):null);
 const id=()=>root.crypto?.randomUUID?.()||'op-'+Date.now()+'-'+Math.random().toString(36).slice(2);
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
 const LEDGER='nutritrace_coach_operations_v73';
 const KEYS={foods:'nutritrace_foods',logs:'nutritrace_logs',recipes:'nutritrace_recipes_v5',profile:'nutritrace_profile_v23'};
 const canonical=(field,value)=>JSON.stringify(field==='recipes'?root.NutriTraceDiaryV5.normalizeRecipes(value):value);
 function revision(state){let a=2166136261;const value=JSON.stringify([state.foods,state.logs,state.recipes,state.profile,state.goals,state.qualityState,state.meals]);for(let i=0;i<value.length;i++)a=Math.imul(a^value.charCodeAt(i),16777619);return value.length+':'+(a>>>0).toString(16);}
 function create({getState,setState,storage,searchFoods,resolveFood,openEntry,recipeCandidates,recipeCatalog,now=()=>new Date().toISOString(),newId=id}){
  const undoRecords=new Map();let cachedState=null,cachedRevision=null;
  const rev=s=>{if(!cachedState||['foods','logs','recipes','profile','goals','qualityState','meals'].some(k=>cachedState[k]!==s[k])){cachedState={...s};cachedRevision=revision(s);}return cachedRevision;};
  // A success receipt is issued only after read-back and publication both agree.
  function transaction(records,publish,rollbackPublish){
   const old=records.map(([k])=>[k,storage.getItem(k)]);let publishing=false;
   try{
    for(const[k,v]of records)storage.setItem(k,v);
    for(const[k,v]of records)if(storage.getItem(k)!==v)throw Error('Read-back mismatch');
    if(publish){publishing=true;publish();}
   }catch(e){
    let restored=true;for(const[k,v]of [...old].reverse()){try{v===null?storage.removeItem(k):storage.setItem(k,v);if(storage.getItem(k)!==v)restored=false;}catch{restored=false;}}
    if(publishing&&rollbackPublish){try{rollbackPublish();}catch{restored=false;}}
    throw Error(restored?'Salvataggio non completato. I dati precedenti sono stati mantenuti; nessuna azione è stata confermata.':'Salvataggio non verificabile e ripristino incompleto. Riapri l’app e verifica i dati prima di riprovare; nessun successo è stato confermato.');
   }
  }
  async function commit(action,{operationId,expectedRevision}={}){
   if(typeof operationId!=='string'||!operationId||operationId.length>180)throw Error('Identificativo operazione mancante.');
   let ledger=[];try{ledger=JSON.parse(storage.getItem(LEDGER)||'[]');if(!Array.isArray(ledger))ledger=[];}catch{}
   const previous=ledger.find(x=>x.id===operationId);if(previous)return {...previous.receipt,replayed:true};
   const state=getState();for(const [field,key] of Object.entries(KEYS)){const raw=storage.getItem(key);if(raw!==null&&canonical(field,JSON.parse(raw))!==canonical(field,state[field]))throw Error('Il diario è cambiato in un’altra scheda. Ricarica l’app prima di applicare questa proposta.');}if(expectedRevision!==rev(state))throw Error('I dati sono cambiati dopo questa proposta. Chiedi al Coach di aggiornarla prima di confermare.');
   const next={...state,foods:[...state.foods],logs:[...state.logs],recipes:[...state.recipes],profile:clone(state.profile)};
   const p=action?.payload||{},D=root.NutriTraceDiaryV5,P=root.NutriTracePlanner,DA=root.NutriTraceDiaryActionsV73;const remap=new Map();let message='';
   function ensureFood(food,ref){if(!food||typeof food.id!=='string'||!food.name||typeof food.label!=='object')throw Error('Scheda alimento non valida.');const existing=next.foods.find(f=>f.id===food.id||(food.masterId!=null&&f.masterId!=null&&String(f.masterId)===String(food.masterId)));if(existing){remap.set(food.id,existing.id);if(ref)remap.set(ref,existing.id);return existing.id;}const copy=clone(food);if(copy.id.length>200||String(copy.name).length>250||!(Number(copy.servingGrams)>0))throw Error('Scheda alimento non valida.');next.foods.push(copy);remap.set(food.id,food.id);if(ref)remap.set(ref,food.id);return food.id;}
   const foodId=ref=>remap.get(ref)||ref;
   const validateMeal=ref=>{if(ref===null||ref==='')return null;if(!state.meals.some(m=>m.id===ref))throw Error('Il pasto selezionato non è più disponibile.');return ref;};
   const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=10000;
   if(action?.operation==='log_food'){
    const ref=p.food?ensureFood(p.food,p.foodId):p.foodId;if(!next.foods.some(f=>f.id===ref)||!positive(p.grams)||!validDate(p.date))throw Error('Alimento, quantità o data non validi.');next.logs.push({id:newId(),foodId:ref,grams:p.grams,quantity:p.grams,unit:'g',date:p.date,mealId:validateMeal(p.mealId),createdAt:now(),entryOrigin:'coach-confirmed-v73',coachOperationId:operationId});message='Alimento aggiunto al diario.';
   }else if(action?.operation==='edit_quantity'){next.logs=DA.editQuantity(next.logs,p.logId,p.grams);message='Quantità aggiornata nel diario.';
   }else if(action?.operation==='create_recipe'){
    for(const f of p.foods||[])ensureFood(f);const recipe={...clone(p.recipe),id:p.recipe?.id||newId(),createdAt:now(),ingredients:(p.recipe?.ingredients||[]).map(i=>({...i,foodId:foodId(i.foodId)}))};const unresolved=recipe.ingredients.filter(i=>!next.foods.some(f=>f.id===i.foodId));if(unresolved.length)throw Error('Corrispondenza mancante per: '+unresolved.map(i=>i.metadata?.originalName||i.name||i.foodId||'ingrediente senza nome').join(', ')+'. Ricetta non salvata.');if(next.recipes.some(r=>r.id===recipe.id))throw Error('Esiste già una ricetta con questo identificativo.');const result=D.normalizeRecipes([...next.recipes,recipe]);if(result.length!==next.recipes.length+1)throw Error('Ricetta non valida oppure limite di 250 ricette raggiunto.');next.recipes=result;message='Ricetta salvata in archivio.';
   }else if(action?.operation==='upsert_pantry'||action?.operation==='remove_pantry'){
    const ref=p.food?ensureFood(p.food,p.foodId):p.foodId,pl=P.normalize(next.profile.plannerV72);if(!next.foods.some(f=>f.id===ref))throw Error('Alimento non disponibile.');pl.pantry=pl.pantry.filter(x=>x.foodId!==ref);if(action.operation==='upsert_pantry'){if(p.grams!==null&&!(typeof p.grams==='number'&&p.grams>=0&&p.grams<=100000))throw Error('Quantità dispensa non valida.');if(p.expiry&&!validDate(p.expiry))throw Error('Scadenza non valida.');pl.pantry.push({foodId:ref,name:next.foods.find(f=>f.id===ref).name,grams:p.grams,expiry:p.expiry||''});}const normalized=P.normalize(pl);if(normalized.pantry.length!==pl.pantry.length)throw Error('Dispensa non valida o limite di 250 alimenti raggiunto.');next.profile.plannerV72=normalized;message=action.operation==='upsert_pantry'?'Dispensa aggiornata.':'Alimento rimosso dalla dispensa.';
   }else if(action?.operation==='pantry_command_v86'){
    if(!Pantry)throw Error('Motore dispensa non disponibile. Ricarica l’app.');
    const pl=P.normalize(next.profile.plannerV72),stats={...(next.profile.achievementsV86||{})};
    if(p.kind==='transfer'){
     const list=next.profile.shoppingV73;if(!list||list.id!==p.shoppingId)throw Error('Lista della spesa cambiata. Ricalcola la proposta.');
     const result=Pantry.transfer(list,pl,p.items,next.foods),full=result.list.items.some(x=>(x.transferredGramsV86||0)>0)&&result.list.items.every(x=>(x.transferredGramsV86||0)>=x.grams-1e-6);
     result.list.transferCountV86=(Number(list.transferCountV86)||0)+1;next.profile.shoppingV73=result.list;next.profile.plannerV72=P.normalize({...result.planner,shoppingCreated:true});
     if(full){stats.completedShopping=true;if(result.list.transferCountV86>=2)stats.multiTransferShopping=true;}else stats.partialShopping=true;if(p.fromCoach===true)stats.voiceTransfer=true;
     message='Acquisti trasferiti in dispensa. '+(full?'Lista completata.':'Le quantità mancanti restano da acquistare.');
    }else if(p.kind==='pantry'||p.kind==='shopping'){
     if(!Array.isArray(p.changes)||!p.changes.length||p.changes.length>40||!Array.isArray(p.foods)||p.foods.length>40)throw Error('Proposta non valida.');
     for(const f of p.foods)ensureFood(f);const changes=p.changes.map(c=>({...c,foodId:foodId(c.foodId)}));
     if(p.kind==='pantry'){
      const changed=Pantry.applyPantry(pl,changes,next.foods),normalized=P.normalize(changed);if(normalized.pantry.length!==changed.pantry.length)throw Error('Dispensa non valida.');next.profile.plannerV72=normalized;if(changes.filter(c=>c.mode==='add').length>=2)stats.batchPantry=true;message='Dispensa aggiornata.';
     }else{
      const list=next.profile.shoppingV73;if(p.shoppingId&&list?.id!==p.shoppingId)throw Error('Lista della spesa cambiata. Ricalcola la proposta.');if(!p.shoppingId&&list)throw Error('È comparsa una nuova lista. Ricalcola la proposta.');next.profile.shoppingV73=Pantry.applyShopping(list,changes,next.foods,{newId:newId(),today:state.today||now().slice(0,10)});if(!list)next.profile.shoppingV73.createdAt=now();next.profile.plannerV72=P.normalize({...pl,shoppingCreated:true});message='Lista della spesa aggiornata.';
     }
    }else throw Error('Comando dispensa non valido.');
    if(p.kind==='pantry'||p.kind==='shopping'){const existing=Array.isArray(next.profile.coachFoodAliasesV871)?next.profile.coachFoodAliasesV871.filter(a=>a&&typeof a.foodId==='string'&&Array.isArray(a.names)).slice(-500):[];const aliases=new Map(existing.map(a=>[a.foodId,a.names.filter(n=>typeof n==='string'&&n.length<=100).slice(0,8)]));for(const c of p.changes){const name=typeof c.spokenName==='string'?c.spokenName.trim().slice(0,100):'',id=foodId(c.foodId);if(!name||!next.foods.some(f=>f.id===id)||c.mode==='remove'||c.mode==='subtract')continue;const old=aliases.get(id)||[];aliases.delete(id);aliases.set(id,[name,...old.filter(n=>!Pantry.sameName(n,name))].slice(0,8));}next.profile.coachFoodAliasesV871=[...aliases].slice(-500).map(([foodId,names])=>({foodId,names}));}
    next.profile.achievementsV86=stats;
   }else if(action?.operation==='create_menu'){
    for(const f of p.foods||[])ensureFood(f);const pl=P.normalize(next.profile.plannerV72),entries=(p.entries||[]).map(r=>({...r,id:r.id||newId(),ref:foodId(r.ref)}));if(!entries.length)throw Error('Il menu non contiene pasti.');for(const r of entries){validateMeal(r.mealId);if(!validDate(r.date))throw Error('Data del menu non valida.');P.entries(r,next.foods,next.recipes);}if(new Set([...pl.plans,...entries].map(x=>x.id)).size!==pl.plans.length+entries.length)throw Error('Pasto già presente nel menu.');pl.plans.push(...entries);next.profile.plannerV72=P.normalize(pl);if(next.profile.plannerV72.plans.length!==pl.plans.length)throw Error('Menu non valido o limite di 250 voci raggiunto.');message='Menu salvato nel Coach. Nessun pasto è stato registrato come mangiato.';
   }else if(action?.operation==='create_shopping'){
    const shopping=clone(p.shopping);if(!shopping||!Array.isArray(shopping.items)||!validDate(shopping.from)||!validDate(shopping.to)||shopping.from>shopping.to||shopping.items.length>500)throw Error('Lista della spesa non valida.');const seen=new Set();for(const item of shopping.items){if(typeof item.foodId!=='string'||!item.name||seen.has(item.foodId)||!next.foods.some(f=>f.id===item.foodId)||!(typeof item.grams==='number'&&Number.isFinite(item.grams)&&item.grams>=0&&item.grams<=100000))throw Error('Voce della spesa non valida.');seen.add(item.foodId);item.checked=false;}next.profile.shoppingV73={...shopping,id:shopping.id||newId(),createdAt:now()};if(P)next.profile.plannerV72=P.normalize({...P.normalize(next.profile.plannerV72),shoppingCreated:true});message='Lista della spesa salvata nel Coach.';
   }else if(action?.operation==='update_shopping_item'){
    const s=next.profile.shoppingV73;if(!s||s.id!==p.shoppingId||typeof p.checked!=='boolean'||!s.items.some(x=>x.foodId===p.foodId))throw Error('Voce della spesa non più disponibile.');if(!p.checked&&s.items.some(x=>x.foodId===p.foodId&&(x.transferredGramsV86||0)>0&&x.transferredGramsV86>=x.grams-1e-6))throw Error('Già trasferito in dispensa. Usa Annulla per correggere un trasferimento.');s.items=s.items.map(x=>x.foodId===p.foodId?{...x,checked:p.checked}:x);message=p.checked?'Voce segnata come acquistata.':'Voce da acquistare nuovamente.';
   }else throw Error('Operazione non supportata.');
   const token=newId(),receipt={message,undoToken:token,operationId,verified:true,status:'applied'};
   if(action.operation==='pantry_command_v86'){
    const before=p.kind==='shopping'?state.profile.shoppingV73?.items||[]:state.profile.plannerV72?.pantry||[],after=p.kind==='shopping'?next.profile.shoppingV73?.items||[]:next.profile.plannerV72?.pantry||[];
    receipt.kind=p.kind;receipt.changes=(p.changes||p.items||[]).map(c=>{const id=foodId(c.foodId),f=next.foods.find(x=>x.id===id);return{foodId:id,name:c.spokenName||f?.name||id,mode:c.mode||'add',beforeGrams:before.find(x=>x.foodId===id)?.grams??null,afterGrams:after.find(x=>x.foodId===id)?.grams??null};});
   }
   const writes=Object.entries(KEYS).map(([k,key])=>[key,JSON.stringify(next[k])]);writes.push([LEDGER,JSON.stringify([...ledger,{id:operationId,receipt}].slice(-1000))]);
   transaction(writes,()=>{setState(next);if(revision(getState())!==revision(next))throw Error('Published state mismatch');},()=>setState(state));
   undoRecords.set(token,{before:state,after:revision(next),afterState:next,operationId});if(undoRecords.size>30)undoRecords.delete(undoRecords.keys().next().value);return receipt;
  }
  async function undo(token){const row=undoRecords.get(token);if(!row)throw Error('Annullamento non più disponibile in questa sessione.');if(rev(getState())!==row.after)throw Error('Sono intervenute altre modifiche. Per preservarle, modifica direttamente l’elemento interessato.');for(const[field,key]of Object.entries(KEYS)){const raw=storage.getItem(key);if(raw!==null&&canonical(field,JSON.parse(raw))!==canonical(field,row.afterState[field]))throw Error('Sono intervenute modifiche in un’altra scheda. Ricarica prima di continuare.');}let ledger=[];try{ledger=JSON.parse(storage.getItem(LEDGER)||'[]');}catch{}const writes=Object.entries(KEYS).map(([k,key])=>[key,JSON.stringify(row.before[k])]);writes.push([LEDGER,JSON.stringify(ledger.map(x=>x.id===row.operationId?{...x,receipt:{message:'Questa operazione è già stata annullata.',operationId:row.operationId,status:'undone'}}:x))]);transaction(writes,()=>{setState(row.before);if(revision(getState())!==revision(row.before))throw Error('Published undo mismatch');},()=>setState(row.afterState));undoRecords.delete(token);return {message:'Operazione annullata.',operationId:row.operationId,verified:true,status:'undone'};}
  return {snapshot:()=>{const s=getState();return {...s,revision:rev(s)};},searchFoods,resolveFood,commit,undo,openEntry,recipeCandidates,recipeCatalog};
 }
 const api={create,revision,LEDGER};root.NutriTraceAppActionsV73=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
