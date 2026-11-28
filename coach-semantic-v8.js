/* General ingredient semantics. No nutrition is supplied by the LLM. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NutriTraceCoachSemanticV8=api;})(typeof window!=='undefined'?window:globalThis,function(){'use strict';
 const clean=(v,n=120)=>typeof v==='string'?v.trim().slice(0,n):'';
 const isDb=c=>/^db:[a-zA-Z0-9:_-]+$/.test(c?.id||'')&&!!clean(c.name);
 const validMass=g=>typeof g==='number'&&Number.isFinite(g)&&g>0&&g<=10000;
 const knownQty=raw=>/\d|\b(?:un|uno|una|mezzo|mezza|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\b/i.test(raw||'');
 const dedupe=cs=>[...new Map(cs.filter(isDb).map(c=>[c.id,c])).values()];
 function jobs(d){return (d?.items||[]).flatMap((x,i)=>{const needMatch=!x.choice,needMass=!validMass(x.grams)&&knownQty(x.raw);if(!needMatch&&!needMass)return [];return [{i,name:clean(x.name),raw:clean(x.raw,60),needMatch,needMass,candidates:dedupe(x.candidates||[]).slice(0,8).map(c=>clean(c.name,90))}];}).filter(j=>j.name);}
 async function improve(d,ask,lookup,{canContinue=()=>true}={}){
  const result={...d,items:(d.items||[]).map(x=>({...x,candidates:[...(x.candidates||[])]}))};
  // First pass: resolve existing candidate ambiguity, translations, and unit conversion. Second pass only if new candidates remain ambiguous.
  for(let pass=0;pass<2;pass++){
   const pending=jobs(result);if(!pending.length||!canContinue())break;
   if(pass===1&&!pending.some(x=>x.needMatch&&x.candidates.length))break;
   let improved=false;
   for(let start=0;start<pending.length;start+=20){if(!canContinue())return result;const batch=pending.slice(start,start+20);let plans;try{plans=await ask(batch);}catch{continue;}if(!canContinue())return result;
    for(const plan of (Array.isArray(plans)?plans:[])){
     const j=batch.find(x=>x.i===plan.i),item=result.items[plan.i];if(!j||!item)continue;const originals=dedupe(item.candidates).slice(0,8);
     if(j.needMass&&!validMass(item.grams)&&knownQty(item.raw)&&validMass(plan.grams)&&clean(plan.assumption)){item.grams=plan.grams;item.estimate=true;item.assumption='Stima AI: '+clean(plan.assumption);improved=true;}
     if(j.needMatch&&!item.choice&&Number.isInteger(plan.candidate)&&originals[plan.candidate]){item.choice=originals[plan.candidate].id;item.matchAssumption='Corrispondenza semantica AI: '+originals[plan.candidate].name;improved=true;}
     if(j.needMatch&&!item.choice&&pass===0){for(const query of [...new Set((Array.isArray(plan.queries)?plan.queries:[]).map(q=>clean(q,100)).filter(Boolean))].slice(0,4)){if(!canContinue())return result;try{const found=await lookup({...item,name:query});const candidates=dedupe(found?.candidates||[]);const prev=new Set(item.candidates.map(c=>c.id));item.candidates=[...item.candidates,...candidates.filter(c=>!prev.has(c.id))].slice(0,24);const exact=candidates.find(c=>c.id===found?.selectedId);if(exact&&plan.confidence==='high'){item.choice=exact.id;item.candidates=[exact,...item.candidates.filter(c=>c.id!==exact.id)];item.matchAssumption='Ricerca semantica AI: '+query+' → '+exact.name;improved=true;break;}if(candidates.some(c=>!prev.has(c.id)))improved=true;}catch{}}}
    }
   }
   if(!improved)break;
  }
  return result;
 }
 return {jobs,improve,knownQty};
});
