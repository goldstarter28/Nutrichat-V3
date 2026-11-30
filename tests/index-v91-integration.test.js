'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../scripts/abcde-core-v90.js'),T=require('../scripts/abcde-taxonomy-v90.js'),I=require('../scripts/abcde-inference-v91.js'),D=require('../scripts/abcde-beverages-v91.js'),B=require('../scripts/build-nutritrace-index-v90.js'),A=require('../scripts/audit-index-v91.js'),Client=require('../nutritrace-index-client-v90.js');
const ROOT=path.resolve(__dirname,'..'),read=p=>JSON.parse(fs.readFileSync(path.join(ROOT,p),'utf8'));
const manifest=read('data/master/manifest.json'),index=new Map(read('data/master/index.json').map(r=>[String(r.id),r])),chunks=new Map();
function real(id){
 const row=index.get(String(id));assert.ok(row,'Real Master ID '+id);
 if(!chunks.has(row.chunk))chunks.set(row.chunk,read('data/master/chunks/'+String(row.chunk).padStart(2,'0')+'.json'));
 const detail=chunks.get(row.chunk)[String(id)],food=C.sourceFood(row,detail,manifest),r={id:String(id),row,detail,food,values:C.safeValues(food),sources:row.sources,meta:T.classify(food)};
 r.meta=D.enrich(r);r.inference=I.infer(r);return r;
}

test('V91 real Master identities survive the complete taxonomy, density and inference pipeline',()=>{
 for(const [id,category] of [[37,'cheese'],[38,'cheese'],[116,'fats-nuts-seeds'],[6095,'cheese'],[6842,'fats-nuts-seeds'],[6424,'general'],[2631,'red-meat'],[1516,'general'],[1841,'fats-nuts-seeds'],[3196,'general'],[2473,'general'],[2981,'general'],[16635,'beverage'],[13484,'general'],[30235,'general'],[13673,'general']]){
  const r=real(id);assert.equal(r.meta.category,category,id+' '+r.food.officialName);
  if(category!=='beverage')assert.equal(r.meta.density,undefined,'No liquid basis invented for '+r.food.officialName);
 }
 for(const id of [16143,27430]){const r=real(id);assert.ok(r.meta.excluded,r.food.officialName);assert.equal(C.classifyRecord(r).grade,null);}
});

test('V91 actual juice dilution preserves the stated fraction and quoted sweeteners remain scoped',()=>{
 assert.equal(real(6100).meta.fvl.value,60);assert.equal(real(18958).meta.fvl.value,50);
 const r=real(1060);assert.notEqual(r.meta.fvl.value,100,'Added sugar and dilution cannot silently become pure juice.');
 for(const name of ['Apple juice, without aspartame','Tea, brewed, not sweetened with aspartame']){
  const food={officialName:name,name,masterCategory:'Beverages'},meta=T.classify(food);assert.notEqual(meta.sweeteners?.value,true,name);
 }
 const positive=T.classify({officialName:'Cola, with aspartame and without added sugar',masterCategory:'Beverages'});assert.equal(positive.sweeteners.value,true);
});

test('V91 vinegar recovery does not manufacture protein and cream keeps all original nutrients',()=>{
 for(const id of [9,10,116,117]){
  const r=real(id),before=JSON.stringify(r.detail),q=C.classifyRecord(r);
  assert.ok(q.grade,r.food.officialName);assert.equal(q.method,'estimated');assert.equal(JSON.stringify(r.detail),before);
  assert.deepEqual(q.reference.values,C.reference(r.food).values);
  assert.equal(q.assumptions.some(a=>a.field==='protein'&&a.ruleId==='food-identity-logical-absence-v91'),false);
 }
});

test('V91 audit counts gains, withdrawals and corrected letters separately on the same source IDs',()=>{
 const baseline=read('docs/index-v91-baseline.json'),bundle=read('data/derived/nutritrace-index-v90.json'),report=A.compare(baseline,bundle);
 const t=report.transitions;assert.equal(t.gained-t.lost,bundle.report.classified-baseline.report.classified);
 assert.equal(t.gained+t.changedLetter+t.unchangedLetter,bundle.report.classified);
 assert.equal(report.remaining.items.length,bundle.report.withoutLetter);
 assert.equal(Object.values(report.remaining.insufficientGroups).reduce((a,b)=>a+b,0),report.remaining.insufficient);
 assert.throws(()=>A.compare({...baseline,sourceFingerprint:'changed'},bundle),/stesso Master/);
});

test('V91 browser exposes the actual method version and rejects an unsupported future revision',()=>{
 const bundle=read('data/derived/nutritrace-index-v90.json');assert.equal(bundle.methodVersion,'9.1.0');assert.equal(Client.register(bundle,manifest,{takeOwnership:true}),true);
 const r=Client.lookup('9',manifest);assert.equal(r.methodVersion,'9.1.0');assert.match(r.source,/V9.1.0$/);assert.ok(Array.isArray(r.unresolved));
 assert.equal(Client.register({...bundle,methodVersion:'9.2.0'},manifest),false);assert.equal(Client.ready,false);
});

test('V91 verifier rejects altered method citations and disclaimers as well as changed values',()=>{
 const bundle=read('data/derived/nutritrace-index-v90.json');
 assert.throws(()=>B.verify(bundle,{...bundle,methodSources:{}}),/fonti non corrispondono/);
 assert.throws(()=>B.verify(bundle,{...bundle,disclaimer:'Official certified classification'}),/avvertenze/);
});
