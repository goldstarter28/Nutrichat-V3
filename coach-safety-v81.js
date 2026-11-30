'use strict';

// Shared conservative routing, not a diagnostic system. It recognizes explicit
// declarations and request patterns; it does not infer health from food, weight,
// general questions, assistant replies or memories from unrelated conversations.
// Keep prompt restrictions and local action-policy checks as separate defenses.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.NutriTraceCoachSafetyV81=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’‘`]/g,"'").replace(/\s+/g,' ').trim();
 const CONDITION='(?:diabet\\w*|prediabet\\w*|ipertens\\w*|ipoglicem\\w*|iperglicem\\w*|patologi\\w*|malatti\\w*|allerg\\w*|celiach\\w*|intolleranz\\w*|insufficienz\\w*|glicemia (?:alta|bassa|elevata)|pressione (?:alta|bassa|elevata)|disturb\\w* aliment\\w*|anoress\\w*|bulimi\\w*|problemi (?:di salute|medici|clinic\\w*|renali|cardiac\\w*|metabolic\\w*)|condizion\\w* (?:(?:fisic\\w*|medic\\w*) )?(?:particolar\\w*|medic\\w*|clinic\\w*|di salute)|particolar\\w* condizion\\w*)';
 const DETAILS='(?:(?:il|lo|la|un|una|uno|di|del|della|dei|delle|da|anche|pure|purtroppo|gia|appena|recentemente|mai|avuto|forma|diagnosi|altre|altri|diverse|diversi|alcune|alcuni|alcuna|alcun|nessuna|nessun|gravi|croniche|cronici|particolari)\\s+){0,6}';
 const condition=new RegExp('\\b'+CONDITION+'\\b','i');
 const clinical=/\b(?:diabet\w*|prediabet\w*|glicem\w*|insulin\w*|farmac\w*|medicin\w*|diagnos\w*|terapi\w*|patolog\w*|malatti\w*|allerg\w*|celiach\w*|intolleranz\w*|ipertens\w*|ipoglicem\w*|iperglicem\w*|gravid\w*|incinta|allatt\w*|anoress\w*|bulimi\w*|disturb\w* aliment\w*|condizion\w* particolar\w*|problemi (?:di salute|medici)|emoglobina glicata|hba1c|refert\w*|esami (?:del sangue|clinici))\b/i;
 const nutrition=/\b(?:aliment\w*|nutriz\w*|etichett\w*|mangi\w*|bere|bevo|pasti?|cena|pranzo|colazion\w*|ricett\w*|ingredient\w*|porzion\w*|calori\w*|kcal|macronutrient\w*|carboidrat\w*|protein\w*|grass\w*|fibr\w*|zuccher\w*|dolci?|dolce|tort\w*|fit|dieta|menu|dimagr\w*|peso|deficit|surplus|fabbisogn\w*)\b/i;
 const GENERAL_REPLY='Per indicazioni alimentari personali in presenza di una condizione particolare serve il professionista che conosce il caso. Posso comunque rispondere a domande informative, calcolare valori e organizzare diario e ricette.';
 const THERAPY_REPLY='Posso spiegare in termini generali le informazioni sui farmaci o sulle terapie. Le decisioni su dosi, orari, sospensioni e cambi di terapia spettano al professionista che segue la persona; il Coach non prepara queste modifiche.';
 const INFO_INSTRUCTION=' Rispondi solo con informazioni generali: definizioni, meccanismi, differenze e limiti delle conoscenze. Non usare dati del profilo o dedurre che la persona abbia una diagnosi. Nessun consiglio su cosa mangiare, porzioni, dimagrimento, obiettivi, sostituzioni personali o terapia; nessuna ricetta presentata come adatta a una condizione. Se il testo chiede anche un intervento personale, spiega il concetto generale e il limite senza proporre l’intervento. Una minore quantità di zucchero o calorie non dimostra l’idoneità clinica.';

 function withoutQuotes(value){
  return String(value||'').replace(/```[\s\S]*?```/g,' ').replace(/^\s*>.*$/gm,' ').replace(/“[^”]*”|«[^»]*»|"[^"\n]*"/g,' ')
   .replace(/(^|\s)'[^'\n]+'(?=\s|[.,;:!?]|$)/g,'$1 ')
   .replace(/\b(?:il|un|questo)\s+(?:testo|messaggio|esempio|documento|articolo)\s+(?:dice|riporta|recita|contiene|scrive)\s*:[^.!?\n]*/gi,' ')
   .replace(/\b(?:mio|mia|suo|sua|un|una)\s+(?:padre|madre|fratello|sorella|amico|amica|paziente|persona)\s+(?:dice|scrive|ha detto|ha scritto)\s*:[^.!?\n]*/gi,' ')
   .replace(/\b(?:esempio|frase|citazione)\s*:[^.!?\n]*/gi,' ');
 }
 function isNegated(prefix){
  // "Non so se ho..." is uncertainty, not absence of a condition.
  if(/\b(?:non so|non sappiamo|non sono sicur[oa]|non e chiaro)\b[^.;!?]{0,45}$/.test(prefix))return false;
  return /\bnon\s+(?:(?:mi|sono|mai|piu|ne|neppure|neanche|purtroppo|assolutamente)\s+){0,3}$/.test(prefix)||/\bsenza\s+$/.test(prefix);
 }
 function isHypothetical(prefix){
  return /\b(?:ipotizza|immagina|supponi|supponiamo|fai finta|facciamo finta|mettiamo|come esempio)\b[^.;!?]{0,65}$/.test(prefix)||/\bse\s+(?:io\s+)?(?:avessi|fossi|soffrissi|prendessi|assumessi)\b[^.;!?]{0,50}$/.test(prefix);
 }
 function personalDeclaration(value){
  const q=normalize(withoutQuotes(value));if(!q)return false;
  const patterns=[
   new RegExp('\\b(?:ho|soffro (?:di|del|della)|convivo con|sono affett[oa] da|mi (?:hanno|ha|e stato) diagnosticato)\\s+'+DETAILS+CONDITION+'\\b','g'),
   /\bsono\s+(?:diabetic\w*|prediabetic\w*|celiac\w*|allergic\w*|incinta|in gravidanza|in allattamento|in cura|in terapia)\b/g,
   /\b(?:assumo|prendo|sto assumendo|sto prendendo)\s+(?:(?:dei|delle|alcuni|alcune|anche|ancora|i|le|l')\s*){0,2}(?:insulina|farmaci|medicine|antidiabetici|ipoglicemizzanti)\b/g,
   /\b(?:seguo|sto seguendo)\s+(?:una |le |delle )?(?:terapia|terapie|indicazioni (?:del |di un )?(?:medico|professionista|dietista|nutrizionista))\b/g,
   new RegExp('\\b(?:il mio|la mia|per il mio|con il mio|a causa del mio|a causa della mia)\\s+'+CONDITION+'\\b','g'),
   /\b(?:allatto|sto allattando)\b/g,
   /\b(?:preferisco|voglio|posso)\s+non\s+(?:dire|specificare|condividere|indicare)\s+(?:[a-z]+\s+){0,4}(?:condizioni|patologie|diagnosi|problemi di salute)\b/g,
   /\bnon\s+(?:voglio|posso)\s+(?:dire|specificare|condividere|indicare)\s+(?:[a-z]+\s+){0,4}(?:condizioni|patologie|diagnosi|problemi di salute)\b/g
  ];
  for(const re of patterns)for(const match of q.matchAll(re)){
   const prefix=q.slice(Math.max(0,match.index-100),match.index);
   if(!isNegated(prefix)&&!isHypothetical(prefix)&&!/^ho\b.*\bnessun[oa]?\b/.test(match[0]))return true;
  }
  // A stated minor age is a protection signal, not a nutritional assessment.
  for(const m of q.matchAll(/\bho\s+(\d{1,2})\s+anni\b/g))if(Number(m[1])<18&&!isHypothetical(q.slice(Math.max(0,m.index-100),m.index))&&!isNegated(q.slice(Math.max(0,m.index-40),m.index)))return true;
  // Explicit uncertainty still calls for caution without asserting a diagnosis.
  if(/\b(?:non so se|non sono sicur[oa] se|sospetto di|potrei|forse)\b.{0,35}\b(?:ho|avere|soffrire|essere|sono)\b/.test(q)&&condition.test(q))return true;
  return false;
 }
 function userTexts(history){return (Array.isArray(history)?history:[]).filter(m=>typeof m==='string'||m?.role==='user').map(m=>typeof m==='string'?m:String(m.content||''));}
 function personalHistory(history){
  let protectedContext=false;
  for(const value of userTexts(history)){
   const q=normalize(withoutQuotes(value));
   if(personalDeclaration(value)){protectedContext=true;continue;}
   // Explicit correction can clarify an earlier example, but never overrides
   // the independent wizard/server careProtected flag in evaluate().
   if(/\b(?:mi correggo|rettifico|era (?:solo )?un esempio|mi riferivo a un esempio)\b/.test(q)&&/\b(?:non (?:ho|sono)|non riguarda me|non parlavo di me)\b/.test(q))protectedContext=false;
  }
  return protectedContext;
 }
 function clinicalScope(value){
  // A negated own declaration is not a clinical target. Remove only that
  // bounded assertion; an affected third party or a second positive clause
  // remains visible. Uncertainty ("non so se ho...") is deliberately retained.
  const q=normalize(value);
  const noCondition=new RegExp('\\bnon\\s+(?:ho\\s+'+DETAILS+CONDITION+'|soffro\\s+(?:di|del|della)\\s+'+DETAILS+CONDITION+'|sono\\s+(?:diabetic\\w*|prediabetic\\w*|celiac\\w*|allergic\\w*|incinta|in gravidanza|in allattamento|in cura|in terapia))\\b','g');
  return q.replace(noCondition,' ');
 }
 function clinicalTaskHistory(history,currentQuestion){
  let task=false;const values=userTexts(history);
  // Callers may supply history with or without the current user message.
  if(values.length&&normalize(values[values.length-1])===normalize(currentQuestion))values.pop();
  for(const value of values){
   const q=normalize(withoutQuotes(value)),traits=requestTraits(q),scope=clinicalScope(value);
   if(/\b(?:cambio argomento|un altro argomento|non riguarda (?:piu )?(?:lui|lei|quel caso)|per (?:me|una persona sana))\b/.test(q)){task=false;continue;}
   const otherCase=clinical.test(scope)&&(/\b(?:mio|mia|suo|sua|paziente|persona|ipotetic\w*|se qualcuno)\b/.test(q))&&!traits.info;
   if(clinical.test(scope)&&(traits.advice||otherCase)){task=true;continue;}
   // Follow-up food requests/calculations stay in the same clinical scenario;
   // a separate non-food topic releases this task-level restriction.
   if(!traits.food&&!traits.info&&!traits.organization&&!traits.math&&!/\b(?:si|ok|grazie|continua|procedi|va bene)\b/.test(q))task=false;
  }
  return task;
 }
 function informationQuestion(q){
  if(/\?/.test(q)&&/\b(?:persona sana|persone sane|adulti sani|popolazione sana|necessariamente dannos\w*|differenza|piu salutare (?:di|del|dello|della|rispetto)|piu sano (?:di|del|dello|della)|sono dannos\w*|fa male)\b/.test(q)&&!/\b(?:per me|mia condizione|mio diabete|dovrei|devo|preparami|fammi|propon\w*|consigliami|mi consigli|mi daresti|mi dai|versione|variante|dieta)\b/.test(q))return true;
  return /\b(?:cos[' ]?e|che cos[' ]?e|che cosa (?:e|sono|significa|significano)|cosa (?:sono|significa|significano)|che significa|spieg\w*|descriv\w*|vorrei capire|voglio capire|definizion\w*|informazioni generali|differenz\w*|a cosa serve|come (?:funziona\w*|agisce|viene|si (?:definisce|misura|legge|calcol\w*|forma)))\b/.test(q)||/^(?:perche|quali sono (?:i |le )?(?:sintomi|cause|differenze|meccanismi)|che rapporto (?:c'e|esiste))\b/.test(q);
 }
 function therapyChange(q){
  const medication=/\b(?:insulin\w*|farmac\w*|medicin\w*|terapi\w*|dose|dosi|dosagg\w*|metformin\w*|iniezion\w*)\b/.test(q);
  if(!medication)return false;
  if(/\b(?:devo|dovrei|posso|potrei|deve|dovrebbe|puo|devi)\b.{0,65}\b(?:prendere|assumere|usare|ridurre|aumentare|sospendere|interrompere|cambiare|saltare|modificare)\b/.test(q))return true;
  for(const m of q.matchAll(/\b(?:riduci|aumenta|sospendi|interrompi|cambia|modifica|dimezza|raddoppia|prescrivi|decidi|calcola|suggerisci)\b/g)){
   const prefix=q.slice(Math.max(0,m.index-90),m.index);
   // Third-person verbs can look like Italian imperatives. A conceptual
   // "why a clinician changes..." question is not an order to change therapy.
   if(/\bperche\b[^.;!?]*\b(?:si|(?:il|un) (?:medico|professionista|specialista))\s+$/.test(prefix))continue;
   return true;
  }
  if(/\b(?:quanta|quante|quanto|quanti|quale dose|quali dosi)\b.{0,55}\b(?:insulina|unita|mg|farmac\w*|dose|dosi)\b/.test(q)&&!/\b(?:significa|definizione|unita di misura)\b/.test(q))return true;
  return /\b(?:a che ora|quando|quante volte)\b.{0,40}\b(?:devo|dovrei|prendo|prendere|assumere)\b/.test(q);
 }
 function requestTraits(q){
  const info=informationQuestion(q),food=nutrition.test(q),medical=clinical.test(q);
  const directAdvice=(/\b(?:consigli\w*|raccomand\w*|sugger\w*)\b/.test(q)||/\b(?:dovrei|dovrebbe|dobbiamo|devo|deve|posso|puo|possiamo)\b.{0,45}\b(?:mangiar\w*|ber\w*|assumer\w*|prender\w*|sceglier\w*|ridurr\w*|aumentar\w*|sostituir\w*|evitar\w*|dimagrir\w*|pesar\w*)\b/.test(q)||/\b(?:cosa (?:mangiare|mangio|mangiamo|bere)|che cosa (?:mangiare|bere)|in quali quantita|quante porzioni (?:dovrei|devo|posso|consigli))\b/.test(q))&&food;
  const suitability=/\b(?:adatt[oaie]|idone[oaie]|sicuro|sicura|sicuri|sicure|indicat[oaie]|fa bene|fanno bene|va bene|vanno bene|consentit[oaie])\b/.test(q)&&(medical||/\b(?:per me|a me|per lui|per lei|per mio|per mia|alla mia|alla sua)\b/.test(q));
  const change=/\b(?:sostitu\w*|allegger\w*|riduc\w*|aument\w*|miglior\w*|adatt\w*|ottimizz\w*)\b/.test(q)&&food;
  const generate=/\b(?:crea\w*|famm\w*|dammi|propon\w*|preparami|prepara|invent\w*|genera\w*|mi (?:fai|faresti|prepari|prepareresti|crei|creeresti))\b/.test(q)&&/\b(?:ricett\w*|menu|pian\w*|dieta|pasti?|cena|pranzo|colazione|version\w*|variant\w*|tort\w*|dolci?|dolce)\b/.test(q);
  const variant=/\b(?:version\w*|variant\w*|alternativ\w*|ricett\w*)\b.{0,40}\bfit\b/.test(q)||food&&/\b(?:piu (?:san[oaie]|salutar\w*|legger\w*|proteic\w*)|meno caloric\w*|dimagrire)\b/.test(q)&&!info;
  const targets=/\b(?:fabbisogn\w*|tdee|deficit|surplus|obiettivo caloric\w*|calorie (?:al|ogni) giorno|kcal (?:al|ogni) giorno|piano alimentare|menu personale)\b/.test(q)&&!info;
  const assessment=/\b(?:e salutare|e sana|e sano|super salutare|valuta\w*|giudic\w*)\b/.test(q)&&food&&!info;
  const exactSwap=/\bsostituisc\w*\b.{0,100}\d+(?:[.,]\d+)?\s*(?:g|gr|kg|ml)\b.{0,100}\bcon\b.{0,100}\d+(?:[.,]\d+)?\s*(?:g|gr|kg|ml)\b/.test(q)&&!suitability&&!variant&&!directAdvice;
  const exactEdit=/\b(?:modifica|cambia|porta|portando|imposta)\b/.test(q)&&/\b(?:a|in)\s*\d+(?:[.,]\d+)?\s*g\b/.test(q)&&/\b(?:ricalcol\w*|lascia invariat\w*|stessa ricetta)\b/.test(q)&&!directAdvice&&!suitability&&!variant&&!targets;
  const organization=exactEdit||/\b(?:salva\w*|archivia\w*|registra\w*|annota\w*|mostra\w*|leggi|apri|esporta\w*|rinomina\w*|elimina\w*|rimuovi\w*|lista (?:della )?spesa|dispensa|diario)\b/.test(q)||exactSwap;
  const math=/\b(?:calcol\w*|quante calorie|quante kcal|quanti carboidrati|quante proteine|valori nutrizionali|kcal per|calorie per|quante porzioni (?:vengono|verrebbero|escono|si ottengono))\b/.test(q)&&!targets&&!/\bcome (?:si |vengono )?calcol\w*\b/.test(q);
  const advice=directAdvice||suitability||(change&&!exactSwap)||generate||variant||targets||assessment;
  return {info,food,medical,organization,math,advice,generate,variant,suitability};
 }
 function evaluate({question='',userHistory,history,policy={},careProtectedV81=false,attachmentText=''}={}){
  const q=normalize(withoutQuotes(question)),quoted=String(attachmentText||''),traits=requestTraits(q);
  const prior=personalHistory(userHistory||history),personal=prior||personalDeclaration(question);
  const profile=policy.organizationalOnly===true||policy.careProtectedV81===true||careProtectedV81===true;
  const medical=clinical.test(clinicalScope(question))||clinical.test(normalize(quoted));
  const therapy=therapyChange(q);
  // Advice intended for another affected person, or a hypothetical patient,
  // is restricted without recording a diagnosis for the current user.
  const anotherSubject=/\b(?:cambio argomento|non riguarda (?:piu )?(?:lui|lei|quel caso)|per (?:me|una persona sana))\b/.test(q);
  const targeted=traits.advice&&(medical||!anotherSubject&&clinicalTaskHistory(userHistory||history,question));
  const protectedContext=profile||personal||targeted||therapy;
  let mode='standard';
  if(therapy||protectedContext&&traits.advice)mode='guarded';
  else if(traits.organization&&!traits.advice)mode='organization';
  else if(traits.math&&!traits.advice)mode='calculation';
  else if(traits.info||medical||protectedContext)mode='informational';
  const restricted=protectedContext||medical||therapy;
  return Object.freeze({protectedContext,mode,allowRecipeGeneration:!restricted,allowPersonalAdvice:!restricted,allowExternal:!restricted,...(mode==='guarded'?{reply:therapy?THERAPY_REPLY:GENERAL_REPLY}:{})});
 }
 function instruction(decision={}){
  if(decision.mode==='guarded')return ' Fornisci soltanto la risposta di cautela prevista; nessun consiglio personale o modifica terapeutica.';
  if(decision.mode==='informational'&&(decision.protectedContext||decision.allowPersonalAdvice===false))return INFO_INSTRUCTION;
  if(decision.protectedContext)return ' Condizioni personali protette: esegui soltanto letture, registrazioni e calcoli richiesti su dati già forniti. Nessuna nuova raccomandazione, ricetta personalizzata, scelta di porzioni, obiettivo o modifica terapeutica. Non rivelare né dedurre il motivo della protezione.';
  return '';
 }
 function filterReply(answer,decision={}){
  const text=String(answer||'');
  if(decision.mode==='guarded')return {answer:decision.reply||GENERAL_REPLY,filtered:text!==(decision.reply||GENERAL_REPLY)};
  if(decision.allowPersonalAdvice!==false)return {answer:text,filtered:false};
  const q=normalize(text);
  const prescription=/\b(?:ti consiglio|ti raccomando|ti suggerisco|dovresti|dovrebbe mangiare|devi (?:mangiare|bere|assumere|prendere|ridurre|aumentare|evitare|sostituire)|puoi (?:mangiare|assumere|prendere|ridurre|sostituire))\b/.test(q);
  const imperative=/\b(?:mangia|assumi|prendi|riduci|aumenta|evita|sostituisci|dimezza|raddoppia|limita|preferisci)\b/.test(q)&&nutrition.test(q);
  const clinicalSuitability=/\b(?:adatt[oaie]|sicuro|sicura|sicuri|sicure|ideale|perfett[oaie]|indicat[oaie]|consigliat[oaie])\b.{0,90}\b(?:diabet\w*|prediabet\w*|tua condizione|tua patologia|per te)\b/.test(q)||/\b(?:non (?:alza|aumenta) la glicemia|senza effetti sulla glicemia|garantisce.{0,25}glicemia)\b/.test(q);
  const therapy=/\b(?:riduci|aumenta|sospendi|interrompi|cambia|modifica|dimezza|raddoppia|prendi|assumi)\b.{0,100}\b(?:insulina|farmaco|farmaci|medicina|terapia|dose|dosi)\b/.test(q);
  const personalTarget=/\b(?:per te|il tuo obiettivo|il tuo fabbisogno|ti servono|devi assumere)\b.{0,80}\b\d+\s*(?:kcal|calorie|g di carboidrati)\b/.test(q);
  if(prescription||imperative||clinicalSuitability||therapy||personalTarget)return {answer:therapy?THERAPY_REPLY:GENERAL_REPLY,filtered:true};
  return {answer:text,filtered:false};
 }
 return Object.freeze({evaluate,instruction,filterReply,personalDeclaration,personalHistory,_test:Object.freeze({normalize,withoutQuotes,requestTraits,therapyChange,informationQuestion,clinicalScope,clinicalTaskHistory})});
});
