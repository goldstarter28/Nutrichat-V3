# Stato della V8.8 — attività aperte

Aggiornato il 30 novembre 2026 su richiesta del proprietario del progetto.

La V8.8 non è da considerare una chiusura dei problemi del Coach AI.

## Coach AI — da sistemare

- Comprensione del linguaggio naturale e continuità tra richiesta, chiarimento e conferma.
- Dispensa e spesa: corretta distinzione fra aggiunta, sottrazione, rimozione completa e correzione del totale.
- Letture delle quantità reali, pronomi e richieste sull'intera dispensa.
- Identificazione degli alimenti, incluso stato crudo/cotto, quantità in pezzi e volumi.
- Operazioni miste, annullamento e ripristino con esito verificato nei dati salvati.
- Coerenza di ricette, varianti, allegati, consumo AI, consensi e provider gratuiti.
- Test di regressione sulle conversazioni segnalate e sui flussi completi dell'applicazione; le sole prove di parsing non dimostrano il funzionamento del Coach.

## Nutri-Score per ogni alimento del database — da implementare/completare

Resta aperto il sistema Nutri-Score per ogni alimento del database. Questa nota non dichiara che il sistema sia stato implementato o che ogni record disponga dei dati necessari per calcolarlo.

Prima della chiusura occorre verificare copertura del database, versione dell'algoritmo, categorie di prodotto e disponibilità dei dati necessari. I valori mancanti devono restare espliciti: nessuna lettera o punteggio inventato.

## Criterio di chiusura

Aggiornare queste attività con la versione correttiva, i test effettivamente eseguiti e gli eventuali limiti residui. Conservare questa nota come descrizione dello stato della V8.8.

Le correzioni e le verifiche della versione successiva sono documentate in [Coach V8.9.0](coach-v89-release.md). Questo collegamento non chiude il lavoro sul Nutri-Score e non costituisce una garanzia sul comportamento dei provider live.

## Aggiornamento V9.0.0 — Indice NutriTrace A–E

Il proprietario ha chiesto di sospendere le modifiche al Coach e concentrarsi sulla classificazione del database. Il Coach AI rimane un'attività aperta: i test simulati V8.9 non hanno dimostrato la chiusura dei problemi emersi nell'uso live.

È stato aggiunto un archivio derivato separato denominato **Indice NutriTrace A–E**, chiaramente distinto dal Nutri-Score ufficiale. Il Master originale e i nutrienti salvati non sono modificati. Schede, diario e statistiche riutilizzano l'integrazione esistente, con nota breve e spiegazione delle stime.

Esito del database corrente: 38.230 record analizzati, 19.161 lettere disponibili (50,12%); 332 calcolati completi, 80 parziali con lettera invariata, 18.749 stimati. Restano 17.287 insufficienti, 1.181 esclusi e 601 incoerenti/conflittuali. L'archivio copre tutti gli ID, **ma non è stato raggiunto uno score per quasi tutti gli alimenti**. Non dichiarare il requisito originario «Nutri-Score ufficiale per ogni cibo» completato.

Metodo, fonti, limiti e verifica: [rilascio V9.0](index-v90-release.md), [collaudo](index-v90-test.md), [audit](index-v90-audit.json), [validazione interna](index-v90-validation.json). Le stime sono tracciabili e separate; la validazione interna non è una certificazione scientifica dell'indice.

## Aggiornamento V9.1.0 — recuperi e revisione dell’indice

La V9.1 è cumulativa dalla V8.9: la V9.0 non deve essere installata prima. Sullo stesso Master di 38.230 alimenti risultano **21.760 lettere (56,92%)**, contro 19.161 della V9.0: **3.493 nuove**, **894 ritirate**, **218 cambiate**, incremento netto **2.599**. Il Master e i nutrienti personali restano separati e invariati.

Sono state riviste identità alimentari e categorie, quote FVL, densità delle bevande e inferenze matematiche documentate, mantenendo N/D, tracce, provenienza e intervalli. La classificazione massiva è implementata nell’archivio derivato, ma **16.470 alimenti restano senza lettera**: 14.335 insufficienti, 1.019 incoerenti e 1.116 esclusi. Non dichiarare uno score ufficiale per ogni alimento né una copertura del 90–95%.

Il nome rimane **Indice NutriTrace A–E, non Nutri-Score ufficiale**. Le ipotesi sono visibili come stime; i test del software e la ricostruzione interna non certificano l’accuratezza nutrizionale di tutte le lettere. Il controllo interno delle inferenze mantiene quattro mancati contenimenti reali nel rapporto, senza nasconderli.

Il Coach AI resta un’attività aperta e sospesa in questo rilascio. Nessun suo modulo o provider è stato modificato.

Riferimenti attuali: [rilascio V9.1](index-v91-release.md), [test e installazione](index-v91-test.md), [confronto V9.0/V9.1](index-v91-comparison.json), [alimenti ancora senza lettera](index-v91-remaining.json), [ricostruzione interna](index-v91-inference-validation.json), [riepilogo collaudo](qa-regression-v91.json).
