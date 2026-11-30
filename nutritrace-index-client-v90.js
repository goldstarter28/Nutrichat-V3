/* Indice NutriTrace A–E V9.1. Stable V90 interface, separate read-only archive. */
(function(root){
'use strict';
const NAME='Indice NutriTrace A–E';
const DISCLAIMER='Indice NutriTrace A–E: classificazione indicativa, anche stimata, ispirata alla metodologia Nutri-Score. Non costituisce un Nutri-Score ufficiale.';
const FIELDS=Object.freeze(['kcal','energyKj','protein','fat','carbs','sugar','saturatedFat','fiber','salt']);
const METHODS=['calculated','calculated-partial','estimated'];
const STATUSES=['calculated','bounded','estimated','excluded','insufficient','incoherent'];
const CATEGORIES=['general','cheese','red-meat','fats-nuts-seeds','beverage'];
const TEXT_FIELDS=new Set(['reason','ruleId','source','assumption']);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const number=v=>{const n=typeof v==='number'?v:typeof v==='string'&&/^[-+]?\d+(?:[.,]\d+)?$/.test(v.trim())?Number(v.trim().replace(',','.')):NaN;return Number.isFinite(n)?n:null;};
const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const revisionOf=m=>m&&[m.runtime_version||m.schema||'v1',m.built_at||'',m.numeric_values||''].join('|');
const validGrade=v=>typeof v==='string'&&/^[A-E]$/.test(v);
const unavailable=p=>p?.quarantined===true||String(p?.grade||'').toUpperCase()==='D'||/quarantin|conflict|^nd$|trace|present_unknown/i.test(String(p?.status||'')+' '+String(p?.warning||''));
const estimated=p=>p?.estimated===true||p?.aiEstimate===true||/\bestimat(?:e|ed)\b|\bimputed\b|\bai(?:[_ -]?estimate)?\b/i.test([p?.method,p?.status,p?.reliability,p?.source].filter(Boolean).join(' '));
const equal=(a,b)=>a===null||b===null?a===b:Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(a),Math.abs(b));
let current=null,revision=0;
const listeners=new Set();
function emit(){revision++;for(const fn of [...listeners])try{fn(revision);}catch(_){}}
function clear(){if(current){current=null;emit();}return false;}
function validRow(row){
 if(!row||typeof row!=='object'||Array.isArray(row)||!STATUSES.includes(row.status))return false;
 if(row.grade!==null&&!validGrade(row.grade)||row.method!==null&&!METHODS.includes(row.method))return false;
 if(row.category!==null&&!CATEGORIES.includes(row.category))return false;
 if(row.score!==null&&!Number.isFinite(row.score))return false;
 if(!Array.isArray(row.missing)||row.missing.some(v=>typeof v!=='string')||!Array.isArray(row.assumptions))return false;
 if(row.assumptions.some(a=>!a||typeof a.field!=='string'||typeof a.ruleId!=='string'||typeof a.reason!=='string'))return false;
 if(!row.reference||typeof row.reference.officialName!=='string'||!row.reference.values||!Array.isArray(row.reference.blocked))return false;
 if(FIELDS.some(k=>!own(row.reference.values,k)||row.reference.values[k]!==null&&(!Number.isFinite(row.reference.values[k])||row.grade&&row.reference.values[k]<0)))return false;
 if(row.reference.blocked.some(k=>!FIELDS.includes(k)))return false;
 if(row.grade){
  if(row.reference.blocked.length||!row.method||['excluded','insufficient','incoherent'].includes(row.status))return false;
  if(row.method==='estimated'&&row.status!=='estimated'||row.method==='calculated-partial'&&row.status!=='bounded'||row.method==='calculated'&&row.status!=='calculated')return false;
 }else if(row.method!==null)return false;
 if(row.range!==null&&row.range!==undefined){const range=row.range;if(!Array.isArray(range.grades)||range.grades.some(g=>!validGrade(g))||!Number.isFinite(range.minimumScore)||!Number.isFinite(range.maximumScore)||range.minimumScore>range.maximumScore)return false;if(row.grade&&!range.grades.includes(row.grade))return false;}
 return true;
}
// Production rows share immutable result templates; references remain specific to each food.
function decodedRow(bundle,id){
 const stored=bundle.byId?.[String(id)];if(bundle.encoding!=='templates-v1')return stored;
 if(!Array.isArray(stored)||stored.length!==FIELDS.length+3||!Number.isInteger(stored[0])||stored[0]<0||stored[0]>=bundle.templates.length||typeof stored[1]!=='string')return null;
 const blocked=stored[FIELDS.length+2];if(!Number.isInteger(blocked)||blocked<0||blocked>=(1<<FIELDS.length))return null;
 return {...bundle.templates[stored[0]],reference:{officialName:stored[1],values:Object.fromEntries(FIELDS.map((key,i)=>[key,stored[i+2]])),blocked:FIELDS.filter((key,i)=>blocked&(1<<i))}};
}
// Only explicitly named text properties use dictionary indices. Nutrient values,
// ranges, donor IDs, references and compact row indices retain their own types.
function templateTexts(value,texts,write=false,requireWritable=false,ancestors=new Set(),depth=0){
 if(!value||typeof value!=='object')return true;
 if(depth>64||ancestors.has(value))return false;ancestors.add(value);
 for(const key of Object.keys(value)){
  const item=value[key];
  if(TEXT_FIELDS.has(key)&&typeof item==='number'){
   if(!texts||!Number.isSafeInteger(item)||item<0||item>=texts.length||requireWritable&&Object.getOwnPropertyDescriptor(value,key)?.writable!==true){ancestors.delete(value);return false;}
   if(write)value[key]=texts[item];
  }else if(TEXT_FIELDS.has(key)&&item!==null&&typeof item!=='string'&&typeof item!=='object'&&typeof item!=='boolean'){ancestors.delete(value);return false;}
  if(item&&typeof item==='object'&&!templateTexts(item,texts,write,requireWritable,ancestors,depth+1)){ancestors.delete(value);return false;}
 }
 ancestors.delete(value);return true;
}
function previewTextRow(row,texts){
 if(!row||!texts)return row;
 const text=value=>typeof value==='number'?texts[value]:value;
 return {...row,ruleId:text(row.ruleId),reason:text(row.reason),assumptions:Array.isArray(row.assumptions)?row.assumptions.map(a=>a&&typeof a==='object'?{...a,ruleId:text(a.ruleId),reason:text(a.reason)}:a):row.assumptions};
}
function register(bundle,manifest,options={}){
 if(!manifest||bundle?.schema!=='nutritrace-index-v90'||bundle.version!==1||!['9.0.0','9.1.0'].includes(bundle.methodVersion)||bundle.algorithm!=='2023'||bundle.manifestRevision!==revisionOf(manifest)||!/^[a-f0-9]{64}$/i.test(bundle.sourceFingerprint||'')||!bundle.sourceFiles||!bundle.byId||typeof bundle.byId!=='object'||Array.isArray(bundle.byId))return clear();
 if(bundle.encoding!==undefined&&bundle.encoding!=='templates-v1')return clear();if(bundle.encoding==='templates-v1'&&(!Array.isArray(bundle.templates)||!bundle.templates.length||bundle.templates.length>100000||JSON.stringify(bundle.valueFields)!==JSON.stringify(FIELDS)))return clear();
 const adopt=options?.takeOwnership===true,hasTexts=own(bundle,'textEncoding')||own(bundle,'texts');
 if(hasTexts&&(bundle.encoding!=='templates-v1'||bundle.textEncoding!=='dictionary-v1'||!Array.isArray(bundle.texts)||bundle.texts.length>1000000))return clear();
 const texts=hasTexts?bundle.texts:null;if(texts)for(const text of texts)if(typeof text!=='string')return clear();
 if(texts&&adopt&&['textEncoding','texts'].some(key=>Object.getOwnPropertyDescriptor(bundle,key)?.configurable!==true))return clear();
 if(bundle.encoding==='templates-v1'&&bundle.templates.some(template=>!template||typeof template!=='object'||Array.isArray(template)||!templateTexts(template,texts,false,adopt)))return clear();
 const ids=Object.keys(bundle.byId);if(!Number.isInteger(Number(manifest.food_count))||Number(manifest.food_count)<1||ids.length!==Number(manifest.food_count)||ids.length>100000||ids.some(id=>['__proto__','prototype','constructor'].includes(id)||!validRow(previewTextRow(decodedRow(bundle,id),texts))))return clear();
 // The default preserves caller ownership. Fresh, private fetch payloads can be adopted
 // explicitly to avoid retaining a second full archive in memory; both paths freeze deeply.
 // No writes to Master or localStorage.
 let copy;try{copy=adopt?bundle:JSON.parse(JSON.stringify(bundle));}catch(_){return clear();}
 if(texts){for(const template of copy.templates)if(!templateTexts(template,copy.texts,true))return clear();delete copy.textEncoding;delete copy.texts;}
 if(ids.some(id=>!validRow(decodedRow(copy,id))))return clear();
 const frozen=new WeakSet(),freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)&&!frozen.has(value)){frozen.add(value);Object.values(value).forEach(freeze);Object.freeze(value);}return value;};current=freeze(copy);emit();return true;
}
function resultFor(row,options={}){
 const include=options.includeEstimates!==false,estimated=row.method==='estimated';
 return {grade:row.grade,method:row.method,version:'2023',system:'nutritrace-index-v90',systemName:NAME,methodVersion:current.methodVersion,source:'NutriTrace · archivio derivato V'+current.methodVersion,sourceFingerprint:current.sourceFingerprint,category:row.category,score:row.score,missing:row.missing,unresolved:row.unresolved||row.missing,diagnostics:row.diagnostics||[],assumptions:row.assumptions,range:row.range||null,bounded:row.method==='calculated-partial',status:row.status,ruleId:row.ruleId,estimated,comparable:!!row.grade&&(!estimated||include),reason:[row.reason,estimated&&!include?'Stima visibile, esclusa dalla media.':null].filter(Boolean).join(' ')||null};
}
function lookup(id,manifest,options={}){if(!current||manifest&&revisionOf(manifest)!==current.manifestRevision)return null;const row=own(current.byId,String(id))?decodedRow(current,String(id)):null;return row?resultFor(row,options):null;}
function resolveFood(food,options={}){
 if(!current||!food||!food.masterId||food.demoSynthetic===true||String(food.masterVersion||'')!==current.manifestRevision)return null;
 const row=own(current.byId,String(food.masterId))?decodedRow(current,String(food.masterId)):null;if(!row)return null;
 const q61=food.qualityV61||{},q73=food.qualityV73||{};
 // A reported grade or manual assessment retains its existing explicit provenance.
 if(['nutriScore','nutriScoreNumeric','nutriScoreVersion'].some(k=>q61[k]!==undefined&&q61[k]!==null&&q61[k]!=='')||q61.scoreEstimated===true||q61.scoreInput&&Object.keys(q61.scoreInput).length||q61.estimateV611?.scoreEstimate||Object.keys(q73).some(k=>k!=='sourceCategory'))return null;
 if(food.brand||String(food.ingredients||'').trim()||!norm(food.officialName)||norm(food.officialName)!==norm(row.reference.officialName))return null;
 const base=number(food.servingGrams);if(!(base>0))return null;
 for(const key of FIELDS){const n=number(food.label?.[key]),value=n===null?null:n*100/base,p=food.labelProvenance?.[key];if(!equal(value,row.reference.values[key]))return null;if(unavailable(p)&&!row.reference.blocked.includes(key)||estimated(p))return null;}
 return resultFor(row,options);
}
function subscribe(fn){if(typeof fn!=='function')return()=>{};listeners.add(fn);return()=>listeners.delete(fn);}
const api={NAME,DISCLAIMER,FIELDS,revisionOf,number,register,clear,lookup,resolveFood,subscribe,get revision(){return revision;},get ready(){return !!current;},get manifestRevision(){return current?.manifestRevision||null;},get sourceFingerprint(){return current?.sourceFingerprint||null;}};
root.NutriTraceIndexV90=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
