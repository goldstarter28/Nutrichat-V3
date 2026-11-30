'use strict';
// Actual application, React, bundled Master and derived archive. No external AI calls.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setup,wait,until,TODAY}=require('./dom-v73.cjs');
const APP=path.resolve(__dirname,'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(APP,p),'utf8'));
const unpack=(bundle,id)=>{const row=bundle.byId[String(id)];if(bundle.encoding!=='templates-v1')return row;if(!row)return null;const keys=bundle.valueFields;return {...bundle.templates[row[0]],reference:{officialName:row[1],values:Object.fromEntries(keys.map((key,i)=>[key,row[i+2]])),blocked:keys.filter((key,i)=>row[keys.length+2]&(1<<i))}};};
const report={version:'9.1.0',generatedAt:new Date().toISOString(),scope:'Real React app, real Master and derived index; actual search, all food imports, diary, provenance and period controls.',checks:[],limitations:['jsdom verifies DOM behavior; it does not measure painted layout or native service-worker lifecycle.','These tests verify consistency and provenance, not clinical validity or predictive accuracy of estimated grades.']};
let a;
async function check(name,fn){await fn();assert.deepEqual(a.errors,[],'No unhandled application errors');report.checks.push({name,status:'PASS'});console.log('PASS '+name);}
(async()=>{try{
 const bundle=read('data/derived/nutritrace-index-v90.json'),manifest=read('data/master/manifest.json'),index=read('data/master/index.json');
 a=await setup({days:91});const {w,q,all,button,click,input,nav,close,stored,logs,requests}=a,I=w.NutriTraceIndexV90,Q=w.NutriTraceFoodQualityV73;
 await until(()=>I.ready,'Derived index registers against the real Master manifest',20000);
 const candidates=index.filter(r=>unpack(bundle,r.id)?.method==='estimated'&&unpack(bundle,r.id)?.reference.values.kcal>0&&!/[()]/.test(r.name||''));
 const chosen=candidates.find(r=>/^rice\b/i.test(r.name_en||''))||candidates.find(r=>/^almonds?\b|^apples?\b/i.test(r.name_en||''))||candidates[0];assert.ok(chosen,'Database contains a usable estimated grade to exercise');
 const expected=unpack(bundle,chosen.id);let imported;
 await check('The complete derived archive loads once without AI calls or changes to personal records',async()=>{assert.equal(Object.keys(bundle.byId).length,manifest.food_count);assert.equal(requests.filter(r=>r.path==='/data/derived/nutritrace-index-v90.json').length,1);assert.equal(requests.filter(r=>r.path.startsWith('/api/')).length,0);for(const[k,v]of Object.entries(a.personal))assert.equal(w.localStorage.getItem(k),v);assert.ok(q('.aurora-app>.nt90-disclaimer'));});
 await check('Every real Master import agrees with its indexed grade and status without replacing nutrients',async()=>{
  let currentChunk=-1,chunk,count=0;for(const row of [...index].sort((a,b)=>a.chunk-b.chunk)){
   if(row.chunk!==currentChunk){currentChunk=row.chunk;chunk=read('data/master/chunks/'+String(row.chunk).padStart(2,'0')+'.json');}
   const d=unpack(bundle,row.id),food=w.masterToFood(row,chunk[String(row.id)],manifest,'Alias di collaudo'),before=JSON.stringify(food.label),result=I.resolveFood(food);
   assert.ok(result,'Imported row '+row.id+' resolves');assert.equal(result.grade,d.grade,'Imported row '+row.id+' '+row.name_en);assert.equal(result.status,d.status,'Imported status '+row.id);assert.equal(JSON.stringify(food.label),before);count++;
  }
  report.importSamples=count;assert.equal(count,38230);
 });
 await check('V91 method details expose combined sources and preserve nonquantified original declarations',async()=>{
  const id=Object.keys(bundle.byId).find(id=>unpack(bundle,id).assumptions.some(a=>a.contributions?.length>1));assert.ok(id);
  const result=I.lookup(id),host=w.document.createElement('div');w.document.body.appendChild(host);const reactRoot=w.ReactDOM.createRoot(host);
  reactRoot.render(w.React.createElement(Q.MethodInfo,{result}));await wait(80);
  assert.match(host.textContent,/Vincoli combinati/);assert.ok([...host.querySelectorAll('a')].some(a=>/fao.org/.test(a.href)));assert.match(host.textContent,/archivio derivato V9.1.0/);
  const unknownId=Object.keys(bundle.byId).find(id=>unpack(bundle,id).assumptions.some(a=>a.originalRemainsUnknown));assert.ok(unknownId);reactRoot.render(w.React.createElement(Q.MethodInfo,{result:I.lookup(unknownId)}));await wait(80);assert.match(host.textContent,/dichiarazione originale resta non quantificata/);
  reactRoot.unmount();host.remove();
 });
 await check('Master search and food detail expose the same grade with a visible estimate and the new name',async()=>{
  await nav('Ricerca');await input(q('input[aria-label="Cerca alimenti nel database"]'),chosen.name);await click(button('Cerca',q('.a-search-field')),400);
  const result=all('.searchResult').find(el=>q('b',el)?.textContent===chosen.name);assert.ok(result,'Exact Master search result is visible: '+chosen.name);assert.equal(q('.q73-grade',result).textContent,expected.grade);assert.match(q('.q73-badge-wrap',result).textContent,/Stima/);
  await click(button('Apri Master',result),350);await until(()=>q('.modal .nt90-food-index'),'Food detail renders index');assert.equal(q('.modal .nt90-food-index .q73-grade').textContent,expected.grade);assert.match(q('.modal .nt90-food-index').textContent,/Indice NutriTrace A–E/);assert.match(q('.modal .nt90-method').textContent,/Non costituisce un Nutri-Score ufficiale/);assert.equal(q('.modal .v611-score-scale'),null,'No competing old score graphic');assert.ok(q('.modal .v611-nova-scale'),'Existing NOVA visualization remains available');await click(button('Salva alimento',q('.modal')),200);imported=stored('nutritrace_foods').find(f=>String(f.masterId)===String(chosen.id));assert.ok(imported);assert.equal(Q.resolve(imported).grade,expected.grade);
 });
 await check('Archive and a real diary save retain the original nutrient values and classified identity',async()=>{
  const before=JSON.stringify(imported.label);await nav('Archivio');const card=all('.foodCards>article').find(el=>q('h3',el)?.textContent===imported.name);assert.ok(card);assert.equal(q('.q73-grade',card).textContent,expected.grade);await click(button('Aggiungi',card));await input(q('input[data-v5-grams]'),'100');await click(button('Aggiungi al pasto',q('.v5-selected-food')),80);if(q('.v5-meal-picker'))await click(button('Pranzo',q('.v5-meal-picker')),140);await until(()=>logs().some(l=>l.foodId===imported.id),'Real diary row saved');assert.equal(JSON.stringify(stored('nutritrace_foods').find(f=>f.id===imported.id).label),before);await nav('Oggi');const row=all('.v5-meal-food').find(el=>el.textContent.includes(imported.name));assert.ok(row);assert.equal(q('.q73-grade',row).textContent,expected.grade);await click(q('.v73-food-info',row));assert.ok(q('.v5-dialog .nt90-method'));assert.match(q('.v5-dialog .nt90-method').textContent,/quantità, frequenza/);await close();
 });
 await check('Statistics include estimates visibly, exclusion updates coverage, and returning the choice restores counts',async()=>{
  await nav('Analisi');const panel=q('.q73-history'),toggle=q('.q73-estimate-toggle input',panel);assert.ok(toggle.checked);const before=q('.q732-counted-foods strong',panel).textContent;const beforeStorage=w.NutriTraceEnvironment.storage.getItem('nutritrace_foods');assert.match(q('.q73-coverage',panel).textContent,/Stime incluse/);await click(toggle);assert.match(q('.q73-coverage',panel).textContent,/Stime escluse/);assert.notEqual(q('.q732-counted-foods strong',panel).textContent,before);await click(toggle);assert.equal(q('.q732-counted-foods strong',panel).textContent,before);assert.equal(w.NutriTraceEnvironment.storage.getItem('nutritrace_foods'),beforeStorage);assert.match(q('.v61-quality-panel').textContent,/Indice NutriTrace A–E:/);assert.doesNotMatch(q('.v61-quality-panel').textContent,/Nutri-Score versione 2023/);
 });
 await check('Mounted statistics refresh after index availability changes without editing food storage',async()=>{
  const panel=q('.q73-history'),before=q('.q732-counted-foods strong',panel).textContent,saved=w.NutriTraceEnvironment.storage.getItem('nutritrace_foods');I.clear();await wait(120);assert.notEqual(q('.q732-counted-foods strong',panel).textContent,before);assert.equal(I.register(bundle,manifest),true);await wait(180);assert.equal(q('.q732-counted-foods strong',panel).textContent,before);assert.equal(w.NutriTraceEnvironment.storage.getItem('nutritrace_foods'),saved);
 });
 await check('A manual nutrient edit cannot keep a stale derived grade and cancellation preserves saved values',async()=>{
  await nav('Archivio');const card=all('.foodCards>article').find(el=>q('h3',el)?.textContent===imported.name);await click(button('Modifica',card));const before=w.NutriTraceEnvironment.storage.getItem('nutritrace_foods');const calorieLabel=all('.modal .formGrid label').find(el=>el.textContent.startsWith('Calorie (kcal)'));assert.ok(calorieLabel);await input(q('input',calorieLabel),Number(imported.label.kcal)+100);assert.doesNotMatch(q('.modal .nt90-result-source').textContent,/archivio derivato V9/);await click(button('Annulla',q('.modal')));assert.equal(w.NutriTraceEnvironment.storage.getItem('nutritrace_foods'),before);
 });
 await check('Classification views issue no AI requests and preserve all personal-environment sentinels',async()=>{assert.equal(requests.filter(r=>r.path.startsWith('/api/')).length,0);assert.equal(requests.filter(r=>r.path==='/data/derived/nutritrace-index-v90.json').length,1);for(const[k,v]of Object.entries(a.personal))assert.equal(w.localStorage.getItem(k),v);});
 report.status='PASS';report.example={id:chosen.id,name:chosen.name,grade:expected.grade,method:expected.method};
 }catch(error){report.status='FAIL';report.failure=error.stack;console.error(error.stack);if(a)report.domExcerpt=a.w.document.body.textContent.slice(-12000);process.exitCode=1;}
 finally{if(a){report.errors=a.errors;a.dom.window.close();}const output=process.env.NUTRITRACE_QA_OUTPUT||path.join(APP,'.git/nutritrace-qa/v90/dom-index-v90.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks.length,output}));}
})();
