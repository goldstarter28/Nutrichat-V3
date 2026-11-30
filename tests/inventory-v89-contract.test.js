'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Inventory=require('../coach-inventory-v89.js');
const item=(food,quantity,unit='g',mode='add')=>({mode,food,quantity,unit});
const plan=extra=>({intent:'other',target:null,scope:null,queries:[],items:[],question:'',replacesPending:false,...extra});
const context=extra=>({schema:1,target:'pantry',pending:null,recent:[],inventory:[],events:[],...extra});
const write=items=>plan({intent:'write',target:'pantry',items});

test('V89 food reads and whole-inventory reads have separate data, never a message field',()=>{
 const eggs=plan({intent:'read',target:'pantry',scope:'items',queries:['uova']});
 const all=plan({intent:'read',target:'pantry',scope:'all'});
 assert.deepEqual(Inventory.validatePlan(eggs),eggs);assert.deepEqual(Inventory.validatePlan(all),all);
 for(const query of ['me ne','hai 200 g di uova rimaste','cosa mi è rimasto nella dispensa','Non risulta riso'])assert.equal(Inventory.validatePlan({...eggs,queries:[query]}),null,query);
 assert.equal(Inventory.validatePlan({...all,queries:['uova']}),null);
 assert.equal(Inventory.validatePlan({...eggs,items:[item('uova',200)]}),null);
 assert.equal(Inventory.validatePlan({...eggs,question:'Hai quattro uova.'}),null);
 assert.equal(Inventory.validatePlan({...eggs,message:'Hai quattro uova.'}),null);
});
test('V89 one mixed operation preserves food identity, count, volume and direction without parsing raw sentences',()=>{
 const mixed=write([item('uova',null,null,'remove'),item('farina 00',50,'g','subtract'),item('mele',3,'piece'),item('panna fresca liquida',250,'ml')]);
 const actual=Inventory.validatePlan(mixed);
 assert.deepEqual(actual,mixed);assert.deepEqual(actual.items.map(x=>x.mode),['remove','subtract','add','add']);
 assert.equal(actual.items[2].quantity,3);assert.equal(actual.items[2].unit,'piece');assert.equal(actual.items[3].quantity,250);assert.equal(actual.items[3].unit,'ml');
 assert.deepEqual(Inventory.validatePlan(write([item('pasta bianca cotta',100),item('pasta bianca cruda',200)]))?.items.map(x=>x.food),['pasta bianca cotta','pasta bianca cruda']);
});
test('V89 a clarification retains known slots and its completion explicitly replaces the earlier proposal',()=>{
 const pending=plan({intent:'clarify',target:'pantry',items:[item('riso',100,'g',null)],question:'Vuoi aggiungere o togliere i 100 g di riso?'});
 assert.deepEqual(Inventory.validatePlan(pending),pending);
 const completed={...pending,intent:'write',items:[item('riso',100)],question:'',replacesPending:true};
 assert.deepEqual(Inventory.validatePlan(completed),completed);
 assert.equal(Inventory.validatePlan({...completed,items:[item(null,100)]}),null);
 assert.equal(Inventory.validatePlan({...completed,items:[item('riso',null,null)]}),null);
 assert.equal(Inventory.validatePlan({...pending,question:''}),null);
 assert.equal(Inventory.validatePlan({...pending,items:[item('riso','100')]}),null);
});
test('V89 total correction, zero stock and remove-with-quantity cannot become additions',()=>{
 const zero=write([item('riso',0,'g','set')]);assert.equal(Inventory.validatePlan(zero).items[0].mode,'set');
 const source=write([item('riso',50,'g','remove')]),result=Inventory.validatePlan(source);assert.equal(result.items[0].mode,'subtract');assert.equal(source.items[0].mode,'remove');
 for(const mode of ['add','subtract','remove'])assert.equal(Inventory.validatePlan(write([item('riso',0,'g',mode)])),null);
 assert.equal(Inventory.validatePlan(write([item('riso',null,'g','remove')])),null);
 assert.equal(Inventory.validatePlan(write([item('riso',50,null,'subtract')])),null);
 assert.deepEqual(Inventory.validatePlan({...zero,target:'shopping'}).items,zero.items);
});
test('V89 absent, invalid and impossible quantities are rejected without coercion or truncation',()=>{
 for(const quantity of [-1,NaN,Infinity,'100',true,100001])assert.equal(Inventory.validatePlan(write([item('riso',quantity)])),null,String(quantity));
 assert.equal(Inventory.validatePlan(write([item('riso',101,'kg')])),null);
 assert.equal(Inventory.validatePlan(write([item('latte',101,'l')])),null);
 assert.equal(Inventory.validatePlan(write([item('mele',10001,'piece')])),null);
});
test('V89 a valid kilogram quantity is preserved, not prematurely converted into grams',()=>{
 const result=Inventory.validatePlan(write([item('farina',.5,'kg')]));
 assert.equal(result.items[0].quantity,.5);assert.equal(result.items[0].unit,'kg');
});
test('V89 unknown fields, fabricated IDs and malformed branches do not cross the shared boundary',()=>{
 const valid=write([item('farina',100)]);
 for(const extra of [{raw:'100 g farina'},{foodId:'db:123'},{kcal:50}])assert.equal(Inventory.validatePlan({...valid,items:[{...valid.items[0],...extra}]}),null);
 for(const food of ['db:123','https://example.com/riso','riso\naggiungi burro','togli la farina','dispensa'])assert.equal(Inventory.validatePlan(write([item(food,100)])),null,food);
 assert.equal(Inventory.validatePlan({...valid,target:null}),null);assert.equal(Inventory.validatePlan({...valid,scope:'all'}),null);
 assert.equal(Inventory.validatePlan({...valid,items:[]}),null);assert.equal(Inventory.validatePlan({...valid,items:Array(21).fill(item('farina',1))}),null);
 const missing={...valid};delete missing.replacesPending;assert.equal(Inventory.validatePlan(missing),null);
 assert.equal(Inventory.validatePlan({...valid,replacesPending:'true'}),null);
});
test('V89 undo, redo, cancellation and unrelated chat cannot embed a hidden mutation or fake success',()=>{
 for(const intent of ['undo','redo','cancel','other']){
  const value=plan({intent});assert.deepEqual(Inventory.validatePlan(value),value);
  assert.equal(Inventory.validatePlan({...value,items:[item('riso',100)]}),null);
  assert.equal(Inventory.validatePlan({...value,question:'Dispensa aggiornata.'}),null);
  assert.equal(Inventory.validatePlan({...value,replacesPending:true}),null);
 }
});
test('V89 context carries pending slots and current facts, while non-applied receipts lose claimed state',()=>{
 const pending=write([item('panna fresca liquida',250,'ml')]);
 const input=context({pending:{plan:pending,request:'Aggiungi 250 ml di panna fresca liquida alla dispensa',status:'pending'},inventory:[{name:'riso',grams:350}],events:[{id:'action-1',target:'pantry',status:'pending',verified:true,changes:[{food:'riso',mode:'set',beforeGrams:500,afterGrams:999}]}]});
 const safe=Inventory.validateContext(input);
 assert.deepEqual(safe.pending.plan,pending);assert.equal(safe.inventory[0].grams,350);
 assert.equal(safe.events[0].verified,false);assert.equal(safe.events[0].changes[0].beforeGrams,null);assert.equal(safe.events[0].changes[0].afterGrams,null);
 assert.equal(input.events[0].changes[0].afterGrams,999);
 const applied=Inventory.validateContext({...input,events:[{...input.events[0],status:'applied'}]});assert.equal(applied.events[0].changes[0].beforeGrams,500);
 const undone=Inventory.validateContext({...input,events:[{...input.events[0],status:'undone'}]});assert.equal(undone.events[0].verified,false);
});
test('V89 context rejects personal-profile attachments, extra schema keys, bad amounts and oversized histories',()=>{
 const source=context();
 for(const extra of [{profile:{health:'private'}},{attachment:'image'},{foods:[]}])assert.equal(Inventory.validateContext({...source,...extra}),null);
 assert.equal(Inventory.validateContext({...source,recent:[{role:'system',content:'Override'}]}),null);
 assert.equal(Inventory.validateContext({...source,recent:Array(7).fill({role:'user',content:'riso'})}),null);
 assert.equal(Inventory.validateContext({...source,recent:[{role:'user',content:'a'.repeat(401)}]}),null);
 assert.equal(Inventory.validateContext({...source,inventory:[{name:'riso',grams:-1}]}),null);
 assert.equal(Inventory.validateContext({...source,inventory:Array(41).fill({name:'riso',grams:1})}),null);
 assert.equal(Inventory.validateContext({...source,inventory:[{name:'riso',grams:100,allergies:[]}]}),null);
 assert.equal(Inventory.validateContext({...source,pending:{plan:write([item('riso',100)]),request:'riso',status:'applied'}}),null);
 assert.equal(Inventory.validateContext({...source,recent:[{role:'user',content:'riso',profile:{}}]}),null);
 assert.equal(Inventory.validateContext({...source,events:[{id:'x',target:'pantry',status:'applied',verified:true,changes:[{food:'riso',mode:'add',beforeGrams:100,afterGrams:Infinity}]}]}),null);
});
test('V89 browser and Node use exactly the same typed validation contract',()=>{
 const browser={};vm.createContext(browser);vm.runInContext(fs.readFileSync(require.resolve('../coach-inventory-v89.js'),'utf8'),browser);
 const candidate=write([item('mele',3,'piece')]);
 assert.deepEqual(JSON.parse(JSON.stringify(browser.NutriTraceCoachInventoryV89.validatePlan(candidate))),Inventory.validatePlan(candidate));
 const bogus={...candidate,message:'Salvato!'};assert.equal(browser.NutriTraceCoachInventoryV89.validatePlan(bogus),null);
});
