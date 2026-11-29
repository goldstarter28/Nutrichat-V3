# NutriTrace Coach V8.7.2 — correzioni e collaudo

Data: 29 novembre 2026. Base: V8.7.1, commit `05e4a12abd79d5f6458bb9ac79fc530b71aa2516` del ramo `fix/coach-v86-pantry-achievements`.

## Obiettivo della versione

Correggere i difetti riprodotti negli export e nelle segnalazioni: consumo interpretato come aggiunta, quantità residue non salvate, conferme testuali prive di operazione, correzioni contestuali ignorate, mele e banane in comandi composti, confusione fra riso generico e cotto, trasferimento parziale della spesa, diagnostica dei provider e contabilità poco chiara delle foto.

La base di lavoro è la versione V8.7.1 effettiva. Il pacchetto è una patch per tale base: non contiene database o export personali e non sostituisce il progetto con il vecchio `main`.

## Correzioni applicative

### Dispensa, spesa e conferme

- Il parser separa il contenuto alimentare da istruzioni finali come «Aggiorna la mia dispensa». «Ho utilizzato» e «ho consumato» producono sottrazioni; «mi restano» e «mi sono rimasti» impostano un residuo assoluto.
- Un comando composto conserva un'operazione distinta per ogni alimento: per esempio aggiungere tre mele e sottrarre cinquanta grammi di farina.
- I riferimenti contestuali sono ricavati dalle richieste e dalle proposte strutturate. Una correzione come «metti 200» viene applicata solo quando l'alimento è identificabile in modo univoco; l'ambiguità richiede chiarimento.
- Il piano semantico viene validato contro la richiesta originale prima di diventare una proposta. Il sistema rifiuta inversioni, omissioni, negazioni e piani non verificabili. La proposta validata passa direttamente all'esecutore senza essere trasformata in una nuova frase da reinterpretare.
- Nessuna proposta modifica i dati prima della conferma. Il doppio clic non duplica l'operazione. Una proposta divenuta obsoleta richiede di essere ricalcolata.
- L'esecutore rilegge i valori persistiti e controlla la pubblicazione dello stato. Solo il risultato dell'esecutore produce una ricevuta; se il salvataggio fallisce, ripristina i valori precedenti e mostra l'errore.
- «Annulla l'ultima modifica» genera una conferma di annullamento. L'esito aggiorna anche lo stato della proposta originale nella conversazione.
- Una contestazione delle quantità legge lo stato attuale e gli eventi operativi locali. Non usa una precedente frase dell'assistente come prova di salvataggio e non inventa consumi intermedi.
- Le vecchie azioni esportate senza ricevuta verificata restano distinguibili da quelle verificate dalla nuova versione.
- Il matching applica i controlli di compatibilità anche agli alimenti già presenti nell'archivio: il riso generico non viene associato automaticamente a una voce «riso cotto». Un acquisto parziale conserva la parte ancora mancante e non viene trasferito due volte.

### Testo generato, ricette e foto

- Una richiesta di modifica locale arrivata erroneamente al percorso di chat è respinta prima della generazione. Una risposta testuale del modello non può sostituire la ricevuta dell'app.
- Il filtro delle false conferme riconosce il contesto inventario. Una normale tabella aggiornata di una ricetta resta leggibile e può produrre la scheda di verifica.
- Le incertezze di lettura degli allegati restano esplicite. Il caso riprodotto in cui una parola illeggibile veniva trasformata in una definizione dialettale è bloccato.
- Il backend filtra riferimenti bibliografici e tabelle di studi specifici non supportati da fonti fornite nel testo dell'utente. I riferimenti forniti dall'utente sono attribuiti, senza essere dichiarati verificati autonomamente. Questo controllo non è un motore di verifica scientifica di ogni affermazione.
- Il contesto delle operazioni ha uno schema limitato, rispetta gli scope e viene trattato come dato privato. Le porzioni di inventario omesse per limiti dimensionali sono dichiarate parziali.

### Provider, token e cache

- Rimossi pannello «Stato connessioni», pulsanti «Verifica» e chiamate diagnostiche. Anche il vecchio endpoint, eventualmente chiamato da una UI ancora in cache, restituisce `410 COACH_DIAGNOSTICS_REMOVED` senza contattare un modello.
- «Aggiorna consumo» legge i contatori. Non esegue inferenze.
- I contatori riguardano il Coach. La fotocamera della Home usa un altro endpoint e non è inclusa in questo totale.
- La lettura della foto e l'eventuale risposta successiva hanno fasi distinte, `vision` e `chat`. Le domande successive riutilizzano il testo estratto; il file immagine non viene conservato nella cronologia.
- Sono separati richieste al backend, tentativi effettivamente identificati ai provider, dati di consumo ricevuti e consumo sconosciuto. Un errore di connessione non dimostra né una chiamata al modello né l'esaurimento della sua quota.
- I nuovi tentativi vengono aggregati in una singola operazione contabile. Gli storici non ricostruibili mostrano un minimo con `≥`, senza inventare tentativi mancanti. Cache e token di ragionamento restano inclusi nei rispettivi totali e non sono sommati di nuovo.
- Nessun modello è stato aggiunto soltanto per aggirare un esito diagnostico. Restano i vincoli di consenso e instradamento dei dati privati verso Groq.
- Aggiornata la versione della cache applicativa. Il modulo della dispensa usa la stessa strategia di aggiornamento dalla rete del Coach, con fallback offline alla cache corrente.
- Nel pannello Consumo AI compare `Coach V8.7.2`, per riconoscere la UI caricata.

## Lettura della segnalazione sui token delle foto

Nei dati prima/dopo forniti, Qwen passa da 9.550 a 11.654 token (+2.104) e GPT-OSS 20B da 54.819 a 56.095 (+1.276): in totale 3.380 token. Il percorso è coerente con lettura della foto e risposta successiva. GLM-4.6V resta a zero in quelle righe: quei contatori non dimostrano che abbia elaborato la foto o esaurito la quota per quella foto. Il conteggio storico a zero, da solo, non certifica invece l'assenza di tutti i tentativi falliti, perché la vecchia versione non li registrava sempre.

Questa distinzione è coperta da regressioni con consumi simulati pari esattamente alle differenze riportate. Non sono misure di una nuova chiamata reale.

## Verifiche ripetibili

I risultati dell'esecuzione finale sono in `docs/qa-regression-v872.json`; il replay React dettagliato è in `docs/qa-dom-v872.json`. Il report dell'installer è in `docs/qa-install-v872.json` e distingue il proprio snapshot dalla suite finale.

La suite Node comprende parser, risoluzione alimenti, transazioni, undo, routing, privacy, provider, contabilità, backend, ricette e service worker. La suite DOM usa React 18.3.1, l'applicazione reale e il database alimentare distribuito nel repository; le risposte remote sono simulate. Esercita pulsanti, conferme, storage e un nuovo montaggio dell'app dopo il salvataggio, oltre ai singoli helper.

```sh
node --test tests/*.test.js
npm ci --prefix tests/qa-runtime --ignore-scripts --no-audit --no-fund
NUTRITRACE_JSDOM="$PWD/tests/qa-runtime/node_modules/jsdom" NUTRITRACE_REACT_VENDOR="$PWD/tests/qa-runtime/node_modules" node tests/dom-coach-v81.cjs
NUTRITRACE_JSDOM="$PWD/tests/qa-runtime/node_modules/jsdom" NUTRITRACE_REACT_VENDOR="$PWD/tests/qa-runtime/node_modules" node tests/dom-coach-v872.cjs
```

Il runtime QA è isolato sotto `tests/qa-runtime`: il deploy dell'app resta statico e non viene introdotto un `package.json` nella radice. Il workflow GitHub Actions ripete le suite sui rami indicati nella sua configurazione e salva i report.

## Test manuale breve dopo il deploy

Usare una conversazione di prova e una dispensa di test. Non cancellare i dati del browser per aggiornare la versione. Dopo il deploy ricaricare l'app online, chiuderla e riaprirla se era già aperta come PWA; verificare la dicitura `Coach V8.7.2` in Consumo AI.

Per ogni modifica, controllare sia la proposta prima della conferma sia le quantità effettive in **Strumenti → Dispensa** dopo la conferma. Una risposta convincente non basta come esito positivo.

| Caso | Richiesta / azione | Risultato atteso |
|---|---|---|
| Aggiunta iniziale | «Aggiungi alla mia dispensa 500 g di farina 00, 6 uova, 1 litro di latte e 200 g di cioccolato fondente» | Proposta di quattro aggiunte; dati invariati fino alla conferma. |
| Consumo | «Ho utilizzato 150 g di farina, 2 uova e 200 ml di latte. Aggiorna la mia dispensa» | Tre sottrazioni; rimangono 350 g di farina, quattro uova equivalenti e 800 ml equivalenti di latte. |
| Rimozione | «Rimuovi dalla dispensa il cioccolato fondente e le uova» | Rimozione completa soltanto delle due voci. |
| Residuo | «Mi sono rimasti soltanto due etti di farina e mezzo litro di latte, sistema la dispensa» | Impostazione assoluta: 200 g di farina e 500 ml equivalenti di latte. |
| Lettura | «Dimmi esattamente cosa ho nella dispensa e in quali quantità» | Scheda derivata dai dati salvati, nessuna inferenza AI. |
| Correzione contestuale | Dopo una richiesta riferita soltanto alla farina: «Metti 200» | Modifica della sola farina se il riferimento è univoco; altrimenti chiarimento. |
| Mele e comando misto | «Aggiungici anche 3 mele e togli 50 g di farina» | Due operazioni, rispettivamente aggiunta e sottrazione. Il peso medio delle mele deve restare una stima esplicita. |
| Banana contestuale | «Ok ora mettici anche 2 banane» dopo un'operazione in dispensa | Proposta di aggiunta in dispensa; non viene generata una ricetta. |
| Riso | Aggiungere riso generico quando l'archivio contiene riso cotto; poi chiedere esplicitamente riso integrale cotto | Le due identità restano distinte. |
| Spesa parziale | Lista: farina 1 kg, zucchero 500 g, burro 250 g, riso 500 g. Poi: «Ho comprato tutto tranne il burro, ma di farina soltanto 500 g» | Trasferiti solo gli acquisti; ancora mancanti 500 g di farina e 250 g di burro. Ripetere la frase non duplica il trasferimento. |
| Annullamento | «Annulla l'ultima modifica» | Richiede conferma; dopo la conferma ripristina i dati e marca l'azione originale annullata. |
| Persistenza | Ricaricare l'app dopo una conferma | Quantità identiche a quelle appena salvate. |
| Doppio clic | Premere rapidamente due volte la conferma | Una sola applicazione. |
| Negazione / ambiguità | «Non aggiungere 200 g di farina in dispensa» o un comando non verificabile | Nessuna aggiunta contraria alla richiesta. |
| Ricetta | Richiedere una ricetta o una variante | La tabella ingredienti può produrre una scheda verificabile; una proposta non è dichiarata già salvata. |
| Consumo AI | Aprire il pannello e aggiornare i contatori | Nessuna sezione Stato connessioni e nessun pulsante Verifica; nessuna chiamata ai modelli. |
| Foto Coach | Inviare una foto e poi una domanda sul contenuto già letto | Dettaglio delle fasi e dei modelli effettivamente usati; il seguito riutilizza il testo estratto. Questo test reale consuma quota e non è stato eseguito per conto dell'utente. |

Il database e le porzioni standard del fixture convertono un uovo medio in 50 g e il latte in 1,03 g/ml. Di conseguenza, nelle verifiche tecniche 1 litro di latte è 1.030 g, 800 ml sono 824 g e mezzo litro è 515 g. Sono le conversioni applicate dall'app, non aggiunte o sottrazioni nascoste. Per gli alimenti contati a pezzi va sempre controllata la stima mostrata.

## Installazione e limiti delle verifiche

L'installer del pacchetto verifica tutti gli hash prima delle scritture, conserva un backup dei file interessati, applica la patch, controlla sintassi e suite Node e ripristina i file in caso di errore. `--check` esegue soltanto il controllo di compatibilità; `--stage` aggiunge allo staging esclusivamente i percorsi del manifest dopo i test riusciti. Non esegue commit, push, merge o deploy. I comandi completi sono nel README del pacchetto.

Le verifiche non hanno contattato provider reali, consumato quote, modificato account o configurazioni remote, né distribuito l'app. Non verificano la disponibilità futura dei modelli, i limiti effettivi delle chiavi, il comportamento della fotocamera di un dispositivo reale o l'intero ciclo di aggiornamento PWA sul telefono. L'aggregazione Redis è coperta da test simulati e revisione del codice, senza esecuzione su un server Redis reale.

I controlli riducono i difetti riprodotti e impediscono specifiche false conferme. Non costituiscono una promessa di assenza assoluta di difetti né garantiscono la verità di qualunque testo generato da un modello.
