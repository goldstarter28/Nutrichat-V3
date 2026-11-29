'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../coach-recipe-v737'),C=require('../coach-client-v81');
// Synthetic foods; these tests verify parsing and provenance, not nutritional quality.
const original={name:'Torta',source:'user-text',servings:8,items:[
 {name:'Farina 00',grams:180,choice:'db:1',candidates:[{id:'db:1',name:'Farina 00'}]},
 {name:'Yogurt greco 0%',grams:125,choice:'db:2',candidates:[{id:'db:2',name:'Yogurt greco 0%'}]},
 {name:'Zucchero',grams:80,choice:'db:3',candidates:[{id:'db:3',name:'Zucchero'}]},
 {name:'Olio EVO',grams:50,choice:'db:4',candidates:[{id:'db:4',name:'Olio EVO'}]}
]};
const table=(header='Riga',quantity='Quantità (g)',rows='| 2 | Yogurt greco 0% | 200 |\n| 3 | Zucchero | 50 |')=>`## Variante\n| ${header} | Ingrediente | ${quantity} |\n| :---: | --- | ---: |\n${rows}\n\nPorzioni: 8\n### Procedimento\nMescola e cuoci.`;
const parse=raw=>R.parseTable(raw,{variantOnly:true,originalDraft:original});
test('V84 compact table accepts structural header variants and explicit original row notation',()=>{
 for(const h of ['Riga','N.','Nr.','Numero riga','Indice','#','Riga originale'])for(const q of ['Quantità (g)','Quantità finale (g)','Nuova quantità (g)','Peso finale (g)','Grammi finali']){
  const d=parse(table(h,q,'| Riga 2 | Yogurt greco 0% | **200 g** |\n| 3. | Zucchero | 50 g |'));
  assert.ok(d,`${h}/${q}`);assert.deepEqual(d.items.map(x=>x.grams),[180,200,50,50]);assert.equal(d.items[0].choice,'db:1');assert.equal(d.servings,8);
 }
});
test('V84 table cell cleanup cannot turn a negative dose into a positive dose',()=>{
 for(const sign of ['-','−','–','—']){
  assert.equal(parse(table('Riga','Quantità (g)',`| 2 | Yogurt greco 0% | ${sign}200 |\n| 3 | Zucchero | 50 |`)),null);
  assert.equal(parse(`## Variante\n| Ingrediente | Quantità finale (g) |\n|---|---|\n| Farina 00 | ${sign}200 |\n| Zucchero | 50 |`),null);
 }
});
test('V84 invalid compact alias table never falls back to an incomplete full recipe',()=>{
 for(const h of ['N.','Indice','#']){
  for(const rows of ['| 2 | Yogurt greco 0% | 200 |\n| 2 | Zucchero | 50 |','| 9 | Yogurt greco 0% | 200 |\n| 3 | Zucchero | 50 |','| x | Yogurt greco 0% | 200 |\n| 3 | Zucchero | 50 |'])assert.equal(parse(table(h,'Quantità finale (g)',rows)),null);
 }
 assert.equal(parse(table('Riga','Quantità (g)')+'\n'+table('Indice','Peso finale (g)')),null);
});
test('V84 malformed doses, alternatives and malformed rows fail closed',()=>{
 for(const rows of ['| 2 | Yogurt greco 0% | 200 o 250 |','| 2 | Yogurt greco 0% | 200–250 g |','| 2 | Yogurt o ricotta | 200 |','| 2 | Yogurt greco 0% | 200 | 300 |','| + | Farina | 0 |'])assert.equal(parse(table('Indice','Grammi finali',rows)),null);
});
test('V84 removed rows require original identity; replacements discard former DB references',()=>{
 assert.equal(parse(table('Riga','Quantità (g)','| 3 | Miele | 0 |')),null);
 const replacement=parse(table('Riga','Quantità (g)','| 3 | Miele | 50 |'));
 assert.equal(replacement.items[2].name,'Miele');assert.equal(replacement.items[2].choice,undefined);assert.equal(replacement.items[2].candidates,undefined);
 const removed=parse(table('Riga','Quantità (g)','| 3 | Zucchero | 0 |'));
 assert.equal(removed.items.length,3);assert.ok(removed.items.every(i=>i.name!=='Zucchero'));
});
test('V84 omitted ingredients preserve all facts, additions are unverified, original remains immutable',()=>{
 const before=JSON.stringify(original),d=parse(table('Riga','Quantità (g)','| 3 | Zucchero | 50 |\n| Aggiunta | Farina di avena | 20 |'));
 assert.equal(JSON.stringify(original),before);assert.equal(d.items[0].grams,180);assert.equal(d.items[0].choice,'db:1');assert.equal(d.items[0].reuseVerified,true);assert.equal(d.items[4].choice,undefined);assert.equal(d.items[4].grams,20);
});
test('V84 explicit final quantities beat old-quantity columns; ambiguous quantity columns are rejected',()=>{
 const d=parse('## Variante\n| Riga | Ingrediente | Quantità | Quantità finale (g) |\n|---|---|---|---|\n| 2 | Yogurt greco 0% | 125 | 200 |');assert.equal(d.items[1].grams,200);
 assert.equal(parse('## Variante\n| Riga | Ingrediente | Peso (g) | Quantità (g) |\n|---|---|---|---|\n| 2 | Yogurt greco 0% | 125 | 200 |'),null);
});
test('V84 plain section headings separate original and full variant tables',()=>{
 const raw='Ricetta originale:\n| Ingrediente | Quantità (g) |\n|---|---|\n| Farina | 180 |\n| Zucchero | 80 |\n\nVersione più leggera:\n- Una modifica motivata.\n\n| Ingrediente | Quantità finale (g) |\n|---|---|\n| Farina | 180 |\n| Zucchero | 50 |\n\nPorzioni: 8';
 const d=parse(raw);assert.ok(d);assert.deepEqual(d.items.map(x=>x.grams),[180,50]);assert.equal(d.servings,8);
});
test('V84 unavailable variant calculations do not erase useful recipe text or show invented nutrient columns',()=>{
 const raw='## Variante\nRiduci lo zucchero per modificare la dolcezza.\n| Modifica | Motivazione | Impatto kcal |\n|---|---|---|\n| Zucchero 50 g | Meno dolce | -120 kcal |\n| Yogurt 200 g | Umidità | +20 kcal |\n\nEnergia: 1520 kcal\n### Procedimento\nMescola e cuoci.';
 const text=C.recipeAnswer(raw,null,{unverified:true});assert.match(text,/Zucchero 50 g/);assert.match(text,/Yogurt 200 g/);assert.match(text,/Meno dolce/);assert.match(text,/Mescola e cuoci/);assert.match(text,/testo non verificato/);assert.doesNotMatch(text,/120 kcal|20 kcal|1520|Impatto kcal/);
});
test('V84 unverified ingredient table survives with only recipe columns',()=>{
 const raw='| Ingrediente | Quantità (g) | Proteine (g) | kcal |\n|---|---|---|---|\n| Farina | 180 | 16 | 680 |\n| Zucchero | 50 | 0 | 200 |';
 const text=C.recipeAnswer(raw,null,{unverified:true});assert.match(text,/Farina \| 180/);assert.match(text,/Zucchero \| 50/);assert.doesNotMatch(text,/\| Proteine|680|\| 200/);
});
test('V84 verification warning differs from unfinished transport and does not claim original is complete',()=>{
 const s=C.responseStatus({incomplete:true,failureCode:'COACH_VARIANT_MISSING'});assert.equal(s.kind,'variant');assert.match(s.text,/Variante non verificata/);assert.doesNotMatch(s.text,/Risposta non complet|originale.*disponibile/);
 assert.equal(C.responseStatus({incomplete:true,failureCode:'COACH_TIMEOUT'}).kind,'incomplete');assert.equal(C.responseStatus({incomplete:true,failureCode:'COACH_VARIANT_MISSING',truncated:true}).kind,'incomplete');assert.equal(C.responseStatus({}),null);
});
