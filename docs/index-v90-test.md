# Collaudo Indice NutriTrace A–E V9.0.0

**Documento storico della V9.0.** Per il pacchetto corrente, i conteggi e i comandi aggiornati usare [V9.1.0](index-v91-release.md).

I controlli automatici sono inclusi nell'installazione. Per ripeterli dal terminale della repo, con la cartella ZIP estratta:

```bash
python3 NutriTrace_Indice_AE_V9_0/test.py
```

Il risultato atteso è zero test falliti. I messaggi simulati di risposte non valide o quote provider nelle vecchie suite verificano percorsi d'errore: non indicano chiamate reali ai provider. Questa release non collauda né dichiara corretto il Coach con modelli live.

## Controlli mirati senza installatore

```bash
node scripts/build-nutritrace-index-v90.js --verify
node --test tests/abcde-core-v90.test.js tests/abcde-taxonomy-v90.test.js tests/abcde-estimates-v90.test.js tests/index-client-v90.test.js tests/index-v90-db.test.js
```

La prima riga deve riportare `verified: true`, 38.230 alimenti e 19.161 lettere. Non rigenera né sostituisce i file.

## Verifica nell'app dopo il deploy

Riapri l'app e accetta il suo normale aggiornamento. Non cancellare dati, archivio o cache del sito. Il nuovo nome «Indice NutriTrace A–E» e la nota «Non costituisce un Nutri-Score ufficiale» devono essere visibili nelle aree interessate. Se restano le diciture precedenti, prima verifica che il nuovo deploy e la cache V9 siano arrivati.

Usa la demo o alimenti di prova per non alterare il tuo diario reale.

| Test | Azione | Esito atteso |
|---|---|---|
| Identità precisa | Cerca `Apple, raw, with skin` (Master 1036). | A, Calcolato. Non scegliere un prodotto diverso o una ricetta alla mela. |
| Riso semplice | Cerca `White rice raw` (Master 6906). | B, Calcolato. Un mix di riso salato o una voce cotta non deve sostituire questa identità. |
| Stima visibile | Cerca `Olio di oliva`, nome ufficiale `Olive oil` (Master 6311). | B con «Stima» e spiegazione in Info. |
| Caso latte | Seleziona `Milk, whole, organic, 3.5 % fat` (Master 14637). | C con «Stima»; Info descrive la densità di riferimento. Non applicare l'attesa a un'altra voce di latte. |
| Coerenza dei flussi | Importa una di queste voci, salvala e registra 100 g nella demo. Controlla ricerca, archivio, Info del diario e statistiche. | Stessa lettera e stesso stato calcolato/stimato; nutrienti originali identici. |
| Esclusione delle stime | In un giorno con il solo olio di prova, disattiva «Includi dati stimati». | La media perde quella quota classificata e la copertura si aggiorna; il badge del cibo resta «B · Stima». Riattivando il filtro tornano i conteggi. |
| Dato assente o incoerente | Apri `Milk, whole, konventional (not organic), 3.5 % fat` (Master 13868). | N/D con motivo di incoerenza zuccheri/carboidrati. Nessuna lettera inventata per assomigliare all'altro latte. |
| Modifica manuale | Su una copia di prova di un alimento importato modifica i nutrienti; riapri la scheda. | Il risultato non conserva la provenienza congelata del derivato Master. Può restare N/D oppure essere ricalcolato localmente dai nuovi dati, se sufficienti. |
| Alias | Su una copia non modificata nutrizionalmente cambia soltanto il nome visualizzato. | Il collegamento all'identità ufficiale e la sua lettera restano validi. |
| Ricarica/offline | Dopo il caricamento completo, ricarica e prova offline una scheda già disponibile. | Stessa lettera, nota e provenienza. Se il dato originale non era disponibile offline, non deve essere fabbricato. |
| Interpretazione | Apri Info dell'indice. | Spiega stime, varietà, quantità e frequenza; distingue A–E nutrizionale da A–D di affidabilità. |
| Consumo AI | Consulta più schede, diario e statistiche. | Nessuna nuova richiesta a `/api/coach-chat`, `/api/food-quality-estimate` o modelli per l'indice. Eventuali altre azioni AI avviate dall'utente sono un flusso separato. |

## Cosa non è un fallimento del test

N/D è l'esito corretto per 19.069 record del Master corrente: 17.287 insufficienti, 1.181 esclusi e 601 incoerenti/conflittuali. Una classificazione massiva non significa che tutti i record abbiano abbastanza elementi per assegnare una sola lettera. La copertura attuale delle lettere è 50,12%, riportata senza confonderla con il 100% delle righe analizzate.

Le stime non devono diventare nutrienti misurati, non devono completare silenziosamente una scheda e non devono essere indicate come ufficiali. Un intervallo di lettere in Info esprime sensibilità alle ipotesi, non una probabilità garantita.

## Segnalare un caso verificabile

Per una discrepanza conserva nome esatto/ID Master, schermata interessata, lettera e metodo mostrati, eventuale modifica manuale, versione del deploy e messaggio di Info. Gli alimenti simili ma distinti non sono una prova di incongruenza; lo è invece la stessa voce, con gli stessi dati, che cambia esito fra due parti dell'app.
