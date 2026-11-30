'use strict';
// Independent counterexamples found while reviewing the real conversation controller.
const test=require('node:test'),assert=require('node:assert/strict');
const Client=require('../coach-inventory-client-v89.js');
const {fixture,stock,grams}=require('./fixtures/pantry-v872.js');
const empty=(intent,target='pantry')=>({intent,target,scope:null,queries:[],items:[],question:'',replacesPending:false});
const one=(food,quantity,unit='g',mode='add')=>({mode,food,quantity,unit});
const applied={id:'action-rice',operation:'pantry_command_v86',status:'applied',payload:{kind:'pantry',changes:[{foodId:'rice',mode:'add',grams:500,spokenName:'riso'}]},result:{status:'applied',verified:true,undoToken:'undo-rice',changes:[{foodId:'rice',beforeGrams:null,afterGrams:500}]}};
const history=[{role:'user',content:'Aggiungi 500 g di riso alla dispensa'},{role:'assistant',content:'Operazione applicata',actions:[applied]}];
const snapshot={foods:[{id:'rice',name:'Riso'},{id:'cooked',name:'Riso cotto'},{id:'egg',name:'Uova'}],profile:{plannerV72:{pantry:[{foodId:'rice',name:'Riso',grams:500},{foodId:'cooked',name:'Riso cotto',grams:200},{foodId:'egg',name:'Uova',grams:300}]}}};
const clarification={...empty('clarify'),items:[one('riso',100,'g',null)],question:'Vuoi aggiungere o togliere 100 g di riso?'};
const waiting=[...history,{role:'user',content:'Ora 100 g di riso'},{id:'pending-message',role:'assistant',content:clarification.question,inventoryV89:{request:'Ora 100 g di riso',status:'clarify',plan:clarification}}];

test('V89 review: an explicit shopping undo never targets a previous pantry operation',()=>{
 const question='Annulla l’ultima modifica della spesa';
 assert.equal(Client.route(question,history)?.target,'shopping');
 assert.equal(Client.localPlan(question,history,snapshot)?.target,'shopping');
});
test('V89 review: removing stock plus requesting a view must not silently become a read-only operation',()=>{
 for(const question of ['Rimuovi tutte le uova, mostra cosa rimane in dispensa.','Elimina le uova e mostra la dispensa.'])assert.notEqual(Client.localPlan(question,history,snapshot)?.intent,'read',question);
});
test('V89 review: asking about cooked rice does not also query the overlapping raw-rice name',()=>{
 const result=Client.localPlan('Quanto riso cotto ho in dispensa?',history,snapshot);
 assert.equal(result?.intent,'read');assert.deepEqual(result.queries,['Riso cotto']);
});
test('V89 review: a read with two destinations and an exclusion cannot default to the excluded pantry',()=>{
 const data={...snapshot,profile:{...snapshot.profile,shoppingV73:{id:'shopping',items:[{foodId:'egg',name:'Uova',grams:600}]}}};
 const result=Client.localPlan('Quante uova ho nella lista della spesa, senza contare quelle in dispensa?',history,data);
 assert.ok(result===null||result.intent==='read'&&result.target==='shopping','ambiguous multi-scope text must use semantic interpretation instead of pantry keyword priority');
});
test('V89 review: an individual shopping read preserves transferred quantity and labels the real remainder',async()=>{
 const f=fixture({shopping:{id:'list',from:'2026-11-30',to:'2026-11-30',items:[{foodId:'rice',name:'Riso, brillato',grams:500,transferredGramsV86:300,checked:false}]}});
 const card=await f.session.read({resource:'shopping',inventoryQueriesV89:['riso']},{local:true});
 assert.equal(card.queryResultsV89[0].item.transferredGramsV86,300);
 const reply=Client.readReply({...empty('read','shopping'),scope:'items',queries:['riso']},card,[]);
 assert.match(reply,/200\s*g/);assert.match(reply,/300\s*g/);assert.match(reply,/500\s*g/);
});
test('V89 review: an inventory read between a clarification and its answer keeps the known pending slots',()=>{
 const read={...empty('read'),scope:'items',queries:['uova']};
 const messages=[...waiting,{role:'user',content:'Quante uova ho?'},{role:'assistant',content:'6 pezzi',inventoryV89:{request:'Quante uova ho?',status:'read',plan:read}}];
 assert.equal(Client.pending(messages)?.plan.items[0].quantity,100);
 const completed=Client.localPlan('Aggiungere',messages,snapshot);
 assert.equal(completed?.intent,'write');assert.equal(completed?.replacesPending,true);assert.deepEqual(completed?.items,[one('riso',100)]);
});
test('V89 review: an ambiguous undo after a confirmed recipe cannot select an older pantry action',()=>{
 const messages=[...history,{role:'user',content:'Fammi una ricetta con le mele'},{role:'assistant',content:'Ricetta salvata',actions:[{id:'recipe',operation:'create_recipe',status:'applied',result:{undoToken:'undo-recipe'}}]}];
 assert.notEqual(Client.localPlan('Annulla',messages,snapshot)?.intent,'undo');
});
test('V89 review: cancelling the current unconfirmed request must not undo older committed stock',()=>{
 const result=Client.localPlan('Annulla quello che hai appena fatto',waiting,snapshot);
 assert.equal(result?.intent,'cancel');
});
test('V89 review: cancelled and superseded proposals cannot be applied or refreshed back into live proposals',async()=>{
 for(const status of ['cancelled','superseded']){
  const f=fixture({pantry:[stock('rice',500)]}),plan={...empty('write'),items:[one('riso',100)]};
  const proposal=await f.session.prepare({operation:'pantry_command_v86',command:'Aggiungi 100 g di riso',planV89:plan},{local:true});
  await assert.rejects(()=>f.session.apply({...proposal,status}));
  await assert.rejects(()=>f.session.refresh({...proposal,status}));
  assert.equal(grams(f,'rice'),500);assert.equal(f.commits,0);
 }
});
