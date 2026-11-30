#!/usr/bin/env node
'use strict';
// Internal source-data check, not independent nutritional or official-score validation.
// Only the final report is written. The Master is read and fingerprinted again.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const Build=require('./build-nutritrace-index-v90.js');
const Core=require('./abcde-core-v90.js'),Taxonomy=require('./abcde-taxonomy-v90.js');
const Inference=require('./abcde-inference-v91.js');
const ROOT=path.resolve(__dirname,'..');
const FIELDS=['protein','fat','carbs','fiber','sugar','saturatedFat','kcal','energyKj'];
const METHOD_FILES=['scripts/validate-inference-v91.js','scripts/abcde-inference-v91.js','scripts/abcde-core-v90.js','scripts/abcde-taxonomy-v90.js','scripts/build-nutritrace-index-v90.js','nutrition-intelligence-v61.js','food-quality-v73.js'];
const KNOWN_INCIDENTS=['9681','13348','13560'];
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const round=x=>Math.round(x*1e8)/1e8;
const sourceKey=r=>(r.sources||[]).slice().sort().join('+')||'unknown';
const familyKey=r=>r.meta?.family||r.meta?.ruleId||'unresolved';

function makeRecord(row,detail,manifest){
 const food=Core.sourceFood(row,detail,manifest);
 return {id:String(row.id),row,detail,food,meta:Taxonomy.classify(food),values:Core.safeValues(food),sources:row.sources||[]};
}
function maskRecord(record,field,manifest){
 // Both carbohydrate definitions and both energy units are duplicate routes to
 // the hidden fact; sodium would otherwise disclose hidden salt immediately.
 const fields=['kcal','energyKj'].includes(field)?['kcal','energyKj']:[field];
 const raw=new Set(fields.flatMap(k=>Core.MACROS[k]||[k]));
 for(const k of fields){const id=record.food?.labelProvenance?.[k]?.canonicalId;if(id)raw.add(id);}
 if(field==='salt')raw.add('sodium');
 const detail={...record.detail,n:{...record.detail?.n},nd:{...record.detail?.nd}};
 for(const key of raw){delete detail.n[key];delete detail.nd[key];}
 const row={...record.row};for(const key of [...fields,...raw])delete row[key];
 // Reconstruct from the masked raw record. Never keep prior estimates,
 // inference, inputRanges, label values, provenance or converted working values.
 const held=makeRecord(row,detail,manifest);
 for(const k of fields){held.values[k]=null;delete held.food.label[k];delete held.food.labelProvenance[k];}
 return held;
}
function sampleRecords(records,limit=5000){
 limit=Math.max(1,Math.min(5000,Number(limit)||5000));
 const groups=new Map();
 for(const record of records){const key=sourceKey(record)+'|'+familyKey(record);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({record,key:sha('nutritrace-v91-inference|'+record.id)});}
 for(const list of groups.values())list.sort((a,b)=>a.key.localeCompare(b.key)||String(a.record.id).localeCompare(String(b.record.id)));
 const keys=[...groups.keys()].sort(),chosen=[];
 for(let position=0;chosen.length<limit;position++){
  let added=false;
  for(const key of keys){const item=groups.get(key)[position];if(!item)continue;chosen.push(item.record);added=true;if(chosen.length===limit)break;}
  if(!added)break;
 }
 return chosen;
}
function originalValue(record,field){
 const value=record.food.label?.[field],p=record.food.labelProvenance?.[field];
 if(!finite(value)||record.values[field]===null||!p?.canonicalId||p.method==='sodium-to-salt'||/calculated_not_measured|calculated_from_energy_balance|\b(?:imputed|estimated)\b/i.test(String(p.warning||'')+' '+String(p.reliability||'')))return null;
 const raw=record.detail?.n?.[p.canonicalId];
 return Array.isArray(raw)&&finite(raw[0])&&raw[0]===value?value:null;
}
function sourceProblems(record,fullInference){
 const out=[],ref=Core.reference(record.food),invalid=Core.incoherent(ref.values)||Core.incoherent(record.values);
 if(ref.blocked.length)out.push({code:'original-quarantine-or-conflict',fields:ref.blocked});
 if(invalid)out.push({code:'original-nutrient-incoherence',reason:invalid});
 for(const d of fullInference.diagnostics||[])if(['source-proximate-mass-incoherent','bls-energy-equations-incompatible'].includes(d.code))out.push(d);
 return out;
}
function counter(){return {eligible:0,available:0,contained:0,misses:0,pointEstimates:0,widthTotal:0};}
function update(c,estimate,truth){
 c.eligible++;
 if(!estimate)return;
 c.available++;if(finite(estimate.value))c.pointEstimates++;
 c.widthTotal+=estimate.max-estimate.min;
 if(estimate.min<=truth+1e-8&&estimate.max>=truth-1e-8)c.contained++;else c.misses++;
}
function finalize(c){const {widthTotal,...out}=c;return {...out,unavailable:c.eligible-c.available,intervalAvailability:c.eligible?round(c.available/c.eligible):null,containment:c.available?round(c.contained/c.available):null,meanIntervalWidth:c.available?round(widthTotal/c.available):null};}
function finalizeTable(table){return Object.fromEntries(Object.entries(table).sort(([a],[b])=>a.localeCompare(b)).map(([k,c])=>[k,finalize(c)]));}
function ndChecks(record,out,report){
 for(const field of Core.FIELDS){
  const status=record.food.labelProvenance?.[field]?.status;
  if(!['trace_only','present_unknown'].includes(status))continue;
  const c=report.byStatus[status]||(report.byStatus[status]={declarations:0,derivedBounds:0,unresolved:0});c.declarations++;
  const e=out.estimates?.[field];
  if(!e){c.unresolved++;continue;}
  c.derivedBounds++;
  if(e.value!==null||e.originalStatus!==status||e.originalRemainsUnknown!==true||(e.min===0&&e.max===0))report.violations.push({id:record.id,field,status,estimate:e});
 }
}
function validateRecords(selected,manifest){
 const report={
  scope:'Controllo interno di contenimento dei nutrienti originali nascosti; non validazione indipendente, clinica o di lettere Nutri-Score ufficiali.',
  method:'deterministic-source-family-stratified-leave-one-field-out-v91',
  sourceConsistencyPolicy:'Prima del mascheramento sono registrati ed esclusi i record con quarantene/conflitti, incoerenze originali già rilevabili, somma minima dei prossimati oltre 105 g o equazioni BLS incompatibili con i margini dichiarati. Nessuna esclusione basata sull’errore della previsione.',
  maskPolicy:'Ricostruzione completa di food/values dai raw mascherati; cancellati tutti gli alias del campo, entrambe le energie per un test energetico, entrambi i tipi di carboidrati per carboidrati, sodio per sale; nessun riuso di inferenze o range precedenti.',
  limitations:[
   'L’energia della fonte può essere già calcolata dai macronutrienti: il recupero tramite energia non è una verifica sperimentale indipendente.',
   'Gli intervalli dipendono dalle definizioni e dai margini dichiarati; il contenimento non misura accuratezza di una lettera ufficiale.',
   'Il campione stratificato sovrarappresenta le famiglie e le fonti rare; le percentuali non stimano un tasso di accuratezza per l’intero database.',
   'Il test conserva solo valori puntuali originali utilizzabili come riferimento; le ricostruzioni Stage5C non sono usate come verità misurata.',
  ],
  fieldsTested:FIELDS,recordsSelected:selected.length,selectedIds:selected.map(r=>r.id),recordsSkipped:0,skipped:[],sourceWarnings:[],byField:{},byRule:{},byFamily:{},bySource:{},misses:[],
  originalUnknownDeclarations:{byStatus:{},violations:[]},
 };
 for(const record of selected){
  const original=Inference.infer(record),problems=sourceProblems(record,original);
  const warnings=original.diagnostics.filter(d=>d.code==='source-carbohydrate-fibre-basis-conflict');
  if(warnings.length)report.sourceWarnings.push({id:record.id,name:record.food.officialName,warnings});
  ndChecks(record,original,report.originalUnknownDeclarations);
  if(problems.length){report.recordsSkipped++;report.skipped.push({id:record.id,name:record.food.officialName,sources:record.sources,family:familyKey(record),reasons:problems});continue;}
  for(const field of FIELDS){
   const truth=originalValue(record,field);if(truth===null)continue;
   const held=maskRecord(record,field,manifest),out=Inference.infer(held),estimate=out.estimates[field];
   const fieldCounter=report.byField[field]||(report.byField[field]=counter());
   const family=familyKey(record),familyCounter=report.byFamily[family]||(report.byFamily[family]=counter());
   const source=sourceKey(record),sourceCounter=report.bySource[source]||(report.bySource[source]=counter());
   update(fieldCounter,estimate,truth);update(familyCounter,estimate,truth);update(sourceCounter,estimate,truth);
   if(estimate){
    const rule=estimate.ruleId,ruleCounter=report.byRule[rule]||(report.byRule[rule]=counter());update(ruleCounter,estimate,truth);
    if(estimate.min>truth+1e-8||estimate.max<truth-1e-8){
     const originalRange=record.detail?.n?.[record.food.labelProvenance[field].canonicalId]?.[4];
     report.misses.push({id:record.id,name:record.food.officialName,field,sources:record.sources,family,original:truth,originalRange:Array.isArray(originalRange)?originalRange:null,sourceRangeOverlaps:Array.isArray(originalRange)&&originalRange.length===2&&originalRange.every(finite)?originalRange[0]<=estimate.max&&originalRange[1]>=estimate.min:null,originalWarnings:warnings,range:[estimate.min,estimate.max],point:estimate.value,ruleId:rule,dependencies:estimate.dependencies||[],diagnostics:out.diagnostics||[]});
    }
   }
  }
 }
 for(const key of ['byField','byRule','byFamily','bySource'])report[key]=finalizeTable(report[key]);
 report.unknownDeclarationIntegrity=report.originalUnknownDeclarations.violations.length===0;
 return report;
}
function incidentChecks(records,manifest){
 return KNOWN_INCIDENTS.map(id=>{
  const r=records.find(x=>x.id===id);if(!r)return {id,present:false};
  const field=id==='9681'?'protein':'fiber',truth=originalValue(r,field),original=Inference.infer(r),held=Inference.infer(maskRecord(r,field,manifest)),e=held.estimates[field];
  return {id,name:r.food.officialName,field,original:truth,sourceDiagnostics:sourceProblems(r,original),originalInferenceSuppressed:Object.keys(original.estimates).length===0,maskedRange:e?[e.min,e.max]:null,maskedContainsOriginal:!!e&&e.min<=truth&&e.max>=truth,note:id==='9681'?'Fonte originariamente incoerente (somma minima dei prossimati oltre 105 g); l’apparente errore dopo aver nascosto la proteina non viene cancellato dal rapporto. Il record completo viene bloccato prima della classificazione.':'Le frazioni di fibra non sono sommate automaticamente: dati della stessa banca nazionale possono riflettere basi analitiche differenti.'};
 });
}
function methodHashes(){return Object.fromEntries(METHOD_FILES.map(name=>[name,sha(fs.readFileSync(path.join(ROOT,name)))]));}
function validationReport(master,{maxRecords=5000}={}){
 const hashes=methodHashes(),records=master.index.map(row=>makeRecord(row,master.details.get(String(row.id)),master.manifest));
 const selected=sampleRecords(records,maxRecords),report=validateRecords(selected,master.manifest);
 report.incidentChecks=incidentChecks(records,master.manifest);
 report.generatedAt=new Date().toISOString();report.sourceFingerprint=master.sourceFingerprint;report.methodFiles=hashes;
 report.selectionFingerprint=sha(JSON.stringify(report.selectedIds));
 Build.unchanged(master);
 if(JSON.stringify(hashes)!==JSON.stringify(methodHashes()))throw new Error('Il metodo è cambiato durante il controllo: rieseguire la validazione.');
 report.masterUnchanged=true;report.methodFilesUnchanged=true;
 return report;
}
function main(argv=process.argv.slice(2)){
 if(argv.includes('--help')){console.log('node scripts/validate-inference-v91.js [--write | --verify] [--sample 5000] [--master DIRECTORY]\nSenza --write: sola lettura. --write salva docs/index-v91-inference-validation.json. --verify confronta un nuovo controllo riproducibile con quel report, ignorando solo generatedAt. Nessuna chiamata AI.');return;}
 if(argv.includes('--write')&&argv.includes('--verify'))throw new Error('--write e --verify sono alternativi.');
 const arg=(flag,fallback)=>{const i=argv.indexOf(flag);return i<0?fallback:argv[i+1];};
 const master=Build.loadMaster(path.resolve(arg('--master',path.join(ROOT,'data/master')))),report=validationReport(master,{maxRecords:Number(arg('--sample',5000))});
 const target=path.join(ROOT,'docs/index-v91-inference-validation.json');
 if(argv.includes('--verify')){
  const previous=JSON.parse(fs.readFileSync(target,'utf8'));
  const strip=r=>{const {generatedAt,...rest}=r;return rest;};
  if(JSON.stringify(strip(previous))!==JSON.stringify(strip(report)))throw new Error('Il controllo rigenerato non coincide con il report salvato.');
 }
 if(!report.unknownDeclarationIntegrity)throw new Error('Una dichiarazione ND/traccia è stata convertita impropriamente in un valore: vedere il controllo.');
 if(argv.includes('--write'))fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({recordsSelected:report.recordsSelected,recordsSkipped:report.recordsSkipped,byField:report.byField,misses:report.misses.length,unknownDeclarationIntegrity:report.unknownDeclarationIntegrity,sourceFingerprint:report.sourceFingerprint,masterUnchanged:report.masterUnchanged,methodFilesUnchanged:report.methodFilesUnchanged,...(argv.includes('--write')?{report:target}:{}),...(argv.includes('--verify')?{verified:true}:{})},null,2));
}
if(require.main===module)try{main();}catch(e){console.error('Validazione interna V9.1 non completata:',e.message);process.exitCode=1;}
module.exports={FIELDS,maskRecord,sampleRecords,validateRecords,validationReport,main};
