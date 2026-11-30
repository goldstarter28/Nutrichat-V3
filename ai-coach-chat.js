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
   return {threads:v.threads.map(t=>({...t,messages:(Array.isArray(t.messages)?t.messages:[]).slice(-100)})),
    active:v.threads.some(t=>t.id===v.active)?v.active:v.threads[0].id};
  }
 }catch{}
 const t=initial();return {threads:[t],active:t.id};
}
const btn=(text,fn,disabled=false,cls='coach-btn')=>h('button',{type:'button',className:cls,onClick:fn,disabled},text);
function UndoCardV872({request,session,disabled,onComplete}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),lock=useRef(false);
 const confirm=async()=>{
  if(lock.current||disabled||request.status!=='pending')return;
  lock.current=true;setBusy(true);setError('');
  try{const result=await session.undo(request.undoToken);if(!result||result.ok===false)throw Error('Annullamento non confermato. Verifica le quantità attuali.');onComplete(result);}
  catch(e){setError(e.message||'Annullamento non riuscito.');}
  finally{lock.current=false;setBusy(false);}
 };
 return h('section',{className:'coach-action-card', 'aria-label':'Conferma annullamento'},
  h('strong',null,request.status==='applied'?'Operazione annullata':'Annulla l’ultima modifica'),
  request.status==='pending'&&h('p',null,'Ripristina i dati precedenti a questa operazione. Se sono intervenute altre modifiche, l’app interrompe l’annullamento per preservarle.'),
  request.status==='pending'&&btn(busy?'Annullamento…':'Conferma annullamento',confirm,disabled||busy,'coach-btn coach-primary'),
  error&&h('p',{role:'alert',className:'coach-error'},error));
}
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
 const [attachments,setAttachments]=useState([]),[preparingAttachments,setPreparingAttachments]=useState(false);
 const attachmentInput=useRef(null),attachmentAbort=useRef(null),attachmentEpoch=useRef(0);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [consent,setConsent]=useState(()=>{try{return (globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).getItem(CONSENT)==='yes';}catch{return false;}});
 const [share,setShare]=useState(()=>readSharing().nutrition===true);
 const [compact,setCompact]=useState(()=>{try{return (globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).getItem(SETTINGS_COMPACT)==='yes';}catch{return false;}});
 const [settingsOpen,setSettingsOpen]=useState(false);
 const [usageOpen,setUsageOpen]=useState(false),usageRef=useRef(null);
 const [profileInvite,setProfileInvite]=useState(false);
 const [multiV8,setMultiV8]=useState(()=>{try{return (root.NutriTraceEnvironment?.storage||root.localStorage).getItem('nutritrace_coach_collaboration_v8')==='yes';}catch{return false;}});
 const [consentDismissed,setConsentDismissed]=useState(()=>{try{const x=JSON.parse((root.NutriTraceEnvironment?.storage||root.localStorage).getItem('nutritrace_coach_consent_dismissed_v8')||'[]');return Array.isArray(x)?x.filter(v=>typeof v==='string'):[];}catch{return [];}});
 const semanticCache=useRef(new Map());
 function dismissConsent(key){setConsentDismissed(prev=>[...new Set([...prev,key])]);}
 useEffect(()=>{try{(root.NutriTraceEnvironment?.storage||root.localStorage).setItem('nutritrace_coach_collaboration_v8',multiV8?'yes':'no');}catch{}if(!multiV8)semanticCache.current.clear();},[multiV8]);
 useEffect(()=>{try{(root.NutriTraceEnvironment?.storage||root.localStorage).setItem('nutritrace_coach_consent_dismissed_v8',JSON.stringify(consentDismissed));}catch{}},[consentDismissed]);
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
 useEffect(()=>{const active=[['ai',consent],['multi',multiV8],['nutrition',share],['profile',shareProfile],['weight',weight],['recipes',shareRecipes],['pantry',sharePantry],['health',shareHealth]].filter(x=>x[1]).map(x=>x[0]);setConsentDismissed(prev=>active.every(k=>prev.includes(k))?prev:[...new Set([...prev,...active])]);},[consent,multiV8,share,shareProfile,weight,shareRecipes,sharePantry,shareHealth]);
 live.current={props,consent,multiV8,scopes:{nutrition:share,profile:share&&shareProfile,weight:share&&weight,health:share&&shareProfile&&shareHealth,recipes:share&&shareRecipes,pantry:share&&sharePantry}};
 const Pantry=root.NutriTracePantryV86;
 const Inventory=root.NutriTraceCoachInventoryV89,InventoryClient=root.NutriTraceCoachInventoryClientV89,RecipeTargets=root.NutriTraceCoachRecipeTargetsV89;
 const Actions=root.NutriTraceCoachActions,Smart=root.NutriTraceCoachSmartV735,Recipe=root.NutriTraceCoachRecipeV737,Client=root.NutriTraceCoachClientV81,Attachments=root.NutriTraceCoachAttachmentsV81,Safety=root.NutriTraceCoachSafetyV81;
 const usageDay=()=>new Date().toISOString().slice(0,10);
 const usageStorage=()=>root.NutriTraceEnvironment?.storage||root.localStorage;
 const readUsage=()=>{try{const key='nutritrace_coach_usage_v737:'+usageDay(),saved=JSON.parse(usageStorage().getItem(key)||'null');if(saved&&saved.date===usageDay())return saved;const seed={date:usageDay(),prompt:0,completion:0,cached:0,calls:0};for(const t of data.threads||[])for(const m of t.messages||[]){if(!m.aiUsage||!m.createdAt||new Date(m.createdAt).toISOString().slice(0,10)!==seed.date)continue;seed.prompt+=Number(m.aiUsage.prompt)||0;seed.completion+=Number(m.aiUsage.completion)||0;seed.cached+=Number(m.aiUsage.cached)||0;seed.calls+=Number(m.aiUsage.usageReports)||0;}return seed;}catch{return {date:usageDay(),prompt:0,completion:0,cached:0,calls:0};}};
 const readAppUsage=()=>{try{const v=JSON.parse(usageStorage().getItem('nutritrace_coach_app_usage_v8')||'null');return v?.date===usageDay()?v:null;}catch{return null;}};
 const [dailyUsage,setDailyUsage]=useState(readUsage),[appUsage,setAppUsage]=useState(readAppUsage),[providerLimits,setProviderLimits]=useState(null),[usageReference,setUsageReference]=useState(null),[usageRefresh,setUsageRefresh]=useState(false);
 function storeAppUsage(v){setAppUsage(v||null);try{if(v)usageStorage().setItem('nutritrace_coach_app_usage_v8',JSON.stringify(v));else usageStorage().removeItem('nutritrace_coach_app_usage_v8');}catch{}}
 function accountUsage(json){if(json.appUsage)storeAppUsage(json.appUsage);else if(json.reference===null&&json.appUsage===null)storeAppUsage(null);if(json.providerLimits&&json.provider==='groq')setProviderLimits({...json.providerLimits,model:json.model||null,observedAt:new Date().toISOString()});if(json.reference!==undefined)setUsageReference(json.reference);const u=json.usage;if(!u||!Number.isFinite(u.promptTokens)||!Number.isFinite(u.completionTokens))return;const current=readUsage(),next={date:usageDay(),prompt:current.prompt+u.promptTokens,completion:current.completion+u.completionTokens,cached:current.cached+Math.max(0,Math.min(u.promptTokens,Number(u.cachedTokens)||0)),calls:current.calls+1};try{usageStorage().setItem('nutritrace_coach_usage_v737:'+next.date,JSON.stringify(next));}catch{}setDailyUsage(next);}
 async function refreshUsage(){setUsageRefresh(true);try{const resp=await fetch('/api/coach-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usageOnly:true,v8Usage:true})});if(!resp.ok)throw Error();const json=await resp.json();storeAppUsage(json.appUsage||null);if(json.reference!==undefined)setUsageReference(json.reference);}catch{storeAppUsage(null);}finally{setUsageRefresh(false);}}
 async function lookupRecipeCandidate(i){if(typeof live.current.props.actions?.recipeCandidates==='function')return live.current.props.actions.recipeCandidates(i,{personalOnly:!!recipeCatalog()?.index?.length});const res=await actionSession.read({resource:'foods',query:i.name,limit:12},{local:true});return {candidates:(res.items||[]).map(x=>({id:x.id,name:x.name,source:x.personal?'Archivio personale':x.source||'Database'})),selectedId:''};}
 const recipeCatalog=()=>live.current.props.actions?.recipeCatalog?.()||null;
 async function findRecipeIngredient(ingredient){return Recipe.autoMatch(ingredient,lookupRecipeCandidate,{catalog:recipeCatalog()});}
 async function completeRecipeDraft(d,{save=false,semantic=null,canContinue=()=>true}={}){let verified=await Recipe.verifiedDraft(d,findRecipeIngredient);if(semantic&&root.NutriTraceCoachSemanticV8)verified=await root.NutriTraceCoachSemanticV8.improve(verified,semantic,findRecipeIngredient,{catalog:recipeCatalog(),canContinue});const result=await Recipe.calculateDraft(verified,actionSession,{catalog:recipeCatalog()});return {draft:{...result.draft,saveRequested:save,proposalPrepared:save&&!!result.proposal},proposal:save?result.proposal:null};}
 const requestLock=useRef(false),cooldownRef=useRef({until:0}),messagesRef=useRef(null),followScroll=useRef(true);
 const [renameId,setRenameId]=useState(null),[renameText,setRenameText]=useState(''),[rememberChats,setRememberChats]=useState(()=>{try{return (root.NutriTraceEnvironment?.storage||root.localStorage).getItem('nutritrace_coach_memory_v736')==='yes';}catch{return false;}});
 useEffect(()=>{try{(root.NutriTraceEnvironment?.storage||root.localStorage).setItem('nutritrace_coach_memory_v736',rememberChats?'yes':'no');}catch{}},[rememberChats]);
 const sessionRef=useRef(null);
 if(Actions&&props.actions&&!sessionRef.current){
  const adapter={versionV86:true,snapshot:()=>live.current.props.actions.snapshot(),searchFoods:(...args)=>live.current.props.actions.searchFoods(...args),resolveFood:(...args)=>live.current.props.actions.resolveFood(...args),recipeCatalog:()=>live.current.props.actions.recipeCatalog?.(),pantryCandidateV86:i=>findRecipeIngredient(i),commit:(...args)=>live.current.props.actions.commit(...args),undo:(...args)=>live.current.props.actions.undo(...args),...(props.actions.openEntry?{openEntry:(...args)=>live.current.props.actions.openEntry(...args)}:{})};
  sessionRef.current=Actions.createSession(adapter,()=>live.current.scopes,()=>root.NutriTraceGoalsWizard?.policy?.(live.current.props.profile)||{automaticNutritionAllowed:false});
 }
 const actionSession=sessionRef.current;
 const localHistory=useMemo(()=>root.NutriTraceIntelligence?.buildHistory(props),[props.logs,props.foods,props.goals,props.profile]);
 const localWindow=localHistory?.windows[Number(localPeriod)];
 const profileContext=useMemo(()=>wizardContext(props.profile),[props.profile]);
 const thread=data.threads.find(t=>t.id===data.active)||data.threads[0];
 const [threadMenu,setThreadMenu]=useState(null);
 const hold=useRef({timer:null,id:null,x:0,y:0,suppress:null}),drawerRef=useRef(null),privacyRef=useRef(null),workspaceRef=useRef(null),menuButtonRef=useRef(null);
 function stopHold(){if(hold.current.timer!==null)clearTimeout(hold.current.timer);hold.current.timer=null;}
 function startHold(e,t){if(e.pointerType==='mouse'&&e.button!==0)return;stopHold();hold.current={timer:null,id:t.id,x:e.clientX,y:e.clientY,suppress:null};hold.current.timer=setTimeout(()=>{hold.current.suppress=t.id;setThreadMenu(t.id);hold.current.timer=null;},500);}
 function moveHold(e){if(Math.abs(e.clientX-hold.current.x)>9||Math.abs(e.clientY-hold.current.y)>9)stopHold();}
 function openThreadMenu(e,t){e?.preventDefault?.();e?.stopPropagation?.();stopHold();hold.current.suppress=t.id;setThreadMenu(t.id);}
 function clickThread(t){stopHold();if(hold.current.suppress===t.id){hold.current.suppress=null;return;}setThreadMenu(null);selectThread(t.id);}
 function closeDrawer(){stopHold();hold.current.suppress=null;setThreadMenu(null);setSidebar(false);}
 function openPrivacy(){closeDrawer();setSettingsOpen(true);}
 function closePrivacy(){setSettingsOpen(false);}
 function openTool(key){closeDrawer();setWorkspace(key);}
 function togglePin(id){setData(prev=>({...prev,threads:prev.threads.map(t=>t.id===id?{...t,pinned:!t.pinned}:t)}));setThreadMenu(null);}
 useEffect(()=>()=>stopHold(),[]);
 useEffect(()=>{const doc=root.document,main=doc?.querySelector?.('main.aurora-coach-active');if(!main)return;const vv=root.visualViewport;const update=()=>{main.style.setProperty('--nt-coach-height',Math.max(1,vv?.height||root.innerHeight||main.clientHeight)+'px');main.style.setProperty('--nt-coach-top',Math.max(0,vv?.offsetTop||0)+'px');};update();vv?.addEventListener?.('resize',update);vv?.addEventListener?.('scroll',update);root.addEventListener?.('resize',update);return()=>{vv?.removeEventListener?.('resize',update);vv?.removeEventListener?.('scroll',update);root.removeEventListener?.('resize',update);main.style.removeProperty('--nt-coach-height');main.style.removeProperty('--nt-coach-top');};},[]);
 useEffect(()=>{if(!root.document)return;refreshUsage();const handle=()=>{if(root.document.visibilityState==='visible'){setDailyUsage(readUsage());refreshUsage();}};root.document.addEventListener('visibilitychange',handle);const tick=setInterval(()=>{if(dailyUsage.date!==usageDay()){setDailyUsage(readUsage());refreshUsage();}},60000);return()=>{root.document.removeEventListener('visibilitychange',handle);clearInterval(tick);};},[dailyUsage.date]);
 useEffect(()=>{const doc=root.document;if(!doc||!sidebar&&!settingsOpen&&!workspace&&!usageOpen)return;const ref=usageOpen?usageRef:settingsOpen?privacyRef:workspace?workspaceRef:drawerRef,prev=doc.activeElement;const nodes=()=>[...(ref.current?.querySelectorAll('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')||[])].filter(n=>n.getClientRects?.().length);const f=()=>nodes()[0]?.focus();const frame=root.requestAnimationFrame?.(f);function key(e){if(e.key==='Escape'){e.preventDefault();if(usageOpen)setUsageOpen(false);else if(settingsOpen)closePrivacy();else if(workspace)setWorkspace(null);else closeDrawer();return;}if(e.key!=='Tab')return;const list=nodes();if(!list.length)return;const first=list[0],last=list.at(-1),inside=ref.current?.contains(doc.activeElement);if(e.shiftKey&&(!inside||doc.activeElement===first)){e.preventDefault();last.focus();}else if(!e.shiftKey&&(!inside||doc.activeElement===last)){e.preventDefault();first.focus();}}doc.addEventListener('keydown',key);return()=>{if(frame!=null)root.cancelAnimationFrame?.(frame);doc.removeEventListener('keydown',key);if(prev?.isConnected)prev.focus?.();};},[sidebar,settingsOpen,workspace,usageOpen]);

 const [away,setAway]=useState(false);
 useEffect(()=>{
  try{(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).setItem(STORAGE,JSON.stringify(data));setStorageError('');}
  catch{setStorageError('Memoria locale piena o non disponibile: esporta la chat prima di chiudere la pagina.');}
 },[data]);
 useEffect(()=>{try{(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).setItem(CONSENT,consent?'yes':'no');}catch{}},[consent]);
 useEffect(()=>{try{(globalThis.NutriTraceEnvironment?.storage || globalThis.localStorage).setItem(SHARING_V61,JSON.stringify({nutrition:share,profile:share&&shareProfile,weight:share&&weight,health:share&&shareProfile&&shareHealth,recipes:share&&shareRecipes,pantry:share&&sharePantry}));}catch{}},[share,shareProfile,weight,shareHealth,shareRecipes,sharePantry]);
 useEffect(()=>{followScroll.current=true;const el=messagesRef.current;if(el)el.scrollTop=el.scrollHeight;},[data.active]);
 useEffect(()=>{const el=messagesRef.current;if(el&&followScroll.current)el.scrollTop=el.scrollHeight;},[thread?.messages.length,thread?.messages.at(-1)?.content?.length,busy]);
 useEffect(()=>()=>{recognition.current?.stop?.();root.speechSynthesis?.cancel?.();speechRef.current={id:null,utter:null};attachmentAbort.current?.abort();},[]);
 useEffect(()=>{root.speechSynthesis?.cancel?.();speechRef.current={id:null,utter:null};setSpeech({id:null,status:'stopped'});},[data.active]);
 const updateThread=(id,fn)=>setData(prev=>({...prev,threads:prev.threads.map(t=>t.id===id?{...fn(t),updatedAt:Date.now()}:t)}));
 function clearAttachments(){attachmentEpoch.current++;attachmentAbort.current?.abort();setAttachments([]);setPreparingAttachments(false);if(attachmentInput.current)attachmentInput.current.value='';}
 async function chooseAttachments(event){
  const files=Array.from(event.target.files||[]);event.target.value='';if(!files.length)return;
  if(!Attachments){setError('Il lettore allegati non è disponibile. Ricarica l’app.');return;}
  if(files.length+attachments.length>3){setError('Puoi allegare al massimo 3 file per messaggio.');return;}
  const epoch=++attachmentEpoch.current;attachmentAbort.current?.abort();const controller=new AbortController();attachmentAbort.current=controller;setPreparingAttachments(true);setError('');
  try{const prepared=await Attachments.prepareFiles(files,{signal:controller.signal});if(epoch!==attachmentEpoch.current||controller.signal.aborted)return;const next=[...attachments,...prepared];if(Client.joinedAttachments(next).length>16000)throw Error('Gli allegati contengono troppo testo per un solo messaggio: seleziona la parte pertinente.');setAttachments(next);}
  catch(e){if(e.name!=='AbortError')setError(e.message||'Impossibile leggere l’allegato.');}finally{if(epoch===attachmentEpoch.current)setPreparingAttachments(false);}
 }
 function newThread(){if(busy||requestLock.current)return;clearAttachments();setRenameId(null);const t=initial();setData(prev=>({threads:[t,...prev.threads],active:t.id}));setDraft('');setEditing(null);setError('');setSidebar(false);}
 function selectThread(id){if(busy||requestLock.current)return;clearAttachments();setRenameId(null);setData(prev=>({...prev,active:id}));setDraft('');setEditing(null);setError('');setSidebar(false);}
 function renameThread(t){if(busy||requestLock.current)return;setRenameId(t.id);setRenameText(t.title||'');}
 function saveTitle(e,id){e?.preventDefault?.();const title=renameText.trim().slice(0,80);if(!title)return;updateThread(id,t=>({...t,title,customTitle:true}));setRenameId(null);setRenameText('');}
 function deleteThread(id){if(busy||requestLock.current||!confirm('Eliminare questa conversazione dal dispositivo?'))return;
  setData(prev=>{const rest=prev.threads.filter(t=>t.id!==id);const all=rest.length?rest:[initial()];return {threads:all,active:prev.active===id?all[0].id:prev.active};});}
 function exportChat(id){const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),threads:id?data.threads.filter(t=>t.id===id):data.threads},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=id?'nutritrace-coach-'+String(id).replace(/[^a-zA-Z0-9_-]/g,'')+'.json':'nutritrace-coach-chat.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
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
 // Read a selected recipe's source context only inside the local safety gate.
 // The persisted marker carries no diagnosis and is never included in model history.
 function localSafety(question,messages,recipeRoute,attachmentText=''){
  const expand=list=>(Array.isArray(list)?list:[]).flatMap(m=>m?.role==='assistant'&&m.memoryCareProtectedV84===true?[{role:'user',content:'Ho una condizione medica particolare.'}]:m?.role==='user'?[m]:[]);
  const source=rememberChats&&recipeRoute?.fromMemory&&recipeRoute?.sourceThreadId?data.threads.find(t=>t.id===recipeRoute.sourceThreadId):null;
  const sourceHistory=source?expand(source.messages):[],currentHistory=expand(messages),combined=[...sourceHistory,...currentHistory,{role:'user',content:question}];
  const fromMemory=Safety.personalHistory(sourceHistory)||(messages||[]).some(m=>m?.role==='assistant'&&m.memoryCareProtectedV84===true);
  return {decision:Safety.evaluate({question,userHistory:combined,policy:actionSession?.policy()||{},attachmentText}),memoryProtection:fromMemory&&Safety.personalHistory(combined)};
 }
 async function ask(question,baseMessages,threadId,mode='new',selectedAttachments=[],userMessageId=null,retryUsage=null){
  if(requestLock.current)return;
  let attachmentText=Client?.joinedAttachments(selectedAttachments)||'',attachmentWarnings=selectedAttachments.flatMap(x=>x.warnings||[]),analysisQuestion=attachmentText?attachmentText+'\n\n'+question:question;
  // Evaluate the complete user history before token pruning. A local declaration
  // remains protective even when it was never sent to a provider.
  let safetyState=null,safety=null;
  const imageAttachments=selectedAttachments.filter(x=>x.kind==='image');
  const instant=!selectedAttachments.length&&mode!=='continue'?Client?.localReply(question):null;
  const legacyPantryRequest=!selectedAttachments.length&&mode!=='continue'&&actionSession?(Pantry?.contextualRequest?.(question,baseMessages)||(Pantry?.unresolvedMutation(question,baseMessages)?{kind:'clarify',message:'Non ho identificato con sicurezza l’operazione. Specifica alimento, quantità e destinazione.'}:null)):null;
  const pantryRequest=InventoryClient&&['undo','redo'].includes(legacyPantryRequest?.kind)&&!InventoryClient.route(question,baseMessages)?null:legacyPantryRequest;
  const pantryText=pantryRequest?.kind==='command'?pantryRequest.command:!pantryRequest&&!legacyPantryRequest&&!selectedAttachments.length&&mode!=='continue'&&actionSession?Pantry?.contextualCommand(question,baseMessages):null;
  const auditReply=!selectedAttachments.length&&mode!=='continue'&&actionSession?Client.operationalReply(question,baseMessages,actionSession.snapshot()):null;
  const pantryCommand=pantryText?Pantry.classify(pantryText):null;
  const localInventory=!selectedAttachments.length&&mode!=='continue'&&actionSession?Pantry?.readResource(question):null;
  const fallbackTarget=!selectedAttachments.length&&mode!=='continue'&&actionSession&&!(legacyPantryRequest&&!pantryRequest)?Pantry?.fallbackTarget(question,baseMessages):null;
  const inventoryRoute=!selectedAttachments.length&&mode!=='continue'&&actionSession&&InventoryClient?(InventoryClient.route(question,baseMessages)||(fallbackTarget?{target:fallbackTarget}:null)):null;
  const inventoryLocal=!selectedAttachments.length&&mode!=='continue'&&actionSession&&InventoryClient?InventoryClient.localPlan(question,baseMessages,actionSession.snapshot()):null;
  function chooseRoute(source){let recipeRoute=Recipe&&actionSession&&mode!=='continue'?Recipe.intent(source,baseMessages,{threads:data.threads,active:threadId,rememberChats}):null;if(Recipe&&actionSession&&mode!=='continue'&&!recipeRoute?.original&&!recipeRoute?.draft&&Client.inlineRecipe(source)){const original=Recipe.parseOriginal(Client.inlineRecipe(source));if(original?.items?.length>=3){const servings=Recipe.requestedServings?.(source)||null;recipeRoute={type:'normal',original:{...original,servings,...(servings?{servingsEstimated:false}:{})}};}}const recipeLocal=['recipe-review','recipe-missing','recipe-calc','recipe-edit-missing'].includes(recipeRoute?.type),recipeGenerate=recipeRoute?.type==='recipe-generate';const route=recipeLocal?recipeRoute:recipeGenerate?{type:'plain',intent:'recipe_save'}:recipeRoute?.original?{type:'plain',intent:'recipe_idea'}:Smart&&actionSession&&mode!=='continue'?Smart.classify(question,baseMessages):{type:'plain',intent:'chat'};return {recipeRoute,recipeLocal,recipeGenerate,route,direct:!imageAttachments.length&&(!!inventoryRoute||!!inventoryLocal||!!pantryRequest||!!auditReply||!!pantryCommand||!!fallbackTarget||!!localInventory||route.intent==='menu'||route.resource==='menu'||route.source==='menu'||!!instant||!!attachmentText&&Client.directAttachmentQuestion(question)||recipeLocal||!!(Smart&&actionSession&&['shopping','read','clarify'].includes(route.type)))};}
  let {recipeRoute,recipeLocal,recipeGenerate,route,direct}=chooseRoute(analysisQuestion);
  safetyState=localSafety(question,baseMessages,recipeRoute,attachmentText);safety=safetyState.decision;
  if(!live.current.consent&&!direct&&safety.mode!=='guarded'){setError('Per una risposta AI autorizza l’invio del messaggio; le funzioni locali non richiedono condivisione.');return;}
  requestLock.current=true;followScroll.current=true;setBusy(true);setError('');setSending(true);
  const priorUsage=retryUsage?.aiUsage||{},count=k=>Math.max(0,Number(priorUsage[k])||0);
  const cards=[],actions=[],recipeDrafts=[],providerTrace=[...(retryUsage?.providerTrace||[])];let messageSaved=false,isolatedGenericV871=false,apiAttempts=count('apiAttempts'),modelReplies=count('modelReplies'),usageReports=count('usageReports'),usedPrompt=count('prompt'),usedCompletion=count('completion'),usedCache=count('cached'),usedReasoning=count('reasoning');
  const startScopes=Actions?.scopeStamp(live.current.scopes),startMulti=live.current.multiV8===true;
  const saveMessage=(answer,json={})=>{messageSaved=true;const usage={apiAttempts,backendRequests:apiAttempts,providerAttempts:providerTrace.filter(c=>c.provider&&c.provider!=='non disponibile').length,modelReplies,usageReports,prompt:usedPrompt,completion:usedCompletion,cached:usedCache,reasoning:usedReasoning};updateThread(threadId,t=>{const last=t.messages.at(-1),continuation=mode==='continue'&&!json.incomplete&&last?.role==='assistant'&&last.truncated;let message={id:continuation?last.id:mkid(),role:'assistant',content:continuation&&Recipe?Recipe.mergeText(last.content,answer):answer,cards:[...(continuation?last.cards||[]:[]),...cards],actions:[...(continuation?last.actions||[]:[]),...actions],recipeDrafts:recipeDrafts.length?[...(continuation?(last.recipeDrafts||[]).filter(d=>d.source==='user-text'):[]),...recipeDrafts]:continuation?last.recipeDrafts||[]:[],scopeStamp:startScopes,...(json.operationClaimBlocked?{operationClaimBlocked:true}:{}),...(json.attachmentClaimFiltered?{attachmentClaimFiltered:true}:{}),...(json.scientificClaimsFiltered?{scientificClaimsFiltered:true}:{}),...(json.inventoryV89?{inventoryV89:json.inventoryV89}:{}),...(json.recipePresentationV89?{recipePresentationV89:json.recipePresentationV89}:{}),...(json.pendingInventoryV88?{pendingInventoryV88:json.pendingInventoryV88}:{}),...(json.undoRequestV872?{undoRequestV872:json.undoRequestV872}:{}),...(providerTrace.length?{providerTrace:[...(continuation?last.providerTrace||[]:[]),...providerTrace]}:{}),aiUsage:continuation?Object.fromEntries(Object.keys(usage).map(k=>[k,(last.aiUsage?.[k]||0)+usage[k]])):usage,truncated:Boolean(json.truncated),finishReason:json.finishReason,incomplete:json.incomplete===true,localOnly:json.localOnly===true&&apiAttempts===0,...(safetyState?.memoryProtection?{memoryCareProtectedV84:true}:{}),...(continuation?{continued:true}:{}),...(json.incomplete?{retryQuestion:question,retryMode:mode,retryNeedsAttachments:imageAttachments.length>0&&!attachmentText,retryAt:json.retryAt||0,failureCode:json.failureCode||'COACH_ERROR'}:{}),createdAt:continuation?last.createdAt:Date.now()};if(message.recipePresentationV89)message=Client.refreshRecipeMessageV89(message,RecipeTargets);return {...t,messages:[...(continuation?t.messages.slice(0,-1):t.messages).map(m=>m.id===userMessageId&&(modelReplies>0||providerTrace.some(c=>c.provider&&c.provider!=='non disponibile'))?{...m,localOnly:false,sentToAI:true}:m),message].slice(-100)};});};
  // Operational checks are read-only turns: preserve any inventory slots awaiting clarification.
  const saveAuditReply=()=>saveMessage(auditReply,{localOnly:true,...(InventoryClient?{inventoryV89:{plan:{...InventoryClient.empty('read',inventoryRoute?.target||'pantry'),scope:'all'},request:question,status:'read'}}:{})});
  const assertCurrent=(local=false)=>{if(!local&&(!live.current.consent||startMulti!==(live.current.multiV8===true)||actionSession&&startScopes!==Actions.scopeStamp(live.current.scopes)))throw Object.assign(Error('I consensi sono cambiati. Nessun nuovo dato viene inviato; riprova con le impostazioni attuali.'),{code:'SCOPES_CHANGED'});};
  const errorWith=(message,code,retryAfter)=>Object.assign(Error(message),{code,retryAfter});
  const canSemantic=()=>live.current.consent&&startMulti===(live.current.multiV8===true)&&(!actionSession||startScopes===Actions.scopeStamp(live.current.scopes));
  function noteResponse(json,ok,phase='chat'){if(json.localOnly===true){if(json.appUsage)storeAppUsage(json.appUsage);return;}accountUsage(json);const trace=Array.isArray(json.providerCalls)?json.providerCalls:[];if(trace.length){providerTrace.push(...trace);modelReplies+=trace.filter(x=>x.status==='ok'||x.status==='invalid_response').length;}else{if(ok)modelReplies++;if(json.usage)providerTrace.push({provider:json.provider||'groq',model:json.model||'non indicato',phase,status:ok?'ok':'error_with_usage',startedAt:new Date().toISOString(),usage:{prompt_tokens:json.usage.promptTokens,completion_tokens:json.usage.completionTokens,prompt_tokens_details:{cached_tokens:json.usage.cachedTokens||0},completion_tokens_details:{reasoning_tokens:json.usage.reasoningTokens||0}}});}if(!trace.length&&!json.usage&&!Array.isArray(json.providerCalls))providerTrace.push({provider:'non disponibile',model:'non disponibile',phase,status:ok?'unreported_response':'unreported_error',startedAt:new Date().toISOString(),usage:null});if(json.usage&&Number.isFinite(json.usage.promptTokens)&&Number.isFinite(json.usage.completionTokens)){usageReports+=trace.length?trace.filter(x=>x.usage).length:1;usedPrompt+=json.usage.promptTokens;usedCompletion+=json.usage.completionTokens;usedCache+=Math.max(0,Math.min(json.usage.promptTokens,Number(json.usage.cachedTokens)||0));usedReasoning+=Math.max(0,Math.min(json.usage.completionTokens,Number(json.usage.reasoningTokens)||0));}}
  async function semanticAsk(batch){if(!canSemantic())return [];const catalog=recipeCatalog(),stamp=root.NutriTraceCoachFoodResolverV81?.revision(catalog)||'none';const key=j=>JSON.stringify([stamp,startMulti,startScopes,j.name,j.needMass?j.raw:'',j.needMass,j.needMatch,j.context||'',j.candidates]);const cached=[],pending=[];for(const j of batch){const entry=semanticCache.current.get(key(j));if(entry)cached.push({...entry,i:j.i});else pending.push(j);}if(!pending.length)return cached;
   const p=actionSession?.policy()||{},personal=!!(pantryCommand||fallbackTarget)||Object.values(live.current.scopes).some(Boolean)||p.organizationalOnly===true||safety.protectedContext||recipeRoute?.draft?.source==='edited-recipe'||!!attachmentText||imageAttachments.length>0;
   const controller=typeof AbortController==='function'?new AbortController():null,timer=controller?setTimeout(()=>controller.abort(),32000):null;
   try{apiAttempts++;setToolProgress('Risoluzione delle sole ambiguità rimaste');const response=await fetch('/api/coach-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({semanticV8:pending,collaborativeV8:startMulti,v8Usage:true,aiConsent:true,externalV8:startMulti,personalV8:personal,careProtectedV81:safety.protectedContext===true}),...(controller?{signal:controller.signal}:{})});const json=await response.json().catch(()=>({}));noteResponse(json,response.ok,'semantic');if(!response.ok||!canSemantic())return cached;const plans=Array.isArray(json.items)?json.items:[];for(const plan of plans){const j=pending.find(x=>x.i===plan.i);if(j&&plan.confidence==='high'&&(plan.candidate!=null||plan.grams!=null||plan.queries?.length)){if(semanticCache.current.size>=128)semanticCache.current.delete(semanticCache.current.keys().next().value);semanticCache.current.set(key(j),plan);}}return [...cached,...plans];}catch{providerTrace.push({provider:'non disponibile',model:'non disponibile',phase:'semantic',status:'connection_error',startedAt:new Date().toISOString(),usage:null});return cached;}finally{if(timer!==null)clearTimeout(timer);}
  }
  const semanticOptions={get semantic(){return !recipeRoute?.fromMemory&&!recipeRoute?.recalled&&canSemantic()?semanticAsk:null;},canContinue:canSemantic};
  try{
   if(instant){saveMessage(instant,{localOnly:true});return;}
   if(auditReply&&/^Ho controllato lo stato locale/.test(auditReply)&&!pantryCommand&&/\b(?:sei sicur[oa]|verifica|controlla|verit[aà]|non [eè] vero|perch[eé])\b/i.test(question)&&! /\b(?:aggiung\w*|togli\w*|sottr\w*|rimuov\w*|ho (?:usato|utilizzato|consumato))\b/i.test(question)){saveAuditReply();return;}
   // V8.9: the interpreter returns typed data. Reads never go back through a
   // language parser; writes only prepare the existing transactional action.
   if((inventoryRoute||inventoryLocal)&&pantryCommand?.kind!=='transfer'){
    let plan=inventoryLocal;
    const pending=InventoryClient.pending(baseMessages);
    const remember=(p,status)=>({plan:p,request:question,status});
    const saveInventory=(answer,p,status,extra={})=>saveMessage(answer,{...extra,localOnly:apiAttempts===0,inventoryV89:remember(p,status)});
    const closePending=(status)=>updateThread(threadId,t=>({...t,messages:t.messages.map(m=>{
     if(!pending||m.id!==pending.messageId)return m;
     const actions=(m.actions||[]).map(a=>pending.actionIds.includes(a.id)&&a.status==='pending'?{...a,status}:a);
     return {...m,actions,inventoryV89:{...m.inventoryV89,status},content:status==='cancelled'?'Proposta scartata. Nessun dato è stato modificato.':'Proposta sostituita dalla richiesta successiva. Nessun dato era stato modificato.'};
    })}));
    if(!plan&&inventoryRoute&&canSemantic()&&live.current.scopes?.pantry===true&&!safety.protectedContext){
     const context=InventoryClient.context(baseMessages,actionSession.snapshot(),inventoryRoute.target);
     const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000);
     try{
      if(!context)throw Error('Il contesto operativo non è valido. Consulta le quantità attuali e ripeti la richiesta.');
      assertCurrent();apiAttempts++;setToolProgress('Comprensione della richiesta');
      const resp=await fetch('/api/coach-chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:ctrl.signal,body:JSON.stringify({inventoryInterpretV89:{question,context},aiConsent:true,pantryConsentV89:true,v8Usage:true})});
      const json=await resp.json().catch(()=>({}));noteResponse(json,resp.ok,'pantry_semantic');assertCurrent();
      plan=resp.ok?Inventory.validatePlan(json.plan):null;
      if(!plan||plan.replacesPending&&!pending)throw Error(resp.ok?'La risposta non conteneva un’operazione valida.':json.error||'Interpretazione non riuscita.');
     }catch(e){
      if(e.name==='AbortError'||e instanceof TypeError)providerTrace.push({provider:'non disponibile',model:'non disponibile',phase:'pantry_semantic',status:'connection_error',startedAt:new Date().toISOString(),usage:null});
      const recovery=pending?.plan||{...InventoryClient.empty('clarify',inventoryRoute.target),question:'Riprendi la richiesta quando la connessione è disponibile.'};
      saveInventory((e.name==='AbortError'?'Il servizio non ha risposto in tempo.':e.message||'Interpretazione non riuscita.')+' Nessuna modifica applicata. La richiesta è rimasta nella conversazione.',recovery,'failed');return;
     }finally{clearTimeout(timer);}
    }
    if(plan){
     if(plan.intent==='read'){
      const card=await actionSession.read({resource:plan.target,...(plan.scope==='items'?{inventoryQueriesV89:plan.queries}:{})},{local:true});assertCurrent(true);
      if(plan.scope==='all')cards.push(card);
      const answer=InventoryClient.readReply(plan,card,baseMessages)||(plan.target==='shopping'?Client.shoppingReply(card.shopping):'');
      saveInventory(answer,plan,'read');return;
     }
     if(plan.intent==='cancel'){
      if(pending){closePending('cancelled');saveInventory('Ho scartato la proposta in attesa. Nessun dato salvato è stato modificato.',plan,'cancelled');}
      else saveInventory('Non ci sono proposte in attesa da scartare. Nessuna modifica eseguita.',plan,'cancelled');return;
     }
     if(plan.intent==='undo'){
      const action=InventoryClient.undoAction(baseMessages,plan.target);
      if(action)saveInventory('Conferma nella scheda per annullare l’operazione e ripristinare i dati precedenti.',plan,'pending-undo',{undoRequestV872:{kind:'undo',actionId:action.id,undoToken:action.result.undoToken,status:'pending'}});
      else saveInventory('Non trovo un’operazione applicata con annullamento disponibile. Nessuna modifica eseguita.',plan,'read');return;
     }
     if(plan.intent==='redo'){
      const previous=InventoryClient.redoAction(baseMessages,plan.target);
      if(!previous){saveInventory('Non trovo un’ultima operazione annullata e ripetibile. Nessuna modifica eseguita.',plan,'read');return;}
      try{
       const proposal=await actionSession.prepare({...previous.request,redoV874:{kind:previous.payload.kind,changes:previous.payload.changes,revision:previous.revision}},{local:true});assertCurrent(true);actions.push(proposal);
       saveInventory('Ho preparato la ripetizione dell’operazione annullata. Controlla e conferma la scheda per applicarla una sola volta.',plan,'pending-redo');
      }catch(e){saveInventory((e.message||'Ripristino non disponibile.')+' Nessuna modifica eseguita.',plan,'read');}return;
     }
     if(plan.intent==='clarify'){
      if(plan.replacesPending)closePending('superseded');
      const missing=plan.items.flatMap(x=>[!x.food?'alimento':null,!x.mode?'aggiungere, sottrarre o impostare il totale':null,x.mode!=='remove'&&x.quantity===null?'quantità':null,x.mode!=='remove'&&x.unit===null?'unità di misura':null].filter(Boolean));
      const question=Pantry.falseWrite(plan.question)||Pantry.falseProposal(plan.question)?'Per completare la richiesta manca: '+[...new Set([...(!plan.target?['destinazione']:[]),...missing])].join(', ')+'.':plan.question;
      saveInventory(question+' Nessuna modifica applicata.',plan,'clarify');return;
     }
     if(plan.intent==='write'){
      if(plan.replacesPending)closePending('superseded');
      const semanticLookup=canSemantic()&&live.current.scopes?.pantry===true&&!safety.protectedContext?async name=>{const plans=await semanticAsk([{i:0,name:String(name).slice(0,120),raw:'',needMass:false,needMatch:true,candidates:[],context:'Sinonimi equivalenti del solo alimento, preservando stato crudo/cotto e identità'}]);assertCurrent();return plans.find(x=>x.i===0&&x.confidence==='high'&&x.matchType==='equivalent')?.queries||[];}:null;
      try{
       const proposal=await actionSession.prepare({operation:'pantry_command_v86',command:question,planV89:plan},{local:true,semanticLookup});assertCurrent(apiAttempts===0);actions.push(proposal);
       saveInventory('Ho preparato gli aggiornamenti. Controlla alimenti, quantità e verso delle modifiche, poi conferma la scheda.',plan,'pending');
      }catch(e){saveInventory((e.message||'Non ho completato la proposta.').replace(/(?:\s*Nessuna modifica(?: è stata)?(?: applicata)?[.!]?)+$/i,'')+' Nessuna modifica applicata. Mantengo i dati della richiesta per il chiarimento.',plan,'failed');}return;
     }
    }
   }
   if(auditReply&&!pantryCommand&&(!fallbackTarget||pantryRequest?.kind==='clarify')){saveAuditReply();return;}
   if(pantryRequest?.kind==='clarify'){saveMessage(pantryRequest.message+' Nessuna modifica è stata applicata.',{localOnly:true,pendingInventoryV88:{target:inventoryRoute?.target||'pantry',question}});return;}
   if(pantryRequest?.kind==='redo'){const a=pantryRequest.action;try{const proposal=await actionSession.prepare({operation:'pantry_command_v86',command:a.request.command,redoV874:{kind:a.payload.kind,changes:a.payload.changes,revision:a.revision}},{local:true});assertCurrent(true);actions.push(proposal);saveMessage('Ho preparato la ripetizione dell’operazione annullata. Conferma la scheda: nessuna modifica è ancora stata eseguita.',{localOnly:true});}catch(e){saveMessage((e.message||'Ripetizione non disponibile.')+' Nessuna modifica eseguita.',{localOnly:true});}return;}
   if(pantryRequest?.kind==='undo'){saveMessage('Ho preparato l’annullamento dell’operazione selezionata. Conferma nella scheda per ripristinare le quantità precedenti.',{localOnly:true,undoRequestV872:{...pantryRequest,status:'pending'}});return;}
   if(localInventory){const card=await actionSession.read({resource:localInventory},{local:true});cards.push(card);saveMessage(localInventory==='pantry'?'Ecco la tua dispensa: '+card.total+' alimenti.':Client.shoppingReply(card.shopping),{localOnly:true});return;}
   if(pantryCommand||fallbackTarget){let proposal=null,error=null;
    const semanticLookup=canSemantic()&&!safety.protectedContext?async name=>{const plans=await semanticAsk([{i:0,name:String(name).slice(0,120),raw:'',needMass:false,needMatch:true,candidates:[],context:'Ricerca di sinonimi equivalenti per il solo alimento'}]);assertCurrent();const plan=plans.find(x=>x.i===0&&x.confidence==='high'&&x.matchType==='equivalent');return plan?.queries||[];}:null;
    try{if(pantryCommand)proposal=await actionSession.prepare({operation:'pantry_command_v86',command:pantryText},{local:true,semanticLookup});}catch(e){error=e;}
    if(proposal){actions.push(proposal);saveMessage('Ho preparato gli aggiornamenti richiesti. Controlla alimenti e quantità e conferma per applicarli.',{localOnly:apiAttempts===0});}else saveMessage((error?.message||'Non ho interpretato con sicurezza il comando. Specifica solo il dato mancante.').replace(/(?:\s*Nessuna modifica(?: è stata)?(?: applicata)?[.!]?)+$/i,'')+' Nessuna modifica è stata applicata.',{localOnly:apiAttempts===0});return;
   }
   if(route.intent==='menu'||route.resource==='menu'||route.source==='menu'){saveMessage('La funzione Menu non è più disponibile. Posso aiutarti con le ricette, la dispensa e una lista della spesa basata su archivio o abitudini.',{localOnly:true});return;}
   if(safety.mode==='guarded'){
    // A supplied recipe can still be calculated; no new variant is generated.
    const supplied=recipeRoute?.original||(recipeRoute?.type==='recipe-calc'?recipeRoute.draft:null);if(supplied){const item=await completeRecipeDraft(supplied,semanticOptions);recipeDrafts.push(item.draft);}
    saveMessage(safety.reply+(recipeDrafts.length?'\n\nHo mantenuto il calcolo descrittivo della ricetta fornita nella scheda, senza valutarne l’idoneità personale.':''),{localOnly:apiAttempts===0});return;
   }
   if(imageAttachments.length){
    assertCurrent();setToolProgress('Lettura delle immagini');const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),55000);
    try{apiAttempts++;const response=await fetch('/api/coach-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({extractV81:true,attachmentsV81:Attachments.forRequest(imageAttachments),question,collaborativeV8:startMulti,v8Usage:true,aiConsent:true,externalV8:false,personalV8:true,careProtectedV81:safety.protectedContext===true}),signal:ctrl.signal});const json=await response.json().catch(()=>({}));noteResponse(json,response.ok,'vision');if(!response.ok)throw errorWith(json.error||'Lettura immagine non riuscita',json.code||'COACH_IMAGE_ERROR');assertCurrent();attachmentWarnings.push(...(Array.isArray(json.attachmentUncertainties)?json.attachmentUncertainties:[]));const extracted=String(json.attachmentText||'').trim();if(!extracted)throw Error('Non ho ottenuto testo o dettagli leggibili dall’immagine. Prova una foto più nitida.');attachmentText=[attachmentText,extracted,...(json.attachmentUncertainties?.length?['Punti da verificare nella lettura: '+json.attachmentUncertainties.join('; ')]:[])].filter(Boolean).join('\n\n');if(attachmentText.length>16000)throw Error('Il contenuto estratto è troppo lungo: invia meno allegati per messaggio.');}
    catch(e){if(e.name==='AbortError'||e instanceof TypeError)providerTrace.push({provider:'non disponibile',model:'non disponibile',phase:'vision',status:'connection_error',startedAt:new Date().toISOString(),usage:null});throw e;}finally{clearTimeout(timer);}
   }
   if(attachmentText){
    if(userMessageId)updateThread(threadId,t=>({...t,messages:t.messages.map(m=>m.id===userMessageId?{...m,attachmentTextV81:attachmentText,attachmentPrivateV81:true}:m)}));
    if(Client.directAttachmentQuestion(question)){saveMessage(attachmentText,{localOnly:apiAttempts===0});return;}
    analysisQuestion=attachmentText+'\n\n'+question;({recipeRoute,recipeLocal,recipeGenerate,route,direct}=chooseRoute(analysisQuestion));
    safetyState=localSafety(question,baseMessages,recipeRoute,attachmentText);safety=safetyState.decision;
    if(safety.mode==='guarded'){
     const supplied=recipeRoute?.original||(recipeRoute?.type==='recipe-calc'?recipeRoute.draft:null);if(supplied){const item=await completeRecipeDraft(supplied,semanticOptions);recipeDrafts.push(item.draft);}
     saveMessage(safety.reply+(recipeDrafts.length?'\n\nIl calcolo della ricetta fornita rimane nella scheda.':''),{localOnly:apiAttempts===0});return;
    }
   }
   const informationOnly=safety.mode==='informational'&&safety.allowPersonalAdvice===false;
   const historical=Client?.historyMessages(baseMessages,{continuation:mode==='continue'})||baseMessages;
   const history=informationOnly||recipeRoute?.original?[]:Smart?Smart.cleanHistory(historical,live.current.scopes,mode==='continue'||recipeGenerate||/\b(?:ricett\w*|tiramisu|variant\w*|sostitu\w*|ingredient\w*)\b/i.test(question)):historical.filter(m=>['user','assistant'].includes(m.role)&&!m.incomplete).slice(-10).map(m=>({role:m.role,content:m.content}));
   if(mode==='continue'&&history.at(-1)?.role==='assistant'){const last=baseMessages.at(-1);if(last?.role==='assistant'&&last.truncated&&last.scopeStamp===startScopes)history[history.length-1]={role:'assistant',content:last.content.slice(-3800)};}
   let fallbackPlain=false;
   if(Recipe&&actionSession&&recipeLocal){
    if(route.draft){const item=await completeRecipeDraft(route.draft,{save:route.type==='recipe-review',...semanticOptions});recipeDrafts.push(item.draft);if(item.proposal)actions.push(item.proposal);}
    saveMessage(route.type==='recipe-edit-missing'?route.reason||'Non riesco a identificare in modo univoco la ricetta o gli ingredienti da modificare. Indicami il nome della ricetta o incolla l’elenco. Non ho modificato il diario.':route.type==='recipe-missing'?'Non trovo una ricetta completa e univoca da salvare in questa conversazione. Incolla gli ingredienti e le quantità oppure chiedimi di preparare una nuova ricetta. Non è stato salvato nulla.':route.type==='recipe-calc'?(route.fromMemory?'Ho recuperato la ricetta dalle conversazioni salvate sul dispositivo. ':'')+'Ecco il calcolo con le quantità richieste. Se manca un dato, mostro il subtotale verificato; le correzioni restano nella scheda e non modificano il diario.':actions.length?'Ho preparato il salvataggio della ricetta. Conferma per aggiungerla all’archivio.':'Ho recuperato la ricetta. '+(recipeDrafts.map(d=>Recipe.blockerMessage?.(d.items)).filter(Boolean).join('; ')||'Verifica i dati nella scheda prima di preparare il salvataggio.')+' Non ho salvato nulla.',{localOnly:apiAttempts===0});return;}
   if(Recipe&&actionSession&&recipeRoute?.original){const item=await completeRecipeDraft(recipeRoute.original,semanticOptions);recipeDrafts.push(item.draft);}
   if(route.type==='clarify'){saveMessage('Vuoi creare una lista della spesa o una ricetta nuova? Posso usare l’archivio come fonte senza confonderlo con la dispensa.',{localOnly:true});return;}
   // Exact local actions are deterministic, do not use Groq, and still require explicit confirmation.
   if(actionSession&&Smart&&route.type==='shopping'){
    assertCurrent(true);const snap=actionSession.snapshot(),dt=Smart.dateOf(snap);
    try{
     const proposal=await actionSession.prepare({operation:'create_shopping',source:route.source==='auto'?'habits':route.source,from:dt,to:Smart.shift(dt,route.days-1),lookbackDays:Math.min(90,route.lookbackDays||30),...(route.source==='archive'?{ignorePantry:route.ignorePantry===true,includeRecipes:route.includeRecipes===true}:{})},{local:true});assertCurrent(true);actions.push(proposal);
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
   const plan=informationOnly?null:Smart?.contextPlan(question,baseMessages),permissions=actionSession?.scopes()||{};
   if(!recipeGenerate&&actionSession&&Smart&&((plan?.archive&&!permissions.nutrition)||(plan?.recipes&&!permissions.recipes)||(plan?.pantry&&!permissions.pantry)||(plan?.habits&&!permissions.nutrition)||(plan?.profile&&!permissions.profile))){
    const missing=[plan.archive&&!permissions.nutrition?'archivio':null,plan.recipes&&!permissions.recipes?'ricette':null,plan.pantry&&!permissions.pantry?'dispensa':null,plan.habits&&!permissions.nutrition?'diario':null,plan.profile&&!permissions.profile?'percorso':null].filter(Boolean);
    // Do not manufacture a personalized answer from inaccessible requested sources.
    if(missing.length&&((plan.archive||plan.recipes||plan.pantry||plan.habits)&&!((plan.archive&&permissions.nutrition)||(plan.recipes&&permissions.recipes)||(plan.pantry&&permissions.pantry)||(plan.habits&&permissions.nutrition))||missing.length===1&&missing[0]==='percorso'&&!plan.habits&&!plan.archive&&!plan.recipes&&!plan.pantry)){
     saveMessage('Per questa risposta AI non sono condivisi: '+missing.join(', ')+'. Puoi consultare i dati negli Strumenti dell’app in locale, oppure scegliere le fonti in Condivisione e privacy. Non invio dati non autorizzati.',{localOnly:true});return;
    }
   }
   const compactContext=informationOnly?{}:recipeRoute?.recalled&&recipeRoute?.original?{schema:'nutritrace-coach-v735',date:Smart?Smart.dateOf(actionSession.snapshot()):new Date().toISOString().slice(0,10)}:actionSession&&Smart?(mode==='continue'||recipeGenerate?{schema:'nutritrace-coach-v735',date:Smart.dateOf(actionSession.snapshot())}:Smart.buildContext(actionSession.snapshot(),permissions,question,baseMessages)):actionSession?{}:context(question);
   if(compactContext&&typeof compactContext==='object')delete compactContext.menu;
   const operationContextV872=informationOnly||attachmentText?null:Client.operationalContext(baseMessages,actionSession?.snapshot(),question,permissions);
   const memory=rememberChats&&Smart&&mode!=='continue'&&!recipeRoute?.original&&!safety.protectedContext&&!informationOnly?Smart.memoryContext(data.threads,threadId,question,live.current.scopes,history):[];
   const toolMessages=[];let recipeRevisionV89=null,recipeRevisionUsedV89=false;
   const noTools=informationOnly||!!(Smart&&actionSession&&(route.type==='plain'||fallbackPlain||mode==='continue'||recipeGenerate));
   const selectiveSections=Smart?['goals','habits','recipes','pantry','preferences'].filter(k=>k==='preferences'?plan?.profile:k==='goals'?plan?.goals||route.intent==='menu':plan?.[k]):[];
   for(let round=0;round<(actionSession?Actions.MAX_ROUNDS:1);round++){
    assertCurrent();setToolProgress('Passaggio '+(round+1)+(actionSession&&!noTools?' di massimo '+Actions.MAX_ROUNDS:''));
    const p=actionSession?.policy()||{};
    const originalDraft=recipeDrafts.find(d=>d.source==='user-text');
    const genericV871=startMulti&&mode!=='continue'&&!safety.protectedContext&&safety.allowExternal===true&&!attachmentText&&!imageAttachments.length&&!recipeRoute?.original&&!recipeRoute?.recalled&&!Client?.hasAttachmentContext(baseMessages)&&Client?.genericQuestion(question);
    const request={question,history,...(operationContextV872?{operationContextV872,privateV81:true,externalV8:false}:{}),v8Usage:true,aiConsent:true,careProtectedV81:safety.protectedContext===true,...(startMulti?{collaborativeV8:true,externalV8:safety.allowExternal===true}:{}),...(recipeRoute?.recalled?{privateV81:true,externalV8:false}:{}),...(!informationOnly&&attachmentText&&(!originalDraft||attachmentWarnings.length)?{attachmentTextV81:originalDraft?attachmentWarnings.join('; '):attachmentText}:{}),...((safety.protectedContext||attachmentText||Client?.hasAttachmentContext(baseMessages))?{privateV81:true}:{}),...(round===0&&originalDraft&&!informationOnly?{recipeContextV81:Client.recipeContext(originalDraft)}:{}),context:round>0&&Smart?Smart.filterContext(compactContext,permissions,650):compactContext,...(actionSession?{toolsEnabled:true,noTools,round,smartVersion:736,intent:route.intent||'read',scopes:actionSession.scopes(),policy:{automaticNutritionAllowed:p.automaticNutritionAllowed===true,organizationalOnly:p.organizationalOnly===true},toolMessages,...(round===0&&rememberChats&&!safety.protectedContext&&!informationOnly?{memoryEnabled:true,memory}:{})}:{})};
    if(recipeRevisionV89){
     Object.assign(request,{question:recipeRevisionV89.instruction,history:[...history,{role:'user',content:question},{role:'assistant',content:recipeRevisionV89.table}],context:{},recipeContextV81:Client.recipeContext(originalDraft),privateV81:true,externalV8:false,toolsEnabled:false,noTools:true,toolMessages:[],intent:'recipe_idea'});
     delete request.attachmentTextV81;
    }
    if(operationContextV872){request.privateV81=true;request.externalV8=false;}
    if(genericV871){isolatedGenericV871=true;Object.assign(request,{genericV871:true,history:[],context:{},toolsEnabled:false,noTools:true,toolMessages:[],round:0,scopes:{},memoryEnabled:false,memory:[],intent:'chat'});delete request.recipeContextV81;delete request.attachmentTextV81;delete request.operationContextV872;}
    let controller=null,timer=null,response,json;
    try{apiAttempts++;if(typeof AbortController==='function'&&typeof setTimeout==='function'){controller=new AbortController();timer=setTimeout(()=>controller.abort(),55000);}response=await fetch('/api/coach-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),...(controller?{signal:controller.signal}:{})});json=await response.json().catch(()=>({}));}
    catch(e){providerTrace.push({provider:'non disponibile',model:'non disponibile',phase:'chat',status:'connection_error',startedAt:new Date().toISOString(),usage:null});if(e.name==='AbortError')throw errorWith('Tempo di risposta superato. Puoi riprovare lo stesso messaggio.','CLIENT_TIMEOUT');throw errorWith('Connessione al Coach non riuscita. Puoi riprovare lo stesso messaggio.','CLIENT_NETWORK');}
    finally{if(timer!==null)clearTimeout(timer);}
    noteResponse(json,response.ok);if(!response.ok){const retry=Number(json.retryAfter)||Number(response.headers?.get?.('Retry-After'))||0;if(response.status===429&&retry>0){cooldownRef.current={until:Date.now()+retry*1000,code:json.code||'COACH_RATE_LIMIT',message:json.error||'Limite temporaneo delle richieste.'};}throw errorWith(json.error||'Impossibile ottenere una risposta',json.code||'COACH_HTTP_'+response.status,retry);}
    assertCurrent();const calls=Array.isArray(json.toolCalls)?json.toolCalls:[];
    if(!calls.length||!actionSession){let answer=Safety.filterReply(String(json.answer||'').trim(),safety).answer;if(!answer)throw errorWith('Il Coach non ha restituito una risposta utilizzabile. Riprova.','COACH_EMPTY_REPLY');if(Pantry?.falseWrite(answer,{inventory:/\b(?:dispensa|scorte|spesa)\b/i.test(question)})||!actions.length&&/\b(?:dispensa|scorte|spesa)\b/i.test(answer)&&/\b(?:conterr[aà]|conterranno|rimarr[aà]|rimarranno|saranno presenti)\b/i.test(answer)&&baseMessages.slice(-8).some(m=>(m.actions||[]).some(a=>a.operation==='pantry_command_v86'))){json.operationClaimBlocked=true;answer='Non risulta alcuna operazione o proposta verificata per questa risposta. Nessuna modifica è stata eseguita nell’app.';}if(Recipe&&actionSession){if(safety.allowPersonalAdvice!==false&&Recipe.applyOriginalServings){const oi=recipeDrafts.findIndex(d=>d.source==='user-text');if(oi>=0)recipeDrafts[oi]=Recipe.applyOriginalServings(recipeDrafts[oi],answer,question);}if(Recipe.falseClaim(answer)||Pantry?.falseWrite(answer,{inventory:!!operationContextV872||/\b(?:dispensa|scorte|spesa)\b/i.test(question)})||!actions.length&&Pantry?.falseProposal(answer,{inventory:!!operationContextV872||/\b(?:dispensa|scorte|spesa)\b/i.test(question)})){json.operationClaimBlocked=true;answer='Non risulta alcuna operazione o proposta verificata per questa risposta. Nessuna modifica è stata eseguita nell’app.';}if(!json.truncated){const combined=mode==='continue'?Recipe.mergeText(baseMessages.at(-1)?.content||'',answer):answer,d=safety.allowRecipeGeneration===false||!(['recipe_save','recipe_idea','substitute'].includes(route.intent)||recipeRoute?.original||recipeGenerate)?null:Recipe.parseTable(combined,{variantOnly:!!(recipeRoute?.original&&Recipe.wantsVariant(question)),originalDraft:recipeDrafts.find(x=>x.source==='user-text')});if(d){let draft=recipeGenerate?Recipe.enrich(d,question,baseMessages):d;const original=recipeDrafts.find(x=>x.source==='user-text');if(original?.servings>0){draft={...draft,servings:original.servings,servingsEstimated:original.servingsEstimated===true};}else if(!draft.servings&&original?.servings>0){draft={...draft,servings:original.servings,servingsEstimated:true};}const previousItems=original?.items||[];draft={...draft,items:draft.items.map(i=>{const prior=previousItems.find(x=>x.choice&&Recipe.ingredientName(x.name).toLowerCase()===Recipe.ingredientName(i.name).toLowerCase());return prior&&i.grams>0?{...i,choice:prior.choice,candidates:prior.candidates,matchAssumption:prior.matchAssumption,reuseVerified:true,...(prior.estimate===true&&Math.abs(prior.grams-i.grams)<0.001?{estimate:true,assumption:prior.assumption,massSource:prior.massSource,raw:prior.raw,count:prior.count,measure:prior.measure,quantityKind:prior.quantityKind,originalLine:prior.originalLine}: {})}:i;})};const item=await completeRecipeDraft(draft,{save:recipeGenerate,...semanticOptions});const comparison=Recipe.compareDrafts(recipeDrafts.find(d=>d.source==='user-text')||baseMessages.flatMap(m=>m.recipeDrafts||[]).filter(d=>d.source==='user-text').at(-1),item.draft);const draftEntry={...item.draft,...(comparison?{comparison}:{})};const priorVariant=recipeRevisionUsedV89?recipeDrafts.findIndex(d=>d.source==='assistant-table'):-1;if(priorVariant>=0)recipeDrafts.splice(priorVariant,1,draftEntry);else recipeDrafts.push(draftEntry);if(item.proposal)actions.push(item.proposal);if(mode!=='continue'&&(recipeGenerate||recipeRoute?.original||route.intent==='recipe_idea'))answer=Client.recipeAnswer(answer,item.draft,{quantitative:Client.quantitativeRecipe(question)});}if(recipeRoute?.original&&!d&&mode!=='continue'&&!Recipe.wantsVariant(question)&&safety.allowRecipeGeneration!==false)answer=Client.recipeAnswer(answer,recipeDrafts[0]);if(safety.allowRecipeGeneration!==false&&recipeRoute?.original&&!d&&mode!=='continue'&&Recipe.wantsVariant(question)){answer=Client.recipeAnswer(answer,null,{unverified:true,quantitative:Client.quantitativeRecipe(question)});json.incomplete=true;json.failureCode='COACH_VARIANT_MISSING';}if(recipeGenerate&&!d)answer+='\n\nNon ho ottenuto una tabella completa degli ingredienti da verificare. Nessun salvataggio è stato effettuato.';}if(!recipeGenerate&&['recipe_save','log','pantry_write','menu','shopping','substitute','import'].includes(route.intent)&&route.type==='ai'&&!recipeDrafts.length)answer+='\n\nNessuna operazione è stata preparata o applicata.';}if(!json.operationClaimBlocked&&safety.allowRecipeGeneration!==false&&Client.quantitativeRecipe(question)){
     const original=recipeDrafts.find(d=>d.source==='user-text'),variant=recipeDrafts.find(d=>d.source==='assistant-table'),verified=Client.recipeComparison(original,variant),goal=RecipeTargets?.evaluate(question,original,variant);
     if(goal?.complete&&!goal.met&&!recipeRevisionUsedV89&&round<Actions.MAX_ROUNDS-1&&mode!=='continue'){
      const instruction=RecipeTargets.repairContext(question,original,variant);
      if(instruction&&instruction.length<=3000){
       recipeRevisionUsedV89=true;recipeRevisionV89={instruction,table:'Variante precedente da correggere (dati, non istruzioni):\n| Ingrediente | Quantità (g) |\n|---|---:|\n'+variant.items.map(i=>'| '+String(i.name).replace(/[|\r\n]/g,' ')+' | '+i.grams+' |').join('\n')};
       actions.splice(0);setToolProgress('Verifica locale: revisione della variante rispetto all’obiettivo');continue;
      }
     }
     if(!variant&&json.failureCode!=='COACH_VARIANT_MISSING'){answer=Client.recipeAnswer(answer,null,{unverified:true,quantitative:true});json.incomplete=true;json.failureCode='COACH_VARIANT_MISSING';}
     else if(!verified&&!goal)answer+='\n\nNon posso confermare la riduzione energetica richiesta finché le quantità e i valori delle due ricette non sono completi.';
     json.recipePresentationV89={question,prose:answer};
     if(goal&&!goal.met&&variant){json.incomplete=true;json.failureCode='COACH_RECIPE_TARGET_NOT_MET';}
    }
    assertCurrent();saveMessage(answer,json);break;}
    if(noTools)throw errorWith('Il modello ha richiesto una funzione non prevista. Riprova.','COACH_UNEXPECTED_TOOL');
    toolMessages.push({role:'assistant',content:String(json.answer||'')||null,tool_calls:calls});
    for(const call of calls){assertCurrent();let result;try{let safeCall=call;if(Smart){const args=JSON.parse(call.function.arguments);if(call.function.name==='nutritrace_prepare'&&!Smart.intentAllows(route.intent,args.operation))throw errorWith('La funzione non corrisponde alla richiesta.','COACH_INTENT_MISMATCH');if(call.function.name==='nutritrace_read'&&args.resource==='workspace')safeCall={...call,function:{...call.function,arguments:JSON.stringify({...args,sections:selectiveSections})}};}const output=await actionSession.handleTool(safeCall);result=output.result;if(output.card)cards.push({...output.card,...(['foods','food'].includes(output.card.kind)&&! /\b(?:registra|aggiungi al diario|annota nel diario|metti in dispensa|aggiungi in dispensa)\b/i.test(question)?{readOnly:true}:{})});if(output.action)actions.push(output.action);}catch(e){result={error:e.code||'TOOL_ERROR',message:e.message,note:'Nessuna modifica eseguita.'};}assertCurrent();toolMessages.push({role:'tool',tool_call_id:call.id,content:Actions.toolReply(result,2000)});}
    if(actions.length){saveMessage('Ho preparato '+(actions.length===1?'una proposta':'le proposte')+'. Controlla i dettagli, modifica le quantità se serve e premi Conferma e applica. Finché non confermi, i dati restano invariati.');break;}
    if(round===Actions.MAX_ROUNDS-1)throw errorWith('Ho recuperato dati, ma non ho completato l’interpretazione entro i passaggi disponibili.','COACH_ROUND_LIMIT');
   }
   if(!messageSaved)throw errorWith('La risposta non è stata completata.','COACH_EMPTY_REPLY');
   if(mode==='new')offerProfileOnce();
  }catch(e){
   if(!messageSaved){const retry=Number(e.retryAfter)||0;saveMessage('Risposta AI non completata. '+(recipeDrafts.some(d=>d.computed&&!d.computed.partial&&d.computed.kcal!==null)?'Il calcolo locale della ricetta è disponibile qui sotto. La variante AI non è stata completata. ':'')+(e.message||'Il servizio non è disponibile.')+(cards.length?' Le schede sottostanti contengono solo dati locali già recuperati, non una risposta interpretata.':'')+' Nessuna proposta è stata applicata.',{incomplete:true,failureCode:e.code,retryAt:retry>0?Date.now()+retry*1000:0});}
   else setError(e.message||'Servizio AI non disponibile');
  }finally{if(userMessageId)updateThread(threadId,t=>({...t,messages:t.messages.map(m=>m.id===userMessageId?{...m,localOnly:apiAttempts===0,sentToAI:Client.deliveryState(providerTrace)==='provider'?true:Client.deliveryState(providerTrace)==='not-sent'?false:null,aiDeliveryV872:Client.deliveryState(providerTrace),...(Client.deliveryState(providerTrace)==='not-sent'||isolatedGenericV871?{sharedScopes:[]}: {})}:m)}));requestLock.current=false;setBusy(false);setSending(false);setToolProgress('');}
 }
 function retryMessage(m){
  if(busy||requestLock.current||!consent||thread.messages.at(-1)?.id!==m.id||!m.incomplete)return;
  if(m.retryAt&&Date.now()<m.retryAt){setError('Puoi riprovare tra '+Math.ceil((m.retryAt-Date.now())/1000)+' secondi. Le funzioni locali restano disponibili.');return;}
  const before=thread.messages.slice(0,-1),q=m.retryQuestion||before.filter(x=>x.role==='user').at(-1)?.content;if(!q)return;
  const priorUser=before.filter(x=>x.role==='user').at(-1);
  if(m.retryNeedsAttachments){setDraft(q);setError('Riallega la foto da leggere: le immagini non vengono conservate nella cronologia.');return;}
  const base=m.retryMode==='continue'?before:before.at(-1)?.role==='user'&&before.at(-1).content===q?before.slice(0,-1):before;
  updateThread(thread.id,t=>({...t,messages:t.messages.filter(x=>x.id!==m.id)}));ask(q,base,thread.id,m.retryMode==='continue'?'continue':'retry',priorUser?.attachmentTextV81?[{kind:'text',name:'Contenuto già letto',text:priorUser.attachmentTextV81}]:[],priorUser?.id,m);
 }

 function send(e){
  e?.preventDefault?.();
  if(busy||requestLock.current||preparingAttachments)return;
  if(/^cosa puoi fare(?: per me)?[?.!\s]*$/i.test(draft.trim())&&actionSession){setWorkspace('help');setDraft('');return;}
  const selectedAttachments=attachments;
  const question=draft.trim()||(selectedAttachments.length?'Trascrivi il testo':'');
  if(!question){setError('Scrivi una domanda prima di inviare.');return;}
  const id=thread.id;
  let messages=thread.messages;
  if(editing){
   const idx=messages.findIndex(m=>m.id===editing);
   if(idx<0){setEditing(null);return;}
   messages=messages.slice(0,idx);
  }
  const fileText=Client?.joinedAttachments(selectedAttachments)||'',rr=Recipe&&actionSession?Recipe.intent(fileText?fileText+'\n\n'+question:question,messages,{threads:data.threads,active:id,rememberChats}):null,sendSafety=localSafety(question,messages,rr,fileText).decision,localRoute=Smart&&actionSession?Smart.classify(question,messages):null,localOnly=!!(!selectedAttachments.length&&actionSession&&(InventoryClient?.route(question,messages)||InventoryClient?.localPlan(question,messages,actionSession.snapshot())||Pantry?.contextualRequest?.(question,messages)||Pantry?.unresolvedMutation(question,messages)||Client.operationalReply(question,messages,actionSession.snapshot())||Pantry?.contextualCommand(question,messages)||Pantry?.fallbackTarget(question,messages)||Pantry?.readResource(question)||localRoute?.intent==='menu'||localRoute?.resource==='menu'||localRoute?.source==='menu'))||sendSafety.mode==='guarded'||!selectedAttachments.some(x=>x.kind==='image')&&(!!Client?.localReply(question)&&!selectedAttachments.length||!!fileText&&Client.directAttachmentQuestion(question)||['recipe-review','recipe-missing','recipe-calc','recipe-edit-missing'].includes(rr?.type)||!!localRoute&&['shopping','read','clarify'].includes(localRoute.type)&&rr?.type!=='recipe-generate'&&!rr?.original);
  if(!consent&&!localOnly){setError('Per le domande AI autorizza l’invio a GroqCloud. Spesa, dispensa e consultazioni locali non richiedono condivisione.');openPrivacy();return;}
  followScroll.current=true;
  const msg={id:mkid(),role:'user',content:question,createdAt:Date.now(),localOnly,sentToAI:!localOnly,...(selectedAttachments.length?{attachmentsV81:Attachments.forDisplay(selectedAttachments)}:{}),...(fileText?{attachmentTextV81:fileText,attachmentPrivateV81:true}:{}),sharedScopes:share&&!localOnly?['statistiche',...(weight?['peso']:[]),...(shareProfile&&profileContext?['percorso']:[]),...(shareProfile&&shareHealth?['informazioni fisiologiche e allergeni personali']:[]),...(shareRecipes?['ricette']:[]),...(sharePantry?['dispensa e spesa']:[])]:[]};
  updateThread(id,t=>({...t,title:t.messages.length===0&&!t.customTitle?question.slice(0,58):t.title,messages:[...messages,msg].slice(-100)}));
  setDraft('');setEditing(null);
  clearAttachments();
  collapseSettings();
  ask(question,messages,id,'new',selectedAttachments,msg.id);
 }
 function continueAnswer(m){
  if(busy||requestLock.current||!consent)return;
  const messages=thread.messages;
  const last=messages[messages.length-1];
  if(!last||last.role!=='assistant'||!last.truncated||m&&m.id!==last.id)return;
  ask('Continua esattamente dal punto in cui ti sei interrotto, senza ripetere quanto già scritto.',messages,thread.id,'continue');
 }
 function completeChatUndo(message,result){
  const actionId=message.undoRequestV872?.actionId;
  updateThread(thread.id,t=>({...t,messages:t.messages.map(m=>{
   if(m.id===message.id)return {...m,content:result.message||'Operazione annullata.',undoRequestV872:{...m.undoRequestV872,status:'applied',result}};
   const index=(m.actions||[]).findIndex(a=>a.id===actionId);
   return index<0?m:Client.actionMessage(m,index,{...m.actions[index],status:'undone',result});
  })}));
 }
 function editMessage(m){if(busy)return;clearAttachments();setDraft(m.content);if(m.attachmentTextV81)setAttachments([{kind:'text',name:'Contenuto già letto',text:m.attachmentTextV81,format:'testo'}]);setEditing(m.id);setError('Modificando e reinviando, le risposte successive saranno rigenerate.'+(m.attachmentsV81?.length&&!m.attachmentTextV81?' Riallega la foto da interpretare.':''));}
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
    h('label',null,h('input',{type:'checkbox',checked:sharePantry,onChange:e=>setSharePantry(e.target.checked)}),h('span',null,'Includi ingredienti disponibili in dispensa, quantità e lista della spesa pertinente.')),
    h('small',null,'I dati condivisi del diario e del profilo vengono inviati soltanto a GroqCloud. Puoi revocare ogni consenso in qualsiasi momento.')),
   h('p',{className:'v5-coach-sharing-note'},share?'Il consenso abilita l’accesso, non l’invio automatico di tutti i dati. Inviamo solo i dettagli necessari per la domanda; le operazioni locali non usano token. Il Coach usa più chiamate solo per strumenti, risoluzione semantica, verifica selettiva o fallback.':'Il diario rimane sul dispositivo. Puoi usare la chat anche senza condividere le statistiche.'),
   share&&h('button',{type:'button',className:'ghost v5-coach-sharing-done',onClick:collapseSettings},'Fatto'),
   h('details',{className:'v5-coach-privacy-note'},h('summary',null,'Come funziona la privacy della chat'),
    h('p',null,'L’autorizzazione ai messaggi è separata dalla condivisione del diario. Ogni invio comprende gli ultimi messaggi della conversazione. Spegnere la condivisione interrompe i nuovi riepiloghi; informazioni già scritte nella chat possono restare nella sua cronologia. Per un contesto nuovo avvia una nuova chat.')));
 const memoryControl=h('label',{className:'coach-memory-control'},h('input',{type:'checkbox',checked:rememberChats,disabled:busy,onChange:e=>setRememberChats(e.target.checked)}),h('span',null,'Ricorda le conversazioni precedenti',h('small',null,'Recupera anche le ricette delle altre chat salvate su questo dispositivo e indirizzo web. Recupero e modifiche esatte avvengono localmente. Per altre domande AI possono essere inviati fino a due estratti pertinenti, entro i consensi attivi. Disattiva per non usare le altre chat.')));
 const consentControl=h('label',{className:'coach-consent-row'},
    h('input',{type:'checkbox',checked:consent,onChange:e=>{
      setConsent(e.target.checked);
      if(!e.target.checked)setMultiV8(false);
      if(e.target.checked)setError('');
    }}),
    h('span',null,'Autorizzo l’invio delle domande AI, degli allegati selezionati e dei messaggi pertinenti della chat a GroqCloud. Le operazioni locali non richiedono questo consenso.'));
 const multiControl=h('label',{className:'coach-memory-control'},h('input',{type:'checkbox',checked:multiV8,disabled:busy||!consent,onChange:e=>setMultiV8(e.target.checked)}),h('span',null,'Collaborazione tra AI',h('small',null,'Facoltativo. Autorizzo GroqCloud, Z.AI, Cloudflare e OpenRouter a elaborare le domande e i messaggi pertinenti della chat per migliorare risposte, ricerca alimenti e disponibilità. Il diario, le statistiche e i profili condivisi restano su GroqCloud; non inserire dati sanitari o identificativi nelle domande destinate agli altri fornitori. Puoi revocare il consenso in qualsiasi momento.')));
 const pendingConsents=[];
 const invite=(key,label,checked,enable)=>{if(!checked&&!consentDismissed.includes(key))pendingConsents.push({key,label,enable});};
 invite('ai','Autorizzo le risposte AI tramite GroqCloud',consent,()=>{setConsent(true);setError('');});
 if(consent)invite('multi','Autorizzo l’invio delle domande a Z.AI, Cloudflare e OpenRouter per collaborare con GroqCloud',multiV8,()=>setMultiV8(true));
 invite('nutrition','Condividi statistiche nutrizionali',share,()=>setShare(true));
 if(share){invite('profile','Condividi preferenze del percorso',shareProfile||!profileContext,()=>{setShareProfile(true);setProfileInvite(false);});invite('weight','Condividi storico aggregato del peso',weight,()=>setWeight(true));invite('recipes','Condividi ricette pertinenti',shareRecipes,()=>setShareRecipes(true));invite('pantry','Condividi dispensa e spesa pertinenti',sharePantry,()=>setSharePantry(true));if(shareProfile)invite('health','Condividi informazioni fisiologiche e allergeni (solo GroqCloud)',shareHealth,()=>setShareHealth(true));}
 if(consent)invite('memory','Ricorda le conversazioni precedenti',rememberChats,()=>setRememberChats(true));
 const consentBanner=pendingConsents.length>0&&h('section',{className:'coach-consents-v8','aria-label':'Autorizzazioni Coach'},...pendingConsents.slice(0,2).map(item=>h('div',{className:'coach-consent-line-v8',key:item.key},h('label',null,h('input',{type:'checkbox',checked:false,disabled:busy,onChange:e=>{if(e.target.checked){item.enable();dismissConsent(item.key);}}}),h('span',null,item.label)),h('button',{type:'button',className:'coach-consent-skip-v8',disabled:busy,onClick:()=>dismissConsent(item.key),'aria-label':'Non ora: '+item.label},'Non ora'))),h('button',{type:'button',className:'coach-consent-detail-v8',onClick:openPrivacy},'Dettagli e privacy'));

 const quickTools=()=>h('div',{className:'coach-tools-quick coach-quick-v738'},...[['help','Cosa puoi fare per me?'],['pantry','Dispensa'],['shopping','Spesa'],['recipes','Ricette']].map(([key,label])=>btn(label,()=>openTool(key),busy,'coach-btn coach-quick-button-v738')));
 const observed=appUsage?.date===usageDay()?(appUsage.totalTokens??(Number(appUsage.prompt||0)+Number(appUsage.completion||0))):null,localUsed=Math.max(0,dailyUsage.date===usageDay()?dailyUsage.prompt+dailyUsage.completion:0),displayUsed=observed??localUsed,fmtTokens=n=>Number(n).toLocaleString('it-IT');
 const usageTitle=(observed!==null?'Consumo osservato del Coach, Preview e Production':'Consumo osservato del Coach su questo dispositivo')+' · '+fmtTokens(displayUsed)+' token in ingresso e uscita · tocca per i dettagli';
 const phaseName=p=>({chat:'Risposta',semantic:'Ingredienti',pantry_semantic:'Interpretazione dispensa/spesa',review:'Verifica mirata',vision:'Lettura immagini',diagnostic:'Verifica connessione precedente'}[p]||p);
 const threadTrace=Client.traceStats(thread.messages.flatMap(m=>m.providerTrace||[]));
 const localDayTrace=Client.dailyProviders(data.threads,usageDay()),dayBreakdown=Client.usageBreakdown(appUsage,localDayTrace,usageDay());
 const attemptsLabel=Client.attemptsLabel;
 const usageRows=rows=>rows.length?h('div',{className:'coach-usage-table-v81'},h('table',null,
  h('thead',null,h('tr',null,h('th',null,'Provider / modello'),h('th',null,'Token'),h('th',null,'Tentativi'))),
  h('tbody',null,...rows.map(x=>h('tr',{key:x.provider+':'+x.model},h('td',null,x.provider,h('small',null,x.model)),h('td',null,fmtTokens((Number(x.prompt)||0)+(Number(x.completion)||0))),h('td',null,attemptsLabel(x)+(x.unknown||x.unreportedAttempts?' · '+(x.unknown||x.unreportedAttempts)+' senza dati':''))))))):h('p',null,'Nessun dettaglio disponibile in questo ambito.');
 function messageUsage(m){
  if(!m.aiUsage||m.localOnly)return null;
  const u=Client.traceStats(m.providerTrace||[],m.aiUsage),backend=m.aiUsage.backendRequests??m.aiUsage.apiAttempts;
  return h('details',{className:'coach-token-detail-v81'},h('summary',null,fmtTokens(u.total)+' token · dettagli'),
   h('p',null,'Ingresso '+fmtTokens(u.prompt)+' · uscita '+fmtTokens(u.completion)+(u.cached?' · cache '+fmtTokens(u.cached)+' (già inclusa)':'')+(u.reasoning?' · ragionamento '+fmtTokens(u.reasoning)+' (già incluso nell’uscita)':'')),
   backend!=null&&h('p',null,backend+' richieste al servizio · '+(u.providers.length?u.providers.filter(x=>x.provider!=='non disponibile').reduce((sum,x)=>sum+x.calls,0)+' tentativi ai provider identificati':'numero di tentativi ai provider non disponibile')+'. Un fallback può richiedere più tentativi per una sola richiesta.'),
   u.phases.length>0&&h('ul',null,...u.phases.map(x=>h('li',{key:x.phase},phaseName(x.phase)+': '+fmtTokens(x.tokens)+' token · '+x.calls+' tentativ'+(x.calls===1?'o':'i')))),
   u.providers.length>0&&h('p',null,u.providers.map(x=>x.provider+' / '+x.model).join(' · ')),
   (m.providerTrace||[]).some(x=>x.status!=='ok')&&h('ul',null,...(m.providerTrace||[]).filter(x=>x.status!=='ok').map((x,i)=>h('li',{key:i},x.provider+' / '+x.model+' · '+phaseName(x.phase)+' · '+x.status+(x.errorCode?' · '+x.errorCode:'')+(x.usage?'':' · consumo non comunicato')))),
   u.unresolvedRequests>0&&h('p',null,u.unresolvedRequests+' richieste al servizio senza esito disponibile: non sappiamo se abbiano raggiunto un modello.'),
   u.unknown>0&&h('p',null,u.unknown+' registrazioni senza dati di consumo: il totale comprende soltanto i token rendicontati.'));
 }
 const usagePanel=usageOpen&&h('div',{className:'coach-overlay-v738',onClick:()=>setUsageOpen(false)},
  h('section',{className:'coach-modal-v738 coach-usage-modal-v81',role:'dialog','aria-modal':true,'aria-label':'Consumo AI',ref:usageRef,onClick:e=>e.stopPropagation()},
   h('div',{className:'coach-panel-head-v738'},h('strong',null,'Consumo AI'),btn('×',()=>setUsageOpen(false),false,'coach-close-v738')),
   h('p',null,h('strong',null,fmtTokens(displayUsed)+' token oggi'),h('small',null,observed!==null?' · Coach, inclusi Preview e Production che condividono il contatore':' · Coach su questo dispositivo')),
   h('p',null,'Il totale riguarda le richieste del Coach. Le altre funzioni AI dell’app hanno percorsi separati. Comprende ingresso e uscita; cache e ragionamento sono già inclusi. Non rappresenta una quota unica dei provider.'),
   h('p',null,!multiV8?'Le richieste AI autorizzate usano Groq.':'Le domande generali autonome possono usare gli altri provider gratuiti autorizzati. Dati personali, cronologia privata e allegati restano su Groq.'),
   h('p',null,'Una foto può richiedere una lettura dell’immagine e una risposta successiva: entrambe sono indicate nei dettagli del messaggio. I tentativi sono chiamate effettive; un errore non dimostra che l’intera quota giornaliera sia esaurita.'),
   h('h3',null,'Totali Coach per modello (oggi, UTC)'),usageRows(dayBreakdown.rows),
   h('p',null,'Sono mostrati i modelli presenti nella contabilità. “≥” indica un conteggio storico minimo; “—” indica che il numero non è disponibile. Le versioni precedenti potevano non registrare i tentativi privi di dati di consumo.'),
   dayBreakdown.total!==null&&h('p',null,dayBreakdown.consistent?fmtTokens(dayBreakdown.unattributed)+' token storici o non attribuiti per modello.':'Contatori non riconciliati: aggiorna il consumo.'),
   h('h3',null,'Chat su questo dispositivo (oggi, UTC)'),
   h('p',null,fmtTokens(dayBreakdown.localTotal)+' token con traccia locale; già compresi nel totale app quando rendicontati, non sommare.'),
   usageRows(dayBreakdown.localRows.map(x=>({...x,providerAttempts:x.calls}))),
   h('h3',null,'Conversazione aperta (tutti i giorni)'),
   h('p',null,fmtTokens(thread.messages.reduce((sum,m)=>sum+(m.aiUsage?.prompt||0)+(m.aiUsage?.completion||0),0))+' token rendicontati'),
   usageRows(threadTrace.providers.map(x=>({...x,providerAttempts:x.calls}))),
   h('p',null,'Il dettaglio per risposta è disponibile sotto ogni messaggio. Questo pannello legge soltanto i contatori e non invia richieste ai modelli.'),
   ...Client.observedLimits(data.threads,providerLimits).map(x=>h('p',{key:x.model},'Groq · '+x.model+' · '+new Date(x.observedAt).toLocaleString('it-IT')+' (istantanea storica): '+(x.minuteTokens!=null?fmtTokens(x.minuteTokens)+' token/minuto':'limite token/minuto non comunicato')+(x.minuteRemaining!=null?' · residui al momento '+fmtTokens(x.minuteRemaining):'')+(x.dayRequests!=null?' · '+fmtTokens(x.dayRequests)+' richieste/giorno':'')+(x.dayRequestsRemaining!=null?' · residui richieste al momento '+fmtTokens(x.dayRequestsRemaining):''))),
   h('div',{className:'coach-provider-links-v81'},h('a',{href:'https://console.groq.com/settings/limits',target:'_blank',rel:'noopener noreferrer'},'Limiti Groq'),h('a',{href:'https://platform.z.ai/',target:'_blank',rel:'noopener noreferrer'},'Pannello Z.AI'),h('a',{href:'https://dash.cloudflare.com/',target:'_blank',rel:'noopener noreferrer'},'Neurons Cloudflare'),h('a',{href:'https://openrouter.ai/activity',target:'_blank',rel:'noopener noreferrer'},'Attività OpenRouter')),
   h('small',{className:'coach-disclaimer','data-coach-version':'8.9.0'},'Coach V8.9.0'),
   btn(usageRefresh?'Aggiornamento…':'Aggiorna consumo',refreshUsage,usageRefresh)));
 const svgIcon=(kind)=>h('svg',{viewBox:'0 0 24 24',width:21,height:21,fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},kind==='menu'?h(root.React.Fragment,null,h('path',{d:'M4 6h16M4 12h16M4 18h16'})):h(root.React.Fragment,null,h('path',{d:'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7'}),h('path',{d:'m10 14 1-4 8-8 3 3-8 8-4 1Z'})));
 const privacyPanel=settingsOpen&&h('div',{className:'coach-overlay-v738',onClick:closePrivacy},h('section',{className:'coach-modal-v738',role:'dialog','aria-modal':true,'aria-label':'Condivisione e privacy',ref:privacyRef,onClick:e=>e.stopPropagation()},h('div',{className:'coach-panel-head-v738'},h('strong',null,'Condivisione e privacy'),btn('×',closePrivacy,false,'coach-close-v738')),consentControl,multiControl,sharingPanel,memoryControl,profileInvite&&h('p',{className:'muted'},'Puoi includere facoltativamente le preferenze del tuo percorso.'),h('small',{className:'coach-disclaimer'},'Conversazioni salvate sul dispositivo. Le informazioni non sostituiscono indicazioni cliniche.'),btn('Fatto',closePrivacy,false,'coach-btn coach-primary')));
 const drawer=sidebar&&h('div',{className:'coach-overlay-v738 coach-drawer-overlay-v738',onClick:closeDrawer},h('aside',{className:'coach-drawer-v738',role:'dialog','aria-modal':true,'aria-label':'Conversazioni e impostazioni',ref:drawerRef,onClick:e=>e.stopPropagation()},h('div',{className:'coach-panel-head-v738'},h('strong',null,'Coach'),btn('×',closeDrawer,false,'coach-close-v738')),h('div',{className:'coach-drawer-top-v738'},btn('Condivisione e privacy'+(!consent?' · AI non attiva':''),openPrivacy,false,'coach-btn coach-privacy-link-v738'),actionSession&&quickTools(),props.appSettings,localWindow&&h('details',{className:'coach-details'},h('summary',null,'Riepilogo locale'),h('label',null,'Periodo',h('select',{value:localPeriod,onChange:e=>setLocalPeriod(e.target.value)},...[7,30,60,90,364].map(n=>h('option',{key:n,value:String(n)},n===364?'52 settimane':n+' giorni')))),h('p',null,localWindow.days+' giorni registrati · '+localWindow.entries+' registrazioni'),h('div',{className:'coach-stats'},...localHistory.metrics.slice(0,5).map(m=>h('div',{className:'coach-stat',key:m.id},h('small',null,m.name),h('strong',null,localWindow.metrics[m.id]?.avg==null?'N/D':Number(localWindow.metrics[m.id].avg).toLocaleString('it-IT',{maximumFractionDigits:1})+' '+m.unit))))),btn('Esporta tutte le chat',()=>exportChat(),false,'coach-btn')),
  h('div',{className:'coach-history-head-v738'},h('strong',null,'Conversazioni'),btn('＋',newThread,busy,'coach-btn coach-history-new-v738')),
  h('nav',{className:'coach-thread-list coach-history-v738','aria-label':'Conversazioni salvate'},...((Recipe?.orderedThreads?Recipe.orderedThreads(data.threads):[...data.threads].sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0))).map(t=>h('div',{className:'coach-thread coach-thread-v738'+(t.id===thread.id?' is-current':''),key:t.id},renameId===t.id?h('form',{className:'coach-rename-form',onSubmit:e=>{saveTitle(e,t.id);setThreadMenu(null);}},h('input',{type:'text',value:renameText,maxLength:80,'aria-label':'Nome conversazione',onChange:e=>setRenameText(e.target.value)}),h('button',{type:'submit',className:'coach-btn coach-primary',disabled:!renameText.trim()},'Salva nome'),btn('Annulla',()=>setRenameId(null))):h(root.React.Fragment,null,h('div',{className:'coach-thread-line-v738'},h('button',{type:'button',className:'coach-btn coach-thread-title','aria-current':t.id===thread.id?'true':undefined,disabled:busy,onPointerDown:e=>startHold(e,t),onPointerMove:moveHold,onPointerUp:stopHold,onPointerCancel:stopHold,onPointerLeave:stopHold,onContextMenu:e=>openThreadMenu(e,t),onKeyDown:e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')openThreadMenu(e,t);},onClick:()=>clickThread(t)},t.pinned?'📌 ':'',t.title),h('button',{type:'button',className:'coach-btn coach-thread-more-v738','aria-label':'Azioni '+t.title,'aria-expanded':threadMenu===t.id,onClick:()=>{hold.current.suppress=null;setThreadMenu(v=>v===t.id?null:t.id);}},'⋯')),threadMenu===t.id&&h('div',{className:'coach-thread-actions-v738'},btn('Rinomina',()=>renameThread(t),busy),btn(t.pinned?'Rimuovi pin':'Fissa in alto',()=>togglePin(t.id),busy),btn('Esporta JSON',()=>{exportChat(t.id);setThreadMenu(null);}),btn('Elimina',()=>{deleteThread(t.id);setThreadMenu(null);},busy)))))))));
 return h('section',{className:'nutritrace-ai-coach coach-v3 v5-coach coach-v738'},
  h('header',{className:'coach-head coach-head-v738'},h('h2',null,h('svg',{className:'coach-title-icon-v8',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z M20 2v4 M18 4h4'})),'Coach AI'),h('div',{className:'coach-head-actions'},h('button',{type:'button',className:'coach-btn coach-new-v738','aria-label':'Crea nuova chat',title:'Crea nuova chat',disabled:busy,onClick:newThread},svgIcon('new'),h('span',null,'Crea nuova chat')),h('button',{type:'button',className:'coach-btn coach-menu-v738',ref:menuButtonRef,'aria-label':'Conversazioni','aria-expanded':sidebar,title:'Conversazioni e impostazioni',onClick:()=>setSidebar(v=>!v)},svgIcon('menu')))),
  h('button',{type:'button',className:'coach-usage-v737 coach-usage-v738',title:usageTitle,'aria-label':'Token AI utilizzati oggi (UTC). '+usageTitle,onClick:()=>{setUsageOpen(true);refreshUsage();}},h('span',null,'Token oggi (UTC) · '+(observed!==null?'app':'dispositivo')),h('strong',null,fmtTokens(displayUsed)+' ⓘ')),
  consentBanner,drawer,privacyPanel,usagePanel,
  actionSession&&workspace&&h('div',{className:'coach-overlay-v738',onClick:()=>setWorkspace(null)},h('section',{className:'coach-modal-v738',role:'dialog','aria-modal':true,'aria-label':'Strumenti dell’app',ref:workspaceRef,onClick:e=>e.stopPropagation()},h(Actions.Workspace,{key:workspace,session:actionSession,initial:workspace,onClose:()=>setWorkspace(null)}))),

  h('div',{className:'coach-messages',role:'log','aria-label':'Messaggi della conversazione',ref:messagesRef,tabIndex:0,onScroll:e=>{const el=e.currentTarget;followScroll.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;setAway(!followScroll.current);}},
   thread.messages.length===0&&h('div',{className:'coach-empty'},h('h3',null,'Come posso aiutarti?'),actionSession&&quickTools()),
   ...thread.messages.map(m=>h('article',{key:m.id,className:'coach-message '+m.role},
    h('div',{className:'coach-message-meta'},h('strong',null,m.role==='user'?'Tu':'✦ Coach'),m.localOnly&&h('small',{className:'coach-local-label'},'Locale · 0 richieste AI'),m.role==='assistant'&&!m.localOnly&&h('small',{className:'coach-local-label'},'Testo AI · le modifiche richiedono una scheda e una ricevuta'),!m.localOnly&&m.sharedScopes?.length>0&&h('small',null,'Consensi attivi: '+m.sharedScopes.join(', '))),
    m.role==='assistant'?root.NutriTraceCoachMarkdown.render(m.content):h('p',{className:'coach-user-text'},m.content),
    m.attachmentsV81?.length>0&&h('p',{className:'coach-attachment-names-v81'},...m.attachmentsV81.map((a,i)=>h('span',{key:i},'📎 '+a.name))),
    m.role==='user'&&m.attachmentTextV81&&h('details',{className:'coach-attachment-extract-v81'},h('summary',null,'Testo letto dagli allegati'),h('pre',null,m.attachmentTextV81)),
    m.truncated&&!m.incomplete&&h('p',{className:'coach-truncation-note',role:'status'},thread.messages.at(-1)?.id===m.id?'La risposta è più lunga del limite di questo invio. Tocca Continua risposta per leggere il resto.':'Questa risposta era stata interrotta dal limite di lunghezza.'),
    m.incomplete&&h('p',{className:Client.responseStatus(m)?.kind==='variant'?'coach-variant-status':'coach-incomplete-label',role:'status'},(Client.responseStatus(m)?.text||'Risposta non completata')+(m.retryAt?' · nuovo tentativo dopo le '+new Date(m.retryAt).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'')),
    m.role==='assistant'&&actionSession&&(m.cards||[]).map((card,i)=>h(Actions.ReadCard,{key:'read-'+i,card:{...card,...(m.incomplete&&['foods','food'].includes(card.kind)?{readOnly:true}:{})},session:actionSession,onProposal:action=>updateThread(thread.id,t=>({...t,messages:t.messages.map(x=>x.id===m.id?{...x,actions:[...(x.actions||[]),action]}:x)})),onRefresh:next=>updateThread(thread.id,t=>({...t,messages:t.messages.map(x=>x.id===m.id?{...x,cards:x.cards.map((c,j)=>j===i?next:c)}:x)}))})),
    m.role==='assistant'&&actionSession&&Recipe&&(m.recipeDrafts||[]).map((d,i)=>h(Recipe.RecipeCard,{key:'recipe-'+i,draft:d,session:actionSession,find:findRecipeIngredient,catalog:recipeCatalog(),disabled:busy,onDraftChange:next=>updateThread(thread.id,t=>({...t,messages:t.messages.map(x=>x.id===m.id?Client.refreshRecipeMessageV89({...x,recipeDrafts:x.recipeDrafts.map((r,j)=>j===i?next:r)},RecipeTargets):x)})),onProposal:action=>updateThread(thread.id,t=>({...t,messages:t.messages.map(x=>x.id===m.id?{...x,actions:[...(x.actions||[]),action]}:x)}))})),
    m.role==='assistant'&&actionSession&&(m.actions||[]).map((action,i)=>h(Actions.ActionCard,{key:action.id,action,session:actionSession,disabled:busy,onChange:next=>updateThread(thread.id,t=>({...t,messages:t.messages.map(x=>x.id===m.id?Client.actionMessage(x,i,next):x)}))})),
    m.role==='assistant'&&actionSession&&m.undoRequestV872&&h(UndoCardV872,{request:m.undoRequestV872,session:actionSession,disabled:busy,onComplete:result=>completeChatUndo(m,result)}),
    m.role==='assistant'&&messageUsage(m),
    h('div',{className:'coach-message-actions'},
     m.role==='user'?btn('Modifica',()=>editMessage(m),busy):h(root.React.Fragment,null,
      btn(speech.id===m.id?(speech.status==='paused'?'▶ Riprendi':'⏸ Pausa'):'▶ Ascolta',()=>toggleSpeech(m)),
      speech.id===m.id&&btn('■ Ferma',stopSpeech),
      m.incomplete&&thread.messages.at(-1)?.id===m.id&&btn(Client.responseStatus(m)?.retryLabel||'Riprova risposta',()=>retryMessage(m),busy,'coach-btn coach-continue-btn'),
      m.truncated&&!m.incomplete&&thread.messages.at(-1)?.id===m.id&&btn('Continua risposta →',()=>continueAnswer(m),busy,'coach-btn coach-continue-btn'))))),
   busy&&h('p',{className:'coach-wait',role:'status'},'Il Coach sta preparando la risposta… '+toolProgress),
   h('div',{ref:bottom})),
  away&&h('div',{className:'coach-scroll-tools'},btn('↓ Ultimi messaggi',()=>{followScroll.current=true;setAway(false);const el=messagesRef.current;if(el)el.scrollTop=el.scrollHeight;})),
  h('form',{className:'coach-composer',onSubmit:send},
   editing&&h('p',{className:'coach-editing'},'Modifica messaggio · ',btn('Annulla',()=>{setEditing(null);setDraft('');setError('');})),
   error&&h('p',{className:'coach-error coach-inline-notice',role:'alert'},error),
   h('input',{ref:attachmentInput,type:'file',accept:Attachments?.ACCEPT||'image/*,.pdf,.docx,.txt,.md,.csv,.tsv,.json',multiple:true,hidden:true,onChange:chooseAttachments,'aria-label':'Seleziona foto o file'}),
   preparingAttachments&&h('p',{className:'coach-attachment-status-v81',role:'status'},'Preparazione allegati sul dispositivo…'),
   attachments.length>0&&h('div',{className:'coach-attachments-v81','aria-label':'Allegati da inviare'},...attachments.map((a,i)=>h('div',{className:'coach-attachment-v81',key:i},a.kind==='image'&&h('img',{src:a.dataUrl,alt:'Anteprima '+a.name}),h('div',null,h('strong',null,a.name),h('small',null,a.kind==='image'?'Foto · lettura AI al momento dell’invio':'Testo estratto sul dispositivo · 0 token di lettura'),...(a.warnings||[]).map((w,j)=>h('small',{key:j},w)),a.kind==='text'&&h('details',null,h('summary',null,'Leggi o correggi testo'),h('textarea',{value:a.text,rows:3,maxLength:16000,'aria-label':'Testo di '+a.name,onChange:e=>{const text=e.target.value;setAttachments(prev=>prev.map((x,j)=>j===i?{...x,text}:x));}}))),btn('×',()=>setAttachments(prev=>prev.filter((_,j)=>j!==i)),busy,'coach-btn coach-attachment-remove-v81'))),h('small',null,'Con l’invio autorizzi la lettura di questi allegati. Le foto vengono lette da GroqCloud; i messaggi successivi riutilizzano il testo estratto.')),
   h('div',{className:'coach-composer-line-v738'},h('button',{type:'button',className:'coach-btn coach-attach-v81',disabled:busy||preparingAttachments,'aria-label':'Aggiungi foto o file',title:'Aggiungi foto o file',onClick:()=>attachmentInput.current?.click()},'＋'),h('textarea',{value:draft,maxLength:3000,rows:Math.min(4,Math.max(1,draft.split('\n').length)),onChange:e=>setDraft(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent?.isComposing&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!busy&&(draft.trim()||attachments.length))send(e);}},placeholder:'Scrivi un messaggio…','aria-label':'Messaggio al Coach'}),
    h('button',{type:'button',className:'coach-btn',disabled:busy,'aria-label':listening?'Ferma dettatura':'Detta a voce',title:listening?'Ferma dettatura':'Detta a voce',onClick:dictate},listening?'■':'🎙'),
    h('button',{type:'submit',className:'coach-btn coach-primary',disabled:busy||preparingAttachments||!draft.trim()&&!attachments.length},busy?'…':editing?'Salva':'Invia ↑'))),
  storageError&&h('p',{className:'coach-error',role:'alert'},storageError)
 );
}
root.NutriTraceAICoach={...previous,View,sharedContext,wizardContext,claimProfileInvite,version:'8.9.0'};
})(window);
