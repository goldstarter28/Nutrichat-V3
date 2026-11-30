'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const Build=require('../scripts/build-nutritrace-index-v90.js');
const Core=require('../scripts/abcde-core-v90.js');
const Client=require('../nutritrace-index-client-v90.js');
const ROOT=path.resolve(__dirname,'..');
const MASTER=path.join(ROOT,'data/master');
const SOURCE_INDEX=JSON.parse(fs.readFileSync(path.join(MASTER,'index.json'),'utf8'));
const MANIFEST=JSON.parse(fs.readFileSync(path.join(MASTER,'manifest.json'),'utf8'));
const BUNDLE=JSON.parse(fs.readFileSync(path.join(ROOT,'data/derived/nutritrace-index-v90.json'),'utf8'));
const clone=value=>JSON.parse(JSON.stringify(value));
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
async function fileHash(filename){const hash=crypto.createHash('sha256');for await(const chunk of fs.createReadStream(filename))hash.update(chunk);return hash.digest('hex');}
const observed=(value,status='available')=>[value,'source',status,['test'],null,null,'C'];
function fixture(t){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'nutritrace-index-v90-db-'));
 t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 fs.mkdirSync(path.join(directory,'chunks'));
 const manifest={schema:'test-master',runtime_version:'test-v90',built_at:'2026-11-30',numeric_values:18,food_count:2,chunk_count:2};
 const index=[{id:11,name:'Apple, raw',name_en:'Apple, raw',category:'Fruits and fruit juices',sources:['test'],chunk:0},{id:97,name:'Rice, raw',name_en:'Rice, raw',category:'Cereals, Grains and Pasta',sources:['test'],chunk:1}];
 const apple={id:11,n:{energy_kcal:observed(52),energy_kj:observed(217),protein:observed(.26),fat_total:observed(.17),carbohydrate_available:observed(13.81),sugars_total:observed(10.39),fat_saturated:observed(.028),fiber:observed(2.4),salt:observed(.0025)},nd:{}};
 const rice={id:97,n:{energy_kcal:observed(350),energy_kj:observed(1464.4),protein:observed(7),fat_total:observed(1),carbohydrate_available:observed(79),sugars_total:observed(0,'logical_zero'),fat_saturated:observed(.3),fiber:observed(1),sodium:observed(400)},nd:{salt:['conflict_dispersion','Protected original salt conflict',['test']]}};
 for(const[name,data]of [['manifest.json',manifest],['index.json',index],['chunks/00.json',{'11':apple}],['chunks/01.json',{'97':rice}]])fs.writeFileSync(path.join(directory,name),JSON.stringify(data)+'\n');
 return {directory,manifest,index};
}

test('V90 production sidecar preserves all 38,230 noncontiguous Master IDs and exact hashes of 66 source files',async()=>{
 assert.equal(SOURCE_INDEX.length,38230);assert.equal(SOURCE_INDEX.length,MANIFEST.food_count);assert.equal(MANIFEST.chunk_count,64);
 const ids=SOURCE_INDEX.map(row=>String(row.id)), stored=Object.keys(BUNDLE.byId);
 assert.equal(new Set(ids).size,ids.length);assert.deepEqual(stored.sort(),[...ids].sort());
 assert.ok(Math.max(...ids.map(Number))>ids.length,'Sparse source IDs must not be renumbered.');
 const expected=['manifest.json','index.json',...Array.from({length:MANIFEST.chunk_count},(_,i)=>'chunks/'+String(i).padStart(2,'0')+'.json')];
 assert.equal(expected.length,66);assert.deepEqual(Object.keys(BUNDLE.sourceFiles).sort(),[...expected].sort());
 const actual={};for(const file of expected){actual[file]=await fileHash(path.join(MASTER,file));assert.equal(BUNDLE.sourceFiles[file],actual[file],file+' changed or sidecar uses a different source.');}
 const fingerprint=sha(JSON.stringify(Object.entries(actual).sort(([a],[b])=>a.localeCompare(b))));
 assert.equal(BUNDLE.sourceFingerprint,fingerprint);assert.equal(BUNDLE.manifestRevision,Core.manifestRevision(MANIFEST));
 assert.equal(BUNDLE.encoding,'templates-v1');assert.deepEqual(BUNDLE.valueFields,Core.FIELDS);
 assert.equal(BUNDLE.textEncoding,'dictionary-v1');assert.ok(BUNDLE.texts.length<1000);
 assert.ok(fs.statSync(path.join(ROOT,'data/derived/nutritrace-index-v90.json')).size<16*1024*1024,'Repeated source prose must remain compact in the production archive.');
});

test('V90 every stored result retains its exact original nutrient reference and coherent classification evidence',()=>{
 const byChunk=new Map();for(const row of SOURCE_INDEX){if(!byChunk.has(row.chunk))byChunk.set(row.chunk,[]);byChunk.get(row.chunk).push(row);}
 const totals={calculated:0,bounded:0,estimated:0,excluded:0,insufficient:0,incoherent:0}, grades={A:0,B:0,C:0,D:0,E:0};
 const ids=new Set(SOURCE_INDEX.map(row=>String(row.id)));let classified=0;
 // Process one chunk at a time. Do not regenerate all classifications inside
 // the parallel Node suite or retain the whole 126 MB nutrient database.
 for(const [number,rows]of byChunk){
  const detail=JSON.parse(fs.readFileSync(path.join(MASTER,'chunks',String(number).padStart(2,'0')+'.json'),'utf8'));
  for(const source of rows){
   const id=String(source.id), row=Build.unpackRow(BUNDLE,id);
   assert.ok(row,'Missing derived record '+id);assert.ok(Object.hasOwn(totals,row.status),'Unknown status '+id);totals[row.status]++;
   assert.deepEqual(row.reference,Core.reference(Core.sourceFood(source,detail[id],MANIFEST)),'Original reference changed for '+id);
   assert.ok(Array.isArray(row.missing)&&Array.isArray(row.assumptions));
   if(row.grade){
    assert.match(row.grade,/^[A-E]$/);classified++;grades[row.grade]++;
    assert.equal(row.reference.blocked.length,0,'Blocked original receives a letter '+id);
    assert.equal(row.method,({calculated:'calculated',bounded:'calculated-partial',estimated:'estimated'})[row.status],'Status and method disagree '+id);
    if(row.method==='estimated')assert.ok(row.assumptions.length,'Estimated letter without an explanation '+id);
    if(row.range)assert.ok(row.range.grades.includes(row.grade),'Letter outside its stated interval '+id);
   }else{assert.equal(row.grade,null);assert.equal(row.method,null);assert.ok(['excluded','insufficient','incoherent'].includes(row.status));}
   for(const assumption of row.assumptions){
    assert.equal(typeof assumption.field,'string');assert.equal(typeof assumption.ruleId,'string');assert.equal(typeof assumption.reason,'string');
    if(assumption.donors){assert.ok(assumption.donors.length>=3&&assumption.donors.length<=7);assert.equal(new Set(assumption.donors).size,assumption.donors.length);for(const donor of assumption.donors){assert.ok(ids.has(String(donor)),'Invented donor '+donor);assert.notEqual(String(donor),id,'Self donor '+id);}}
   }
  }
 }
 assert.deepEqual(BUNDLE.report.statusCounts,totals);assert.deepEqual(BUNDLE.report.gradeCounts,grades);
 assert.equal(BUNDLE.report.total,SOURCE_INDEX.length);assert.equal(BUNDLE.report.classified,classified);assert.equal(BUNDLE.report.withoutLetter,SOURCE_INDEX.length-classified);
 assert.equal(BUNDLE.report.letterCoverage,classified/SOURCE_INDEX.length);
 assert.equal(BUNDLE.report.recordCoverage,1);
});

test('V90 browser registration validates every production row and uses the same manifest and letters',()=>{
 assert.equal(Client.register(BUNDLE,MANIFEST),true);assert.equal(Client.sourceFingerprint,BUNDLE.sourceFingerprint);
 try{
  for(const source of SOURCE_INDEX){
   const row=Build.unpackRow(BUNDLE,String(source.id)), result=Client.lookup(source.id,MANIFEST);
   assert.ok(result,'Browser rejects stored ID '+source.id);assert.equal(result.grade,row.grade);assert.equal(result.method,row.method);assert.equal(result.status,row.status);
   assert.equal(result.comparable,!!row.grade);assert.equal(result.system,'nutritrace-index-v90');
   if(row.method==='estimated'){const excluded=Client.lookup(source.id,MANIFEST,{includeEstimates:false});assert.equal(excluded.grade,row.grade);assert.equal(excluded.comparable,false);}
  }
  assert.equal(Client.lookup('missing-id',MANIFEST),null);
  assert.equal(Client.lookup(SOURCE_INDEX[0].id,{...MANIFEST,built_at:'different-source'}),null);
 }finally{Client.clear();}
});

test('V90 generation and packed round-trip retain references, zeroes, missingness and the blocked-field mask',t=>{
 const f=fixture(t), master=Build.loadMaster(f.directory), initial=JSON.stringify([...master.details]);
 const generated=Build.generate(master), packed=Build.pack(generated);
 assert.deepEqual(Object.keys(packed.byId).sort(),['11','97']);assert.equal(packed.encoding,'templates-v1');
 for(const id of ['11','97'])assert.deepEqual(Build.unpackRow(packed,id),generated.byId[id]);
 assert.equal(Build.unpackRow(packed,'missing'),null);assert.equal(Build.unpackRow(packed,'11').reference.values.fiber,2.4);
 const blocked=Build.unpackRow(packed,'97');assert.equal(blocked.reference.values.sugar,0);assert.equal(blocked.reference.values.salt,1);assert.deepEqual(blocked.reference.blocked,['salt']);assert.equal(blocked.grade,null);assert.equal(blocked.status,'incoherent');
 assert.deepEqual(Build.verify(packed,clone(packed)),{verified:true,foods:2,classified:generated.report.classified,sourceFingerprint:master.sourceFingerprint});
 assert.equal(JSON.stringify([...master.details]),initial);assert.doesNotThrow(()=>Build.unchanged(master));
 assert.equal(Client.register(packed,f.manifest),true);try{assert.equal(Client.lookup(11,f.manifest).grade,generated.byId['11'].grade);assert.equal(Client.lookup(97,f.manifest).status,'incoherent');}finally{Client.clear();}
});

test('V90 verification rejects a modified template, per-food reference, source hash or source revision',t=>{
 const f=fixture(t), expected=Build.pack(Build.generate(Build.loadMaster(f.directory)));
 const wrongTemplate=clone(expected);wrongTemplate.templates[wrongTemplate.byId['11'][0]].grade='E';
 assert.throws(()=>Build.verify(expected,wrongTemplate),/non corrispondono/);
 const wrongRow=clone(expected);wrongRow.byId['11'][2]=900;
 assert.throws(()=>Build.verify(expected,wrongRow),/non corrispondono/);
 const wrongSource=clone(expected);wrongSource.sourceFiles['chunks/00.json']='0'.repeat(64);
 assert.throws(()=>Build.verify(expected,wrongSource),/non corrispondono/);
 assert.throws(()=>Build.verify(expected,{...expected,sourceFingerprint:'f'.repeat(64)}),/sorgente sono cambiati/);
 assert.throws(()=>Build.verify(expected,{...expected,manifestRevision:'different'}),/sorgente sono cambiati/);
 assert.throws(()=>Build.verify(expected,{...expected,methodVersion:'future'}),/versione/);
 const changedTexts=clone(expected);changedTexts.texts[0]='Evidence replaced';assert.throws(()=>Build.verify(expected,changedTexts),/non corrispondono/);
});

test('V91 text dictionary round-trip retains shared explanations and rejects corrupted references',t=>{
 const f=fixture(t),full=Build.generate(Build.loadMaster(f.directory)),packed=Build.pack(full);
 assert.equal(packed.textEncoding,'dictionary-v1');assert.ok(packed.texts.length>0);assert.ok(packed.texts.every(s=>typeof s==='string'));
 for(const id of Object.keys(full.byId))assert.deepEqual(Build.unpackRow(packed,id),full.byId[id]);
 const invalid=clone(packed);invalid.templates[invalid.byId['11'][0]].reason=invalid.texts.length;
 assert.throws(()=>Build.unpackRow(invalid,'11'),/Riferimento testuale/);
 const future=clone(packed);future.textEncoding='future';assert.throws(()=>Build.unpackRow(future,'11'),/Codifica/);
});

test('V90 source changes during a build are detected without modifying or repairing the Master',t=>{
 const f=fixture(t), master=Build.loadMaster(f.directory), file=path.join(f.directory,'chunks/00.json'), before=fs.readFileSync(file,'utf8');
 fs.writeFileSync(file,before+' ');
 assert.throws(()=>Build.unchanged(master),/Master modificato durante la generazione: chunks\/00.json/);
 assert.throws(()=>Build.generate(master),/Master modificato durante la generazione/);
 assert.equal(fs.readFileSync(file,'utf8'),before+' ','Detection must not silently rewrite the source.');
});

test('V90 incomplete or duplicate Master identities fail before producing a sidecar',t=>{
 const f=fixture(t), indexPath=path.join(f.directory,'index.json');
 fs.writeFileSync(indexPath,JSON.stringify([f.index[0],{...f.index[1],id:11}]));
 assert.throws(()=>Build.loadMaster(f.directory),/ID assente o duplicato/);
 fs.writeFileSync(indexPath,JSON.stringify([f.index[0]]));
 assert.throws(()=>Build.loadMaster(f.directory),/Indice Master incompleto/);
 fs.writeFileSync(indexPath,JSON.stringify(f.index));fs.writeFileSync(path.join(f.directory,'chunks/01.json'),JSON.stringify({'11':{id:11,n:{},nd:{}}}));
 assert.throws(()=>Build.loadMaster(f.directory),/ID duplicato nei chunk/);
});
