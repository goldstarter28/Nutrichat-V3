'use strict';

// Build-time only. All outputs are sidecar evidence: no source object is mutated.
// A missing value can acquire a bounded interval without acquiring a point value.
const SOURCES=Object.freeze({
 energy:'https://www.fao.org/4/y5022e/y5022e04.htm',
 carbohydrates:'https://www.fao.org/4/y5022e/y5022e03.htm',
 checking:'https://www.fao.org/fileadmin/templates/food_composition/documents/pdf/Guidelines_data_checking2012.pdf',
 bls:'https://www.openagrar.de/servlets/MCRFileNodeServlet/openagrar_derivate_00069363/BLS_4_0_Dokumentation_DE.pdf',
 eu:'https://eur-lex.europa.eu/eli/reg/2011/1169/2025-04-01/eng',
});
const RAW=Object.freeze({kcal:['energy_kcal'],energyKj:['energy_kj'],protein:['protein'],fat:['fat_total'],carbs:['carbohydrate_available','carbohydrate_total'],sugar:['sugars_total'],saturatedFat:['fat_saturated'],fiber:['fiber'],salt:['salt'],water:['water'],ash:['ash'],alcohol:['alcohol'],polyols:['polyols'],organicAcids:['organic_acids']});
const SAFE_STATUS=new Set(['available','available_outlier_excluded','logical_zero']);
const SUGARS=['glucose','fructose','galactose','sucrose','maltose','lactose'];
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const lower=x=>Math.floor((x+1e-11)*1e8)/1e8;
const upper=x=>Math.max(0,Math.ceil((x-1e-11)*1e8)/1e8);
const numeric=x=>finite(x)&&x>=0;
const unsafe=p=>p?.quarantined===true||p?.grade==='D'||/quarantin|conflict|trace_only|present_unknown/i.test(String(p?.status||'')+' '+String(p?.warning||''));
const sameSources=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length>0&&a.length===b.length&&[...a].sort().join('|')===[...b].sort().join('|');
const bounds=(value,min,max,ruleId,reason,source,kind='constraint')=>({value:value===null?null:value,min:lower(Math.max(0,min)),max:upper(max),ruleId,reason,source,kind});

function datum(record,id){
 const a=record.detail?.n?.[id];
 if(!Array.isArray(a)||!numeric(a[0])||a[6]==='D'||!SAFE_STATUS.has(a[2]||'available')||/quarantin|conflict|\b(?:imputed|ai[-_ ]?estimate)\b/i.test(String(a[5]||'')+' '+String(a[1]||'')))return null;
 return {id,value:a[0],status:a[2]||'available',sources:Array.isArray(a[3])?a[3]:[],range:a[4],warning:String(a[5]||'')};
}
function canonicalDatum(record,field){
 for(const id of RAW[field]||[field]){const d=datum(record,id);if(d)return d;}
 return null;
}
function declaration(record,field){
 const p=record.food?.labelProvenance?.[field];
 if(p?.status)return p.status;
 for(const id of RAW[field]||[field])if(record.detail?.nd?.[id])return record.detail.nd[id][0];
 return null;
}
function canInfer(record,field){
 if(record.values?.[field]!==null&&record.values?.[field]!==undefined)return false;
 const p=record.food?.labelProvenance?.[field],status=declaration(record,field);
 if(numeric(record.food?.label?.[field])||p?.quarantined||p?.grade==='D'||/quarantin|conflict/i.test(String(status||'')+' '+String(p?.warning||'')))return false;
 if(status&&!['trace_only','present_unknown'].includes(status))return false;
 // Unknown/trace declarations may acquire separately derived bounds, but never
 // a replacement point or a zero. Existing numeric source entries are untouched.
 return !(RAW[field]||[field]).some(id=>record.detail?.n?.[id]);
}
function stageInterval(d){
 if(!d||!d.warning.includes('calculated_from_energy_balance')||!d.warning.includes('calculated_not_measured'))return null;
 const m=d.warning.match(/interval_g\s*=\s*\[\s*([0-9]+(?:\.[0-9]+)?)\s*,\s*([0-9]+(?:\.[0-9]+)?)\s*\]/);
 if(!m)return null;
 const min=Number(m[1]),max=Number(m[2]);
 return numeric(min)&&numeric(max)&&min<=d.value&&d.value<=max&&max<=100?{value:d.value,min,max}:null;
}
function observation(record,field,{rounding=false}={}){
 const d=canonicalDatum(record,field),v=record.values?.[field];
 if(d){
  const prior=stageInterval(d);if(prior)return {...prior,datum:d};
  let min=d.value,max=d.value;
  if(Array.isArray(d.range)&&d.range.length===2&&numeric(d.range[0])&&numeric(d.range[1])&&d.range[0]<=d.value&&d.value<=d.range[1]){min=d.range[0];max=d.range[1];}
  // This is an explicit computational allowance, not a confidence interval.
  // Source data do not retain display precision; logical zeros remain exact.
  if(rounding&&d.status!=='logical_zero'){const epsilon=['kcal','energyKj'].includes(field)?.5:.05;min=Math.max(0,min-epsilon);max+=epsilon;}
  return {value:d.value,min,max,datum:d};
 }
 if(numeric(v)&&!unsafe(record.food?.labelProvenance?.[field])){
  const epsilon=rounding?(['kcal','energyKj'].includes(field)?.5:.05):0;
  return {value:v,min:Math.max(0,v-epsilon),max:v+epsilon,datum:null};
 }
 return null;
}

function infer(record){
 const result={estimates:{},inputRanges:{},diagnostics:[]};
 if(!record||typeof record!=='object')return result;
 const values=record.values||{},blockedDerivations=new Set();
 const add=(field,e)=>{
  if(blockedDerivations.has(field)||!canInfer(record,field)||!numeric(e.min)||!numeric(e.max)||e.min>e.max||e.max>(field==='energyKj'?4600:field==='kcal'?1100:100))return;
  const originalStatus=declaration(record,field);
  if(originalStatus){if(e.min===0&&e.max===0)return;e={...e,value:null,kind:'constraint',originalStatus,originalRemainsUnknown:true};}
  const old=result.estimates[field];
  if(old){
   const min=Math.max(old.min,e.min),max=Math.min(old.max,e.max);
   if(min>max+1e-8){result.diagnostics.push({code:'incompatible-derived-bounds',field,rules:[old.ruleId,e.ruleId]});blockedDerivations.add(field);delete result.estimates[field];return;}
   const candidate=e.value??old.value;
   const owner=e.value===null&&old.value!==null?old:e;
   e={...owner,value:numeric(candidate)&&candidate>=min&&candidate<=max?candidate:null,min:lower(min),max:upper(max),dependencies:[...(old.dependencies||[old.ruleId]),e.ruleId],contributions:[...(old.contributions||[old]),...(e.contributions||[e])]};
  }
  result.estimates[field]=e;
 };

 // Stage5C already reconstructed 15 source values. Preserve their documented
 // uncertainty instead of silently reusing the point as an exact measurement.
 for(const field of ['protein','fat','carbs']){
  const d=canonicalDatum(record,field),e=stageInterval(d);
  if(e&&numeric(values[field])&&Math.abs(e.value-values[field])<1e-8)result.inputRanges[field]=bounds(e.value,e.min,e.max,'source-stage5c-energy-range','Intervallo già documentato dalla ricostruzione energetica Stage5C; il valore originale non è una misura esatta.',SOURCES.energy,'source-uncertainty');
 }

 const originalTotalCarbs=observation(record,'carbohydrate_total',{rounding:true}),originalFibre=observation(record,'fiber',{rounding:true});
 if(originalTotalCarbs&&originalFibre&&originalFibre.min>originalTotalCarbs.max){
  result.diagnostics.push({code:'source-carbohydrate-fibre-basis-conflict',fields:['carbs','fiber'],minimumFibre:lower(originalFibre.min),maximumTotalCarbs:upper(originalTotalCarbs.max),source:SOURCES.carbohydrates,assumption:'I carboidrati dichiarati totali comprendono la fibra sulla stessa base per 100 g; intervalli originali e margine numerico locale di 0,05 g.',reason:'La fibra originale supera interamente l’intervallo dei carboidrati totali: basi o osservazioni non compatibili. Le inferenze del record sono sospese senza correggere i numeri sorgente.'});
  return result;
 }

 for(const [target,source,factor] of [['energyKj','kcal',4.184],['kcal','energyKj',1/4.184]]){
  const d=observation(record,source,{rounding:true});
  if(d&&canInfer(record,target))add(target,bounds(d.value*factor,d.min*factor,d.max*factor,'energy-unit-conversion','Conversione dell’energia disponibile tra kcal e kJ; l’intervallo conserva un margine di arrotondamento del valore di partenza.',SOURCES.energy,'conversion'));
 }

 // A country/database code is not an analytical sample identifier. Aggregated
 // components can come from different samples or fibre methods. Only the BLS
 // documented six-sugar formula licenses a sum/partial-sum bound here.
 for(const [field,ids] of [['sugar',SUGARS],['fiber',['fiber_soluble','fiber_insoluble']]]){
  if(!canInfer(record,field))continue;
  const present=ids.map(id=>datum(record,id)).filter(Boolean);
  if(!present.length)continue;
  const compatible=field==='sugar'&&sameSources(record.sources,['de'])&&present.every(d=>sameSources(d.sources,['de']));
  if(!compatible){result.diagnostics.push({code:'component-basis-not-comparable',field,components:present.map(d=>d.id),source:SOURCES.carbohydrates,reason:'Le frazioni disponibili non provano la stessa base analitica del totale: nessuna somma o frazione viene imposta come limite numerico del nutriente mancante.'});continue;}
  const minimum=present.reduce((s,d)=>s+Math.max(0,d.value-(d.status==='logical_zero'?0:.05)),0);
  const completeBls=present.length===SUGARS.length;
  const value=completeBls?present.reduce((s,d)=>s+d.value,0):null;
  const max=completeBls?present.reduce((s,d)=>s+d.value+(d.status==='logical_zero'?0:.05),0):100;
  add(field,bounds(value,minimum,max,completeBls?'bls-complete-sugar-sum':'original-component-lower-bound',completeBls?'Somma dei sei mono/disaccaridi originali secondo la formula BLS4; nessuna frazione mancante sostituita con zero.':'Limite inferiore dai mono/disaccaridi BLS disponibili, secondo la formula documentata della fonte; non equivale al totale e non completa le frazioni assenti.',SOURCES.bls,completeBls?'reconstructed':'constraint'));
 }

 for(const [field,parent] of [['sugar','carbs'],['saturatedFat','fat']]){
  const d=observation(record,parent,{rounding:true});
  if(!d||!canInfer(record,field))continue;
  const exactZero=d.datum?.status==='logical_zero'&&d.value===0;
  add(field,bounds(exactZero?0:null,0,Math.min(100,d.max),exactZero?'documented-zero-parent-component':'parent-component-upper-bound',exactZero?'Il totale di origine è uno zero logico documentato: anche la sua sottofrazione è zero nell’ipotesi del dato sorgente.':'La sottofrazione non può superare il totale; uno zero numerico arrotondato non viene trasformato in assenza esatta.',SOURCES.checking,exactZero?'reconstructed':'constraint'));
 }

 // A loose proximate mass envelope is useful even when several quantities are
 // unknown. The 105 g ceiling is the FAO accepted consistency envelope, not a
 // claim that every food actually contains 105 g or a confidence interval.
 const water=observation(record,'water',{rounding:true}),ash=observation(record,'ash',{rounding:true});
 const uncertainHydration=(record.sources||[]).includes('uk')||(canonicalDatum(record,'carbs')?.sources||[]).includes('uk')||/insect|cricket|locust|mealworm|grasshopper|chitin|hydrolys/i.test(record.food?.officialName||record.food?.name||'');
 if(water&&!uncertainHydration){
  const totals={protein:observation(record,'protein',{rounding:true}),fat:observation(record,'fat',{rounding:true}),carbs:observation(record,'carbs',{rounding:true}),fiber:observation(record,'fiber',{rounding:true}),alcohol:observation(record,'alcohol',{rounding:true})};
  const totalCarbs=totals.carbs?.datum?.id==='carbohydrate_total';
  const knownMass=water.min+(ash?.min||0)+Object.entries(totals).reduce((sum,[key,r])=>sum+(!r||(totalCarbs&&key==='fiber')?0:r.min),0);
  if(knownMass>105){
   result.diagnostics.push({code:'source-proximate-mass-incoherent',minimumKnownMass:lower(knownMass),source:SOURCES.checking,assumption:'Inviluppo FAO dei prossimati fino a 105 g/100 g, con intervalli originali e margine numerico locale di 0,05 g sui dati senza zero logico.',reason:'La somma minima dei componenti originali disgiunti supera 105 g/100 g; le derivazioni del record sono sospese, senza modificare i valori sorgente.'});
   result.estimates={};
   return result;
  }
  for(const target of ['protein','fat','carbs','fiber']){
   if(!canInfer(record,target))continue;
   let used=water.min+(ash?.min||0)+(totals.alcohol?.min||0);
   for(const field of ['protein','fat','carbs','fiber']){
    if(field===target||!totals[field])continue;
    if(totalCarbs&&field==='fiber')continue;
    if(totalCarbs&&target==='fiber'&&field==='carbs')continue;
    // A missing CHO value has no demonstrated available-vs-total basis. Its
    // upper envelope must also allow total CHO, which already includes fibre.
    if(target==='carbs'&&field==='fiber')continue;
    used+=totals[field].min;
   }
   let max=105-used;
   if(target==='fiber'&&totalCarbs)max=Math.min(max,totals.carbs.max);
   if(max<0){result.diagnostics.push({code:'proximate-sum-outside-envelope',field:target,minimumKnownMass:used});continue;}
   if(max<100)add(target,bounds(null,0,max,'fao-proximate-mass-envelope','Limite di massa dai componenti originali disgiunti, con tolleranza complessiva fino a 105 g/100 g; carboidrati totali e fibra non sono contati due volte. Non ricostruisce un valore puntuale.',SOURCES.checking));
  }
 }

 // BLS4 explicitly documents its per-food energy equation. Other sources can
 // use specific Atwater factors or monosaccharide-equivalent carbohydrates;
 // a source-independent 4/4/9 inversion would silently manufacture nutrients.
 blsEnergyBounds(record,result,add);
 return result;
}

function blsEnergyBounds(record,result,add){
 if(!sameSources(record.sources,['de']))return;
 const names=['protein','fat','carbs','fiber','alcohol','polyols','organicAcids'];
 const variables={},original={};
 for(const field of names){
  const o=observation(record,field,{rounding:true});
  if(o&&(!o.datum||!sameSources(o.datum.sources,['de'])||stageInterval(o.datum)))return;
  if(field==='carbs'&&o&&o.datum.id!=='carbohydrate_available')return;
  original[field]=o;
  const prior=result.estimates[field];
  variables[field]=o?{min:o.min,max:o.max}:prior?{min:prior.min,max:prior.max}:{min:0,max:100};
 }
 // BLS POLYL covers the listed polyols at 2.4 kcal/g. Erythritol and novel
 // reduced-energy lipids require another model and are not inferred here.
 if(/erythrit|eritrit|salatrim|olestra|polydextrose/i.test(record.food?.officialName||record.food?.name||''))return;
 const equations=[];
 for(const [field,coeff] of [['kcal',{protein:4,fat:9,carbs:4,fiber:2,alcohol:7,organicAcids:3,polyols:-1.6}],['energyKj',{protein:17,fat:37,carbs:17,fiber:8,alcohol:29,organicAcids:13,polyols:-7}]]){
  const energy=observation(record,field,{rounding:true});
  if(energy?.datum&&sameSources(energy.datum.sources,['de']))equations.push({field,energy,coeff});
 }
 const initial=JSON.parse(JSON.stringify(variables));
 const w=observation(record,'water',{rounding:true}),ash=observation(record,'ash',{rounding:true});
 const massLimit=105-(w?.datum&&sameSources(w.datum.sources,['de'])?w.min:0)-(ash?.datum&&sameSources(ash.datum.sources,['de'])?ash.min:0);
 const massNames=['protein','fat','carbs','fiber','alcohol','organicAcids']; // polyols are inside available CHO.
 let valid=true;
 for(let pass=0;pass<24&&valid;pass++){
  variables.polyols.max=Math.min(variables.polyols.max,variables.carbs.max);
  for(const target of massNames){const others=massNames.filter(k=>k!==target).reduce((s,k)=>s+variables[k].min,0);variables[target].max=Math.min(variables[target].max,massLimit-others);}
  for(const {energy,coeff} of equations){
   for(const target of names){
    const c=coeff[target];let minOther=0,maxOther=0;
    for(const other of names){if(other===target)continue;const k=coeff[other],r=variables[other];minOther+=k*(k>0?r.min:r.max);maxOther+=k*(k>0?r.max:r.min);}
    const a=(energy.min-maxOther)/c,b=(energy.max-minOther)/c;
    variables[target].min=Math.max(variables[target].min,0,Math.min(a,b));
    variables[target].max=Math.min(variables[target].max,100,Math.max(a,b));
   }
  }
  valid=names.every(k=>variables[k].min<=variables[k].max+1e-8);
 }
 if(!valid){result.diagnostics.push({code:'bls-energy-equations-incompatible',reason:'Le equazioni BLS e i valori originali non hanno un intervallo compatibile con i margini dichiarati; nessun residuo energetico è attribuito a un nutriente.'});return;}
 const sourceReason='Intervallo ricavato dalle equazioni originali BLS4 (kcal e/o kJ), con carboidrati disponibili, fibra, alcol, polioli e acidi organici separati. Componenti assenti restano variabili, non zeri; margini numerici 0,05 g e 0,5 unità energetiche, inviluppo di massa 105 g.';
 for(const field of ['protein','fat','carbs','fiber']){
  const r=variables[field],start=initial[field];
  if(!canInfer(record,field)||!equations.length||(r.min<=start.min+1e-6&&r.max>=start.max-1e-6))continue;
  let value=null;
  const others=names.filter(k=>k!==field);
  if(others.every(k=>original[k])){
   const {energy,coeff}=equations[0],rest=others.reduce((s,k)=>s+coeff[k]*original[k].value,0),point=(energy.value-rest)/coeff[field];
   if(point>=r.min&&point<=r.max)value=point;
  }
  add(field,bounds(value,r.min,r.max,'bls-energy-balance-interval',sourceReason,SOURCES.bls,value===null?'constraint':'reconstructed'));
 }
 for(const [field,coeff] of [['kcal',{protein:4,fat:9,carbs:4,fiber:2,alcohol:7,organicAcids:3,polyols:-1.6}],['energyKj',{protein:17,fat:37,carbs:17,fiber:8,alcohol:29,organicAcids:13,polyols:-7}]]){
  if(!canInfer(record,field)||!['protein','fat','carbs','fiber'].every(k=>original[k]))continue;
  let min=0,max=0;
  for(const key of names){const c=coeff[key],r=variables[key];min+=c*(c>0?r.min:r.max);max+=c*(c>0?r.max:r.min);}
  const value=names.every(k=>original[k])?names.reduce((s,k)=>s+coeff[k]*original[k].value,0):null;
  if(max<=(field==='kcal'?1100:4600))add(field,bounds(value,Math.max(0,min),max,'bls-energy-from-components',sourceReason,SOURCES.bls,value===null?'constraint':'reconstructed'));
 }
 // A derived upper bound for total fat/carbohydrate also constrains a missing
 // saturated-fat/sugar fraction. Neither fraction is solved from energy alone.
 for(const [field,parent] of [['saturatedFat','fat'],['sugar','carbs']]){
  if(canInfer(record,field)&&variables[parent].max<100&&equations.length)add(field,bounds(null,0,variables[parent].max,'bls-energy-parent-fraction-bound','La sottofrazione è limitata dal massimo del suo totale compatibile con le equazioni BLS; non è una stima puntuale degli zuccheri o dei saturi.',SOURCES.bls));
 }
}

module.exports={infer,SOURCES};
