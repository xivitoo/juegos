import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const FALLBACK_WORDS = `
agua aire alma alto amor arco arte aula azul bajo bala base beso bien boca boda bola bota
cabo cada caer cafe caja cala cama cana capa cara caro casa casi caso caza cebo ceja cena
cera cero cima cine cita club codo cola coma como cono copa coro cosa cruz cubo cuna cura dado
dama dato debe dedo deja dime dios dote duda duro echo edad ente faja fama faro fase fiel fila
filo fino foca foco fosa foto frio fuga fuma gafa gala gama gana gasa gato gema gira giro goma
gota gozo gris grua guia hace hada halo haya hela hilo hoja hola hora hoyo hule humo huye idea
iman isla izar jade jefa jefe jota judo juez jugo jura kilo kiwi laca lado lago lama lana
lapa lata lava lazo leal leer lema leon leva liga lija lima lino lira lisa liso liza lobo loco
lodo loma lomo lona loro losa lote loza lujo lupa luto maca maga mago maiz majo malo mama mano
mapa masa mata mayo maza meca meja mesa meta miel miga mina mira misa mito moda modo mofa mola
mono mopa mora moro mota moto mozo muda mudo mula mulo muro musa nabo nada nado nana nata nave
necio nena nene neto nido niño nodo nota nube nuca nudo nula nulo obra ocho ocio odio odre ojal
olas olor olla olmo onda onza oral orar orbe orca orla osar otra otro oval oveja paca paga
pago pais paja pala palo pana paño papa para paro pasa paso pata pato pavo pazo peca pelo pena
peña peon peor pera pero pesa peso peta pica pico piel pies pila pilo pino piña pipa pira pisa
piso pita pito plan poco poda polo poma pomo popa poro posa poso pota pote pozo puja pula puma
puna puño pupa pura puro puya raja rala ralo rama ramo rana rapa rara raro rasa raso rata rato
raya rayo raza real redo rega reja rema remo reno repo reta reto rezo rica rico rifa rima
riña risa rito riza rizo roba robo roca roda rojo rola roma romo ropa rosa rota roto roya roza
rubi rudo ruga ruge ruin rula rulo ruma runa ruso ruta sabe saca saco saga saja sala sale
sano sapo saya sebo seca seco seda sede seis sema seno seña sepa sera seso seta
seto sexo sido sien siga silo sima sino sisa soba soda soga soja sola solo soma
sono sopa sosa soto soya suba suma sumo suyo taba taco taja tajo tala
tana tapa tapo tara tasa tata taza tazo teca teja teje tejo tela tema temo tena
tera tesa teso teta tija tila tilo tima timo tina tino tipa tipo tira tiro
tita tiza toba toca toco todo tofu toga tola toma tomo tona tono topa tope topo tora toro
tosa tose traer tres trio tuba tubo tuca tufo tula tuna tuno tupa tura
tuya tuyo ubre unir unto urbe urde urge urna usar uvas vaca vado vaga vago vaho
vale vana vano vara vaso vate vaya veda vega vela velo vena vera veta
veto vial vida viga vino viña vira visa viso vita viva vive vivo
voga vola voto yaca yace yama yapa yate yaya yema yena yero yeso yodo yoga yola yuca yugo
zafa zaga zala zapa zape zapo zara zona zopa zora zote zuma zumo
abajo abeja abono abril abrir abuso acaso acero acido acoso actor aguda agudo aguja ahora ajeno
alamo aldea aleta algas alias alijo aliso altar alude amado amago amaso ambar ambos
ameba ameno amiga amigo amino ancha ancho ancla andar anden angel anima animo
ansia antes antro anual anuda anula aorta apaga apaña apega apela apena apero apice apila
apnea apodo apoya apoyo apuro aquel arabe arada arado araña arbol arcon arder ardid ardor
arduos arena arete argot arida arido aries arnes aroma arpia arpon arras arrea arroz
artes asado asilo asoma asomo astro asume ataca ataco atado atajo ataud atico atina atiza
atlas atomo atona atras atril atrio atroz audaz audio augur aulla autor avala avalo avara
avaro avion avisa aviso aviva axila ayuda ayudo ayuna ayuno azada azote
babel babor bache bahia baila baile bajar bajel bajio bajon balar balda balde baldo balsa
bambu banal banca banco banda bando banjo bañar barba barca barco barda bardo bario baron barra barro
basta basto batan batea batir bazar beata beato beber bedel beige belen belga bella bello bemol
berro berza besar betun bicha bicho biela bilis billa bingo bioma biota bisel bizca bizco blusa boato
boina bolar bolsa bolso bomba bombo bongo bonzo borde bordo borla borra bosta botar botin boton boxeo
bozal braca braga brama brasa brava bravo braza brazo breva breve brezo brida brisa broca broma brota
brote broza bruja brujo bruma bruta bruto buche bucle budin buena bueno bufar bufet bufon bujia bulbo
bulla bulto buque burda burdo buril burla burro busca busto buzon cabal caber cable cabra cabro cacao
cacha cache cacho cacto cafre cagar caida caido cajon calar calca calce calda caldo caliz calla calle
callo calma calmo calor calva calvo calza calzo cameo campo canal canas canje canoa canon cansa canta
cante canto cañal cañon caoba capaz capea capta caqui caray carda cardo carga cargo cariz carne carpa
carpo carro carta casar casca casco cason caspa casta casto catar catre cauce cauda causa cauta cauto
cavar cazar cazon cebar cebra ceder cedro cegar celar celda celta cenar cenit censo ceñir cerca cerco
cerda cerdo cerio cerro cesar cesta cesto cetro chaco chafa chala chama chamo chana chapa chato chava
chavo checo chica chico chida chido chile china chino chita chito chiva chivo choca choco chola cholo
chopo chota choto choza chufa chula chulo chupa chupo chuta chuto chuza cielo cifra cinco cinta cinto
circo cirio cisco cisma cisne citar civil clama clamo clara claro clase clava clave clavo clero clima
cloro cobra cobre cobro cocar cocer coche cocho cofre coger coima cojin colar colga colin colma colmo
colon color comba combo comer comic conde conga congo conta copar copia copla copon copto coral coran
corcho corda corea corno corre corro corsa corse corso corta corte corto corva corvo corza corzo coser
costa coste costo cotar crack craso crear crece credo creer crema crepe creta criar criba croar croma
cromo crono cruce cruda crudo cruel cruza cuaja cuajo cuate cubil cubre cucha cucho cueca cuela cuero
cueva cuida cuido culpa culto cunar cunda cuota cupon curar curda curdo curia curio curro curry cursa
curso curva curvo cutis cutre dable dacha dador dalia danza dañar dardo datar deber debil debut decae
decir decor dedal dejar delta demas densa denso denta derbi desde desear deuda deudo diana dicha dicho
dicta dicto dieta digna digno dinar diodo diosa dique disco dista divan dobla doble doblo docil docta
docto dogma doler dolor domar donar donde dorar dorso dosel dosis dotar draga drama drena droga drupa
ducha ducho dudar duela duelo dueña dueño dueto dulce duque durar ebano ebria ebrio echar edema edita
educa elige elite elote elude emana emula enana enano encia enema enero enoja enojo entra entre entro
envia envio epica epico epoca equis erial erizo errar error esnob espia esqui estar ester estio estoy
etapa etica etico etnia evade evita evoca exige exito exodo extra exuda facil facto faena fagot fajar
falaz falda falla fallo falsa falso falta falto fanal fango faqui farda fardo farol farra farsa fasto
fatal fatua fatuo fauna fauno favor fecha feliz felon felpa femur fenda fenix feria ferir feroz ferra
ferro festa fetal feudo fiana fibra ficha fidéo fiero fijar filas filia filma filme filmo filon final
finar finca finge finir finta firma firme firmo fisco fisga flaca flaco flama flash flato fleco fleje
flema fleta flete flexo floja flojo flora flota flote floto fluir flujo fluor fobia focal fogon folio
fonda fondo forja forma formo forno forra forro forum fosil foton fraga frase frega freir frena freno
fresa freso freza frigo friki frisa frito frota frote fruta fruto fuego fuera fuere fuero fuesa fufar
fugar fugaz fuina fulla fumar funda funde fundo furia furor fusil fusta fuste futil futon gaban gacha
gacho gafar gaita galan galga galgo galio galla gallo galon gamba gamma ganar ganga ganso gante gañan
garbo garra garza garzo gason gasta gasto gatea gavia gemir genio gente geoda gesta gesto gibar gibon
ginea girar glifo globo glosa gnomo gofio golea golfa golfo golpe gorda gordo gorra gorro gotea goteo
gozar gozne graba grabo grada grade grado grafo graja grajo grama gramo grana grano grapa grasa graso
grata grato grava grave greca greda grial grifa grifo grima gripa gripe grisa grita grite grito gromo
grosa groso grumo gruña grupo gruta guaca guaco guaje guapa guapo guasa guaso guata guate guaya gueto
guiar guija guijo guion guiri guiro guisa guiso guita gusto haber habia habil habla hable hablo hacer
hacha hache hacia hadar halar halla hallo hampa harda harem harta harto hasta hebra hecha hecho heder
hedor helar helio hedor henar henil henna henry heñir herir heroe herpe hertz hiato hidra hieda hiela
hielo hiena hiera hiere hilar hilio himno hinca hinco hindi hindu hipar hiper hippy hitar hiton hogar
holga hollo honda hondo hongo honor honra honre honro horca horco horda horma horna horno horra horro
hosca hosco hotel hoyar hozar huaca hucha hueca hueco huela huele huelo huera huero hueso huevo huida
huido huira hulla humar humea humil humor humus hunda hunde hundo hurga huron hurra hurta hurto husar
husmo ibero ibice icono ictus ideal idear idolo igneo igual ijada ilesa ileso ilota imago imana imita
impar impia impio impla impon inane index india indio ingle input insta inter irada irado irani islam
islan isleo istmo itera izada izado jabon jacal jacha jacta jadea jadeo jaiba jaima jalar jalea jaleo
jalon jamar jamba jamon japon jaque jarra jarro jaspe jaula jayan jeque jerbo jerez jerga jeton jibia
jiron joder jofor jolin jondo jonio joven joyel judia judio juega juego jueza jugar julia julio junco
junio junta junte junto jurar jurel justa juste justo juzga juzgo karma karst kayak kebab kefir kendo
koala kurdo labia labil labio labor labra labre labro lacar lacha lacio lacra lacre lacta ladea ladeo
ladon ladra ladre ladro lagar laica laico lamer lamia lampa lanza lanzo lapiz lapso larga largo larva
lasca laser lasta lataz latex latir laton lauda laude laudo lauro lavar laxar lazar lecha leche lecho
legal legar legra legua leida leido lejia lemur lenta lente lento leona lepra lerda lerdo letal leuda
leudo levar lezna liana libar liber libra libre libro liceo licor licua lidia lidio ligar light lijar
lilio limar limbo limen limon linar lince linda linde lindo linea linfa lioso liria lirio liron lisia
lisis lista liste listo litar litio litis litro llaga llama llame llamo llana llano llapa llave llega
llego llena llene lleno lleva lleve llevo llora llore lloro loable lobby local locha logro loica loma
lomba lombo longa longo lonja lorza losar lucha luche lucho lucia lucio lucir lucra lucro ludia ludio
luego lugar lugre lujar lumbo lumen lumia lunar lunes lupia lupus luria lusco lutos luxar luzca macho
macia macis macro madre mafia magia magma magna magno magra magro majal majar malar malla mallo malta
malva mamar mambo mamey mamon mamut manar manca manco manda mande mando manea manga mango mania manir
mansa manso manta manto maori marca marco marea mareo marga margo maria marlo marra marro marta marte
marzo masar masca masco mason matar matea mateo matiz maton maula mauro mayor mbaya meada meato mecer
mecha meche mecho media medio medir medra medre medro mejor melar melena melga mella melon memez menar
menda menea meneo menor menos mensa menso menta mente menti mento merar merca merla merma mesar meson
metal meter metra metro miedo miela migar migra milan milla millo mimar minal minar minga mingo minia
minio mioma miope mirar mirla mirlo miron mirra mirto misal misar misil misma mismo mista misto mitad
mitin miton mitra mixta mixto modal modem modio modus mofar mogon mojar mojon molar molda molde moldo
moler molla molle molon momia monda monde mondo monea monja monje monta monte monto moral morar morbo
morca morir morro morsa mosca mosco mosto motel motil motin moton motor mover movil mudar mudez mueca
muela mueve mufla mufti mugar mugir mugre mujer mujol multa multo mundo mural murar murga muria murta
musar musca musco museo musga musgo muslo mutar mutis mutua mutuo nacer nacha nacho nacre nadar nadie
nadir nafta nagua nahua naipe nalca nance nanay narco nardo nariz narra narro nasal nauta naval navio
nebli nebro necia necio negar negra negro neuma nevar niche nicho nidal nidia nidio niega nielo nieta
nieto nieve nigua nilon nimbo nimia nimio ninfa ninja niñez niple nipon nitro nival nivel nobel noble
noche nodal nogal nomas nomon nopal noque noray noria norma norte notar novel novia novio nubil nubla
nuble nublo nuera nueva nueve nuevo nueza numen nunca nutre ñandu ñaque ñoñez ñoqui oasis obesa obeso
obice obito oblea obrar obsta obten obvia obvio ocaso ociar ocote oculo ocupa ocupo odeon odiar oeste
ojear ojera ojete ojiva ojosa ojoso ojota olear oler oliva olivo ollar olote omega omero omisa omiso
omite omito ondea ondra onice opaca opaco opalo opera opero opima opimo opina opino opone optar opuse
orate orden orear oreja orgia orina orine orino orlar ornar oruga orujo osada osado osaje osera osmio
ostia ostra otate otear otero otoño ovala ovalo ovario oveja overa overo ovina ovino ovnis ovolo ovula
ovulo oxear oxida oxide oxido ozono pacer pacha pacho pacta pacte pacto padel padre pagar pagro paila
pairo paisa pajar pajon palay palco palea paleo palia palio palla palma palmo palor palpa palpo palta
palto pampa panal panca panda pando panel panga pansa panti panza pañal pañol papal papar papel papon
parar parca parce parco parea pared pareo pargo paria parir parka parla parle parlo paron parra parro
parte parto parva parvo pasar paseo pasma pasmo pasta paste pasto patan patea pateo patin patio paton
pausa pause pauso pauta pauto pavia pavon pavor payar peaje peana peaña pebre pecar pecha pecho pecio
pedal pedir pedro pegar pegon peina peine peino pelar pelea peleo pella pelma pelon penal penar penca
penco pende penis pensa penso peñon peona pepla peplo peral perca perla perna perno perol perra perro
persa pesar pesca pesco peste pesto petar pezon piafa piano piara picar picea picha piche picho picor
pieza pifia pijin pilar pilca pilla pille pillo pilon pinar pince pinga pingo pinol pinta pinte pinto
pinza pinzo piñal piñon piojo piola pipar pipon pique pirar pirca piron pisar pisca pisco pison pista
piste pisto pitar piteo piton pivot pixel pizca pizza placa place plaga plana plano plata plato playa
plaza plazo plebe pleca plena pleno plexo plica plomo pluma pobla poblo pobre pocha pocho podar poder
podio podon podre poema poeta polar polca polea polio polir polis polka polla pollo polvo pomar pomez
pompa pompo poner poney pongo popar porco porno porra porro porta porte porto posar posea posee posma
posta poste potar potra potro poyal poyar prado prava pravo praza prear preda preña presa preso prima
prime primo prior prisa priva prive privo proba probo profe prole prona prono prosa pruna pruno puber
pubis pucha pucho pudor pudre puede pugil pugna pugno pujar pulga pulir pulla pulpa pulpo pulsa pulse
pulso punga punir punki punta punte punto punza punzo puñal puñar pupar purga purin putal putea puton
quark queda quede quedo queja queje quejo quema queme quemo quena quepa queso quien quijo quila quilo
quima quina quino quiña quipa quipu quisa quiso quita quite quito quiza rabal rabea rabel rabia rabio
rabon racha radar radia radio radon rafia raida raido raiga rajar rajon ralea ralla rallo rally ramal
ramio ramon rampa randa rango rapar rapaz rapel rapta rapte rapto rasar rasca rasga rasgo raspa raspe
raspo rasta ratea ratio raton rauca rauco rauda raudo rauta rayar rayon razar razon reata reato rebla
rebol rebus recae recel recia recio recre recta recto recua redar redil redor refez regar regia regio
regir regla reglo rehaz rehen rehui reido reina reino rejal rejon relax relee reloj remar renal renca
renco renda rengo renio renta rente rento reñir reojo repon repta repto resal resma resol resta reste
resto retal retar reten retin retor retro reuma reuna reune reuno revea rever reves rezno riada riata
riego riela rielo rifar rifle rigor rilar rimar rimel rinde ringa riñon rioja ripio risca risco ritmo
rival rizal rizar rizon roana roano robar robin robla roble robot robra rocha roche rocia rocin rocio
rodal rodar rodea rodeo rodio roela rogar roida roido roiga rojea rojez rolar rolda roleo rolla rollo
roman rombo romea romeo rompe ronca ronce ronco ronda ronde rondo ropon roque rorar rorro rosal rosar
rosca rosco roson rosta rotal rotar roton rozar rozna rozno ruana ruano rubeo rubia rubin rubio rublo
rubor rubra rubro rucar rucio rueca rueda ruede ruedo ruega ruego rugar rugby rugir ruido ruina ruino
rular rumba rumbo rumia rumio rumor ruñar rupia rural rusco rusia saber sabia sabio sable sabor sabra
sacar sacha sacia sacio sacon sacra sacro saeta safir sagaz sajon salar salaz salda saldo salea salir
salla salma salmo salon salsa salso salta salte salto salud salva salve salvo samba sambo sanar sanea
sanja sansa santa santo saque sarao sarda sardo sarga sargo sarna sarro sarta sarza saten satin sauce
sauco saudi sauna savia sayal sayon sazon secar secta sedal sedan sedar sedea segar segui segun segur
seibo seise sella selle sello selva semen senda senil sepia septo seria serie serio serna seron serra
serro servi seseo sesga sesgo sesma sesmo sexar sexto sigla siglo sigma signa signo silba silbo silex
silfo silga silla silva simia simil simio simon simun singa sioux sirga sirgo siria sirio sirle sismo
sison sitar sitia sitio situa situo sobao sobar sobeo sobon sobra sobre sobro socia socio sodio solar
solaz solda solea soleo soler solfa solia solio solla sollo sonar sonda sonde sondo sonia sonsa sonso
soñar sopar sopla sople soplo sopon sopor sorba sorbe sorbo sorda sordo sorgo sorna soror sorra sosar
sosia sotar sotil sotol sport spray stand stock suave subir subte suche sucia sucio sucre sudar sudor
sueca sueco suela suele suelo suena suene sueno sueña sueñe sueño suero sufle sufre suite suiza suizo
sulco sulky sumar sumir sumun sunca super supra sural surca surco surda surde surdo surge surte sushi
susto sutil tabla table tablo tabon tabor tacar tacha tache tacho tacon tacto tafia tafur tagua tahur taifa
taiga taima taimo taita tajar tajin tajon talar talco talgo talio talla talle tallo talma talon talpa
talud tamal tambo tamil tamiz tampa tanca tanda tanga tange tango tanka tanta tanto tanza tañer tapar
tapeo taper tapia tapir tapis tapiz tapon taque tarar taray tarca tarda tarde tardo tarea tarin tarja
tarot tarra tarro tarso tarta tasca tasco tasto taxon tazar tazon tebeo techa techo tecla teclo tedio
teina tejar tejer tejon telar telex telon temar temer temor tempo tenaz tenca tende tenia tenis tenor
tensa tense tenso tenta tento tenue teñir teosa teoso teque terca terco terma termo terna terne terno
tersa terse terso tesar tesis tesla teson testa teste testo tetar teton tetra texto tiara tibia tibio
tibor tiene tiesa tieso tifon tifus tigre tilda tilde tilia tilin tilla tillo timar timba timbo timol timon
tinca tinge tinta tinte tinto tiple tipoy tique tirar tiria tirio tiron tirso tisis titan titil tizna tizne
tizno tizon tocar tocha toche tocho tocon tolda toldo tolla tollo tolva tomar tomin tomon tonal tondo
tonel toner tonga tongo tonta tonto topar topeo topia topon toque toqui toral torax torca torce torco
torda tordo torea toreo toril torio tormo torna torne torno toron torpe torra torre torro torso torta
torva torvo tosca tosco toser tosta toste tosto total totem tozar traba trabe trabo traca trace traer
trafa traga trago traje trajo trama trame tramo trapa trapo trata trate trato traza trazo trebo trece
trefe trema treme tremo trena treno trepa trepo treta tribu triga trigo trina trine trino tripa tripe
trisa triza troco troja troje trojo trola trole trona trone trono tropa tropo trota trote troto trova
trovo troya troza trozo truca truco trufa trust tucan tucun tular tulio tullo tulpa tumba tumbe tumbo
tumor tunal tunar tunca tunco tunda tunde tundo tuneo tunes tunta tupir turar turba turbe turbo turca
turco turma turna turne turno turra turro tusar tusca tusco tutear tutor tutsi tuzon ubicar ucase
ufano ujier ulema ultra ulula umbra umbro unica unico unida unido union untar uñada uñado uñero urato
urdir urgir urica urico usina usted usual usura utero uvero uvula vacar vacua vacuo vadar vadea vadeo
vagar vagon vahos vaina valar valer valga valia valla valle valon valor valsa valse valso valua valva
vamos vanea vapor varal varar varea vareo varga varia varie vario variz varon vasar vasca vasco vasta
vasto vatio vecen vedar vejar vejez velar velay veliz vello velon veloz venal vence venda vende vendo
venga venia venir venta vente vento venus venza veraz verba verbo verda verde verga verja verme vermu
versa verse verso veste vetar vetea veteo veton vezar viada viaja viaje viajo viario vibra vibre vibro
vicia vicie vicio victo video vidon vidro vieja viejo viene vigia vigie vigio vigor villa vinal vinar
vinta viola viole violo viral virar virgo viril virol viron virus visar visco visea viseo visir vison
visor vista viste visto vital vitor vitre viuda viudo vivac vivar vivaz vivez vivir vocea voceo vodka
voila volar volea voleo volon volts volva volve vomito voraz vosea voseo votar vuela vuele vuelo vuelve
vuelvo vuestro vulgo vulva weber xenon yarda yedra yegua yelmo yente yeral yerba yerga yergo yerma yermo
yerna yerno yerra yerre yerro yerta yerto yerva yesal yesar yesca yeson yihad yogui yogur yucal yumba
yumbo yunga yunta yunto yuyal zabra zabro zafar zafia zafio zafir zafon zafra zafre zagal zaina zaino
zalea zaleo zamba zambo zampa zampe zampo zanca zanco zanga zanja zanje zanjo zapar zapea zaque zarca
zarco zarja zarpa zarpe zarpo zarza zarzo zasca zejel zenda zendo zenit zoclo zofra zoilo zombi zompa
zompo zonal zonda zonta zonto zonza zonzo zoque zorra zorro zotal zotol zuavo zueca zueco zulla zumba
zumbe zumbo zuñir zupia zurce zurda zurdo zurea zureo zurra zurre zurro zuzar zuzon
`;

export interface ServerDictionary {
  allSet: Set<string>;
  words5: string[];
  byPrefix2: Map<string, string[]>;
  byPrefix1: Map<string, string[]>;
}

export function normalizeSpanishWord(input: string, preserveEnie = true): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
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

let cachedDict: ServerDictionary | null = null;

export function getServerDictionary(): ServerDictionary {
  if (cachedDict) return cachedDict;

  let raw = '';
  const candidatePaths = [
    path.resolve(process.cwd(), 'public', 'data', 'palabras.txt'),
    path.resolve(process.cwd(), 'dist', 'data', 'palabras.txt'),
  ];

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const read = fs.readFileSync(filePath, 'utf8');
        if (read.trim().length > 20) {
          raw = read;
          break;
        }
      }
    } catch {
      // ignore and fall back
    }
  }

  if (!raw) {
    raw = FALLBACK_WORDS;
  }

  const allSet = new Set<string>();
  const validPattern = /^[A-ZÑ]+$/;

  for (const token of raw.split(/[\r\n\s]+/)) {
    const clean = normalizeSpanishWord(token, true);
    if (clean.length >= 2 && validPattern.test(clean)) {
      allSet.add(clean);
    }
  }

  if (allSet.size < 100) {
    for (const token of FALLBACK_WORDS.split(/[\r\n\s]+/)) {
      const clean = normalizeSpanishWord(token, true);
      if (clean.length >= 2 && validPattern.test(clean)) {
        allSet.add(clean);
      }
    }
  }

  const words5: string[] = [];
  const byPrefix2 = new Map<string, string[]>();
  const byPrefix1 = new Map<string, string[]>();

  for (const word of allSet) {
    if (word.length === 5) words5.push(word);
    if (word.length >= 3) {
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

  cachedDict = { allSet, words5, byPrefix2, byPrefix1 };
  return cachedDict;
}
