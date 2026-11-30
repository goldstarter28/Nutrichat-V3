# Indice NutriTrace A–E: revisione della tassonomia V9.1

La tassonomia viene applicata alla copia di lavoro dell’indice derivato. Non assegna direttamente una lettera, non modifica il Master e non trasforma le stime in dati ufficiali. L’indice NutriTrace A–E rimane distinto dal marchio e dalla certificazione Nutri-Score. Le categorie sono inferite dalla descrizione e dal gruppo della fonte: la proprietà `categoryEstimated` conserva questa distinzione.

## Metodo e fonti primarie

La fonte dell’algoritmo è la [FAQ di Santé publique France, versione 17 marzo 2025](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/FAQ-updatedAlgo-V11.pdf), in particolare le sezioni sulle categorie e l’appendice FVL. La versione aggiornata distingue i piatti completi dagli ingredienti: un piatto con formaggio o olio non eredita automaticamente la loro categoria. Panna da cucina/montata e panna per caffè appartengono a rami differenti. Gli oli di oliva, avocado e soia qualificano per FVL nel ramo grassi; colza e noce non ereditano la regola dell’algoritmo precedente. Le farine vegetali escluse da FVL non sono equiparate al prodotto integro; le farine di frutta a guscio/semi mantengono invece il ramo specifico. Per alcuni prodotti di carne e frutta a guscio, la categoria dipende dalla percentuale dell’ingrediente.

La [FAO, Food Composition Data, capitolo 9](https://www.fao.org/4/y4705e/y4705E14.htm) distingue valori mancanti, tracce, zeri presunti e valori imputati. Questo giustifica una rappresentazione separata dell’inferenza; non autorizza a convertire ogni dato mancante in zero.

Esempi compositivi primari controllati nella tabella nazionale norvegese:

| Fonte | Riscontro usato nella revisione |
|---|---|
| [Ricotta](https://www.matvaretabellen.no/en/cheese-ricotta/) | Fibre riportate a zero; proteine e grassi presenti. Nessun macronutriente della ricotta viene azzerato in blocco. |
| [Panna montata](https://www.matvaretabellen.no/en/cream-whipped-canned/) | La fibra è indicata come zero logico/imputato; proteine e saturi sono presenti. |
| [Aceto 7%](https://www.matvaretabellen.no/en/vinegar-7/) | Grassi, saturi e fibre sono zeri presunti, mentre le proteine risultano presenti: non si assume proteina zero per qualsiasi aceto. |

Questi riscontri sostengono una regola compositiva delimitata, non il trasferimento di tutti i numeri del prodotto norvegese a un record diverso.

## Tre livelli di informazione

1. **Identità del prodotto.** Si distingue il nome principale dagli ingredienti e dai liquidi di cottura, lavaggio o conservazione. Le parole “milk”, “water” e “juice” non bastano per classificare una bevanda. Si richiede un’identità positiva di bevanda o una famiglia sorgente specifica. Esempi coperti dai test: cereali con succo, albicocche in acqua, bufalo d’acqua, proteine di soia lavate con acqua, porridge con latte e latte di cocco estratto dalla polpa.
2. **Ipotesi di ricetta.** Per alcune famiglie base senza ingredienti FVL significativi descritti viene proposta una fascia 0–40%. È un’ipotesi locale, non un limite garantito dalla letteratura. Il valore puntuale è `null`: non si inventano 0%, 20% o un’altra percentuale. Tutta la fascia produce gli stessi punti FVL. Nomi con frutta, legumi, verdure, ripieni o aggiunte incompatibili conservano un intervallo più ampio.
3. **Categoria ambigua.** Le categorie alternative rimangono esplicite. Una salsiccia di carni miste senza proporzioni non riceve una specie inventata; una crema aromatizzata ambigua o frutta a guscio ricoperta senza quota documentata non viene forzata nel ramo panna/frutta a guscio. Il core deve valutare i rami separatamente e può attribuire una lettera soltanto quando il risultato concorda.

## Assenze compositive delimitate

`logicalZeroFields` è un’autorizzazione a valutare un’inferenza, non una scrittura nei nutrienti. Le applicazioni V9.1 riguardano fibre nei latticini animali semplici; proteine, zuccheri e fibre negli oli semplici; proteine, grassi, saturi e fibre nello zucchero bianco semplice; grassi, saturi e fibre negli aceti ordinari riconosciuti. Fibre aggiunte, ingredienti vegetali, miscele incompatibili o descrizioni insufficienti ritirano l’autorizzazione pertinente. Non si azzerano proteine e saturi della panna.

Il core deve rifiutare l’imputazione in presenza di dati numerici incompatibili, tracce, conflitti o quarantena secondo la politica di provenienza. L’assenza logica non deriva da una massa arrotondata a 100 g né da un totale arrotondato a zero. I campi `logicalZeroReason` e `logicalZeroSource` accompagnano ogni nuova famiglia d’inferenza.

## Verifiche

La suite V9.1 include casi derivati dal confronto dell’intero Master e dal campionamento indipendente. Verifica categorie, ipotesi, negazioni, scope, assenze compositive e immutabilità dei record; non dipende da chiamate a modelli AI.

```sh
node --test tests/abcde-taxonomy-v90.test.js tests/abcde-taxonomy-v91.test.js
```

Le aspettative V9.0 relative a pane e cioccolato sono aggiornate esclusivamente per eliminare il falso valore puntuale 0% all’interno della vecchia fascia stimata 0–40%. I casi di FVL zero effettivamente dedotto dall’identità restano distinti.
