#!/usr/bin/env node
'use strict';
// Builds a sidecar only. The Master is opened read-only and hashed again before output.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const Core=require('./abcde-core-v90.js'),Taxonomy=require('./abcde-taxonomy-v90.js'),Estimates=require('./abcde-estimates-v90.js');
const Inference=require('./abcde-inference-v91.js'),Beverages=require('./abcde-beverages-v91.js');
const VERSION='9.1.0',SCHEMA='nutritrace-index-v90';
const TEXT_KEYS=new Set(['reason','ruleId','source','assumption']),decodedTemplates=new WeakMap();
const ROOT=path.resolve(__dirname,'..');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function loadMaster(directory){
 const sourceFiles={},sourceRead=p=>{const raw=fs.readFileSync(path.join(directory,p));sourceFiles[p]=sha(raw);return JSON.parse(raw);};
 const manifest=sourceRead('manifest.json'),index=sourceRead('index.json'),details=new Map();
 if(!Array.isArray(index)||index.length!==Number(manifest.food_count))throw new Error('Indice Master incompleto.');
 const chunks=Number(manifest.chunk_count);if(!Number.isInteger(chunks)||chunks<1||chunks>10000)throw new Error('Numero chunk non valido.');
 for(let i=0;i<chunks;i++){const name='chunks/'+String(i).padStart(2,'0')+'.json',chunk=sourceRead(name);for(const [id,detail] of Object.entries(chunk)){if(details.has(id))throw new Error('ID duplicato nei chunk: '+id);details.set(id,detail);}}
 const ids=new Set();for(const row of index){const id=String(row.id);if(ids.has(id)||!details.has(id))throw new Error('ID assente o duplicato: '+id);ids.add(id);}
 if(details.size!==index.length)throw new Error('Indice e chunk hanno alimenti differenti.');
 return {directory,manifest,index,details,sourceFiles,sourceFingerprint:sha(JSON.stringify(Object.entries(sourceFiles).sort(([a],[b])=>a.localeCompare(b))))};
}
function unchanged(master){for(const [relative,hash] of Object.entries(master.sourceFiles))if(sha(fs.readFileSync(path.join(master.directory,relative)))!==hash)throw new Error('Master modificato durante la generazione: '+relative);}
function recordsFor(master,{inference=true,beverages=true}={}){return master.index.map(row=>{
 const detail=master.details.get(String(row.id)),food=Core.sourceFood(row,detail,master.manifest);
 const record={id:String(row.id),food,meta:Taxonomy.classify(food),values:Core.safeValues(food),sources:row.sources||[],detail,row};
 if(beverages)record.meta=Beverages.enrich(record);
 if(inference)record.inference=Inference.infer(record);
 return record;
});}
function insufficientGroup(result){
 const missing=result.unresolved||result.missing;
 if(missing.includes('category'))return 'category';
 if(missing.includes('basis'))return 'beverageBasis';
 if(missing.includes('fvlPercent'))return missing.length===1?'fvlOnly':'fvlAndOtherInputs';
 return 'otherNutrientsOrSweeteners';
}
function generate(master,{onProgress,inference=true,beverages=true,donors=true}={}){
 const records=recordsFor(master,{inference,beverages}),estimator=donors?Estimates.createEstimator(records):null,byId={},report={total:records.length,classified:0,withoutLetter:0,statusCounts:{calculated:0,bounded:0,estimated:0,excluded:0,insufficient:0,incoherent:0},gradeCounts:{A:0,B:0,C:0,D:0,E:0},categoryCounts:{},missingCounts:{},unresolvedCounts:{},insufficientGroups:{category:0,beverageBasis:0,fvlOnly:0,fvlAndOtherInputs:0,otherNutrientsOrSweeteners:0},estimatedFields:{},evidenceRules:{},diagnostics:{},bySource:{},notes:['Archivio derivato interno, non Nutri-Score ufficiale.','Le lettere stimate non sono state validate contro un campione di Nutri-Score ufficiali.','Intervalli: sensibilità agli input; i range dei donatori non sono intervalli di confidenza.','Nessun nutriente del database originale è sostituito o completato.','missing indica assenze nella fonte; unresolved indica gli input rimasti senza un valore o una fascia sufficiente dopo le inferenze.']};
 for(let i=0;i<records.length;i++){
  const record=records[i],result=Core.classifyRecord(record,estimator,{inference});byId[record.id]=result;report.statusCounts[result.status]++;
  if(result.grade){report.classified++;report.gradeCounts[result.grade]++;}else report.withoutLetter++;
  if(result.category)report.categoryCounts[result.category]=(report.categoryCounts[result.category]||0)+1;
  for(const key of result.missing)report.missingCounts[key]=(report.missingCounts[key]||0)+1;
  if(result.status==='insufficient'){
   report.insufficientGroups[insufficientGroup(result)]++;
   for(const key of result.unresolved||[])report.unresolvedCounts[key]=(report.unresolvedCounts[key]||0)+1;
  }
  for(const d of result.diagnostics||[])report.diagnostics[d.code]=(report.diagnostics[d.code]||0)+1;
  if(result.grade)for(const rule of new Set(result.assumptions.map(a=>a.ruleId)))report.evidenceRules[rule]=(report.evidenceRules[rule]||0)+1;
  if(result.grade)for(const a of result.assumptions)report.estimatedFields[a.field]=(report.estimatedFields[a.field]||0)+1;
  for(const source of record.sources){const entry=report.bySource[source]||(report.bySource[source]={total:0,classified:0,estimated:0});entry.total++;if(result.grade)entry.classified++;if(result.method==='estimated')entry.estimated++;}
  if(onProgress&&(i+1)%5000===0)onProgress(i+1,records.length);
 }
 report.recordCoverage=1;report.letterCoverage=report.classified/report.total;report.estimatedAmongClassified=report.classified?report.statusCounts.estimated/report.classified:0;
 unchanged(master);
 return {schema:SCHEMA,version:1,methodVersion:VERSION,algorithm:'2023',label:'Indice NutriTrace A–E',disclaimer:'Classificazione indicativa, anche stimata, ispirata alla metodologia Nutri-Score. Non è un Nutri-Score ufficiale. Le stime possono essere imprecise.',manifestRevision:Core.manifestRevision(master.manifest),sourceFingerprint:master.sourceFingerprint,sourceFiles:master.sourceFiles,methodSources:{algorithm:Beverages.ALGORITHM,foodMatching:'https://www.fao.org/fileadmin/templates/food_composition/documents/upload/INFOODSGuidelinesforFoodMatching_version_1_2.pdf',missingValues:'https://www.fao.org/4/y4705e/y4705E14.htm',balancedDiet:'https://www.blv.admin.ch/it/nutri-score-it',density:Beverages.SOURCE,milkDensity:Beverages.DAIRY,...Inference.SOURCES},generatedAt:new Date().toISOString(),byId,report};
}
function verify(bundle,previous){
 if(previous.schema!==SCHEMA||previous.version!==1||previous.methodVersion!==VERSION||previous.algorithm!=='2023')throw new Error('Formato o versione dell’indice non compatibili.');
 if(previous.sourceFingerprint!==bundle.sourceFingerprint||previous.manifestRevision!==bundle.manifestRevision)throw new Error('I dati sorgente sono cambiati: rigenerare l’indice.');
 for(const key of ['label','disclaimer','methodSources'])if(JSON.stringify(previous[key])!==JSON.stringify(bundle[key]))throw new Error('Nome, avvertenze o fonti non corrispondono al metodo riproducibile.');
 if(previous.encoding!==bundle.encoding||previous.textEncoding!==bundle.textEncoding||JSON.stringify(previous.texts)!==JSON.stringify(bundle.texts)||JSON.stringify(previous.valueFields)!==JSON.stringify(bundle.valueFields)||JSON.stringify(previous.templates)!==JSON.stringify(bundle.templates)||JSON.stringify(previous.byId)!==JSON.stringify(bundle.byId)||JSON.stringify(previous.report)!==JSON.stringify(bundle.report)||JSON.stringify(previous.sourceFiles)!==JSON.stringify(bundle.sourceFiles))throw new Error('Le lettere o le evidenze non corrispondono al calcolo riproducibile.');
 return {verified:true,foods:bundle.report.total,classified:bundle.report.classified,sourceFingerprint:bundle.sourceFingerprint};
}
// Share repeated results and explanations. Each record keeps its own exact
// source values/name; the browser expands only a requested record, not 38k copies.
function pack(bundle){
 const templates=[],ids=new Map(),byId={};
 for(const [id,row] of Object.entries(bundle.byId)){
  const {reference,...result}=row,key=JSON.stringify(result);let t=ids.get(key);
  if(t===undefined){t=templates.length;ids.set(key,t);templates.push(result);}
  const mask=reference.blocked.reduce((bits,field)=>bits|(1<<Core.FIELDS.indexOf(field)),0);
  byId[id]=[t,reference.officialName,...Core.FIELDS.map(field=>reference.values[field]),mask];
 }
 // Provenance repeats long source URLs and explanations thousands of times.
 // Store them once; only these named string fields are interned. Nutrient
 // values, intervals, donor IDs and the source reference never change.
 const texts=[],textIds=new Map();
 const encode=value=>{
  if(Array.isArray(value))return value.map(encode);
  if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.entries(value).map(([key,v])=>{
   if(TEXT_KEYS.has(key)&&typeof v==='string'){
    let id=textIds.get(v);if(id===undefined){id=texts.length;textIds.set(v,id);texts.push(v);}return [key,id];
   }
   return [key,encode(v)];
  }));
 };
 const compact=templates.map(encode);
 return {...bundle,encoding:'templates-v1',textEncoding:'dictionary-v1',texts,valueFields:Core.FIELDS,templates:compact,byId};
}
function unpackRow(bundle,id){
 const row=bundle.byId[String(id)];if(!row)return null;if(bundle.encoding!=='templates-v1')return row;
 let template=bundle.templates[row[0]];
 if(bundle.textEncoding){
  if(bundle.textEncoding!=='dictionary-v1'||!Array.isArray(bundle.texts))throw new Error('Codifica delle evidenze non supportata.');
  let cache=decodedTemplates.get(bundle);if(!cache){cache=new Map();decodedTemplates.set(bundle,cache);}
  if(!cache.has(row[0])){
   const decode=value=>{
    if(Array.isArray(value))return value.map(decode);
    if(!value||typeof value!=='object')return value;
    return Object.fromEntries(Object.entries(value).map(([key,v])=>{
     if(TEXT_KEYS.has(key)&&typeof v==='number'){
      if(!Number.isInteger(v)||v<0||v>=bundle.texts.length||typeof bundle.texts[v]!=='string')throw new Error('Riferimento testuale non valido.');
      return [key,bundle.texts[v]];
     }
     return [key,decode(v)];
    }));
   };
   cache.set(row[0],decode(template));
  }
  template=cache.get(row[0]);
 }
 const mask=row.at(-1);return {...template,reference:{officialName:row[1],values:Object.fromEntries(Core.FIELDS.map((field,i)=>[field,row[i+2]])),blocked:Core.FIELDS.filter((_,i)=>mask&(1<<i))}};
}
function write(filename,value){const resolved=path.resolve(filename);if(resolved===path.join(ROOT,'data/master')||resolved.startsWith(path.join(ROOT,'data/master')+path.sep))throw new Error('È vietato scrivere nel Master originale.');fs.mkdirSync(path.dirname(resolved),{recursive:true});fs.writeFileSync(resolved,JSON.stringify(value)+'\n');}
function validationReport(master){
 const files=['scripts/abcde-core-v90.js','scripts/abcde-taxonomy-v90.js','scripts/abcde-estimates-v90.js','scripts/abcde-inference-v91.js','scripts/abcde-beverages-v91.js'];
 const methodFiles=Object.fromEntries(files.map(name=>[name,sha(fs.readFileSync(path.join(ROOT,name)))]));
 // This validates donor estimates alone. Recomputed inference is validated in
 // validate-inference-v91.js; never reuse pre-mask mathematical evidence here.
 const result=Estimates.validateHeldOut(recordsFor(master,{inference:false}),{maxRecords:800,fields:['sugar','saturatedFat','salt','protein','fiber'],gradeForRecord:record=>Core.classifyRecord(record,null,{inference:false}).grade});
 const methodFilesUnchanged=files.every(name=>sha(fs.readFileSync(path.join(ROOT,name)))===methodFiles[name]);
 if(!methodFilesUnchanged)throw new Error('Metodo cambiato durante la validazione.');unchanged(master);
 return {...result,generatedAt:new Date().toISOString(),sourceFingerprint:master.sourceFingerprint,methodFiles,methodFilesUnchanged};
}
function main(argv=process.argv.slice(2)){
 const arg=(name,fallback)=>{const i=argv.indexOf(name);return i<0?fallback:argv[i+1];};
 if(argv.includes('--help')){console.log('node scripts/build-nutritrace-index-v90.js [--write] [--verify] [--validate] [--master DIRECTORY]\nSenza --write: audit in sola lettura. --write aggiorna solo data/derived/nutritrace-index-v90.json e docs/index-v91-audit.json. --verify rigenera in memoria e confronta ogni lettera, evidenza e hash. --validate esegue la ricostruzione interna su800record e stampa il rapporto; con --write salva solo docs/index-v91-validation.json. Nessuna chiamata AI.');return;}
 if(argv.includes('--write')&&argv.includes('--verify'))throw new Error('--verify è in sola lettura; non combinare con --write.');
 const master=loadMaster(path.resolve(arg('--master',path.join(ROOT,'data/master'))));
 if(argv.includes('--validate')){if(argv.includes('--verify'))throw new Error('--validate e --verify sono operazioni distinte.');const report=validationReport(master);if(argv.includes('--write'))write(path.join(ROOT,'docs/index-v91-validation.json'),report);console.log(JSON.stringify(report,null,2));return;}
 const bundle=pack(generate(master)),target=path.join(ROOT,'data/derived/nutritrace-index-v90.json');
 if(argv.includes('--verify'))console.log(JSON.stringify(verify(bundle,read(target)),null,2));
 else{if(argv.includes('--write')){write(target,bundle);write(path.join(ROOT,'docs/index-v91-audit.json'),{...bundle.report,sourceFingerprint:bundle.sourceFingerprint,manifestRevision:bundle.manifestRevision,methodVersion:VERSION,generatedAt:bundle.generatedAt});}console.log(JSON.stringify(bundle.report,null,2));}
}
if(require.main===module)try{main();}catch(e){console.error('Indice NutriTrace non completato:',e.message);process.exitCode=1;}
module.exports={loadMaster,recordsFor,generate,pack,unpackRow,verify,unchanged,validationReport,insufficientGroup,main};
