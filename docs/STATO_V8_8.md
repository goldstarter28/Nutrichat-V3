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
