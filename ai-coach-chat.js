/* NutriTrace Coach V7.3: scoped on-demand tools, local review cards, preserved speech and consent. */
(function(root){
'use strict';
const h=root.React.createElement;
const {useState,useEffect,useMemo,useRef}=root.React;
const previous=root.NutriTraceAICoach;
if(!previous)throw Error('AI Coach base mancante');
const STORAGE='nutritrace_coach_threads_v3';
const CONSENT='nutritrace_coach_consent_v3';
const PROFILE_INVITE='nutritrace_coach_profile_invite_v5';
const SETTINGS_COMPACT='nutritrace_coach_compact_v5';
const mkid=()=>root.crypto?.randomUUID?.()||('id-'+Date.now()+'-'+Math.random().toString(36).slice(2));
const initial=()=>({id:mkid(),title:'Nuova conversazione',createdAt:Date.now(),updatedAt:Date.now(),messages:[]});
function read(){
 try{
  const v=JSON.parse((globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).getItem(STORAGE)||'null');
  if(v&&Array.isArray(v.threads)&&v.threads.length){
   return {threads:v.threads.slice(0,30).map(t=>({...t,messages:(Array.isArray(t.messages)?t.messages:[]).slice(-100)})),
    active:v.threads.some(t=>t.id===v.active)?v.active:v.threads[0].id};
  }
 }catch{}
 const t=initial();return {threads:[t],active:t.id};
}
const btn=(text,fn,disabled=false,cls='coach-btn')=>h('button',{type:'button',className:cls,onClick:fn,disabled},text);
function wizardContext(profile){
 const source=profile?.wizardV5?.context;
 if(!source||typeof source!=='object')return null;
 const out={};
 // An allowlist deliberately excludes raw answers, body measurements and health context.
 for(const key of ['goal','activity','training','preferences','mealPattern','cookingTime','focus']){
  const value=source[key];
  if(typeof value==='string'&&value.trim())out[key]=value.trim().slice(0,180);
  else if(Array.isArray(value)){
   const items=value.filter(x=>typeof x==='string'&&x.trim()).slice(0,8).map(x=>x.trim().slice(0,100));
   if(items.length)out[key]=items;
  }
 }
 return Object.keys(out).length?out:null;
}
function sharedContext({share=false,shareProfile=false,profile,analysis={},weightData=null}){
 if(!share)return{};
 const optionalProfile=shareProfile?wizardContext(profile):null;
 // The backend caps the JSON length; put the explicitly consented profile first.
 const data={...(optionalProfile?{preferences:optionalProfile}:{}),period:'ultimi 7 giorni',trackedDays:analysis.trackedDays,previousTrackedDays:analysis.previousTrackedDays,
  metrics:(analysis.metrics||[]).map(m=>({key:m.key,avg:m.avg,target:m.target,validDays:m.validDays,trackedDays:m.trackedDays,deltaPct:m.deltaPct})),
  insights:(analysis.insights||[]).map(x=>({title:x.title,body:x.body}))};
 if(weightData)data.weight=weightData;
 return data;
}
// Persist the invitation once per browser, not once per chat. A voluntary opt-in
// also counts as a decision; never ask again after the user later revokes it.
let profileInviteClaimed=false;
function claimProfileInvite(storage){
 if(profileInviteClaimed)return false;
 try{if(storage.getItem(PROFILE_INVITE)==='yes'){profileInviteClaimed=true;return false;}storage.setItem(PROFILE_INVITE,'yes');}catch{}
 profileInviteClaimed=true;return true;
}
const SHARING_V61='nutritrace_coach_sharing_v61';
function readSharing(){try{return JSON.parse((globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).getItem(SHARING_V61)||'{}')||{};}catch{return {};}}
function View(props){
 const [data,setData]=useState(read);
 const [draft,setDraft]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [consent,setConsent]=useState(()=>{try{return (globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).getItem(CONSENT)==='yes';}catch{return false;}});
 const [share,setShare]=useState(()=>readSharing().nutrition===true);
 const [compact,setCompact]=useState(()=>{try{return (globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).getItem(SETTINGS_COMPACT)==='yes';}catch{return false;}});
 const [settingsOpen,setSettingsOpen]=useState(false);
 const [profileInvite,setProfileInvite]=useState(false);
 const [shareProfile,setShareProfile]=useState(()=>readSharing().nutrition===true&&readSharing().profile===true);
 const [weight,setWeight]=useState(()=>readSharing().nutrition===true&&readSharing().weight===true);
 const [shareHealth,setShareHealth]=useState(()=>readSharing().nutrition===true&&readSharing().profile===true&&readSharing().health===true);
 const [editing,setEditing]=useState(null);
 const [listening,setListening]=useState(false);
 const [speech,setSpeech]=useState({id:null,status:'stopped'});
 const speechRef=useRef({id:null,utter:null});
 const [storageError,setStorageError]=useState('');
 const [sidebar,setSidebar]=useState(false);
 const [sending,setSending]=useState(false);
 const recognition=useRef(null);
 const bottom=useRef(null);
 const [localPeriod,setLocalPeriod]=useState('90');
 const [shareRecipes,setShareRecipes]=useState(()=>readSharing().nutrition===true&&readSharing().recipes===true);
 const [sharePantry,setSharePantry]=useState(()=>readSharing().nutrition===true&&readSharing().pantry===true);
 const [workspace,setWorkspace]=useState(null);
 const [toolProgress,setToolProgress]=useState('');
 const live=useRef({});
 live.current={props,consent,scopes:{nutrition:share,profile:share&&shareProfile,weight:share&&weight,health:share&&shareProfile&&shareHealth,recipes:share&&shareRecipes,pantry:share&&sharePantry}};
 const Actions=root.NutriTraceCoachActions,Smart=root.NutriTraceCoachSmartV735;
 const requestLock=useRef(false),cooldownRef=useRef({until:0}),messagesRef=useRef(null),followScroll=useRef(true);
 const [renameId,setRenameId]=useState(null),[renameText,setRenameText]=useState(''),[rememberChats,setRememberChats]=useState(()=>{try{return (root.NutriTraceEnvironment?.storage||root.localStorage).getItem('nutritrace_coach_memory_v736')==='yes';}catch{return false;}});
 useEffect(()=>{try{(root.NutriTraceEnvironment?.storage||root.localStorage).setItem('nutritrace_coach_memory_v736',rememberChats?'yes':'no');}catch{}},[rememberChats]);
 const sessionRef=useRef(null);
 if(Actions&&props.actions&&!sessionRef.current){
  const adapter={snapshot:()=>live.current.props.actions.snapshot(),searchFoods:(...args)=>live.current.props.actions.searchFoods(...args),resolveFood:(...args)=>live.current.props.actions.resolveFood(...args),commit:(...args)=>live.current.props.actions.commit(...args),undo:(...args)=>live.current.props.actions.undo(...args),...(props.actions.openEntry?{openEntry:(...args)=>live.current.props.actions.openEntry(...args)}:{})};
  sessionRef.current=Actions.createSession(adapter,()=>live.current.scopes,()=>root.NutriTraceGoalsWizard?.policy?.(live.current.props.profile)||{automaticNutritionAllowed:false});
 }
 const actionSession=sessionRef.current;
 const localHistory=useMemo(()=>root.NutriTraceIntelligence?.buildHistory(props),[props.logs,props.foods,props.goals,props.profile]);
 const localWindow=localHistory?.windows[Number(localPeriod)];
 const profileContext=useMemo(()=>wizardContext(props.profile),[props.profile]);
 const thread=data.threads.find(t=>t.id===data.active)||data.threads[0];
 useEffect(()=>{
  try{(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).setItem(STORAGE,JSON.stringify(data));setStorageError('');}
  catch{setStorageError('Memoria locale piena o non disponibile: esporta la chat prima di chiudere la pagina.');}
 },[data]);
 useEffect(()=>{try{(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).setItem(CONSENT,consent?'yes':'no');}catch{}},[consent]);
 useEffect(()=>{try{(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).setItem(SHARING_V61,JSON.stringify({nutrition:share,profile:share&&shareProfile,weight:share&&weight,health:share&&shareProfile&&shareHealth,recipes:share&&shareRecipes,pantry:share&&sharePantry}));}catch{}},[share,shareProfile,weight,shareHealth,shareRecipes,sharePantry]);
 useEffect(()=>{followScroll.current=true;const el=messagesRef.current;if(el)el.scrollTop=el.scrollHeight;},[data.active]);
 useEffect(()=>{const el=messagesRef.current;if(el&&followScroll.current)el.scrollTop=el.scrollHeight;},[thread?.messages.length,busy]);
 useEffect(()=>()=>{recognition.current?.stop?.();root.speechSynthesis?.cancel?.();speechRef.current={id:null,utter:null};},[]);
 useEffect(()=>{root.speechSynthesis?.cancel?.();speechRef.current={id:null,utter:null};setSpeech({id:null,status:'stopped'});},[data.active]);
 const updateThread=(id,fn)=>setData(prev=>({...prev,threads:prev.threads.map(t=>t.id===id?{...fn(t),updatedAt:Date.now()}:t)}));
 function newThread(){if(busy||requestLock.current)return;setRenameId(null);const t=initial();setData(prev=>({threads:[t,...prev.threads].slice(0,30),active:t.id}));setDraft('');setEditing(null);setError('');setSidebar(false);}
 function selectThread(id){if(busy||requestLock.current)return;setRenameId(null);setData(prev=>({...prev,active:id}));setDraft('');setEditing(null);setError('');setSidebar(false);}
 function renameThread(t){if(busy||requestLock.current)return;setRenameId(t.id);setRenameText(t.title||'');}
 function saveTitle(e,id){e?.preventDefault?.();const title=renameText.trim().slice(0,80);if(!title)return;updateThread(id,t=>({...t,title,customTitle:true}));setRenameId(null);setRenameText('');}
 function deleteThread(id){if(busy||requestLock.current||!confirm('Eliminare questa conversazione dal dispositivo?'))return;
  setData(prev=>{const rest=prev.threads.filter(t=>t.id!==id);const all=rest.length?rest:[initial()];return {threads:all,active:prev.active===id?all[0].id:prev.active};});}
 function exportChat(){const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),threads:data.threads},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='nutritrace-coach-chat.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function collapseSettings(){setCompact(true);setSettingsOpen(false);try{(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).setItem(SETTINGS_COMPACT,'yes');}catch{}}
 function offerProfileOnce(){
  if(!profileContext)return;
  let storage;try{storage=(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage);}catch{}
  if(claimProfileInvite(storage)&&!shareProfile)setProfileInvite(true);
 }
 function context(question){
  if(!share)return{};
  const Q=root.NutriTraceIntelligence;
  if(!Q)throw Error('Modulo contesto non disponibile. Ricarica l’app.');
  let weightData={};if(weight){try{weightData=JSON.parse((globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).getItem('nutritrace_body_weight_v1')||'{}');}catch{}}
  return Q.fitContext(Q.coachContext(props,question,{share,shareProfile,shareHealth:shareProfile&&shareHealth,shareWeight:weight,shareRecipes,sharePantry,weights:weightData.entries,weightTarget:weightData.target,state:props.qualityState}),8500);
 }
 async function ask(question,baseMessages,threadId,mode='new'){
  if(requestLock.current)return;
  const route=Smart&&actionSession&&mode!=='continue'?Smart.classify(question,baseMessages):{type:'plain',intent:'chat'},direct=!!(Smart&&actionSession&&['shopping','read','clarify'].includes(route.type));
  if(!live.current.consent&&!direct){setError('Per una risposta AI autorizza l’invio del messaggio; le funzioni locali non richiedono condivisione.');return;}
  requestLock.current=true;followScroll.current=true;setBusy(true);setError('');setSending(true);
  const cards=[],actions=[];let messageSaved=false,apiAttempts=0,modelReplies=0,usageReports=0,usedPrompt=0,usedCompletion=0,usedCache=0;
  const startScopes=Actions?.scopeStamp(live.current.scopes);
  const saveMessage=(answer,json={})=>{messageSaved=true;updateThread(threadId,t=>({...t,messages:[...t.messages.map((m,i)=>mode==='continue'&&!json.incomplete&&i===t.messages.length-1&&m.truncated?{...m,truncated:false}:m),{id:mkid(),role:'assistant',content:answer,cards:[...cards],actions:[...actions],scopeStamp:startScopes,aiUsage:{apiAttempts,modelReplies,usageReports,prompt:usedPrompt,completion:usedCompletion,cached:usedCache},truncated:Boolean(json.truncated),finishReason:json.finishReason,incomplete:json.incomplete===true,localOnly:json.localOnly===true,...(json.incomplete?{retryQuestion:question,retryMode:mode,retryAt:json.retryAt||0,failureCode:json.failureCode||'COACH_ERROR'}:{}),createdAt:Date.now()}].slice(-100)}));};
  const assertCurrent=(local=false)=>{if(!local&&(!live.current.consent||actionSession&&startScopes!==Actions.scopeStamp(live.current.scopes)))throw Object.assign(Error('I consensi sono cambiati. Nessun nuovo dato viene inviato; riprova con le impostazioni attuali.'),{code:'SCOPES_CHANGED'});};
  const errorWith=(message,code,retryAfter)=>Object.assign(Error(message),{code,retryAfter});
  try{
   const history=Smart?Smart.cleanHistory(baseMessages,live.current.scopes):baseMessages.filter(m=>['user','assistant'].includes(m.role)&&!m.incomplete).slice(-10).map(m=>({role:m.role,content:m.content}));
   let fallbackPlain=false;
   if(route.type==='clarify'){saveMessage('Vuoi creare una lista della spesa, una ricetta nuova o un menu? Posso usare l’archivio come fonte senza confonderlo con la dispensa.',{localOnly:true});return;}
   // Exact local actions are deterministic, do not use Groq, and still require explicit confirmation.
   if(actionSession&&Smart&&route.type==='shopping'){
    assertCurrent(true);const snap=actionSession.snapshot(),dt=Smart.dateOf(snap);
    try{
     const proposal=await actionSession.prepare({operation:'create_shopping',source:route.source,from:dt,to:Smart.shift(dt,route.days-1),lookbackDays:Math.min(90,route.lookbackDays||30),...(route.source==='archive'?{ignorePantry:route.ignorePantry===true,includeRecipes:route.includeRecipes===true}:{})},{local:true});assertCurrent(true);actions.push(proposal);
     const list=proposal.payload.shopping,habit=list.source==='habits';
     saveMessage(list.source==='archive'?'Ho preparato una bozza di spesa dal tuo archivio di alimenti'+(route.includeRecipes?' e ricette':'')+'. '+(route.ignorePantry?'Non ho utilizzato la dispensa. ':'')+'Le quantità derivano dai consumi disponibili o da ricette con pesi noti. Rivedi e conferma la lista. Operazione locale, nessuna richiesta AI.':habit?'Ho preparato una bozza di spesa di '+route.days+' giorni dalle tue abitudini, usando '+list.recordedDays+' giorni registrati e sottraendo le scorte note. Le quantità sono stime: puoi modificarle e confermare la lista. Nessun acquisto o salvataggio automatico.':'Ho calcolato la spesa dal menu programmato e sottratto le scorte note. Rivedi la lista prima di confermare. Nessun acquisto o salvataggio automatico.',{localOnly:true});return;
    }catch(e){
     if(['NO_HABITS','NO_ARCHIVE_QUANTITIES','NO_PLANS'].includes(e.code)){saveMessage(e.message+' Puoi scegliere gli alimenti e le ricette negli Strumenti dell’app. Nessuna lista è stata inventata.',{localOnly:true});return;}else if(['SCOPE_REQUIRED','SCOPE_OR_POLICY'].includes(e.code)){saveMessage('Non posso usare i dati richiesti con la condivisione attuale. Puoi calcolare la lista anche dagli Strumenti dell’app, senza inviarli all’AI. Nessuna modifica applicata.',{localOnly:true});return;}else throw e;
    }
   }
   if(actionSession&&Smart&&route.type==='read'){
    try{assertCurrent(true);const dt=Smart.dateOf(actionSession.snapshot()),day=route.relativeDay!==undefined?Smart.shift(dt,route.relativeDay):null;const card=await actionSession.read({resource:route.resource,...(route.args||{}),...(day?{from:day,to:day}:{})},{local:true});assertCurrent(true);cards.push(card);
     let answer=card.kind==='pantry'?'Nella tua dispensa risultano '+card.total+' alimenti. Le quantità non note rimangono tali.':card.kind==='diary'?'Ecco le registrazioni del diario per il giorno richiesto.':card.kind==='archive'?'Ho interrogato tutto il tuo archivio personale: '+card.total+' risultati compatibili. La scheda mostra la pagina corrente.':card.kind==='habits'?'Ecco le frequenze e quantità effettivamente registrate nel periodo.':card.shopping?'Ecco la lista della spesa salvata.':'Non risulta una lista della spesa salvata.';
     saveMessage(answer,{localOnly:true});return;
    }catch(e){if(e.code==='SCOPE_REQUIRED'){saveMessage('Questi dati non sono condivisi con il Coach. Puoi consultarli direttamente negli Strumenti dell’app senza inviarli all’AI.',{localOnly:true});return;}throw e;}
   }
   assertCurrent();const now=Date.now();if(cooldownRef.current.until>now)throw errorWith(cooldownRef.current.message,cooldownRef.current.code,Math.ceil((cooldownRef.current.until-now)/1000));
   // Consent is permission, not a command to send every source. Resolve local intent before any cloud request.
   const plan=Smart?.contextPlan(question,baseMessages),permissions=actionSession?.scopes()||{};
   if(actionSession&&Smart&&((plan?.archive&&!permissions.nutrition)||(plan?.recipes&&!permissions.recipes)||(plan?.pantry&&!permissions.pantry)||(plan?.habits&&!permissions.nutrition)||(plan?.profile&&!permissions.profile))){
    const missing=[plan.archive&&!permissions.nutrition?'archivio':null,plan.recipes&&!permissions.recipes?'ricette':null,plan.pantry&&!permissions.pantry?'dispensa':null,plan.habits&&!permissions.nutrition?'diario':null,plan.profile&&!permissions.profile?'percorso':null].filter(Boolean);
    // Do not manufacture a personalized answer from inaccessible requested sources.
    if(missing.length&&((plan.archive||plan.recipes||plan.pantry||plan.habits)&&!((plan.archive&&permissions.nutrition)||(plan.recipes&&permissions.recipes)||(plan.pantry&&permissions.pantry)||(plan.habits&&permissions.nutrition))||missing.length===1&&missing[0]==='percorso'&&!plan.habits&&!plan.archive&&!plan.recipes&&!plan.pantry)){
     saveMessage('Per questa risposta AI non sono condivisi: '+missing.join(', ')+'. Puoi consultare i dati negli Strumenti dell’app in locale, oppure scegliere le fonti in Condivisione e privacy. Non invio dati non autorizzati.',{localOnly:true});return;
    }
   }
   const compactContext=actionSession&&Smart?(mode==='continue'?{schema:'nutritrace-coach-v735',date:Smart.dateOf(actionSession.snapshot())}:Smart.buildContext(actionSession.snapshot(),permissions,question,baseMessages)):actionSession?{}:context(question);
   const memory=rememberChats&&Smart&&mode!=='continue'?Smart.memoryContext(data.threads,threadId,question,live.current.scopes,history):[];
   const toolMessages=[];
   const noTools=!!(Smart&&actionSession&&(route.type==='plain'||fallbackPlain||mode==='continue'));
   const selectiveSections=Smart?['goals','habits','recipes','pantry','preferences'].filter(k=>k==='preferences'?plan?.profile:k==='goals'?plan?.goals||route.intent==='menu':plan?.[k]):[];
   for(let round=0;round<(actionSession?Actions.MAX_ROUNDS:1);round++){
    assertCurrent();setToolProgress('Passaggio '+(round+1)+(actionSession&&!noTools?' di massimo '+Actions.MAX_ROUNDS:''));
    const p=actionSession?.policy()||{};
    const request={question,history,context:round>0&&Smart?Smart.filterContext(compactContext,permissions,650):compactContext,...(actionSession?{toolsEnabled:true,noTools,round,smartVersion:736,intent:route.intent||'read',scopes:actionSession.scopes(),policy:{automaticNutritionAllowed:p.automaticNutritionAllowed===true,organizationalOnly:p.organizationalOnly===true},toolMessages,...(round===0&&rememberChats?{memoryEnabled:true,memory}:{})}:{})};
    let controller=null,timer=null,response,json;
    try{apiAttempts++;if(typeof AbortController==='function'&&typeof setTimeout==='function'){controller=new AbortController();timer=setTimeout(()=>controller.abort(),35000);}response=await fetch('/api/coach-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),...(controller?{signal:controller.signal}:{})});json=await response.json().catch(()=>({}));}
    catch(e){if(e.name==='AbortError')throw errorWith('Tempo di risposta superato. Puoi riprovare lo stesso messaggio.','CLIENT_TIMEOUT');throw errorWith('Connessione al Coach non riuscita. Puoi riprovare lo stesso messaggio.','CLIENT_NETWORK');}
    finally{if(timer!==null)clearTimeout(timer);}
    if(!response.ok){const retry=Number(json.retryAfter)||Number(response.headers?.get?.('Retry-After'))||0;if(response.status===429&&retry>0){cooldownRef.current={until:Date.now()+retry*1000,code:json.code||'COACH_RATE_LIMIT',message:json.error||'Limite temporaneo delle richieste.'};}throw errorWith(json.error||'Impossibile ottenere una risposta',json.code||'COACH_HTTP_'+response.status,retry);}
    modelReplies++;if(json.usage&&Number.isFinite(json.usage.promptTokens)&&Number.isFinite(json.usage.completionTokens)){usageReports++;usedPrompt+=json.usage.promptTokens;usedCompletion+=json.usage.completionTokens;usedCache+=Math.max(0,Math.min(json.usage.promptTokens,Number(json.usage.cachedTokens)||0));}assertCurrent();const calls=Array.isArray(json.toolCalls)?json.toolCalls:[];
    if(!calls.length||!actionSession){const answer=String(json.answer||'').trim();if(!answer)throw errorWith('Il Coach non ha restituito una risposta utilizzabile. Riprova.','COACH_EMPTY_REPLY');saveMessage(answer,json);break;}
    if(noTools)throw errorWith('Il modello ha richiesto una funzione non prevista. Riprova.','COACH_UNEXPECTED_TOOL');
    toolMessages.push({role:'assistant',content:String(json.answer||'')||null,tool_calls:calls});
    for(const call of calls){assertCurrent();let result;try{let safeCall=call;if(Smart){const args=JSON.parse(call.function.arguments);if(call.function.name==='nutritrace_prepare'&&!Smart.intentAllows(route.intent,args.operation))throw errorWith('La funzione non corrisponde alla richiesta.','COACH_INTENT_MISMATCH');if(call.function.name==='nutritrace_read'&&args.resource==='workspace')safeCall={...call,function:{...call.function,arguments:JSON.stringify({...args,sections:selectiveSections})}};}const output=await actionSession.handleTool(safeCall);result=output.result;if(output.card)cards.push(output.card);if(output.action)actions.push(output.action);}catch(e){result={error:e.code||'TOOL_ERROR',message:e.message,note:'Nessuna modifica eseguita.'};}assertCurrent();toolMessages.push({role:'tool',tool_call_id:call.id,content:Actions.toolReply(result,2000)});}
    if(actions.length){saveMessage('Ho preparato '+(actions.length===1?'una proposta':'le proposte')+'. Controlla i dettagli, modifica le quantità se serve e premi Conferma e applica. Finché non confermi, i dati restano invariati.');break;}
    if(round===Actions.MAX_ROUNDS-1)throw errorWith('Ho recuperato dati, ma non ho completato l’interpretazione entro i passaggi disponibili.','COACH_ROUND_LIMIT');
   }
   if(!messageSaved)throw errorWith('La risposta non è stata completata.','COACH_EMPTY_REPLY');
   if(mode==='new')offerProfileOnce();
  }catch(e){
   if(!messageSaved){const retry=Number(e.retryAfter)||0;saveMessage('Risposta AI non completata. '+(e.message||'Il servizio non è disponibile.')+(cards.length?' Le schede sottostanti contengono solo dati locali già recuperati, non una risposta interpretata.':'')+' Nessuna proposta è stata applicata.',{incomplete:true,failureCode:e.code,retryAt:retry>0?Date.now()+retry*1000:0});}
   else setError(e.message||'Servizio AI non disponibile');
  }finally{requestLock.current=false;setBusy(false);setSending(false);setToolProgress('');}
 }
 function retryMessage(m){
  if(busy||requestLock.current||!consent||thread.messages.at(-1)?.id!==m.id||!m.incomplete)return;
  if(m.retryAt&&Date.now()<m.retryAt){setError('Puoi riprovare tra '+Math.ceil((m.retryAt-Date.now())/1000)+' secondi. Le funzioni locali restano disponibili.');return;}
  const before=thread.messages.slice(0,-1),q=m.retryQuestion||before.filter(x=>x.role==='user').at(-1)?.content;if(!q)return;
  const base=m.retryMode==='continue'?before:before.at(-1)?.role==='user'&&before.at(-1).content===q?before.slice(0,-1):before;
  updateThread(thread.id,t=>({...t,messages:t.messages.filter(x=>x.id!==m.id)}));ask(q,base,thread.id,m.retryMode==='continue'?'continue':'retry');
 }

 function send(e){
  e?.preventDefault?.();
  if(busy||requestLock.current)return;
  if(/^cosa puoi fare(?: per me)?[?.!\s]*$/i.test(draft.trim())&&actionSession){setWorkspace('help');setDraft('');return;}
  const question=draft.trim();
  if(!question){setError('Scrivi una domanda prima di inviare.');return;}
  const id=thread.id;
  let messages=thread.messages;
  if(editing){
   const idx=messages.findIndex(m=>m.id===editing);
   if(idx<0){setEditing(null);return;}
   messages=messages.slice(0,idx);
  }
  const localRoute=Smart&&actionSession?Smart.classify(question,messages):null,localOnly=!!localRoute&&['shopping','read','clarify'].includes(localRoute.type);
  if(!consent&&!localOnly){setError('Per le domande AI autorizza l’invio a GroqCloud. Spesa, dispensa e consultazioni locali non richiedono condivisione.');return;}
  followScroll.current=true;
  const msg={id:mkid(),role:'user',content:question,createdAt:Date.now(),localOnly,sentToAI:!localOnly,sharedScopes:share&&!localOnly?['statistiche',...(weight?['peso']:[]),...(shareProfile&&profileContext?['percorso']:[]),...(shareProfile&&shareHealth?['informazioni fisiologiche e allergeni personali']:[]),...(shareRecipes?['ricette']:[]),...(sharePantry?['dispensa e menu']:[])]:[]};
  updateThread(id,t=>({...t,title:t.messages.length===0&&!t.customTitle?question.slice(0,58):t.title,messages:[...messages,msg].slice(-100)}));
  setDraft('');setEditing(null);
  collapseSettings();
  ask(question,messages,id);
 }
 function continueAnswer(m){
  if(busy||requestLock.current||!consent)return;
  const messages=thread.messages;
  const last=messages[messages.length-1];
  if(!last||last.role!=='assistant'||!last.truncated||m&&m.id!==last.id)return;
  ask('Continua esattamente dal punto in cui ti sei interrotto, senza ripetere quanto già scritto.',messages,thread.id,'continue');
 }
 function editMessage(m){if(busy)return;setDraft(m.content);setEditing(m.id);setError('Modificando e reinviando, le risposte successive saranno rigenerate.');}
 function stopSpeech(){
  if(root.speechSynthesis)root.speechSynthesis.cancel();
  speechRef.current={id:null,utter:null};
  setSpeech({id:null,status:'stopped'});
 }
 function toggleSpeech(message){
  if(!('speechSynthesis' in root)||!('SpeechSynthesisUtterance' in root)){
   setError('La lettura vocale non è supportata da questo browser.');return;
  }
  const engine=root.speechSynthesis;
  if(speechRef.current.id===message.id){
   if(speech.status==='playing'){
    engine.pause();setSpeech({id:message.id,status:'paused'});return;
   }
   if(speech.status==='paused'){
    engine.resume();setSpeech({id:message.id,status:'playing'});return;
   }
  }
  stopSpeech();
  const utter=new root.SpeechSynthesisUtterance(message.content.replace(/[#*`|_]/g,' ').slice(0,3500));
  utter.lang='it-IT';utter.rate=1;
  utter.onend=()=>{if(speechRef.current.utter===utter){speechRef.current={id:null,utter:null};setSpeech({id:null,status:'stopped'});}};
  utter.onerror=()=>{if(speechRef.current.utter===utter){speechRef.current={id:null,utter:null};setSpeech({id:null,status:'stopped'});}};
  speechRef.current={id:message.id,utter};
  setSpeech({id:message.id,status:'playing'});
  engine.speak(utter);
 }
 function dictate(){
  const SR=root.SpeechRecognition||root.webkitSpeechRecognition;
  if(!SR){setError('Dettatura non disponibile in questo browser. Usa il microfono della tastiera del dispositivo.');return;}
  if(listening){recognition.current?.stop();return;}
  try{
   const r=new SR();recognition.current=r;r.lang='it-IT';r.interimResults=false;r.maxAlternatives=1;
   r.onresult=e=>{const t=e.results?.[0]?.[0]?.transcript||'';setDraft(v=>(v.trim()?v+' ':'')+t);};
   r.onerror=()=>{setError('Dettatura non disponibile o autorizzazione microfono negata.');setListening(false);};
   r.onend=()=>setListening(false);r.start();setListening(true);
  }catch{setError('Impossibile avviare il microfono.');}
 }
 const sharingPanel=h('section',{className:'v5-coach-sharing','aria-label':'Condivisione facoltativa con il Coach'},
   h('label',{className:'v5-coach-sharing-main'},
    h('input',{type:'checkbox',checked:share,onChange:e=>{setShare(e.target.checked);if(!e.target.checked){setWeight(false);setShareProfile(false);setShareHealth(false);setShareRecipes(false);setSharePantry(false);}}}),
    h('span',null,h('strong',null,'Condividi informazioni nutrizionali'),h('small',null,'Facoltativo · il Coach legge obiettivi e dati del periodo richiesto soltanto quando servono alla tua domanda. Le schede locali funzionano anche senza condividere dati con l’AI.')),
    h('span',{className:'v5-coach-sharing-badge'},share?'Attivo':'Spento')),
   share&&h('div',{className:'v5-coach-sharing-options'},
    h('label',null,h('input',{type:'checkbox',checked:weight,onChange:e=>setWeight(e.target.checked)}),h('span',null,'Includi anche lo storico aggregato delle pesate e l’obiettivo di peso')),
    h('label',null,h('input',{type:'checkbox',checked:shareProfile,disabled:!profileContext,onChange:e=>{setShareProfile(e.target.checked);if(!e.target.checked)setShareHealth(false);if(e.target.checked){let storage;try{storage=(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage);}catch{}claimProfileInvite(storage);setProfileInvite(false);}}}),h('span',null,'Includi le preferenze del percorso, abitudini e organizzazione degli allenamenti pertinenti alla domanda',!profileContext&&h('small',null,'Disponibili dopo “Personalizza i miei obiettivi” nella sezione Obiettivi.'))),
    shareProfile&&h('label',null,h('input',{type:'checkbox',checked:shareHealth,onChange:e=>setShareHealth(e.target.checked)}),h('span',null,'Autorizzo separatamente le risposte fisiologiche e di assistenza del percorso e gli allergeni personali.')),
    h('label',null,h('input',{type:'checkbox',checked:shareRecipes,onChange:e=>setShareRecipes(e.target.checked)}),h('span',null,'Includi ricette salvate pertinenti: ingredienti, nutrienti e procedimento se richiesto.')),
    h('label',null,h('input',{type:'checkbox',checked:sharePantry,onChange:e=>setSharePantry(e.target.checked)}),h('span',null,'Includi ingredienti disponibili in dispensa, quantità e menu pertinenti.')),
    h('small',null,'Le informazioni vengono inviate a GroqCloud. Nessun invio a OpenRouter. Puoi revocare la condivisione in qualsiasi momento.')),
   h('p',{className:'v5-coach-sharing-note'},share?'Il consenso abilita l’accesso, non l’invio automatico di tutti i dati. Inviamo solo i dettagli necessari per la domanda; le operazioni locali non usano token. Un turno AI può usare fino a 3 richieste.':'Il diario rimane sul dispositivo. Puoi usare la chat anche senza condividere le statistiche.'),
   share&&h('button',{type:'button',className:'ghost v5-coach-sharing-done',onClick:collapseSettings},'Fatto'),
   h('details',{className:'v5-coach-privacy-note'},h('summary',null,'Come funziona la privacy della chat'),
    h('p',null,'L’autorizzazione ai messaggi è separata dalla condivisione del diario. Ogni invio comprende gli ultimi messaggi della conversazione. Spegnere la condivisione interrompe i nuovi riepiloghi; informazioni già scritte nella chat possono restare nella sua cronologia. Per un contesto nuovo avvia una nuova chat.')));
 const memoryControl=h('label',{className:'coach-memory-control'},h('input',{type:'checkbox',checked:rememberChats,disabled:busy,onChange:e=>setRememberChats(e.target.checked)}),h('span',null,'Ricorda le conversazioni precedenti',h('small',null,'Salvate sul dispositivo. Quando chiedi una risposta AI, possono essere inviati fino a due estratti pertinenti delle chat precedenti, entro i consensi attivi. Disattiva per non usarli.')));
 const consentControl=h('label',{className:'coach-consent-row'},
    h('input',{type:'checkbox',checked:consent,onChange:e=>{
      setConsent(e.target.checked);
      if(e.target.checked)setError('');
    }}),
    h('span',null,'Autorizzo l’invio delle domande AI e dei messaggi pertinenti della chat a GroqCloud. Le operazioni locali non richiedono questo consenso.'));
 return h('section',{className:'nutritrace-ai-coach coach-v3 v5-coach'},
  h('header',{className:'coach-head'},
   h('div',null,h('span',{className:'v5-coach-kicker'},'UNO SPAZIO PER LE TUE DOMANDE'),h('h2',null,'✦ NutriTrace Coach'),h('p',null,'Trova alimenti, organizza ricette e spesa, prepara azioni da rivedere insieme.')),
   h('div',{className:'coach-head-actions'},actionSession&&btn('Strumenti dell’app',()=>setWorkspace(v=>v?null:'help'),busy),btn('Conversazioni',()=>setSidebar(x=>!x)),btn('+ Nuova chat',newThread,busy,'coach-btn coach-primary'))),
  actionSession&&h('div',{className:'coach-tools-quick'},...[['help','Cosa puoi fare per me?'],['pantry','Dispensa'],['shopping','Spesa'],['recipes','Ricette']].map(([key,label])=>btn(label,()=>setWorkspace(v=>v===key?null:key),busy))),
  actionSession&&workspace&&h(Actions.Workspace,{key:workspace,session:actionSession,initial:workspace,onClose:()=>setWorkspace(null)}),
  sidebar&&h('nav',{className:'coach-thread-list','aria-label':'Conversazioni salvate'},
   ...data.threads.map(t=>h('div',{className:'coach-thread',key:t.id},
    renameId===t.id?h('form',{className:'coach-rename-form',onSubmit:e=>saveTitle(e,t.id)},h('input',{type:'text',value:renameText,maxLength:80,'aria-label':'Nome conversazione',onChange:e=>setRenameText(e.target.value)}),h('button',{type:'submit',className:'coach-btn coach-primary',disabled:!renameText.trim()},'Salva nome'),btn('Annulla',()=>setRenameId(null))):h(root.React.Fragment,null,btn(t.title,()=>selectThread(t.id),busy,'coach-btn coach-thread-title'),btn('Rinomina',()=>renameThread(t),busy),btn('Elimina',()=>deleteThread(t.id),busy)))),
   btn('Esporta JSON',exportChat)),
  !compact&&sharingPanel,!compact&&memoryControl,
  localWindow&&h('details',{className:'coach-details'},h('summary',null,'Riepilogo locale · '+localWindow.days+'/'+localPeriod+' giorni registrati'),
   h('label',null,'Periodo del riepilogo',h('select',{value:localPeriod,onChange:e=>setLocalPeriod(e.target.value)},...[7,30,60,90,364].map(n=>h('option',{key:n,value:String(n)},n===364?'52 settimane':n+' giorni')))),
   h('p',{className:'muted'},localWindow.entries+' registrazioni · '+(Number(localPeriod)-localWindow.days)+' giorni senza registrazioni. Medie dei soli giorni con dati, non consumi confermati.'),
   h('div',{className:'coach-stats'},...localHistory.metrics.slice(0,5).map(m=>h('div',{className:'coach-stat',key:m.id},h('small',null,m.name),h('strong',null,localWindow.metrics[m.id]?.avg==null?'N/D':Number(localWindow.metrics[m.id].avg).toLocaleString('it-IT',{maximumFractionDigits:1})+' '+m.unit)))),
   h('small',{className:'muted'},share?'Il periodo qui scelto cambia solo questo riepilogo locale. Il Coach consulta il periodo richiesto nella domanda usando gli strumenti autorizzati, entro il budget disponibile.':'Il riepilogo è locale. Il Coach non riceve statistiche finché non autorizzi la condivisione.')),
  h('div',{className:'coach-messages',role:'log','aria-label':'Messaggi della conversazione',ref:messagesRef,tabIndex:0,onScroll:e=>{const el=e.currentTarget;followScroll.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}},
   thread.messages.length===0&&h('div',{className:'coach-empty'},h('span',{className:'v5-coach-empty-symbol','aria-hidden':'true'},'✦'),h('h3',null,'Da dove vuoi iniziare?'),
    h('p',null,'Alimentazione, allenamento o una domanda sulle tue abitudini.'),
    h('div',{className:'v5-coach-prompts'},...['Cosa puoi fare per me?','Cerca yogurt nel database','Prepara la spesa dalle mie ricette','Proponi un menu con le mie preferenze'].map(question=>btn(question,()=>setDraft(question),busy,'coach-btn v5-coach-prompt')))),
   ...thread.messages.map(m=>h('article',{key:m.id,className:'coach-message '+m.role},
    h('div',{className:'coach-message-meta'},h('strong',null,m.role==='user'?'Tu':'✦ Coach'),m.localOnly&&h('small',{className:'coach-local-label'},'Locale · 0 richieste AI'),!m.localOnly&&m.sharedScopes?.length>0&&h('small',null,'Consensi attivi: '+m.sharedScopes.join(', '))),
    m.role==='assistant'?root.NutriTraceCoachMarkdown.render(m.content):h('p',{className:'coach-user-text'},m.content),
    m.truncated&&!m.incomplete&&h('p',{className:'coach-truncation-note',role:'status'},thread.messages.at(-1)?.id===m.id?'La risposta è più lunga del limite di questo invio. Tocca Continua risposta per leggere il resto.':'Questa risposta era stata interrotta dal limite di lunghezza.'),
    m.incomplete&&h('p',{className:'coach-incomplete-label',role:'status'},'Risposta non completata'+(m.retryAt?' · nuovo tentativo dopo le '+new Date(m.retryAt).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'')),
    m.role==='assistant'&&m.aiUsage&&!m.localOnly&&h('details',{className:'coach-ai-usage'},h('summary',null,'Uso AI · '+m.aiUsage.modelReplies+' risposte del modello'),h('small',null,'Tentativi API: '+m.aiUsage.apiAttempts+' · '+(m.aiUsage.usageReports?'Token riportati dal provider: '+Math.max(0,m.aiUsage.prompt+m.aiUsage.completion-m.aiUsage.cached)+' al netto della cache (input '+m.aiUsage.prompt+', output '+m.aiUsage.completion+', cache '+m.aiUsage.cached+'). '+(m.aiUsage.usageReports<m.aiUsage.modelReplies?'Dati parziali.':''):'Conteggio token non comunicato dal provider.'))),
    m.role==='assistant'&&actionSession&&(m.cards||[]).map((card,i)=>h(Actions.ReadCard,{key:'read-'+i,card,session:actionSession,onProposal:action=>updateThread(thread.id,t=>({...t,messages:t.messages.map(x=>x.id===m.id?{...x,actions:[...(x.actions||[]),action]}:x)})),onRefresh:next=>updateThread(thread.id,t=>({...t,messages:t.messages.map(x=>x.id===m.id?{...x,cards:x.cards.map((c,j)=>j===i?next:c)}:x)}))})),
    m.role==='assistant'&&actionSession&&(m.actions||[]).map((action,i)=>h(Actions.ActionCard,{key:action.id,action,session:actionSession,disabled:busy,onChange:next=>updateThread(thread.id,t=>({...t,messages:t.messages.map(x=>x.id===m.id?{...x,actions:x.actions.map((a,j)=>j===i?next:a)}:x)}))})),
    h('div',{className:'coach-message-actions'},
     m.role==='user'?btn('Modifica',()=>editMessage(m),busy):h(root.React.Fragment,null,
      btn(speech.id===m.id?(speech.status==='paused'?'▶ Riprendi':'⏸ Pausa'):'▶ Ascolta',()=>toggleSpeech(m)),
      speech.id===m.id&&btn('■ Ferma',stopSpeech),
      m.incomplete&&thread.messages.at(-1)?.id===m.id&&btn('Riprova risposta',()=>retryMessage(m),busy,'coach-btn coach-continue-btn'),
      m.truncated&&!m.incomplete&&thread.messages.at(-1)?.id===m.id&&btn('Continua risposta →',()=>continueAnswer(m),busy,'coach-btn coach-continue-btn'))))),
   busy&&h('p',{className:'coach-wait',role:'status'},'Il Coach sta preparando la risposta… '+toolProgress),
   h('div',{ref:bottom})),
  h('div',{className:'coach-scroll-tools'},btn('↓ Ultimi messaggi',()=>{followScroll.current=true;const el=messagesRef.current;if(el)el.scrollTop=el.scrollHeight;})),
  h('form',{className:'coach-composer',onSubmit:send},
   (!compact||!consent)&&consentControl,
   editing&&h('p',{className:'coach-editing'},'Modifica messaggio · ',btn('Annulla',()=>{setEditing(null);setDraft('');setError('');})),
   h('textarea',{value:draft,maxLength:3000,rows:3,onChange:e=>setDraft(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent?.isComposing&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!busy&&draft.trim())send(e);}},placeholder:'Scrivi un messaggio…','aria-label':'Messaggio al Coach'}),
   !consent&&h('p',{className:'coach-notice coach-inline-notice',role:'status'},
    'Per inviare una domanda AI, autorizza GroqCloud. Le consultazioni e le liste locali restano disponibili.'),
   error&&h('p',{className:'coach-error coach-inline-notice',role:'alert'},error),
   h('div',{className:'coach-composer-actions'},
    btn(listening?'Ferma microfono':'🎙 Detta',dictate,busy),
    h('span',{className:'v5-coach-input-count','aria-live':'off'},draft.length+'/3000'),
    h('button',{type:'submit',className:'coach-btn coach-primary',disabled:busy||!draft.trim()},busy?'Invio…':editing?'Salva e rigenera':'Invia ↗'))),
  profileInvite&&h('article',{className:'v5-coach-profile-invite',role:'status'},h('strong',null,'Vuoi includere anche le informazioni del tuo percorso?'),h('p',null,'È facoltativo: le risposte restano locali finché non autorizzi la condivisione.'),h('div',{className:'v5-action-row'},btn('Apri impostazioni',()=>{setCompact(true);setSettingsOpen(true);setProfileInvite(false);}),btn('No, grazie',()=>setProfileInvite(false)))),
  compact&&h('section',{className:'v5-coach-settings-compact'},h('button',{type:'button',className:'ghost v5-coach-settings-toggle','aria-expanded':settingsOpen,onClick:()=>setSettingsOpen(v=>!v)},'Condivisione e privacy · '+(share?'Statistiche attive':'Statistiche spente')+(share&&shareProfile?' · Preferenze attive':'')+(settingsOpen?' ▴':' ▾')),settingsOpen&&h('div',null,sharingPanel,memoryControl,consent&&consentControl,btn('Chiudi impostazioni',()=>setSettingsOpen(false)))),
  storageError&&h('p',{className:'coach-error',role:'alert'},storageError),
  h('small',{className:'coach-disclaimer'},'Conversazioni salvate su questo dispositivo/browser. Per registrare un alimento da foto usa Foto in Oggi. Dettatura e lettura vocale dipendono dal browser. Le risposte del Coach sono informative e non sostituiscono indicazioni cliniche.')
 );
}
root.NutriTraceAICoach={...previous,View,sharedContext,wizardContext,claimProfileInvite,version:'7.3.6'};
})(window);
