# Indice NutriTrace A–E — V9.0.0

**Documento storico della V9.0.** Per il pacchetto corrente, i conteggi e i comandi aggiornati usare [V9.1.0](index-v91-release.md).

Data: 30 novembre 2026. Base verificata: V8.9.0, commit `90de003a1e848a227eb7ee760db0d2a635cc3aad`.

## Ambito

Questa versione aggiunge la classificazione massiva del Master in un archivio derivato separato. Il nome pubblico è **Indice NutriTrace A–E**. Non è un Nutri-Score ufficiale, non è un sistema validato clinicamente e non esprime un giudizio complessivo sulla dieta o sulla persona.

Il lavoro sul Coach AI resta sospeso e aperto, come richiesto. Questa patch non modifica i suoi moduli, le regole conversazionali, i provider o la contabilità dei token. Non va presentata come una correzione dei problemi live del Coach V8.9.

## Copertura effettiva

L'intero Master corrente è stato letto: **38.230 alimenti, 64 chunk, nessun ID duplicato**. Non sono 38.230 prodotti di un nuovo catalogo di marche: sono gli ID già presenti nel Master NutriTrace, provenienti da 14 fonti nazionali. Alcuni nomi contengono marche, ma manca un campo strutturato che permetta di certificare il conteggio generico/marca. Non è stato eseguito un merge con prodotti commerciali diversi.

| Esito | Alimenti |
|---|---:|
| Righe presenti nel nuovo archivio derivato | 38.230 |
| Lettera A–E disponibile | **19.161** |
| Calcolo completo senza input stimati | 332 |
| Lettera invariata su dati parziali, senza input stimati | 80 |
| Classificazione stimata | 18.749 |
| Dati insufficienti per scegliere una sola lettera | 17.287 |
| Fuori perimetro o preparato non ricostituito | 1.181 |
| Incoerenza, conflitto o quarantena negli input | 601 |

La copertura delle righe è **100%**; la copertura delle lettere è **50,12%**. Sono due misure diverse. Il vecchio indice V7.3 conteneva 553 lettere confrontabili, pari all'1,45%. Il confronto descrive la disponibilità: molte nuove lettere sono stime e non hanno lo stesso grado di evidenza delle lettere ricavate da input completi.

**Non è stata raggiunta una lettera per quasi tutti gli alimenti.** Questa limitazione è intenzionalmente visibile. Per esempio, un piatto composto senza lista ingredienti non permette di conoscere la percentuale di frutta/verdura/legumi; un liquido descritto solo per 100 g non documenta automaticamente la densità o una base per 100 ml. Quando gli scenari plausibili attraversano più lettere e non esiste una stima motivata, il record mantiene N/D e il relativo motivo. Non c'è una lettera C di riempimento.

Distribuzione delle lettere disponibili: A 9.675; B 1.707; C 3.080; D 2.880; E 1.819. I conteggi per fonte si sovrappongono quando uno stesso alimento ha più fonti; non vanno sommati come alimenti distinti.

## Architettura e conservazione dei dati

- Sorgente alimentare: `data/master/manifest.json`, `index.json` e 64 chunk, aperti in sola lettura.
- Nuovo archivio: `data/derived/nutritrace-index-v90.json`.
- Tassonomia: `scripts/abcde-taxonomy-v90.js`.
- Calcolo e controlli: `scripts/abcde-core-v90.js`.
- Imputazioni per analogia: `scripts/abcde-estimates-v90.js`.
- Generazione/verifica: `scripts/build-nutritrace-index-v90.js`.
- Client di sola lettura: `nutritrace-index-client-v90.js`.

Tutti i 66 file sorgente sono identificati tramite SHA-256; l'impronta complessiva è `b5369e5a163ed4d60f9bd6d86b02e917dba6cc5ae78a85d8ce65122c80f906a2`. Anche il vecchio `data/master/quality-v73.json` resta invariato. Non vengono compilati i nutrienti mancanti delle schede e non viene migrato o riscritto l'archivio personale.

Il formato compatto `templates-v1` riusa i risultati e le spiegazioni ripetuti. Ogni ID mantiene il proprio nome ufficiale, i nove valori originali e la maschera dei campi bloccati. La tupla è `[templateIndex, officialName, kcal, energyKj, protein, fat, carbs, sugar, saturatedFat, fiber, salt, blockedBitmask]`; l'ordine dei nove nutrienti è anche dichiarato in `valueFields`. `unpackRow(bundle, id)` nel generatore restituisce la riga leggibile completa.

La classificazione viene preparata localmente: **zero richieste AI per generare, consultare o verificare l'indice**. Non è un'etichettatura effettuata da un provider AI su ogni alimento. La provenienza distingue le inferenze deterministiche dai valori originali.

## Metodo

### Dati presenti e categorie

Il nucleo aritmetico riprende le tabelle dell'algoritmo aggiornato 2023, FAQ SPF V11 del 17 marzo 2025. Le categorie generale, formaggio, carne rossa, grassi/frutta a guscio/semi e bevande hanno regole distinte. La categoria ricavata dalle descrizioni viene marcata come inferita quando non rientra nelle regole restrittive di identità semplice.

I nomi di ingredienti non prendono il posto del prodotto: un cracker al formaggio non è un formaggio; riso con panna non è panna; uovo di gallina non è carne di pollo. Crudo/cotto, polvere/alimento integro, concentrato/pronto, tipo di latte e altre caratteristiche rilevanti rimangono distinti.

Le farine/polveri vegetali non ricevono automaticamente la quota FVL dell'alimento integro. L'eccezione per oli d'oliva, avocado e soia resta circoscritta alla categoria grassi prevista dalla metodologia.

### Dati parziali e intervalli

Gli input mancanti vengono prima trattati come intervalli. Il sistema controlla gli estremi pertinenti e, per le bevande con densità stimata, anche i punti di passaggio delle soglie. Una lettera può essere restituita come stabile solo se rimane uguale nell'intervallo considerato.

Un intervallo ottenuto da stime è una **analisi di sensibilità alle ipotesi**, non un intervallo di confidenza statistico né una garanzia che il valore reale vi ricada. Una lettera con categoria o input inferiti continua a essere una stima anche quando è stabile nell'intervallo.

### Imputazioni ammesse

Le stime dei nutrienti usano da 3 a 7 alimenti originali della stessa famiglia granulare e preparazione compatibile, con almeno tre predittori nutrizionali originali condivisi. Si conserva la mediana dei donatori, il loro minimo/massimo e gli ID. Il target non può essere un proprio donatore. Famiglie generiche e interi gruppi indistinti di piatti composti non vengono usati come bacini di sostituzione.

Un'ulteriore regola attribuisce un'assenza **stimata** di fibra solo a un alimento animale semplice qualificato e realmente privo del valore. Non si applica a preparazioni miste, fibre aggiunte, tracce esplicite o conflitti. È una regola di imputazione documentata, non la trasformazione indiscriminata di N/D in zero. Il campo originale resta mancante.

Il latte vaccino ordinario può usare una densità di riferimento stimata di 1,03 g/ml, con scenario 1,02–1,04. La fonte FAO riporta 1,028–1,034 a 15 °C: la scelta locale è dichiarata e non costituisce una misura del singolo alimento. Non esiste una densità universale pari a 1 per tutte le bevande.

Alcune preparazioni cerealicole semplici identificabili usano un'ipotesi FVL esplicita entro la prima fascia della tabella; per i composti generici la quota rimane sconosciuta. Non viene inventata una ricetta esatta.

### Protezioni sui dati

Quarantene, conflitti e affidabilità D degli input non vengono aggirati con donatori. Sono verificati valori negativi/impossibili, zuccheri superiori ai carboidrati e saturi superiori ai grassi. Un controllo conservativo segnala anche grosse incompatibilità tra energia e grassi oppure tra kcal e kJ. Questi controlli sono regole di qualità NutriTrace aggiuntive, non soglie del Nutri-Score.

Il controllo energia-grassi usa il limite inferiore dei fattori specifici FAO (8,37 kcal/g), con margine aggiuntivo del 30% e 10 kcal. Serve a bloccare incoerenze macroscopiche, preservando le differenze normali di fattori e arrotondamenti. Il Master resta immutato anche quando un dato non viene usato per la classificazione.

## Comportamento dell'app

La ricerca Master, le schede già salvate, i nuovi import, il diario e le statistiche passano dallo stesso archivio. Il confronto avviene tramite ID, revisione, nome ufficiale e valori originali normalizzati: cambiare l'alias visualizzato non rompe il collegamento; modificare nutrienti o identità impedisce di riutilizzare la lettera congelata del Master. Il resolver può eventualmente calcolare un nuovo risultato locale se i dati modificati lo permettono, senza attribuirgli la vecchia provenienza.

Le stime del nuovo indice sono visibili con la dicitura **Stima** e incluse inizialmente nelle medie. Il filtro «Includi dati stimati» le esclude dai conteggi quando richiesto; il badge dell'alimento resta riconoscibile come stima. Versioni ufficiali riportate precedenti/diverse dalla 2023 non diventano confrontabili. Le medie del pasto e del periodo rimangono indicatori interni ponderati sulle kcal note, con copertura e mancanti espliciti.

La nota breve appare nelle aree esistenti. Info mostra metodo, ipotesi, input non documentati e scenari. NOVA, allergeni e additivi restano separati. Le lettere nutrizionali A–E non vengono confuse con i gradi di affidabilità A–D del Master.

La cache V9 comprende modulo e archivio derivato. Il client rifiuta una revisione incompatibile. Un errore temporaneo HTTP sul solo archivio derivato può riutilizzare la copia corrente; la validazione continua a proteggere dall'abbinamento a un Master diverso.

## Verifiche e limiti

I risultati completi sono in `qa-regression-v90.json`, `index-v90-audit.json` e `index-v90-validation.json`.

La validazione interna nasconde un nutriente noto alla volta in 800 record selezionati deterministicamente per famiglia, lo ricostruisce senza usare il target come donatore e confronta i risultati. La disponibilità della ricostruzione è circa 23–29% dei campi nascosti eleggibili. La concordanza della lettera riguarda soltanto i casi confrontabili: circa 97,9% zuccheri, 97,0% saturi, 90,2% sale, 97,8% proteine, 94,0% fibre.

**Queste percentuali non sono l'accuratezza delle 19.161 lettere.** La verifica non misura tutti gli errori di tassonomia, ingredienti, dati di origine o piatti composti e non confronta l'indice con classificazioni ufficiali indipendenti. Il sale è il campo più sensibile nel campione. Per questo rimangono visibili stime e intervalli, senza dichiarare una validazione scientifica dell'indice NutriTrace.

## Comandi riproducibili

```bash
node scripts/build-nutritrace-index-v90.js --verify
node scripts/build-nutritrace-index-v90.js --validate
```

Entrambi sono in sola lettura. Per rigenerare intenzionalmente i soli file derivati:

```bash
node scripts/build-nutritrace-index-v90.js --write
node scripts/build-nutritrace-index-v90.js --validate --write
```

Il generatore non scrive nella cartella Master. Una modifica dei sorgenti durante la generazione fa fallire l'operazione.

## Fonti primarie

1. Santé publique France, [Nutri-Score FAQ aggiornamento 2023, V11](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/FAQ-updatedAlgo-V11.pdf): categorie, tabelle, trasformazioni ammissibili, componenti FVL ed eccezioni.
2. FAO/INFOODS, [Guidelines for Food Matching 1.2](https://www.fao.org/fileadmin/templates/food_composition/documents/upload/INFOODSGuidelinesforFoodMatching_version_1_2.pdf): documentazione delle imputazioni e caratteristiche rilevanti degli alimenti confrontati. Non approva automaticamente le soglie o l'estimatore di questa patch.
3. FAO, [Food Composition Data, capitolo 9](https://www.fao.org/4/y4705e/y4705E14.htm): distinzione fra dato mancante, zero, traccia e valore imputato.
4. FAO, [Small-Scale Dairy Farming Manual, Milk Quality Control](https://www.fao.org/4/t1265e/t1265e05.htm): densità del latte e condizioni di misura.
5. FAO/INFOODS, [Guidelines for Checking Food Composition Data](https://www.fao.org/fileadmin/templates/food_composition/documents/Guidelines_data_checking_02.pdf): controlli di coerenza e fattori energetici.
6. Ufficio federale della sicurezza alimentare e di veterinaria svizzero, [Come interpretare Nutri-Score](https://www.blv.admin.ch/it/nutri-score-it): alimentazione varia, quantità e proporzioni; una classe favorevole non significa consumo illimitato e una sfavorevole non è un divieto.

Il nome e la grafica interna non riproducono il marchio ufficiale a cinque pannelli. Le attribuzioni e le condizioni d'uso dei database originali restano quelle già presenti nel progetto; questa patch non crea nuove autorizzazioni sulle fonti.
