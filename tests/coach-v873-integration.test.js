'use strict';
// Executed in the complete repository by the installer and CI. Uses the real existing
// fixture (local catalogue/resolver, transactional adapter and persistence).
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,cmd,grams,P}=require('./fixtures/pantry-v872');
const C=require('../coach-client-v81');
const add='Aggiungi alla mia dispensa 500 g di farina 00, 6 uova, 1 litro di latte e 200 g di cioccolato fondente.';
const audit='Per quanto riguarda la farina, sei sicuro della quantità che hai registrato?';
const purchase='Ho comprato tutto tranne il burro e ho comprato solo 500 g di farina.';
const remaining='Ho comprato anche i 500 g di farina rimanenti.';
const snap=f=>f.session.snapshot();
function remember(h,q,a,r){h.push({role:'user',content:q},{role:'assistant',content:r.message,actions:[{...a,status:'applied',result:r}]});return h.at(-1).actions[0];}
async function apply(f,h,q){const req=P.contextualRequest(q,h);assert.equal(req?.kind,'command',q);const a=await cmd(f,req.command);const r=await f.session.apply(a);assert.equal(r.verified,true);return remember(h,q,a,r);}
test('V873 complete repository: confirmed operation history, scoped undo, purchase transfer and durable state',async()=>{
 const f=fixture(),h=[];await apply(f,h,add);await apply(f,h,'Ho utilizzato 150 g di farina, 2 uova e 200 ml di latte. Aggiorna la mia dispensa.');await apply(f,h,'Rimuovi dalla dispensa il cioccolato fondente e le uova.');await apply(f,h,'Mi sono rimasti soltanto due etti di farina e mezzo litro di latte, sistema la dispensa.');assert.equal(grams(f,'flour'),200);assert.equal(grams(f,'milk'),515);
 for(let i=0;i<2;i++){const answer=C.operationalReply(audit,h,snap(f));assert.match(answer,/prima: 500 g; dopo: 350 g/);assert.match(answer,/prima: 350 g; dopo: 200 g/);h.push({role:'user',content:audit},{role:'assistant',content:answer});}
 const a=await apply(f,h,'Puoi metterla a 250 per favore?');assert.equal(grams(f,'flour'),250);const u=P.contextualRequest("Annulla l'ultima modifica alla dispensa.",h);assert.equal(u.actionId,a.id);assert.equal(grams(f,'flour'),250);const ur=await f.session.undo(u.undoToken);assert.equal(ur.status,'undone');a.status='undone';a.result=ur;assert.equal(grams(f,'flour'),200);assert.equal(grams(f,'milk'),515);
 await apply(f,h,'Aggiungi 3 mele e togli 50 g di farina dalla dispensa.');await apply(f,h,'Aggiungi anche 2 banane.');assert.equal(grams(f,'flour'),150);assert.equal(grams(f,'apple'),546);assert.equal(grams(f,'banana'),236);
 await apply(f,h,'Aggiungi 500 g di riso alla dispensa.');await apply(f,h,'Ho utilizzato 100 g di riso crudo.');assert.equal(grams(f,'rice'),400);
 await apply(f,h,'Aggiungi alla lista della spesa 1 kg di farina 00, 200 g di burro e 1 litro di latte.');await apply(f,h,purchase);assert.equal(grams(f,'flour'),650);assert.equal(grams(f,'milk'),1545);assert.equal(grams(f,'butter'),undefined);const read=await f.session.read({resource:P.readResource('Cosa mi manca ancora da comprare?')},{local:true});assert.match(C.shoppingReply(read.shopping),/Burro: 200 g/);assert.match(C.shoppingReply(read.shopping),/Farina.*500 g/i);
 await apply(f,h,remaining);assert.equal(grams(f,'flour'),1150);assert.match(C.operationalReply('Ho già trasferito la farina nella dispensa?',h,snap(f)),/tutta la quantità/);await assert.rejects(()=>cmd(f,remaining),/già trasferiti/);assert.equal(grams(f,'flour'),1150);assert.deepEqual(f.state.logs,[]);const stored=JSON.parse(f.storage.getItem('nutritrace_profile_v23'));assert.equal(stored.plannerV72.pantry.find(x=>x.foodId==='flour').grams,1150);assert.equal(stored.shoppingV73.items.find(x=>x.foodId==='butter').transferredGramsV86,0);
});
test('V873 complete repository: actual stored plain raw/cooked identities stay distinct',async()=>{const archive=[{id:'raw',name:'Riso, brillato',officialName:'Rice polished, raw',servingGrams:100,label:{kcal:352}},{id:'cooked',name:'Rice boiled',servingGrams:100,label:{kcal:130}},{id:'noodle',name:'Rice noodles boiled',servingGrams:100,label:{kcal:110}}],f=fixture({archive}),h=[];await apply(f,h,'Aggiungi 500 g di riso alla dispensa.');await apply(f,h,'Ho utilizzato 100 g di riso crudo.');await apply(f,h,'Aggiungi anche 200 g di riso cotto.');assert.equal(grams(f,'raw'),400);assert.equal(grams(f,'cooked'),200);assert.equal(grams(f,'noodle'),undefined);});
