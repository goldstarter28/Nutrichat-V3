# NutriTrace — registro di audit legale, privacy e sicurezza

**Aggiornamento:** 1 dicembre 2026. **Stato:** audit preliminare, non certificazione di conformità né parere legale professionale. **Perimetro:** progetto personale, gratuito, sperimentale; eventuale distribuzione futura da valutare separatamente. Snapshot tecnico esaminato: `main` di `goldstarter28/Nutrichat-V3`, commit `8b0bac2d10a7fb3eaf6d2141b90fceb8046244b8`. I rilievi derivano dall'audit del 30 novembre e dai successivi riscontri sul codice; non sono una nuova verifica integrale di ogni fonte. Documento interno: conservare in repository privata, non pubblicare dettagli di sicurezza ancora aperti.

## 1. Decisione e stato

Non è stata accertata un'incompatibilità generalizzata delle 14 banche dati; non eliminare fonti o rigenerare il Master senza evidenza. La compatibilità integrale delle fusioni non è dimostrata. L'uso personale non annulla obblighi di licenza, contratti cloud o responsabilità. La gratuità non esclude la redistribuzione quando dati e app sono pubblicamente scaricabili. L'accesso privato riduce esposizione a terzi, non sana retroattivamente la distribuzione precedente né impedisce l'uso di copie già scaricate.

Stati: **presente** = riscontrato in codice/documentazione; **aperto** = verifica o correzione non conclusa; **rinviato** = da chiudere prima della relativa distribuzione. Stato aggiornato nella sezione 10: modifiche locali riferite dal proprietario, non ancora collaudate integralmente né distribuite.

## 2. Priorità per l'uso personale

- [ ] P0 — Vercel Authentication su All Deployments, senza eccezioni o link pubblici non necessari. Verificare produzione, preview, domini alternativi e API da sessione non autenticata. Provare PWA, sessioni e offline senza cancellare i dati locali. [Annuncio Vercel 9 settembre 2026](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan): produzione inclusa gratuitamente anche Hobby; alcune guide precedenti non aggiornate.
- [ ] P0 — repository privata, verificare accessi e integrazione Vercel; rivedere eventuali copie pubbliche pregresse. Verificare che report interni e sorgenti non siano serviti come asset statici: la repository privata da sola non rende privato un deployment pubblico.
- [ ] P0 — evitare invio di dati sanitari personali ai servizi cloud finché compatibilità contrattuale e routing non siano verificati; usare funzioni locali e richieste generiche prive di dati personali. Non disabilitare indiscriminatamente funzioni locali.
- [ ] P1 — aggiornare SheetJS CE 0.18.5, vulnerabile (CVE-2023-30533, CVE-2024-22363), alla versione ufficiale corretta verificata al momento della patch; aggiornare cache SW, test import e limiti dimensioni file. Non usare indiscriminatamente pacchetti npm obsoleti.
- [ ] P1 — applicare consenso lato server uniformemente a tutti i percorsi AI; separare telemetria da inferenza; rendere l'instradamento generico esterno fail-closed e non affidato solo a regex/flag client; testare con dati sintetici e rete simulata. Nessuna evidenza di incidente reale accertato.
- [ ] P1 — verificare contratti effettivi hosting e provider, retention, regioni, configurazioni e finalità; non esporre chiavi o credenziali nel report.
- [ ] P2 — completare solo link e attribuzioni obbligatorie nella pagina Dati esistente; nessun redesign.
- [ ] P2 — inventario dipendenze/notice, integrità degli script, CSP e header compatibili, test PWA; conservare backup.
- [ ] Prima di riaprire al pubblico — chiudere i rilievi di licenza, privacy, minori, scopo previsto, sicurezza, AI Act e responsabilità descritti di seguito.

## 3. Master DB: evidenza tecnica e limiti

`data/master/manifest.json`: schema `nutritrace-master-runtime-v2.3.1-stage5c`; 38.230 alimenti, 1.687.159 valori numerici, 1.237 alimenti multifonte, 105 nutrienti, 64 chunk, base per 100 g di parte edibile. Le 14 fonti, versioni, URL e classi sintetiche di licenza sono nel manifest. Il runtime conserva valori di consenso, codici fonte, affidabilità e range quando disponibili; non equivale a un archivio completo delle singole osservazioni originali. `MASTER-DB-SOURCES.md` contiene regole storiche e conteggi di una build precedente (38.072), da distinguere dal manifest attuale. La documentazione dichiara che il lineage completo è nel Master POST-AUDIT; il relativo SQLite e gli input storici non sono stati recuperati. Il connettore GitHub ha troncato i chunk da circa 2 MB; confronto integrale con gli originali non effettuato. Non presentare la ricostruzione storica come verifica forense.

Stage 5C: `data/master/STAGE5C_ENERGY_BALANCE_REPORT.md` documenta 15 ricostruzioni accettate su 1.805 candidati, fibra obbligatoria, budget di incertezza, marcatura come calcolate, nessuna sovrascrittura dichiarata di valori validi. `STAGE5C_ENERGY_BALANCE_ACCEPTED.csv` e report JSON costituiscono traccia. Le verifiche precedenti avevano rilevato 4.345 celle multifonte con riferimento CA e 5.634 con riferimento NL: non sono conteggi di violazioni né gruppi necessariamente disgiunti.

Argomentazioni favorevoli: normalizzazione per unità/base, conservazione della provenienza, distinzione tra dato mancante e zero, consenso presentato come NutriTrace, esclusione delle stime AI dal Master, indice A–E separato. Un valore nuovo derivato da osservazioni indipendenti, esplicitamente attribuito a NutriTrace, è distinguibile dalla falsificazione del valore originale. Tuttavia, ciò non dimostra che una licenza restrittiva autorizzi estrazione o elaborazione massiva; il fatto che un dato sia fattuale non elimina i diritti sulla banca dati nel suo complesso. Riferimento: [direttiva 96/9/CE](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:31996L0009). La separazione dei file o la gratuità non sono esenzioni automatiche.

## 4. Matrice delle 14 fonti

Le condizioni sintetizzate provengono dall'audit precedente; conservare copia della licenza applicabile al preciso snapshot e del relativo hash quando disponibile. Le fonti CC BY richiedono credito, riferimento alla licenza e indicazione delle modifiche, non necessariamente una lunga spiegazione nell'interfaccia.

| Fonte/versione | Condizioni e valutazione | Riferimento |
|---|---|---|
| Canada CNF 2015 | Uso commerciale e non commerciale consentito; restrizione alla modifica dei valori originali, conversioni di porzione ammesse. Consenso derivato separato plausibile ma non esplicitamente autorizzato; chiarimento prioritario. | [Guida Health Canada](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-compilation-canadian-food-composition-data-users-guide.html) |
| Svizzera 7.1 | Integrazione software nutrizionale consentita con attribuzione; verificare rapporto tra condizioni specifiche e generali, trasformazione e bulk. | [Informazioni](https://www.naehrwertdaten.ch/en/informations/) |
| Germania BLS 4.0 | CC BY 4.0, elaborazione e redistribuzione ammesse con condizioni; non confondere con vecchie versioni. | [Download](https://blsdb.de/download) |
| Danimarca Frida 6.1 | Dataset CC BY 4.0, documenti accessori possono avere condizioni diverse. | [DTU](https://data.dtu.dk/articles/dataset/The_Danish_Food_Composition_Database_version_6_1/32312844) |
| Estonia NutriData 2026-08-05 | EULA comprende banca dati e attribuzione NIHD; verificare eventuali condizioni aggiuntive per sviluppatori e trasformazioni/redistribuzione. Nessun divieto commerciale generale accertato. | [EULA](https://tka.nutridata.ee/en/eula) |
| Finlandia Fineli release 20 | CC BY 4.0; verificare snapshot preciso e attribuzione THL. | [Open data](https://fineli.fi/fineli/en/avoin-data) |
| Francia CIQUAL 2025 | Licence Ouverte, riuso con attribuzione, evitare alterazione del significato e falsa approvazione; verificare snapshot. | [Note legali](https://ciqual.anses.fr/cms/fr/mentions-legales) |
| Italia CREA 2019 | Riuso commerciale/scientifico/didattico con citazione; verificare portata delle trasformazioni e redistribuzione massiva. | [CREA](https://alimentinutrizione.it/sezioni/tabelle-nutrizionali) |
| Paesi Bassi NEVO 2025 v9.0 | Originali invariati, aggiunte distinguibili; attribuzione prescritta negli output; niente addebito agli utenti per dati NEVO. Non equivale necessariamente a divieto di software commerciale. | [Condizioni RIVM](https://www.rivm.nl/sites/default/files/2025-11/Conditions-of-use-NEVO-online-2025-dataset.pdf) |
| Norvegia 2026 | CC BY 4.0 nelle condizioni correnti, revisione ottobre 2026 successiva all'acquisizione: verificare condizioni di agosto. | [Copyright](https://mattilsynet.no/mat-og-drikke/matvaretabellen/opphavsrett) |
| Portogallo PortFIR 7.1 | Nel foglio ufficiale esaminato è richiesta attribuzione visibile INSA; non è stata trovata autorizzazione generale inequivoca per ogni trasformazione. | [Dataset](https://portfir.insa.min-saude.pt/wp-content/uploads/2025/11/insa_tca.xlsx) |
| Svezia 2026-07-01 | API CC BY 4.0; altre modalità prevedono valori invariati. Identificare canale di acquisizione, non assumere licenza più favorevole. | [API](https://www.livsmedelsverket.se/om-oss/psidata/livsmedelsdatabasen/) · [metadati](https://soknaringsinnehall.livsmedelsverket.se/Home/FoodDetailsMeta/1034) |
| Regno Unito CoFID 2021 | OGL 3.0 con eventuali eccezioni di terzi e attribuzione. | [CoFID](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) |
| USA USDA Foundation 2026-04-30 | CC0/pubblico dominio secondo documentazione FDC; attribuzione raccomandata. | [FDC](https://fdc.nal.usda.gov/api-guide/) |

Licenze generali: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [OGL 3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Non applicare una licenza unica indiscriminata al dataset fuso. In futuro, modello free con accesso ai dati e premium per AI/funzioni aggiuntive è più facilmente distinguibile da vendita dei dati NEVO; app interamente a pagamento con dati accessibili solo previo pagamento rimane ambigua. Nessuna autorizzazione ufficiale specifica ottenuta.

Verifica rinviata: recuperare snapshot, schema SQLite, osservazioni originali e script ETL; confrontare per ID, unità, base, fattori di conversione, aggregazione, derivazione, provenienza; distinguere valori originali e nuovi calcoli. Richiedere chiarimento ai titolari per CNF/NEVO/SE se necessario prima di redistribuzione pubblica. Non rigenerare il Master senza motivazione documentata.

## 5. Altri dati e proprietà intellettuale

Open Food Facts: barcode separato dal Master, ODbL per banca dati, licenza contenuti e CC BY-SA per immagini con possibili diritti packaging. Il riuso pubblico di banca derivata può richiedere share-alike; una raccolta separata non impone automaticamente licenza al codice o al diario privato. [Guida ufficiale](https://openfoodfacts.github.io/openfoodfacts-server/api/tutorials/license-be-on-the-legal-side/). Verificare eventuale persistenza e redistribuzione massiva.

Indice A–E V9.1: archivio derivato separato, 21.760 lettere su 38.230 alimenti (56,92%); 21.474 stimate, 284 complete calcolate, 2 parziali delimitate. Non validazione ufficiale o clinica. Conservare nome distinto, metodologia, incertezza e disclaimer; evitare logo ufficiale, certificazione implicita e fallback ambigui. [Condizioni Nutri-Score marzo 2025](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/march2025CoU_EN.pdf). Documenti `docs/index-v91-energy-sources.md`, `docs/index-v91-taxonomy-sources.md` già presenti.

Ricette da URL: fatti e quantità distinti da testi creativi/fotografie; accessibilità pubblica non equivale a licenza, non aggirare restrizioni. Nome e logo: ricerca marchi e titolarità asset da completare prima di commercializzare. Repository senza licenza generale riconosciuta nell'audit precedente: pubblico non significa open source; inventariare dipendenze e notice, distinguere licenza codice e dati. PDF.js contiene LICENSE/NOTICE e licenze font; verificare tutte le altre dipendenze.

## 6. Privacy, AI e infrastruttura

Architettura locale e condivisioni selettive sono elementi favorevoli, non garanzia di isolamento. Audit precedente con rete simulata e dati sintetici ha riscontrato incoerenze nel controllo server del consenso e nell'instradamento di richieste esterne. Nessun invio reale o incidente storico dimostrato dal test. Correzione P1: gate uniforme, isolamento positivo delle richieste generiche, eliminazione delle dipendenze da soli flag client, test su tutti gli endpoint e revoca delle autorizzazioni. Non pubblicare procedure di riproduzione prima della correzione.

Vercel: DPA standard esaminato nell'audit esclude categorie particolari di dati; verificare contratto e configurazione effettivi, non presumere che upgrade Pro basti. Hobby destinato all'uso personale non commerciale; verificare eventuali condizioni di training/opt-out applicabili. Il contenuto arriva all'hosting prima dei filtri applicativi.

Groq: DPA contempla categorie particolari, ZDR disponibile secondo documentazione esaminata; verificare attivazione, contratto, retention e finalità. OpenRouter: condizioni specifiche per dati sensibili, ZDR e data_collection deny non sostituiscono accordo appropriato; verificare tutti gli endpoint. Z.ai: verificare limitazioni sanitarie, entità contrattuale, trasferimenti e DPA. Cloudflare Workers AI: verificare retention, logging, gateway e DPA. Upstash: DPA con restrizioni su salute e minori; contatori globali osservati nell'audit non contenevano prompt o dati sanitari, da mantenere così. Nessun segreto, contratto account-specific o impostazione di produzione verificato. L'unione di quote gratuite non è di per sé una violazione accertata, ma non deve eludere limiti o condizioni del singolo provider.

Riferimenti di partenza: [Vercel legal](https://vercel.com/legal), [Groq](https://groq.com/), [OpenRouter](https://openrouter.ai/), [Z.ai](https://z.ai/), [Cloudflare](https://www.cloudflare.com/), [Upstash](https://upstash.com/). Recuperare versioni contrattuali effettivamente accettate prima di dichiarare conformità. GDPR art. 2(2)(c) esenzione domestica valutabile per attività strettamente personale; non estenderla automaticamente a servizio pubblico o ai provider. [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj). Per terzi: basi art. 6 e 9, informativa, minimizzazione, consensi, revoca, diritti, conservazione, DPA, trasferimenti, valutazione DPIA e incidenti. SpeechRecognition del browser può usare servizi remoti; non dichiararlo sempre offline.

## 7. Sicurezza e responsabilità

SheetJS CE 0.18.5 caricato dall'app e usato per import file: [CVE-2023-30533](https://nvd.nist.gov/vuln/detail/CVE-2023-30533), [CVE-2024-22363](https://nvd.nist.gov/vuln/detail/CVE-2024-22363). Aggiornare anche service worker. Verificare script remoti, CSP, SRI o copie locali, header, limiti import, API, log e accessi. Controlli precedenti non costituiscono pentest o audit dell'intera cronologia/segreti. Testare senza dati personali reali.

Disclaimer già presente in `app.js`, con natura sperimentale, esclusione diagnosi/terapia, errori AI, allergie e diritti inderogabili; non riscriverlo per sola forma. Non elimina responsabilità per danni, né è una garanzia di esclusione (artt. 1229 e 2043 c.c., secondo applicabilità). Non risulta accertato danno effettivo.

## 8. Prima di un futuro rilascio pubblico/commerciale

Definire titolare, scopo previsto wellness e confini clinici, età e territori. MDR: la qualificazione dipende dallo scopo reale, non solo dal disclaimer; verificare MDCG 2019-11 rev.1 e regola 11 se dispositivo. [MDR](https://eur-lex.europa.eu/eli/reg/2017/745/oj). Professioni sanitarie e legge italiana 132/2025: verificare limiti della consulenza personalizzata e accesso AI dei minori; preferibile valutare inizialmente target adulti. AI Act: verificare obblighi di trasparenza art. 50 e calendario consolidato vigente alla pubblicazione; non classificare automaticamente wellness come alto rischio. [AI Act](https://eur-lex.europa.eu/eli/reg/2024/1689/oj). Valutare consumer law, accessibilità, CRA, NIS2 e DSA solo secondo effettivo perimetro, Apple/Google health/privacy policy se distribuzione negli store. Nessuna conformità futura garantita dal presente documento.

## 9. Registro delle decisioni

- 30 novembre–1 dicembre 2026: audit e controlli documentali; priorità ristretta all'uso personale su richiesta del proprietario. Nessuna eliminazione di fonti, nessuna riscrittura del disclaimer, nessuna modifica al Master o all'indice.
- Da compilare: data protezione Vercel, esito test non autenticato, data repository privata, commit correzioni P1, risultati test, versioni contrattuali e snapshot delle licenze. Registrare separatamente le evidenze dei rilievi chiusi e delle questioni accettate/rinviate; non segnare come risolto ciò che non è stato verificato.

## 10. Aggiornamento V9.1.1 — 1 dicembre 2026

Branch `fix/v911-security-legal`, base `8b0bac2d10a7fb3eaf6d2141b90fceb8046244b8`.

- Vercel Authentication All Deployments: attivazione e blocco del dominio principale confermati dal proprietario; preview, eccezioni, API e PWA ancora da verificare. Visibilità GitHub non confermata.
- SheetJS 0.20.3: download ufficiale di 951904 byte, licenza scaricata, copia locale, controllo sintattico e versione Node riusciti secondo terminale. Cache SW aggiornata. Test import e notice ancora da verificare.
- Coach: gate aiConsent per percorso legacy; contatori separati; allegati e semantica senza fallback esterno a Groq; chat esterna limitata a richieste genericV871 isolate e senza scope. Non è anonimizzazione garantita: testo libero, regex e flag client non costituiscono una barriera completa. Groq e hosting non sono automaticamente autorizzati per dati sanitari.
- Quattro endpoint OpenRouter: data_collection deny, zdr true, max_price prompt/output zero richiesti nel payload. Sintassi verificata dal proprietario; disponibilità reale dei modelli, costi accessori, rispetto delle condizioni e consensi degli endpoint non verificati. Non inviare dati sanitari o identificativi finché i contratti non sono chiariti.
- Master e indice A–E non modificati. Nessun confronto forense integrale nuovo.
- Link alle fonti: intervento minimale previsto nella pagina Dati, da confermare dopo installazione.
- Nessun commit, merge o deploy confermato. Suite completa e prove funzionali ancora da eseguire; non dichiarare i rilievi chiusi prima del collaudo.

Decisione: mantenere uso personale protetto; rinviare la distribuzione pubblica e la certificazione di compatibilità del merge. Conservare questo report in repository privata e impedirne l'accesso pubblico via hosting.
