# Indice NutriTrace A–E — V9.1.0

30 novembre 2026. Pacchetto cumulativo per la base V8.9.0, commit `90de003a1e848a227eb7ee760db0d2a635cc3aad`. La V9.0 non deve essere installata prima.

## Risultato misurato

L’archivio deriva dagli stessi **38.230 alimenti già presenti nel Master**. La V9.1 assegna **21.760 lettere**, pari al **56,92%** del totale, contro **19.161 (50,12%)** della V9.0. L’aumento netto è **2.599 alimenti**, ossia **6,80 punti percentuali**.

| Confronto per gli stessi ID | Alimenti |
|---|---:|
| Prima senza lettera, ora classificati | **3.493** |
| Lettera precedente ritirata | **894** |
| Lettera cambiata fra A–E | **218** |
| Lettera invariata | 18.049 |
| Senza lettera in entrambe le versioni | 15.576 |
| Incremento netto | **2.599** |

Le 894 lettere ritirate diventano 656 casi insufficienti, 231 incoerenti e sette esclusi. Non viene presentato il solo numero lordo dei recuperi: la revisione ritira anche attribuzioni non sufficientemente supportate, corregge categorie e conserva l’incertezza.

**Non è stata ottenuta una lettera per tutti gli alimenti. Non c’è evidenza per promettere una copertura del 90–95%.** Le percentuali sopra sono conteggi effettivi del file consegnato; non misurano l’accuratezza delle lettere.

| Stato attuale | Alimenti |
|---|---:|
| Calcolo completo senza input stimati | 284 |
| Calcolo parziale con lettera invariata, senza input stimati | 2 |
| Classificazione stimata, anche mediante intervalli | **21.474** |
| Dati insufficienti | 14.335 |
| Incoerenza, conflitto o quarantena | 1.019 |
| Fuori perimetro o preparato non ricostituito | 1.116 |
| Totale | **38.230** |

La maggior parte delle lettere è una **stima**, anche quando tutti i nutrienti sono numerici: categoria alimentare, composizione FVL, densità o altra ipotesi possono essere inferite dalla descrizione. La dicitura resta visibile. Il termine “calcolo” indica l’esecuzione dell’algoritmo, non una certificazione ufficiale.

Distribuzione: A 9.961; B 2.061; C 3.551; D 3.588; E 2.599.

## Che cosa è stato migliorato

### 1. Identità dell’alimento prima degli ingredienti citati

Il riconoscimento delle bevande usa un’identità positiva del prodotto o una famiglia qualificata, invece di reagire alla presenza isolata di parole come latte, acqua e succo. In questo modo acqua di cottura, liquido di conservazione, un lavaggio o l’espressione “water buffalo” non trasformano un alimento in bevanda.

Sono stati corretti, fra gli altri, yogurt caprino, formaggio fresco caprino, burro allo yogurt, ricotta, porridge, panini/ripieni al formaggio, oli di pesce, grassi separati dalla carne, latte di cocco culinario, creme dessert e dolci alla frutta a guscio. La ricetta intera mantiene la propria categoria.

Quando la descrizione ammette più categorie — per esempio carni miste senza quota di carne rossa o dolciumi con quota di frutta a guscio ignota — i rami sono calcolati separatamente. La categoria resta irrisolta; viene emessa una lettera stimata soltanto se le lettere puntuali dei rami concordano. L’intervallo di sensibilità di tutti i rami resta visibile e può comprendere altre lettere.

I criteri di categoria e le soglie sono riferiti alla [FAQ ufficiale SPF V11, algoritmo aggiornato 2023](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/FAQ-updatedAlgo-V11.pdf). Le regole di riconoscimento dei nomi sono implementazioni NutriTrace, non regole approvate individualmente da SPF.

### 2. Recuperi matematici con la base della fonte

L’idea di ricavare un componente dall’energia è valida quando sono noti la definizione dei carboidrati, i fattori energetici applicati e gli altri contributi. Non basta applicare indistintamente 4/4/9 a tutti i record.

Per i record esclusivamente BLS4 viene usata la formula documentata:

`E(kcal) = 4·proteine + 9·grassi + 4·(carboidrati disponibili − polioli) + 2·fibra + 7·alcol + 3·acidi organici + 2,4·polioli`.

La formula in kJ usa i coefficienti propri della fonte. Acidi organici, polioli e alcol mancanti restano variabili, non zeri. Se il sistema consente solo un intervallo, non viene inventato un valore centrale. Non si ricavano zuccheri o saturi dalla sola energia.

Il vincolo generale di massa utilizza componenti disgiunti e il limite di controllo di 105 g/100 g, con margini numerici espliciti. Carboidrati totali e fibra non sono contati due volte. Sono esclusi i casi con definizioni incompatibili, per esempio carboidrati espressi come equivalenti monosaccaridici non confrontabili.

La [documentazione BLS4, §§ 5.2–5.4](https://www.openagrar.de/servlets/MCRFileNodeServlet/openagrar_derivate_00069363/BLS_4_0_Dokumentation_DE.pdf), la [FAO sui metodi di analisi](https://www.fao.org/4/y5022e/y5022e03.htm), le [linee guida FAO/INFOODS di controllo](https://www.fao.org/fileadmin/templates/food_composition/documents/pdf/Guidelines_data_checking2012.pdf) e la [guida CNF di Health Canada](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-compilation-canadian-food-composition-data-users-guide.html) motivano queste distinzioni. Il loro uso non costituisce una validazione indipendente dell’intero indice.

**Quindici ricostruzioni di grassi Stage5C esistevano già nel Master**: non sono quindici nuovi recuperi di questa patch. La V9.1 conserva il loro intervallo documentato invece di trattare il valore centrale come una misura esatta.

### 3. Assenze compositive delimitate e visibili

Per un alimento semplice identificato si possono proporre assenze plausibili, con motivo e fonte separati dai nutrienti originali. Esempi: fibra in latticini animali semplici; proteine, zuccheri e fibra in oli semplici; grassi, saturi e fibra in aceti ordinari riconosciuti.

Non vengono azzerate le proteine dell’aceto né proteine e saturi della panna. La [scheda norvegese dell’aceto](https://www.matvaretabellen.no/en/vinegar-7/) riporta, per esempio, proteine non nulle: “aceto” non dimostra automaticamente l’assenza di qualsiasi nutriente. Balsamici, glasse e preparazioni composte richiedono il proprio trattamento.

N/D, tracce, conflitti e quarantene non sono sostituiti da zeri. Le dichiarazioni N/D o traccia possono ricevere un limite separato solo quando derivabile da altri dati: il punto resta nullo e la dichiarazione originale rimane esplicita.

Le frazioni di fibra non vengono sommate automaticamente. Dati della stessa banca nazionale possono avere basi analitiche diverse. Per gli zuccheri si applica una somma solo nelle condizioni BLS documentate, mantenendo l’incertezza quando le componenti non sono tutte presenti.

### 4. FVL, percentuali e fasce equivalenti

**FVL significa frutta, verdura e legumi** qualificanti secondo la metodologia. Non equivale alle fibre e non può essere ricavato semplicemente da calorie e macronutrienti.

Il motore utilizza percentuali e rapporti espliciti nella descrizione: un succo al 60% o diluito 1:1 non diventa succo puro al 100%. Negazioni degli edulcoranti non vengono interpretate come presenza.

Quando una ricetta base riconoscibile giustifica un’ipotesi locale nella fascia 0–40%, il sistema conserva **`value:null`, intervallo 0–40%**. In tutta questa fascia il contributo FVL è uguale: non serve inventare il 20% o dichiarare 0%. La fascia è un’ipotesi NutriTrace dichiarata, non un limite garantito dalla letteratura per ogni possibile ricetta.

Se la composizione può attraversare più fasce, il motore mantiene l’intervallo più ampio. Patate/tuberi, frutta a guscio, polveri e altre trasformazioni non sono automaticamente trattati come frutta/verdura/legumi qualificanti. Restano le eccezioni documentate per gli oli nella categoria pertinente.

### 5. Bevande e densità

L’equivalenza 100 g = 100 ml non è applicata universalmente. Le famiglie riconoscibili utilizzano [densità di riferimento FAO/INFOODS](https://www.fao.org/fileadmin/templates/food_composition/documents/density_DB_v2_0_01.pdf), con scenari di sensibilità locali dichiarati. Una densità di famiglia non diventa la misura del singolo alimento.

Concentrati e polveri richiedono una preparazione coerente; “prepared commercially” da solo non dimostra una diluizione. I succhi misti non prendono la densità specifica del primo frutto citato. Il latte di capra usa il riferimento approssimativo 1,03 g/ml del [manuale FAO 2009, allegato 3](https://www.fao.org/4/i0980e/i0980e00.pdf), documentando la differenza rispetto al valore presente nella tabella di densità del 2012.

## Che cosa manca ai restanti 16.470 alimenti

I seguenti gruppi sono disgiunti: ogni alimento compare una sola volta.

| Motivo principale | Alimenti | Dato o intervento necessario |
|---|---:|---|
| Quota FVL ancora decisiva, altri input risolti | **6.243** | Ricetta, percentuali degli ingredienti o una fascia compositiva più supportata |
| FVL e altri input ancora irrisolti | **3.655** | Composizione e ulteriori nutrienti/dichiarazioni |
| Altri nutrienti o edulcoranti | **2.438** | Valori di fonte compatibili; presenza/assenza documentata degli edulcoranti dove necessaria |
| Categoria non risolta o scenari discordanti | **1.188** | Identità, uso o quota di ingredienti qualificanti |
| Base delle bevande/densità | **811** | Base per 100 ml, densità o preparazione più precisa |
| Incoerenze, conflitti o quarantene | **1.019** | Revisione della fonte; nessuna riparazione silenziosa |
| Esclusi/fuori perimetro/preparazione non pronta | **1.116** | Non forzare una lettera; valutare il prodotto preparato solo se documentato |
| Totale | **16.470** | |

L’elenco completo per ID è in **`index-v91-remaining.json`**: nome, categoria, dati mancanti, input ancora irrisolti, eventuali lettere possibili, motivo e diagnostica. I conteggi per singolo nutriente si sovrappongono e non vanno sommati.

Una correzione al vecchio audit: “categoria mancante” non significava che mancasse soltanto la categoria. Fra i 2.011 casi così segnalati dalla V9.0, 1.111 avevano ulteriori dati numerici assenti; il vecchio ritorno anticipato li nascondeva. Il nuovo report distingue assenze e input rimasti irrisolti dopo le inferenze.

## Separazione del database e comportamento nell’app

Il Master mantiene i suoi **38.230 ID** e i valori originali. Non è stato eseguito un merge con un catalogo di prodotti commerciali e non sono stati aggiunti duplicati di marca.

Archivio separato: `data/derived/nutritrace-index-v90.json`, `methodVersion: 9.1.0`. Il percorso e l’API `NutriTraceIndexV90` rimangono stabili per compatibilità; il client mostra la versione effettivamente caricata.

I testi ripetuti di regole, motivazioni e fonti sono salvati in un dizionario condiviso: l’archivio passa da 28.576.122 a 13.955.227 byte senza eliminare evidenze. Il confronto completo delle 38.230 righe espanse resta identico; il client accetta anche il formato precedente e rifiuta riferimenti testuali corrotti.

Ogni record conserva il riferimento ai nove nutrienti originali, nome ufficiale, revisione e campi protetti. Le assunzioni riportano regole, intervalli, eventuali donatori e tutte le fonti che concorrono a un’intersezione. Una modifica manuale dei nutrienti impedisce il riuso della vecchia lettera congelata.

Ricerca, schede, archivio, diario e statistiche utilizzano lo stesso resolver. Le stime sono riconoscibili ed escludibili dalle medie con il filtro esistente. Le medie rimangono indicatori interni ponderati sulle kcal note, con copertura esplicita; non sono un Nutri-Score ufficiale della dieta.

La nota breve specifica che **Indice NutriTrace A–E non è Nutri-Score ufficiale**. Info ricorda che quantità, frequenza e combinazione degli alimenti contano: A/B non significa consumo illimitato e D/E non significa divieto, in linea con la [spiegazione dell’USAV](https://www.blv.admin.ch/it/nutri-score-it).

La generazione e l’utilizzo dell’indice non richiedono chiamate ai provider AI. Il lavoro sul Coach rimane sospeso e aperto; questo pacchetto non modifica i suoi moduli, i provider o la contabilità dei token.

## Verifiche effettuate e loro significato

- **1.004 test Node**, inclusi confini delle tabelle, vincoli, regressioni delle identità, API esistenti, conservazione dei dati e cache.
- **43 verifiche in cinque suite React/DOM** con database reale; la suite dell’indice verifica tutti i **38.230 import**, oltre a scheda, diario, statistiche, filtro stime e fonti.
- Rigenerazione completa e confronto di ogni lettera, evidenza e hash del Master.
- Confronto riproducibile con la V9.0 effettivamente consegnata: nuove lettere, ritirate e cambiate, senza ricalcolare retroattivamente la baseline.
- Prova interna delle inferenze su **5.000 record**; 354 esclusioni rilevabili prima del mascheramento; 31.728 confronti eleggibili; 21.352 intervalli prodotti; 21.348 contengono il punto originale e **quattro non lo contengono**. Soltanto 61 derivazioni sono punti, le altre sono limiti talvolta ampi.
- Controllo di 398 dichiarazioni originali N/D/traccia: 170 intervalli derivati e zero conversioni improprie a valori puntuali.
- Verifica separata dei donatori su 800 record, con esiti e limiti in `index-v91-validation.json`.

Le suite DOM della dispensa ora rilasciano le copie dell’app concluse dopo aver raccolto errori e richieste inattese. Il vecchio collaudo conservava anche le finestre chiuse e poteva esaurire la memoria con l’archivio ampliato. Restano tutte le verifiche funzionali e di ricaricamento; il limite di memoria Node non è stato aumentato. Questa modifica riguarda il collaudo, non il comportamento del Coach in produzione.

**I quattro mancati contenimenti sono conservati nel report**: zuccheri delle uova di merluzzo ID 14135; fibra delle olive ID 13990; fibra del cacao ID 15311; fibra del wakame ID 22936. Nel cacao l’intervallo della fonte si sovrappone a quello derivato, ma il mancato contenimento del punto non viene cancellato. Le incongruenze note carboidrati totali/fibra restano esplicite.

Questi controlli non misurano l’accuratezza delle 21.760 lettere. Non confrontano tutte le categorie, le ricette e i valori con un insieme indipendente di etichette ufficiali. L’energia può essere stata già calcolata dai macronutrienti nella fonte, e gli intervalli possono essere ampi. Non viene dichiarata una precisione del 99,98% dell’indice, né una validazione clinica.

Il riepilogo delle esecuzioni sul codice è in `qa-regression-v91.json`. L’installer produce inoltre un report della propria esecuzione nella directory Git del checkout installato. Per comandi d’installazione e collaudo manuale usare [index-v91-test.md](index-v91-test.md).

## Riproducibilità

```bash
node scripts/build-nutritrace-index-v90.js --verify
node scripts/audit-index-v91.js --verify
node scripts/validate-inference-v91.js --verify
```

Le operazioni sono in sola lettura. Le rispettive opzioni `--write` rigenerano intenzionalmente soltanto derivati e report; non vanno usate per aggirare una verifica fallita.

I 66 file letti del Master mantengono l’impronta **`b5369e5a163ed4d60f9bd6d86b02e917dba6cc5ae78a85d8ce65122c80f906a2`**. Anche `data/master/quality-v73.json` resta invariato. Il dettaglio delle regole e dei riferimenti è in [index-v91-energy-sources.md](index-v91-energy-sources.md) e [index-v91-taxonomy-sources.md](index-v91-taxonomy-sources.md).
