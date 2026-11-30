'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,stock,grams}=require('./fixtures/pantry-v872.js');
const Client=require('../coach-inventory-client-v89');
const Presentation=require('../coach-client-v81');
const Targets=require('../coach-recipe-targets-v89');
const plan=(items,target='pantry')=>({intent:'write',target,scope:null,queries:[],items,question:'',replacesPending:false});
const item=(food,quantity,unit='g',mode='add')=>({food,quantity,unit,mode});
const prepare=(f,p)=>f.session.prepare({operation:'pantry_command_v86',command:'Richiesta interpretata con contesto',planV89:p},{local:true});

test('V89 typed mixed transaction keeps counts, directions and receipt read-back without text reparsing',async()=>{
 const f=fixture({pantry:[stock('flour',200),stock('egg',200)]});
 const p=await prepare(f,plan([item('uova',null,null,'remove'),item('farina',50,'g','subtract'),item('mele',3,'piece')]));
 assert.equal(f.commits,0);assert.equal(grams(f,'flour'),200);assert.equal(grams(f,'egg'),200);
 assert.deepEqual(p.payload.changes.map(c=>c.mode),['remove','subtract','add']);
 assert.equal(p.payload.changes[2].grams,546);assert.equal(p.payload.changes[2].countV874,3);
 assert.match(p.payload.changes[2].inputV89.assumption,/stima del catalogo/);
 const receipt=await f.session.apply(p);assert.equal(receipt.verified,true);
 assert.equal(grams(f,'flour'),150);assert.equal(grams(f,'egg'),undefined);assert.equal(grams(f,'apple'),546);
 const reapply=await f.session.apply(p);assert.equal(reapply.operationId,receipt.operationId);assert.equal(f.commits,1);
});
test('V89 resolving one invalid item prevents every mutation in a mixed proposal',async()=>{
 const f=fixture({pantry:[stock('flour',200)]}),before=JSON.stringify(f.state);
 await assert.rejects(()=>prepare(f,plan([item('farina',50,'g','subtract'),item('alimento non disponibile nel catalogo',10)])),/Corrispondenza|Non trovo/);
 assert.equal(JSON.stringify(f.state),before);assert.equal(f.commits,0);
});
test('V89 volume and count estimates retain their original measures in the confirmed request',async()=>{
 const f=fixture();const p=await prepare(f,plan([item('latte',1,'l'),item('uova',6,'piece')]));
 assert.equal(p.payload.changes[0].grams,1030);assert.equal(p.payload.changes[0].inputV89.quantity,1);assert.equal(p.payload.changes[0].inputV89.unit,'l');
 assert.equal(p.payload.changes[0].inputV89.estimated,true);assert.match(p.payload.changes[0].inputV89.assumption,/non è un peso misurato/);
 assert.equal(p.payload.changes[1].grams,300);assert.equal(p.payload.changes[1].countV874,6);
 assert.equal((await f.session.apply(p)).verified,true);
});
test('V89 editing a structured request cannot apply an old mismatching preview',async()=>{
 const f=fixture({pantry:[stock('rice',500)]}),p=await prepare(f,plan([item('riso',100)]));
 p.request.planV89.items[0].mode='subtract';
 await assert.rejects(()=>f.session.apply(p),e=>e.code==='STALE_PROPOSAL');
 assert.equal(grams(f,'rice'),500);assert.equal(f.commits,0);
});
test('V89 shopping absolute correction preserves transferred quantities and rejects impossible totals',async()=>{
 const f=fixture({shopping:{id:'s',source:'manual-v86',items:[{foodId:'rice',name:'Riso',grams:500,transferredGramsV86:300,checked:false}],issues:[]}});
 const p=await prepare(f,plan([item('riso',450,'g','set')],'shopping'));
 await f.session.apply(p);let row=f.state.profile.shoppingV73.items[0];assert.equal(row.grams,450);assert.equal(row.transferredGramsV86,300);
 const card=await f.session.read({resource:'shopping',inventoryQueriesV89:['riso']},{local:true});
 const read={...Client.empty('read','shopping'),scope:'items',queries:['riso']};assert.match(Client.readReply(read,card),/150 g da acquistare\/trasferire/);
 await assert.rejects(()=>prepare(f,plan([item('riso',250,'g','set')],'shopping')),/residua non può essere negativa/);
 assert.equal(f.state.profile.shoppingV73.items[0].grams,450);
});
test('V89 typed shopping can undo and redo exactly once with the same saved inputs',async()=>{
 const f=fixture(),p=await prepare(f,plan([item('riso',500)],'shopping'));
 const applied=await f.session.apply(p);await f.session.undo(applied.undoToken);
 const redo=await f.session.prepare({...p.request,redoV874:{kind:p.payload.kind,changes:p.payload.changes,revision:p.revision}},{local:true});
 const receipt=await f.session.apply(redo);assert.equal(receipt.verified,true);assert.equal(f.state.profile.shoppingV73.items[0].grams,500);
 await f.session.apply(redo);assert.equal(f.state.profile.shoppingV73.items[0].grams,500);
});
test('V89 model mass claims are not retained alongside contradictory locally calculated recipe cards',()=>{
 const result=Presentation.recipeAnswer('Procedimento: mescola e cuoci a 180 °C.\n> **Nota**: la somma è 560 g, quindi il peso rimane identico a quello originale.\nIl peso rimane invariato.\nLa consistenza può cambiare.',{name:'Variante',items:[{name:'Farina',grams:540}]},{quantitative:true});
 assert.doesNotMatch(result,/560|peso rimane|peso.*identico/);assert.match(result,/540 g/);assert.match(result,/180 °C/);assert.match(result,/consistenza può cambiare/);
});
test('V89 editing recipe cards updates both the comparison and target status without stale success text',()=>{
 const original={source:'user-text',computed:{partial:false,mass:590,kcal:2000,estimated:true}},variant={source:'assistant-table',computed:{partial:false,mass:540,kcal:1500,estimated:true}};
 let message={content:'vecchio testo',recipePresentationV89:{question:'Variante del brownie con almeno il 30% in meno di calorie a parità di peso.',prose:'Procedimento preservato.'},recipeDrafts:[original,variant]};
 message=Presentation.refreshRecipeMessageV89(message,Targets);assert.equal(message.recipeTargetV89.met,false);assert.equal(message.failureCode,'COACH_RECIPE_TARGET_NOT_MET');assert.match(message.content,/590 → 540/);
 message=Presentation.refreshRecipeMessageV89({...message,recipeDrafts:[original,{...variant,computed:{...variant.computed,mass:590,kcal:1200}}]},Targets);
 assert.equal(message.recipeTargetV89.met,true);assert.equal(message.incomplete,false);assert.equal(message.failureCode,undefined);assert.doesNotMatch(message.content,/540|non raggiunto/);assert.match(message.content,/40%/);
 message=Presentation.refreshRecipeMessageV89({...message,recipeDrafts:[original,{...variant,computed:null}]},Targets);
 assert.equal(message.recipeTargetV89.complete,false);assert.equal(message.recipeTargetV89.met,false);assert.doesNotMatch(message.content,/40%|Obiettivo verificato/);
});
