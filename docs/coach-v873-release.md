# NutriTrace Coach V8.7.3 — correzione operativa

## Base e modifiche
Patch incrementale per V8.7.2 sul branch `fix/coach-v86-pantry-achievements`. Conserva gli altri file e i dati dell'app. Il manifest verifica SHA-256 prima/dopo, backup e rollback automatico in caso di regressione.

- Audit della dispensa: risposte locali dai dati effettivi e dalle ricevute verificate, prima/dopo in grammi, senza ricostruzioni inventate; massimo 12 operazioni pertinenti nella conversazione.
- Correzione contestuale: metterla/metterlo, quantità in grammi per il riferimento di massa; non ereditare erroneamente etti/kg; chiarire se volume/entità ambigui. Nessuna scrittura senza conferma.
- Annullamento esplicito della dispensa/spesa: scheda riferita a una ricevuta reale. Restano i limiti di sicurezza dell'undo (sessione corrente, nessuna modifica intervenuta).
- Riso semplice: confronto di nome primario, nome ufficiale e stato; distinguere crudo e cotto, escludere piatti e noodles. Se più record semplici sono ambigui, chiedere conferma. Non generalizza automaticamente ogni alimento del Master.
- Spesa: acquisto con eccezione e congiunzione e/ma; residuo esplicito, idempotenza, separazione tra segnato acquistato e realmente trasferito; lettura e verifica trasferimenti locali.
- Non ripetere una chiamata AI per un errore di sola corrispondenza del DB: la reinterpretazione degli stessi span non risolve l'identità. Guard contro false proposte e false esecuzioni/undo; mantenere il testo delle ricette.
- Calcolo energetico deterministico per la formula esplicita 4/4/9 con fibre, polioli e alcol esclusi.
- Rimozione del marcatore di chiusura one-shot dalla cronologia trasmessa (non dal testo salvato); mantenere continuazione. Prompt più preciso per stime fotografiche, termogenesi, sostituzioni culinarie. Non è verifica scientifica o visiva automatica.
- Riconoscimento della domanda autonoma sui carboidrati dopo un orario; nessun allentamento di consenso o privacy. Provider, modelli e contabilità core invariati. Errori HTTP: codice solo da allowlist, senza body sensibile; snapshot limiti Groq per modello e timestamp, non quote live. Non garantisce accessibilità o disponibilità dei provider.
- Service worker e versione visibile aggiornati.

## Validazione
Eseguiti con Node 22.16.0 nel runtime isolato: 13 nuovi test dei moduli puri e 9 test client V8.7.2 (22/22); prova addizionale con i moduli reali coach-actions e app-actions, dati precaricati, storage in memoria e stub di normalizzazione planner/ricette (PASS). Sintassi controllata per tutti i JS/CJS modificati.

Sono aggiunti due test d'integrazione per la fixture del repository completo e una nuova sequenza React/DOM nella suite già usata dalla CI. Non sono stati eseguiti in questo runtime: clone Git non disponibile per risoluzione DNS di github.com. L'installer esegue obbligatoriamente l'intera suite Node del repository completo prima dello staging; CI verifica la suite React con il Master DB. Non sono stati testati provider live, Redis live, dispositivo reale o deployment. Nessun commit, push o merge eseguito dall'autore della patch.

## Prova manuale prioritaria
In Preview V8.7.3 e in una dispensa/lista di test, confermare ogni proposta: 500 g farina, 6 uova, 1 l latte, 200 g cioccolato; usare 150 g farina, 2 uova, 200 ml latte; rimuovere uova e cioccolato; impostare due etti e mezzo litro; chiedere due volte la verifica farina; metterla a 250; annullare tramite conferma; aggiungere 3 mele e togliere 50 g farina; aggiungere due banane; 500 g riso, utilizzare 100 g crudo, aggiungere 200 g cotto; lista 1 kg farina/200 g burro/1 l latte, tutto tranne burro e solo 500 g farina, chiedere cosa manca, comprare i 500 g rimanenti, verificare trasferimento. Attesi: 1150 g farina, 1545 g latte, 400 g riso crudo, 200 g riso cotto, 200 g burro ancora da acquistare. Tutte le operazioni locali non devono consumare token. Verificare che un trasferimento ripetuto non duplichi. Ripetere le domande AI e la foto originali: non riusare FINE DELLA RISPOSTA nel turno foto; delta totale coerente con somma dei modelli, senza imporre un numero fisso di token.
