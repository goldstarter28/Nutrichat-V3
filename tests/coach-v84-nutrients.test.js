'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../diary-v5');global.NutriTraceDiaryV5=D;
global.NutriTraceIntelligence=require('../nutrition-intelligence-v61');
global.NutriTracePlanner=require('../planner-v72');
global.NutriTraceDiaryActionsV73=require('../diary-actions-v73');
const A=require('../coach-actions-v73'),App=require('../app-actions-v73'),R=require('../coach-recipe-v737');
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 // Deliberate non-100g source base catches double scaling of user-entered values.
 const sources={'db:sugar':{id:'master-sugar',masterId:'sugar',name:'Sugar, white',servingGrams:250,label:{kcal:1000,protein:0,carbs:250,fat:null,fiber:null},nutrients:[],sources:[{name:'Synthetic test source'}]},'db:flour':{id:'master-flour',masterId:'flour',name:'Wheat flour',servingGrams:100,label:{kcal:350,protein:10,carbs:70,fat:1,fiber:3},nutrients:[]}};
 let state={foods:[clone(sources['db:sugar'])],recipes:[],logs:[],profile:{},goals:[],qualityState:{},meals:[],today:'2026-11-29'},commits=0;
 const storage=new Map();storage.setItem=storage.set.bind(storage);storage.getItem=k=>storage.get(k)??null;storage.removeItem=storage.delete.bind(storage);
 const adapter=App.create({getState:()=>state,setState:s=>{state=s;},storage,resolveFood:async id=>sources[id]});
 const commit=adapter.commit;adapter.commit=async(...a)=>{commits++;return commit(...a);};
 const session=A.createSession(adapter,()=>({nutrition:true,recipes:true}),()=>({}));
 const draft={name:'Fixture',source:'user-text',servings:2,items:[{name:'Sugar, white',grams:25,choice:'db:sugar',manualChoice:true,candidates:[{id:'db:sugar',name:'Sugar, white'},{id:'db:flour',name:'Wheat flour'}]},{name:'Wheat flour',grams:50,choice:'db:flour',manualChoice:true,candidates:[{id:'db:flour',name:'Wheat flour'}]}]};
 return {sources,session,storage,draft,get state(){return state;},get commits(){return commits;}};
}
function manualRequest(manual,foodId='db:sugar'){return {operation:'create_recipe',name:'Manual fixture',servings:2,ingredients:[{foodId,grams:25,manualNutrients:manual},{foodId:'db:flour',grams:50}]};}
test('V84 nutrient zero is a known value; empty, null and invalid values remain missing',()=>{
 for(const v of [0,'0','0,0','0.00'])assert.equal(R.nutrientValue(v),0);
 for(const v of [null,undefined,'',' ',false,NaN,Infinity,-1,'n/d'])assert.equal(R.nutrientValue(v),null);
 assert.equal(R.nutrientValue('0,06'),.06);assert.deepEqual(R.missingFields({protein:0,carbs:0,fat:.06,fiber:null}),['fiber']);
});
test('V84 actual Actions/Diary calculation preserves known zeros and missing macro provenance',async()=>{
 const f=fixture(),before=JSON.stringify(f.sources),r=await R.calculateDraft(f.draft,f.session);
 assert.deepEqual(r.draft.items[0].nutrientFacts,{kcal:400,protein:0,carbs:100,fat:null,fiber:null});
 assert.equal(r.draft.computed.nutrients.protein,5);assert.equal(r.draft.computed.nutrients.carbs,60);assert.equal(r.draft.computed.nutrients.fat,null);assert.equal(r.draft.computed.knownNutrients.fat,.5);assert.deepEqual(r.draft.computed.missingNutrients.fat,['Sugar, white']);assert.equal(r.draft.computed.nutrients.fiber,null);assert.equal(r.draft.computed.kcal,275);
 assert.equal(JSON.stringify(f.sources),before);assert.equal(f.commits,0);
});
test('V84 explicit manual zero completes absent data only and corrects totals without any write',async()=>{
 const f=fixture(),before=JSON.stringify(f.sources),a=await R.calculateDraft(f.draft,f.session);
 const draft=clone(a.draft);Object.assign(draft.items[0],{manualNutritionFor:'db:sugar',manualNutrients:{fat:'0',fiber:'1,25'}});
 const r=await R.calculateDraft(draft,f.session),c=r.draft.computed;
 assert.equal(c.nutrients.fat,.5);assert.equal(c.nutrients.fiber,1.81);assert.equal(c.nutrients.protein,5);assert.equal(c.coverage.fat,1);assert.equal(c.coverage.fiber,1);assert.equal(c.perPortion,137.5);assert.equal(c.per100,275*100/75);
 assert.deepEqual(c.manualSources.map(x=>[x.key,x.value]),[['fat',0],['fiber',1.25]]);assert.equal(f.commits,0);assert.equal(JSON.stringify(f.sources),before);assert.equal(f.state.recipes.length,0);
 assert.equal(r.proposal.request.ingredients[0].manualNutrients.fat,0);
});
test('V84 manual archive roundtrip uses a personal derived food and matches verified preview exactly',async()=>{
 const f=fixture(),sourceBefore=JSON.stringify(f.sources),archivedOriginal=JSON.stringify(f.state.foods[0]);
 const p=await f.session.prepare(manualRequest({fat:0,fiber:1.25}),{local:true});
 assert.equal(f.commits,0);assert.equal(f.state.recipes.length,0);assert.equal(p.totals.values.fat,.5);assert.equal(p.totals.values.fiber,1.81);
 const previewDerived=p.payload.foods.find(x=>x.manualNutritionV84);assert.equal(previewDerived.masterId,undefined);assert.equal(previewDerived.servingGrams,250);assert.equal(previewDerived.label.fiber,3.125);assert.equal(previewDerived.label.fat,0);assert.equal(previewDerived.labelEvidence.fat.evidence,'user_entered');
 const receipt=await f.session.apply(p);assert.equal(f.commits,1);assert.equal(f.state.recipes.length,1);assert.equal(JSON.stringify(f.sources),sourceBefore);assert.equal(JSON.stringify(f.state.foods.find(x=>x.id==='master-sugar')),archivedOriginal);
 const savedRecipe=f.state.recipes[0],derived=f.state.foods.find(x=>x.id===savedRecipe.ingredients[0].foodId);assert.match(derived.id,/^coach-manual-/);assert.equal(derived.manualNutritionV84.sourceFoodId,'master-sugar');assert.equal(derived.manualNutritionV84.per100.fiber,1.25);
 const logs=savedRecipe.ingredients.map(x=>({...x,date:'2026-11-29'}));for(const key of ['kcal','protein','carbs','fat','fiber'])assert.equal(Number(D.stats(logs,f.state.foods,{id:key}).sum.toFixed(2)),p.totals.values[key]);
 await f.session.apply(p);assert.equal(f.commits,1);await f.session.undo(receipt.undoToken);assert.equal(f.state.recipes.length,0);assert.equal(f.state.foods.length,1);assert.equal(JSON.stringify(f.sources),sourceBefore);
});
test('V84 already known zeros and positive values cannot be overwritten by manual entries',async()=>{
 const f=fixture();for(const manual of [{protein:1},{protein:0},{carbs:0},{kcal:0}])await assert.rejects(()=>f.session.prepare(manualRequest(manual),{local:true}),e=>['KNOWN_NUTRIENT','INVALID_NUTRIENTS'].includes(e.code));
 assert.equal(f.commits,0);assert.equal(f.sources['db:sugar'].label.protein,0);
 const item={name:'A',choice:'db:sugar',manualNutritionFor:'db:sugar',nutrientFacts:{protein:0,carbs:100,fat:null,fiber:null},manualNutrients:{protein:99,fat:0}};assert.deepEqual(R.manualEntries(item),{fat:0});
});
test('V84 invalid local macro entries are rejected and missing fields remain empty',async()=>{
 const f=fixture();for(const value of [-1,100.01,Infinity,NaN,null,'0',false,[]])await assert.rejects(()=>f.session.prepare(manualRequest({fat:value}),{local:true}),e=>e.code==='INVALID_NUTRIENTS');
 for(const value of ['-1','100,01','abc',false,NaN])assert.throws(()=>R.manualEntries({name:'A',choice:'db:sugar',manualNutritionFor:'db:sugar',nutrientFacts:{fat:null},manualNutrients:{fat:value}}),/tra 0 e 100/);
 assert.deepEqual(R.manualEntries({name:'A',choice:'db:sugar',manualNutritionFor:'db:sugar',nutrientFacts:{fat:null},manualNutrients:{fat:''}}),{});assert.equal(f.commits,0);
});
test('V84 model tools cannot populate manual nutrients even with recipe and nutrition consent',async()=>{
 const f=fixture(),request=manualRequest({fat:0});await assert.rejects(()=>f.session.prepare(request),e=>e.code==='LOCAL_NUTRIENTS_ONLY');
 await assert.rejects(()=>f.session.handleTool({function:{name:'nutritrace_prepare',arguments:JSON.stringify(request)}}),e=>e.code==='LOCAL_NUTRIENTS_ONLY');assert.equal(f.commits,0);assert.equal(f.state.recipes.length,0);
});
test('V84 changing the selected food cannot apply manual nutrients from the previous reference',async()=>{
 const f=fixture(),d=clone(f.draft);Object.assign(d.items[0],{manualNutritionFor:'db:old',manualNutrients:{fat:99,fiber:88},nutrientFacts:{fat:null,fiber:null}});
 assert.deepEqual(R.manualEntries(d.items[0]),{});const r=await R.calculateDraft(d,f.session);assert.equal(r.draft.computed.nutrients.fat,null);assert.equal(r.proposal.request.ingredients[0].manualNutrients,undefined);
});
test('V84 invalid negative source placeholder is incomplete, not protected as a known zero',async()=>{
 const f=fixture();f.sources['db:sugar'].label.fat=-1;
 const r=await f.session.prepare(manualRequest({fat:0}),{local:true});assert.equal(r.totals.values.fat,.5);assert.equal(f.sources['db:sugar'].label.fat,-1);
});
function renderCard(draft,session){const old=global.React,state=[];let index=0;global.React={Fragment:'fragment',createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),useState:init=>{const i=index++;if(!Object.hasOwn(state,i))state[i]=typeof init==='function'?init():init;return[state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}];},useEffect:()=>{}};return {state,render(){index=0;return R.RecipeCard({draft,session,find:()=>{},onProposal:()=>{}});},close(){global.React=old;}};}
function nodes(tree,predicate){const out=[];function visit(x){if(!x||typeof x!=='object')return;if(predicate(x))out.push(x);for(const c of x.children||[])visit(c);}visit(tree);return out;}
test('V84 recipe card offers inputs only for absent nutrients; known zeros do not appear as missing',async()=>{
 const f=fixture(),r=await R.calculateDraft(f.draft,f.session),ui=renderCard(r.draft,f.session);try{const tree=ui.render(),labels=nodes(tree,x=>x.type==='label'&&x.children.some(c=>typeof c==='string'&&c.includes('N/D nella fonte')));assert.equal(labels.length,2);assert.match(labels[0].children[0],/Grassi/);assert.match(labels[1].children[0],/Fibre/);assert.doesNotMatch(labels.map(x=>x.children[0]).join(' '),/Proteine|Carboidrati/);assert.equal(nodes(tree,x=>x.type==='input'&&x.props.placeholder==='Dato non noto').length,2);}finally{ui.close();}
});
test('V84 actual recipe card field edits invalidate stale preview and changing identity clears manual entries',async()=>{
 const f=fixture(),r=await R.calculateDraft(f.draft,f.session),ui=renderCard(r.draft,f.session);try{let tree=ui.render();const input=nodes(tree,x=>x.type==='input'&&x.props.placeholder==='Dato non noto')[0];input.props.onChange({target:{value:'0'}});assert.equal(ui.state[0].items[0].manualNutrients.fat,'0');assert.equal(ui.state[3],null);tree=ui.render();nodes(tree,x=>x.type==='select')[0].props.onChange({target:{value:'db:flour'}});assert.equal(ui.state[0].items[0].manualNutrients,undefined);assert.equal(ui.state[0].items[0].manualNutritionFor,undefined);assert.equal(ui.state[0].items[0].nutrientFacts,undefined);}finally{ui.close();}
});
