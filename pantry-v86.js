/* Local pantry and shopping commands. No AI, no writes until transactional confirmation. */
(function(root,factory){const api=factory();root.NutriTracePantryV86=api;if(typeof module==='object'&&module.exports)module.exports=api;})(typeof window!=='undefined'?window:globalThis,function(){'use strict';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const cleanName=v=>String(v||'').trim().replace(/^(?:tutt[oaie]|tut[oaie])\s+(?=(?:il|lo|la|le|gli|i)\s+)/i,'').replace(/^(?:di |del |della |dello |dei |delle |il |lo |la |le |gli |i |un |una )+/i,'').trim();
const round=v=>Math.round(v*1000)/1000;
const amount=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100000;
const tokens=v=>norm(v).split(' ').filter(Boolean);
const singular=v=>({uova:'uovo',uovi:'uovo',ceci:'ceci',pomodori:'pomodoro',limoni:'limone',mele:'mela',banane:'banana'}[v]||v);
function sameName(a,b){return tokens(a).map(singular).join(' ')===tokens(b).map(singular).join(' ');}
// V873: a generic rice query can resolve an explicitly matching preparation,
// never a noodle, composite dish, or named variety guessed from a loose token.
function riceState(q){const t=norm(q);if(/^pasta\b/.test(t)&&/\b(?:cotta|bollita|lessata|cooked|boiled)\b/.test(t)&&!/\b(?:integrale|wholemeal|verde|green|fresca|fresh|uovo|egg|ripiena|stuffed|senza glutine|gluten free|mais|corn|riso|rice|sugo|sauce|barilla)\b/.test(t)&&tokens(t).every(w=>/^(?:pasta|bianca|bianco|normale|comune|classica|gialla|giallo|quella|piu|di|semola|grano|duro|cotta|bollita|lessata|plain|white|cooked|boiled)$/.test(w)))return 'pasta-cooked';if(/^(?:pasta(?: bianca)? (?:cotta|bollita)|pasta (?:cooked|boiled))$/.test(t))return "pasta-cooked";if(/^(?:riso(?: bianco)?(?: crudo| secco)?|rice(?: white)?(?: raw| dry)?|(?:raw|dry) (?:white )?rice)$/.test(t))return 'raw';if(/^(?:riso(?: bianco)? (?:cotto|bollito|lessato)|rice (?:boiled|cooked)|(?:boiled|cooked) rice)$/.test(t))return 'cooked';return null;}
function riceMatch(q,rows){const state=riceState(q);if(!state)return null;if(state==='pasta-cooked'){const hits=new Map();for(const x of rows||[]){if(x.relatedOnly)continue;const names=[x.name,x.officialName,x.name_en].filter(Boolean).map(norm);if(names.some(n=>/\b(?:green|verde|fresh|fresca|egg|uovo|ripien\w*|stuffed|sugo|sauce|wholemeal|integrale)\b/.test(n)))continue;if(names.some(n=>/^(?:pasta(?: bianca| di semola)? (?:cotta|bollita)|pasta(?: white| plain| dried)? (?:cooked|boiled)|(?:cooked|boiled) pasta)$/.test(n)))hits.set(x.foodId||x.id,x);}return hits.size===1?[...hits.values()][0]:null;}const hits=new Map();for(const x of rows||[]){if(x.relatedOnly)continue;const names=[x.name,x.officialName,x.name_en].filter(Boolean).map(norm);if(names.some(n=>/\b(?:noodles?|pasta|spaghetti|sugo|tomato|pomodoro|risotto|fried|fritto|condito|salad|insalata|con|with)\b/.test(n)))continue;const raw=names.some(n=>/^(?:riso(?: brillato| bianco)?(?: crudo| secco)?|rice(?: polished| white)? raw|(?:raw|dry) (?:white )?rice)$/.test(n)),cooked=names.some(n=>/^(?:riso(?: bianco)? (?:cotto|bollito|lessato)|rice (?:boiled|cooked)|(?:boiled|cooked) rice)$/.test(n));if(raw&&cooked)continue;if(state==='raw'&&raw&&!cooked||state==='cooked'&&cooked&&!raw){const id=x.foodId||x.id;if(id)hits.set(id,x);}}return hits.size===1?[...hits.values()][0]:null;}
function matchName(q,rows){const exact=rows.filter(x=>[x.name,x.officialName,...(x.aliases||[])].some(n=>sameName(q,n)));if(exact.length===1)return exact[0];if(exact.length>1)return null;const t=tokens(q).map(singular);const found=rows.filter(x=>{const s=tokens(x.name).map(singular);return t.length&&t.every(w=>s.includes(w));});return found.length===1?found[0]:null;}
const words={zero:0,uno:1,una:1,un:1,due:2,tre:3,quattro:4,cinque:5,sei:6,sette:7,otto:8,nove:9,dieci:10,mezzo:.5,mezza:.5};
function parseItem(raw,{allowMissing=false,allowZero=false}={}){raw=String(raw).trim().replace(/[.!?]+$/,'');const x=raw.replace(/(\d),(\d)/g,'$1.$2');const number='(?:\\d+(?:\\.\\d+)?|zero|uno|una|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|mezzo|mezza)';const unit='(?:chilogrammi|chilogrammo|chili|chilo|kg|etti|etto|grammi|grammo|g|millilitri|millilitro|ml|litri|litro|l|pezzi|pezzo|pz)';let m=x.match(new RegExp('^('+number+')\\s*('+unit+')?\\s+(.+)$','i'));if(!m){const end=x.match(new RegExp('^(.+?)\\s+(?:a |: )?('+number+')\\s*('+unit+')$','i'));if(end)m=[end[0],end[2],end[3],end[1]];}
 if(!m){if(allowMissing&&cleanName(x))return{name:cleanName(x),grams:null,raw};throw Error('Indica quantità e unità per: '+raw+'.');}const q=words[norm(m[1])]??Number(m[1]),u=norm(m[2]||''),name=cleanName(m[3]);if(!name||!Number.isFinite(q)||(q<0||q===0&&!allowZero))throw Error('Quantità non valida: '+raw+'.');let grams,estimated=false;if(/^(kg|chilogramm[io]|chil[io])$/.test(u))grams=q*1000;else if(/^(ett[io])$/.test(u))grams=q*100;else if(/^(g|gramm[io])$/.test(u))grams=q;else if(/^(ml|millilitr[io]|l|litr[io])$/.test(u)){if(!/^(?:panna(?: fresca)?(?: liquida)?(?: da montare)?|latte(?: intero| scremato| parzialmente scremato)?|acqua(?: naturale| frizzante)?)$/.test(norm(name)))throw Error('Per '+name+' indica il peso in grammi: non posso assumere una densità.');grams=q*(/^(l|litr[io])$/.test(u)?1000:1)*(norm(name).startsWith('latte')?1.03:1);estimated=true;}else if((!u||/^(pz|pezz[io])$/.test(u))&&/^(?:uov[ao](?: grandi| medie)?)$/.test(norm(name))){grams=q*(/grandi/.test(norm(name))?60:50);estimated=true;}else throw Error('Per '+name+' indica il peso in grammi.');if(!amount(grams)||!grams&&!allowZero)throw Error('Quantità fuori limite: '+raw+'.');return{name,grams:round(grams),raw,estimated,...((!u||/^(pz|pezz[io])$/.test(u))?{count:q,measure:'pezzi',quantityKind:'count'}:{})};}
function splitItems(s){return String(s).replace(/^(?:questi (?:alimenti|cibi|ingredienti|prodotti)|i seguenti (?:alimenti|cibi|ingredienti|prodotti))\s*[:,-]?\s*/i,'').replace(/(?:^|\n)\s*(?:[-•*]\s+|\d+\.\s+)/g,'\n').replace(/(\d),(\d)/g,'$1.$2').split(/\s*[,;\n]+\s*|\s+e\s+(?=(?:\d|uno\b|una\b|un\b|due\b|tre\b|quattro\b|cinque\b|sei\b|mezzo\b|mezza\b))/i).map(x=>x.trim()).filter(Boolean);}
// Only remove an explicit inventory-update suffix; never discard another food operation.
function cleanCommand(question){
 let q=String(question||'').replace(/[\u00a0\u202f]/g,' ').trim();
 q=q.replace(/[.!?]\s*(?=(?:alla|nella|dalla|in)\s+(?:dispensa|(?:lista della )?spesa)\b)/gi,' ');
 q=q.replace(/\b(?:mia|mio|nostra|nostro)\s+(?=dispensa|lista della spesa|spesa)/gi,'');
 for(let i=0;i<8;i++)q=q.replace(/^(?:(?:ok|allora|ora|adesso|per favore|va bene)[, ]+|puoi |potresti |mi puoi |mi potresti |vorrei |mi (?=aggiungi|inserisci|metti|togli|rimuovi))/i,'');
 q=q.replace(/^(aggiungimi|aggiungeresti|aggiungere|aggiungici)\b/i,'aggiungi').replace(/^(inseriscimi|inserire|inseriresti|inseriscici)\b/i,'inserisci').replace(/^(mettimi|mettere|metteresti|mettici)\b/i,'metti');
 q=q.replace(/^(aggiungi|inserisci|metti|togli|rimuovi)\s+(?:(?:nuovamente|di nuovo|ancora|un’altra volta|un'altra volta)\s+)+/i,"$1 ");
 // A leading destination changes word order, never the requested operation.
 q=q.replace(/^(?:in|nella|alla|dalla|da)\s+(dispensa|(?:lista della )?spesa)\s*[:,]?\s+(aggiungi|inserisci|metti|carica|registra|imposta|togli|rimuovi|elimina)\s+/i,(_,destination,verb)=>verb+' '+(/^(?:togli|rimuovi|elimina)$/i.test(verb)?'dalla ':'alla ')+destination+' ');
 q=q.replace(/^(?:crea|prepara|fammi)\s+(?:una|la)\s+lista della spesa\s+con\s+/i,'aggiungi alla spesa ').replace(/,?\s+senza sottrarre (?:(?:quello|ciò|cio) che ho(?: gi[aà])?|le scorte(?: che ho)?(?: gi[aà])?) (?:in|nella) dispensa[.!?]*$/i,'');
 const tail=/(?:[.,;!?]\s*|\s+(?:e|poi)\s+)(?:aggiorna|sistema|correggi|aggiornami)\s+(?:la\s+)?(?:dispensa|(?:lista della )?spesa)\s*(?:per favore|perfavore)?[.!?]*$/i;
 q=q.replace(tail,'').replace(/[, ]+(?:per favore|perfavore)[.!?]*$/i,'').trim();
 return q;
}
function negatedOperation(question){
 const q=norm(question);
 return /\b(?:non|mai|senza)\s+(?:(?:mi|lo|la|li|le|devi|deve|devo|voglio|vorrei|desidero|puoi|puo|che|tu|di)\s+){0,5}(?:aggiung\w*|mett\w*|inser\w*|togli\w*|rimuov\w*|elimin\w*|caric\w*|impost\w*|aggiorn\w*|registr\w*|trasfer\w*|sottra\w*)\b|\bev(?:ita|itare)\s+(?:di\s+)?(?:aggiung\w*|mett\w*|inser\w*|togli\w*|rimuov\w*|elimin\w*|caric\w*|impost\w*|aggiorn\w*|registr\w*|trasfer\w*|sottra\w*)\b/.test(q);
}
function classify(question){
 const original=String(question||''),q=cleanCommand(original),t=norm(q),scope=norm(original);
 if(!t||negatedOperation(q)||/^(?:posso|come|cosa|che cosa|quanto|quali|perche|dimmi|spiegami|non)\b/.test(t))return null;
 if(/\bho (?:comprato|acquistato|preso)\b/.test(t)&&/\b(?:spesa|tutto|solo|tranne|eccetto|rimanent[ei]|restant[ei]|residu[ei])\b/.test(t)){
  const m=q.match(/\bho\s+(?:comprato|acquistato|preso)\s+(.+)/is);if(!m)return null;
  return{kind:'transfer',body:m[1].replace(/\s+(?:dell['’]ultima spesa|della lista della spesa|dalla spesa)\s*[.!]?$/i,'').trim()};
 }
 let m=q.match(/^(?:imposta|porta|correggi|aggiorna|metti)\s+(?:la\s+quantit[aà]\s+di\s+)?(.+?)\s+(?:a|al totale di)\s+((?:\d|zero\b|uno\b|una\b|un\b|due\b|tre\b|quattro\b|cinque\b|sei\b|sette\b|otto\b|nove\b|dieci\b|mezzo\b|mezza\b).+?)\s*(?:(?:nella|in)\s+dispensa)?[.!]?$/i);
 if(m&&!/\b(?:spesa|ricetta|diario|menu|kcal|calorie)\b/.test(scope))return{kind:'pantry',mode:'set',body:m[2].replace(/\s+(?:nella|in)\s+dispensa$/i,'')+' di '+cleanName(m[1])};
 m=q.match(/^(?:aggiungi|inserisci|metti|carica|registra|imposta)\s+(?:(?:nella|in|alla)\s+dispensa\s*[:,-]?\s*(.+)|(.+?)\s+(?:nella|in|alla)\s+dispensa)\s*[.!]?$/is);
 if(m)return{kind:'pantry',mode:/^imposta\b/i.test(q)?'set':'add',body:m[1]||m[2]};
 m=q.match(/^(?:togli|rimuovi|elimina)\s+(?:(?:dalla|da)\s+dispensa\s+(.+)|(.+?)\s+(?:dalla|da)\s+dispensa)\s*[.!]?$/is);
 if(m)return{kind:'pantry',mode:'remove',body:m[1]||m[2]};
 m=q.match(/^(ho finito|mi (?:sono rimast[ie]|[eè] rimast[oa]|rimangono|rimane|restano|resta)|ho utilizzato|ho usato|ho consumato|ho comprato altri?|ho acquistato altri?)\s+(.+)$/is);
 if(m){const v=norm(m[1]),mode=v==='ho finito'?'remove':v.startsWith('mi ')?'set':/^ho (utilizzato|usato|consumato)$/.test(v)?'subtract':'add';if(mode==='subtract'&&!/\bdispensa\b/.test(scope)&&!/^ho utilizzato/.test(t))return null;if(/\b(?:kcal|calorie|proteine|carboidrati|macro|diario|ricetta|menu)\b/.test(scope)&&!/\bdispensa\b/.test(scope))return null;return{kind:'pantry',mode,body:m[2].replace(/\s+(?:in|dalla) dispensa[.!]?$/i,'')};}
 m=q.match(/^(aggiungi|metti|inserisci|togli|rimuovi|elimina)\s+(?:(?:alla|nella|in|dalla)\s+(?:lista della )?spesa\s*[:,-]?\s*(.+)|(.+?)\s+(?:alla|nella|in|dalla)\s+(?:lista della )?spesa)\s*[.!]?$/is);
 if(m)return{kind:'shopping',mode:/^(togli|rimuovi|elimina)$/i.test(m[1])?'remove':'add',body:m[2]||m[3]};
 return null;
}
function operations(command){
 if(!command||!['pantry','shopping'].includes(command.kind))return [];
 const chunks=String(command.body).split(/(?:\s*[,;\n]\s*|\s+(?:e(?:\s+poi)?|poi|ma)\s+)(?=(?:aggiungi(?:ci|mi)?|metti(?:ci|mi)?|inserisci(?:ci|mi)?|togli(?:mi)?|rimuovi|elimina|ho\s+(?:usato|utilizzato|consumato|finito)|mi\s+(?:restano|resta|rimangono|rimane|sono\s+rimast[ie]|[eè]\s+rimast[oa]))\b)/i);let mode=command.mode;const out=[];
 for(let j=0;j<chunks.length;j++){let body=chunks[j].trim().replace(/[.!?]+$/,'');if(j){const m=body.match(/^(aggiungi(?:ci|mi)?|metti(?:ci|mi)?|inserisci(?:ci|mi)?|togli(?:mi)?|rimuovi|elimina|ho\s+(?:usato|utilizzato|consumato|finito)|mi\s+(?:restano|resta|rimangono|rimane|sono\s+rimast[ie]|[eè]\s+rimast[oa]))\s+/i);if(!m)throw Error('Non ho interpretato una delle operazioni.');const v=norm(m[1]);mode=/^(?:togli|rimuovi|elimina|ho finito)/.test(v)?'remove':/^ho /.test(v)?'subtract':/^mi /.test(v)?'set':'add';body=body.slice(m[0].length);}
  const destinations=[...body.matchAll(/\b(?:nella|alla|in|dalla|da)\s+(?:mia\s+)?(dispensa|(?:lista della )?spesa)\b/gi)].map(m=>norm(m[1]).includes('spesa')?'shopping':'pantry');if(destinations.some(x=>x!==command.kind))throw Error('Indica una sola destinazione per proposta.');
  body=body.replace(/^(?:anche|soltanto|solo)\s+/i,'').replace(/^(?:nella|alla|in|dalla|da)\s+(?:mia\s+)?(?:dispensa|(?:lista della )?spesa)\s+/i,'').replace(/\s+(?:nella|alla|in|dalla|da)\s+(?:mia\s+)?(?:dispensa|(?:lista della )?spesa)[.!]?$/i,'');
  if(/\b(?:dispensa|spesa)\b/i.test(body)&&/\b(?:nella|alla|dalla|in|da)\s+(?:dispensa|spesa)\b/i.test(body))throw Error('Indica una sola destinazione per proposta.');
  const rows=mode==='remove'?body.split(/\s*[,;\n]+\s*|\s+e\s+/i).filter(Boolean):splitItems(body);for(const raw of rows)out.push({mode,raw});
 }return out;
}
function readResource(question){
 let t=norm(question).replace(/^(?:per favore |puoi )/,'').replace(/^(?:dimmi|elenca) (?:esattamente )?(?=(?:cosa|che cosa|quali))/, '');
 t=t.replace(/ (?:e (?:in|con) quali quantita|con le quantita|e le quantita|con quantita|e quanto ce n e)$/,'');
 if(/^(?:(?:cosa|che cosa|quali alimenti|quali prodotti) (?:ho|ci sono|mi restano|sono rimasti)(?: (?:ora|adesso|ancora))? (?:nella|in|nella mia|in mia) dispensa|(?:mostrami|fammi vedere|elenca|leggi|visualizza) (?:la |mia |la mia )?dispensa|(?:contenuto|stato) (?:della |della mia )dispensa)$/.test(t))return 'pantry';
 if(/^(?:(?:mostrami|fammi vedere|elenca|leggi|visualizza) (?:la |mia |la mia )?(?:lista della spesa|spesa)|cosa (?:devo|mi resta(?: ancora)? da|mi manca(?: ancora)? da) comprare|cosa (?:ho|c e) (?:nella|in) (?:lista della spesa|spesa))$/.test(t))return 'shopping';
 return null;
}
function preferred(q,rows){const exact=matchName(q,rows);if(exact)return exact;const t=tokens(q).map(singular);const ranked=rows.filter(x=>!x.relatedOnly).map(x=>{const n=norm(x.name),w=tokens(n).map(singular);if(!t.every(k=>w.includes(k)))return null;const extra=w.filter(k=>!t.includes(k));if(extra.some(k=>/^(al|alla|alle|con|sugo|ragu|cotto|cotta|bollito|bollita|fritto|fritta|ripieno|ripiena|condito|condita|preparato|preparata)$/.test(k)))return null;return {x,score:100-extra.length*8+(w[0]===t[0]?12:0)};}).filter(Boolean).sort((a,b)=>b.score-a.score);return ranked.length===1?ranked[0].x:null;}
function transferSelection(list,body){if(!list||!Array.isArray(list.items))throw Error('Non trovo una lista della spesa salvata.');const remaining=x=>round(Math.max(0,x.grams-(x.transferredGramsV86||0)));const s=String(body).trim().replace(/[.!?]+$/,'').replace(/,?\s+e\s+ho\s+(?:comprato|acquistato|preso)\s+(?=(?:solo|soltanto)\b)/i,', ma ');const mixed=s.match(/^tutto\s+(?:tranne|eccetto)\s+(.+?),?\s+ma\s+(?:di\s+(.+?)\s+ho comprato\s+(?:soltanto|solo)\s+(.+)|(?:soltanto|solo)\s+(.+))$/i);const match=q=>{const x=matchName(cleanName(q),list.items);if(!x)throw Object.assign(Error('Non identifico univocamente nella spesa: '+q+'.'),{code:'UNKNOWN_SHOPPING_ITEM',query:cleanName(q)});return x;};let chosen=new Map();if(/^tutto\b/i.test(s)){for(const x of list.items)if(remaining(x)>0)chosen.set(x.foodId,remaining(x));const except=s.match(/^tutto\s+(?:tranne|eccetto|a parte)\s+(.+)$/i),partial=s.match(/^tutto\s*[,]?\s*ma\s+(?:soltanto|solo)\s+(.+)$/i);if(mixed){for(const n of mixed[1].split(/\s*[,;]\s*|\s+e\s+/i))chosen.delete(match(n).foodId);const p=parseItem(mixed[4]||mixed[3]+' di '+mixed[2]),x=match(p.name);chosen.set(x.foodId,round(Math.max(0,p.grams-(x.transferredGramsV86||0))));}else if(except){for(const n of except[1].split(/\s*[,;]\s*|\s+e\s+/i))chosen.delete(match(n).foodId);}else if(partial){for(const raw of splitItems(partial[1])){const p=parseItem(raw),x=match(p.name);chosen.set(x.foodId,round(Math.max(0,p.grams-(x.transferredGramsV86||0))));}}else if(!/^tutto(?:\s+(?:quanto|il resto))?$/i.test(s))throw Error('Non ho interpretato le eccezioni: specifica “tutto tranne…” oppure “tutto, ma solo 500 g di…”.');}else{const body=s.replace(/^(?:(?:solo|soltanto|anche)\s+)+/i,'').replace(/^(?:i|le|gli)\s+(?=\d)/i,'');for(const raw of body.split(/\s*[,;]\s*|\s+e\s+/i)){const residual=/\s+(?:rimanent[ei]|restant[ei]|residu[ei])$/i.test(raw);const itemText=residual?raw.replace(/\s+(?:rimanent[ei]|restant[ei]|residu[ei])$/i,''):raw;let p;try{p=parseItem(itemText);}catch{if(residual)throw Error('Indica alimento e quantità residua esatti.');p={name:itemText,grams:null};}const x=match(p.name);if(residual){const left=remaining(x);if(left===0)continue;if(p.grams===null||Math.abs(p.grams-left)>1e-6)throw Error('La quantità residua di '+x.name+' è '+left+' g. Indica il totale ancora da trasferire.');chosen.set(x.foodId,left);}else chosen.set(x.foodId,p.grams==null?remaining(x):round(Math.max(0,p.grams-(x.transferredGramsV86||0))));}}
 const items=[];for(const [foodId,grams] of chosen){const x=list.items.find(y=>y.foodId===foodId);if(!grams)continue;if(!amount(grams)||grams>remaining(x)+1e-6)throw Error('La quantità indicata per '+x.name+' supera quella ancora da trasferire ('+remaining(x)+' g).');items.push({foodId,grams});}return items;}
function applyPantry(pl,changes,foods){const pantry=pl.pantry.map(x=>({...x}));for(const c of changes){const f=foods.find(x=>x.id===c.foodId);if(!f)throw Error('Alimento non disponibile: '+c.foodId);const i=pantry.findIndex(x=>x.foodId===c.foodId),old=pantry[i];if(c.mode==='remove'){if(i>=0)pantry.splice(i,1);continue;}if(!amount(c.grams)||!['add','subtract','set'].includes(c.mode))throw Error('Quantità dispensa non valida.');if(old&&old.grams==null&&c.mode!=='set')throw Error('Scorta attuale sconosciuta: '+f.name+'. Indica il totale rimasto prima di sommare o sottrarre.');const v=round(c.mode==='set'?c.grams:(old?.grams||0)+(c.mode==='subtract'?-c.grams:c.grams));if(!amount(v))throw Error('Quantità risultante non valida per '+f.name+'.');const row={foodId:f.id,name:f.name,grams:v,expiry:old?.expiry||''};if(i>=0)pantry[i]=row;else pantry.push(row);}if(pantry.length>250)throw Error('Limite dispensa raggiunto.');return{...pl,pantry};}
function transfer(list,pl,items,foods){if(!list||!Array.isArray(items)||!items.length||items.length>500)throw Error('Nessuna voce da trasferire.');const seen=new Set(),changes=[];const rows=list.items.map(x=>({...x}));for(const item of items){const x=rows.find(y=>y.foodId===item.foodId);if(!x||seen.has(item.foodId)||!amount(item.grams)||item.grams<=0)throw Error('Voce acquisto non valida.');seen.add(item.foodId);const prev=x.transferredGramsV86||0;if(!amount(prev)||prev+item.grams>x.grams+1e-6)throw Error('Quantità già trasferita o non disponibile: '+x.name);x.transferredGramsV86=round(prev+item.grams);x.checked=x.transferredGramsV86>=x.grams-1e-6;changes.push({mode:'add',foodId:x.foodId,grams:item.grams});}return{list:{...list,items:rows},planner:applyPantry(pl,changes,foods)};}
function applyShopping(list,changes,foods,{newId,today}={}){const base=list?{...list,items:list.items.map(x=>({...x}))}:{id:newId,from:today,to:today,source:'manual-v86',items:[],issues:[]};if(!base.id)throw Error('Lista non valida.');for(const c of changes){const f=foods.find(x=>x.id===c.foodId);if(!f)throw Error('Alimento non disponibile.');const i=base.items.findIndex(x=>x.foodId===c.foodId),old=base.items[i],previous=old?.transferredGramsV86||0;if(c.mode==='remove'){if(old){if(previous>0){base.items[i]={...old,grams:previous,checked:true};}else base.items.splice(i,1);}continue;}if(!['add','subtract'].includes(c.mode)||!amount(c.grams)||c.grams<=0)throw Error('Quantità da acquistare non valida.');const grams=round((old?.grams||0)+(c.mode==='subtract'?-c.grams:c.grams));if(grams<previous)throw Error('La quantità residua non può essere negativa: '+f.name);if(grams===0){if(i>=0)base.items.splice(i,1);continue;}if(!amount(grams))throw Error('Quantità fuori limite: '+f.name);const row={...old,foodId:f.id,name:f.name,grams,department:old?.department||'Altri prodotti',checked:previous>=grams,transferredGramsV86:previous};if(i<0)base.items.push(row);else base.items[i]=row;}if(base.items.length>500)throw Error('Limite lista della spesa raggiunto.');return base;}
function recentInventoryActions(history){return history.slice(-40).flatMap(m=>m.role==='assistant'?(m.actions||[]):[]).filter(a=>a.operation==='pantry_command_v86'&&['applied','pending','undone'].includes(a.status));}
function inventoryEntities(actions,kind){
 const byFood=new Map();for(const a of actions){if(a.status==='undone'||a.payload?.kind!==kind)continue;
  for(const c of a.payload?.changes||[]){if(a.status==='applied'&&c.mode==='remove'){byFood.delete(c.foodId);continue;}const name=c.spokenName||(a.payload.foods||[]).find(f=>f.id===c.foodId)?.name||(a.result?.changes||[]).find(r=>r.foodId===c.foodId)?.name;if(!name)continue;let unit=byFood.get(c.foodId)?.unit||null;
   try{for(const op of operations(classify(a.request?.command))){const item=parseItem(op.raw,{allowMissing:true,allowZero:true});if(sameName(item.name,name)||tokens(name).filter(w=>!['di','tipo','00','0'].includes(w)).some(w=>tokens(item.name).includes(w))){const m=op.raw.match(/(?:\d+(?:[.,]\d+)?|zero|uno|una|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|mezzo|mezza)\s*(g|gramm[io]|kg|chilogramm[io]|ett[io]|ml|millilitr[io]|l|litr[io])\b/i);if(m)unit=m[1];}}}catch{}
   byFood.set(c.foodId,{foodId:c.foodId,name,command:a.request?.command||'',unit});
  }
 }return [...byFood.values()];
}
function contextualRequest(question,history=[]){
 const q=cleanCommand(question),t=norm(q),actions=recentInventoryActions(history),last=actions.at(-1);
 // Redo is a new confirmed proposal for the exact last undone pantry action.
 // Do not jump over a more recent operation or use assistant prose.
 if(/^(?:ho sbagliato ad annullarl[oa] |non volevo annullarl[oa] )?(?:ripeti|rifai|riapplica) (?:l ultima|ultima|la precedente|la) (?:azione|operazione|modifica)(?: annullata)?$/.test(t)||/^(?:annullamento sbagliato|ho sbagliato ad annullarl[oa])$/.test(t)){
  if(last?.status==='undone'&&last.result?.verified===true&&last.result?.status==='undone'&&last.payload?.kind==='pantry'&&typeof last.revision==='string'&&typeof last.request?.command==='string')return {kind:'redo',action:last};
  return {kind:'clarify',message:'Non trovo un’ultima modifica della dispensa annullata e ripetibile. Indica esplicitamente l’operazione da preparare.'};
 }
 if(/^(?:annulla|ripristina|torna indietro)(?: (?:l ultima|la ultima|ultima|questa|la|l) (?:modifica|operazione|azione))?(?: (?:alla|della|in|nella|di) (?:dispensa|(?:lista della )?spesa))?$/.test(t)){
  const destination=/\bdispensa$/.test(t)?'pantry':/\bspesa$/.test(t)?'shopping':null;
  const applied=[...actions].reverse().find(a=>a.status==='applied'&&a.result?.status!=='undone'&&typeof a.result?.undoToken==='string'&&(!destination||a.payload?.kind===destination||a.payload?.kind==='transfer'));
  return applied?{kind:'undo',actionId:applied.id,undoToken:applied.result.undoToken}:{kind:'clarify',message:'Non trovo un’operazione applicata con annullamento disponibile. Nessuna modifica eseguita.'};
 }
 // Pronoun-only consumption follows an immediately preceding single verified item.
 const previousUser=[...history].reverse().find(m=>m.role==='user');
 const priorAssistant=history.at(-1)?.role==='assistant'?history.at(-1):null;
 const consumed=q.match(/^ne ho (?:utilizzat[oi e]+|usat[oi e]+|consumat[oi e]+)\s+(\d+(?:[.,]\d+)?\s*(?:g|grammi|kg|etti|ml|litri|l))\s*[.!]?$/i);
 if(consumed&&last?.payload?.kind==='pantry'&&last.status==='applied'&&last.result?.verified===true&&last.payload.changes?.length===1&&last.payload.changes[0].mode==='add'&&priorAssistant?.actions?.some(a=>a.id===last.id)){
  const name=last.payload.changes[0].spokenName;if(name)return {kind:'command',command:'Ho utilizzato '+consumed[1]+' di '+name+' dalla dispensa'};
 }
 // Recover an unresolved single-item command only from user turns. Stop at a
 // verified/pending action, topic switch, or unrelated explicit command.
 const clarification=q.match(/^(?:no[, ]+)?(?:intendo|intendevo)\s+(?:di |del |della |il |la |le |lo |i |gli )?(.+?)\s*[.!?]*$/i);
 if(clarification&&last?.payload?.kind==='pantry'&&!/\?/.test(question)&&!negatedOperation(question)){
  const recent=[];for(let i=history.length-1;i>=0&&recent.length<4;i--){const m=history[i];if(m.role==='assistant'&&m.actions?.length)break;if(m.role==='user'){if(/\b(?:ricetta|diario|calorie|kcal|menu|spesa)\b/.test(norm(m.content)))break;recent.push(m.content);}}
  for(const old of recent){const bare=cleanCommand(old).match(/^ne ho (?:utilizzat[oi e]+|usat[oi e]+|consumat[oi e]+)\s+(\d+(?:[.,]\d+)?\s*(?:g|grammi|kg|etti|ml|litri|l))[.!]?$/i);if(bare)return {kind:'command',command:'Ho utilizzato '+bare[1]+' di '+cleanName(clarification[1])+' dalla dispensa'};
   const prior=classify(old);if(!prior||prior.kind!=='pantry'||prior.mode!=='add')continue;try{const ops=operations(prior);if(ops.length!==1)break;const qty=ops[0].raw.match(/^(\d+(?:[.,]\d+)?\s*(?:g|grammi|kg|etti|ml|litri|l|pezzi|pz))\s+/i);if(!qty)break;const priorItem=parseItem(ops[0].raw);const name=cleanName(clarification[1]);const state=riceState(priorItem.name);const suffix=state==='pasta-cooked'&&/^pasta (?:normale|comune|bianca|classica)$/.test(norm(name))?' cotta':'';return {kind:'command',command:'Aggiungi alla dispensa '+qty[1]+' di '+name+suffix};}catch{break;}
  }
 }
 const direct=classify(question),bareResidual=direct?.kind==='pantry'&&direct.mode==='set'&&splitItems(direct.body).every(x=>/^(?:soltanto\s+|solo\s+)?(?:\d+(?:[.,]\d+)?|zero|uno|una|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|mezzo|mezza)\s*(?:g|gramm[io]|kg|chilogramm[io]|ett[io]|ml|millilitr[io]|l|litr[io])[.!?]?$/i.test(x));if(direct&&!bareResidual)return{kind:'command',command:question};
 if(/\b(?:ricetta|diario|calorie|kcal|menu)\b/.test(t))return null;
 const kind=last?.payload?.kind,entities=inventoryEntities(actions,kind);
 const purchase=q.match(/^ho (?:comprato|acquistato|preso)\s+(.+)$/i);
 if(purchase&&['shopping','transfer'].includes(kind)&&/^(?:anche\s+)?(?:i\s+|le\s+|gli\s+)?\d/.test(norm(purchase[1]))){
  const recent=[...history].reverse().find(m=>m.role==='user');if(recent&&/\b(?:ricetta|diario|calorie|kcal|menu)\b/.test(norm(recent.content)))return {kind:'clarify',message:'Vuoi registrare un acquisto della lista della spesa oppure aggiungere un alimento alla dispensa?'};
  return {kind:'command',command:'Ho comprato '+purchase[1].replace(/[.!?]+$/,'')+' della lista della spesa.'};
 }
 const used=q.match(/^ho (?:usato|consumato)\s+(.+)$/i);if(used&&kind==='pantry')return{kind:'command',command:'Ho utilizzato '+used[1].replace(/[.!?]+$/,'')+' dalla dispensa'};
 const rest=q.match(/^(?:scusa[, ]+)?(?:ti ho detto che\s*)?mi\s+(?:sono rimast[ie]|[eè] rimast[oa]|restano|rimangono)\s+(.+?)(?:\s+non\s+(?:di\s+)?aggiungerl[ie]|[.!?])?$/i);
 if(rest&&kind==='pantry'){
  const quantities=rest[1].split(/\s+e\s+|\s*[,;]\s*/i),used=new Set(),rows=[];
  for(const value of quantities){const match=value.trim().match(/^((?:\d+(?:[.,]\d+)?|zero|uno|una|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|mezzo|mezza)\s*(g|gramm[io]|kg|chilogramm[io]|ett[io]|ml|millilitr[io]|l|litr[io]))$/i);if(!match){rows.length=0;break;}
   const volume=/^(?:ml|millilitr[io]|l|litr[io])$/i.test(match[2]),possible=entities.filter(x=>x.unit&&!used.has(x.foodId)&&/^(?:ml|millilitr[io]|l|litr[io])$/i.test(x.unit)===volume);
   if(possible.length!==1)return{kind:'clarify',message:'Associa ogni quantità al suo alimento, per esempio “200 g di farina e 500 ml di latte”. Non applico quantità a riferimenti ambigui.'};
   used.add(possible[0].foodId);rows.push(match[1]+' di '+possible[0].name);
  }
  if(rows.length)return{kind:'command',command:'Mi restano '+rows.join(', ')};
  return{kind:'clarify',message:'Per impostare le quantità residue indica alimento e quantità per ciascuna voce. Nessuna modifica eseguita.'};
 }
 if(negatedOperation(q))return{kind:'clarify',message:'Hai negato un’operazione, quindi non preparo modifiche. Per cambiare le scorte indica esplicitamente cosa aggiungere, togliere o impostare come totale.'};
 if(/^(?:in|nella|alla)\s+(?:dispensa|(?:lista della )?spesa)\s*[:,]?\s+(?:vorrei|desidero|mi piacerebbe)\b/i.test(q))return{kind:'clarify',message:'Vuoi aggiungere queste quantità alle scorte oppure impostarle come totale? Indica l’operazione e l’alimento per ogni quantità.'};
 const add=q.match(/^(?:aggiungi|metti|inserisci)\s+(?:anche\s+)?(.+)$/i);
 const correction=q.match(/^(?:aggiorna(?:re)?\s+e\s+)?(?:metti(?:la|lo|le|li)?|metter(?:e|la|lo|le|li)|porta(?:la|lo|le|li)?|imposta(?:la|lo|le|li)?|correggi(?:la|lo|le|li)?|aggiorna(?:la|lo|le|li)?)\s+(?:invece\s+)?(?:a\s+)?((?:\d+(?:[.,]\d+)?|zero|uno|una|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|mezzo|mezza)(?:\s*(?:g|gramm[io]|kg|chilogramm[io]|ett[io]|ml|millilitr[io]|l|litr[io]))?)(?:[.!?]|\s+(?:per\s*favore|perfavore|se\b).*)?$/i);
 const subtract=q.match(/^(?:togli(?:li|le|lo|la)?|sottrai|rimuovi)\s+(?:invece\s+)?(.+)$/i);
 if(!['pantry','shopping'].includes(kind))return correction?{kind:'clarify',message:'Indica l’alimento e l’unità della quantità da impostare; non ho un riferimento univoco.'}:null;
 if(correction){
  let targets=[];
  // Only user messages and validated operation payloads ground anaphora. Never use model prose as state.
  for(const m of [...history].reverse().slice(0,30)){if(m.role!=='user')continue;if(/\b(?:ricetta|impasto|diario|calorie|kcal|menu)\b/.test(norm(m.content))&&!/\b(?:dispensa|spesa)\b/.test(norm(m.content)))return {kind:'clarify',message:'Indica l’alimento e la destinazione della modifica: il riferimento precedente non è univoco.'};const words=tokens(m.content).map(singular);targets=entities.filter(x=>{const nt=tokens(x.name).map(singular).filter(w=>!['tipo','00','0','di','il','la'].includes(w));return nt.length&&nt.some(w=>words.includes(w));});if(targets.length)break;}
  if(!targets.length){const ids=new Set((last.payload.changes||[]).map(c=>c.foodId));targets=entities.filter(x=>ids.has(x.foodId));}
  if(targets.length!==1)return{kind:'clarify',message:'A quale alimento vuoi applicare la quantità? Ci sono più riferimenti possibili; nessuna modifica eseguita.'};
  if(kind==='shopping')return{kind:'clarify',message:'Indica la quantità da aggiungere o togliere dalla spesa per '+targets[0].name+'. Nessuna modifica eseguita.'};
  let qty=correction[1].trim();if(!/\b(?:g|gramm[io]|kg|chilogramm[io]|ett[io]|ml|millilitr[io]|l|litr[io])$/i.test(qty)){
   const unit=targets[0].unit;
   if(!unit||/^(?:ml|millilitr[io]|l|litr[io])$/i.test(unit))return{kind:'clarify',message:'Quale unità intendi per '+targets[0].name+'? Indica grammi, millilitri o pezzi.'};qty+=' g';
  }
  return{kind:'command',command:'Mi restano '+qty+' di '+targets[0].name};
 }
 if(kind==='pantry'&&/^(?:ora|adesso)\b/i.test(String(question).trim())&&/^\d/.test(q)&&['applied','pending'].includes(last?.status)&&last.payload?.changes?.every(c=>c.mode==='add')&&!/\?/.test(question)){return {kind:'command',command:'Aggiungi alla dispensa '+q};}
 if(kind==='pantry'&&/^(?:ora|adesso)\b/i.test(String(question).trim())&&/^\d/.test(q)&&! /\?/.test(question))return {kind:'clarify',message:'Vuoi aggiungere o sottrarre '+q.replace(/[.!?]+$/,'')+' dalla dispensa?'};
 if(add)return{kind:'command',command:'Aggiungi alla '+(kind==='pantry'?'dispensa':'spesa')+' '+add[1]};
 if(subtract)return{kind:'command',command:'Togli dalla '+(kind==='pantry'?'dispensa':'spesa')+' '+subtract[1]};
 return null;
}
function unresolvedMutation(question,history=[]){const t=norm(cleanCommand(question));if(/\b(?:ricett\w*|diario|kcal|calorie|menu)\b/.test(t)&&! /\b(?:dispensa|spesa)\b/.test(t))return false;if(/^(?:come|perche|cosa|che cosa|quali|quanto|quanta|quante|quanti|posso|spiegami|dimmi|non)\b/.test(t))return false;const verb=/^(?:togli\w*|rimuov\w*|elimin\w*|cancell\w*|aggiung\w*|inser\w*|mett\w*|impost\w*|aggiorn\w*|ripristin\w*|annull\w*|ripeti|rifai|riapplic\w*|ho sbagliato ad annull\w*)\b/.test(t);if(!verb)return false;const recent=history.slice(-6).some(m=>m.role==='user'&&/\b(?:dispensa|spesa|scorte)\b/.test(norm(m.content)));return /\b(?:dispensa|spesa|scorte)\b/.test(t)||recent&&recentInventoryActions(history).length>0;}
function contextualCommand(question,history=[]){const r=contextualRequest(question,history);return r?.kind==='command'?r.command:null;}
function fallbackTarget(question,history=[]){
 const q=norm(question);if(/^(?:come|perche|cosa|che cosa|quali|quanto|dove|quando|posso|si puo|e possibile)\b/.test(q)||/^(?:la |mia |la mia )?dispensa (?:e |risulta )(?:gia )?aggiornata/.test(q))return null;const context=contextualRequest(question,history),c=classify(context?.command||question);
 if(c&&['pantry','shopping'].includes(c.kind))return c.kind;
 if(context?.kind==='clarify'||context?.kind==='undo')return recentInventoryActions(history).at(-1)?.payload?.kind||'pantry';
 if(/\b(?:ricett\w*|diario|kcal|calorie|menu)\b/.test(q))return null;
 if(!/\b(?:aggiung\w*|mett\w*|inser\w*|togli\w*|rimuov\w*|elimin\w*|caric\w*|rimang\w*|rimast\w*|restan\w*|impost\w*|aggiorn\w*|sistem\w*|ho usato|ho consumato|ho finito|ho utilizzato)\b/.test(q))return null;
 const p=/\b(?:dispensa|scorte)\b/.test(q),s=/\b(?:spesa|acquisti)\b/.test(q);return p&&!s?'pantry':s&&!p?'shopping':null;
}
// V88: semantic output is a proposal, not a second parse of the original sentence.
function validateIntentV88(target,plan){
 if(!['pantry','shopping'].includes(target)||!plan||plan.kind!==target||!['write','read','clarify','other'].includes(plan.intent)||!Array.isArray(plan.items)||plan.items.length>20)return null;
 if(plan.intent!=='write')return plan.items.length===0&&typeof plan.message==='string'&&plan.message.length<=300?plan:null;
 if(!plan.items.length)return null;
 const operations=[];for(const x of plan.items){if(!x||!['add','subtract','remove','set'].includes(x.mode)||typeof x.raw!=='string'||x.raw.length>140||/[\r\n;]|\b(?:dispensa|spesa|diario|ricetta|menu)\b/i.test(x.raw)||target==='shopping'&&x.mode==='set')return null;try{const item=parseItem(x.raw,{allowMissing:x.mode==='remove',allowZero:x.mode==='set'});if(!item.name||/^(?:me ne|ne|me|lo|la|li|le|questo|quello)$/i.test(item.name))return null;}catch{ return null;}operations.push({mode:x.mode,raw:x.raw});}return {...plan,operations};
}
function semanticTargetV88(question,history=[]){const q=norm(question);if(/\b(?:ricett\w*|diario|kcal|calorie|menu)\b/.test(q))return null;const explicit=/\b(?:dispensa|scorte)\b/.test(q),shopping=/\b(?:spesa|acquisti)\b/.test(q);if(explicit!==shopping)return explicit?'pantry':'shopping';const last=recentInventoryActions(history).at(-1);const pending=history.at(-1)?.pendingInventoryV88;const recent=history.slice(-6).some(m=>m.role==='user'&&/\b(?:dispensa|scorte|spesa)\b/.test(norm(m.content)));if(!(last||pending||recent))return null;if(/^(?:come|perche|spiegami)\b/.test(q))return null;if(/\b(?:aggiung\w*|togli\w*|sottr\w*|rimuov\w*|mett\w*|usat\w*|utilizzat\w*|consumat\w*|rimast\w*|rimang\w*|restan\w*|corregg\w*|quant[ei oa]+|densita|intendevo|intendo)\b/.test(q)||pending||/^(?:ora|adesso|anzi)\b/.test(q))return pending?.target|| (last?.payload?.kind==='shopping'?'shopping':'pantry');return null;}
function semanticContextV88(history){return history.slice(-8).map(m=>({role:m.role,content:String(m.content||'').slice(0,350),...(m.role==='assistant'?{verified:(m.actions||[]).filter(a=>a.status==='applied'&&a.result?.verified===true).flatMap(a=>(a.result.changes||[]).map(c=>({name:c.name,afterGrams:c.afterGrams}))).slice(0,20),pending:m.pendingInventoryV88||null}: {})}));}
function validatePlan(question,target,plan){
 if(!['pantry','shopping'].includes(target)||!plan||plan.kind!==target||!Array.isArray(plan.items)||!plan.items.length||plan.items.length>40)return null;
 if(/(?:^|[\s,:;(])[−-]\s*\d/.test(String(question))||negatedOperation(cleanCommand(question)))return null;
 const source=' '+norm(question)+' ',verbs={add:'Aggiungi',remove:'Togli',subtract:'Togli',set:'Mi restano'},rows=[];
 const parsed=classify(question);let expected;
 // A model cannot supply the missing intent or decide which ingredients to omit.
 // If the complete requested operation is not independently recoverable, ask the
 // user to state it instead of accepting an uncheckable semantic plan.
 if(!parsed||parsed.kind!==target)return null;
 try{expected=operations(parsed).map(x=>({mode:x.mode,raw:norm(x.raw)}));}catch{return null;}
 if(!expected.length||expected.length!==plan.items.length)return null;
 for(const item of plan.items){
  if(!item||!Object.hasOwn(verbs,item.mode)||typeof item.raw!=='string'||item.raw.length>160||!norm(item.raw)||!source.includes(' '+norm(item.raw)+' ')||/\b(?:dispensa|spesa|diario|ricetta|menu)\b/i.test(item.raw))return null;
  if(target==='shopping'&&item.mode==='set')return null;
  const raw=item.raw.trim().replace(/[.!?]+$/,'');if(item.mode!=='remove'&&!/\b(?:\d|uno|una|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|mezzo|mezza)/i.test(raw))return null;
  rows.push({mode:item.mode,raw});
 }
 // Exact item coverage prevents dropped ingredients and duplicate model operations.
 for(let i=0;i<rows.length;i++){
  const e=expected[i],r=rows[i],quantity=/^(?:\d|zero\b|uno\b|una\b|un\b|due\b|tre\b|quattro\b|cinque\b|sei\b|sette\b|otto\b|nove\b|dieci\b|mezzo\b|mezza\b)/.test(e.raw)||/\s(?:\d+(?: \d+)?|zero|uno|una|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|mezzo|mezza)\s*(?:g|gramm[io]|kg|chilogramm[io]|ett[io]|ml|millilitr[io]|l|litr[io]|pezz[io]|pz)$/.test(e.raw);
  const mode=e.mode==='remove'&&quantity?'subtract':e.mode;
  if(norm(r.raw)!==e.raw||r.mode!==mode)return null;
 }
 return {kind:target,operations:rows};
}
// Compatibility serializer; new execution consumes validatePlan().operations directly.
function normalizePlan(question,target,plan){
 const validated=validatePlan(question,target,plan);if(!validated)return null;
 const rows=validated.operations,verbs={add:'Aggiungi',remove:'Togli',subtract:'Togli',set:'Mi restano'},destination=target==='pantry'?'dispensa':'spesa';
 const first=rows[0],head=first.mode==='set'?'Mi restano ':first.mode==='remove'||first.mode==='subtract'?'Togli dalla '+destination+' ':'Aggiungi alla '+destination+' ';
 return head+first.raw+rows.slice(1).map(x=>', '+verbs[x.mode]+' '+x.raw).join('');
}
function falseWrite(answer,{inventory=false}={}){
 if(String(answer||'').split(/[.!?;\n]+/).some(part=>{const t=norm(part);return /^(?:tutto |operazione |modifica )?(?:rimosso|rimossa|rimossi|rimosse|eliminato|eliminata|eliminati|eliminate|annullato|annullata|ripristinato|ripristinata|ripristinati|ripristinate|cancellato|cancellata|tolto|tolta|tolti|tolte)\b/.test(t)&&/\b(?:dispensa|scorte|spesa|archivio|diario|app)\b/.test(t)&&! /\b(?:non|mai|da) (?:eseguire|applicare|annullare|rimuovere|ripristinare)\b/.test(t);}))return true;
 const completed=/\b(?:ho|abbiamo|hai|ha)\s+(?:gia\s+|appena\s+|nuovamente\s+)?(?:aggiunto|aggiornato|salvato|registrato|rimosso|eliminato|modificato|trasferito|impostato|sovrascritto|annullato|ripristinato|applicato|eseguito|cancellato|tolto)\b/;
 if(String(answer||'').split(/[.!?;\n]+|\s+ma\s+/i).some(part=>{const t=norm(part);if(!completed.test(t)||/\b(?:non|mai)\s+(?:ho|abbiamo|hai|ha)\b/.test(t)||/^(?:se|quando)\b/.test(t))return false;return /\b(?:dispensa|scort[ae]|spesa|diario|archivio|app)\b/.test(t)||inventory&&!/\b(?:ricett\w*|variant\w*|impast\w*)\b/.test(t);}))return true;
 // Recognize actual execution claims separately from proposal claims. The UI
 // and API validate proposals against their structured action list.
 const claimed=String(answer||'').replace(/[*_`]/g,'').split(/[.!?\n;]+|\s+ma\s+/i).some(part=>{const t=norm(part);if(/\b(?:non|mai)\s+(?:(?:e|sono|ho|abbiamo|stata|stato|stati|state|ancora|gia|posso|puo|risulta)\s+){0,6}(?:annullat\w*|ripristinat\w*|applicat\w*|eseguit\w*|confermat\w*)\b/.test(t))return false;const operation=/\b(?:operazion\w*|modific\w*|dispensa|spesa|scort\w*|diario|archivio|app)\b/.test(t);if(!operation&&!inventory)return false;
 return /\b(?:ho|abbiamo)\s+(?:gia\s+)?(?:annullato|ripristinato|applicato|eseguito|confermato)\b|\b(?:e|sono)\s+(?:(?:gia|stata|stato|stati|state)\s+){0,3}(?:annullat\w*|ripristinat\w*|applicat\w*|eseguit\w*|confermat\w*)\b/.test(t)&&(operation||inventory&&!/\b(?:ricett\w*|variant\w*|impast\w*)\b/.test(t));});
 if(claimed)return true;
 const success=/\b(?:aggiunt[oaie]|aggiornat[oaie]|salvat[oaie]|registrat[oaie]|rimoss[oaie]|eliminat[oaie]|modificat[oaie]|trasferit[oaie]|impostat[oaie]|sovrascritt[oaie]|corrett[oaie])\b/i;
 return String(answer||'').split(/[.!?\n]+/).some(part=>{
  const s=part.replace(/[*_`]/g,'').trim();if(!success.test(s))return false;
  if(/\b(?:non|mai)\b[^,;:]{0,55}\b(?:ho|abbiamo|e|è|sono|hai|ha|stata|stato|stati|state)\b|\b(?:non|mai)\s+(?:ancora\s+)?(?:aggiunt|aggiornat|salvat|registrat|rimoss|eliminat|modificat|trasferit|impostat|sovrascritt|corrett)|\b(?:sar[aà]|saranno|verr[aà]|verranno)\s+(?:aggiornat|salvat|registrat|modificat|impostat|corrett)/i.test(s))return false;
  const firstPerson=/\b(?:ho|abbiamo)\s+(?:gi[aà]\s+)?(?:aggiunto|aggiornato|salvato|registrato|rimosso|eliminato|modificato|trasferito|impostato|sovrascritto|corretto)\b/i.test(s);
  const storedSubject=/\b(?:dispensa|lista della spesa|spesa|diario|archivio|scorta|scorte)\b[^.!?\n]{0,90}\b(?:aggiornat[oaie]|salvat[oaie]|modificat[oaie]|impostat[oaie]|sovrascritt[oaie]|corrett[oaie])\b/i.test(s);
  const storedWrite=storedSubject||firstPerson&&/\b(?:dispensa|spesa|scorte|diario|archivio|app)\b/i.test(s)||/\b(?:salvat[oaie]|registrat[oaie])\b[^.!?\n]{0,60}\b(?:diario|archivio|app)\b/i.test(s);
  // Updating a displayed recipe/table is not an application write. Keep this
  // distinction even when the request also mentioned the user's pantry.
  if(/\b(?:ricett\w*|porzion\w*|variante|impasto)\b/i.test(s)&&!storedWrite)return false;
  const inventoryText=inventory||/\b(?:dispensa|spesa|scort[ae]|diario|archivio|app|rimanent[ei]|rimast[oaie]|residu[oaie])\b/i.test(s);
  if(firstPerson&&(inventoryText||/\b(?:quantit[aà]|prodotto|prodotti)\b|\d+(?:[.,]\d+)?\s*(?:g|kg|ml|litri|etti|grammi)\b/i.test(s)))return true;
  if(storedWrite||inventoryText&&/\b(?:quantit[aà]|tabella)\b[^.!?\n]{0,90}\b(?:aggiornat[oaie]|salvat[oaie]|modificat[oaie]|impostat[oaie]|sovrascritt[oaie]|corrett[oaie])\b/i.test(s))return true;
  return false;
 });
}
function falseProposal(answer,{inventory=false}={}){return String(answer||'').replace(/[*_`]/g,'').split(/[.!?\n;]+|\s+ma\s+/i).some(part=>{const t=norm(part);if(/\b(?:non|mai)\s+(?:(?:e|sono|ho|abbiamo|stata|stato|stati|state|ancora|gia|posso|puo)\s+){0,6}(?:preparat\w*|creat\w*|pront\w*)\b/.test(t))return false;const stored=/\b(?:dispensa|spesa|scorte|diario|archivio|app|operazion\w*)\b/.test(t);if(!stored&&!inventory)return false;if(!stored&&/\b(?:ricett\w*|variant\w*|impast\w*)\b/.test(t))return false;return /\b(?:ho|abbiamo)\s+(?:gia\s+)?preparato\s+(?:l |la |una |un )?(?:operazion\w*|propost\w*|modific\w*|aggiornamento)\b|\b(?:operazion\w*|propost\w*|modific\w*)\b.{0,60}\b(?:pronta|preparata|creata)\b/.test(t);});}
return{unresolvedMutation,falseProposal,riceState,riceMatch,validateIntentV88,semanticTargetV88,semanticContextV88,validatePlan,contextualRequest,cleanCommand,fallbackTarget,normalizePlan,operations,readResource,contextualCommand,falseWrite,norm,cleanName,sameName,matchName,preferred,parseItem,splitItems,classify,transferSelection,applyPantry,transfer,applyShopping,amount,round};});
