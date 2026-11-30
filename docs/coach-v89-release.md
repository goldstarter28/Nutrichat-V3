# NutriTrace Coach V8.9.0

Data: 30 novembre 2026.

Base verificata: `581cda29f423a4619fc5b80df7145f981ff39a92`, branch di partenza `fix/coach-v86-pantry-achievements`, corrispondente ai file applicativi del pacchetto V8.8 ricevuto.

## Obiettivo e perimetro

Questa versione corregge le incoerenze riprodotte nelle conversazioni disponibili: interpretazione di dispensa/spesa, chiarimenti che perdevano i dettagli, letture trasformate in nomi di alimenti, operazioni miste, identificazione di riso/pasta/cacao e verifica delle varianti delle ricette. Sono stati esaminati sei export, per 302 messaggi, oltre alle segnalazioni nella conversazione di lavoro. Questo non equivale ad avere accesso a ogni conversazione storica non allegata.

La nota [STATO_V8_8.md](STATO_V8_8.md) conserva il fatto che alla V8.8 il Coach richiedeva ancora correzioni e il sistema Nutri-Score per ogni alimento del database era ancora aperto. Il Nutri-Score non è implementato da questa patch.

Non sono aggiunti provider, piani a pagamento o test di connessione che consumano quota. Non sono modificati i record del database alimentare, né migrati automaticamente i dati nutrizionali personali.

## Perché le correzioni precedenti non bastavano

La base V8.8 superava 814 test Node già esistenti. Sono stati comunque riprodotti difetti nei flussi reali: quei test non coprivano le sequenze conversazionali segnalate attraverso l'interfaccia e la persistenza.

1. La frase «ho fatto la spesa, mettimi in dispensa…» incontrava classificazioni concorrenti. La presenza di una parola poteva prevalere sulla destinazione dell'azione.
2. Lo stesso campo testuale della risposta AI serviva sia per parlare all'utente sia per identificare un alimento. Una risposta come «hai ancora…» o una domanda intera poteva così diventare una ricerca nel catalogo.
3. I chiarimenti erano ricostruiti dal testo precedente, senza conservare separatamente alimento, quantità, unità e operazione mancante. Un seguito come «aggiungere» poteva perdere i 100 g di riso già indicati.
4. Il riconoscimento degli alimenti poteva scegliere una preparazione diversa o perdere attributi importanti. Nell'export della ricetta, «cacao» era stato associato al pesce portoghese «Cação cru»; «yogurt greco (0 % fett)» perdeva lo 0%; il `2` di «uova (2 uova)» poteva essere scambiato per una specifica numerica dell'alimento.
5. Una tabella numerata di otto ingredienti poteva essere interpretata come modifica per indice della ricetta originale di sei righe. Inoltre la frase AI «560 g, peso identico» non corrispondeva né ai 590 g originali né ai 540 g effettivi della variante.

## Modifiche

### Un contratto strutturato per l'inventario

`coach-inventory-v89.js` definisce un unico piano validato. Le intenzioni possibili sono `write`, `read`, `clarify`, `undo`, `redo`, `cancel` e `other`. La destinazione è `pantry` o `shopping`. Le letture usano `scope` e `queries`; le scritture usano elementi separati con `mode`, `food`, `quantity` e `unit`.

Il modello comprende il linguaggio e il contesto; non produce ID del database, nutrienti o ricevute. L'esecutore locale risolve gli alimenti, prepara il risultato, chiede la conferma, salva e rilegge i dati. Il testo della risposta non viene riconvertito in una nuova istruzione operativa.

Un controllo aggiuntivo rifiuta una direzione contraddittoria quando il comando esplicito è completamente riconoscibile e tutti gli alimenti corrispondono uno a uno: per esempio `add` contro «togli 100 g di riso dalla dispensa». Questo controllo non impone sottostringhe letterali, non riscrive quantità o unità e non interferisce con le modifiche volontarie dell'editor. Formulazioni non riconoscibili in modo univoco rimangono affidate all'interpretazione semantica e alla proposta da controllare.

### Continuità e quantità reali

`coach-inventory-client-v89.js` conserva il piano incompleto e gli esiti delle operazioni. «Ora 100 g di riso» può chiedere il verso mancante; «aggiungere» completa quel piano. Una domanda intermedia sulle uova, un controllo «Sei sicuro delle quantità?» o un riavvio dell'app non cancella il chiarimento. Una nuova conversazione su ricette chiude invece il riferimento implicito all'inventario.

Le domande sulle quantità consultano i dati salvati. «Me» e «ne» non diventano alimenti. Le letture dell'intera dispensa non cercano la frase nel database. Per la spesa vengono distinti totale, quantità già trasferita e quantità residua.

Le quantità in pezzi rimangono esplicite. Quando si convertono pezzi o volumi in grammi, la proposta conserva l'unità iniziale e l'assunzione usata. Un peso convenzionale di catalogo o una densità stimata non vengono presentati come misurazione. Se manca una conversione attendibile, occorrono i grammi.

### Conferma, correzione e annullamento

- Le azioni miste conservano il verso di ciascuna riga; una riga non risolvibile impedisce di applicare una transazione parziale.
- Le quantità non cambiano prima della conferma.
- Una proposta sostituita o scartata non può essere applicata da una vecchia scheda.
- L'editor modifica direttamente il piano strutturato. Finché è aperto, la conferma è disabilitata: «Aggiorna anteprima» prepara il piano modificato; «Annulla modifica» ripristina quello corrente. Una richiesta cambiata non può usare un'anteprima precedente non corrispondente.
- Annullamento e ripristino di operazioni sull'inventario usano ricevute e dati verificati, mantenendo l'idempotenza. Il ripristino dei trasferimenti dalla spesa non è esteso da questa patch.
- La correzione assoluta della spesa conserva le quantità già trasferite e rifiuta totali inferiori a quanto trasferito.
- Errori del provider, revoca del consenso e fallimenti di scrittura non diventano messaggi di successo.

### Identità degli alimenti e ricette

Il riconoscimento comune di riso e pasta distingue crudo/cotto e seleziona alimenti semplici, escludendo preparazioni incongruenti. Le specifiche esplicite, come pasta di semola o farina tipo 2, rimangono vincolanti.

L'identità originale e la categoria dell'alimento impediscono la collisione cacao/«Cação». Il cacao generico viene associato a cacao in polvere non zuccherato con l'assunzione visibile. Le percentuali del grasso restano parte del nome; le quantità ripetute tra parentesi vengono pulite senza eliminare specifiche come «tipo 2».

Le tabelle complete numerate e le modifiche per `Riga originale` sono distinte. I nutrienti vengono sempre calcolati dalle schede risolte nel database; le affermazioni numeriche del modello non sostituiscono il calcolo.

`coach-recipe-targets-v89.js` verifica gli obiettivi espliciti. Il confronto usa la base richiesta; in assenza di una base esplicita confronta 100 g e lo dichiara. Un vincolo di uguale peso viene controllato separatamente. Calcoli parziali, rese non confrontabili e porzioni non confrontabili impediscono di dichiarare verificato il risultato.

Se una variante completa non raggiunge l'obiettivo, il frontend può chiedere una sola revisione automatica. Anche la revisione viene ricalcolata. Se resta insufficiente, il Coach espone `COACH_RECIPE_TARGET_NOT_MET` e i motivi: non avvia un ciclo illimitato e non dichiara di aver soddisfatto la richiesta. Modificare e ricalcolare una scheda aggiorna tabella, confronto e giudizio senza ulteriori chiamate AI.

### Consumo e funzioni precedenti

Il contesto dell'interprete inventario è limitato: fino a sei messaggi recenti selezionati, quaranta righe di scorta e sei eventi strutturati, entro 12.000 caratteri complessivi. Non viene inviata l'intera cronologia. Ogni interpretazione ammette al massimo due tentativi provider entro il limite complessivo configurato di 24 secondi; entrambi sono contabilizzati se avvenuti.

Sono mantenuti i consensi, la gestione degli allegati, il riuso del testo estratto dalle foto, le ricevute, i controlli di pausa/ripresa della lettura vocale e la rimozione dei test di connessione. La lettura del consumo usa i tentativi realmente documentati, senza inventare una quota complessiva comune ai provider.

## Verifiche eseguite

Risultati dettagliati e nomi dei casi: [qa-regression-v89.json](qa-regression-v89.json).

| Gruppo | Esito | Cosa esegue |
|---|---:|---|
| Suite Node completa | 876/876 | Contratti, backend, errori provider, consenso, catalogo, ricette, azioni, storage e regressioni precedenti |
| DOM Coach V8.1 | 7/7 | Montaggio, ricette, uso token, file, foto, consensi e isolamento dei dati |
| DOM Coach V8.7.2 | 13/13 | Conversazioni precedenti, conferme, ricevute, acquisti parziali, undo e fallimenti di salvataggio |
| DOM Coach V8.9 | 11/11 | Sequenza V8.8, chiarimento con lettura intermedia e riavvio, cancellazione, editor, errore AI e cambio consensi |
| DOM ricette V8.9 | 3/3 | Revisione unica, obiettivo ancora mancato e modifica effettiva della scheda |

I 34 scenari DOM eseguono React, i moduli applicativi, la persistenza della fixture e il database distribuito. Le risposte dei provider sono simulate: questa verifica dimostra il comportamento dell'applicazione con risposte corrette, scorrette ed errori controllati, non la qualità futura di ogni risposta di un modello live.

Nel caso brownie riprodotto, la prima variante pesa 540 g contro 590 g originali. Una seconda risposta di prova da 590 g supera il target secondo il calcolo locale. Una seconda risposta che ripete 540 g viene invece respinta come obiettivo non raggiunto. Non si tratta di un risultato culinario misurato o di una variante generata dal servizio live durante questo collaudo.

## Collaudo manuale dopo l'aggiornamento

Usare una conversazione nuova e una dispensa di prova vuota. Conservare i propri dati tramite le normali funzioni di esportazione se si decide di usare un profilo reale. Abilitare AI e condivisione di dispensa/spesa per verificare anche l'interprete semantico. Ogni scrittura della sequenza richiede il pulsante di conferma; le sole risposte testuali non attestano un salvataggio.

| Passo | Messaggio/azione | Risultato da verificare |
|---:|---|---|
| 1 | «Ho appena fatto la spesa, mettimi in dispensa 500 g di riso, 6 uova, un litro di latte e mezzo chilo di farina» | Proposta per la dispensa al primo invio. Prima della conferma, dati invariati. Dopo: riso 500 g, farina 500 g, 6 uova; conversioni di pezzi e latte dichiarate. |
| 2 | «Del riso che ti ho detto prima ne ho utilizzati 100 g», conferma; poi «Anzi ne ho usati altri 50», conferma | Riso 500 → 400 → 350 g. Entrambe sottrazioni. |
| 3 | «Ho fatto una frittata con 2 uova. Toglile», conferma; poi «Quante me ne rimangono di uova?» | 4 uova residue se i conteggi provengono dalla sequenza; nessun alimento chiamato «me/ne» e nessuna scrittura durante la domanda. |
| 4 | «Ora 100 g di riso»; se chiede aggiunta/sottrazione, chiedere nel mezzo quante uova restano, ricaricare e rispondere «Aggiungere» | Il piano mantiene riso, 100 g e destinazione. Non richiede nuovamente cosa aggiungere. Dopo conferma: riso 450 g. |
| 5 | «In realtà di farina me ne sono rimasti soltanto due etti», conferma | Totale farina impostato a 200 g, non incrementato di 200 g. |
| 6 | «Aggiungi in dispensa 100 g di pasta bianca cotta» e poi «Aggiungi in dispensa 200 g di pasta di semola cruda», confermando | Due alimenti compatibili con stato cotto/crudo; niente pasta con sugo, carne o altra preparazione sostitutiva. |
| 7 | «Togli tutte le uova e 50 g di farina, invece aggiungi 3 mele», conferma | Uova rimosse, farina 150 g, 3 mele aggiunte con peso di catalogo dichiarato. Tutti i versi corretti nella stessa proposta. |
| 8 | «Annulla quello che hai appena fatto», conferma annullamento; «Ho cambiato idea, rifallo», conferma ripristino | Prima torna lo stato precedente al passo 7; poi torna il risultato del passo 7. Nessuna duplicazione. |
| 9 | «Dimmi esattamente cosa mi è rimasto nella dispensa» | Elenco letto dai dati salvati e coerente dopo un ricaricamento. Nessuna ricerca dell'intera domanda come alimento. |
| 10 | Preparare un'aggiunta, aprire «Modifica proposta» e cambiare verso/quantità | Conferma disabilitata durante la modifica. Usare «Aggiorna anteprima», controllare il nuovo risultato e poi confermare. «Annulla modifica» ripristina i campi; «Scarta proposta» lascia invariati i dati. |
| 11 | Aprire il chiarimento del passo 4 e chiedere «Sei sicuro delle quantità in dispensa?» prima di rispondere «Aggiungere» | La verifica locale non cancella alimento e quantità già acquisiti. |

### Ricetta da riprovare

Inviare:

> Ho una ricetta di brownie con 150 g di cioccolato fondente, 100 g di burro, 2 uova, 150 g di zucchero, 60 g di farina e 30 g di cacao. Vorrei ridurre le calorie di almeno il 30% a parità di peso mantenendo il più possibile gusto e consistenza. Analizza la ricetta originale, proponi una variante con quantità precise, confronta le calorie e spiegami i compromessi tecnologici.

Controllare l'identità di ogni ingrediente, soprattutto cacao e yogurt, le due schede, i 590 g stimati dell'originale e il risultato locale della variante. Se l'obiettivo non è raggiunto, deve dirlo. Modificare una quantità nella variante e usare «Ricalcola dopo le modifiche»: anche la tabella e il giudizio nel messaggio devono cambiare. Le ricette non devono essere salvate automaticamente.

### Foto e indisponibilità del servizio

Una foto richiede una lettura visuale. Un seguito sul testo già estratto deve riusarlo. Il riepilogo può includere una successiva risposta testuale separata: confrontare le fasi effettive, non aspettarsi obbligatoriamente un determinato modello visuale. Il test delle connessioni deve restare assente.

In caso di errore, quota esaurita o risposta invalida, controllare che non compaia una ricevuta di operazione eseguita. I dati devono rimanere invariati. Questa patch non può rendere disponibile una quota esaurita presso un provider.

## Limiti e dati precedenti

- Non è stata eseguita una prova con le credenziali personali e i modelli live. Qualità dell'interpretazione, disponibilità dei modelli e quote vanno osservate nel deployment effettivo.
- I DOM non sono un collaudo grafico su telefono e non verificano il ciclo di aggiornamento del service worker, la fotocamera o l'audio hardware. La versione visibile deve essere Coach V8.9.0; sono inclusi i nuovi asset nella cache applicativa.
- Il confronto delle ricette usa i dati e i pesi indicati. La massa stimata degli ingredienti non misura la resa dopo la cottura, né il gusto o la consistenza.
- Una vecchia ricetta già salvata con il pesce al posto del cacao va riaperta, verificata e ricalcolata. La patch impedisce quella corrispondenza nei nuovi calcoli ma non riscrive silenziosamente l'archivio personale.
- Il Nutri-Score per tutti gli alimenti resta da implementare e verificare. I dati mancanti non devono diventare punteggi inventati.

## Installazione e commit

Il pacchetto generato da `scripts/package-coach-v89.py` contiene il payload, il manifest con hash, un controllo preliminare, il runner dei test e l'installer transazionale. Seguire il README incluso nel pacchetto. L'installer verifica la base V8.8, evita di sovrascrivere modifiche incompatibili, salva il backup, esegue la suite Node e i quattro DOM e prepara soltanto i file del manifest se richiesto con `--stage`.

Nessun commit, push, merge o deploy viene eseguito dall'installer. Il runtime di collaudo usa le dipendenze QA già bloccate nel progetto; se non sono presenti, `npm ci` richiede accesso al registro npm. Non sono necessarie chiavi AI per il collaudo automatico.
