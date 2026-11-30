#!/usr/bin/env node
'use strict';
// Reproducible before/after audit. The baseline is a compact snapshot of the
// actual delivered V9.0 bundle, not a new execution of a revised old method.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const B=require('./build-nutritrace-index-v90.js');
const ROOT=path.resolve(__dirname,'..'),read=name=>JSON.parse(fs.readFileSync(path.join(ROOT,name),'utf8'));
const hash=name=>crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT,name))).digest('hex');
function compare(baseline,bundle){
 if(baseline.sourceFingerprint!==bundle.sourceFingerprint)throw new Error('Il confronto richiede lo stesso Master.');
 const ids=Object.keys(bundle.byId);if(ids.length!==Object.keys(baseline.byId).length||ids.some(id=>!Object.hasOwn(baseline.byId,id)))throw new Error('ID del confronto differenti.');
 const report={schema:'nutritrace-v91-comparison',sourceFingerprint:bundle.sourceFingerprint,
  baseline:{methodVersion:baseline.methodVersion,bundleSha256:baseline.originalBundleSha256,...baseline.report},
  current:{methodVersion:bundle.methodVersion,...bundle.report},
  transitions:{gained:0,lost:0,changedLetter:0,unchangedLetter:0,stillWithoutLetter:0,net:0},
  statusTransitions:{},categoryChanges:0,lostByStatus:{},changed:[],
  remaining:{total:0,excluded:0,incoherent:0,insufficient:0,insufficientGroups:{},missingInputsNonexclusive:{},items:[]},
  notes:['Nuove lettere, lettere ritirate e lettere cambiate sono conteggiate separatamente.','I campi mancanti si sovrappongono: non sommare missingInputsNonexclusive. I gruppi insufficientGroups sono disgiunti.','Una lettera stimata con intervallo plurimo non è una lettera invariabile né una classificazione ufficiale.']};
 for(const id of ids){
  const [oldGrade,oldStatus,oldCategory]=baseline.byId[id],row=B.unpackRow(bundle,id);
  const kind=row.grade&&!oldGrade?'gained':!row.grade&&oldGrade?'lost':row.grade&&oldGrade&&row.grade!==oldGrade?'changedLetter':row.grade?'unchangedLetter':'stillWithoutLetter';
  report.transitions[kind]++;const key=oldStatus+' → '+row.status;report.statusTransitions[key]=(report.statusTransitions[key]||0)+1;
  if(oldCategory!==row.category)report.categoryChanges++;
  if(kind==='lost')report.lostByStatus[row.status]=(report.lostByStatus[row.status]||0)+1;
  if(['gained','lost','changedLetter'].includes(kind))report.changed.push({id,name:row.reference.officialName,kind,before:oldGrade,after:row.grade,status:row.status,categoryBefore:oldCategory,categoryAfter:row.category,range:row.range?.grades||null,rules:[...new Set(row.assumptions.map(a=>a.ruleId))],reason:row.reason});
  if(!row.grade){
   const m=report.remaining;m.total++;m[row.status]++;
   const group=row.status==='insufficient'?B.insufficientGroup(row):row.status;
   if(row.status==='insufficient')m.insufficientGroups[group]=(m.insufficientGroups[group]||0)+1;
   for(const field of row.unresolved?.length?row.unresolved:row.missing)m.missingInputsNonexclusive[field]=(m.missingInputsNonexclusive[field]||0)+1;
   m.items.push({id,name:row.reference.officialName,status:row.status,group,category:row.category,missing:row.missing,unresolved:row.unresolved||row.missing,possibleGrades:row.range?.grades||null,reason:row.reason,...(row.diagnostics?.length?{diagnostics:row.diagnostics}:{})});
  }
 }
 const t=report.transitions;t.net=t.gained-t.lost;
 if(t.net!==bundle.report.classified-baseline.report.classified||t.gained+t.lost+t.changedLetter+t.unchangedLetter+t.stillWithoutLetter!==ids.length)throw new Error('Totali di confronto incoerenti.');
 return report;
}
function main(argv=process.argv.slice(2)){
 if(argv.includes('--write')&&argv.includes('--verify'))throw new Error('Non combinare scrittura e verifica.');
 const bundlePath='data/derived/nutritrace-index-v90.json',baselinePath='docs/index-v91-baseline.json';
 const report=compare(read(baselinePath),read(bundlePath));
 report.inputs={baselineSha256:hash(baselinePath),currentBundleSha256:hash(bundlePath)};
 const remaining={sourceFingerprint:report.sourceFingerprint,methodVersion:'9.1.0',...report.remaining};
 delete report.remaining.items;
 if(argv.includes('--write')){
  fs.writeFileSync(path.join(ROOT,'docs/index-v91-comparison.json'),JSON.stringify(report)+'\n');
  fs.writeFileSync(path.join(ROOT,'docs/index-v91-remaining.json'),JSON.stringify(remaining)+'\n');
 }
 if(argv.includes('--verify')){
  if(JSON.stringify(report)!==JSON.stringify(read('docs/index-v91-comparison.json'))||JSON.stringify(remaining)!==JSON.stringify(read('docs/index-v91-remaining.json')))throw new Error('Audit differente: rigenerare dopo una modifica del bundle.');
 }
 const {changed,...summary}=report;
 console.log(JSON.stringify(argv.includes('--verify')?{verified:true,foods:report.current.total,baselineClassified:report.baseline.classified,currentClassified:report.current.classified,transitions:report.transitions,remaining:report.remaining,sourceFingerprint:report.sourceFingerprint}:summary,null,2));
}
if(require.main===module)try{main();}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={compare,main};
