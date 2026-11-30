# V9.1 — ricostruzione matematica e limiti della formula energetica

## Cosa è ricavabile

Il modulo `scripts/abcde-inference-v91.js` produce evidenze separate dai dati
originali. Una quantità mancante può ricevere un intervallo con `value: null`:
conoscere un limite non significa conoscere il valore puntuale. Questi intervalli
possono bastare a stabilizzare la lettera senza compilare il nutriente del Master.

Le conversioni fra unità, i limiti fra totale e sottofrazione e le somme di
componenti esplicitamente documentate sono distinti dalla ricostruzione tramite
energia. Gli zuccheri non vengono ricavati dai carboidrati totali mediante una
proporzione, né i saturi dai grassi mediante un rapporto convenzionale.

## Perché 4/4/9 non è una identità universale

La [FAO, Food energy, capitolo 3](https://www.fao.org/4/y5022e/y5022e04.htm)
descrive fattori generali, specifici e sistemi misti. Proteine, grassi e
carboidrati non sono sempre trattati con gli stessi coefficienti. Energia da
fibra, alcol, polioli e acidi organici può essere rilevante. Una differenza
energetica nell’aceto non dimostra la presenza di proteine mancanti.

La [distinzione FAO fra carboidrati totali e disponibili](https://www.fao.org/4/y5022e/y5022e03.htm)
è necessaria: il dato totale comprende la fibra e, quando ottenuto per
differenza, può comprendere altri componenti. Non si somma quindi una seconda
volta la fibra. Quando i carboidrati mancano, il vincolo di massa ammette anche
la definizione totale: non sottrae una seconda volta una fibra che potrebbe già
essere inclusa nel componente cercato. Il contenuto disponibile espresso in equivalenti monosaccaridici
può inoltre comprendere acqua di idrolisi: il modulo evita il limite di massa
per le fonti UK e per matrici con idratazione non confrontabile.

## Equazioni applicate alla fonte BLS4

La [documentazione ufficiale BLS4, paragrafi 5.2–5.4](https://www.openagrar.de/servlets/MCRFileNodeServlet/openagrar_derivate_00069363/BLS_4_0_Dokumentation_DE.pdf)
specifica entrambe le equazioni, calcolate separatamente:

```
kcal = 4P + 9F + 4C + 2Fib + 7Alc + 3OA − 1,6Pol
kJ   = 17P + 37F + 17C + 8Fib + 29Alc + 13OA − 7Pol
```

`C` indica carboidrati disponibili, inclusi i polioli. La sottrazione evita di
attribuire contemporaneamente ai polioli 4 kcal/g e 2,4 kcal/g. La ricostruzione
specifica è applicata solo a record e componenti originali provenienti da BLS4.
Questa regola non viene trasferita automaticamente a CNF, USDA o altre fonti.

Se alcol, acidi organici o polioli mancano, il modulo li mantiene come variabili
non negative. Propaga gli intervalli attraverso le equazioni disponibili e
restituisce un punto soltanto quando tutti gli altri componenti richiesti sono
documentati. Per eritritolo o lipidi sostitutivi particolari il modello ordinario
viene escluso. Gli zuccheri possono essere sommati come punto BLS solo quando
tutti e sei i mono/disaccaridi previsti sono presenti dalla stessa fonte.

## Controlli e assunzioni dichiarate

Le [linee guida FAO/INFOODS per il controllo dei dati](https://www.fao.org/fileadmin/templates/food_composition/documents/pdf/Guidelines_data_checking2012.pdf)
distinguono totali, frazioni e formule dei prossimati e indicano 97–103 g come
intervallo preferibile, 95–105 g come accettabile per il controllo della somma.
Il limite 105 g è usato qui come inviluppo conservativo, non come composizione
effettiva o intervallo statistico di confidenza. Acqua e cenere aiutano a
limitare la massa residua; la massa residua non viene attribuita interamente a
un nutriente.

I margini di 0,05 g per i componenti e 0,5 kcal/kJ per l’energia sono assunzioni
numeriche locali dichiarate per le formule: non sono limiti analitici certificati
da FAO. Gli intervalli riportati dai record vengono mantenuti quando disponibili.
Le 15 ricostruzioni Stage5C già presenti nel Master conservano inoltre il loro
intervallo documentato: non vengono promosse a misure esatte.

Uno zero con stato sorgente `logical_zero` è distinto da un numero 0 arrotondato.
Conflitti e quarantene non vengono aggirati. Tracce e dichiarazioni
`present_unknown` possono ricevere solo un intervallo derivato separato, mai un
valore puntuale o uno zero; lo stato originale rimane esplicito. Le frazioni di
fibra non sono sommate né imposte come limiti senza prova di identità analitica.
Anche frazioni dello stesso database possono derivare da metodi e campioni
diversi. La [guida ufficiale CNF](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-compilation-canadian-food-composition-data-users-guide.html)
descrive valori medi e analisi separate dei componenti; la sigla della banca
dati non identifica lo stesso campione analitico. I limiti da somme parziali
degli zuccheri sono pertanto ammessi soltanto con la formula BLS documentata e
componenti esclusivamente BLS. Per gli altri casi resta una diagnostica di base
non comparabile e il valore mancante non viene ricostruito da quelle frazioni.
Se le equazioni risultano
incompatibili, il modulo registra il motivo e rinuncia alla ricostruzione
energetica. Anche una somma minima dei prossimati superiore a 105 g viene segnalata
come incoerenza della fonte: le inferenze del record sono sospese, senza modificare
i nutrienti originali.

Quando la fibra già presente supera interamente l’intervallo dichiarato dei
carboidrati totali, il modulo segnala una possibile incompatibilità di base o
osservazioni e sospende le nuove inferenze del record. Il controllo usa una
relazione generale, senza eccezioni per ID. Nei test con fibra nascosta quella
contraddizione non è più osservabile: il confronto e l’eventuale errore rimangono
nel report, accompagnati dal warning originale. Un range sorgente che si
sovrappone alla previsione è riportato separatamente; non cancella un errore
rispetto al valore puntuale originale.

I coefficienti ordinari sono anche riportati nell’[allegato XIV del Regolamento UE 1169/2011](https://eur-lex.europa.eu/eli/reg/2011/1169/2025-04-01/eng).
La loro presenza nella normativa sull’etichettatura non prova che ogni record
di ogni database sia stato calcolato con gli stessi fattori.

## Controllo interno riproducibile

```sh
node --test tests/abcde-inference-v91.test.js
node scripts/validate-inference-v91.js --write
node scripts/validate-inference-v91.js --verify
```

Il validatore seleziona fino a 5.000 record mediante una stratificazione fissa
per fonte e famiglia. Nasconde una quantità alla volta rimuovendo tutti gli alias
raw, le etichette e i valori di lavoro; per l’energia nasconde entrambe le unità.
Il report `docs/index-v91-inference-validation.json` conserva campione, esclusioni
per incoerenze rilevabili prima del test, errori con ID e statistiche di contenimento
per campo, regola, famiglia e fonte. Nessuna esclusione viene decisa dopo aver
osservato l’errore di previsione.

Questo controllo verifica gli intervalli rispetto ai numeri della banca dati,
non rispetto a nuove misure di laboratorio o a lettere ufficiali. L’energia può
essere stata già calcolata dai macronutrienti. Gli errori residui e i casi senza
intervallo rimangono espliciti; il report non equivale a una promessa di accuratezza
totale. Gli hash dei dati e del metodo permettono di ripetere il confronto e il
Master viene ricontrollato per accertare che non sia stato modificato.
