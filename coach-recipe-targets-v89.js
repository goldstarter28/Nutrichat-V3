/* Checks explicit recipe targets against local calculations. No model calls or writes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.NutriTraceCoachRecipeTargetsV89=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,' ').replace(/\s+/g,' ').trim();
const fmt=v=>finite(v)?v.toLocaleString('it-IT',{maximumFractionDigits:2}):'N/D';
const equalMass=(a,b)=>finite(a)&&finite(b)?Math.abs(a-b)<=.01:null;
function request(question){
 const q=norm(question),energy='(?:calorie|kcal|energia|apporto calorico|apporto energetico|densita energetica)',number='(\\d+(?:[.,]\\d+)?)',percent=number+'\\s*%',values=[],targetText=[];
 const add=(expression,index=1)=>{for(const m of q.matchAll(new RegExp(expression,'g'))){
  const clause=q.slice(Math.max(0,m.index-100),m.index+m[0].length).split(/[.!?;]|\s(?:ma|invece|pero)\s/).at(-1);
  if(/\bnon\s+(?:(?:voglio|devi|intendo|bisogna)\s+)?(?:ridurr\w*|riduc\w*|diminu\w*|tagli\w*|abbass\w*)\b/.test(clause))continue;
  values.push(Number(m[index].replace(',','.')));
  const tail=q.slice(m.index+m[0].length).match(/^\s*(?:(?:per\s+(?:100\s*(?:g|grammi)|porzione|fetta|pezzo))|totali|totale|complessive|complessiva)\b/);
  targetText.push(m[0]+(tail?.[0]||''));
 }};
 const reducing=/\b(?:ridurr\w*|riduc\w*|riduzion\w*|diminu\w*|meno|tagli\w*|abbass\w*)\b/.test(q);
 if(reducing){
  add(energy+'(?:\\s+(?:di|del|della|il|la|le|un|una|almeno|minimo|al|massimo|non|piu|meno|circa|totali|totale|complessive|complessivo|per|porzione|100|g|grammi)){0,10}\\s*(?:[-−–]\\s*)?'+percent);
  add(percent+'\\s+(?:(?:in|di)\\s+)?meno\\s+(?:(?:di|delle|di quelle|le)\\s+)?'+energy);
  add('(?:ridurr\\w*|riduc\\w*|diminu\\w*|tagli\\w*|abbass\\w*)(?:\\s+(?:di|del|almeno|il)){0,4}\\s*'+percent+'(?:\\s+(?:di|del|delle|l|le|il)){0,4}\\s*'+energy);
 }
 add('[-−–]\\s*'+percent+'\\s*(?:(?:di|delle|le)\\s+)?'+energy);
 if(new RegExp(energy).test(q))add('piu\\s+leggera\\s+(?:di|del)\\s*'+percent);
 const targets=[...new Set(values)];
 const requestedSameMass=/\ba parita di (?:peso|massa)\b|\b(?:stess[oa]|uguale|identic[oa]) (?:peso|massa)\b|\b(?:peso|massa)(?: totale| finale)? (?:uguale|identic[oa]|invariat[oa])\b|\b(?:mantieni|mantenendo|mantenere|conserva|conservando)(?:\s+(?:lo|la|il|stesso|stessa|totale|finale)){0,4}\s+(?:peso|massa)\b|\bsenza (?:cambiare|ridurre|modificare) (?:il |la )?(?:peso|massa)\b/.test(q);
 if(!targets.length&&!requestedSameMass)return null;
 const focus=targetText.join(' '),perPortion=/\bper (?:ogni |ciascuna )?(?:porzione|fetta|pezzo)\b|\ba porzione\b/.test(focus),total=/\b(?:calorie|kcal|energia)(?: della ricetta)? (?:totali|totale|complessive|complessiva)\b|\b(?:intera|tutta la) ricetta\b|\btotale (?:di |delle )?(?:calorie|kcal)\b/.test(focus),per100=/\bper 100\s*(?:g|grammi)\b/.test(focus);
 return {requestedReduction:targets.length===1?targets[0]:null,requestedSameMass,basis:requestedSameMass||per100?'per100g':perPortion?'perPortion':total?'total':'per100g',basisExplicit:requestedSameMass||per100||perPortion||total,ambiguous:targets.length>1,invalid:targets.some(n=>!finite(n)||n<0||n>100),upperBound:/\b(?:massimo|al massimo|non piu di)\b[^.!?]{0,25}\d+(?:[.,]\d+)?\s*%/.test(q)};
}
function facts(draft){
 const c=draft?.computed,mass=finite(c?.mass)&&c.mass>0?c.mass:null,kcal=finite(c?.kcal)&&c.kcal>=0?c.kcal:null,servings=finite(draft?.servings)&&draft.servings>0?draft.servings:null;
 return {mass,kcal,servings,per100:mass!==null&&kcal!==null?kcal*100/mass:null,perPortion:servings!==null&&kcal!==null?kcal/servings:null,portionWeight:mass!==null&&servings!==null?mass/servings:null,partial:!c||c.partial===true,estimated:typeof c?.estimated==='boolean'?c.estimated:null};
}
function evaluate(question,originalDraft,variantDraft){
 const wanted=request(question);if(!wanted)return null;
 const a=facts(originalDraft),b=facts(variantDraft),issues=[],sameMass=equalMass(a.mass,b.mass);let complete=true,actualReduction=null;
 const cannot=message=>{complete=false;issues.push(message);};
 if(wanted.ambiguous)cannot('La richiesta contiene più percentuali di riduzione calorica diverse: il target non è univoco.');
 if(wanted.invalid)cannot('La percentuale richiesta deve essere compresa fra 0 e 100.');
 if(wanted.upperBound)cannot('La richiesta pone un limite massimo di riduzione: occorre precisare il criterio prima di dichiararlo soddisfatto.');
 if(a.partial||b.partial)cannot('I calcoli di almeno una ricetta sono incompleti: mancano ingredienti, quantità o dati del database.');
 if(a.mass===null||b.mass===null)cannot('Manca la massa completa di almeno una ricetta.');
 const mixedBasis=a.estimated!==null&&b.estimated!==null&&a.estimated!==b.estimated;
 if(mixedBasis&&(wanted.basis!=='total'||wanted.requestedSameMass))cannot('Le masse non sono omogenee: una è stimata dagli ingredienti e l’altra è un peso finale misurato.');
 if(wanted.requestedReduction!==null&&!wanted.invalid){
  const key=wanted.basis==='total'?'kcal':wanted.basis==='perPortion'?'perPortion':'per100',first=a[key],second=b[key];
  if(first===null||second===null||!(first>0))cannot(wanted.basis==='perPortion'?'Mancano calorie o numero di porzioni verificabili per entrambe le ricette.':'Manca un valore energetico confrontabile per almeno una ricetta.');
  else if(!a.partial&&!b.partial)actualReduction=100*(first-second)/first;
  if(wanted.basis==='perPortion'&&a.portionWeight!==null&&b.portionWeight!==null&&equalMass(a.portionWeight,b.portionWeight)!==true)cannot('Le porzioni hanno pesi diversi: una porzione più piccola non dimostra una ricetta meno calorica a parità di porzione.');
 }
 if(!complete)actualReduction=null;
 if(wanted.requestedSameMass&&sameMass===false)issues.push('Il peso non è uguale: originale '+fmt(a.mass)+' g, variante '+fmt(b.mass)+' g.');
 if(wanted.requestedReduction!==null&&actualReduction!==null&&actualReduction+1e-9<wanted.requestedReduction)issues.push('Riduzione insufficiente: '+fmt(actualReduction)+'%, richiesta almeno '+fmt(wanted.requestedReduction)+'%.');
 const met=complete&&issues.length===0;
 const label=wanted.basis==='total'?'sul totale della ricetta':wanted.basis==='perPortion'?'per porzioni di uguale peso':'per 100 g';
 let message=complete?(met?'Obiettivo verificato sui calcoli locali.':'Obiettivo non raggiunto sui calcoli locali.'):'Obiettivo non verificabile con i dati disponibili.';
 if(wanted.requestedReduction!==null)message+=' Riduzione richiesta: almeno '+fmt(wanted.requestedReduction)+'% '+label+'.'+(actualReduction!==null?' Riduzione calcolata: '+fmt(actualReduction)+'%.':'');
 if(!wanted.basisExplicit&&wanted.requestedReduction!==null)message+=' Ho confrontato 100 g di entrambe le ricette per evitare che una quantità minore sembri un miglioramento della composizione.';
 if(a.mass!==null&&b.mass!==null)message+=' Masse: '+fmt(a.mass)+' → '+fmt(b.mass)+' g.';
 if(a.estimated===true&&b.estimated===true)message+=' Il confronto usa i pesi stimati della ricetta; non misura il peso dopo la cottura.';
 if(issues.length)message+=' '+issues.join(' ');
 return {complete,met,issues,requestedReduction:wanted.requestedReduction,basis:wanted.basis,actualReduction,sameMass,requestedSameMass:wanted.requestedSameMass,message};
}
function repairContext(question,originalDraft,variantDraft){
 const result=evaluate(question,originalDraft,variantDraft);if(!result||result.met)return null;
 const cleanFacts=d=>{const f=facts(d);return {massGrams:f.mass,kcal:f.kcal,kcalPer100g:f.per100,servings:f.servings,kcalPerPortion:f.perPortion,portionGrams:f.portionWeight,partial:f.partial,estimatedMass:f.estimated};};
 return 'Verifica locale della proposta: '+JSON.stringify({target:{reductionPercent:result.requestedReduction,basis:result.basis,sameMass:result.requestedSameMass},original:cleanFacts(originalDraft),variant:cleanFacts(variantDraft),issues:result.issues})+'\nProponi una sola revisione della variante con una tabella completa Ingrediente | Quantità (g). Conserva la ricetta originale. Non dichiarare raggiunto il target e non inventare nutrienti o quantità mancanti: le nuove dosi saranno ricalcolate localmente. Se il vincolo non è realizzabile o i dati non bastano, dichiaralo.';
}
return {evaluate,repairContext};
});
