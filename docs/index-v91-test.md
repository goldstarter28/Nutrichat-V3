# Collaudo — Indice NutriTrace A–E V9.1.0

Pacchetto cumulativo per V8.9.0, commit `90de003a1e848a227eb7ee760db0d2a635cc3aad`. Non occorre installare V9.0. I nomi tecnici `*-v90` dell’interfaccia e del file dati sono conservati per compatibilità: `methodVersion` deve essere `9.1.0`.

## Installazione e controlli automatici

Servono Python 3, Git e Node.js 22 o successivo. Il runtime React/jsdom dei test usa le versioni del lockfile della repository.

Caricare lo ZIP nella cartella della repository, quindi:

```bash
unzip -o NutriTrace_Indice_AE_V9_1.zip
python3 NutriTrace_Indice_AE_V9_1/install.py --check
python3 NutriTrace_Indice_AE_V9_1/install.py --stage
```

Il controllo iniziale verifica il commit di base e i file attesi. L’installazione crea un backup, aggiorna solo il manifest, rigenera e confronta tutte le classificazioni, verifica confronto V9.0/V9.1 e controllo matematico interno, quindi esegue i test Node e cinque suite React/DOM con il database reale. Se un gate fallisce, l’installer ripristina i file sostituiti. Non usare `reset --hard` per aggirare una base diversa o cancellare proprie modifiche.

Lo staging è limitato ai file della patch. Non viene eseguito alcun commit o push. Dopo l’esito positivo:

```bash
git diff --cached --stat
git commit -m "feat: improve separate NutriTrace A-E classification index (V9.1.0)"
git push origin fix/coach-v86-pantry-achievements
```

Per ripetere i gate sul codice installato:

```bash
python3 NutriTrace_Indice_AE_V9_1/test.py
```

Gli eventuali messaggi `Vision invalid response` dei test del Coach appartengono a risposte simulate usate per verificare gli errori: conta il riepilogo delle suite. Nessuno di questi test invia richieste ai provider AI.

## Verifica manuale dopo il normale aggiornamento dell’app

Non cancellare i dati del sito per aggiornare la PWA. Eseguire prove di salvataggio in ambiente Demo o con una copia dei propri dati.

| Prova | Operazione | Esito atteso |
|---|---|---|
| Versione e identità | Aprire una scheda Master con indice derivato e la sezione **Info · Indice NutriTrace A–E** | Origine **archivio derivato V9.1.0**; nome Indice NutriTrace A–E, nota che non è Nutri-Score ufficiale; **Stima** dove pertinente. |
| Aceto | Cercare il record **Vinegar, cider**, ID Master **9**, oppure **Vinegar, distilled (white)**, ID **10** | Lettera **A, Stima**. Le proteine originali restano quelle della fonte, anche quando mancanti; nessuna nuova proteina zero viene salvata. |
| Ricotta | Confrontare **Cheese, ricotta, with whole milk**, ID **37**, con **with partly skimmed milk**, ID **38** | Categoria formaggi; lettere rispettivamente **C** e **B**, entrambe stimate; non diventano latte da bere. |
| Panna e ingredienti | Aprire **Cream, whipping, 32% M.F.**, ID **116**; poi un porridge con latte | La panna conserva proteine e saturi della fonte. Il porridge è un alimento generale e non prende la categoria bevande dal latte citato. |
| Diluizione | Aprire **Fruit juice, diluted (60% juice, 40% water)**, ID **6100** | Sezione assunzioni: quota FVL **60%**, non 100%; la quota è ricavata dalla descrizione e dichiarata come tale. L’eventuale N/D deve mostrare gli altri input irrisolti. |
| Fonti combinate | In Info aprire le assunzioni di un record con inferenze di massa/energia | Sono visibili intervalli, motivi e link alle fonti. Una dichiarazione originaria N/D o traccia resta non quantificata. |
| Coerenza fra viste | Importare in Demo una scheda classificata, aggiungerne 100 g al diario e aprire Analisi | Scheda, archivio e diario mostrano la stessa lettera. Le calorie e gli altri nutrienti salvati mantengono i valori originali. |
| Esclusione stime | In Analisi disattivare e riattivare **Includi dati stimati** | Cambiano conteggi e copertura; la lettera della scheda resta visibile come stima. Riattivando si ripristinano i conteggi. |
| Modifica manuale | Aprire la modifica di un alimento importato, cambiare un nutriente e poi annullare | Il risultato modificato non mantiene la provenienza congelata dell’archivio derivato; Annulla conserva i dati salvati. |
| Mancanti e fuori perimetro | Aprire un piatto complesso senza ricetta o un prodotto infantile/integratore riconosciuto | N/D con il motivo, senza lettera di riempimento. Non tutti gli alimenti devono ricevere una lettera. |

Le descrizioni e gli ID distinguono record simili di fonti differenti; non basta cercare un nome generico e assumere che ogni variante debba avere la stessa lettera.

## Verifiche tecniche mirate

```bash
node scripts/build-nutritrace-index-v90.js --verify
node scripts/audit-index-v91.js --verify
node scripts/validate-inference-v91.js --verify
```

Esito del bundle consegnato: **38.230 ID**, **21.760 lettere**, fingerprint Master `b5369e5a163ed4d60f9bd6d86b02e917dba6cc5ae78a85d8ce65122c80f906a2`.

Il controllo matematico contiene intenzionalmente quattro mancati contenimenti reali documentati. Il suo `--verify` verifica la riproducibilità dell’intero rapporto, compresi questi limiti; non equivale a dichiarare il modello nutrizionale infallibile.

## Limiti del collaudo

React/jsdom verifica il comportamento dell’applicazione e tutti i 38.230 import, non il disegno effettivo sul dispositivo né il ciclo nativo del service worker. I controlli matematici e le regressioni software non certificano l’accuratezza clinica delle lettere, tutte le possibili descrizioni alimentari o i provider live del Coach. Il lavoro sul Coach resta aperto e separato da questo rilascio.
