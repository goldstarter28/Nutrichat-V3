const t=require('node:test'),a=require('node:assert/strict'),P=require('../pantry-v86');
t('semantic proposal need not be literal',()=>a.equal(P.validateIntentV88('pantry',{kind:'pantry',intent:'write',message:'',items:[{mode:'subtract',raw:'100 g di riso'}]}).operations[0].mode,'subtract'));
t('pending clarification routes short answer',()=>a.equal(P.semanticTargetV88('Aggiungere',[{role:'assistant',pendingInventoryV88:{target:'pantry',question:'Ora 100 g di pasta'}}]),'pantry'));
t('pronoun is not a food',()=>a.equal(P.validateIntentV88('pantry',{kind:'pantry',intent:'write',message:'',items:[{mode:'add',raw:'100 g di me ne'}]}),null));
t('cream volume is approximate',()=>a.equal(P.parseItem('250 ml di panna fresca liquida').grams,250));
t('read cannot include write items',()=>a.equal(P.validateIntentV88('pantry',{kind:'pantry',intent:'read',message:'uova',items:[{mode:'add',raw:'4 uova'}]}),null));
