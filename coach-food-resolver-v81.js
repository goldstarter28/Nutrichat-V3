/* V8.1: food identity and quantities from the local catalogue. No model calls or nutrition fabrication. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.NutriTraceCoachFoodResolverV81=api;})(typeof window!=='undefined'?window:globalThis,function(root){'use strict';
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(\d)\s+%/g,'$1%').replace(/[’']/g,' ').replace(/[^a-z0-9%]+/g,' ').trim();
const tidy=v=>String(v??'').replace(/[\u00a0\u202f]/g,' ').replace(/\s+/g,' ').trim();
const fractions={'½':'1/2','¼':'1/4','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'};
const normalizedQuantity=v=>tidy(v).replace(/[⁄∕]/g,'/').replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g,x=>fractions[x]);
const words={un:1,uno:1,una:1,due:2,tre:3,quattro:4,cinque:5,sei:6,sette:7,otto:8,nove:9,dieci:10,mezzo:.5,mezza:.5};
const amount='(?:[1-9]\\d{0,2}(?:[ \\u202f]\\d{3})+|\\d+(?:[.,]\\d+)?(?:\\s*/\\s*\\d+)?|'+Object.keys(words).join('|')+')';
const unit='(?:chilogramm[oi]|gramm[oi]|millilitr[oi]|centilitr[oi]|decilitr[oi]|litr[oi]|kg|gr|ml|cl|dl|g|l)';
const measures='(?:pezzi|pezzo|pz\\.?|unit[aà]|cucchiai[oa]?|cucchiain[oi]|teaspoons?|tablespoons?|tsp|tbsp|tazz[ea]|bicchier[ei]|fett[ea]|pizzic[oh]i?|pinch|manciat[ea]|spicch[io]|gocc[ei]|bustin[ea]|vasett[oi]|confezion[ei])';
function count(v){const s=normalizedQuantity(v).toLowerCase();if(Object.hasOwn(words,s))return words[s];const f=/^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+)$/.exec(s);const n=f?Number(f[1].replace(',','.'))/Number(f[2]):Number(s.replace(/ /g,'').replace(',','.'));return Number.isFinite(n)&&n>0?n:null;}
function quantity(v,{bare=false}={}){const s=normalizedQuantity(v),m=new RegExp('^('+amount+')\\s*('+unit+')?(?:\\s*\\([^)]*\\))?$','i').exec(s);if(!m||!m[2]&&!bare)return null;const n=count(m[1]),u=(m[2]||'g').toLowerCase();if(!n)return null;const grams=/^(?:kg|chilogramm)/.test(u)?n*1000:/^(?:g|gr|gramm)/.test(u)?n:null;if(grams!==null&&grams>10000)return null;return {grams,raw:s,estimate:false,...(grams===null?{volumeMl:n*(/^(?:l|litr)/.test(u)?1000:/^(?:dl|decilitr)/.test(u)?100:/^(?:cl|centilitr)/.test(u)?10:1)}:{})};}
// Remove handling instructions and secondary quantities, while retaining food states/grades/allergens.
function ingredientName(v){return tidy(v).replace(/\(([^()]*)\)/g,(whole,inside)=>{
 const s=norm(inside);if(/\d\s*%/.test(inside)||/\b(?:tipo|type)\s*\d/.test(s))return whole;return /^(?:a temperatura ambiente|at room temperature|circa |ca |\d)/.test(s)||/^(?:pulit[aeio]|sbucciat[aeio]|parte edibile|peso netto|edibil[ei])$/.test(s)?'':whole;
 }).replace(/\b(?:a temperatura ambiente|at room temperature)\b/gi,'').replace(/\s+/g,' ').trim();}
function parseLine(v){const originalLine=tidy(v),s=normalizedQuantity(originalLine).replace(/^[-*•]\s*/,'');let name='',q=null;
 const edible=[...s.matchAll(/\(([^()]*)\)/g)].map(m=>m[1]).filter(x=>/\b(?:pulit[aeio]|sbucciat[aeio]|edibil[ei]|nett[oa])\b/i.test(x)).map(x=>{const m=new RegExp('('+amount+')\\s*('+unit+')\\b','i').exec(x);return m?quantity(m[1]+' '+m[2]):null;}).find(x=>x?.grams>0);
 const range=new RegExp('('+amount+')\\s*[–—-]\\s*('+amount+')\\s*('+unit+')\\b','i').exec(s);if(range&&!edible)return {name:ingredientName(s.replace(range[0],'')),grams:null,raw:range[0],estimate:false,originalLine,quantityKind:'range'};
 const noQuantityNotes=s.replace(/\(([^()]*)\)/g,(whole,x)=>new RegExp('\\b'+unit+'\\b','i').test(x)&&/\d/.test(x)?'':whole);
 const suffix=new RegExp('^(.+?)\\s*[:–-]?\\s*('+amount+')\\s*('+unit+')\\.?$','i').exec(noQuantityNotes);
 const prefix=new RegExp('^('+amount+')\\s*('+unit+')\\b\\s*(?:di\\s+)?(.+)$','i').exec(noQuantityNotes);
 if(suffix){name=suffix[1];q=quantity(suffix[2]+' '+suffix[3]);}else if(prefix){name=prefix[3];q=quantity(prefix[1]+' '+prefix[2]);}
 if(q){name=ingredientName(name);const actual=edible||q;return {name,...actual,originalLine,...(edible?{massBasis:'edible-stated',assumption:'Peso edibile dichiarato: '+edible.grams+' g'+(q.grams!==edible.grams?' ('+q.grams+' g lordi indicati)':'')}:{}),quantityKind:actual.grams===null?'volume':'mass'};}
 const lead=new RegExp('^('+amount+')(?:\\s*('+measures+'))?\\s+(?:di\\s+)?(.+)$','i').exec(noQuantityNotes);
 const tail=new RegExp('^(.+?)\\s*[:–-]?\\s+('+amount+')(?:\\s*('+measures+'))?$','i').exec(noQuantityNotes);
 const m=lead?{name:lead[3],raw:[lead[1],lead[2]].filter(Boolean).join(' '),count:count(lead[1]),unit:lead[2]}:tail?{name:tail[1],raw:[tail[2],tail[3]].filter(Boolean).join(' '),count:count(tail[2]),unit:tail[3]}:null;
 if(m&&m.count&&m.count<=10000&&/[a-zà-ÿ]/i.test(m.name)&&!/\b(?:tipo|type)\s*$/i.test(m.name))return {name:ingredientName(m.name),raw:m.raw,grams:edible?.grams??null,estimate:false,count:m.count,measure:m.unit||'unità',quantityKind:m.unit?'household':'count',originalLine};
 if(edible)return {name:ingredientName(noQuantityNotes),...edible,originalLine,massBasis:'edible-stated',quantityKind:'mass'};
 return {name:ingredientName(originalLine),grams:null,raw:originalLine,estimate:false,originalLine,quantityKind:/\b(?:q\s*\.?\s*b\.?|quanto basta|to taste)\b/i.test(originalLine)?'unspecified':'unknown'};
}
const stop=new Set('di del della dei degli delle da d a al alla agli alle con in per e and of the de du des au aux le la il lo gli un una uno tipo type variety varieta'.split(' '));
const neutral=new Set('fresco fresca freschi fresche fresh raw crudo cruda crudi crude whole intero intera interi intere edibile edibili edible parte pulito pulita puliti pulite peeled sbucciata sbucciato fino fine ground polvere powder macinato macinata room temperature temperatura ambiente fluid liquido liquida liquid medium medio media medi medie small piccolo piccola large grande grandi pasteurized pastorizzato pastorizzata homogenized omogeneizzato uht sterile sterilizzato industriale industriali packed confezionato confezionata confezionati confezionate saccarosio saccharose granulated table comune common av average'.split(' '));
function stem(t){if(t.length<4||/\d/.test(t))return t;let s=t.replace(/s$/,'');return s.length>3?s.replace(/[aeio]$/,''):s;}
const tokens=v=>norm(v).replace(/([a-z])(?=\d)|([0-9])(?=[a-z])/g,'$1$2 ').replace(/\bextra\s+vergine\b/g,'extravergine').split(' ').filter(t=>t&&!stop.has(t));
function morphology(v){const s=norm(v),out=[s];const last=s.split(' ').at(-1);if(last&&last.length>=4){if(/i$/.test(last))out.push(s.slice(0,-1)+'o',s.slice(0,-1)+'e');if(/e$/.test(last))out.push(s.slice(0,-1)+'a');if(/s$/.test(last))out.push(s.slice(0,-1));}return [...new Set(out)];}
const attributes=[
 {key:'state',groups:[['cooked','cotto','cotta','cotti','cotte','bollito','bollita','bolliti','bollite','lessato','lessata','lessati','lessate','boiled','fried','fritto','fritta','roasted','arrostito','arrostita'],['raw','crudo','cruda','crudi','crude']]},
 {key:'cooking',groups:[['boiled','bollito','bollita','bolliti','bollite','lessato','lessata','lessati','lessate'],['steamed','al vapore'],['fried','fritto','fritta','fritti','fritte','deep fried','frittura'],['roasted','arrostito','arrostita','al forno','baked'],['grilled','grigliato','grigliata']]},
 {key:'dryness',groups:[['dried','dry','secco','secca','secchi','secche','disidratato','disidratata','essiccato','essiccata'],['fresh','fresco','fresca','freschi','fresche']]},
 {key:'fat',groups:[['skimmed','skim','nonfat','fat free','scremato','scremata','senza grassi','0%'],['semi skimmed','semiskimmed','partially skimmed','parzialmente scremato','parzialmente scremata'],['whole milk','full fat','intero','intera','interi','intere']]},
 {key:'grain',groups:[['wholemeal','wholegrain','whole grain','whole wheat','integrale','integrali','completo','completa'],['refined','raffinato','raffinata','white flour','tipo 00','tipo 0']]},
 {key:'form',groups:[['powder','powdered','polvere','ground','macinato','macinata'],['juice','succo','succhi'],['extract','estratto','estratti'],['concentrate','concentrato','concentrata'],['brewed','preparato','preparata','bevanda','beverage']]},
 {key:'part',groups:[['yolk','tuorlo','tuorli'],['egg white','albume','albumi'],['whole','intero','intera','interi','intere']]},
 {key:'packing',groups:[['canned','tinned','in scatola','in conserva'],['fresh','fresco','fresca','freschi','fresche']]},
 {key:'medium',groups:[['in oil','oil packed','sottolio','sott olio'],['in water','in brine','al naturale','salamoia']]},
 {key:'drain',groups:[['drained','sgocciolato','sgocciolata','sgocciolati','sgocciolate'],['undrained','non sgocciolato','non sgocciolata','with liquid','with packing liquid']]},
 {key:'sodium',groups:[['low sodium','reduced sodium','senza sodio','iposodico','iposodica','salt substitute','sostituto del sale'],['table salt','common salt','sale da cucina']]},
 {key:'sugar',groups:[['unsweetened','senza zucchero','senza zuccheri','non zuccherato','non zuccherata'],['sweetened','zuccherato','zuccherata']]}
];
const tokenKeys=new Map();for(const attr of attributes)attr.groups.forEach((group,i)=>group.filter(x=>!x.includes(' ')&&!x.includes('%')).forEach(x=>tokenKeys.set(stem(x),'@'+attr.key+i)));
// Nutrient labels qualify a percentage; translations must not hide an otherwise exact identity.
const nutrientTokenKeys=new Map([['grass','@fat-label'],['lipid','@fat-label'],['fat','@fat-label'],['fett','@fat-label']]);
const tokenKey=t=>nutrientTokenKeys.get(stem(t))||tokenKeys.get(stem(t))||stem(t);
const has=(s,p)=>s===p||s.startsWith(p+' ')||s.endsWith(' '+p)||s.includes(' '+p+' ');
const flagCache=new Map();
function flags(v){let s=norm(v);if(flagCache.has(s))return flagCache.get(s);const out={};for(const a of attributes){const matches=a.groups.flatMap((g,i)=>g.filter(p=>has(s,p)||p.split(' ').length===2&&p.split(' ').every(w=>!stop.has(w)&&!['non','senza','without','no','with','in'].includes(w)&&has(s,w))).map(p=>({i,p}))).sort((a,b)=>b.p.length-a.p.length);if(matches.length)out[a.key]=matches[0].i;}if(out.cooking!==undefined&&out.state===undefined)out.state=0;if(flagCache.size>=12000)flagCache.delete(flagCache.keys().next().value);flagCache.set(s,out);return out;}
function compound(v){return /\+|(?:^|[^\p{L}\p{N}])(?:oppure|o)\s+\p{L}/iu.test(v)||/\b\d+\s+[^,]+\s+e\s+\d+\b/.test(v);}
function candidateText(c){return [c?.name,c?.name_en,c?.officialName].filter(Boolean).join(' ');}
// Spelling overlap is a search hint, not proof of an ingredient's identity.
// Accent folding turns Portuguese «cação» (a fish) into cacao: retain original
// spellings for family evidence and category metadata as a contradiction check.
const identityText=v=>String(v??'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function categoryConflict(c,family){
 const category=norm(c?.category||c?.masterCategory||'');
 return ['cocoa','pasta','rice'].includes(family)&&/\b(?:fish|fishes|seafood|peixe|peixes|pesce|pesci|meat|carne|carnes|poultry|mixed dishes|prepared dishes)\b/.test(category);
}
function plainStaple(name){
 const ts=tokens(name);if(/^(?:raw|dry|boiled|cooked)$/.test(ts[0])&&['pasta','riso','rice'].includes(ts[1]))ts.push(ts.shift());const head=ts[0];if(!['pasta','riso','rice'].includes(head))return null;
 const vocabulary=new Set((head==='pasta'?'pasta semola grano duro durum wheat flour':'riso rice bianco brillato polished').split(' '));
 for(const word of 'bianca bianco white plain regular normale comune classica gialla giallo quella piu crudo cruda raw secco secca dry dried cotto cotta bollito bollita lessato lessata cooked boiled acqua water distilled distillata no salt sale senza aggiunta salted unsalted drained scolato scolata sgocciolato sgocciolata'.split(' '))vocabulary.add(word);
 if(ts.some(t=>!vocabulary.has(t)))return null;
 const cooked=ts.some(t=>/^(?:cotto|cotta|bollito|bollita|lessato|lessata|cooked|boiled)$/.test(t));
 const raw=ts.some(t=>/^(?:crudo|cruda|raw)$/.test(t));
 if(cooked&&raw)return null;
 return {family:head==='pasta'?'pasta':'rice',state:cooked?'cooked':'raw',...(ts.some(t=>t==='semola'||t==='durum')?{grain:'durum'}:{})};
}
function stapleCandidate(name,c){
 const requested=plainStaple(name);if(!requested||categoryConflict(c,requested.family))return false;
 const names=[c?.name,c?.name_en,c?.officialName].filter(Boolean),profiles=names.map(plainStaple).filter(Boolean);
 // Loose aliases cannot overrule the official product or its preparation state.
 if(!profiles.length||profiles.some(p=>p.family!==requested.family||p.state!==requested.state))return false;
 if(requested.grain&&!profiles.some(p=>p.grain===requested.grain))return false;
 return names.every(n=>!!plainStaple(n));
}
function selectStaple(name,rows){
 const requested=plainStaple(name);if(!requested)return null;
 const hits=new Map();for(const row of rows||[]){if(row.relatedOnly||!stapleCandidate(name,row))continue;const id=row.foodId||row.id;if(id)hits.set(id,row);}
 if(hits.size===1)return [...hits.values()][0];
 const exact=[...hits.values()].filter(row=>[row.name,row.name_en,row.officialName].some(n=>norm(n)===norm(name)));
 if(exact.length===1)return exact[0];
 const canonical=requested.family==='pasta'?(requested.state==='raw'?'pasta raw':'pasta plain cooked'):(requested.state==='raw'?'rice polished raw':'rice boiled');
 const defaults=[...hits.values()].filter(row=>[row.name,row.name_en,row.officialName].some(n=>norm(n)===canonical));
 return defaults.length===1?defaults[0]:null;
}
function cocoaPowder(name){return /^(?:cacao|cocoa|kakao)(?: (?:amaro|bitter|powder|polvere|in|senza|zucchero|zuccheri|unsweetened))*$/.test(identityText(name));}
function cocoaCandidate(c){
 if(categoryConflict(c,'cocoa'))return false;
 const text=identityText(candidateText(c));
 return /\b(?:cacao|cocoa|kakao)\b/.test(text)&&/\b(?:powder|polvere)\b/.test(text)&&!/\b(?:beverage|drink|bevanda|milk|latte|baby|instant|butter|burro|beans|chicchi|mass|massa|sweetened|zuccherato|zuccherata|cake|torta|biscuit|cookie|balls|porridge|meringue|nesquik)\b/.test(text)&&!/\b(?:with sugar|con zucchero)\b/.test(text);
}
// Names of distinct cultured products are identity constraints, not nutritional synonyms.
// Apply the same constraint to local matching, cached choices and semantic suggestions.
const culturedProducts=[['yogurt','yoghurt','yogourt','jogurt'],['skyr'],['kefir','kefyr'],['quark','quarg']];
function culturedProduct(v){const s=norm(v),found=culturedProducts.map((words,i)=>words.some(word=>has(s,word))?i:-1).filter(i=>i>=0);return found.length===1?found[0]:found.length?-2:-1;}
// Product identity gates are independent of nutritional similarity. In particular chemical leaveners are not interchangeable.
function family(v){const q=norm(v);if(/\b(?:baking powder|raising agent|lievito (?:chimico|istantaneo|in polvere|per dolci)|levure chimique|backpulver)\b/.test(q))return 'chemical-leavener';if(/\b(?:baking soda|bicarbonat\w*|sodium hydrogen carbonate)\b/.test(q))return 'bicarbonate';if(/\b(?:yeast|lievito di birra|lievito fresco|lievito secco|lievito alimentare)\b/.test(q))return 'yeast';if(/\b(?:panna|cream|creme)\b/.test(q)&&/\b(?:da montare|liquid\w*|whipping cream|heavy cream|cream whipping|creme fraiche liquide|panna fresca)\b/.test(q))return 'liquid-cream';return '';}
function familyCompatible(name,c){const f=family(name),q=norm(candidateText(c));if(f==='chemical-leavener')return family(q)==='chemical-leavener'&&!/\b(?:soda|bicarbonat\w*|yeast|dough|pastry|cake|low sodium|reduced sodium|iposodic\w*)\b/.test(q);if(f==='bicarbonate')return family(q)==='bicarbonate';if(f==='yeast')return family(q)==='yeast'&&!/\b(?:dough|cake|pudding|pastry)\b/.test(q);if(f==='liquid-cream')return /\b(?:panna|cream|creme)\b/.test(q)&&!/\b(?:whipped|montata|montato|sweetened|zuccherat\w*|ice cream|gelato|sour cream|panna acida|cream cheese|formaggio|powder|polvere|sauce|salsa|soup|zuppa|biscuit|cake|chocolate|cioccolato|yogurt|yoghurt)\b/.test(q)&&(/\b(?:whipping|heavy|liquid\w*|fresc\w*|da montare|double cream|cream double|cream 30|cream 35|cream 36|cream 38|cream 40)\b/.test(q)||/^(?:cream|panna)(?:\s+(?:milk|latte|pasteurized|pastorizzata|uht|fresh|fresca|fluid|liquid))*$/.test(q));return true;}
function compatible(name,c,{queries=[],strict=false}={}){
 name=ingredientName(name);
 if(!c||!c.id||!c.name||compound(name)||!familyCompatible(name,c))return false;
 const staple=plainStaple(name);if(staple&&!stapleCandidate(name,c))return false;
 const cocoa=cocoaPowder(name);if(cocoa&&!cocoaCandidate(c))return false;
 const q={...flags(name)},t={...flags(candidateText(c))};if(family(name)==='chemical-leavener'){delete q.form;delete t.form;}
 if(staple){q.state=staple.state==='cooked'?0:1;delete q.dryness;delete t.dryness;}
 if(cocoa){q.form=0;delete q.sugar;delete t.sugar;}
 const product=culturedProduct(name);if(product===-2||product>=0&&culturedProduct(candidateText(c))!==product)return false;
 for(const [k,v] of Object.entries(q)){if(t[k]!==undefined&&t[k]!==v)return false;if(strict&&(['grain','form','cooking','medium','drain','sodium','sugar'].includes(k)||['state','dryness','packing'].includes(k)&&v===0||k==='fat'&&v!==2||k==='part'&&v!==2)&&t[k]===undefined)return false;}
 // An unqualified ingredient must not become a concentrate, isolated part, cooked/dried food or compound dish.
 if(q.cooking===undefined&&t.cooking===2||q.sodium===undefined&&t.sodium===0||q.state===undefined&&t.state===0||q.dryness===undefined&&t.dryness===0||q.form===undefined&&t.form!==undefined&&t.form!==4||q.part===undefined&&t.part!==undefined&&t.part!==2)return false;
 const qhead=tokens(name)[0],ns=[c.name,c.name_en,c.officialName].filter(Boolean),st=stem(qhead||'');
 if(qhead&&ns.some(n=>tokens(n).includes(qhead))&&!ns.some(n=>tokens(n)[0]===qhead||tokens(name).length>1&&tokens(n).length<=tokens(name).length))return false;
 // Numeric grades and percentages carry identity: 00 must not disappear into generic flour.
 const grades=norm(String(name).replace(/\d+(?:[.,]\d+)?\s*%/g,'')).match(/\b(?:00|0|1|2)\b(?!\s*%)/g)||[];
 if(grades.length){const ct=norm(candidateText(c));if(!grades.every(g=>has(ct,g)))return false;}
 const percentages=(String(name).match(/\b\d+(?:[.,]\d+)?\s*%/g)||[]).map(x=>Number(x.replace('%','').replace(',','.').trim())),candidatePercent=(candidateText(c).match(/\b\d+(?:[.,]\d+)?\s*%/g)||[]).map(x=>Number(x.replace('%','').replace(',','.').trim()));if(percentages.length&&candidatePercent.length&&!percentages.every(p=>candidatePercent.includes(p)))return false;if(strict&&percentages.length&&!candidatePercent.length&&!(percentages.every(p=>p===0)&&t.fat===0))return false;
 return true;
}
const indexes=new WeakMap();
function revision(c){const m=c?.manifest||{};return [m.runtime_version,m.version,m.generated_at,m.food_count,c?.index?.length].join('|');}
function catalogue(c){if(!Array.isArray(c?.index)||!c.index.length)return null;let x=indexes.get(c.index);const rev=revision(c);if(x?.revision===rev)return x;
 x={revision:rev,rows:[],byId:new Map(),postings:new Map(),cache:new Map()};
 for(const row of c.index){const names=[row.name,row.name_en,...(row.aliases||[]).filter(a=>String(a).length<100)].filter(Boolean),entry={row,names,primary:[row.name,row.name_en].filter(Boolean).map(norm),tokenSets:names.map(n=>new Set(tokens(n).map(tokenKey)))};x.rows.push(entry);x.byId.set(String(row.id),entry);for(const tok of new Set(entry.tokenSets.flatMap(s=>[...s]))){if(!x.postings.has(tok))x.postings.set(tok,[]);x.postings.get(tok).push(entry);}}
 indexes.set(c.index,x);return x;
}
function variants(name,c){const cleaned=ingredientName(name),out=[],seen=new Set();function add(text,kind='equivalent'){const n=norm(text);if(!n||seen.has(n))return;seen.add(n);out.push({text:tidy(text),kind});}
 add(cleaned);
 const staple=plainStaple(cleaned);if(staple){for(const alias of staple.family==='pasta'?(staple.state==='raw'?['Pasta, raw','Pasta di semola','Pasta, dry, regular, raw']:['Pasta, plain, cooked','Pasta cotta']):(staple.state==='raw'?['Rice polished, raw','Riso brillato']:['Rice boiled','Riso cotto']))add(alias);}
 if(cocoaPowder(cleaned)){add('Cacao amaro, in polvere');add('Cocoa powder, unsweetened');add('Cocoa powder, without sugar');}
 const culinaryAliases=[[/^maizena(?: amido di mais)?$/i,['amido di mais','corn starch','maize starch']], [/^(?:olio (?:evo|e v o)|evo)$/i,['olio extravergine di oliva','extra virgin olive oil']], [/^fecola$/i,['fecola di patate','potato starch']], [/^ceci (?:lessati|bolliti|cotti)$/i,['ceci cotti','chickpeas boiled','chickpeas cooked']], [/^(?:albumi|albume)(?: d uovo)?$/i,['albume','egg white raw','egg white']]];for(const [re,aliases] of culinaryAliases)if(re.test(norm(cleaned)))for(const alias of aliases)add(alias);if(family(cleaned)==='chemical-leavener'){add('baking powder');add('lievito chimico');add('raising agent');}if(family(cleaned)==='liquid-cream'){add('whipping cream');add('heavy cream');add('panna da montare');add('cream whipping');add('cream','generic');}for(const s of root.NutriTracePortionLearningV731?.searchNames?.(cleaned)||[])add(s);
 const lexical=phrase=>{for(const form of morphology(phrase)){for(const v of c?.lexicon?.variants?.(form,5)||[])add(v);}};
 lexical(cleaned);
 // Purpose/handling suffixes may yield a query, never override an incompatible match.
 const withoutPurpose=cleaned.replace(/\s+per\s+[^(),]+$/i,'');if(withoutPurpose!==cleaned){const known=root.NutriTracePortionLearningV731?.equivalences?.(withoutPurpose);add(withoutPurpose,known?'equivalent':'generic');for(const s of root.NutriTracePortionLearningV731?.searchNames?.(withoutPurpose)||[])add(s,known?'equivalent':'generic');}
 const ts=tokens(cleaned);const modifiers=ts.slice(1).filter(t=>!neutral.has(t));
 if(ts.length){for(const form of morphology(ts[0]))for(const term of c?.lexicon?.variants?.(form,5)||[]){add([term,...ts.slice(1)].join(' '),'translated-head');if(ts.length>1)add(term,'generic');}}
 // Component-preserving reordering and known modifiers work without a food-specific exception list.
 for(const v of out.slice()){const simplified=tokens(v.text).filter(t=>!neutral.has(t)).join(' ');if(simplified&&simplified!==norm(v.text))add(simplified,'generic');}
 return out.slice(0,24);
}
function asCandidate(row,extra={}){return {id:'db:'+row.id,name:String(row.name),name_en:String(row.name_en||''),aliases:(row.aliases||[]).filter(x=>String(x).length<100).slice(0,5),source:'Master DB',category:row.category||'',hasNutrition:row.mc>0||row.core===true,...extra};}
function rank(name,c){const index=catalogue(c);if(!index)return [];const vs=variants(name,c),pool=new Set();for(const v of vs){const meaningful=tokens(v.text).filter(t=>!tokenKey(t).startsWith('@')&&!neutral.has(t)&&!/^\d+$/.test(t)),keys=(meaningful.length?meaningful:tokens(v.text)).map(tokenKey);for(const t of keys)for(const e of index.postings.get(t)||[])pool.add(e);}
 const out=[];for(const e of pool){const candidate=asCandidate(e.row);if(!compatible(name,candidate))continue;let best=null;
  for(const v of vs){const qt=tokens(v.text).map(tokenKey);if(!qt.length)continue;const qset=new Set(qt),qhead=qt[0];for(let j=0;j<e.names.length;j++){
   const nts=tokens(e.names[j]),ct=nts.map(tokenKey),cset=e.tokenSets[j],hit=qt.filter(t=>cset.has(t)).length;if(!hit)continue;
   const exact=norm(v.text)===norm(e.names[j]),all=hit===qset.size,head=ct[0]===qhead||qt.length>1&&ct.length<=qt.length+2&&cset.has(qhead)||/^(?:spices|spezie|beverages|bevande)$/.test(nts[0]||'')&&ct[1]===qhead,primary=j<2;
   const extra=nts.filter(t=>!qset.has(tokenKey(t))&&!neutral.has(t));
   const neutralMissing=qt.filter(t=>!cset.has(t)).every(t=>[...neutral].some(w=>tokenKey(w)===t));
   let score=(exact?500:all?330:hit/qt.length*130)+(head?60:-100)-(extra.length*16)+(primary?15:0)+(v.kind==='generic'?-45:0)+(primary&&norm(name)===norm(e.names[j])?80:0);
   if(!all&&!neutralMissing)score-=100;
   const safe=(exact||all&&head&&(extra.length===0||qt.length>1&&extra.length<=1))&&primary&&(v.kind!=='generic'||norm(name)===norm(v.text)||tokens(name).filter(t=>!neutral.has(t)&&!stop.has(t)).every(t=>cset.has(tokenKey(t))));
   if(!best||score>best.score)best={score,safe,query:v.text,kind:v.kind,extra:extra.length};
  }}
  if(best&&best.score>75)out.push({...candidate,...best});
 }
 out.sort((a,b)=>b.score-a.score||Number(b.safe)-Number(a.safe)||Number(index.byId.get(b.id.slice(3)).row.sc||0)-Number(index.byId.get(a.id.slice(3)).row.sc||0)||String(a.id).localeCompare(String(b.id)));
 return out.slice(0,12);
}
function mass(item,candidate,c){if(Number.isFinite(item.grams)&&item.grams>0)return null;const p=item.quantityKind==='count'&&Number.isFinite(item.count)?item:parseLine(item.originalLine||item.raw+' '+item.name);if(p.quantityKind==='count'&&p.count>0){const vs=variants(item.name,c).map(v=>norm(v.text)),rows=(c?.portions?.items||[]).filter(x=>x.kind==='natural_unit'&&[x.canonicalName,...(x.aliases||[])].some(n=>vs.includes(norm(n))));
  for(const row of rows){if(!compatible(row.canonicalName,{...candidate,id:candidate.id||'db:portion'}))continue;const aliases=[row.canonicalName,...(row.aliases||[])].map(norm),names=[candidate.name,candidate.name_en].map(norm);if(!names.some(n=>aliases.some(a=>n===a||tokens(n).filter(t=>!neutral.has(t)).every(t=>tokens(a).some(w=>stem(w)===stem(t))))))continue;
   const size=/\b(?:grand[ei]|large)\b/i.test(item.originalLine||'')?'large':/\b(?:piccol[aeio]|small)\b/i.test(item.originalLine||'')?'small':row.defaultSize||'medium',value=row.sizes?.[size];if(!(value?.grams>0)||value.autoApply===false)continue;const grams=Math.round(value.grams*p.count*100)/100;if(grams>10000)continue;return {grams,estimate:true,assumption:p.count+' × '+value.grams+' g edibili, stima del catalogo porzioni ('+(row.source?.name||'riferimento locale')+')',massSource:'catalogue'};
  }
 }
 return null;}
async function match(item,lookup,{catalog:c}={}){const index=catalogue(c),name=ingredientName(item.name);if(!index)return null;if(compound(name))return {selectedId:'',candidates:[],assumption:'La riga contiene alternative o più ingredienti: servono quantità distinte.',searchName:name,attempts:0};
 let personal=null;if(typeof lookup==='function'){try{const local=await lookup({...item,name});personal=(local?.candidates||[]).find(x=>String(x.id).startsWith('archive:')&&x.id===local.selectedId&&norm(x.name)===norm(name)&&compatible(name,x))||null;}catch{}}
 if(personal)return {selectedId:personal.id,candidates:[personal],assumption:'Etichetta dell’alimento salvato nel tuo archivio.',searchName:name,attempts:1};
 const remembered=index.cache.get(norm(name));if(remembered){const entry=index.byId.get(remembered.id);if(entry&&compatible(name,asCandidate(entry.row))){const candidate=asCandidate(entry.row);return {selectedId:candidate.id,candidates:[candidate],assumption:remembered.assumption,searchName:name,attempts:0,cacheHit:true,mass:mass(item,candidate,c)};}index.cache.delete(norm(name));}
 const candidates=rank(name,c);let selected=candidates.find(x=>x.safe&&(index.byId.get(x.id.slice(3)).row.mc>0||index.byId.get(x.id.slice(3)).row.core))||null,assumption='';
 // Existing confirmed catalogue equivalences are stronger than spelling overlap.
 if(!selected){selected=candidates.find(x=>root.NutriTracePortionLearningV731?.equivalent?.(name,x))||null;}if(!selected&&family(name)==='liquid-cream')selected=candidates.find(x=>x.hasNutrition&&familyCompatible(name,x)&&/\b(?:whipping|heavy|liquid\w*|da montare|fresc\w*)\b/.test(norm(candidateText(x))))||null;if(family(name)==='chemical-leavener'||family(name)==='liquid-cream'){for(const candidate of candidates){if(candidate.hasNutrition&&familyCompatible(name,candidate))candidate.safe=true;}if(!selected)selected=candidates.find(x=>x.safe&&x.hasNutrition)||null;}
 if(selected&&(selected.kind==='generic'||selected.extra>0||family(name)==='liquid-cream'||cocoaPowder(name)||plainStaple(name)))assumption='Riferimento del DB usato per '+name+': '+selected.name+'. Le specifiche non dichiarate restano un’assunzione.';
 if(selected){remember(item,selected,{catalog:c,assumption});const pos=candidates.findIndex(x=>x.id===selected.id);if(pos>0)candidates.unshift(...candidates.splice(pos,1));}
 return {selectedId:selected?.id||'',candidates,assumption,searchName:name,attempts:0,mass:selected?mass(item,selected,c):null};
}
function remember(item,candidate,{catalog:c,assumption=''}={}){const index=catalogue(c);if(!index||!/^db:/.test(candidate?.id||''))return false;const id=candidate.id.slice(3);if(!index.byId.has(id)||!compatible(item.name,candidate))return false;if(index.cache.size>=400)index.cache.delete(index.cache.keys().next().value);index.cache.set(norm(ingredientName(item.name)),{id,assumption:tidy(assumption).slice(0,220)});return true;}
return {norm,normalizedQuantity,quantity,ingredientName,parseLine,plainStaple,stapleCandidate,selectStaple,compatible,compound,variants,rank,match,mass,remember,revision};
});
