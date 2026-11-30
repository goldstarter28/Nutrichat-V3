'use strict';
// Pure build-time calculations. No network, persistent writes, or generated nutrient changes.
const Q=require('../nutrition-intelligence-v61.js');
const F=require('../food-quality-v73.js');
const FIELDS=['kcal','energyKj','protein','fat','carbs','sugar','saturatedFat','fiber','salt'];
const REQUIRED=['sugar','saturatedFat','salt','protein','fiber'];
const MACROS={kcal:['energy_kcal'],energyKj:['energy_kj'],protein:['protein'],fat:['fat_total'],carbs:['carbohydrate_available','carbohydrate_total'],sugar:['sugars_total'],saturatedFat:['fat_saturated'],fiber:['fiber'],salt:['salt']};
const GRADES=['A','B','C','D','E'];
const STATUS=new Set(['available','available_outlier_excluded','available_zero_conflict','logical_zero']);
const unsafe=p=>p?.quarantined===true||p?.grade==='D'||/quarantin|conflict/.test(String(p?.status||'')+' '+String(p?.warning||''));
const estimated=p=>p?.estimated===true||/\b(?:estimated|imputed|ai|ai-estimate)\b/i.test(String(p?.method||'')+' '+String(p?.reliability||''));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const round=v=>Math.round(v*1e9)/1e9;

function sourceFood(row,detail,manifest){
 const food={id:String(row.id),masterId:row.id,masterVersion:manifestRevision(manifest),name:row.name||row.name_en,officialName:row.name_en||row.name,masterCategory:row.category,servingGrams:100,label:{},labelProvenance:{},qualityV73:{sourceCategory:row.category},sources:(row.sources||[]).map(code=>({name:code,reference:'Master DB'}))};
 for(const [field,ids] of Object.entries(MACROS)){
  const id=ids.find(key=>Array.isArray(detail?.n?.[key])&&F.num(detail.n[key][0])!==null);
  if(id){const a=detail.n[id];food.label[field]=F.num(a[0]);food.labelProvenance[field]={status:a[2]||'available',reliability:a[1],sources:a[3]||[],grade:a[6]||'C',warning:a[5]||'',canonicalId:id,estimated:/\b(?:estimat(?:e|ed)|imputed|ai(?:[_ -]?estimate)?)\b/i.test(String(a[1])+' '+String(a[2])),quarantined:a[6]==='D'||/quarantin|conflict/.test(String(a[2])+' '+String(a[5]||''))};}
  else{const ndId=ids.find(key=>Array.isArray(detail?.nd?.[key]));if(ndId){const a=detail.nd[ndId];food.labelProvenance[field]={status:a[0],reason:a[1],sources:a[2]||[],canonicalId:ndId};}}
 }
 if(food.label.salt===undefined){
  const a=detail?.n?.sodium;
  if(a&&F.num(a[0])!==null){const previous=food.labelProvenance.salt;food.label.salt=F.num(a[0])*2.5/1000;food.labelProvenance.salt=unsafe(previous)?{...previous,quarantined:true}:{status:a[2]||'available',reliability:a[1],sources:a[3]||[],grade:a[6]||'C',warning:a[5]||'',canonicalId:'sodium',method:'sodium-to-salt',quarantined:a[6]==='D'||/quarantin|conflict/.test(String(a[2])+' '+String(a[5]||''))};}
  else if(!food.labelProvenance.salt&&detail?.nd?.sodium){const a=detail.nd.sodium;food.labelProvenance.salt={status:a[0],reason:a[1],sources:a[2]||[],canonicalId:'sodium'};}
 }
 return food;
}
function manifestRevision(manifest){return [manifest.runtime_version,manifest.built_at,manifest.numeric_values].join('|');}
function reference(food){
 const base=F.num(food.servingGrams),values={};
 for(const field of FIELDS){const v=F.num(food.label?.[field]);values[field]=v!==null&&base>0?v*100/base:null;}
 return {officialName:String(food.officialName||food.name||''),values,blocked:FIELDS.filter(k=>unsafe(food.labelProvenance?.[k]))};
}
function safeValues(food){
 const raw=reference(food).values,values={};
 for(const k of FIELDS){const p=food.labelProvenance?.[k];values[k]=raw[k]!==null&&raw[k]>=0&&!unsafe(p)&&!estimated(p)&&(!p?.status||STATUS.has(p.status))?raw[k]:null;}
 // kcal and kJ are separate original facts. Conversion exists only in the working copy.
 if(values.energyKj===null&&values.kcal!==null&&!food.labelProvenance?.energyKj?.status&&!unsafe(food.labelProvenance?.energyKj))values.energyKj=values.kcal*4.184;
 return values;
}
function incoherent(values){
 for(const field of FIELDS){const value=values[field];if(value!==null&&(!finite(value)||value<0||value>(field==='energyKj'?4500:field==='kcal'?1100:100)))return 'Valore non coerente per '+field+'.';}
 if(values.fat!==null&&values.saturatedFat!==null&&values.saturatedFat>values.fat+.1)return 'Grassi saturi superiori ai grassi totali.';
 if(values.carbs!==null&&values.sugar!==null&&values.sugar>values.carbs+.1)return 'Zuccheri superiori ai carboidrati disponibili.';
 // Conservative data check, not part of the score. FAO specific fat-energy
 // factors start at 8.37 kcal/g; an additional 30% +10 kcal margin avoids
 // treating normal rounding or factor differences as a contradiction.
 if(values.kcal!==null&&values.fat!==null&&values.fat*8.37>values.kcal*1.3+10)return 'Energia e grassi non coerenti: richiesta verifica della fonte.';
 if(values.kcal!==null&&values.energyKj!==null&&Math.abs(values.kcal*4.184-values.energyKj)>Math.max(values.kcal*4.184,values.energyKj)*.3+42)return 'Energia in kcal e kJ non coerente: richiesta verifica della fonte.';
 return null;
}
function required(meta){return [...REQUIRED,...(meta.category==='fats-nuts-seeds'?['fat']:['energyKj'])];}
function inputFor(meta,values,fvl,density,sweeteners){
 return {category:meta.category,confirmed:true,fvlPercent:fvl,energyKj100:values.energyKj===null?null:values.energyKj*(meta.category==='beverage'?density:1),...(meta.category==='beverage'?{densityGPerMl:density,nonNutritiveSweeteners:sweeteners}:{}),...(meta.water?{water:true,waterConfirmed:true}:{})};
}
function calculate(meta,values,fvl,density,sweeteners){
 return Q.calculateNutriScore({servingGrams:100,label:values},inputFor(meta,values,fvl,density,sweeteners));
}
function finiteInterval(value,min,max){
 if(!finite(min)||!finite(max)||min<0||max<min)return null;
 if(value!==null&&(!finite(value)||value<min||value>max))return null;
 return {value,min,max};
}
function intervals(record,estimates={}){
 const {meta,values}=record,out={};
 for(const field of required(meta)){
  const v=values[field],known=record.inputRanges?.[field],e=estimates[field];
  if(v!==null&&known&&known.value===v)out[field]=finiteInterval(known.value,known.min,known.max);
  else if(v!==null)out[field]={value:v,min:v,max:v};
  else if(e)out[field]=finiteInterval(e.value,e.min,e.max);
  else{
   const parent=field==='sugar'?'carbs':field==='saturatedFat'?'fat':null,parentRange=parent&&(record.inputRanges?.[parent]||estimates[parent]);
   const max=parentRange&&finite(parentRange.max)?parentRange.max:parent&&values[parent]!==null?values[parent]:100;
   out[field]={value:null,min:0,max:field==='energyKj'?4000:max};
  }
  if(!out[field])return null;
 }
 const fvl=meta.fvl||{value:null,min:0,max:100};out.fvlPercent=finiteInterval(fvl.value??null,fvl.min,fvl.max);
 if(!out.fvlPercent||fvl.max>100)return null;
 if(meta.category==='beverage'&&!meta.water){
  if(!meta.density)return null;
  out.density=finiteInterval(meta.density.value??null,meta.density.min,meta.density.max);
  if(!out.density||out.density.min<=0)return null;
 }
 return out;
}
// At fixed density, the updated score is monotonic in the nutrient directions
// below, including the protein gate. Density can cross either benefit or penalty
// thresholds, so evaluate every breakpoint (and its two sides), not just endpoints.
function densityCandidates(meta,ranges){
 if(meta.category!=='beverage')return [1];
 const {min,max}=ranges.density,values=new Set([min,max]);
 const limits={energyKj:[30,90,150,210,240,270,300,330,360,390],sugar:[.5,2,3.5,5,6,7,8,9,10,11],saturatedFat:[1,2,3,4,5,6,7,8,9,10],salt:Array.from({length:20},(_,i)=>(i+1)/5),protein:[1.2,1.5,1.8,2.1,2.4,2.7,3],fiber:[3,4.1,5.2,6.3,7.4]};
 for(const [field,breaks] of Object.entries(limits))for(const v of [ranges[field].min,ranges[field].max])if(v>0)for(const boundary of breaks){const d=boundary/v;if(d>=min&&d<=max){values.add(d);if(d>min)values.add(Math.max(min,d-1e-8));if(d<max)values.add(Math.min(max,d+1e-8));}}
 return [...values].sort((a,b)=>a-b);
}
function scoreBounds(record,estimates={}){
 const {meta,values}=record;
 if(meta.water)return {grades:['A'],minimumScore:null,maximumScore:null};
 const ranges=intervals(record,estimates);if(!ranges)return null;
 if(meta.category==='fats-nuts-seeds'&&ranges.saturatedFat.min>ranges.fat.max)return null;
 const best={...values},worst={...values};
 for(const field of required(meta)){const benefit=['protein','fiber','fat'].includes(field);best[field]=ranges[field][benefit?'max':'min'];worst[field]=ranges[field][benefit?'min':'max'];}
 if(meta.category==='fats-nuts-seeds'){
  // The ratio saturates/fat is minimised with maximal total fat and conversely.
  worst.saturatedFat=Math.min(worst.saturatedFat,ranges.fat.max);
  worst.fat=Math.max(worst.fat,worst.saturatedFat);
 }
 let lower=Infinity,upper=-Infinity;
 const nns=meta.sweeteners?.value;
 for(const d of densityCandidates(meta,ranges)){
  const aValues={...best},bValues={...worst};
  // The published point tables saturate below 100 g/100 ml. Truncate only
  // hypothetical missing-input bounds to that saturation domain, never facts.
  if(meta.category==='beverage')for(const key of REQUIRED)if(record.values[key]===null){aValues[key]=Math.min(aValues[key],100/d);bValues[key]=Math.min(bValues[key],100/d);}
  const a=calculate(meta,aValues,ranges.fvlPercent.max,d,typeof nns==='boolean'?nns:false),b=calculate(meta,bValues,ranges.fvlPercent.min,d,typeof nns==='boolean'?nns:true);
  if(!a||!b)return null;
  lower=Math.min(lower,a.score,b.score);upper=Math.max(upper,a.score,b.score);
 }
 if(!finite(lower)||!finite(upper)||lower>upper)return null;
 const grade=s=>meta.category==='beverage'?(s<=2?'B':s<=6?'C':s<=9?'D':'E'):(s<=(meta.category==='fats-nuts-seeds'?-6:0)?'A':s<=2?'B':s<=10?'C':s<=18?'D':'E');
 return {grades:GRADES.slice(GRADES.indexOf(grade(lower)),GRADES.indexOf(grade(upper))+1),minimumScore:lower,maximumScore:upper};
}
function metadataAssumptions(meta){
 const out=[];
 if(meta.categoryEstimated)out.push({field:'category',value:meta.category,ruleId:meta.ruleId,reason:meta.reason||'Categoria inferita dalla descrizione dell’alimento.',...(meta.source?{source:meta.source}:{})});
 if(meta.fvl?.estimated)out.push({field:'fvlPercent',value:meta.fvl.value??null,range:[meta.fvl.min,meta.fvl.max],ruleId:meta.ruleId,reason:meta.fvl.reason||'Quota FVL non documentata da una lista completa degli ingredienti.',...(meta.fvl.source?{source:meta.fvl.source}:{})});
 if(meta.density?.estimated)out.push({field:'density',value:meta.density.value??null,range:[meta.density.min,meta.density.max],ruleId:meta.density.ruleId||'density-family',reason:meta.density.reason||'Densità di riferimento; non misurata per questo alimento.',...(meta.density.source?{source:meta.density.source}:{})});
 if(meta.sweeteners?.estimated)out.push({field:'nonNutritiveSweeteners',value:meta.sweeteners.value??null,ruleId:meta.ruleId,reason:meta.sweeteners.reason||'Informazione dedotta dalla descrizione, non da una lista completa degli ingredienti.',...(meta.sweeteners.source?{source:meta.sweeteners.source}:{})});
 return out;
}
// A known FVL POINT BAND is enough to compute its points. The representative
// below is never exposed as an inferred ingredient percentage or saved to food.
function fvlForPoints(meta){
 const f=meta.fvl;if(!f)return null;
 if(finite(f.value)&&f.value>=0&&f.value<=100)return f.value;
 if(!finite(f.min)||!finite(f.max)||f.min<0||f.max>100||f.min>f.max)return null;
 const band=x=>x>80?3:x>60?2:x>40?1:0;
 return band(f.min)===band(f.max)?f.min:null;
}
function missingInputs(meta,values){
 const missing=(meta.category?required(meta):[...REQUIRED,'energyKj']).filter(k=>!finite(values[k]));
 if(!meta.category)missing.unshift('category');
 if(fvlForPoints(meta)===null)missing.push('fvlPercent');
 if(meta.category==='beverage'&&!meta.density)missing.push('basis');
 if(meta.category==='beverage'&&typeof meta.sweeteners?.value!=='boolean')missing.push('nonNutritiveSweeteners');
 return [...new Set(missing)];
}
function categoryScenario(record,estimator,options){
 const candidates=[...new Set(record.meta.categoryCandidates||[])];
 if(candidates.length<2||candidates.length>3||candidates.some(c=>!['general','red-meat','cheese','fats-nuts-seeds','beverage'].includes(c)))return null;
 const rows=candidates.map(category=>classifyRecord({...record,meta:{...record.meta,category,categoryCandidates:undefined,categoryEstimated:true}},estimator,{...options,categoryScenario:false}));
 const allAssumptions=new Map();rows.forEach((r,i)=>{for(const a of r.assumptions.filter(a=>a.field!=='category')){const key=JSON.stringify(a);if(!allAssumptions.has(key))allAssumptions.set(key,{...a,categories:[]});allAssumptions.get(key).categories.push(candidates[i]);}});
 const first=rows[0],result={...first,category:null,score:null,grade:null,method:null,status:'insufficient',missing:[...new Set(['category',...rows.flatMap(r=>r.missing)])],unresolved:[...new Set(['category',...rows.flatMap(r=>r.unresolved||[])])],assumptions:[{field:'category',value:null,ruleId:'category-scenarios-v91',reason:'Categorie compatibili confrontate separatamente: '+candidates.join(', ')+'. Nessuna categoria o quota ingrediente non documentata viene scelta arbitrariamente.',candidates},...allAssumptions.values()]};
 if(rows.some(r=>r.status==='incoherent'))return {...result,status:'incoherent',reason:rows.find(r=>r.status==='incoherent').reason};
 const bounds=rows.map(r=>r.range);
 if(bounds.every(Boolean)){const grades=[...new Set(bounds.flatMap(r=>r.grades))].sort((a,b)=>GRADES.indexOf(a)-GRADES.indexOf(b));result.range={grades,minimumScore:Math.min(...bounds.map(r=>r.minimumScore)),maximumScore:Math.max(...bounds.map(r=>r.maximumScore))};}else result.range=null;
 // Require the same letter in all scenarios. For donor estimates, retain the
 // full sensitivity interval rather than calling this scientific certainty.
 if(rows.every(r=>r.grade&&r.grade===first.grade)){
  result.grade=first.grade;result.method='estimated';result.status='estimated';result.reason='La lettera puntuale concorda nelle categorie compatibili considerate; la sensibilità agli input resta indicata nell’intervallo e la categoria resta irrisolta.';
 }else result.reason='Le categorie compatibili non consentono una sola lettera concorde: '+candidates.join(', ')+'.';
 return result;
}
function classifyRecord(record,estimator,options={}){
 const {food,meta,values}=record,ref=reference(food);
 const out={grade:null,method:null,status:'insufficient',category:meta.category||null,score:null,missing:missingInputs(meta,values),unresolved:[],assumptions:metadataAssumptions(meta),range:null,ruleId:meta.ruleId||'unresolved',reason:meta.reason||null,reference:ref};
 if(meta.excluded){out.status='excluded';out.reason=meta.excluded;return out;}
 // Conflicting/quarantined values are never repaired by analogy or used at the edges.
 if(ref.blocked.length){out.status='incoherent';out.missing=[...new Set([...ref.blocked,...out.missing])];out.reason='Dati in conflitto o quarantena: '+ref.blocked.join(', ')+'.';return out;}
 const invalid=incoherent(ref.values)||incoherent(values);if(invalid){out.status='incoherent';out.reason=invalid;return out;}
 const sourceConflict=(options.inference===false?[]:record.inference?.diagnostics||[]).find(d=>['source-proximate-mass-incoherent','source-carbohydrate-fibre-basis-conflict'].includes(d.code));
 if(sourceConflict){out.status='incoherent';out.reason='Componenti originali incompatibili con i controlli di composizione dichiarati; verifica della fonte necessaria.';out.diagnostics=[sourceConflict];return out;}
 if(!meta.category){
  if(options.categoryScenario!==false&&meta.categoryCandidates){const scenario=categoryScenario(record,estimator,options);if(scenario)return scenario;}
  out.unresolved=out.missing;out.reason=meta.reason||'Identità alimentare insufficiente per stabilire la categoria.';return out;
 }
 if(meta.water){out.grade='A';out.method=meta.categoryEstimated?'estimated':'calculated';out.status=out.method;return out;}
 if(meta.fvl&&(!finiteInterval(meta.fvl.value??null,meta.fvl.min,meta.fvl.max)||meta.fvl.max>100)||meta.category==='beverage'&&meta.density&&(!finiteInterval(meta.density.value??null,meta.density.min,meta.density.max)||meta.density.min<=0)){
  out.status='incoherent';out.reason='Metadati derivati con valori o intervalli incompatibili; nessuna lettera assegnata.';out.diagnostics=[{code:'invalid-derived-metadata'}];return out;
 }
 const wanted=required(meta),imputed={},inputRanges={},rejected=new Set(),diagnostics=[];
 const evidence=(field,e)=>({field,value:e.value,range:[e.min,e.max],ruleId:e.ruleId,reason:e.reason,...(e.source?{source:e.source}:{}),...(e.kind?{kind:e.kind}:{}),...(e.dependencies?{dependencies:e.dependencies}:{}),...(e.originalStatus?{originalStatus:e.originalStatus,originalRemainsUnknown:true}:{}),...(e.donors?{donors:e.donors.map(String)}:{}),...(e.contributions?{contributions:e.contributions.map(c=>evidence(field,c))}:{})});
 const merge=(field,e)=>{
  if(!wanted.includes(field)||rejected.has(field)||values[field]!==null||!finiteInterval(e.value,e.min,e.max)||e.max>(field==='energyKj'?4600:100))return;
  const prior=imputed[field];
  if(prior){
   const min=Math.max(prior.min,e.min),max=Math.min(prior.max,e.max);
   if(min>max){delete imputed[field];rejected.add(field);diagnostics.push({field,code:'contradictory-derived-evidence',rules:[prior.ruleId,e.ruleId]});return;}
   const point=finite(e.value)?e.value:prior.value;
   imputed[field]={...e,value:finite(point)&&point>=min&&point<=max?point:null,min,max,dependencies:[...(prior.dependencies||[prior.ruleId]),...(e.dependencies||[e.ruleId])],contributions:[...(prior.contributions||[prior]),...(e.contributions||[e])]};
  }else imputed[field]=e;
 };
 // Structural absences remain estimates and never erase explicit N/D, traces
 // or a positive original component. Cream does not imply absent proteins/fat.
 for(const field of meta.logicalZeroFields||[])if(wanted.includes(field)&&values[field]===null&&ref.values[field]===null&&!food.labelProvenance?.[field]?.status){
  if(field==='fiber'&&['fiber_soluble','fiber_insoluble'].some(id=>Number(record.detail?.n?.[id]?.[0])>0))continue;
  merge(field,{value:0,min:0,max:0,ruleId:meta.logicalZeroSource?'food-identity-logical-absence-v91':'fao-logical-absence-plain-animal-fibre',reason:meta.logicalZeroReason||'Assenza del componente ipotizzata per la composizione dell’alimento semplice identificato; non è una misura del record.',source:meta.logicalZeroSource||'https://www.fao.org/fileadmin/templates/food_composition/documents/upload/INFOODSGuidelinesforFoodMatching_version_1_2.pdf',kind:'logical-absence'});
 }
 const inference=options.inference===false?{}:record.inference||{};
 for(const [field,e] of Object.entries(inference.estimates||{}))merge(field,e);
 for(const [field,e] of Object.entries(inference.inputRanges||{}))if(wanted.includes(field)&&finiteInterval(e.value,e.min,e.max)&&e.value===values[field])inputRanges[field]=e;
 diagnostics.push(...(inference.diagnostics||[]));
 const constrained={...record,inputRanges};
 let bounds=scoreBounds(constrained,imputed);
 const originallyInvariant=bounds?.grades.length===1;
 if(!originallyInvariant&&estimator){
  const need=wanted.filter(k=>values[k]===null&&!finite(imputed[k]?.value)&&!rejected.has(k)&&!['energyKj','fat'].includes(k));
  const proposed=estimator.estimate(record,need)||{};
  for(const [field,e] of Object.entries(proposed)){
   if(need.includes(field)&&finiteInterval(e.value,e.min,e.max)&&e.max<=100&&Array.isArray(e.donors)&&e.donors.length>=3)merge(field,e);
  }
  bounds=scoreBounds(constrained,imputed);
 }
 for(const [field,e]of Object.entries({...imputed,...inputRanges}))out.assumptions.push(evidence(field,e));
 if(diagnostics.length)out.diagnostics=diagnostics;
 out.range=bounds;
 const working={...values};for(const [field,e] of Object.entries(imputed))if(finite(e.value))working[field]=e.value;
 out.unresolved=missingInputs(meta,working);
 const hasEstimates=meta.categoryEstimated||meta.fvl?.estimated||meta.density?.estimated||meta.sweeteners?.estimated||Object.keys(imputed).length>0||Object.keys(inputRanges).length>0;
 const complete=wanted.every(k=>finite(working[k]))&&finite(fvlForPoints(meta))&&(meta.category!=='beverage'||(finite(meta.density?.value)&&typeof meta.sweeteners?.value==='boolean'));
 const point=complete&&!incoherent(working)?calculate(meta,working,fvlForPoints(meta),meta.density?.value||1,meta.sweeteners?.value):null;
 if(point){out.grade=point.grade;out.score=point.score;out.method=hasEstimates?'estimated':'calculated';out.status=out.method;out.reason=hasEstimates?'Classificazione stimata; consultare le assunzioni e l’intervallo di sensibilità.':'Calcolo locale con i valori disponibili e la categoria identificata.';}
 else if(bounds?.grades.length===1){out.grade=bounds.grades[0];out.method=hasEstimates?'estimated':'calculated-partial';out.status=hasEstimates?'estimated':'bounded';out.reason=hasEstimates?'Lettera stabile nell’intervallo degli input stimati; la classificazione resta una stima.':'Lettera invariata in tutto l’intervallo degli input mancanti; nessun valore mancante sostituito nel Master.';}
 else{out.reason=out.unresolved.includes('basis')?'Densità o base per 100 ml non documentata.':bounds?'I dati disponibili consentono più lettere: '+bounds.grades.join('–')+'.':'Dati insufficienti o incoerenti per un calcolo riproducibile.';}
 return out;
}
module.exports={FIELDS,REQUIRED,MACROS,GRADES,sourceFood,manifestRevision,reference,safeValues,incoherent,required,intervals,scoreBounds,classifyRecord,calculate,fvlForPoints,missingInputs};
