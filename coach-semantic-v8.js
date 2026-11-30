/* General ingredient semantics: one compact batch for unresolved fields, with real candidate IDs kept locally. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.NutriTraceCoachSemanticV8=api;})(typeof window!=='undefined'?window:globalThis,function(root){'use strict';
 const F=root.NutriTraceCoachFoodResolverV81||(typeof require==='function'?require('./coach-food-resolver-v81.js'):null);
 const clean=(v,n=120)=>typeof v==='string'?v.trim().slice(0,n):'';
 const norm=v=>F?F.norm(v):String(v||'').toLowerCase().trim();
 const isDb=c=>c?.hasNutrition!==false&&/^db:[a-zA-Z0-9:_-]+$/.test(c?.id||'')&&!!clean(c.name);
 const validMass=g=>typeof g==='number'&&Number.isFinite(g)&&g>0&&g<=10000;
 function knownQty(raw){const s=F?F.normalizedQuantity(raw):String(raw||'');if(/\b(?:q\s*\.?\s*b\.?|quanto basta|to taste|a piacere)\b/i.test(s)||/\d\s*[–—-]\s*\d/.test(s))return false;if(/%/.test(s)&&!/(?:g|ml|kg)\b/i.test(s))return false;return /[1-9]|\b(?:un|uno|una|mezzo|mezza|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\b/i.test(s);}
 function reasonableMass(item,grams){if(!(grams>=.01&&grams<=10000))return false;const p=F?.parseLine?.(item.originalLine||item.raw+' '+item.name);if(!p?.count||p.quantityKind!=='household')return true;const unit=norm(p.measure),cap=/pizzic|pinch/.test(unit)?5:/cucchiain|teaspoon|^tsp$/.test(unit)?20:/cucchiai|tablespoon|^tbsp$/.test(unit)?60:/tazz|bicchier|cup|glass/.test(unit)?600:null;return cap===null||grams<=cap*p.count;}
 const dedupe=cs=>[...new Map((cs||[]).filter(isDb).map(c=>[c.id,c])).values()];
 const permitted=(item,c,generic=false)=>!F||F.compatible(item.name,c,{strict:!generic});
 const label=c=>clean(c.name,95)+(c.name_en&&norm(c.name_en)!==norm(c.name)?' / '+clean(c.name_en,70):'');
 function collect(drafts){const groups=new Map();let serial=0;for(const d of drafts)for(let n=0;n<(d?.items||[]).length;n++){
  const x=d.items[n];if(F?.compound(x.name)){x.unresolvedReason='La riga contiene alternative o più alimenti: occorrono righe e quantità distinte.';continue;}
  const needMatch=!x.choice,needMass=!validMass(x.grams)&&!['unknown','unspecified','range'].includes(x.quantityKind)&&knownQty(x.raw);if(!needMatch&&!needMass)continue;
  const key=JSON.stringify([norm(x.name),needMass?norm(F?F.normalizedQuantity(x.raw):x.raw):'',needMass,needMatch]);
  let g=groups.get(key);if(!g){g={i:serial++,name:clean(x.name),raw:clean(F?F.normalizedQuantity(x.raw):x.raw,80),needMatch,needMass,refs:[],candidates:[]};groups.set(key,g);}g.refs.push(x);g.candidates=dedupe([...g.candidates,...(needMatch?x.candidates||[]:(x.candidates||[]).filter(c=>c.id===x.choice))]).filter(c=>permitted(x,c,true)).slice(0,8);
 }
 return [...groups.values()].filter(g=>g.name);}
 function input(g){return {i:g.i,name:g.name,raw:g.raw,needMatch:g.needMatch,needMass:g.needMass,candidates:g.candidates.map(label)};}
 function jobs(d){return collect([{...d,items:(d?.items||[]).map(x=>({...x}))}]).map(input);}
 async function improveMany(drafts,ask,lookup,{catalog=null,canContinue=()=>true}={}){
  const result=(drafts||[]).map(d=>({...d,items:(d.items||[]).map(x=>({...x,candidates:[...(x.candidates||[])]}))}));
  const attempted=new Set();
  for(let pass=0;pass<2;pass++){
   const pending=collect(result).filter(g=>{const signature=JSON.stringify([g.name,g.raw,g.needMass,g.needMatch,g.candidates.map(c=>c.id)]);if(attempted.has(signature))return false;if(pass===1&&(!g.needMatch||!g.candidates.length||!g.refs.some(x=>x._semanticFresh)))return false;attempted.add(signature);return true;});
   if(!pending.length||!canContinue())break;
   for(let start=0;start<pending.length;start+=20){if(!canContinue())return cleanup(result);const batch=pending.slice(start,start+20);let plans;try{plans=await ask(batch.map(input));}catch{continue;}if(!canContinue())return cleanup(result);
    for(const plan of Array.isArray(plans)?plans:[]){const job=batch.find(g=>g.i===plan?.i);if(!job)continue;const confidence=plan.confidence,high=confidence==='high',generic=plan.matchType==='generic'&&['high','medium'].includes(confidence)&&!!clean(plan.assumption),trusted=high&&plan.matchType!=='generic'||generic;
     for(const item of job.refs){
      if(job.needMass&&!validMass(item.grams)&&knownQty(item.raw)&&validMass(plan.grams)&&reasonableMass(item,plan.grams)&&['high','medium'].includes(confidence)&&clean(plan.assumption)){item.grams=plan.grams;item.estimate=true;item.assumption='Stima AI: '+clean(plan.assumption,180);}
      const picked=Number.isInteger(plan.candidate)?job.candidates[plan.candidate]:null;
      if(job.needMatch&&!item.choice&&trusted&&picked&&permitted(item,picked,generic)){item.choice=picked.id;item.candidates=dedupe([picked,...item.candidates]);item.matchAssumption=(generic?'Riferimento generico: ':'Corrispondenza semantica: ')+picked.name+(generic?' · '+clean(plan.assumption,160):'');F?.remember(item,picked,{catalog,assumption:item.matchAssumption});}
     }
     if(job.needMatch&&job.refs.some(x=>!x.choice)&&pass===0){
      for(const query of [...new Set((Array.isArray(plan.queries)?plan.queries:[]).map(q=>clean(q,100)).filter(Boolean))].slice(0,3)){
       if(!canContinue())return cleanup(result);let found;try{found=await lookup({...job.refs[0],name:query,originalName:job.name});}catch{continue;}if(!canContinue())return cleanup(result);
       const candidates=dedupe(found?.candidates||[]).filter(c=>permitted(job.refs[0],c,generic)),picked=candidates.find(c=>c.id===found?.selectedId);
       for(const item of job.refs.filter(x=>!x.choice)){const oldIds=new Set(item.candidates.map(c=>c.id));
        // Fresh relevant hits must lead the next shortlist; old noise cannot permanently occupy its eight slots.
        item.candidates=dedupe([...candidates,...item.candidates]).slice(0,24);if(candidates.some(c=>!oldIds.has(c.id)))item._semanticFresh=true;
        if(picked&&trusted&&permitted(item,picked,generic)){item.choice=picked.id;item.candidates=dedupe([picked,...item.candidates]);item.matchAssumption=(generic?'Riferimento generico: ':'Ricerca semantica: ')+query+' → '+picked.name+(generic?' · '+clean(plan.assumption,160):'');F?.remember(item,picked,{catalog,assumption:item.matchAssumption});}
       }
       if(job.refs.every(x=>x.choice))break;
      }
     }
    }
   }
  }
  return cleanup(result);
 }
 function cleanup(ds){for(const d of ds)for(const x of d.items)delete x._semanticFresh;return ds;}
 async function improve(d,ask,lookup,options={}){return (await improveMany([d],ask,lookup,options))[0];}
 return {jobs,improve,improveMany,knownQty};
});
