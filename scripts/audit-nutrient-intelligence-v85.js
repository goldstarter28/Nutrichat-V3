'use strict';
// Read-only audit: counts actual source data and conservative composition estimates separately.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const E=require('../coach-actions-v73').NutrientIntelligenceV85;
const increment=(obj,key,n=1)=>{obj[key]=(obj[key]||0)+n;};
function project(row,d,version){
 const label={},labelProvenance={},fields={};
 for(const [field,ids] of Object.entries(E.canonical)){
  const nd=ids.filter(id=>Array.isArray(d.nd?.[id])).map(id=>({id,status:String(d.nd[id][0]||'unknown')}));
  fields[field]={numeric:ids.some(id=>Array.isArray(d.n?.[id])),nd};
  const id=ids.find(id=>Array.isArray(d.n?.[id])&&typeof d.n[id][0]==='number'&&Number.isFinite(d.n[id][0]));
  if(id){const a=d.n[id],grade=String(a[6]||'C').toUpperCase(),warning=String(a[5]||'');label[field]=a[0];labelProvenance[field]={status:a[2]||'available',reliability:a[1],sources:a[3]||[],grade,warning,canonicalId:id,basis:'100g',estimated:/\bestimat(?:e|ed)\b|\bimputed\b|\bai(?:[_ -]?estimate)?\b/i.test(String(a[1])+' '+String(a[2])),quarantined:grade==='D'||/quarantin|conflict/i.test(String(a[2])+' '+warning)};}
 }
 return {id:'master-v73-'+row.id,masterId:row.id,masterVersion:version,name:row.name,officialName:row.name_en||row.name,servingGrams:100,label,labelProvenance,masterMacroEvidenceV85:{version:1,fields}};
}
async function audit(db){
 const manifest=JSON.parse(fs.readFileSync(path.join(db,'manifest.json'),'utf8')),raw=fs.readFileSync(path.join(db,'index.json')),index=JSON.parse(raw),byId=new Map(index.map(row=>[String(row.id),row]));
 const counters={foods:0,chunks:0,numericFields:0,explicitND:0,numericZeros:0,invalidNumbers:0,unindexedFoods:0};
 const allNutrients=Object.create(null),macro=Object.fromEntries(E.keys.map(k=>[k,{documented:0,zero:0,missing:0,blocked:0,eligible:0,deducible:0}])),rules={},samples=[],issues=[],incident={};
 const incidentIds=new Set(['13898','6673','174','6674','38174','28646','28246','38283','7241','16190','23509']);
 const getNutrient=k=>allNutrients[k]||(allNutrients[k]={numeric:0,zeros:0,invalid:0,nd:0,overlap:0,statuses:Object.create(null)});
 for(const name of fs.readdirSync(path.join(db,'chunks')).filter(n=>/\.json$/.test(n)).sort()){
  const chunk=JSON.parse(fs.readFileSync(path.join(db,'chunks',name),'utf8'));counters.chunks++;
  for(const [id,d] of Object.entries(chunk)){
   counters.foods++;
   for(const [k,a] of Object.entries(d.n||{})){const x=getNutrient(k);counters.numericFields++;x.numeric++;if(typeof a?.[0]!=='number'||!Number.isFinite(a[0])||a[0]<0){x.invalid++;counters.invalidNumbers++;}else if(a[0]===0){x.zeros++;counters.numericZeros++;}increment(x.statuses,'numeric:'+String(a?.[2]||'unknown'));}
   for(const [k,a] of Object.entries(d.nd||{})){const x=getNutrient(k);x.nd++;counters.explicitND++;if(Object.hasOwn(d.n||{},k))x.overlap++;increment(x.statuses,'nd:'+String(a?.[0]||'unknown'));}
   const row=byId.get(id);if(!row){counters.unindexedFoods++;continue;}
   const f=project(row,d,manifest.runtime_version),deduced=E.deductions(f),group=E.composition(f);
   for(const k of E.keys){const x=macro[k],v=E.numeric(f,k);if(v!==null){x.documented++;if(v===0)x.zero++;}else {x.missing++;if(E.blocked(f,k))x.blocked++;if(E.eligible(f,k))x.eligible++;if(deduced[k]){x.deducible++;increment(rules,deduced[k].rule);}}}
   if(Object.keys(deduced).length&&samples.length<80)samples.push({id,name:row.name,group,fields:Object.keys(deduced)});
   if(group==='water'&&Object.keys(f.label).length===0&&issues.length<80)issues.push({id,name:row.name,issue:'Plain water without numeric energy/macros'});
   if(incidentIds.has(id))incident[id]={name:row.name,raw:f.label,evidence:f.masterMacroEvidenceV85.fields,blocked:E.keys.filter(k=>E.blocked(f,k)),deducible:deduced};
  }
 }
 for(const n of manifest.nutrients||[]){if(n.id)getNutrient(n.id);}
 for(const v of Object.values(allNutrients))v.absent=Math.max(0,counters.foods-v.numeric-v.nd+v.overlap);
 // Sample the actual donor path for the cases previously reported. Lazy chunk cache (max 4).
 const cache=new Map();const resolve=async lookup=>{const row=byId.get(lookup.slice(3));if(!row)return null;const n=String(row.chunk).padStart(2,'0')+'.json';let c=cache.get(n);if(!c){c=JSON.parse(fs.readFileSync(path.join(db,'chunks',n),'utf8'));if(cache.size>=4)cache.delete(cache.keys().next().value);cache.set(n,c);}return c[String(row.id)]?project(row,c[String(row.id)],manifest.runtime_version):null;};
 for(const id of Object.keys(incident)){const f=await resolve('db:'+id);if(!f)continue;const r=await E.integrate(f,{catalog:{index,manifest},resolve});incident[id].proposedLocalIntegration=r.additions;incident[id].remainingUnknown=E.keys.filter(k=>E.numeric(r.food,k)===null);}
 return {schema:'nutritrace-nutrient-intelligence-audit-v85',runtimeVersion:manifest.runtime_version,indexSHA256:crypto.createHash('sha256').update(raw).digest('hex'),counters,macro,allNutrients,rules,samples,issues,incident,limitations:['Only runtime DB audited; original lineage/source import scripts required to prove lost zeros.','Deducible counts are potential local estimates, not modifications or analytical results.','Donor recovery was exercised on incident records only, not measured for all 38,230 foods.','No network or AI calls, no source changes.']};
}
if(require.main===module)audit(path.resolve(process.argv[2]||path.join(__dirname,'../data/master'))).then(x=>process.stdout.write(JSON.stringify(x,null,2)+'\n')).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={audit,project};
