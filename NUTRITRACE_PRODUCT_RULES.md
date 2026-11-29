# NutriTrace — regole di prodotto permanenti

Questi criteri sono requisiti di accettazione per ogni nuova feature, patch, refactoring e modifica di prompt. Non sono suggerimenti grafici facoltativi. In caso di conflitto con una modifica futura, esplicitare la decisione e non introdurre regressioni silenziose.

## Priorità

1. Minimizzare tempo, tocchi e lavoro dell'utente: NutriTrace deve essere più comoda che svolgere l'attività a mano o in un'altra app.
2. Immediatezza, accessibilità, chiarezza e correttezza scientifica per persone con diversi livelli di esperienza. Ottimizzare per uso frequente e ripetuto, anche su schermi piccoli e con tastiera aperta.
3. L'app esegue il lavoro ripetitivo: interpreta, ricerca, risolve sinonimi, recupera fonti, calcola, controlla; non chiede all'utente di fare il lavoro al suo posto.
4. Gratuito, senza passaggi o consumi AI evitabili. Motori locali quando bastano; AI per comprensione e ragionamento; fornitori esterni solo con autorizzazione pertinente e quote reali. Mai introdurre costi inattesi.
5. Trasparenza senza attrito: risultato prima, assunzioni e fonti immediatamente accessibili, dettagli e correzioni facoltativi. Non ripetere testo o titoli.

## Coach

- Un calcolo o una consultazione è non distruttivo e non richiede conferma o salvataggio. Scegli automaticamente corrispondenze semantiche sufficientemente affidabili. Se i dati restano incerti, dichiara le ipotesi o restituisci un risultato parziale; non inventare valori, identità, fonti o successi.
- Esempio: 8 uova = peso edibile stimato (es. 400 g), uovo intero salvo indicazioni diverse; 350 g savoiardi (circa 42 pezzi) conserva 350 g, senza includere la parentesi nella ricerca. Nel tiramisù il caffè è normalmente la bevanda, non la polvere.
- La conferma serve solo per scrivere, modificare o eliminare dati. Una richiesta esplicita di salvataggio prepara direttamente la proposta, senza chiedere di riscrivere gli ingredienti.
- Il modello propone sostituzioni reali e considera densità calorica, struttura, gusto e consistenza. Non confrontare porzioni diverse per simulare una riduzione per 100 g. Non promettere equivalenza culinaria non sperimentata.
- Usare fonti nutrizionali verificabili, preservare valori mancanti, base per 100 g e provenienza. Una stima non è una misura. La precisione non va ottenuta obbligando l'utente a verificare tutte le righe.
- Niente affermazioni scientifiche categoriche non supportate, demonizzazione dei fisiologici aumenti glicemici, marketing nutrizionale o equivalenze inventate. Distinguere le persone sane dalle condizioni cliniche. Non diagnosticare, non modificare terapie; preservare tutte le protezioni dei profili sensibili. Consenso sanitario separato.

## UX e verifica

- Schermata Coach compatta: navigazione superiore, conversazione come area di scorrimento indipendente, composer in basso visibile con tastiera, titolo singolo, barra token essenziale. Comandi rapidi solo in chat vuota e menu laterale. Consensi e riepiloghi nel menu/popup; cronologia scorrevole, ordinata, pin, rinomina, esportazione individuale ed eliminazione confermata.
- Controlli rapidi: area tattile ampia e icona leggibile, senza sovrapposizioni o a capo del gruppo pulsanti; adattare le dimensioni al viewport.
- Verificare smartphone piccoli, tablet, desktop, orientamenti, tema scuro, zoom, tastiera, focus, dati reali, modalità offline e provider indisponibile.
- Test di regressione per l'export problematico: il calcolo originale resta disponibile anche se il provider non può creare una variante. Test su ingredienti omonimi e fonti sconosciute; nessuna mutazione durante i calcoli. Verificare realmente un caso end-to-end prima del merge.
- Non rimuovere funzionalità già operative o consensi. Patch circoscritta, test completi, branch di prova e rollback su errore.

## V8 — requisiti aggiuntivi

- Nessuna correzione manuale specifica per ogni alimento: normalizzazione generale, ricerca locale, batch AI solo per ambiguità/quantità, nuova ricerca con sinonimi, scelta tra candidati reali, calcolo deterministico. L'AI non crea valori nutrizionali o ID.
- Nessuna nuova API nutrizionale online senza autorizzazione esplicita del proprietario. USDA online disattivata; il Master DB è la fonte principale.
- Collaborazione selettiva e routing con lista chiusa di modelli gratuiti/quote Free. Niente richieste parallele duplicate, niente web search a pagamento, niente degrado silenzioso della qualità.
- I consensi non ancora decisi compaiono in alto; concedili o rimandali una volta, poi gestiscili dal menu laterale. L'opt-in ai nuovi fornitori è separato, non implicito.
- Contatore UTC osservato; mai sommare quote non confrontabili (token, chiamate, Neurons) in un finto totale.
- Decorazioni del Coach leggere, senza alterare la geometria o la leggibilità. Altre schermate immutate.

## V8.1 — efficienza, allegati e cautela

- Separare identità, quantità e calcolo. Usare il lessico e il catalogo reali; conservare grado, stato, parte, concentrazione, peso edibile e lordo. Sinonimi e semplificazioni non autorizzano una sostituzione materialmente diversa. Le scelte più generiche devono dichiarare il riferimento adottato.
- Risolvere localmente quanto verificabile; inviare all'AI soltanto i campi ancora irrisolti. I nuovi candidati devono essere visibili al passaggio successivo. Non ripetere la stessa richiesta semantica invariata; riutilizzare identità verificate per revisione del DB, senza riutilizzare alla cieca le masse.
- Il numero dei provider configurati non determina il numero delle chiamate. Lettura immagini, ambiguità degli ingredienti, composizione della risposta ed eventuale controllo mirato sono compiti distinti. Nessuna riscrittura completa di routine da parte di più modelli.
- Foto lette con un modello visivo autorizzato; conservare in chat testo estratto e metadati, non base64. Nei messaggi successivi riutilizzare il testo. L'estrazione locale di documenti testuali non richiede token; l'analisi AI del loro contenuto può consumarne. Non dedurre pesi o ingredienti nascosti da una foto di un piatto.
- Mostrare i token rendicontati in ingresso e uscita, con fasi e tentativi. Cache e ragionamento sono sottoinsiemi, non addendi ulteriori. Conservare il consumo dei tentativi falliti durante i retry; un consumo non comunicato resta sconosciuto.
- Distinguere peso ingredienti e resa dopo cottura; nessun dato mancante diventa zero. Se una fonte compatibile non ha energia, cercare un'altra fonte equivalente verificabile prima di restituire un calcolo parziale. Errori temporanei di caricamento del DB devono poter essere ritentati.
- Diabete, prediabete e condizioni personali particolari o non specificate richiedono cautela: niente raccomandazioni personali, varianti cliniche, obiettivi o modifiche terapeutiche. Restano disponibili informazioni generali, letture, calcoli descrittivi e registrazioni esplicite. Una domanda informativa non costituisce una diagnosi. Conservare la protezione della conversazione prima di ridurre la cronologia del prompt; non trasmettere i motivi privati del profilo quando basta un flag.
- Ogni stima di risparmio deve distinguere il consumo reale dai risultati di risposte simulate. Un test con mock verifica il flusso, non dimostra la qualità o il costo di un modello live. Conservare il collaudo sull'app completa e il DB reale.
