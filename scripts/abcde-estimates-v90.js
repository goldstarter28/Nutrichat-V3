'use strict';

// Derived input estimates only. This module never edits an original food, assigns
// an A–E grade, calls a provider, or treats a missing declaration as zero.
const FIELDS = Object.freeze(['protein', 'fat', 'carbs', 'sugar', 'saturatedFat', 'fiber', 'salt']);
const PREDICTORS = Object.freeze(['kcal', ...FIELDS]);
const SCALES = Object.freeze({kcal:50, protein:3, fat:3, carbs:8, sugar:3, saturatedFat:1, fiber:1.5, salt:.15});
const PROTECTED = /quarantin|conflict|blocked|invalid|trace_only|present_unknown|^nd$/i;
const ESTIMATED = /(?:^|[^a-z])(?:ai|estimated|estimate|imputed|inferred)(?:$|[^a-z])/i;
const RULE = 'nutritrace-v90-nearest-original-family-median';
const SOURCES = Object.freeze([
  'https://www.fao.org/fileadmin/templates/food_composition/documents/upload/INFOODSGuidelinesforFoodMatching_version_1_2.pdf',
  'https://www.fao.org/4/y4705e/y4705E14.htm'
]);
const numeric = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const norm = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const round = n => Math.round(n * 1e6) / 1e6;
const median = values => {const sorted = [...values].sort((a,b) => a-b), m = Math.floor(sorted.length/2); return sorted.length % 2 ? sorted[m] : (sorted[m-1]+sorted[m])/2;};

function provenance(record, field) {
  return record?.food?.labelProvenance?.[field] || record?.provenance?.[field] || null;
}
function unsafe(record, field) {
  const p = provenance(record, field);
  return !!(p && (p.quarantined === true || p.grade === 'D' || PROTECTED.test(String(p.status || '') + ' ' + String(p.warning || ''))));
}
function estimated(record, field) {
  const p = provenance(record, field);
  return !!(p && (p.estimated === true || p.aiEstimate === true || ESTIMATED.test([p.status,p.method,p.source].filter(Boolean).join(' '))));
}
function blocked(record, field) {
  const list = record?.blockedFields || record?.meta?.blockedFields;
  return unsafe(record, field) || (Array.isArray(list) ? list.includes(field) : list instanceof Set ? list.has(field) : list?.[field] === true);
}
function sourceValue(record, field) {
  if (unsafe(record, field) || estimated(record, field)) return null;
  return numeric(record?.values?.[field]);
}
function energy(record) {
  const kcal = sourceValue(record, 'kcal');
  if (kcal !== null) return kcal;
  const kj = sourceValue(record, 'energyKj');
  return kj === null ? null : kj / 4.184;
}
function isOriginalDonor(record) {
  if (!record || record.id === undefined || record.id === null || record?.meta?.excluded || record?.meta?.unsupported) return false;
  if (record.food?.qualityV73?.estimated || record.food?.aiEstimate) return false;
  return ![...FIELDS,'kcal','energyKj'].some(field => unsafe(record, field) || estimated(record, field));
}
function usableFamily(record) {
  const family = String(record?.meta?.family || '');
  if (!family || /^(?:general|unknown|other|source|composite)(?::|$)/i.test(family) || /:(?:generic|unknown|other)$/.test(family)) return null;
  if (!/^[a-z][a-z-]*:[a-z][a-z0-9-]*$/i.test(family)) return null;
  return family;
}

function preparation(record) {
  const n = norm(record?.food?.officialName || record?.food?.name || record?.name);
  // Negated qualifiers must be removed before detecting a positive preparation.
  const positive = n.replace(/\b(?:not|non|no|un|without|senza|sem)\s+(?:fried|cooked|salt(?:ed)?|sugar|oil|fat)\b/g, ' ');
  let form = 'whole';
  if (/\b(?:powder(?:ed)?|flour|farina|farinha|polvere|pulver|mjol|starch|amido|fecola)\b/.test(n)) form = 'powder';
  else if (/\b(?:concentrat\w*|condens\w*|extract\w*|essence|essenza|estratto)\b/.test(n)) form = 'concentrated';
  else if (/\b(?:dry|dri(?:ed|es)|dehydrat\w*|secco|secchi|secca|secche|seco|seca|torkad|getrocknet)\b/.test(n)) form = 'dried';
  else if (/\b(?:juice|succo|sumo|smoothie|drink|beverage|bevanda|boisson|bebida|saft)\b/.test(n) || record?.meta?.category === 'beverage') form = 'liquid';
  else if (/\b(?:puree|pure|pureed|mashed|schiacciat\w*|passat[oa]|paste|pasta para)\b/.test(n)) form = 'puree';
  let heat = 'unspecified';
  if (/\b(?:fried|fritt\w*|frit[oa]s?|stekt|frito)\b/.test(positive)) heat = 'fried';
  else if (/\b(?:cook(?:ed)?|boil(?:ed)?|baked?|roast(?:ed)?|grill(?:ed)?|stew(?:ed)?|steam(?:ed)?|brais(?:ed)?|poached|cotto|cotta|cotti|cotte|lessat\w*|bollit\w*|grigliat\w*|arrost\w*|vapore|cozid\w*|assad\w*|kokt|ugnsbakad|gekocht)\b/.test(positive)) heat = 'cooked';
  else if (/\b(?:raw|uncooked|crudo|cruda|crudi|crude|cru|crua|roh|rauw|ra)\b/.test(n)) heat = 'raw';
  const salt = /\b(?:unsalted|without (?:added )?salt|no (?:added )?salt|senza sale|sem sal|saltfree|salt-free)\b/.test(n) ? 'unsalted' : /\b(?:salted|with (?:added )?salt|salat[oa]|salgad[oa])\b/.test(n) ? 'salted' : 'unspecified';
  const sweet = /\b(?:unsweetened|without (?:added )?sugar|no (?:added )?sugar|senza zuccher\w*|sem acucar)\b/.test(n) ? 'unsweetened' : /\b(?:sweetened|with (?:added )?sugar|zuccherat\w*|adocad\w*)\b/.test(n) ? 'sweetened' : 'unspecified';
  const milkFat = /\b(?:skim(?:med)?|scremat\w*|desnatad\w*)\b/.test(n) ? (/\b(?:semi|partly|partially|parzialmente|parcialmente)\b/.test(n) ? 'semi' : 'skim') : /\b(?:whole milk|milk.*whole|latte intero|leite gordo|helmjolk)\b/.test(n) ? 'whole' : 'unspecified';
  const lactose = /\b(?:lactose[- ]?free|senza lattosio|sem lactose|laktosfri)\b/.test(n) ? 'free' : 'unspecified';
  const peel = /\b(?:peeled|without (?:peel|skin)|sbucciat\w*|pelad\w*|sem casca)\b/.test(n) ? 'removed' : /\b(?:unpeeled|with (?:peel|skin)|con buccia|com casca)\b/.test(n) ? 'retained' : 'unspecified';
  const grain = /\b(?:wholemeal|whole[- ]?grain|integral[ei]?|vollkorn|fullkorn)\b/.test(n) ? 'whole' : /\b(?:refined|all[- ]purpose|white (?:rice|flour|wheat|bread)|plain flour|raffinat\w*)\b/.test(n) ? 'refined' : 'unspecified';
  const organ = /\b(?:liver|kidney|heart|brain|blood|tongue|offal|fegato|rene|cuore|cervello|sangue|lingua|figado|rim|coracao|lever|njure)\b/.exec(n)?.[0] || 'muscle-or-unspecified';
  const species = /^(?:dairy|cheese):/.test(String(record?.meta?.family||'')) ? /\b(?:cow|goat|sheep|buffalo|vacca|capra|pecora|bufala|cabra|ovelha)\b/.exec(n)?.[0] || 'unspecified' : 'not-dairy';
  // Head terms help prefer the same food within an already granular family.
  const head = n.split(/[,;(]/)[0].replace(/[^a-z0-9\s-]/g,' ').split(/\s+/).filter(w => w.length > 2 && !/^(?:raw|whole|fresh|cooked|dried|fried|with|without|salted|unsalted|the|and|for|low|fat|high|reduced|lean|light|regular|plain|ground|frozen|dry|crudo|cruda|cotto|cotta)$/.test(w));
  return {form,heat,salt,sweet,milkFat,lactose,peel,grain,organ,species,head:[...new Set(head)].sort()};
}
function compatible(a,b,field) {
  if (a.form !== b.form || a.heat !== b.heat) return false;
  for (const key of ['salt','sweet','milkFat','peel','grain']) if (a[key] !== 'unspecified' && b[key] !== 'unspecified' && a[key] !== b[key]) return false;
  if (a.organ !== b.organ || a.species !== b.species) return false;
  if (field === 'salt' && a.salt !== b.salt) return false;
  if (field === 'sugar' && a.sweet !== b.sweet) return false;
  if (field === 'fiber' && (a.peel !== b.peel || a.grain !== b.grain)) return false;
  // Explicit lactose-free descriptions cannot borrow ordinary milk values.
  if (a.lactose !== b.lactose) return false;
  return true;
}
function sameHead(a,b) {
  const shared = a.head.filter(x => b.head.includes(x)).length;
  return shared > 0 && shared / Math.max(a.head.length,b.head.length) >= .5;
}
function predictors(record, excluded) {
  const values = {kcal:energy(record)};
  for (const field of FIELDS) values[field] = excluded.has(field) ? null : sourceValue(record, field);
  return values;
}
function distance(a,b) {
  let sum = 0, count = 0, nonzero = 0, largest = 0;
  for (const field of PREDICTORS) {
    const x=a[field], y=b[field]; if (x === null || y === null) continue;
    const d=Math.abs(x-y)/Math.max(SCALES[field],x,y);
    largest=Math.max(largest,d);sum+=d*d;count++;
    if (x > SCALES[field]*.02 || y > SCALES[field]*.02) nonzero++;
  }
  // Zeroes remain informative original observations, but a cloud of zeroes
  // alone cannot establish similarity; energy counts only once (kcal or kJ).
  if (count < 3 || nonzero < 2) return null;
  const mean = Math.sqrt(sum/count);
  return largest <= .65 && mean <= .28 ? {value:mean, shared:count} : null;
}
function compatibleAmount(record,field,value) {
  if (value === null || value > 100) return false;
  const upper = field === 'sugar' ? sourceValue(record,'carbs') : field === 'saturatedFat' ? sourceValue(record,'fat') : null;
  return upper === null || value <= upper + 1e-9;
}

function createEstimator(records) {
  const buckets = new Map(), seen = new Set();
  for (const record of records || []) {
    const family = usableFamily(record), category=record?.meta?.category;
    if (!family || !category || !isOriginalDonor(record)) continue;
    const id=String(record.id);if(seen.has(id))continue;seen.add(id);
    const key=category+'|'+family, item={record,prep:preparation(record),predictors:predictors(record,new Set())};
    if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(item);
  }
  function estimate(record,missingFields) {
    const result={}, family=usableFamily(record), category=record?.meta?.category;
    if(!family||!category||record?.meta?.excluded||record?.meta?.unsupported)return result;
    const requested=[...new Set((missingFields||[]).filter(f=>FIELDS.includes(f)))];
    const excluded=new Set(requested), p=preparation(record), a=predictors(record,excluded);
    const pool=buckets.get(category+'|'+family)||[];
    for(const field of requested){
      // Never overwrite a value, even if a caller includes it in missingFields.
      if(numeric(record?.values?.[field])!==null||blocked(record,field))continue;
      const candidates=[];
      for(const item of pool){
        if(String(item.record.id)===String(record.id)||!compatible(p,item.prep,field))continue;
        const value=sourceValue(item.record,field);if(!compatibleAmount(record,field,value))continue;
        const match=distance(a,item.predictors);if(!match)continue;
        candidates.push({id:item.record.id,value,distance:match.value,shared:match.shared,head:sameHead(p,item.prep)});
      }
      candidates.sort((a,b)=>Number(b.head)-Number(a.head)||a.distance-b.distance||String(a.id).localeCompare(String(b.id),'en',{numeric:true}));
      const exact=candidates.filter(x=>x.head), chosen=(exact.length>=3?exact:candidates.filter(x=>x.distance<=.20)).slice(0,7);
      if(chosen.length<3)continue;
      const values=chosen.map(x=>x.value), value=median(values), min=Math.min(...values), max=Math.max(...values);
      // A very heterogeneous donor set is evidence of insufficient support,
      // not a reason to select an arbitrary middle A–E letter.
      if(max-min>Math.max(SCALES[field]*2,value*1.5))continue;
      result[field]={value:round(value),min:round(min),max:round(max),donors:chosen.map(x=>x.id),ruleId:RULE,source:SOURCES[0],reason:'Mediana di '+chosen.length+' alimenti originali della stessa famiglia e preparazione; minimo e massimo osservati nei donatori, non intervallo di confidenza.',family,match:exact.length>=3?'food-head':'family',sharedPredictors:Math.min(...chosen.map(x=>x.shared)),maximumDistance:round(Math.max(...chosen.map(x=>x.distance)))};
    }
    return result;
  }
  return Object.freeze({estimate,version:1,ruleId:RULE,donorCount:seen.size});
}

function validateHeldOut(records,options={}) {
  const fields=(options.fields||FIELDS).filter(f=>FIELDS.includes(f)), limit=Math.max(1,Math.min(5000,Number(options.maxRecords)||600));
  const estimator=createEstimator(records), groups=new Map();
  for(const record of records||[]){const family=usableFamily(record);if(!family||!isOriginalDonor(record))continue;if(!groups.has(family))groups.set(family,[]);groups.get(family).push(record);}
  for(const group of groups.values())group.sort((a,b)=>String(a.id).localeCompare(String(b.id),'en',{numeric:true}));
  const selected=[], sorted=[...groups.keys()].sort();let position=0;
  while(selected.length<limit){let added=0;for(const key of sorted){const record=groups.get(key)[position];if(record){selected.push(record);added++;if(selected.length===limit)break;}}if(!added)break;position++;}
  const report={method:'deterministic-family-stratified-leave-one-field-out',recordsSelected:selected.length,scope:'Verifica interna di ricostruzione, non validazione esterna di Nutri-Score o valutazione clinica.',fields:{}};
  for(const field of fields){
    let eligible=0, available=0, gradeCompared=0, gradeAgreed=0;const errors=[];
    for(const record of selected){
      const observed=sourceValue(record,field);if(observed===null)continue;eligible++;
      const held={...record,values:{...record.values,[field]:null},food:{...record.food,label:{...record.food?.label,[field]:null}}};
      const out=estimator.estimate(held,[field])[field];if(!out)continue;available++;errors.push(Math.abs(out.value-observed));
      if(typeof options.gradeForRecord==='function'){
        const original=options.gradeForRecord(record), predicted=options.gradeForRecord({...held,values:{...held.values,[field]:out.value},food:{...held.food,label:{...held.food.label,[field]:out.value}}});
        if(/^[A-E]$/.test(original)&&/^[A-E]$/.test(predicted)){gradeCompared++;if(original===predicted)gradeAgreed++;}
      }
    }
    report.fields[field]={eligible,available,coverage:eligible?available/eligible:null,meanAbsoluteError:errors.length?round(errors.reduce((a,b)=>a+b,0)/errors.length):null,medianAbsoluteError:errors.length?round(median(errors)):null,gradeCompared,gradeAgreed,gradeAgreement:gradeCompared?gradeAgreed/gradeCompared:null};
  }
  return report;
}

module.exports={createEstimator,validateHeldOut,preparation,FIELDS,RULE,SOURCES};
