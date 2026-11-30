'use strict';

/* NutriTrace A–E v9.1: build-time taxonomy, never a modification of the Master.
 * Numeric grades are deliberately NOT assigned here. A recognized source family is
 * an inference, not a manufacturer-confirmed category or ingredient percentage.
 * Rules: SPF FAQ updated algorithm v11 (17 March 2025), pp. 16–21, 30, 44–48.
 * All unknown composition stays an interval; no arbitrary FVL midpoint is imputed.
 */
const F=require('../food-quality-v73.js');
const SOURCES={
  method:'https://www.santepubliquefrance.fr/sites/default/files/rdd/document/FAQ-updatedAlgo-V11.pdf',
  milkDensity:'https://www.fao.org/4/t1265e/t1265e05.htm',
  imputation:'https://www.fao.org/4/y4705e/y4705E14.htm',
  vinegar:'https://www.matvaretabellen.no/en/vinegar-7/',
  ricotta:'https://www.matvaretabellen.no/en/cheese-ricotta/',
  cream:'https://www.matvaretabellen.no/en/cream-whipped-canned/'
};
const VERSION='nutritrace-taxonomy-9.1.0';
const CATEGORIES=new Set(['general','cheese','red-meat','fats-nuts-seeds','beverage']);
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]s\b/g,'').replace(/ø/g,'o').replace(/æ/g,'ae').replace(/ß/g,'ss').replace(/[_–—-]/g,' ').replace(/[^a-z0-9% .,;/]/g,' ').replace(/\s+/g,' ').trim();
const words=v=>norm(v).replace(/[.,;/]/g,' ').replace(/\s+/g,' ').trim();
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const exact=value=>({value,min:value,max:value,estimated:false});
const unknown=()=>({value:null,min:0,max:100,estimated:true});
const noMaterialFvl=()=>({value:null,min:0,max:40,estimated:true});
// A zero-point band is not a measured zero and has no invented central value.
const zeroPointFvl=reason=>({value:null,min:0,max:40,estimated:true,reason});
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const list=(family,values)=>values.map(([key,pattern])=>({family:family+':'+key,re:new RegExp('\\b(?:'+pattern+')\\b','i')}));

// Food identity aliases, not substitutions between foods. Distinct families stay
// distinct for downstream nutrient estimation (preparation must also match).
const identities=[
 ...list('fruit',[
 ['apple','apples?|mele?|maca|macas|applemos|applen'],['pear','pears?|pere?|pera|peras|paron'],
 ['banana','bananas?|banane|banan'],['orange','oranges?|aranc[iea]+|laranja|apelsin'],
 ['mandarin','mandarins?|clementines?|tangerines?|mandarin[io]|clementina|tangerina'],
 ['lemon','lemons?|limoni?|limao|citron'],['lime','limes?'],['grapefruit','grapefruits?|pompelmo|toranja|grapefrukt'],
 ['strawberry','strawberr(?:y|ies)|fragole?|morango|jordgubbar'],['blueberry','blueberr(?:y|ies)|bilberr(?:y|ies)|mirtilli?|mirtilo|blabar'],
 ['raspberry','raspberr(?:y|ies)|lamponi?|framboesa|hallon'],['blackberry','blackberr(?:y|ies)|more|amora|bjornbar'],
 ['currant','currants?|ribes|groselha|vinbar'],['cranberry','cranberr(?:y|ies)|tranbar'],['lingonberry','lingonberr(?:y|ies)|cowberr(?:y|ies)|lingon'],
 ['grape','grapes?|uva|uvas|vindruvor'],['raisin','raisins?|sultanas?|uvetta|passas?|russin'],
 ['peach','peaches|peach|pesche?|pessego|persika'],['nectarine','nectarines?|nettarina|nektarin'],
 ['apricot','apricots?|albicocch[ae]|alperce|aprikos'],['plum','plums?|prunes?|prugne?|ameixa|plommon'],
 ['cherry','cherr(?:y|ies)|ciliegi[ae]|cereja|korsbar'],['kiwi','kiwifruit|kiwis?'],
 ['mango','mangos?|mangoes|manga'],['pineapple','pineapples?|ananas|abacaxi'],
 ['melon','melons?|melone|melao'],['watermelon','watermelons?|anguria|melancia|vattenmelon'],
 ['avocado','avocados?|abacate'],['olive','olives?|oliva|azeitona|oliver'],
 ['fig','figs?|fich[io]|figo|fikon'],['date','dates?|datteri|tamara|dadlar'],
 ['pomegranate','pomegranates?|melograno|roma|granatapple'],['papaya','papayas?|papaia|mamao'],
 ['guava','guavas?|goiaba'],['passionfruit','passion ?fruits?|maracuja'],['persimmon','persimmons?|cachi|diospiro'],
 ['lychee','lychees?|litchi'],['rhubarb','rhubarb|rabarbaro|ruibarbo|rabarber'],['plantain','plantains?'],
 ['gooseberry','gooseberr(?:y|ies)|uva spina|krusbar'],['cloudberry','cloudberr(?:y|ies)|hjortron'],
 ['loganberry','loganberr(?:y|ies)'],['boysenberry','boysenberr(?:y|ies)'],['sloe','sloes?'],['rosehip','rose ?hips?|nypon'],
 ['acerola','acerola'],['sea-buckthorn','sea buckthorn|havtorn'],['rowanberry','rowanberr(?:y|ies)'],['loquat','loquats?|nespole?|medlars?'],
 ['mangosteen','mangosteen'],['rambutan','rambutan'],['blackcurrant','blackcurrants?|svarta vinbar'],['redcurrant','redcurrants?|roda vinbar'],
 ['starfruit','star ?fruits?|carambola'],['cherimoya','cherimoya|cherimolia'],['jackfruit','jackfruit|jaca'],
 ['mulberry','mulberr(?:y|ies)'],['sapodilla','sapodilla'],['soursop','soursop|graviola'],['tamarind','tamarind|tamarindo'],
 ['pomelo','pomelo|pummelo'],['elderberry','elderberr(?:y|ies)|fladerbar'],['chokeberry','chokeberr(?:y|ies)|aronia'],
 ['dragonfruit','dragon ?fruits?|pitaya'],['greengage','greengages?'],['naranjilla','naranjilla'],['star-apple','star apple|milkfruit|milk fruit|milktruit']
 ]),
 ...list('vegetable',[
 ['tomato','tomatoes|tomato|pomodor[io]|tomate|tomat'],['carrot','carrots?|carot[ae]|cenoura|morot'],
 ['broccoli','broccoli|broccolo|brocolos'],['cauliflower','cauliflowers?|cavolfiore|couve flor|blomkal'],
 ['cabbage','cabbages?|cavolo|couve|repolho|vitkal|rodkal|gronkal|savoykal|kale'],
 ['brussels-sprout','brussels? sprouts?|cavoletti|brysselkal'],['spinach','spinach|spinaci|espinafre|spenat'],
 ['courgette','courgettes?|zucchinis?|zucchine?|abobrinha'],['aubergine','aubergines?|eggplants?|melanzane?|beringela'],
 ['pepper','(?:sweet|bell|red|green|yellow) peppers?|peperoni?|pimento|paprika'],
 ['cucumber','cucumbers?|cetrioli?|pepino|gurka'],['onion','onions?|cipolle?|cebola|lok'],
 ['garlic','garlic|aglio|alho|vitlok'],['leek','leeks?|porri?|alho frances|purjolok'],
 ['lettuce','lettuce|lattuga|alface|sallat'],['endive','endives?|cicoria|chicory|escarola|endiv'],
 ['fennel','fennel|finocchio|funcho|fankal'],['celery','celery|sedano|aipo|selleri|celeriac|rotselleri'],
 ['turnip','turnips?|rape|nabo|rova'],['swede','swedes?|rutabagas?|rotabag[ae]|kalrot'],
 ['beetroot','beetroots?|beets?|barbabietol[ae]|beterraba|rodbetor'],['radish','radish(?:es)?|ravanell[io]|rabanete|radis[ao]r'],
 ['parsnip','parsnips?|pastinaca|palsternacka'],['asparagus','asparagus|asparagi|espargo|sparris'],
 ['artichoke','artichokes?|carciof[io]|alcachofra|kronartskocka'],['pumpkin','pumpkins?|squash|zucca|abobora'],
 ['mushroom','mushrooms?|funghi|cogumelo|svamp|champignon|kantarell|boletus'],
 ['seaweed','seaweeds?|algae|alga|nori|wakame|kelp'],['sweetcorn','sweet ?corn|maize sweet|corn sweet|milho doce|sockermajs'],
 ['alfalfa','alfalfa|lucerne|luzerna'],['okra','okra|quiabo'],['watercress','watercress|agri[aã]o|crescione'],
 ['bamboo','bamboo|bambu'],['chard','chard|biet[ae]|acelga|mangold'],['chilli','chilli|chili|peperoncino|malagueta'],
 ['parsley','parsley|prezzemolo|salsa fresca|persilja'],['chive','chives?|erba cipollina|graslok'],
 ['nettle','nettle|ortica|nassla'],['dandelion','dandelion|dente di leone'],['sorrel','sorrel|azeda'],
 ['cress','garden cress|krasse'],['gherkin','gherkin|cornichon'],['sauerkraut','sauerkraut|crauti|surkal'],
 ['basil','basil|basilico|manjericao|basilika'],['oregano','oregano|origano'],['thyme','thyme|timo|tomilho|timjan'],
 ['mint','mint|menta|hortela|mynta'],['rosemary','rosemary|rosmarino|alecrim|rosmarin'],['sage','sage|salvia'],
 ['coriander','coriander|cilantro|coriandolo|coentros|koriander'],['dill','dill|aneto'],
 ['chayote','chayote|chuchu'],['palm-heart','palm heart|hearts? of palm|palmito'],
 ['horseradish','horseradish|rafano|pepparrot'],['truffle','truffles?|tartuf[io]'],['morel','morels?|morchella'],
 ['pak-choi','pak ?choi|bok ?choy'],['water-spinach','swamp cabbage|water convolvulus|water spinach|kangkong']
 ]),
 ...list('legume',[
 ['chickpea','chickpeas?|garbanzo|ceci|grao de bico|kikartor'],['lentil','lentils?|lenticchi[ae]|lentilha|linser'],
 ['soybean','soy ?beans?|soya beans?|soia|soja(?:bo[nr]or)?'],['pea','peas?|piselli?|ervilha|artor'],
 ['bean','beans?|fagiol[io]|feijao|feijoes|bonor|fava|broad bean|lupin[io]?']
 ]),
 ...list('tuber',[
 ['sweet-potato','sweet potatoes|sweet potato|patat[ae] dolc[ei]|batata doce|sotpotatis'],
 ['potato','potatoes?|potato|patat[ae]|batata|potatis'],['cassava','cassava|manioc|mandioca|tapioca'],
 ['yam','yams?|inhame'],['taro','taro|cocoyam'],['jerusalem-artichoke','jerusalem artichoke|topinambur|jordartskocka']
 ]),
 ...list('cereal',[
 ['rice','rice|riso|arroz|ris'],['oat','oats?|avena|aveia|havre'],['barley','barley|orzo|cevada|korn'],
 ['wheat','wheat|frumento|grano|trigo|vete|bulgur|couscous|semolina|semola'],['rye','rye|segale|centeio|rag'],
 ['maize','maize|corn|mais|milho|majs'],['buckwheat','buckwheat|grano saraceno|trigo sarraceno|bovete'],
 ['quinoa','quinoa'],['millet','millet|miglio|milho miudo|hirs'],['spelt','spelt|farro|espelta'],
 ['amaranth','amaranth|amaranto'],['sorghum','sorghum|sorgo'],['triticale','triticale']
 ]),
 ...list('meat',[
 ['beef','beef|bovine|bovino|manzo|bue|vaca|vitelao|notkott|oxkott'],['veal','veal|vitello|vitela|kalv'],
 ['pork','pork|pig|swine|maiale|suino|porco|flask|griskott'],['lamb','lamb|mutton|sheep|agnello|montone|borrego|carneiro|lamm'],
 ['goat','goat|capra|cabrito'],['horse','horse|equine|cavallo|cavalo|hast'],['buffalo','water buffalo|buffalo|bufalo'],
 ['venison','venison|deer|cervo|veado|renkott|ren|hjort'],['elk','elk|moose|alg'],
 ['bison','bison|bisonte'],['ostrich','ostrich|struzzo|avestruz|struts'],['boar','wild boar|cinghiale|javali|vildsvin'],
 ['kangaroo','kangaroo|canguro'],['antelope','antelope'],['bear','bear|urso'],['beaver','beaver'],
 ['caribou','caribou|reindeer'],['muskrat','muskrat'],['raccoon','raccoon'],['opossum','opossum'],['squirrel','squirrel'],
 ['seal','seal'],['walrus','walrus'],['whale','whale|beluga|narwhal']
 ]),
 ...list('poultry',[
 ['chicken','chicken|broiler|pollo|galinha|frango|kyckling'],['turkey','turkey|tacchino|peru|kalkon'],
 ['duck','duck|anatra|pato|anka'],['goose','goose|geese|oca|ganso|gas'],
 ['rabbit','rabbit|hare|coniglio|lepre|coelho|lebre|kanin'],['quail','quail|quaglia|codorniz|vaktel'],
 ['fowl','boiling ?fowl|guinea ?fowl|hen|hens'],
 ['pheasant','pheasant|fagiano|faisao|fasan'],['pigeon','pigeon|piccione|pombo|duva'],['partridge','partridge|pernice|perdiz']
 ]),
 ...list('fish',[
 ['salmon','salmon|salmone|salmao|lax'],['cod','cod|merluzzo|bacalhau|torsk'],['haddock','haddock|kolja'],
 ['herring','herring|aringa|arenque|sill|stromming'],['mackerel','mackerel|sgombro|cavala|makrill'],
 ['sardine','sardines?|sardina|sardinha'],['anchovy','anchovies|anchovy|acciug[ah]e?|alici|ansjovis'],
 ['tuna','tuna|tonno|atum|tonfisk'],['trout','trout|trota|truta|oring|regnbagslax'],
 ['halibut','halibut|halleflundra'],['carp','carp|carpa|karp'],['perch','perch|persico|abborre'],
 ['bream','bream|orata|dorada|dourada|braxen'],['bass','bass|branzino|robalo'],
 ['plaice','plaice|rattspatta'],['sole','sole|sogliola|linguado'],['turbot','turbot|rombo|piggvar'],
 ['hake','hake|nasello|pescada'],['pollock','pollock|saithe|sej'],['sprat','sprat|skarpsill'],
 ['eel','eel|anguilla|enguia'],['shark','shark|tubarao|haj|dogfish'],['swordfish','swordfish|pesce spada|espadarte'],
 ['catfish','catfish|wolffish'],['tench','tench|tinca'],['mullet','mullet|triglia|cefalo'],['sheepshead','sheepshead'],
 ['smelt','smelt'],['anglerfish','anglerfish|monkfish'],['goatfish','goatfish'],['garfish','garfish'],['witch','witch'],
 ['vendace','vendace'],['coalfish','coalfish'],['whitefish','whitefish(?:es)?'],
 ['pike','pike|gadda'],['ling','ling|lange'],['burbot','burbot'],['tilapia','tilapia'],['sturgeon','sturgeon|stor'],
 ['whiting','whiting|vitling'],['hoki','hoki'],['bonito','bonito'],['cusk','cusk'],['flounder','flounder'],
 ['albacore','albacore'],['skate','skate|rocka']
 ]),
 ...list('seafood',[
 ['shrimp','shrimps?|prawns?|gamber[io]|camarao|rakor'],['crab','crabs?|granchio|caranguejo|krabba'],
 ['lobster','lobster|aragosta|lagosta|hummer'],['mussel','mussels?|cozze?|mexilhao|musslor'],
 ['oyster','oysters?|ostriche?|ostra|ostron'],['clam','clams?|vongole?|ameijoa'],
 ['scallop','scallops?|capesante?|vieira'],['squid','squid|calamar[io]|lula|blackfisk'],['octopus','octopus|polpo|polvo'],
 ['cuttlefish','cuttlefish|seppi[ae]|choco'],['crayfish','crayfish|crawfish'],['snail','snails?|escargot|lumache?|caracol']
 ]),
 ...list('nut',[
 ['almond','almonds?|mandorl[ae]|amendoa|mandel'],['hazelnut','hazelnuts?|nocciole?|avela|hasselnot(?:ter)?'],
 ['walnut','walnuts?|noci|noz|valnot(?:ter)?'],['pecan','pecans?|peca'],['macadamia','macadamia(?:notter)?'],
 ['brazil','brazil nuts?|noce del brasile|castanha do brasil|paranot'],['cashew','cashews?|anacard[io]|caju|cashewnot'],
 ['pistachio','pistachios?|pistacchi?|pistacio'],['peanut','peanuts?|groundnuts?|arachidi|amendoim|jordnot(?:ter)?'],
 ['pine','pine nuts?|pinoli|pinhao|pinjenot'],['coconut','coconuts?|cocco|coco|kokos']
 ]),
 ...list('seed',[
 ['sesame','sesame|sesamo|sesam|tahini'],['flax','flax|linseed|lino|linhaca|linfro'],
 ['sunflower','sunflower|girasole|girassol|solros'],['pumpkin','pumpkin seeds?|semi di zucca|semente de abobora'],
 ['chia','chia'],['hemp','hemp|canapa|canhamo'],['poppy','poppy|papavero|papoila|vallmo'],['mustard','mustard seed|senapsfro']
 ])
];
const CHEESES=[['parmesan','parmesan|parmigiano|grana padano'],['mozzarella','mozzarella'],['ricotta','ricotta'],['cheddar','cheddar'],['gouda','gouda'],['feta','feta'],['emmental','emmental|emmentaler'],['brie','brie'],['camembert','camembert'],['gorgonzola','gorgonzola'],['roquefort','roquefort'],['pecorino','pecorino'],['cottage','cottage cheese|keso'],['cream','cream cheese|creme cheese'],['goat','goat cheese|chevre'],['halloumi','halloumi']].map(([key,re])=>({family:'cheese:'+key,re:new RegExp('\\b(?:'+re+')\\b')}));
const OILS=[['olive','olive|oliva|azeite|olivolja'],['avocado','avocado|abacate'],['soybean','soybean|soya|soy|soia|soja'],['sunflower','sunflower|girasole|girassol|solros'],['rapeseed','rapeseed|canola|colza|raps'],['walnut','walnut|noci|noz|valnot'],['maize','corn|maize|mais|milho|majs'],['peanut','peanut|arachidi|amendoim|jordnot'],['coconut','coconut|cocco|coco|kokos'],['palm','palm|palma'],['sesame','sesame|sesamo|sesam'],['flax','flax|linseed|lino|linhaca|linfro'],['grapeseed','grapeseed|grape seed|vinaccioli|grainha']];

const CODE_FAMILIES={
  BABFRUB:'excluded',BABVEGE:'excluded',BABMEATD:'excluded',BABFISHD:'excluded',INFMILK:'excluded',MEALREP:'excluded',DRSPORT:'excluded',SPORTFOO:'excluded',SPECSUPP:'excluded',
  BUTTER:'fat',BUTTEHIG:'fat',BUTTELOW:'fat',FATCOOK:'fat',FATANIM:'fat',VEGFATHI:'fat',VEGFATLO:'fat',OIL:'oil',CREAM:'cream',SOUCREAM:'cream',
  CHEESUNC:'cheese',CHEESCUR:'cheese',CHEESPRO:'cheese',CURD:'quark',YOGHURT:'yogurt',MILKCURL:'yogurt',
  MILKHF:'milk',MILKLF:'milk',MILKFF:'milk',SMILK:'milk',
  BEER:'alcohol',WINE:'alcohol',SPIRIT:'alcohol',ALCOTH:'alcohol',CIDER:'alcohol',
  DRINKSO:'beverage',DRINKART:'beverage',DRINKOTH:'beverage',DRWATER:'water',COFFEE:'coffee',TEA:'tea',FRUBJUIC:'juice',VEGJUICE:'juice',DRJUICE:'juice',
  VEGFRESH:'vegetable',VEGCANN:'vegetable',MUSHRDI:'vegetable',FRUFRESH:'fruit',FRUBSAL:'fruit',BERFRESH:'fruit',LEGUMES:'legume',
  FLOUR:'cereal',RICEADD:'cereal',PASTAADD:'cereal',POTACOOK:'tuber',POTAFRIE:'tuber',LEGUPROD:'plant-protein',
  MSTEAK:'meat',MEATPROD:'meat',MEATCUTS:'meat',SAUSAGE:'meat',SAUSCUTS:'meat',OFFALDI:'meat',POULTRY:'poultry',FISH:'fish',FISHPROD:'fish',SEAFOOD:'fish',EGGS:'egg',
  SUGADD:'general',SWEET:'general',CHOCOL:'general',INGRMISC:'general',SPICES:'general',SNACKVEG:'general',SNACKSAV:'general',BISCUSWE:'general',BISCUSAV:'general',CERBAR:'general',
  SALADDRE:'dish',SAVSAUCE:'dish',SPISAUCE:'dish',PORR:'dish',BRRYE:'dish',BRMIX:'dish',BAKSALT:'dish',BAKSWEET:'dish',SANDWICH:'dish',BRWHITE:'dish',BUN:'dish',PANCAKE:'dish',MILKSAUC:'dish',EGGMIX:'dish',CERBRKF:'dish',MILKPUDD:'dish',FRUBDISH:'dish',POTADISH:'dish',VEGSOUP:'dish',SALADMIX:'dish',VEGPOT:'dish',VEGDISH:'dish',SALADVEG:'dish',FRUBSOUP:'dish',VEGSAUC:'dish',SALADMAY:'dish',MEATDISH:'dish',LEGUSAUC:'dish',LEGUDISH:'dish',LEGUSOUP:'dish',MEATSAUC:'dish',MEATSOUP:'dish',FISHDISH:'dish',POULTSOU:'dish',POULTDIS:'dish',POULSAUC:'dish',FISHSOUP:'dish',FISHSAUC:'dish',DESSAUCE:'dish',SEAFSAUC:'dish',SEAFDISH:'dish',SEAFSOUP:'dish',PIZZA:'dish',ICECREAM:'dish'
};
// The UK catalog's short source codes denote food groups. Only the algorithm
// branch is mapped here; their examples/recipe ingredients do not establish FVL.
for(const key of ['DG','FA','DR','WC','AA','AP','AN','BP','AF','WY','AM','BR','SN','SEA','AS','AG','WCD','AI','WCN','AT','BV','SNC','SC','WCG','WE','SEC','CDE','CD','S','AD','CDH','AO','AE','A','DAP','DAR','SNA','DA','DAE','DAM','AC','AK','AB','WA','WAA','WAC','WAE','DI','D','DF','H'])CODE_FAMILIES[key]='general';
for(const key of ['JA','JC','JM','JR','JK','J'])CODE_FAMILIES[key]='fish';
for(const key of ['MCA','MCC','MCE','MCG','MCI','MCK','MCM','MCO','MEC','MEA'])CODE_FAMILIES[key]='poultry';
for(const key of ['MAC','MAE','MAG','MAI','MAA','MBG','MG','MI','MR','MIG'])CODE_FAMILIES[key]='meat';
for(const key of ['BTM','OA','OB','OF','OC'])CODE_FAMILIES[key]='fat';
for(const key of ['BJC','BJP','BJS'])CODE_FAMILIES[key]='cream';
for(const key of ['BL'])CODE_FAMILIES[key]='cheese';
for(const key of ['BN','BNS'])CODE_FAMILIES[key]='quark';
for(const key of ['BNH'])CODE_FAMILIES[key]='yogurt';
for(const key of ['BA','BAB','BAH','BAE','BAK','BC'])CODE_FAMILIES[key]='milk';
for(const key of ['PA','P','PAC','PCA','PE','FC','BH','PCC'])CODE_FAMILIES[key]='beverage';

function sourceFamily(raw){
 const code=String(raw||'').trim();if(CODE_FAMILIES[code])return CODE_FAMILIES[code];
 const c=words(raw);if(!c)return null;
 // Terminal groups take precedence over umbrella groups (e.g. substitutes under
 // a Portuguese heading which also mentions supplements, sauces under fats).
 if(/baby ?food|infant|imikutoid|toidulisandid|toidud erivajad|mal[t]?idsersattning|sportpreparat|sports nutrition|special nutritional use|special medical|diet replacement|meal replacement|special foods supplements/.test(c))return 'excluded';
 if(/alcoholic|alcolich|alkohool|spirits|liqueur|\bwines?\b/.test(c)&&!/(non alcoholic|nonalcoholic)/.test(c))return 'alcohol';
 if(/queijo|hard cheese|soft cheese|rennet cheese|processed cheese|whey cheese|cheese products|\bcheeses?\b|formaggi/.test(c)&&!/(alternative|substitut|dishes|gratins|curds|quark)/.test(c))return 'cheese';
 if(/quark/.test(c))return 'quark';
 if(/mayonnaise|salad dressing|molho de salada|salad spreads/.test(c))return 'dish';
 if(/fats and oils cream|nata e produtos de nata/.test(c))return 'cream';
  if(/margarine|animal fats|^fats and oils$|fats and oils fats|gorduras.*margarina|fat spread|fett olja|oli e grassi|oleos e gorduras/.test(c))return 'fat';
 if(/fats and oils oils|vegetable oils/.test(c))return 'oil';
 if(/nuts and seeds|nut and seed products|high fat seeds|oleaginous fruit|noten|notter fron|frutta secca|nuts$|sementes oleaginosas$|frutos de casca rija$/.test(c))return 'nut';
 if(/drinking water|mineral water|beverages water/.test(c))return 'water';
 if(/fruit juices?|vegetable juices?|berry juices|juice and smoothies|sumos de frutos|sumos de horticolas|nectares de frutos/.test(c)&&!/^fruits and fruit juices$/.test(c))return 'juice';
 if(/plant based drinks|milk and yoghurt beverages|dairy beverages|plant based beverages|beverages|^dryck$|^joogid$|bebidas quentes|coffee cream/.test(c))return 'beverage';
 if(/coffee|coffee tea and cocoa|cafe cacau cha/.test(c))return 'coffee';
 if(/non alcoholic beverages tea|\btea$|tisanas$/.test(c))return 'tea';
 if(/milk and dairy products milk$|leite soro de leite e nata leite$/.test(c))return 'milk';
 if(/yogurt|yoghurt|curdled milk/.test(c))return 'yogurt';
 if(/milk|dairy|mejeri|latte e yogurt|leite e produtos lacteos/.test(c))return 'dairy';
 if(/prepared dishes|mixed dishes|pratos compostos|^ratter$|ready meals|other composite|fast foods?|restaurant foods|ricette italiane|alimenti etnici|dishes|soups|soupes|salads|salatid|supid|kastmed|pohi[o]?road|liharoad|kalaroad|road linnulihast|lisandid roogadele/.test(c))return 'dish';
 if(/poultry|duck and goose|kyckling fagel/.test(c))return 'poultry';
 if(/fish|shellfish|finfish|seafood|mollus|crustace|aquatic|fisk skaldjur|prodotti della pesca|peixes mariscos/.test(c))return 'fish';
 if(/meat|beef|pork|sheep|lamb|veal|game|cold cuts|offal|sausag|luncheon|carni|frattaglie|^kott$|^korv$|lever njure tunga|carne e produtos carneos/.test(c))return 'meat';
 if(/\beggs?\b|egg products|^uova$|ovos|^agg rom kaviar$/.test(c))return 'egg';
 if(/potatoes|starchy tubers|potatis|potato chip|potato crisps/.test(c))return 'tuber';
 if(/fruit fresh|fruit dried|frutta$|^fruits?$|fruit and berries|frukt bar|pome fruit|tropical or subtropical fruit|fruit vegetable|stone fruit|soft fruit|frozen fruits|fresh fruits|dried fruits|frutos.*fruta utilizada|frutos.*frutos secados/.test(c))return 'fruit';
 if(/fruits and fruit juices/.test(c))return 'fruit';
 if(/pulses|legumes|leguminosas.*leguminosas|^legumi$/.test(c)&&!/(vegetables|fruits|cereal|nuts)/.test(c))return 'legume';
 if(/vegetab|verdure|horticolas|gronsaker baljvaxter svamp|mushroom|herbs|^herbs$/.test(c)&&!/(soups|dishes|juice|drink)/.test(c))return 'vegetable';
 if(/cereal|grain|flour|pasta|gryn|^mjol$|bread|\bbrod\b|pastry|biscuits|cookies|cakes|dolci|sweets|sugar|confectionery|baked products|snacks|desserts|^glass$|^godis$|bullar kakor|sylt marmelad|flingor|pudrud|koogid|a[cç]ucar|cereais/.test(c))return 'general';
 if(/plant based protein|substitutes for meat|substitutos.*carne|alternativa.*carne|quorn sojaprotein/.test(c))return 'plant-protein';
 if(/spices|condiments|salt|yeast|starch|gelling|binding|baking powder|various salt|tempero|ingredientes principais|smaksattare|prodotti vari/.test(c))return 'general';
 return null;
}

const REFINED=/\b(?:flour|powder|powdered|freeze dried|freeze drying|lyophiliz|farina|farinha|polvere|pulver|mjol|candied|glace|candy|concentrated fruit juice sugars|protein isolate|isolated protein|soy proteins?|soya proteins?|popcorn|crisps?|chips)\b/;
const COMPOSITE=/\b(?:soups?|sauces?|salsa|gravy|broth|bouillon|stock|salads?|salat|sallad|soppa|molho|sopa|pizzas?|quiche|pies?|tarts?|cakes?|biscuits?|cookies?|muffins?|breads?|panino|sandwich(?:es)?|bagels?|burger buns?|crackers?|croissants?|brioches?|brownies?|casseroles?|grat[iae]ns?|souffles?|puddings?|desserts?|custard|ice cream|icecream|gelato|jam|marmalade|compote|chutney|ketchup|syrup|pancakes?|crepes?|dough|pastr(?:y|ies)|lasagn[ae]|ravioli|tortellini|croquettes?|risotto|curry|mixed dish|filled|stuffed|breaded|battered|coated|batter|confeitaria|sobremesa|gelado|bolacha|bolo|tarte|pao|kaka|tarta|sylt|glass)\b/;
const ADDED=/\b(?:with (?!skin|peel|shell|salt\b|water\b|bone|bones|edible|inedible|fat\b|rind)(?:added )?[a-z]+|and (?:vegetables?|potatoes?|rice|pasta|noodles?|fruit|beans?|peas?|carrots?)|in (?:syrup|sauce|oil|butter|brine)|sweetened|sugar added|added sugar|sugar coated|honey|oil added|added oil|con zucchero|com acucar|com azeite|com molho|med (?:socker|gradde|smor)|sotad|candied|marinated)\b/;
const NO_ADDITION=/\b(?:no added sugar|without added sugar|unsweetened|senza zuccheri aggiunti|sem acucar|utan tillsatt socker)\b/g;
const PLANT_ALT=/\b(?:plant based|vegan|meatless|vegetal|non dairy|nondairy|substitute|substituto|alternative|alternativa|imitat)\b/;
const OIL_WORD=/\b(?:oil|olio|oleo|azeite|olja|olivolja|rapsolja|solrosolja)\b/;
const FAT_WORD=/\b(?:butter|butteroil|burro|manteiga|smor|margarine|margarina|margarin|lard|strutto|tallow|suet|dripping|shortening|blubber|fat spread|blended spread|vegetable fat|animal fat|banha|ister|tal[gl])\b/;
const CREAM_WORD=/\b(?:cream|creme fraiche|creme fraiche|panna|nata|gradde|graddfil|schmand|saure sahne)\b/;
const MILK_WORD=/\b(?:milk|latte|leite|mjolk|mjolkdryck)\b/;
const DRINK_WORD=/\b(?:drink|beverage|juice|nectar|smoothie|milkshake|milk shake|water|coffee|tea|infusion|succo|bevanda|suco|sumo|nectar|bebida|refrigerante|saft|dryck|juice|vatten|kaffe|te|lemonade|cola|cappuccino|espresso|squash drink)\b/;
const DRY_DRINK=/\b(?:powder|powdered|dry|dried|dehydrated|granules?|granulated|beans?|ground|leaves|concentrated|concentrate|undiluted|instant powder|polvere|po|pulver|koncentrat|torr|to reconstitute)\b/;
const READY_DRINK=/\b(?:ready to (?:drink|serve|feed)|reconstituted|reconstitution|from concentrate|diluted|prepared|made (?:up )?with|with water|infusion|brewed|as served|dissolved|diluito|diluido|pronto|aterfardig|drickfardig)\b/;
const NNS=/\be\s*(?:950|951|952|954|955|957|959|960[a-d]?|961|962|969)\b|acesulfam|aspartam|cyclamat|ciclamat|saccharin|saccarin|sucralos|thaumatin|taumatin|neohesperidin|steviol|neotam|advantam|non nutritive sweetener|artificially sweetened|artificial sweetener/;

function identity(n){
 // The primary food appears before oil/sugar/etc. in national DB descriptions.
 // Longest match at the same position distinguishes sweetcorn/pumpkin seeds from
 // corn/pumpkin and Jerusalem artichoke from ordinary artichoke.
 let best=null;
 for(const x of identities){const m=x.re.exec(n);if(m&&(!best||m.index<best.index||(m.index===best.index&&m[0].length>best.length)))best={...x,index:m.index,length:m[0].length};}
 return best;
}
function plain(n){return !COMPOSITE.test(n)&&!ADDED.test(n.replace(NO_ADDITION,''));}
function details(food,category,fvl,ruleId,reason,family,extra={}){
 const result={category,fvl,categoryEstimated:true,ruleId,reason,family,...extra};
 // A compositional inference for a clean working copy, never a measured Master
 // zero. The consumer must still refuse quarantined/conflicting source fields.
 const n=words(food.officialName||food.name);
 if(category&&fvl.value===0&&fvl.max===0&&plain(n)&&/^(?:meat|poultry|fish|seafood|egg|cheese):/.test(family)&&!/\b(?:fibers?|fibres?|inulin|starch|gum|gums|farina|flour|plant|vegan|soy|soya|tofu|almond)\b/.test(n)){
  result.logicalZeroFields=['fiber'];result.logicalZeroReason='Assenza compositiva di fibre negli alimenti animali semplici: inferenza stimata, non una misura del record.';
 }
 return result;
}
function sweeteners(food,n,isPlainMilk=false,water=false){
 const q=food.qualityV73||{};
 if(q.sweetenersConfirmed===true&&typeof q.nonNutritiveSweeteners==='boolean')return {value:q.nonNutritiveSweeteners,estimated:false};
 const ingredients=words(food.ingredients),additives=words((food.qualityV61?.additives||[]).join(' '));
 if(affirmativeSweetener(ingredients+' '+additives))return {value:true,estimated:false};
 if(affirmativeSweetener(n))return {value:true,estimated:true};
 if(q.ingredientsComplete===true)return {value:false,estimated:false};
 if(water||isPlainMilk)return {value:false,estimated:false};
 return {value:null,estimated:true};
}
function affirmativeSweetener(text){
 const expression=new RegExp(NNS.source+'|\\b(?:with sweeteners?|con edulcoranti|com edulcorantes|med sotningsmedel)\\b','g');
 for(const match of text.matchAll(expression)){
  const clause=text.slice(0,match.index).split(/[,;]|\b(?:but|however|ma)\b/).pop();
  const negative=/\b(?:without|no|not|free from|senza|sem|utan)\b/.exec(clause);
  if(!negative||/\b(?:and with|and contains|and includes|e con)\b/.test(clause.slice(negative.index)))return true;
 }
 return false;
}
function beverageMeta(food,n,kind,water=false){
 const q=food.qualityV73||{},meta={sweeteners:sweeteners(food,n,kind==='milk',water)};
 const d=q.densityGPerMl??food.densityGPerMl;
 if(finite(d)&&d>0&&q.densityConfirmed===true)meta.density={value:d,min:d,max:d,estimated:false,reason:'Densità dichiarata e confermata nel record.'};
 // This is a population approximation for ordinary cow's milk only, never a
 // claim that this particular food was measured. Temperature and composition vary.
 else if(kind==='milk'&&!/\b(?:human|breast|materno|goat|sheep|buffalo|mare|camel|colostrum|beestings|capra|cabra|pecora|cocco|coconut|almond|oat|soy|soya|soia|soja|rice)\b/.test(n)){
  meta.density={value:1.03,min:1.02,max:1.04,estimated:true,reason:'Latte vaccino ordinario: approssimazione1,03g/ml; intervallo prudenziale1,02–1,04. FAO riporta1,028–1,034a15°C; non è una misura del prodotto.',source:SOURCES.milkDensity};
 }
 if(water)meta.water=true;
 return meta;
}

function classifyBase(food){
 food=food&&typeof food==='object'?food:{};
 const raw=String(food.officialName||food.name||''),n=words(raw),c=words(food.masterCategory||food.qualityV73?.sourceCategory),sf=sourceFamily(food.masterCategory||food.qualityV73?.sourceCategory),id=identity(n);
 const ret=(category,fvl,ruleId,reason,family,extra)=>details(food,category,fvl,ruleId,reason,family,extra);
 const excluded=(code,reason)=>ret(null,unknown(),code,reason,'excluded',{excluded:reason});
 const sourceOnly='source:'+(c||'unknown');
 const tags=[...(food.categories||[]),...(food.qualityV73?.categories||[]),...(food.qualityV61?.categories||[])].join(' ');
 if(food.qualityV73?.excluded===true||/food-supplements|baby-foods|infant-formulas|special-medical|meal-replacements|sports-nutrition/.test(tags)||sf==='excluded'||/\b(?:baby ?food|infant|toddler|for babies|baby milk|latte per lattanti|formula infantile|formula per lattanti|baby formula|human milk|breast milk|milk human|leite materno|barnmat|modersmjolk|brostmjolk|integrator[ei]|supplements?|meal replacement|total diet replacement|medical foods?|special medical|sports? nutrition|sports? beverage|sports? drink|protein supplement|nutrizione sportiva|sostitutivo del pasto|nutrition for athletes|nutrition supplement)\b/.test(n)||/\b(?:cereals?|porridge|gruel|puree)\b/.test(n)&&/\b(?:[3-9]|1[0-9]|2[0-4]) months\b/.test(n))return excluded('excluded-special-purpose','Prodotto per esigenze specifiche: escluso dall’indice generale A–E.');
 const alcohol=food.qualityV73?.alcoholPercent;
 const alcoholFree=/\b(?:alcohol free|non alcoholic|dealcoholi[sz]ed|alcol free|senza alcol|sem alcool|alkoholfri|0[.,]0 ?%|0 ?% alcohol)\b/.test(n);
 const alcoholName=/^(?:(?:red|white|rose|sparkling|fortified|dessert|fruit|table|dry|sweet|light|strong|non alcoholic|alcohol free) )*(?:wine|beer|cider|lager|ale|liqueur|spirit|vodka|whisk[ey]+|rum|gin|brandy|cognac|vermouth|champagne|prosecco|sake|vino|birra|vinho|cerveja|aguardente|vin|ol|ol lager)\b/.test(n);
 if((sf==='alcohol'||alcoholName)&&!alcoholFree&&!/\b(?:vinegar|aceto|vinagre|sauce|gravy|bread|cake|soup|cheese|sausage)\b/.test(n)&&(alcohol===undefined||!finite(alcohol)||alcohol>1.2))return excluded('excluded-alcohol','Bevanda alcolica: tenore superiore a1,2% oppure non documentato; nessuna lettera alimentare assegnata.');
 if(!n&&!c)return ret(null,unknown(),'unknown-identity','Identità e categoria mancanti.','unknown');

 // Detect identity of a prepared whole dish before ingredients mentioned inside it.
 const usedForBaking=/^(?:shortening|margarine|butter|burro|manteiga|margarina|baking fat|cooking fat)\b/.test(n)&&/\b(?:for baking|for frying|for pastry|industrial|household|special purpose)\b/.test(n);
 const wholeMeal=/\b(?:and (?:vegetables?|potatoes?|rice|pasta|noodles?)|with (?:rice|pasta|noodles?|mashed potatoes))\b/.test(n);
 const composed=(COMPOSITE.test(n)&&!usedForBaking)||wholeMeal;
 const actualMeat=/^(?:meatballs?|meat balls?|sausage|sausages|burger|hamburger|hamburgers|cutlet|cutlets|bacon|ham|salami|salame|prosciutto|mortadella|chorizo|chourico|salsicci[ae]|salsicha|enchido|korv|polpett[ae]|almondegas)\b/.test(n);
 const nutSpread=/^(?:peanut butter|almond butter|cashew butter|nut butter|tahini|sesame paste|pasta di sesamo|burro di arachidi|manteiga de amendoim|jordnotssmor)\b/.test(n);
 const directCheese=/\b(?:cheeses?|formaggio|queijo|ost|farskost)\b/.test(n)||CHEESES.some(x=>x.re.test(n));
 const cheesePreparation=directCheese&&!COMPOSITE.test(n.replace(/\b(?:breaded|battered|coated)\b/g,''))&&!/\b(?:cheesecake|pasta|macaroni|rolls?)\b/.test(n);
 const creamMatch=CREAM_WORD.exec(n),fatMatch=FAT_WORD.exec(n);
 const creamPreparation=!!creamMatch&&(!id||creamMatch.index<=id.index)&&!composed&&!/\bcream cheese\b/.test(n);
 const oilPreparation=(OIL_WORD.test(n)&&(sf==='oil'||sf==='fat'||/^(?:oil|vegetable oil|olive oil|extra virgin|virgin|olio|oleo|azeite|olivolja|rapsolja|solrosolja)/.test(n)||(/\boil\b/.test(n)&&id&&['nut','seed','fruit','legume','cereal'].some(x=>id.family.startsWith(x+':')))))&&!composed&&!ADDED.test(n);

 const plantIngredient=identities.some(x=>/^(?:fruit|vegetable|legume):/.test(x.family)&&x.re.test(n));
 const plainBread=/\b(?:bread|bagels?|baguette|bread rolls?|pita|pitta|pane|pao|brod)\b/.test(n)&&!plantIngredient&&!ADDED.test(n.replace(NO_ADDITION,''))&&!/\b(?:filled|stuffed|sandwich|pudding|cake|gluten free|flavour|flavored|flavoured|sweet|chocolate|cocoa|cacao)\b/.test(n)&&(/\b(?:plain|white|brown|wholemeal|wholegrain|whole grain|wheat|rye|oat|barley|spelt|multigrain|integrale|trigo|centeio|fullkorn|rag|vete)\b/.test(n)||/^(?:bread|baguette|pita|pitta)$/.test(n));
 if(plainBread)return ret('general',noMaterialFvl(),'plain-cereal-bread','Pane cerealicolo semplice: stima di ricetta base senza quota FVL rilevante (intervallo0–40%); non è una percentuale misurata.','bread:'+(id?.family?.startsWith('cereal:')?id.family.slice(7):/wholemeal|wholegrain|whole grain|brown/.test(n)?'wholegrain':'plain'));
 if(composed&&!actualMeat&&!nutSpread&&!cheesePreparation){
  const family='composite:'+(n.match(/\b(?:soup|sauce|salad|pizza|bread|cake|cookie|biscuit|pasta|lasagna|curry|pie|tart|jam|pudding|dessert|sandwich|ice cream|mayonnaise|porridge)\b/)||['other'])[0].replace(/ /g,'-');
  return ret('general',unknown(),'composite-whole-food','Classificazione del piatto completo; gli ingredienti citati non trasferiscono la propria categoria o quota FVL.',family);
 }
 // Mayonnaise/dressings are general, despite oil/fat source categories.
 if(/\b(?:mayonnaise|maionese|maionese|majonnas|salad dressing|vinaigrette|cocktail sauce)\b/.test(n))return ret('general',unknown(),'emulsified-sauce','Salsa emulsionata: categoria generale; composizione FVL non documentata.','composite:dressing');
 if(/\b(?:quark|kvarg|fromage frais|fromage blanc)\b/.test(n))return ret('general',plain(n)&&!ADDED.test(n)?exact(0):unknown(),'quark-not-cheese','Quark/formaggio fresco fermentato assimilabile: categoria generale della FAQ.','dairy:quark');
 if(cheesePreparation||sf==='cheese'){
  const plant=PLANT_ALT.test(n)||/\b(?:soy|soya|tofu|soia|soja|almond|cashew|coconut)\b/.test(n);
  if(plant)return ret('general',unknown(),'cheese-plant-alternative','Alternativa vegetale al formaggio: non usa l’eccezione proteine dei formaggi.','composite:cheese-alternative');
  return ret('cheese',plain(n)?exact(0):unknown(),'cheese-food','Formaggio identificato come alimento, non ingrediente di un piatto.',(CHEESES.find(x=>x.re.test(n))||{}).family||'cheese:generic');
 }
 if(/\b(?:condensed|evaporated|concentrated|condensato|condensado|evaporado) milk\b|\b(?:milk|latte|leite) (?:condensed|evaporated|concentrated|condensato|condensado|evaporado)\b/.test(n))return ret('general',exact(0),'condensed-milk','Latte condensato/concentrato: alimento generale, senza conversione alla bevanda ricostituita.','dairy:condensed-milk');

 // Ingredient names inside a commodity cannot change its branch. In particular,
 // milk chocolate is solid food; chocolate milk is a beverage.
 const solidChocolate=/^milk chocolate\b/.test(n)||/^chocolate\s*[,;]/i.test(raw)||(/^(?:(?:dark|white|plain|bitter|baking|unsweetened|sweet|cooking|semisweet) )*(?:chocolate|cocoa|cacao)\b/.test(n)&&!/\bmilk\b/.test(n));
 if(solidChocolate&&!DRINK_WORD.test(n)&&!READY_DRINK.test(n)){
  const fruitAdded=id&&/^(?:fruit|vegetable|legume):/.test(id.family);
  return ret('general',fruitAdded?unknown():noMaterialFvl(),'chocolate-solid','Cioccolato/cacao solido: famiglia inferita; nessuna quota FVL rilevante assunta senza frutta indicata.','ingredient:'+(/cocoa|cacao/.test(n)?'cocoa':'chocolate'));
 }
 if(/^(?:(?:blossom|honeydew|acacia|flower|forest|pure|clear|set) )*honey\b|^miele\b|^mel\b|^honung\b/.test(n))return ret('general',exact(0),'honey-ingredient','Miele identificato: ingrediente distinto dalla frutta FVL.','ingredient:honey');
 if(/^(?:(?:white|brown|raw|cane|beet|castor|caster|icing|granulated|refined|powdered|table) )*(?:sugar|sucrose|glucose|dextrose|fructose|lactose|maltose|sorbitol|xylitol|mannitol|erythritol|saccharin|saccharine|aspartame|sweetener|zucchero|acucar|socker)\b/.test(n))return ret('general',exact(0),'sugar-sweetener-ingredient','Zucchero o edulcorante da tavola identificato come ingrediente.','ingredient:sugar');
 if(/^(?:(?:common|table|sea|rock|iodised|iodized|low sodium|nitrite curing) )*salt\b|^(?:sale|sal|monosodium glutamate|bicarbonate|baking powder|bakers? yeast|yeast|gelatine|gelatin|citric acid|lactic acid|acetic acid|ascorbic acid|potash|hartshorn)\b/.test(n))return ret('general',exact(0),'culinary-ingredient','Ingrediente culinario identificato; nessuna quota FVL.','ingredient:'+n.split(' ').slice(0,2).join('-'));
 if(/^eggs?\b|^(?:uov[ao]|ovos?|agg)\b/.test(n))return ret('general',plain(n)?exact(0):unknown(),'egg-primary-identity','Uovo identificato come alimento principale; la specie non lo trasforma in carne.','egg:'+(/\b(?:white|album|albume|clara|vita)\b/.test(n)?'white':/\b(?:yolk|tuorlo|gema|gula)\b/.test(n)?'yolk':'whole'));
 if(/\b(?:pasta|macaroni|spaghetti|noodles|tagliatelle|penne|fusilli|vermicelli|fettuccine)\b/.test(n)&&!plantIngredient&&!ADDED.test(n)&&!PLANT_ALT.test(n))return ret('general',exact(0),'plain-pasta','Pasta cerealicola semplice, senza ripieno o altri ingredienti FVL indicati.','cereal:pasta');

 if(oilPreparation){
  const found=OILS.filter(([,r])=>new RegExp('\\b(?:'+r+')\\b').test(n));
  const mixed=found.length!==1||/\b(?:blend|mixed|mixture|misto|miscel|mistura|average)\b/.test(n);
  const fvl=mixed?unknown():exact(['olive','avocado','soybean'].includes(found[0][0])?100:0);
  return ret('fats-nuts-seeds',fvl,'added-oil','Olio venduto come alimento; solo oliva,avocado,soia qualificano per FVL nella categoria grassi.',mixed?'oil:unknown':'oil:'+found[0][0]);
 }
 if(fatMatch&&(!id||fatMatch.index<=id.index||usedForBaking)&&!nutSpread&&!/\bbutter beans?\b/.test(n)&&!composed)return ret('fats-nuts-seeds',plain(n)||usedForBaking?exact(0):unknown(),'added-fat','Grasso aggiunto venduto come alimento; la destinazione per cottura non lo trasforma in un piatto.','fat:'+(/\b(?:butter|burro|manteiga|smor)\b/.test(n)?'butter':/margarin/.test(n)?'margarine':/shortening/.test(n)?'shortening':'animal'));
 const coffeeCream=/\b(?:coffee cream(?:er)?|cream for coffee|coffee whitener|kaffegradde)\b|\b(?:cream|creamer) coffee\b/.test(n);
 if((creamPreparation||sf==='cream')&&!coffeeCream)return ret('fats-nuts-seeds',plain(n)&&!PLANT_ALT.test(n)?exact(0):unknown(),'added-cream','Panna da cucina o montata: categoria grassi; eventuali ingredienti accessori non ricostruiti.','dairy:cream');
 // Coconut milk/cream for cooking differs from a diluted coconut beverage.
 if(/\b(?:coconut|cocco|coco|kokos)\b/.test(n)&&(MILK_WORD.test(n)||CREAM_WORD.test(n))&&!/\b(?:drink|beverage|bevanda|bebida|dryck)\b/.test(n)&&!/^(?:coconut water|water coconut|acqua di cocco)\b/.test(n))return ret('fats-nuts-seeds',exact(0),'coconut-cooking-product','Latte/panna di cocco da cucina: categoria frutta a guscio; distinta dalla bevanda al cocco.','nut:coconut');

 const spoonableDairy=/\b(?:curd milk|curdled milk|milk curd|quark|kvarg|yog[h]?urt|iogurte|filmjolk)\b/.test(n)&&!DRINK_WORD.test(n);
 if(spoonableDairy)return ret('general',plain(n)&&!plantIngredient&&!ADDED.test(n)&&!/fruit|frutta|frutos|berry|chocolate|vanilla|flavou?r/.test(n)?exact(0):unknown(),'spoonable-dairy','Yogurt o latte cagliato da mangiare al cucchiaio: categoria generale.','dairy:yogurt');
 const drinkAt=[DRINK_WORD.exec(n),MILK_WORD.exec(n)].filter(Boolean).map(m=>m.index);
 const primaryDrink=!id||Math.min(...drinkAt)<=id.index||(!ADDED.test(n)&&/^(?:fruit|vegetable|cereal|legume|nut|seed):/.test(id.family));
 const beverageIdentity=primaryBeverage(food,n,sf,id);
 const namedDrink=(drinkAt.length>0||coffeeCream||alcoholFree)&&!composed&&primaryDrink&&beverageIdentity;
 const beverageSource=['beverage','water','juice','coffee','tea','milk'].includes(sf)&&beverageIdentity;
 if(namedDrink||beverageSource){
  if((DRY_DRINK.test(n)&&!READY_DRINK.test(n))||/beverages to reconstitute/.test(c))return excluded('excluded-unprepared-beverage','Polvere, concentrato o ingrediente di bevanda: dati della forma pronta non documentati.');
  const trueWater=(sf==='water'||/^(?:(?:mineral|spring|tap|table|bottled|drinking|sparkling|still|carbonated|natural) )*water\b|^acqua\b|^agua\b|^mineralvatten\b/.test(n))&&!/\b(?:flavour|flavored|flavoured|aromat|flavor|juice|lemon|lime|fruit|sugars?|sweeteners?|tonic|coconut|aloe|proteins?|vitamins?|sport|melancia|cocco|limone|smaak|smak)\b/.test(n);
  const plantMilk=PLANT_ALT.test(n)||/\b(?:soy|soya|soia|soja|oat|almond|rice|coconut|hemp|pea|avena|aveia|mandorla)\b/.test(n);
  const plainMilk=MILK_WORD.test(n)&&!plantMilk&&!/\b(?:flavou?r|chocolate|chocolat|cocoa|cacao|coffee|cappuccino|strawberry|fruit|milkshake|milk shake|shake|achocolatado|morango|jordgubb|smaksatt|buttermilk|sour|fermented|yogurt|yoghurt)\b/.test(n);
  const pureJuice=/\b(?:juice|succo|sumo|suco)\b/.test(n)&&!/(?:drink|beverage|nectar|cocktail|mix|added sugar|sweetened|syrup|smoothie)/.test(n.replace(/unsweetened/g,''));
  let fvl=unknown(),family='beverage:unknown';
  if(trueWater){fvl=exact(0);family='beverage:water';}
  else if(plainMilk){fvl=exact(0);family='dairy:milk';}
  else if(pureJuice){fvl=exact(100);family='juice:'+(id?.family||'unknown');}
  else if(/\b(?:coffee|tea|espresso|infusion|kaffe|cha|cafe)\b/.test(n)&&!ADDED.test(n)){fvl=exact(0);family='beverage:'+(/coffee|espresso|kaffe|cafe/.test(n)?'coffee':'tea');}
  else if(coffeeCream){fvl=exact(0);family='dairy:coffee-cream';}
  return ret('beverage',fvl,trueWater?'plain-water':plainMilk?'plain-milk':'identified-beverage',trueWater?'Acqua semplice: eccezione A, senza estenderla alle acque aromatizzate.':'Bevanda identificata; densità e dolcificanti restano informazioni indipendenti.',family,beverageMeta(food,n,plainMilk?'milk':family,trueWater));
 }
 if(/\b(?:yog[h]?urt|iogurte|filmjolk|kefir|sour milk|curd milk)\b/.test(n)||sf==='yogurt')return ret('general',plain(n)&&!ADDED.test(n)&&!/fruit|frutta|frutos|berry|chocolate|vanilla|flavou?r/.test(n)?exact(0):unknown(),'spoonable-dairy','Yogurt o latte fermentato non identificato come bevanda: categoria generale.','dairy:yogurt');
 if(nutSpread){
  // Generic named nut butters imply their principal food identity, but the >50%
  // threshold has not been measured. Keep categoryEstimated and FVL unknown if added.
  const key=/peanut|arachidi|amendoim|jordnot/.test(n)?'nut:peanut':/almond/.test(n)?'nut:almond':/cashew/.test(n)?'nut:cashew':/tahini|sesame|sesamo/.test(n)?'seed:sesame':'nut:unknown';
  return ret('fats-nuts-seeds',unknown(),'named-nut-spread','Crema identificata di frutta a guscio/semi: categoria inferita assumendo ingrediente principale>50%; composizione da verificare.',key);
 }

 const simple=F.simpleIdentity(food);
 if(simple&&CATEGORIES.has(simple.category)&&!REFINED.test(n)&&!ADDED.test(n)&&!composed){
  const extra=simple.category==='beverage'?beverageMeta(food,n,simple.water?'water':'milk',simple.water):{};
  return ret(simple.category,exact(simple.fvlPercent),'documented-simple-identity',simple.source,id?.family||sourceOnly,{...extra,categoryEstimated:false});
 }
 if(id){
  const family=id.family,kind=family.split(':')[0],isPlain=plain(n);
  if(kind==='tuber'||kind==='cereal')return ret('general',isPlain?exact(0):unknown(),'starchy-food',isPlain?'Cereale o tubero semplice identificato; non contribuisce alla componente FVL.':'Cereale o tubero con ingredienti aggiunti: quota FVL sconosciuta.',family);
  if(kind==='meat'||kind==='poultry'){
   if(/\b(?:fat|fatty tissue|adipose tissue|backfat)\b/.test(n)&&!/\b(?:lean|meat|loin|rib|chop|steak|with|without|medium|low|trimmed)\b/.test(n))return ret('fats-nuts-seeds',exact(0),'animal-fat-identity','Tessuto adiposo/grasso animale identificato come alimento.','fat:animal');
   const mixedMeat=identities.filter(x=>/^(?:meat|poultry):/.test(x.family)&&x.re.test(n));
   const category=kind==='meat'?'red-meat':'general';
   if(actualMeat&&mixedMeat.some(x=>x.family.startsWith('meat:'))&&mixedMeat.some(x=>x.family.startsWith('poultry:')))return ret(null,unknown(),'mixed-meat-threshold-unknown','Carni rosse e bianche miste: quota di carne rossa rispetto alla soglia20% sconosciuta.',sourceOnly);
   return ret(category,isPlain?exact(0):unknown(),'meat-food-identity','Specie identificata; eventuali ingredienti aggiunti conservano una quota FVL sconosciuta.',family);
  }
  if(kind==='fish'||kind==='seafood')return ret('general',isPlain?exact(0):unknown(),'fish-food-identity','Pesce o prodotto acquatico identificato; eventuali ingredienti aggiunti non sono ricostruiti.',family);
  if(kind==='nut'||kind==='seed')return ret('fats-nuts-seeds',isPlain?exact(0):unknown(),'nut-seed-identity','Frutta a guscio/semi identificati, inclusi farine e paste semplici; gli ingredienti accessori restano sconosciuti.',family);
  if(kind==='fruit'||kind==='vegetable'||kind==='legume'){
   if(REFINED.test(n))return ret('general',exact(0),'refined-plant-no-fvl','Farina/polvere/isolato o trasformazione esclusa dalla componente FVL: non equiparata all’alimento integro.',family);
   return ret('general',isPlain?exact(100):unknown(),'plant-food-identity',isPlain?'Frutto, ortaggio o legume semplice identificato, conservando la preparazione del record.':'Origine vegetale identificata; ingredienti o trasformazione non permettono una percentuale FVL certa.',family);
  }
 }
 if(/\b(?:chestnuts?|castagne?|castanha portuguesa|kastanj)\b/.test(n))return ret('general',exact(0),'chestnut-exception','Castagna: categoria generale, distinta dalla frutta a guscio della categoria grassi.','nut:chestnut');
 if(/\b(?:eggs?|uov[ao]|ovos?|agg)\b/.test(n)||sf==='egg')return ret('general',plain(n)?exact(0):unknown(),'egg-food','Uovo o ovoprodotto identificato.','egg:'+(/\b(?:white|album|albume|clara|vita)\b/.test(n)?'white':/\b(?:yolk|tuorlo|gema|gula)\b/.test(n)?'yolk':'whole'));
 if(/\b(?:tofu|tempeh|seitan|quorn|mycoprotein|protein isolate|soy protein|soya protein|sojaprotein)\b/.test(n)||sf==='plant-protein')return ret('general',unknown(),'plant-protein-preparation','Preparazione proteica vegetale: non eredita100%FVL dal legume originario.','composite:plant-protein');

 // Broad source taxonomy establishes the algorithm branch, never an exact recipe.
 if(['fruit','vegetable','legume'].includes(sf))return ret('general',REFINED.test(n)?exact(0):unknown(),'source-plant-family','Famiglia vegetale del database sorgente; specie/composizione non sufficienti per fissareFVL.',sourceOnly);
 if(['fish','poultry','egg','tuber','cereal','general','dish'].includes(sf))return ret('general',unknown(),'source-general-family','Categoria del database sorgente compatibile con l’algoritmo generale; FVL non inventata.',sourceOnly);
 if(sf==='nut')return ret('fats-nuts-seeds',unknown(),'source-nut-family','Famiglia frutta a guscio/semi del database sorgente; ingredienti e proporzioni da verificare.',sourceOnly);
 if(sf==='fat'||sf==='oil')return ret('fats-nuts-seeds',unknown(),'source-fat-family','Famiglia grassi/oli del database sorgente; tipo di olio e quota FVL non determinati.',sourceOnly);
 if(sf==='quark'||sf==='yogurt')return ret('general',unknown(),'source-fermented-dairy','Categoria fermentata del database sorgente; composizione FVL non documentata.',sourceOnly);
 return ret(null,unknown(),'unknown-category','Categoria speciale o generale non determinabile dalla descrizione disponibile.',sourceOnly);
}

// V9.1 reviews the product identity before using words that merely describe an
// ingredient, a packing medium or a cooking method. These rules produce metadata
// only: the numerical source record and its missing/trace states remain intact.
const SOLID_DISH=/\b(?:burritos?|tacos?|enchiladas?|nachos?|fajitas?|wraps?|hot dogs?|corn dogs?|calzone|stromboli|doughnuts?|donuts?|waffles?|wafers?|scones?|mousses?|pannacotta|tiramisu|cheesecake|porridge|gruel|oatmeal|havregrynsgrot|risgrynsgrot|mannagrynsgrot|grot|polenta|grits|cereals?|cornflakes?|bran flakes?|muesli|musli|granola|crispbread|pretzels?|rusks?|puff pastry|cream puffs?|eclairs?|buns?|rolls?|baguette|toast|pockets?|dumplings?|smorgas|knackebrod|loll(?:y|ies)|jelly|jellies|icing|frosting|dulce de leche|doce de leite|cream of (?:wheat|rice|chicken|mushroom|tomato))\b/;
const RECIPE_BAND_FAMILY=/\b(?:breads?|bagels?|baguette|crispbread|rusks?|pretzels?|crackers?|biscuits?|cookies?|cakes?|muffins?|brownies?|croissants?|brioches?|scones?|doughnuts?|donuts?|waffles?|pancakes?|crepes?|buns?|cereals?|cornflakes?|bran flakes?|muesli|musli|granola|porridge|gruel|oatmeal|grits|polenta|puddings?|custard|ice cream|icecream|gelato|mousse|pannacotta|cream puffs?|eclairs?|pane|pao|brod|kaka|kakor|bullar|grot|bolacha|bolo|flingor)\b/;
const DAIRY_SPOON=/\b(?:yog(?:h?urt|ourt)|iogurte|filmjolk|lattfil|langfil|fil|quark|kvarg|skyr|fromage frais|fromage blanc|curdled milk|curd milk|milk curd)\b/;
const DAIRY_CREAM=/\b(?:cream|creme fraiche|panna|nata|gradde|vispgradde|matlagningsgradde|mellangradde|graddfil|schmand|saure sahne)\b/;
const DAIRY_CHEESE=/\b(?:cheeses?|formagg(?:io|i)|queijo|ost|farskost|mascarpone|gjetost|brunost|mesost|ricotta|cheddar|mozzarella|parmesan|gouda|edam|emmental(?:er)?|gruyere|stilton|roquefort|gorgonzola|pecorino|feta|brie|camembert|halloumi)\b/;
const FIBRE_ADDITION=/\b(?:fibers?|fibres?|fibre|fibra|inulin|oligofructose|fructooligosaccharides?|polydextrose|resistant starch|starch|gums?|guar|xanthan|pectin|carrageenan|cellulose|bran|husk|flour|farina|farinha|fruit|vegetables?|berries|frutta|frutos|vegan|plant based|vegetal|soy|soya|soia|soja|oat|almond|coconut|tofu|cocoa|cacao|chocolate)\b/;
const BASIC_BAND_REASON='Ipotesi locale di ricetta base identificata, senza ingredienti FVL significativi descritti: fascia stimata 0–40%, tutta equivalente a zero punti FVL. Non è un limite garantito dalla letteratura né una percentuale misurata; la FAQ definisce i punti, non certifica la ricetta.';

function primaryBeverage(food,n,sf,id){
 // Product identity is positive evidence. A liquid used to prepare, wash, cook
 // or pack a different primary food is not evidence that the food is a drink.
 const raw=String(food.officialName||food.name||'');
 const first=words(raw.split(/[,;(]/)[0]);
 const head=first.split(/\b(?:with|in|and|prepared|made|packed|washed)\b/)[0].trim();
 if(id&&['vegetable:water-spinach','fruit:star-apple','meat:buffalo'].includes(id.family)&&!MILK_WORD.test(head))return false;
 if(/^(?:nuts?|seeds?|game meat|protein concentrate|protein isolate)\b/.test(head))return false;
 const explicit=/\b(?:beverages?|drinks?|smoothies?|milkshakes?|milk shakes?|juices?|succo|sumo|suco|nectar|soda|lemonade|cola|espresso|cappuccino|coffee|tea|infusion|latte|leite|mjolk|milk|water|acqua|agua|kaffe|mineralvatten)\b/.exec(head);
 let positive=false;
 if(explicit){
  let prefix=head.slice(0,explicit.index);
  for(const x of identities)if(/^(?:fruit|vegetable|legume|cereal|nut|seed):/.test(x.family))prefix=prefix.replace(x.re,'');
  prefix=prefix.replace(/\b(?:mineral|spring|tap|table|bottled|drinking|sparkling|still|carbonated|natural|plain|pure|fresh|frozen|concentrated|concentrate|powdered|dried|dry|instant|raw|whole|skimmed|skim|semi|part|partly|partially|low|reduced|fat|full|cream|chocolate|cocoa|cacao|black|green|white|red|herbal|fruit|fruits|vegetable|cereal|grain|nut|plant|based|soy|soya|soybean|goats?|sheeps?|cows?|buffalo|camel|mare|sour|cultured|fermented|yog(?:h?urt|ourt)|diet|sugar|free|soft|alcohol|non|alcoholic|reconstituted)\b/g,'').replace(/[0-9 .%]/g,'');
  positive=!prefix.trim();
  // “Water buffalo” and “milk fruit” are handled by their whole identity above.
  if(/^(?:water|acqua|agua)$/.test(explicit[0])&&/\b(?:wash|washed|packing|pack|pressed|extracted|cooking)\b/.test(head))positive=false;
 }
 if(positive)return true;
 // A dedicated source group may establish the product class for a brand/name
 // that is not in the multilingual alias list. Umbrella “fruit and juices” is
 // deliberately not mapped to this dedicated group by sourceFamily().
 if(['beverage','water','juice','coffee','tea','milk'].includes(sf))return !COMPOSITE.test(head)&&!SOLID_DISH.test(head)&&!/\b(?:flour|protein isolate|protein concentrate|oil|fat|nuts|seeds|icing|frosting)\b/.test(head);
 return false;
}

function fvlSignals(text,category='general'){
 // The updated general-food branch does not count extracted oils or milled
 // ingredients as intact fruit/vegetables. Names of seeds are likewise distinct.
 let n=words(text).replace(/\b(?:pumpkin|sunflower|hemp|sesame|poppy|chia|flax|mustard) seeds?\b/g,'');
 n=n.replace(/\b(?:coffee|cocoa|cacao) beans?\b/g,'');
 if(category!=='fats-nuts-seeds')n=n.replace(/\b(?:(?:extra virgin|virgin|refined) )?(?:olive|avocado|soybean|soy|soya|vegetable|rapeseed|canola|sunflower|corn|maize|peanut|coconut|walnut) oils?\b/g,'');
 return /\b(?:fruit|fruits|frutta|frutos|frukt|berries|berry|bar|vegetables?|verdure|vegetais|gronsaker|legumes|pulses|jam|marmalade|compote|puree|pulp|fruity|fruttato|tomato|spinach)\b/.test(n)||identities.some(x=>/^(?:fruit|vegetable|legume):/.test(x.family)&&x.re.test(n));
}
function fibreEvidence(text){
 const n=words(text);
 return FIBRE_ADDITION.test(n)||identities.some(x=>/^(?:fruit|vegetable|legume|cereal|tuber|nut|seed):/.test(x.family)&&x.re.test(n));
}
function plainDairy(n,ingredients=''){
 if(PLANT_ALT.test(n)||fibreEvidence(n+' '+ingredients)||fvlSignals(n+' '+ingredients))return false;
 if(/\b(?:flavou?r(?:ed|ing)?|aromati[sz]ed|smaksatt|topping|dessert|pudding|custard|ice cream|mousse|sauce|soup|spread with|filled|stuffed|vanilla|caramel|coffee)\b/.test(n))return false;
 const cleaned=n.replace(/\b(?:made|prepared|with|from) (?:with )?(?:(?:whole|skim|skimmed|skim milk|part skim|partly skimmed|partially skimmed|low fat|reduced fat|full fat|full cream|semi skimmed|goats?|sheeps?|cows?|buffalo|pasteuri[sz]ed) )*(?:milk|cream|whey)\b/g,'')
  .replace(/\b(?:with|and) (?:added )?(?:sugars?|salt|vitamins?|calcium|vitamin [a-z](?: [0-9]+)?|milkfat)\b/g,'')
  .replace(/\b(?:sweetened|sugar added|added sugar|sugar coated|med socker|sotad)\b/g,'');
 return !ADDED.test(cleaned.replace(NO_ADDITION,''))&&!/\b(?:with|med|com|con)\b/.test(cleaned)&&!COMPOSITE.test(cleaned);
}
function standaloneOil(n,sf){
 if(!OIL_WORD.test(n)&&!/(?:olja)\b/.test(n))return false;
 if(COMPOSITE.test(n)||SOLID_DISH.test(n)||/\b(?:roasted|fried|roast|fry|coated|breaded|battered|canned|tinned|packed|with|in oil|oil added|added oil|made with|prepared with)\b/.test(n))return false;
 return sf==='oil'||/^(?:(?:pure|refined|unrefined|cold pressed|extra virgin|virgin|vegetable|cooking|salad|mixed|blended|deep frying) )*(?:oil|olio|oleo|azeite|olivolja|rapsolja|solrosolja)\b/.test(n)||OILS.some(([,p])=>new RegExp('^(?:(?:pure|refined|unrefined|cold pressed|extra virgin|virgin|vegetable|cooking|salad) )*(?:'+p+') oil\\b').test(n));
}
function solidInLiquid(n,id){
 if(!id||!/^(?:fruit|vegetable|legume|cereal|tuber|nut|seed):/.test(id.family))return false;
 if(id.family==='vegetable:water-spinach')return true;
 const processing=n.search(/\b(?:canned|tinned|packed|packing|water pack|solids?|in syrup|in juice|with juice|in water|with water|cooked|boiled|steamed)\b/);
 const drink=n.search(/\b(?:juice|drink|beverage|milk|nectar|smoothie|water)\b/);
 return processing>=0&&drink>=0&&processing<drink&&!/^(?:juice|drink|beverage|milk|nectar|smoothie|water)\b/.test(n);
}
function classifyReviewed(food,base){
 const n=words(food.officialName||food.name),sf=sourceFamily(food.masterCategory||food.qualityV73?.sourceCategory),id=identity(n),ingredients=words(food.ingredients);
 const ret=(category,fvl,ruleId,reason,family,extra)=>details(food,category,fvl,ruleId,reason,family,extra);
 if(base.excluded&&base.ruleId!=='excluded-unprepared-beverage')return base;
 if(/^(?:sugar free|diet|low calorie|reduced sugar|zero sugar|no sugar) (?:drink|beverage|cola|lemonade|soda|soft drink)\b/.test(n))return ret('beverage',unknown(),'drink-primary-identity','Bevanda identificata come prodotto; la dicitura senza zucchero non dimostra la presenza o assenza di edulcoranti.','beverage:unknown',beverageMeta(food,n,'beverage:unknown'));
 const plainAnimal=/^(?:(?:fresh|frozen|cooked|fried|roasted|raw|grilled|smoked|breaded|battered) )*(?:beef|veal|pork|lamb|mutton|goat|chicken|turkey|duck|goose|salmon|cod|haddock|fish|poultry|meat|sausage|sausages|meatballs?|bacon|ham)\b/.test(n)&&!COMPOSITE.test(n.replace(/\b(?:breaded|battered|coated|sauce|gravy)\b/g,''))&&!/\b(?:pasta|macaroni|noodles?|spaghetti|consomme|burger bun|and vegetables|and rice|with rice|with pasta|with potatoes)\b/.test(n)&&!/^meat (?:sauce|gravy)\b/.test(n);
 const beverageHead=/^(?:(?:yog(?:h?urt|ourt)|cereal|oat|rice|almond|soy|soya|coconut|nut|chocolate|banana|strawberry|vanilla|plain|whole|skim|skimmed|semi skimmed|low fat|reduced fat|flavou?red|cultured|fermented) )*(?:milk(?! (?:pudding|chocolate|powder|filling))|milkshake|milk shake|drink|beverage|smoothie|juice)\b/.test(n)||/^(?:coffee|tea) (?:substitute|beverage|drink)\b/.test(n);
 const creamCommodity=/^cream\b/.test(n)&&/\b(?:cereal|half and half)\b/.test(n)&&!/^cream of\b/.test(n)&&['dairy','cream'].includes(sf);
 const wholeDish=(SOLID_DISH.test(n)&&!/^oil\b|^shortening\b|^butter\b/.test(n)&&!beverageHead&&!creamCommodity)||/\b(?:hamburgers?|cheeseburgers?)\b/.test(n)&&!/\b(?:patt(?:y|ies)|meat only|without (?:bun|bread)|no (?:bun|bread))\b/.test(n);
 if(wholeDish){
  const family=base.family?.startsWith('composite:')?base.family:'composite:'+(n.match(/\b(?:porridge|oatmeal|cereal|cornflakes|burrito|taco|waffle|mousse|hamburger)\b/)||['other'])[0];
  const allowBand=RECIPE_BAND_FAMILY.test(n)&&!fvlSignals(n+' '+ingredients)&&!/\b(?:filled|stuffed|filling|savoury|savory|pizza|sandwich|wrap|meat|beef|chicken|pork|vegetable|vegetarian)\b/.test(n);
  return ret('general',allowBand?zeroPointFvl(BASIC_BAND_REASON):unknown(),'solid-product-identity',allowBand?BASIC_BAND_REASON:'Prodotto solido o piatto completo identificato prima degli ingredienti: latte, acqua, succo, olio, formaggio o frutta a guscio citati non cambiano categoria.',family);
 }
 if(beverageHead&&base.category!=='beverage'&&!DRY_DRINK.test(n)&&/^(?:(?:cereal|oat|rice|almond|soy|soya|coconut|chocolate|banana|strawberry|vanilla|plain) )*(?:milkshake|milk shake|smoothie|drink|beverage)\b/.test(n))return ret('beverage',unknown(),'drink-primary-identity','Bevanda identificata come prodotto principale; ingredienti solidi aggiunti non la trasformano in un alimento solido.','beverage:unknown',beverageMeta(food,n,'beverage:unknown'));
 if(/^cream of tartar\b|^cremor tartaro\b/.test(n))return ret('general',exact(0),'culinary-ingredient','Cremor tartaro: ingrediente culinario, non panna.','ingredient:cream-of-tartar');
 const confectionHead=/^(?:(?:milk|dark|white|plain|bitter|baking|sweet|unsweetened|bittersweet) )*(?:chocolate|chocolat|choklad|mjolkchoklad|morkchoklad|nougat|praline)\b/.test(n);
 const coatedNuts=id&&/^(?:nut|seed):/.test(id.family)&&/\b(?:chocolate|choklad|coated|covered|coating|covering|drag(?:ee|e))\b/.test(n);
 if((confectionHead&&!beverageHead&&!DRINK_WORD.test(n)&&!MILK_WORD.test(n.replace(/^milk chocolate\b/,'chocolate'))||coatedNuts)&&!COMPOSITE.test(n.replace(/\b(?:coated|covered)\b/g,''))){
  const nuts=coatedNuts||/\b(?:nuts?|seeds?)\b/.test(n)||identities.some(x=>/^(?:nut|seed):/.test(x.family)&&x.re.test(n));
  return ret(nuts?null:'general',fvlSignals(n+' '+ingredients)?unknown():zeroPointFvl(BASIC_BAND_REASON),nuts?'nut-confection-category-candidates':'solid-confection-identity',nuts?'Dolciume con frutta a guscio/semi: quota rispetto alla soglia >50% non documentata, confronto dei rami generale e grassi senza scegliere una percentuale.':BASIC_BAND_REASON,!nuts&&base.family==='ingredient:chocolate'?'ingredient:chocolate':'composite:confection',nuts?{categoryCandidates:['general','fats-nuts-seeds']}:{});
 }
 const flavouredCream=/^(?:(?:chocolate|cocoa|cacao|vanilla|vanille|vanilj|chocolat|choklad)(?: nut)? )cream\b/.test(n)&&!/\b(?:whipped|whipping|heavy|double|pouring|dairy cream|montata|cooking|culinary)\b/.test(n);
 if(flavouredCream){
  const dessert=/\b(?:gelatine|gelatin|custard|pastry|dessert|pudding)\b/.test(n);
  return ret(dessert?'general':null,fvlSignals(n+' '+ingredients)?unknown():zeroPointFvl(BASIC_BAND_REASON),dessert?'cream-dessert-identity':'cream-category-candidates',dessert?'Crema dessert descritta: il nome crema non identifica automaticamente panna da cucina.':'Crema aromatizzata senza identità sufficiente per distinguere dessert e panna: confronto dei due rami, senza categoria inventata.','composite:cream-dessert',dessert?{}:{categoryCandidates:['general','fats-nuts-seeds']});
 }
 if(id&&['vegetable:water-spinach','fruit:star-apple'].includes(id.family)&&plain(n))return ret('general',exact(100),'whole-plant-descriptor','Identità vegetale intera: il nome acqua/latte fa parte della specie e non identifica una bevanda.',id.family);
 if(solidInLiquid(n,id))return ret('general',unknown(),'solid-packing-medium','Alimento solido conservato o cotto in liquido; non è una bevanda. La quota FVL dipende dal liquido incluso o sgocciolato.',id.family);
 // A liquid dairy product stays milk even when the animal species comes first.
 const liquidMilk=/^(?:(?:whole|raw|fresh|pasteuri[sz]ed|skimmed|skim|semi skimmed|low fat|reduced fat|full cream|goats?|sheeps?|cows?|buffalo|mare|camel|capra|pecora|di) )*(?:milk|latte|leite|mjolk)\b/.test(n);
 if(liquidMilk&&!COMPOSITE.test(n)&&!DAIRY_SPOON.test(n)&&!DAIRY_CHEESE.test(n)&&!DRY_DRINK.test(n)&&!PLANT_ALT.test(n)&&plainDairy(n,ingredients)&&!/\b(?:condensed|evaporated|concentrated|powder|drink|beverage)\b/.test(n))return ret('beverage',exact(0),'plain-milk','Latte liquido identificato prima della specie animale: categoria bevande; densità specifica e dolcificanti restano informazioni separate.','dairy:milk',beverageMeta(food,n,'milk'));
 if(base.category==='beverage'&&/\b(?:juice|succo|sumo|suco)\b/.test(n)){
  const raw=String(food.officialName||food.name||'');
  const head=words(raw.split(/[,;(]/)[0]).split(/\b(?:with|and|in|made|prepared)\b/)[0];
  const primaryJuice=/\b(?:juice|succo|sumo|suco)\b/.test(head)&&!/\b(?:tea|coffee|infusion|water|mineral|milk|drink|beverage|nectar|cocktail)\b/.test(head);
  const clean=n.replace(/\b(?:unsweetened|no added sugars?|no sugars? added|without added sugars?)\b/g,'');
  const added=/\b(?:sweetened|added sugars?|sugars? added|sugars? (?:and [a-z0-9 ]+ )?added|with (?:little )?sugars?|honey|syrup|aspartame|sucralose)\b/.test(clean);
  const diluted=/\b(?:diluted|dilution|diluido|diluito|with water)\b/.test(n);
  const pct=primaryJuice&&raw.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:(?:fruit|pure|vegetable)\s+)?(?:juice|succo|sumo|suco)\b/i);
  const ratio=primaryJuice&&diluted&&!added&&raw.match(/\bratio\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)/i);
  let fvl;
  if(pct&&Number(pct[1].replace(',','.'))<=100)fvl={...exact(Number(pct[1].replace(',','.'))),estimated:true,reason:'Percentuale di succo esplicitata nella descrizione del database; non è una nuova misura del prodotto.'};
  else if(ratio&&Number(ratio[1])>0&&Number(ratio[2])>=0)fvl={...exact(100*Number(ratio[1])/(Number(ratio[1])+Number(ratio[2]))),estimated:true,reason:'Rapporto succo:acqua esplicitato nella descrizione; calcolo della diluizione senza stimare una ricetta sconosciuta.'};
  else fvl=primaryJuice&&!added&&!diluted?exact(100):unknown();
  return {...base,fvl,water:false,family:primaryJuice?'juice:'+(id?.family||'unknown'):base.family?.startsWith('juice:')?'beverage:unknown':base.family,ruleId:'beverage-juice-identity',reason:primaryJuice?'Succo identificato come prodotto: zucchero aggiunto e diluizione non equivalgono a succo puro o ricostituito al 100%.':'Il succo è un ingrediente della bevanda; non ne stabilisce la percentuale FVL.'};
 }
 // Vinegar is an extensively fermented condiment, not intact fruit or a drink.
 if(/\b(?:vinegar|aceto|vinagre|attika)\b/.test(n)&&!COMPOSITE.test(n)&&!ADDED.test(n)&&!/\b(?:dressing|sauce|glaze|crema|cream|drink|beverage|with|in vinegar|sottaceto)\b/.test(n)){
  const ordinary=!/\b(?:balsamic|balsamico|balsamico|unfiltered|mother|pulp|fruit pieces|herbs|spices|raw)\b/.test(n);
  return ret('general',ordinary?exact(0):unknown(),'vinegar-condiment','Aceto semplice: categoria generale; la fermentazione non lo equipara al frutto integro. Nessuna assenza di proteine è dedotta.', 'ingredient:vinegar',ordinary?{logicalZeroFields:['fat','saturatedFat','fiber'],logicalZeroReason:'Assenza compositiva stimata per aceto ordinario filtrato/distillato: grassi, saturi e fibre. La tabella norvegese distingue questi zeri presunti dalle proteine, che possono essere presenti.',logicalZeroSource:SOURCES.vinegar}:{});
 }
 if(/^(?:(?:fish|cod liver|salmon|herring|sardine|menhaden|marine) oil|oil (?:fish|cod liver|salmon|marine))\b/.test(n)&&!COMPOSITE.test(n)&&!ADDED.test(n))return ret('fats-nuts-seeds',exact(0),'animal-oil','Olio animale identificato come prodotto: distinto dal pesce o fegato da cui è estratto.','oil:animal',{logicalZeroFields:['protein','sugar','fiber'],logicalZeroReason:'Olio animale semplice: assenza compositiva stimata di proteine, zuccheri e fibre.',logicalZeroSource:SOURCES.imputation});
 if(standaloneOil(n,sf)){
  const found=OILS.filter(([,p])=>new RegExp('\\b(?:'+p+')\\b').test(n));
  // Swedish compound names have an explicit commodity identity.
  if(!found.length){if(/olivolja/.test(n))found.push(['olive']);else if(/rapsolja/.test(n))found.push(['rapeseed']);else if(/solrosolja/.test(n))found.push(['sunflower']);}
  const mixed=found.length!==1||/\b(?:blend|mixed|mixture|misto|miscel|mistura|average)\b/.test(n);
  return ret('fats-nuts-seeds',mixed?unknown():exact(['olive','avocado','soybean'].includes(found[0][0])?100:0),'added-oil','Olio identificato come prodotto; nell’algoritmo aggiornato solo oliva, avocado e soia tra questi oli contribuiscono a FVL.',mixed?'oil:unknown':'oil:'+found[0][0],{logicalZeroFields:['protein','sugar','fiber'],logicalZeroReason:'Assenza compositiva stimata di proteine, zuccheri e fibre negli oli alimentari semplici, non ricavata arrotondando i grassi a 100.',logicalZeroSource:SOURCES.imputation});
 }
 if((/\b(?:separable fat|fat only|backfat|leaf fat|adipose tissue|fatty tissue|tallow|suet|kidney fat)\b/.test(n)||/\b(?:pork|beef|chicken|turkey|lamb|veal|mutton|goat|horse) (?:cured |thin )?fat\b/.test(n))&&!/\blean\b/.test(n)&&!COMPOSITE.test(n)&&!ADDED.test(n))return ret('fats-nuts-seeds',exact(0),'separated-animal-fat','Tessuto adiposo/grasso separato esplicitamente identificato; non è un taglio di carne descritto soltanto dalla percentuale di grasso.','fat:animal');
 // Processed seeds/nuts retain their own branch; “oil roasted” is not an oil.
 if(id&&/^(?:nut|seed):/.test(id.family)&&/\b(?:oil roasted|roasted in oil|dry roasted|ground|milled|flour|powder|roasted|salted)\b/.test(n)&&!COMPOSITE.test(n)&&!DRINK_WORD.test(n)&&!MILK_WORD.test(n)){
  const addedOil=/\b(?:oil|olio|oleo|olja)\b/.test(n),hasFvl=fvlSignals(n+' '+ingredients,'fats-nuts-seeds');
  return ret('fats-nuts-seeds',addedOil||hasFvl?unknown():exact(0),'processed-nut-seed','Frutta a guscio/semi come alimento principale; tostatura, macinazione o olio di cottura non lo trasformano in olio. Le aggiunte non quantificate restano ignote.',id.family);
 }
 if(/^(?:(?:cultured|yog(?:h?urt|ourt)) butter|butter with yog(?:h?urt|ourt))\b/.test(n)&&!COMPOSITE.test(n))return ret('fats-nuts-seeds',fvlSignals(n+' '+ingredients)?unknown():exact(0),'fermented-dairy-fat','Burro con componente lattiero-casearia fermentata: è un grasso da condimento, non yogurt al cucchiaio.','fat:butter');
 if((/^cream (?:table )?coffee\b/.test(n)||/\b(?:coffee cream(?:er)?|cream for coffee|coffee whitener|kaffegradde)\b/.test(n))&&!COMPOSITE.test(n))return ret('beverage',exact(0),'coffee-cream-beverage','Panna destinata al caffè: categoria bevande prevista dalla FAQ aggiornata.','dairy:coffee-cream',beverageMeta(food,n,'dairy:coffee-cream'));
 const spoonMatch=DAIRY_SPOON.exec(n),cheeseMatch=DAIRY_CHEESE.exec(n);
 const cheeseHead=cheeseMatch&&/^(?:(?:blue|white|hard|semi hard|soft|fresh|processed|spreadable|full fat|low fat|fat free|cream|creme|goats?|sheeps?|cows?|buffalo|reduced fat|light|aged|ripened|unsalted|salted) )*$/.test(n.slice(0,cheeseMatch.index));
 const compoundCheese=/^(?:salmon|herb|pepper|garlic|onion|horseradish) (?:cream )?cheese\b/.test(n);
 const isSpoon=spoonMatch&&!DRINK_WORD.test(n)&&(!cheeseMatch||spoonMatch.index<cheeseMatch.index);
 const isCheese=(cheeseHead||compoundCheese||sf==='cheese'||base.category==='cheese')&&!isSpoon&&!COMPOSITE.test(n)&&(!plainAnimal||compoundCheese||cheeseHead)&&!/\b(?:pasta|macaroni|spaghetti|tortelloni|rolls?|toast|baguette|smorgas|knackebrod)\b/.test(n);
 const isCream=DAIRY_CREAM.test(n)&&!isSpoon&&!isCheese&&!COMPOSITE.test(n)&&(!id||DAIRY_CREAM.exec(n).index<=id.index)&&!DRINK_WORD.test(n)&&!/\b(?:coffee cream|coffee creamer|cream for coffee|kaffegradde)\b/.test(n);
 if(isSpoon||isCheese||isCream){
  const plantMatch=/\b(?:almond|oat|coconut|soy|soya|soia|soja|cashew)\b/.exec(n);
  const plant=PLANT_ALT.test(n)||plantMatch&&!/\b(?:with|con|med|com)\b/.test(n.slice(0,plantMatch.index));
  if(plant&&!isCream)return ret('general',unknown(),'plant-dairy-alternative','Alternativa vegetale: non eredita le eccezioni dei latticini né percentuali dal vegetale d’origine.','composite:dairy-alternative');
  if(plant&&isCream)return ret('fats-nuts-seeds',/\b(?:coconut|cocco)\b/.test(n)?exact(0):unknown(),'plant-cooking-cream','Preparazione vegetale da cucina nella categoria grassi; non è latte o yogurt da bere.','composite:plant-cream');
  const category=isCheese?'cheese':isCream?'fats-nuts-seeds':'general';
  const family=isCheese?(CHEESES.find(x=>x.re.test(n))?.family||'cheese:generic'):isCream?'dairy:cream':/quark|kvarg|fromage frais|fromage blanc/.test(n)?'dairy:quark':'dairy:yogurt';
  const simple=plainDairy(n,ingredients),band=!simple&&!fvlSignals(n+' '+ingredients)&&!/\b(?:flavou?r(?:ed)?|fruit|filled|stuffed)\b/.test(n);
  return ret(category,simple?exact(0):band?zeroPointFvl(BASIC_BAND_REASON):unknown(),'dairy-product-identity',simple?'Latticino semplice identificato; specie del latte, scrematura e preparazione con latte intero non sono ingredienti FVL.':band?BASIC_BAND_REASON:'Latticino con ingredienti o aromatizzazione non determinati; quota FVL conservata come intervallo.',family,simple?{logicalZeroFields:['fiber'],logicalZeroReason:'Assenza compositiva stimata di fibre nel latticino animale semplice, verificata separatamente da eventuali ingredienti vegetali o fibre aggiunte.',logicalZeroSource:isCream?SOURCES.cream:family==='cheese:ricotta'?SOURCES.ricotta:SOURCES.imputation}:{});
 }
 if(base.category==='beverage'&&base.family==='dairy:milk'&&!plainAnimal&&(!liquidMilk||!plainDairy(n,ingredients)||/\b(?:drink|beverage)\b/.test(n))){
  const corrected={...base,fvl:unknown(),sweeteners:sweeteners(food,n,false,false),family:'beverage:unknown',ruleId:'milk-beverage-composition-unknown',reason:'Bevanda a base di latte con aromi o ingredienti non risolti: non eredita composizione, densità o assenza di dolcificanti del latte semplice.'};
  if(corrected.density?.estimated)delete corrected.density;
  return corrected;
 }
 if(base.excluded)return base;
 if(/^eggs? (?:pate|spread)\b/.test(n))return ret('general',fvlSignals(n+' '+ingredients)?unknown():zeroPointFvl(BASIC_BAND_REASON),'egg-preparation','Preparazione a base di uovo, distinta da un uovo semplice; la ricetta non autorizza assenze strutturali di nutrienti.','composite:egg');
 // The botanical origin of a spice, caper or isolated protein does not establish
 // eligibility for the FVL component (FAQ Appendix 1).
 const spice=/^(?:spices? )?(?:cinnamon|cannella|ginger|zenzero|nutmeg|noce moscata|allspice|cardamom|cloves?|chiodi di garofano|saffron|zafferano|turmeric|curcuma|cumin|cumino|vanilla|vaniglia|black pepper|white pepper|pepper black|pepper white|paprika)\b/.test(n);
 if((spice||/^capers?\b/.test(n)||/^(?:soy|soya|pea|rice|wheat) protein(?:s| isolate| concentrate)?\b/.test(n)||/^(?:seitan|wheat gluten)\b/.test(n))&&base.category!=='beverage'&&!COMPOSITE.test(n)&&!ADDED.test(n)&&!DRINK_WORD.test(n))return ret('general',exact(0),'non-fvl-culinary-plant','Spezie, capperi o frazione proteica vegetale identificata: trasformazione/gruppo escluso dalla componente FVL, senza azzerare fibre o proteine.',spice?'ingredient:spice':/^capers?/.test(n)?'ingredient:capers':'ingredient:plant-protein');
 // Ordinary cured ham/bacon are red-meat products unless another species or a
 // plant substitute is named. Generic sausage never supplies a fabricated species.
 const processedMatch=/\b(?:sausages?|meatballs?|meat loaf|meatloaf|luncheon meat|salami|salame|mortadella|chorizo|chourico|salsicci[ae]|salsicha|enchido|korv|falukorv|teewurst|fleischkaese|frankfurters?|wieners?|cocktail sausage|polpett[ae]|almondegas|pate|liver paste)\b/.exec(n);
 const curedMatch=/\b(?:bacon|ham|prosciutto|bresaola|pancetta|speck|jamon|jambon|presunto|skinka)\b/.exec(n);
 const processedMeat=processedMatch&&!/\b(?:with|and|con|com|med|breakfast|dinner|meal|pasta|macaroni|spaghetti|rolls?|corn dog|omelette|omelet|scrambled|eggs?|beans)\b/.test(n.slice(0,processedMatch.index));
 const cured=curedMatch&&!/\b(?:with|and|con|com|med|breakfast|dinner|meal|pasta|macaroni|spaghetti|rolls?|omelette|omelet|scrambled|beans|rice|potatoes|stew)\b/.test(n.slice(0,curedMatch.index));
 if((processedMatch||curedMatch)&&(PLANT_ALT.test(n)||/\bvegetarian\b/.test(n)))return ret('general',unknown(),'plant-meat-alternative','Alternativa vegetale alla carne: categoria generale, senza specie animale o percentuale FVL inventata.','composite:plant-protein');
 if((processedMeat||cured||sf==='meat'||plainAnimal)&&(!COMPOSITE.test(n)||plainAnimal)&&!PLANT_ALT.test(n)&&!DRINK_WORD.test(n)&&!/\b(?:and|with) (?:rice|pasta|noodles?|potatoes|vegetables)\b|\bmashed potatoes\b/.test(n)){
  const speciesText=n.replace(/\b(?:in|with|wrapped in) (?:(?:natural|edible) )?(?:pig|pork|sheep|lamb) (?:intestine|casing|skin)\b/g,'');
  const red=identities.some(x=>x.family.startsWith('meat:')&&x.re.test(speciesText))||sf==='meat'&&/^(?:not |notkott|gris |griskott|kalv |flask)/.test(n),white=identities.some(x=>x.family.startsWith('poultry:')&&x.re.test(speciesText))||sf==='poultry'||/\bpoultry\b/.test(n);
  const aquatic=id&&/^(?:fish|seafood):/.test(id.family)||/^(?:(?:fresh|frozen|cooked|fried|roasted|raw|grilled|smoked|breaded|battered) )*fish\b/.test(n);
  const fvl=fvlSignals(n+' '+ingredients)?unknown():processedMeat||cured||/\b(?:breaded|battered)\b/.test(n)?zeroPointFvl(BASIC_BAND_REASON):plain(n)?exact(0):unknown();
  if(red&&white||!red&&!white&&!cured&&!aquatic)return ret(null,fvl,'meat-category-candidates','Prodotto a base di carne senza quota documentata di carne rossa: verificare entrambe le categorie plausibili; soglia ufficiale ≥20%, specie non inventata.','meat:unspecified',{categoryCandidates:['general','red-meat']});
  const category=white&&!red||aquatic?'general':'red-meat';
  const family=id&&/^(?:meat|poultry|fish|seafood):/.test(id.family)?id.family:aquatic?'fish:generic':white&&!red?'poultry:generic':sf==='meat'&&/^not /.test(n)?'meat:beef':sf==='meat'&&/^(?:gris |flask)/.test(n)?'meat:pork':'meat:cured';
  return ret(category,fvl,'meat-product-identity','Prodotto di carne identificato come alimento principale, distinto dai piatti completi; ingredienti e specie espliciti sono mantenuti.',family);
 }
 // Correct a basic cereal/animal preparation for which the old “simple identity”
 // fallback chose a later almond, milk or cheese ingredient instead of the food.
 if(id&&/^(?:cereal|tuber):/.test(id.family)&&!DRINK_WORD.test(n)&&!MILK_WORD.test(n)&&!standaloneOil(n,sf)&&!COMPOSITE.test(n)&&base.category==='fats-nuts-seeds')return ret('general',plain(n)&&!fvlSignals(n+' '+ingredients)?exact(0):unknown(),'primary-starchy-product','Il cereale/tubero è il prodotto; gli ingredienti successivi non trasferiscono la categoria grassi.',id.family);
 // Additional base recipes use a disclosed band, never a percentage guessed
 // from the nutrient table. Filled/fruit dishes and soups keep the full interval.
 if(base.category==='general'&&base.fvl?.value===null&&RECIPE_BAND_FAMILY.test(n)&&!fvlSignals(n+' '+ingredients)&&!/\b(?:filled|stuffed|filling|savoury|savory|soup|salad|sauce|sandwich|pizza|wrap|with vegetables)\b/.test(n))return {...base,fvl:zeroPointFvl(BASIC_BAND_REASON),ruleId:'basic-recipe-fvl-band',reason:BASIC_BAND_REASON};
 // Catalogue headings can establish general culinary groups without claiming a
 // recipe percentage or assigning a letter here.
 if(base.category===null&&/\b(?:whey|siero|vassle|yeast|molasses|treacle|marshmallows?|fondant|fudge|toffee|candy|candies|liquorice|licorice|mustard|senap|cornstarch|arrowroot|cornflakes|sweetcorn flour)\b/.test(n)&&!PLANT_ALT.test(n))return ret('general',/\b(?:whey|yeast|molasses|treacle|cornstarch|arrowroot)\b/.test(n)&&!ADDED.test(n)?exact(0):unknown(),'culinary-product-family','Famiglia culinaria generale identificata; composizione numerica e ingredienti non sono ricostruiti.','ingredient:culinary');
 return base;
}
function classify(food){
 food=food&&typeof food==='object'?food:{};
 let result=classifyReviewed(food,classifyBase(food));
 if(result.excluded)return result;
 const n=words(food.officialName||food.name),ingredients=words(food.ingredients);
 if(result.fvl?.max===0&&ingredients&&fvlSignals(ingredients,result.category)){
  result={...result,fvl:unknown(),reason:result.reason+' Ingredienti dichiarati incompatibili con FVL zero: percentuale lasciata indeterminata.'};
  delete result.logicalZeroFields;delete result.logicalZeroReason;delete result.logicalZeroSource;
 }
 if(result.logicalZeroFields&&fibreEvidence(ingredients)){
  result={...result,logicalZeroFields:result.logicalZeroFields.filter(f=>f!=='fiber')};
  if(!result.logicalZeroFields.length){delete result.logicalZeroFields;delete result.logicalZeroReason;delete result.logicalZeroSource;}
 }
 if(result.logicalZeroFields&&ingredients&&(/^(?:oil:)/.test(result.family)&&/\b(?:sugars?|syrup|honey|proteins?|milk|flour|starch|pulp|fruit pieces|nuts?|seeds?)\b/.test(ingredients)||result.family==='ingredient:vinegar'&&!/^(?:(?:wine|red wine|white wine|cider|apple|distilled|spirit|alcohol) )?(?:vinegar|aceto|vinagre)(?: [0-9 .%]+)?(?: water)?$/.test(ingredients))){
  result={...result};delete result.logicalZeroFields;delete result.logicalZeroReason;delete result.logicalZeroSource;
 }
 if(result.family==='ingredient:sugar'&&/^(?:(?:white|refined|granulated|castor|caster|table) )*(?:sugar|sucrose|zucchero|socker)\b/.test(n)&&!ADDED.test(n)&&!ingredients&&!/\b(?:brown|raw|cane|beet|sweetener|icing|powdered|blend|mix|fortified|fibre|fiber|inulin)\b/.test(n))result={...result,logicalZeroFields:['protein','fat','saturatedFat','fiber'],logicalZeroReason:'Saccarosio/zucchero bianco semplice: assenza compositiva stimata di proteine, grassi, saturi e fibre; nessun valore del Master modificato.',logicalZeroSource:SOURCES.imputation};
 return result;
}

module.exports={VERSION,SOURCES,classify,sourceFamily,normalize:words};
