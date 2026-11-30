const DB_NAME = 'xiviot_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'dictionary';
const CACHE_KEY = 'palabras_raw_v1';

// Built-in emergency fallback words if palabras.txt is empty while being swapped
const FALLBACK_WORDS = `
agua aire alma alto amor arco arte aula azul bajo bala baro base beso bien boca boda bola bota
buey cabo cada caer cafe caja cala cama cana capa cara caro casa casi caso caza cebo ceja cena
cera cero cima cine cita club codo cola coma como cono copa coro cosa cruz cubo cuna cura dado
dama dato debe dedo deja dime dios dote duda duro echo edad ente faja fama faro fase fiel fila
filo fino foca foco fosa foto frio fuga fuma gafa gala gama gana gasa gato gema gira giro goma
gota gozo gris grua guia hace hada halo haya hela hilo hoja hola hora hoyo hule humo huye idea
iman inca isla izar jade jefa jefe jota judo juez jugo jura kilo kiwi laca lado lago lama lana
lapa lata lava lazo leal leer lema leon leva liga lija lima lino lira lisa liso liza lobo loco
lodo loma lomo lona loro losa lote loza lujo lupa luto maca maga mago maiz majo malo mama mano
mapa masa mata mayo maza meca meja mesa meta miel miga mina mira misa mito moda modo mofa mola
mono mopa mora moro mota moto mozo muda mudo mula mulo muro musa nabo nada nado nana nata nave
necio nena nene neto nido niño nodo nota nube nuca nudo nula nulo obra ocho ocio odio odre ojal
olas olor olla olmo onda onza oral orar orbe orca orla orno osar otra otro oval oveja paca paga
pago pais paja pala palo pana paño papa para paro pasa paso pata pato pavo pazo peca pelo pena
peña peon peor pera pero pesa peso peta pica pico piel pies pila pilo pino piña pipa pira pisa
piso pita pito plan poco poda polo poma pomo popa poro posa poso pota pote pozo puja pula puma
puna puño pupa pura puro puya raja rala ralo rama ramo rana rapa rara raro rasa raso rata rato
raya rayo raza real redo rega reja rema remo reno repo reta reto rezo rica rico rida rifa rima
riña risa rito riza rizo roba robo roca roda rojo rola roma romo ropa rosa rota roto roya roza
rozo rubi rudo ruga ruge ruin rula rulo ruma runa ruso ruta sabe saca saco saga saja sala sale
salo sana sano sapo saya sebo seca seco seda sede sega seis sema seno seña sepa sera seso seta
seto sexo sida sido sien siga silo sima sino sisa siso sito soba soda soga soja sola solo soma
sono sopa sora sosa soso sota soto soya suba sudo suma sumo sura suyo taba taco taja tajo tala
talo tama tana tapa tapo tara tasa tata taza tazo teca teja teje tejo tela tema temo tena teña
tera tesa teso teta tibo tifa tija tila tilo tima timo tina tino tiña tipa tipo tira tiro tisa
tita tiza toba toca toco todo tofu toga tola toma tomo tona tono topa tope topo tora toro tosa
tose toso tota toza trae tres trio tuba tubo tuca tuco tufo tula tuma tuna tuno tupa tupe tura
tusa tuta tuya tuyo ubre ufan unir unto urbe urde urge urna usar uvas vaca vado vaga vago vaho
vale valo vana vano vara vare varo vasa vaso vate vaya veda vega vela velo vena vera vero veta
veto veza vial vida viga vilo vina vino viña vira viro visa viso vita vito viva vive vivo voca
voga vola voto yaca yace yago yama yapa yate yaya yema yena yero yeso yodo yoga yola yuca yugo
zaca zafa zafo zaga zala zapa zape zapo zara zata zona zopa zora zote zuda zula zuma zumo zura
abajo abeja abono abril abrir abuso acaso acero acido acoso actor aguda agudo aguja ahora ajeno
alamo aldea aleta algas alias alijo aliso altar altor alude amado amago amaro amaso ambar ambos
ameba ameno amiga amigo amino ancha ancho ancla andar andas anden angel anglo anima animo anion
ansia antes antro anual anuda anula aorta apaga apana apaña apega apela apena apero apice apila
apnea apodo apoya apoyo apuro aquel arabe arada arado araña arbol arcar arcon arder ardid ardor
arduo arena arete argel argot arida arido aries arnes aroma arpia arpon arras arrea arria arroz
artes asado asilo asoma asomo aspar astro asume ataca ataco atado atajo ataud atico atina atiza
atlas atomo atona atono atras atril atrio atroz audaz audio augur aulla autor avala avalo avara
avaro aviar avida avido avion avisa aviso aviva axila ayuda ayudo ayuna ayuno azada azote azuca
babel babor bache bahia baila baile bajan bajar bajel bajio bajon balar balda balde baldo balsa
balso bamba bambu banal banca banco banda bando banjo bantu bañad bañar baños baque barba barca
barco barda bardo bario baron barra barro basal basca basta baste basto batan batea batel batir
baton baula bazar beata beato beber bedel beige belen belfo belga bella bello bemba bemol beoda
beodo berma berro berza besar betel betun bicha bicho biela bigas bilis billa bingo bioma biota
birla birlo bisel bitor bizca bizco bloca blues blusa boato bocal bocha boche bocho bocio bocon
bodon bofar bogar bohio boina bojar bolar boldo bolea boleo bolin bolla bollo bolon bolsa bolso
bomba bombo bongo bonus bonzo boque borax borda borde bordo borla borne borra borro bosta botar
botin boton boxeo boyar bozal bozon braca braga brama brasa brava bravo braza brazo brear breca
brega breña brete breva breve brezo brida briol brisa brizo broca broma brota brote broza bruja
brujo bruma bruno bruta bruto buaro bubon bucal buceo buche bucle budin buena bueno bufar bufeo
bufet bufon bugle buhos bujia bular bulbo bulla bulon bulto buque burda burdo burel burgo buril
burla burro busca busto buzon cabal caber cable cabra cabro cacao cacea cacha cache cacho cacto
cafre cagar caida caido caima caire cajas cajon calar calca calce calco calda caldo caler caliz
calla calle callo calma calme calmo calor calva calvo calza calzo camal cameo camio camon campa
campo canal canas canda cande cando canea caney canga canje canoa canon cansa canta cante canto
cañal cañar cañas cañon caoba capaz capea capel capeo capia capon capta capuz caqui carao caray
carba carca carda cardo carea careo carey carga cargo caria cariz carme carne caron carpa carpo
carro carta casar casba casca casco casia cason caspa casta casto catar cateo catin caton catre
cauce cauda causa cauta cauto cavar cavia cazar cazon cebar cebil cebon cebra ceceo ceder cedro
cegar ceiba ceibo cejar celar celda cella cello celta cenal cenar cenca cenco cenit censo ceñir
cepas cepti ceras cerca cerco cerda cerdo cerea cereo cerio cerna cerne cerra cerro cesar cesio
cesta cesto cetro ceuti chaco chafa chala chalo chama chamo chana chano chapa chapo chata chato
chava chavo chaza checa checo chela chelo chepa chera chero cheto chiad chica chico chida chido
chifa chile chimo china chino chipa chipe chira chisa chist chita chito chiva chivo choca choco
chofe chola cholo chopa chope chopo chora choro chota chote choto choya choza chozo chufa chula
chulo chuño chupa chupe chupo churo chuta chuto chuza chuzo ciato cicla ciclo cidra cidro ciega
ciego cielo cieno cifra cigua cilio cilla cimba cinco cinta cinto circo cirio cirro cisca cisco
cisma cisne citar civil clama clamo clara claro clase clava clave clavo clema clero clica clima
clisa clone clono clora cloro clown clube coana coati cobla cobra cobre cobro cocar cocer cocha
coche cocho cocuy codal codeo codex codon coeva coevo cofan cofia cofin cofre coger coima coime
coipo coito cojea cojin cojon colar colca colea colga colin colla colma colmo colon color colpa
colza comal comba combo comer comic compa conca conde conga congo conta coñac coñea coñon copal
copar copea copeo copia copin copla copon copra copta copto coque coral coran corbe corca corda
corea coreo coria corla corma corno corpa corps corre corro corsa corse corso corta corte corto
corva corvo corza corzo cosca coser cospe costa coste costo cotar cotin coton coyol crack craso
crear crece credo creer crema crepa crepe creso creta criar criba cribo crida crina croar croma
cromo crono cross croto cruce cruda crudo cruel cruja cruor cruza cuaco cuaja cuajo cuape cuasi
cuate cuati cubil cubra cubre cucar cucha cucho cueca cuece cuela cuero cuete cueva cueza cuica
cuico cuida cuido cuija cuina cuita cular culea culpa culto cumba cumbe cumbo cunad cunar cunda
cunde cunea cuñad cuñar cuños cuota cuple cupon curar curda curdo curia curie curio curro curry
cursa curse curso curta curte curto curul curva curvo cusir cusma cutio cutir cutis cutre cuzma
dable dacha dacia dacio dadas dador dahir daifa dalgo dalia dalla dalle damao danza dañar daras
dardo darga datar dauco debda debed deber debil debla debut decae decir decor dedal dedeo dedil
deesa dejar delga delio delta demas dende densa denso denta derbi desca desde desear desga detal
deuda deudo dezma diada diado diana diaño dicaz dicha dicho dicta dicto diego dieta digan digna
digno dijes dilui dimir dinar dinde diodo diosa dique disco dista diuca divan dobla doble doblo
docil docta docto dogal dogma dogre doler dolor domar dombo donar donde doneo dopar doral dorar
doria dorio dormi dorna dorso dosel dosis dotal dotar dotor dovio draba draga drago drama drena
dreno drino driza droga drogo drupa drusa dubda dubio ducal ducha ducho ducto dudar duela duelo
dueña dueño dueto dular dulce dulia dumir dunda dundo dupla duplo duque durar duros ebano ebria
ebrio echar edema edila edita edito edrar educa educe edujo efebo efeta efeto eforo egena egeno
egida ejido ejion ejote elata elato elche elegi elemi elena elepe eleto eleva elfos elide elige
elija elite ellas ellos elote elude emana emita empos emula emulo enana enano encia eneal enema
enero enoja enojo enria entra entre entro enula enves envia envio eolia eolio epale epata epica
epico epoca epoda epodo epoxi equis eraje erbio ercer erebo ergio ergui erial erice erige erina
eriza erizo ermar eroga errar error eruto escay escoa esmog esnob espia esqui estar estay ester
estil estio estol estor estoy estro esula etano etapa etica etico etilo etimo etnea etneo etnia
etola etolo etusa eubea eubeo euros evade evita evito evoca exida exige exila exilo exima exime
eximo exito exodo exora expia expon extra exuda fabla fabro facer facha facho facil facon facto
faena fagos fagot faina faino fajar fajea fajin fajol fajon falaz falca falce falda falla falle
fallo falsa false falso falta falte falto falua fanal fango fañar faqui farad farda fardo faria
fario farol faron farpa farra farro farsa farte fasto fatal fator fatua fatuo fauna fauno favor
faxea febea febeo feble fecal fecha fecho feeza feliz felon felpa felpo femar femur fenal fenda
fenix fenol feral feraz feria ferio ferir fermi feroz ferra ferro ferry festa fetal feten fetor
fetua feuca feudo feura fiaca fiana fibra ficar ficha ficho ficus fidel fideo fiero fifar figle
figon fijar fijon filar filet filfa filia filin filis fillo filma filme filmo filon fimia final
finar finca finco finge finir finta finto fique firma firme firmo fisco fisga fista fisto fizar
fizon flaca flaco flama flash flato flava flavo fleco fleja fleje flema fleta flete fleto flexo
flipe floja flojo flora flota flote floto fluir flujo fluor fluya fobia focal focha focio fofas
fogon foisa folio folla follo foluz fomes fonda fondo fonil fonio fonje foque foral forca forja
forjo forma formo forno forra forro forte forum forza fosal fosar fosca fosco fosil fosor foton
fovea frada frade fraga frase frece fredo frega freir frena freno freon fresa freso freta freto
freza frica frigo friki frior frisa friso frita frito froga frota frote fruir fruna fruta fruto
fruya fucar fuchi fucia fudre fuego fuera fuere fuero fuesa fuese fuete fufar fugar fugaz fugir
fuina fular fulge fulla fumar fumon funca funda funde fundo funge fuñar furia furor furto fusca
fusco fusil fusor fusta fuste fusto futil futon futre gaban gacel gacha gache gachi gacho gafar
gafea gaita galan galce galea galeo gales galga galgo galio galla gallo galon galop galua gamba
gamma gamon ganar ganga gansa ganso ganta gante gañan gañil gañin gañir gañon garay garba garbo
garfa gario garla garma garpa garra garro garua garza garzo gasea gason gasta gasto gatea gauda
gaulo gausa gauss gavia gayar gazna gelan gelfe gemir genio genol gente geoda geodo gerbo gesta
gesto ghana gibao gibar gibon giga gilva gilvo ginea girar giste glase glayo gleba glera glide
glifo globo glosa gloso gluma gneis gnomo gobio gocha gocho godeo gofio gofra gofre golea golfa
golfo golfs golpe gomel gomer gomia gonce gongo gorda gordo gorga gorja gorma gorra gorro gotea
goteo goton gozar gozne gozon graba grabo grada grade grado grafo graja grajo grama gramo grana
grand grano grant grapa grapo grasa graso grata grato grava grave gravo greba greca greco greda
green grelo greno greña grial grida grifa grifo grija grill grima gripa gripe gripo grisa grisu
grita grite grito groar grogs grojo gromo grosa groso gruir gruja grumo gruña gruño grupa grupi
grupo gruta gruya guabo guaca guaco guado guaja guaje guala guama guamo guano guapa guape guapo
guara guare guaro guasa guaso guata guate guato guaya guayo gubia guera guero gueto guiar guida
guido guifa guija guijo guila guilo guina guino guiña guiño guion guipa guipo guira guiri guiro
guisa guiso guita guito guiye gulag gular gulay gules gumia gurda gurdo gurus gusta gusto guzga
guzgo guzla habar haber habia habil habiz habla hable hablo habon hacan hacer hacha hache hacho
hacia hadar hafiz haiga halar halda halla hallo halon hamez hampa hampo hanzo hapax harba harca
harda harem haren haria harma haron harpa harre harta harto hasta hatea hauto havar hayal heben
hebra hecha hecho heder hedor helar helea helio helor henal henar hende henil henna henry heñir
herba heria heril herir herma heroe herpe herra herro hertz hervi hespa heteo hevea hiato hicso
hidra hieda hiede hiedo hiela hiele hielo hiena hiera hiere hielo higui hijoa hilar hilio himen
himno himpa hinca hinco hindi hindu hipar hiper hippy hirco hirma hisca hispa hitar hiton hiyab
hocar hogar holan holco holea holga holla hollo honda hondo hongo honor honra honre honro hopar
hopea hoque horca horco horda horma horna horne horno horra horro hosca hosco hospa hoste hotel
hoyar hozar huaca huaco huaje huasa huaso hucha hucho hucia hueca hueco huego huela huele huelo
huera huero huesa hueso hueva huevo huida huido huifa huila huilo huira huiro hular hulea hulla
hulte humar humea humil humor humus hunda hunde hundo huñar hurga huron hurra hurta hurte hurto
husar husma husmo hutia ibera ibero ibice icaco ichal icono ictus ideal idear ideay idish idolo
ignea igneo igual iguar ijada ijuju ilave ileon ilesa ileso ilion ilota iluda ilude iludo ilusa
iluso imada imago imana imano imbui imela imita imito impar impia impio impla imple implo impon
inane incoa index india indio ingle ingon ingre inope input insta inste insto inter invar irada
irado irani irene irgue iride irisa iriso irrui irupe isbas islam islan isleo isoca istmo itala
italo items itera itero itria itrio itzaj izada izado izote jable jabon jabra jacal jacer jacha
jacta jacte jacto jadea jadeo jadia jaece jaena jaeno jagua jaiba jaima jajay jalar jalda jalde
jaldo jalea jaleo jalma jalon jamar jamba jambo jamon japon jaque jaral jarba jarca jarda jarra
jarro jasar jaspe jateo jatib jauda jaudo jauja jaula jauta jauto jayan jazan jedar jeito jejen
jeliz jemal jeque jerbo jerez jerga jerpa jetar jetea jeton jibia jifia jigue jijeo jimar jimia
jimio jinda jiñar jiote jipia jirel jiron jisca jitar jobar jocha joche jocho jocon joder jodon
jofor jolin jondo jonia jonio jopar jopea jorco jorfe jorga jorge jorro joule joven joyel joyon
juana jubon judas judea judia judio juega juego juera jueza jugar jugue jujea julia julio jumar
jumil junco junio junta junte junto junza juñir jupon jurar jurco jurel justa juste justo jutia
juvia juzga juzgo kakis kappa karma karst kayak kebab kefir kendo kenia keper kepis kilim kirie
koala kohol koine kopek kurda kurdo labeo labia labil labio labor labra labre labro lacar lacea
laceo lacha lacho lacia lacio lacon lacra lacre lacro lacta lacto ladea ladeo ladon ladra ladre
ladro lagar lagua laica laico laida laido lamba lamed lamer lamia lamin lampa lampo lanar lance
landa lande lando langa lanka lanza lanzo lañar lapiz lapon lapsa lapso laque larda lardo larga
largo larra larva lasca lasco laser lasta lasto lasun lataz latea latex latir laton lauda laude
laudo launa laura lauro lauto lavar laxar layar lazar lecha leche lecho ledon legal legar legon
legra legro legua leida leido leila leima lejia lejio leman lembo lempa lempo lemur lenca lenon
lenta lente lento leñar leona lepra lerda lerdo lesea leseo lesna lesta leste lesto letal letea
leteo leton leuda leude leudo levar lezda lezna lezne liana liaza libar liber libia libio libon
libra libre libro liceo lichi licia licio licor licua licuo lidia lidio lidon liega liego lieva
ligar light ligio ligon ligur lijar lilac lilao lilio limar limbo limen limon linao linar lince
linda linde lindo linea lineo linfa linio linon liosa lioso lipes lipis lipon liria lirio liron
lisia lisio lisis lisol lista liste listo litar litio litis litre litro lituo liuda liudo livor
llaca llaga llago llama llame llamo llana llano llapa llapo llave lleca lleco llega llego llena
llene lleno llera lleva lleve llevo llora llore lloro llosa llove loable lobby lobea local locea
locha loche locro lodon lodra logar logia logis logos logra logre logro loica loina loino lolio
lomba lombo lomea lonco longa longo lonja lorza losar lotea lotos luzca lycra mable macal macar
macea maceo macha mache machi macho macia macis macla macon macro macua mador madre maeña maeño
maesa maese maeso mafia magia magin magma magna magno magon magra magro mague mahon maido majal
majar majea malar malea malla malle mallo malon malta malva mamar mambo mamey mamia mamon mamut
manal manar manca manco manda mande mando manea maneo manga mango mania manir mansa manso manta
manto manus mañea maoma maori mapea maque maqui marca marco marea mareo marga margo maria marlo
maron marra marre marro marsa marso marta marte marzo masar masca masco masea masia maslo mason
maste matanza matar matea matiz maton matul maula maule maura maure mauro mayal mayar mayea mayor
mazna mbaya meada meado meaja meana meano meato mecer mecha meche mecho media medio medir medra
medre medro meiga meigo mejer mejor melar melca melga melgo melis mella melle mello melon melsa
melva memez menar menda menea meneo menge menor menos mensa menso mensu menta mente menti mento
meona mequi merar merca merey mergo merla merlo merma merme mermo merol mersa mesar mesma mesmo
meson mesta mesto metal meter metra metro meyor miaja mialo micer micha miche micho micra micro
miedo miela migar migra migro milan milla millo milpa mimar minal minar minaz minga mingo minia
minio minue mioma miona miope mirar mirla mirlo miron mirra mirto mirza misal misar misia misil
misio misma mismo mista misto mitad mitan mitin miton mitra mitro miura mixta mixto moble mocar
mocea mocha moche mocho mocil modal modem modio modus mofar mogol mogon mohin mohur mojar mojel
mojil mojon molar molda molde moldo moler molla molle molon molsa molso momea momia momio monda
monde mondo monea monfi monga mongo monis monja monje monra monse monta monte monto mopan
moral morar morbo morca morde morea moreo morfa morfo morga moria morir morma morro morsa morse
mosca mosco mosen mosto motea motel motil motin moton motor mover movil moxte mudad mudar mudez
mueca muela mueve mufla mufti mugar mugil mugir mugle mugor mugre muido mujer mujol mular muleo
mulla mulsa mulso multa multe multo mundo muñir muñon mural murar murga muria murri murta murto
musar musca musco museo musga musgo musir musli muslo mutar mutis mutra mutua mutuo nabab nabal
nabar nabla nacer nacha nacho nacre nadal nadar nadie nadir nafra nafta nagua nahoa nahua naife
naifs naipe naire nalca nanay nance nanea nansa nansu nanta napea napeo naque narco nardo nares
nariz narra narre narro nasal natia natio natri nauta naval navio nebel nebli nebro necea necia
necio negar negra negro negus neldo nemea nemeo nemon nenia neron nesga neuma nevar niara niazo
niche nicho nicle nicol nidal nidia nidio niega niela nielo nieta nieto nieve nigua nilad nilon nimba
nimbo nimia nimio ninfa ninfo ninja ninot niñea niñez nioto nipis niple nipon niqui niste nitor
nitra nitro nival nivea nivel niveo nixte nobel noble nobuk noche nocir nocla nodal noema nogal
nolis nolit nomas nomon nonio nopal noque noray noria norma normo norte notar notro noval novar
novel novia novio nubia nubil nubio nubla nuble nublo nuche nucir nuera nuesa nueso nueva nueve
nuevo nueza numen nunca nuñoa nutre ñandu ñanga ñango ñaque ñecla ñenga ñengo ñeque ñinga ñique
ñisca ñizca ñocha ñoclo ñonga ñongo ñoñez ñoqui ñorbo ñublo ñurda ñurdo ñusta oasis obelo obesa
obeso obice obito oblea obrar obron obsta obten obvia obvio ocaso ocelo ocena ochio ociar ocles
oclui ocote ocrey ocuje oculo ocume ocumo ocupa ocupo odeon odiar oeste ofita ogaño ohmios oible
oidio oidor oigan oirias oislo ojala ojead ojear ojeos ojera ojete ojito ojiva ojosa ojoso ojota
ojuda ojudo olear oler olla olnar olote olura omani omaso omega omero omeya omina omino omisa
omiso omite omiti omito omoto oncea onceo ondea ondeo ondra onice onoto opaca opaco opada opado
opalo opera opere opero opila opima opimo opina opine opino opone optar opuse oraje orales
orate orden oread orear oreja orero orfre orgia oribe orina orine orino oriol orive orlar ornar
oroya orsay oruga orujo orzar osada osado osaje osera osero oseta osmio ososa ososo ostia ostra
ostro osuda osudo osuna osuno otate otear otero otoba otoño ovala ovalo ovario oveja overa overo
ovido ovina ovino ovnis ovolo ovosa ovoso ovula ovulo oxear oxida oxide oxido ozena ozona ozono
pacae pacay pacer pacha pacho pacon pacta pacte pacto padel padre pafia pafio pagar pagel pagro
pagua pahua paico paila paime paina pairo paisa pajea pajel pajil pajla pajon pajuz palay palca
palco palea paleo palia palio palla pallo palma palme palmo palon palor palpa palpo palta palto
pamba pampa pamue panal panca panco panda pando panel paneo panga panji pansa panti panty panul
panza pañal pañil pañol papal papar papaz papea papeo papin papon papua papus paral parao parar
parca parce parco parea pared parel pareo pargo paria parir paris parka parla parle parlo parne
paron parpa parra parro parsi parte parto parva parvo pasar pasco pasea paseo pasil pasma pasmo
paspa pasta paste pasto patan patao patea pateo pater patin patio paton pauji paula paulo pausa
pause pauso pauta pauto paves pavia pavon pavor paxte payar peaje peala peana peaña pebre pecar
pecha pecho pecio pecta pedal pedir pedro pegar pegon peina peine peino pejin pelar pelde pelea
peleo pelis pella pello pelma pelon pelta pelvi pemon penal penar penca penco pende penis penol
pensa penso peñol peñon peona peora pepla peplo pepon peque peral perca perde perla perna perno
perol perra perro persa perta pesar pesca pesco pesga pesia pesol pesor peste pesto petar peter
peuco peumo pezon piafa piano piara pibil pibon pical picar picea piceo picha piche pichi picho
picia picon picor picuy pidon piejo pieza pifia pigra pigre pigro pigua pihua pijin pijuy pilar
pilca pileo pilin pilla pille pillo pilme pilon pinal pinar pince pinda pinga pingo pinna pinol
pinta pinte pinto pinza pinzo piñal piñon piojo piola piolo piona pipar pipia pipil pipon pique
piral pirar pirca pirla piron pirra pirul pisar pisca pisco pison pispa pista piste pisto pital
pitar pitea piteo pitia pitio piton piula piune piure pivot pixel pizca pizco pizza placa place
plaga plago plana plano plata plato playa playo plaza plazo plebe pleca plena pleno pleon plepa
plexo plica plisa plomo plugo pluma pobla poblo pobre pocha pocho podal podar poder podio podon
podre poema poeta poino poisa poise polar polca polco polea poleo polio polir polis polka polla
pollo polvo pomar pomez pompa pompi pompo ponci poner poney pongo ponto popar popel popti porco
porga porno porra porro porta porte porto posar posca posea posee posma posmo poson posta poste
potar potra potro poyal poyar pozal pozol prado prana prava pravo praza prear preda preña presa
preso prest preve preza prima prime primo prion prior prisa priva prive privo proal proas proba
probo proco proel profa profe prois proiz prole prona prono prora prosa pruna pruno psoas puber
pubes pubis pucha pucho pucia pudor pudre puede pufo pugil pugna pugno pujar pulga pulir pulla
pulpa pulpo pulsa pulse pulso pumba punar punce punga punge punir punki punta punte punto punza
punzo puñal puñar pupar pupus purea purga purin purre puspa putal putas putea puton puyar puyon
puzle puzol quark queda quede quedo queja queje quejo quema queme quemo quena quepa queso quien
quier quija quijo quila quilo quima quimo quina quino quiña quipa quipu quisa quise quiso quita
quite quito quitu quivi quiza rabal rabea rabel rabia rabio rabon racea racel racha racor radal
radar radia radio radon rafal rafea rafia ragua rahez raice raida raido raiga raijo rajar rajon
ralba ralea ralla rallo rally ralva ramal ramea ramio ramon rampa randa rango rapar rapaz rapel
rapeo rapta rapte rapto raque rarea rasar rasca rasel rasga rasgo raspa raspe raspo rasta ratea
ratio raton rauca rauco rauda raudo rauli rauta rayar rayon razar razia razon reaja reajo reala
reata reato rebla rebol rebus recae recel recia recio recle recre recta recto recua redar redel
redil redol redor redro refez regar regia regio regir regla reglo rehaz rehen rehui rehus reido
reila reina reino rejal rejin rejon rejus relax relee relej reloj relsa relso relva remar renal
renca renco renda rengo renil renio renta rente rento reñir reoca reojo repon repta repto resal
resma resol respe resta reste resto retal retar reten retin retor retro reuma reuna reune reuno
revea reven rever reves reyar rezno rezon riada riata ricia ricio riego riela rielo rifar rifle
rigil rigor rigua rilar rimar rimel rinde ringa riñon rioja ripia ripio risca risco rispa ritmo
riton rival rizal rizar rizon roana roano robar robda robin robla roble roblo robot robra robre
rocea rocha roche rocho rocia rocin rocio rodal rodar rodea rodeo rodia rodil rodio roela roete
rogar roida roido roiga rojal rojea rojez rolar rolda roldo roleo rolla rollo roman rombo romea
romeo romin rompe ronca ronce ronco ronda ronde rondo ronza roñar ropon roque rorar rorro rosal
rosar rosca rosco rosea rosjo roson rosta rosto rotal rotar roton royas rozar rozna rozno rozon
ruana ruano rubea rubeo rubia rubin rubio rublo rubor rubra rubro rucar rucha rucho rucia rucio
rueca rueda ruede ruedo ruega ruego ruejo rueño rufon rugar rugby rugir ruido ruina ruino rular
rumba rumbo rumia rumio rumor runga ruñar rupia ruque rural rurru rusco rusel rusia ruste rutel
sabea saber sabeo sabia sabio sabir sable sabor sabra sacar sacha sacho sacia sacio sacon sacra
sacro saeta saeti safir sagaz sajia sajon salar salaz salce salda saldo salea salep salir salla
salma salmo salol salon salpa salsa salso salta salte salto salud salva salve salvo saman samba
sambo samia samio sampa sanar sanco sanea sango sanie sanja sansa sanso santa santo sapea saque
sarao sarda sarde sardo sarga sargo saria sarna sarro sarta sarza sarzo sasal saten satin satis
sauce sauco saudi sauna savia saxea saxeo sayal sayon sazon secar secon secta secua sedal sedan
sedar sedea segar segri segui segun segur seibo seico seise sella selle sello selva semen semis
senda senil sensa senso senta seora sepia septo serba serbo seria serie serio serna seron serpa
serra serro servi sesen seseo sesga sesgo sesil sesma sesmo setal sexar sexma sexmo sexta sexto
shuar siamo sibar sibil siclo sidra siega siena siesa sieso siete sifon sifue sigla siglo sigma
signa signo sigua silba silbo siles silex silfo silga silla silva simia simil simio simon simpa
simun singa sioux sique sirga sirgo siria sirin sirio sirle sirte sisal sisar sisca sisea siseo
sisia sismo sison sitar sitia sitio situa situo soasa sobao sobar sobeo sobon sobra sobre sobro
socaz soche socia socio socol sodio soeza sogun solad solar solaz solda solea soleo soler solfa
solia solio solla sollo solta somas somos sonar sonda sonde sondo sonia sonio sonsa sonso sonta
sonto soñar sopar sopea sopie sopla sople soplo sopon sopor sorba sorbe sorbo sorce sorda sordo
sorgo sorna soror sorra sosal sosar sosia sotar sotil sotol sovoz sport spray stand stock suaba
suabo suata suato suave suazi subir subte suche sucia sucio sucre sudar sudor sueca sueco suela
suele suelo suena suene sueno sueña sueñe sueño suero suevo sufle sufre suido suita suite suiza
suizo sulco sulla sulky sumar sumir sumun sunca sunco super supia supra sural surca surco surda
surde surdo surge surte sushi susto sutil suzon tabal tabea tabes tabla table tablo tabon tabor
tacar tacea tacha tache tacho tacon tacto tafia tafon tafur tagua tahur taifa taiga taima taimo
taina taino taipa taira taire taita tajar tajea tajeo tajin tajon talar talco talea taled talgo
talin talio talla talle tallo talma talon talpa talud tamal tamba tambo tamil tamiz tampa tamul tanca
tanda tanga tange tango tanka tanor tanta tanto tanza tañar tañer tapar tapea tapeo taper tapia
tapie tapin tapio tapir tapis tapiz tapon taque tarar taray tarca tarco tarda tarde tardo tarea
tarin tarja tarje tarma tarot tarra tarro tarso tarta tasca tasco tasia tasio tasis tasto tatay
tauca tauco taula tauro taxon tazar tazon teame tebea tebeo techa techo tecla teclo tecol tedio
tefea tefeo tefia tegeo tegua tegue tehul teina tejar tejer tejia tejon telar telex telon temar
temer temor tempo tenaz tenca tende tenez tenia tenis tenor tensa tense tenso tenta tento tenue
teñir teosa teoso tepes teque terca terco terma termo terna terne terno tersa terse terso tesar
tesis tesla teson testa teste testo tetar teton tetra tetro texto tiaca tiara tibia tibio tibor
tiene tiesa tieso tifon tifus tigra tigre tigua tigue tilda tilde tilia tilin tilla tillo tilma timar
timba timbo timol timon timpa tinca tinea tineo tinge tinta tinte tinto tipeo tiple tipoi tipoy
tique tiqui tirar tiria tirio tiron tirro tirso tirte tisis tiste titan titea titeo titil titis tizna
tizne tizno tizon tlaco tobar tocar tocha toche tocho tocia tocio tocon tocte todia toesa tofus
tojal tolda toldo tolla tollo tolmo tolon tolva tomar tomin tomon tonal tonca tondo tonel toner
tonga tongo tonta tonto topar topea topeo topia topil topon toque toqui toral torax torca torce
torco torda tordo torea toreo torga toril torio tormo torna torne torno toron torpe torra torre
torro torso torta torva torvo tosca tosco toser tosta toste tosto total totem totol tours tozar
traba trabe trabo traca trace traer trafa traga trago traje trajo trama trame tramo trapa trape
trapo traro trata trate trato travo traza trazo trebo trece trefe treja trema treme tremo trena
treno trepa trepo treta trial tribu trice triga trigo trile trina trine trino tripa tripe trisa
triza troco troja troje trojo trola trole trona trone trono tropa tropo trota trote troto trova
trovo troya troza trozo truca truco trufa truja trusa trust tuani tubey tucan tucia tucun tudel
tueca tueco tuera tuero tufea tuina tular tulio tulla tullo tulpa tumba tumbe tumbo tumor tunal
tunar tunca tunco tunda tunde tundo tunea tuneo tunes tunjo tunta tupin tupir turar turba turbe
turbo turca turco turma turna turne turno turra turro tusar tusca tusco tutear tutia tutor tutsi
tuzon ubicar ucase uebos ufano ujier ujule ulaga ulala ulano ulema ultra ulula umbra umbro umero
unica unico unida unido union untar uñada uñado uñate uñazo uñero uñeta uñosa uñoso upupa urape
urato urdir urgir urica urico urubu urucu uruga usaje usier usina usted usual usura utero uvada
uvate uvera uvero uviar uvula vacar vacua vacuo vadar vadea vadeo vagar vagon vahos vaida vaina
vajea valar valer valga valia valla valle valon valor valsa valse valso valua value valva vamos
vampa vanea vapor varal varar varea vareo varga varia varie vario variz varon vasar vasca vasco
vasta vasto vatio vecen vedar vejar vejez velar velay veliz vello velon veloz venal vence venda
vende vendo venga venia venir venta vente vento venus venza veraz verba verbo verda verde verga
verge veril verja verme vermu versa verse verso veste vetar vetea veteo veton vezar viada viaja
viaje viajo viale viario vibra vibre vibro vicia vicie vicio victo vidal video vidon vidro vieja
viejo viene viesa vigia vigie vigio vigor villa vinal vinar vinco vinda vinta viola viole violo
viral virar virgo viril virio virol viron virus visar visco visea viseo visir vison visor vista
viste visto vital vitor vitre viuda viudo vivac vivar vivaz vivez vivir voace vocea voceo vodca
vodka voila volar volea voleo volon volts volva volve vomito voraz vosea voseo votar votri vuela
vuele vuelo vuesa vueso vuelve vuelvo vuestro vulgo vulto vulva vusco weber xecas xenon xinca xiote
yacal yacer yacio yacon yagua yaiti yamao yambo yampa yanga yanta yante yanto yaque yaqui yarda
yarey yedgo yedra yegua yelgo yelmo yente yeral yerba yerga yergo yerma yermo yerna yerno yerra
yerre yerro yersi yerta yerto yerva yervo yesal yesar yesca yeson yezgo yidis yihad yodado yogar
yogui yogur yonda yondo yonis yucal yucpa yumba yumbo yunga yunta yunto yuyal zabra zabro zacea
zafar zafia zafio zafir zafon zafra zafre zagal zaina zaino zajon zalba zalbo zalea zaleo zalla
zamba zambo zampa zampe zampo zanca zanco zanga zanja zanje zanjo zapar zapea zaque zarbo zarca
zarco zarda zarja zarpa zarpe zarpo zarza zarzo zasca zebro zejel zenda zendo zenit zoclo zofra
zoilo zoizo zolle zombi zompa zompo zonal zonda zonta zonto zonza zonzo zopas zoque zorra zorro
zotal zotol zuavo zubia zueca zueco zuela zuiza zulla zumba zumbe zumbo zunza zuñir zupia zurba
zurce zurda zurdo zurea zureo zurra zurre zurro zuzar zuzon
`;

export interface DictionaryData {
  allWords: string[];
  allSet: Set<string>;
  byLength: Map<number, string[]>;
  setByLength: Map<number, Set<string>>;
  byPrefix2: Map<string, string[]>;
  byPrefix1: Map<string, string[]>;
  totalCount: number;
  preserveEnie: boolean;
}

class DictionaryService {
  private rawText: string | null = null;
  private cache: Map<boolean, DictionaryData> = new Map();
  private loadingPromise: Promise<string> | null = null;

  public normalizeWord(input: string, preserveEnie = true): string {
    const trimmed = input.trim();
    if (!trimmed) return '';
    // Preserve Ñ/ñ before NFD stripping
    const ENIE_TOKEN = '\u0000';
    let s = trimmed;
    if (preserveEnie) {
      s = s.replace(/[ñÑ]/g, ENIE_TOKEN);
    }
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (preserveEnie) {
      s = s.replace(new RegExp(ENIE_TOKEN, 'g'), 'Ñ');
    }
    return s.toUpperCase();
  }

  private openDB(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async readFromIDB(): Promise<string | null> {
    const db = await this.openDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(CACHE_KEY);
        req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async writeToIDB(text: string): Promise<void> {
    const db = await this.openDB();
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(text, CACHE_KEY);
    } catch {
      // Ignore IDB write failures
    }
  }

  private async loadRawText(): Promise<string> {
    if (this.rawText) return this.rawText;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      let text = '';
      try {
        const response = await fetch('./data/palabras.txt');
        if (response.ok) {
          const fetched = await response.text();
          if (fetched && fetched.trim().length > 20) {
            text = fetched;
            void this.writeToIDB(text);
          }
        }
      } catch {
        // Offline or fetch error -> fallback to IndexedDB
      }

      if (!text) {
        const cached = await this.readFromIDB();
        if (cached && cached.trim().length > 20) {
          text = cached;
        }
      }

      if (!text) {
        text = FALLBACK_WORDS;
      }

      this.rawText = text;
      return text;
    })();

    return this.loadingPromise;
  }

  public async getDictionary(preserveEnie = true): Promise<DictionaryData> {
    const existing = this.cache.get(preserveEnie);
    if (existing) return existing;

    const raw = await this.loadRawText();
    const lines = raw.split(/[\r\n\s]+/);
    const validPattern = preserveEnie ? /^[A-ZÑ]+$/ : /^[A-Z]+$/;

    const allSet = new Set<string>();
    for (const line of lines) {
      const normalized = this.normalizeWord(line, preserveEnie);
      if (normalized.length >= 2 && validPattern.test(normalized)) {
        allSet.add(normalized);
      }
    }

    // Ensure fallback words are always merged if user's file is sparse
    if (allSet.size < 100) {
      for (const line of FALLBACK_WORDS.split(/[\r\n\s]+/)) {
        const normalized = this.normalizeWord(line, preserveEnie);
        if (normalized.length >= 2 && validPattern.test(normalized)) {
          allSet.add(normalized);
        }
      }
    }

    const allWords = Array.from(allSet);
    const byLength = new Map<number, string[]>();
    const setByLength = new Map<number, Set<string>>();
    const byPrefix2 = new Map<string, string[]>();
    const byPrefix1 = new Map<string, string[]>();

    for (const len of [4, 5, 6, 7, 8]) {
      byLength.set(len, []);
      setByLength.set(len, new Set<string>());
    }

    for (const word of allWords) {
      const len = word.length;
      if (len >= 4 && len <= 8) {
        byLength.get(len)!.push(word);
        setByLength.get(len)!.add(word);
      }
      if (len >= 3) {
        const p2 = word.slice(0, 2);
        const p1 = word.slice(0, 1);
        let list2 = byPrefix2.get(p2);
        if (!list2) {
          list2 = [];
          byPrefix2.set(p2, list2);
        }
        list2.push(word);

        let list1 = byPrefix1.get(p1);
        if (!list1) {
          list1 = [];
          byPrefix1.set(p1, list1);
        }
        list1.push(word);
      }
    }

    const data: DictionaryData = {
      allWords,
      allSet,
      byLength,
      setByLength,
      byPrefix2,
      byPrefix1,
      totalCount: allWords.length,
      preserveEnie,
    };
    this.cache.set(preserveEnie, data);
    return data;
  }

  public getDailyWord(words: string[], dateStr: string, length: number): string {
    if (!words.length) return '';
    const seedStr = `${dateStr}::${length}::xiviot`;
    let hash = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      hash ^= seedStr.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % words.length;
    return words[idx];
  }
}

export const dictionaryService = new DictionaryService();
