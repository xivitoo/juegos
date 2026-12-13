export type GameId =
  | 'wordle'
  | 'wordChain'
  | 'mastermind'
  | 'blackjack'
  | 'slots'
  | 'roulette'
  | 'solitaire'
  | 'brisca'
  | 'sudoku'
  | 'minesweeper'
  | 'pong'
  | 'parchis'
  | 'battleship'
  | 'connect4'
  | 'tictactoe'
  | 'scrabble'
  | 'virus'
  | 'oca'
  | 'impostor'
  | 'pinturillo'
  | 'yahtzee'
  | 'pueblo'
  | 'domino'
  | 'presidente'
  | 'mentiroso'
  | 'uno'
  | 'ronda'
  | 'jenga'
  | 'chinchon'
  | 'poker'
  | 'monopoly'
  | 'catan'
  | 'memory'
  | 'checkers'
  | 'chess'
  | 'bingo'
  | 'cluedo'
  | 'billiards'
  | 'rummy'
  | 'humanidad';

export type SidebarTab = 'games' | 'gacha' | 'daily' | 'records';

export interface GameCatalogItem {
  id: GameId;
  name: string;
  shortDesc: string;
  category: string;
  hasDaily?: boolean;
  rules: string[];
  controls: string;
}

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'wordle',
    name: 'Wordle',
    shortDesc: 'Adivina la palabra oculta de 4 a 8 letras',
    category: 'Palabras',
    hasDaily: true,
    rules: [
      'Adivina la palabra española oculta en un máximo de 6 intentos.',
      'Elige entre 4, 5, 6, 7 u 8 letras en el modo Diario o Ilimitado.',
      'Casilla sólida invertida: letra en la posición exacta.',
      'Casilla con borde discontinuo y marca en esquina: letra presente en otra posición.',
      'Casilla tenue: letra ausente en la palabra objetivo.'
    ],
    controls: 'Teclado táctil o físico (A–Z, Ñ, Enter y Borrar).'
  },
  {
    id: 'wordChain',
    name: 'Palabras Encadenadas',
    shortDesc: 'Conecta palabras por sus últimas letras',
    category: 'Palabras',
    rules: [
      'Escribe una palabra válida del diccionario que empiece por las últimas 2 letras de la palabra anterior.',
      'Si no existen palabras disponibles con 2 letras, se acepta empezar por la última letra.',
      'No se pueden repetir palabras durante la misma sesión. Usar Pista consume 10 Xoin.',
      'En modo Supervivencia o Online (2J) tienes un límite de tiempo por cada turno. Ganar suma Xoin.'
    ],
    controls: 'Escribe la palabra y pulsa Enter o Enviar.'
  },
  {
    id: 'scrabble',
    name: 'Scrabble',
    shortDesc: 'Palabras cruzadas en español contra IA u online (2J)',
    category: 'Palabras',
    rules: [
      'Forma palabras cruzadas válidas en español sobre un tablero de 15×15 partiendo desde la casilla central (★).',
      'Aprovecha las casillas multiplicadoras (×2L, ×3L, ×2P, ×3P) al colocar fichas nuevas y consigue +50 pts si usas tus 7 fichas en una jugada.',
      'Todas las palabras principales y cruces se validan en tiempo real contra el diccionario español.',
      'Disponible contra la IA o en sala Online (2J) sin registro.'
    ],
    controls: 'Toca una ficha de tu atril y luego una casilla del tablero (o toca la ficha colocada para devolverla).'
  },
  {
    id: 'parchis',
    name: 'Parchís',
    shortDesc: 'Tablero español de 68 casillas (IA y Online 2–4J)',
    category: 'Tablero',
    rules: [
      'Tablero clásico español de 68 casillas, 12 seguros, barreras y pasillo final de meta.',
      'Saca un 5 para sacar ficha de casa, repite tirada al sacar 6 (+7 si todas están fuera; tres 6 seguidos devuelven tu última ficha a casa).',
      'Comer ficha rival suma +20 casillas extra y meter ficha en meta otorga +10 casillas.',
      'Disponible contra la IA (2J o 4J) y en sala Online de 2 a 4 jugadores.'
    ],
    controls: 'Pulsa Tirar dado y toca cualquiera de las fichas iluminadas para mover.'
  },
  {
    id: 'oca',
    name: 'La Oca',
    shortDesc: 'Juego tradicional de 63 casillas con ocas, puentes y cárcel',
    category: 'Tablero',
    rules: [
      'Avanza por la espiral de 63 casillas hasta alcanzar el Jardín de la Oca con tirada exacta (el exceso rebota hacia atrás).',
      'De oca a oca y tiro porque me toca; de puente a puente (6↔12) y de dado a dado (26↔53).',
      'Evita las casillas de castigo: Posada (1 turno), Pozo (2 turnos), Laberinto (retrocedes al 30), Cárcel (2 turnos) y Calavera (vuelves al 1).',
      'Juega contra la IA o en modo local (2–4 jugadores en el mismo dispositivo).'
    ],
    controls: 'Pulsa Tirar dado y observa el avance automático de tu ficha.'
  },
  {
    id: 'monopoly',
    name: 'Monopoly',
    shortDesc: 'Compra calles, construye casas y negocia (IA y Online 2–4J)',
    category: 'Estrategia',
    rules: [
      'Recorre el tablero de 40 casillas comprando calles, estaciones y servicios públicos.',
      'Completa todos los solares de un mismo color para duplicar el alquiler base y construir casas u hoteles.',
      'Gestiona tus finanzas hipotecando propiedades si necesitas liquidez y aprovecha las tarjetas de Suerte y Caja de Comunidad.',
      'Gana el último jugador que conserve solvencia. Disponible Vs IA y Online (2–4J).'
    ],
    controls: 'Tira los dados, compra o pasa propiedades y usa el panel de gestión para edificar o hipotecar.'
  },
  {
    id: 'catan',
    name: 'Catan',
    shortDesc: 'Coloniza la isla, comercia y alcanza 10 PV (IA y Online 2–4J)',
    category: 'Estrategia',
    rules: [
      'Coloca 2 poblados y 2 caminos iniciales en la isla hexagonal para recolectar Madera, Ladrillo, Oveja, Trigo y Piedra según los 2 dados.',
      'Si sale un 7, quienes tengan más de 7 cartas descartan la mitad y quien tiró mueve al Ladrón para bloquear un hexágono y robar 1 recurso.',
      'Construye caminos, poblados, ciudades y cartas de desarrollo, o comercia 4:1 con la banca, puertos e intercambios entre jugadores.',
      'Gana quien alcance 10 Puntos de Victoria (incluyendo Ruta más Larga y Gran Ejército).'
    ],
    controls: 'Tira los dados y elige una acción (Construir, Comerciar o Desarrollo) tocando vértices, aristas o hexágonos.'
  },
  {
    id: 'domino',
    name: 'Dominó',
    shortDesc: 'Doble seis clásico con pozo y cierre (IA y Online 2–4J)',
    category: 'Tablero',
    rules: [
      'Se reparten 7 fichas por jugador del dominó clásico doble-seis (28 fichas).',
      'Coloca una ficha que coincida con alguno de los dos extremos abiertos de la cadena.',
      'Si no tienes ficha válida en 2 o 3 jugadores, robas del pozo hasta poder jugar o pasar.',
      'Gana quien se quede sin fichas primero o quien sume menos puntos si la partida se cierra (tranca).'
    ],
    controls: 'Toca una ficha iluminada de tu mano y elige el extremo izquierdo o derecho si ambos encajan.'
  },
  {
    id: 'yahtzee',
    name: 'Yahtzee',
    shortDesc: 'Modalidades de 5 y 6 dados con Reyahtzee (Solo, IA y Online)',
    category: 'Azar',
    rules: [
      'En cada turno dispones de hasta 3 lanzamientos con 5 o 6 dados, pudiendo bloquear los dados que quieras conservar.',
      'Clásico 5 dados (13 categorías): Bonus sup. (+35) al alcanzar 63+ puntos entre Unos y Seises, Yahtzee (50) y combos clásicos.',
      'Modalidad 6 dados (17 categorías): Bonus sup. (+50) al alcanzar 84+ puntos, más 3 Parejas (30), Doble Trío (40), Gran Escalera 1–6 (50), Repóker 5× (45) y Yahtzee 6× (75).',
      'Reyahtzee: si ya anotaste Yahtzee (50 o 75) y sacas otro, sumas +100 pts extra por cada uno y activas comodín en combos inferiores si su número ya está ocupado.'
    ],
    controls: 'Elige 5 o 6 dados arriba, tira los dados, tócalos para bloquear y pulsa una categoría abierta.'
  },
  {
    id: 'jenga',
    name: 'Jenga 3D',
    shortDesc: 'Torre física de madera 3D con extracción táctil (Solo y Local)',
    category: 'Habilidad',
    rules: [
      'Extrae con cuidado un bloque de cualquier piso inferior al piso superior completo sin derribar la torre.',
      'Desliza la barra inferior para sacar el bloque progresivamente en 3D (o pulsa Extraer bloque) y colocarlo en la cima.',
      'Cada bloque retirado desplaza el centro de gravedad de la torre aumentando el riesgo de derrumbe real en 3D.',
      'Juega en Solo buscando tu récord de altura o por turnos en Local (2–4J).'
    ],
    controls: 'Arrastra el fondo para girar la cámara 360°, toca un bloque accesible y desliza la barra para extraerlo.'
  },
  {
    id: 'impostor',
    name: 'El Impostor / El Espía',
    shortDesc: 'Descubre quién no conoce la palabra secreta (Local y Online 3–8J)',
    category: 'Social',
    rules: [
      'Todos los ciudadanos reciben la misma palabra secreta y su categoría; el Impostor solo recibe la categoría.',
      'Por turnos o en debate abierto, cada jugador dice una pista breve relacionada con la palabra sin delatarla demasiado.',
      'Tras la ronda de pistas, votad para expulsar al sospechoso. Si expulsan al Impostor, este aún puede ganar si acierta la palabra.',
      'Disponible en sala Online (3–8J) y modo Presencial pasando el móvil (3–8J).'
    ],
    controls: 'Consulta tu rol secreto, envía tu pista breve y vota en la fase de votación.'
  },
  {
    id: 'pinturillo',
    name: 'Pinturillo',
    shortDesc: 'Dibuja la palabra y adivina a toda velocidad (Local y Online 2–8J)',
    category: 'Social',
    rules: [
      'El dibujante elige 1 de 3 palabras secretas y dispone de 75 segundos para ilustrarla en el lienzo.',
      'El resto de jugadores escribe sus respuestas en el chat en tiempo real; cuanto antes aciertes, más puntos sumas.',
      'Conforme pasa el tiempo aparecen pistas progresivas con letras descubiertas.',
      'Disponible en sala Online (2–8 jugadores) y pizarra libre/retos en local.'
    ],
    controls: 'Elige color, grosor o goma para dibujar en el lienzo; escribe tus intentos en el cuadro inferior.'
  },
  {
    id: 'pueblo',
    name: 'El Pueblo Duerme',
    shortDesc: 'Lobos, Bufón, Cupido, Vidente, Médico, Bruja y más (4–12J)',
    category: 'Social',
    rules: [
      'Personaliza la partida antes de empezar eligiendo qué roles participan (Lobos, Vidente, Médico, Bruja, Cazador, Alcalde, Bufón, Cupido y Aldeanos) y sus poderes.',
      'En Noche 1 Cupido enlaza por nombre a 2 Enamorados (si uno cae, el otro muere de pena; ganan juntos si quedan los 2 últimos). El Bufón va por libre y gana al instante si es linchado de día.',
      'Durante la Noche los roles especiales actúan en secreto; de Día el pueblo debate y vota (en sala Online se juega con tu nombre).',
      'Disponible en sala Online (4–12J) con configuración del anfitrión y en modo Presencial configurable (4–12J).'
    ],
    controls: 'Introduce tu nombre en sala online, configura roles y poderes, actúa en secreto de noche y debate de día.'
  },
  {
    id: 'uno',
    name: 'El UNO',
    shortDesc: 'Cartas de colores, +2, +4, Reversa y grita ¡UNO! (IA y Online 2–6J)',
    category: 'Cartas',
    rules: [
      'Descarta una carta que coincida en color, número o símbolo con la carta superior del descarte.',
      'Cartas especiales: Salto, Reversa, +2, Comodín de color y +4.',
      'Pulsa ¡UNO! antes o justo al quedarte con 1 carta; si un rival te pilla sin avisar, robas 2 cartas.',
      'Gana quien vacíe su mano primero. Disponible Vs IA (2J/4J) y Online (2–6J).'
    ],
    controls: 'Toca una carta válida de tu mano, roba del mazo si no tienes jugada y pulsa ¡UNO! al quedar con 1 carta.'
  },
  {
    id: 'presidente',
    name: 'El Presidente / El Culo',
    shortDesc: 'Jerarquía española de cartas (2 > As > Reyes...) (IA y Online 2–6J)',
    category: 'Cartas',
    rules: [
      'Orden de fuerza en baraja española: 3 < 4 < 5 < 6 < 7 < Sota (10) < Caballo (11) < Rey (12) < As (1) < 2.',
      'El líder tira 1, 2, 3 o 4 cartas iguales; los demás deben jugar la misma cantidad de rango estrictamente superior o pasar.',
      'El 2 corta y limpia la mesa al instante otorgándote la salida. Si todos pasan, la mesa se limpia.',
      'Quien acaba primero es Presidente y el último es Culo, con intercambio de mejores cartas en la ronda siguiente.'
    ],
    controls: 'Selecciona 1 o varias cartas del mismo valor y pulsa Jugar o Pasar.'
  },
  {
    id: 'mentiroso',
    name: 'El Mentiroso',
    shortDesc: 'Engaña, oculta tus cartas y caza faroles (IA y Online 2–6J)',
    category: 'Cartas',
    rules: [
      'El primer jugador anuncia un número de la baraja española y coloca de 1 a 3 cartas boca abajo.',
      'Los siguientes deben añadir de 1 a 3 cartas asegurando que son del mismo número declarado (diciendo la verdad o mintiendo).',
      'Antes de jugar, cualquiera puede pulsar ¡Mentiroso! sobre la última jugada: si mintió se lleva todo el montón; si decía verdad lo recoge quien acusó.',
      'Gana quien consiga quedarse sin cartas en la mano sin ser pillado mintiendo.'
    ],
    controls: 'Elige tus cartas boca abajo (y valor declarado al abrir ronda), o acusa ¡Mentiroso! al último rival.'
  },
  {
    id: 'ronda',
    name: 'La Ronda Española',
    shortDesc: 'Ronda, Tringa, Caída y encadenamiento español (IA y Online 2–4J)',
    category: 'Cartas',
    rules: [
      'Baraja española de 40 cartas (1–7, 10–12). Si al repartir 3 cartas tienes pareja cantas Ronda (+1 pt) y con trío Tringa (+5 pts).',
      'Al lanzar una carta igual a otra en la mesa la capturas junto con las cartas consecutivas ascendentes (7→10→11→12).',
      'Caída (+1 pt): capturar justo la carta que acaba de jugar el rival anterior. Mesa limpia (+1 pt): dejar el tapete vacío.',
      'Al terminar el mazo, quien tenga más de 20 cartas suma 1 punto por cada carta adicional.'
    ],
    controls: 'Toca cualquiera de tus 3 cartas para jugarla sobre la mesa.'
  },
  {
    id: 'chinchon',
    name: 'El Chinchón',
    shortDesc: 'Forma escaleras y tríos, cierra ≤5 pts (IA y Online 2–4J)',
    category: 'Cartas',
    rules: [
      'Con 7 cartas de la baraja española forma grupos de 3+ cartas: escaleras del mismo palo o tríos/cuartetos del mismo número.',
      'En cada turno roba del mazo o del descarte y descarta 1 carta. Puedes reordenar tu mano en cualquier momento.',
      'Si tras descartar tus cartas sueltas suman 5 puntos o menos, puedes Cerrar la ronda (con 0 pts y 2 grupos restas -10; 7 en escalera del mismo palo = Chinchón y victoria directa).',
      'Quien supere los 100 puntos acumulados queda eliminado hasta coronar un vencedor.'
    ],
    controls: 'Roba del mazo o descarte, selecciona una carta para descartar o usa las flechas para ordenar.'
  },
  {
    id: 'poker',
    name: 'Póker (Hold\'em)',
    shortDesc: 'Texas Hold\'em No-Limit con ciegas y showdown (IA y Online 2–6J)',
    category: 'Cartas',
    rules: [
      'Cada jugador recibe 2 cartas privadas y comparte 5 comunitarias (Flop, Turn y River) para formar la mejor mano de 5 cartas.',
      'Rondas de apuestas con Ciegas (SB/BB), Retirarse (Fold), Pasar/Igualar (Check/Call) y Subir (Raise) o All-in.',
      'El buy-in (100, 250 o 500 Xoin) sale de tu cartera única de Xoin y al cerrar la mesa o ganar cobras tus Xoin acumulados.',
      'Jerarquía clásica desde Carta Alta hasta Escalera Real.'
    ],
    controls: 'Usa Retirarse, Pasar/Igualar o ajusta la cantidad para Subir.'
  },
  {
    id: 'virus',
    name: 'Virus!',
    shortDesc: 'Juego de cartas de órganos, virus, vacunas y tratamientos',
    category: 'Cartas',
    rules: [
      'Sé el primero en completar un cuerpo sano con 4 órganos de distinto color sin ningún virus encima.',
      'Usa virus para infectar órganos rivales (o extirparlos con 2 virus) y vacunas para curar o inmunizar tus órganos (2 vacunas).',
      'Cartas de Tratamiento: Trasplante, Ladrón de órganos, Contagio, Guante de látex y Error médico.',
      'En cada turno juega 1 carta válida o descarta de 1 a 3 cartas y roba hasta tener 3 en mano. Disponible Vs IA (2J o 4J) y Online (2–4J).'
    ],
    controls: 'Selecciona una carta de tu mano y toca el órgano objetivo o confirma el descarte.'
  },
  {
    id: 'battleship',
    name: 'Hunde la Flota',
    shortDesc: 'Batalla naval táctica 10×10 contra IA u online (2J)',
    category: 'Estrategia',
    rules: [
      'Coloca tu flota de 5 barcos (5, 4, 3, 3 y 2 casillas) de forma horizontal o vertical sin solapamientos.',
      'Por turnos, dispara sobre el radar enemigo (10×10). Si aciertas a un barco (Tocado o Hundido), repites disparo.',
      'Gana quien consiga hundir primero los 5 barcos de la flota rival.',
      'Disponible contra la IA o en sala Online (2J) con tableros secretos protegidos.'
    ],
    controls: 'En preparación toca Rotar y coloca cada barco (o usa Aleatorio); en combate toca una casilla del radar rival.'
  },
  {
    id: 'connect4',
    name: '4 en Raya',
    shortDesc: 'Conecta 4 fichas en línea contra IA, local u online',
    category: 'Tablero',
    rules: [
      'Deja caer fichas por turnos en cualquiera de las 7 columnas de la cuadrícula 6×7.',
      'Gana quien alinee primero 4 fichas iguales en horizontal, vertical o diagonal.',
      'Incluye modo IA Fácil, IA Difícil (Minimax), 2 Jugadores en local y Online (2J).'
    ],
    controls: 'Toca cualquier columna para dejar caer tu ficha.'
  },
  {
    id: 'tictactoe',
    name: '3 en Raya',
    shortDesc: 'Duelo clásico 3×3 contra IA invencible, local u online',
    category: 'Tablero',
    rules: [
      'Alterna turnos colocando tu símbolo (X u O) en una casilla vacía del tablero 3×3.',
      'Consigue 3 en línea horizontal, vertical o diagonal antes que tu oponente.',
      'Disponible contra IA perfecta, 2 Jugadores local y Online (2J).'
    ],
    controls: 'Toca cualquier casilla vacía para colocar tu símbolo.'
  },
  {
    id: 'mastermind',
    name: 'Mastermind',
    shortDesc: 'Descifra el código secreto con símbolos',
    category: 'Lógica',
    rules: [
      'Descubre el código oculto de 4 o 5 posiciones combinando 6 símbolos geométricos numerados.',
      'Círculo sólido en la pista: símbolo y posición exactos.',
      'Círculo hueco en la pista: símbolo correcto en posición distinta.',
      'Puedes permitir o prohibir símbolos repetidos desde los ajustes superiores.'
    ],
    controls: 'Toca un símbolo del panel para rellenar la fila y pulsa Comprobar.'
  },
  {
    id: 'blackjack',
    name: 'Blackjack',
    shortDesc: 'Alcanza 21 frente a la banca sin pasarte',
    category: 'Cartas',
    rules: [
      'Consigue una puntuación superior a la banca sin superar 21.',
      'Los Ases valen 1 u 11 automáticamente según convenga a tu mano.',
      'La banca pide carta con 16 o menos y se planta siempre en 17.',
      'Blackjack natural paga 3:2. Puedes Doblar o Dividir parejas iniciales.',
      'En modo Online (2J) dos jugadores participan juntos en la misma mesa contra el crupier.'
    ],
    controls: 'Elige tu apuesta y usa Pedir, Plantarse, Doblar o Dividir.'
  },
  {
    id: 'slots',
    name: 'Tragaperras',
    shortDesc: 'Cuadrículas monocromas de 3×3 y 5×5',
    category: 'Azar',
    rules: [
      'Selecciona tu apuesta y el formato de cuadrícula 3×3 o 5×5.',
      'Gana premios alineando símbolos iguales en cualquier fila horizontal o diagonal principal.',
      'En 5×5 también puntúan combinaciones consecutivas de 3, 4 o 5 símbolos en una línea.',
      'Las tiradas apuestan Xoin de tu cartera única compartida entre todos los juegos (+50 Xoin diarios, +1.000 Xoin a los 10 días).'
    ],
    controls: 'Ajusta la apuesta y pulsa Girar (o barra espaciadora).'
  },
  {
    id: 'roulette',
    name: 'Ruleta',
    shortDesc: 'Ruleta europea con caballos, sectores y modo Online (2–4J)',
    category: 'Azar',
    rules: [
      'Ruleta europea clásica de 37 casillas: 0 verde y números del 1 al 36 en rojo y negro (blanco en modo oscuro).',
      'Apuesta Xoin a Plenos (35:1), Caballos entre 2 números adyacentes (17:1), Docenas/Columnas (2:1) o Rojo/Negro/Par/Impar (1:1).',
      'Consulta y apuesta directamente por Sectores de la rueda: Voisins du Zéro, Tiers du Cylindre, Orphelins, Jeu Zéro o Vecinos (±2).',
      'Juega en Individual o en sala Online (2–4 jugadores) apostando con tu cartera única de Xoin.'
    ],
    controls: 'Toca el tapete, usa Caballo (2) o la pestaña Sectores y pulsa Girar (o Listo en Online).'
  },
  {
    id: 'bingo',
    name: 'Bingo 90 Bolas',
    shortDesc: 'Apuesta Xoin, cambia tus cartones y canta Bingo (2–10J)',
    category: 'Azar',
    rules: [
      'Antes de empezar elige la apuesta por cartón (10, 25, 50 o 100 Xoin) y cambia individualmente cualquier cartón que no te convenza.',
      'El bote real se reparte entre Línea (30% del bote) y Bingo (70% del bote). En Solitario compites contra 3 cartones rivales de sala.',
      'Marca los números que vayan saliendo del bombo (manualmente o activando Auto-marcar).',
      'Disponible en Solitario (1–4 cartones), Local (2–4 jugadores) y sala Online sincronizada de 2 a 10 jugadores.'
    ],
    controls: 'Cambia tus cartones si lo deseas, confirma la apuesta y toca los números cantados para cantar ¡Línea! o ¡Bingo!.'
  },
  {
    id: 'solitaire',
    name: 'Solitario',
    shortDesc: 'Klondike clásico con modos Robar 1 y Robar 3',
    category: 'Cartas',
    rules: [
      'Ordena las 4 pilas de fundación desde el As hasta el Rey siguiendo cada palo.',
      'En el tablero principal apila cartas en orden descendente alternando color (negro y rojo).',
      'Los huecos vacíos del tablero solo pueden ocuparse con un Rey o una escalera encabezada por un Rey.',
      'Toca dos veces una carta para enviarla automáticamente si tiene destino válido. Usar Pista cuesta 10 Xoin.'
    ],
    controls: 'Toca una carta o columna para seleccionarla y toca su destino; usa Deshacer, Pista (10 Xoin) o Completar.'
  },
  {
    id: 'brisca',
    name: 'Brisca',
    shortDesc: 'Baraja española de 40 cartas contra la IA u online',
    category: 'Cartas',
    rules: [
      'Baraja española (Oros, Copas, Espadas y Bastos). Se reparten 3 cartas y la séptima marca la Muestra (Triunfo).',
      'Valor de puntos: As (11), Tres (10), Rey (4), Caballo (3) y Sota (2). Gana quien alcance 61 o más de los 120 puntos.',
      'No hay obligación de asistir ni montar. Cambia el 7 por una pinta superior, o el 2 si la muestra es 4, 5, 6 o 7.',
      'Quien gana cada baza roba primero del mazo hasta repartir las 40 cartas. Disponible en sala Online (2J).'
    ],
    controls: 'Toca una de tus 3 cartas para jugarla y pulsa Cambiar 7 o Cambiar 2 cuando corresponda.'
  },
  {
    id: 'sudoku',
    name: 'Sudoku',
    shortDesc: 'Cuadrícula clásica con solución única',
    category: 'Lógica',
    rules: [
      'Completa la cuadrícula 9×9 de modo que cada fila, columna y bloque 3×3 contenga los números del 1 al 9 sin repetir.',
      'Activa el modo Notas para apuntar candidatos provisionales en las casillas.',
      'Puedes usar Deshacer, Borrar o Pista (cada pista consume 10 Xoin).'
    ],
    controls: 'Toca una casilla y pulsa un número (1–9) o usa el teclado físico.'
  },
  {
    id: 'minesweeper',
    name: 'Buscaminas',
    shortDesc: 'Despeja el tablero evitando todas las minas',
    category: 'Clásico',
    rules: [
      'El primer clic siempre es seguro y despeja un área inicial.',
      'Cada número indica cuántas minas hay en las 8 casillas adyacentes.',
      'Pulsa sobre un número ya satisfecho con banderas para despejar vecinas al instante (chording).',
      'En móvil usa el conmutador Descubrir / Bandera.'
    ],
    controls: 'Clic o toque para descubrir; clic derecho o modo Bandera para marcar.'
  },
  {
    id: 'pong',
    name: 'Ping Pong 2D',
    shortDesc: 'Duelo arcade a 60 fps contra IA, local u online',
    category: 'Arcade',
    rules: [
      'El primer jugador en alcanzar 7 puntos gana la partida.',
      'El ángulo de rebote depende de la zona de la pala donde impacta la pelota.',
      'La velocidad aumenta ligeramente con cada intercambio continuo. Crea o únete a una sala Online (2J) sin registro.'
    ],
    controls: 'Teclado: W/S y ↑/↓. Táctil: arrastra el dedo sobre tu lado de la pista.'
  },
  {
    id: 'memory',
    name: 'Parejas de Cartas',
    shortDesc: 'Encuentra todas las parejas en Solo, IA, Local u Online (2J)',
    category: 'Cartas',
    rules: [
      'Voltea 2 cartas por turno intentando emparejar el mismo símbolo geométrico.',
      'Si formas una pareja conservas las cartas (y mantienes el turno frente a la IA, Local u Online).',
      'En solitario compites contra tu propio récord de intentos; en duelos gana quien reúna más parejas.',
      'Elige cuadrícula 4×4 (8 parejas), 4×5 (10 parejas) o 6×4 (12 parejas), con sala Online (2J).'
    ],
    controls: 'Toca dos cartas boca abajo para destaparlas.'
  },
  {
    id: 'checkers',
    name: 'Damas',
    shortDesc: 'Tablero 8×8 con capturas encadenadas y coronación (IA, Local, Online)',
    category: 'Tablero',
    rules: [
      'Cada jugador controla 12 fichas en las casillas oscuras de un tablero de 8×8.',
      'Mueve en diagonal hacia delante una casilla. La captura saltando sobre una ficha rival es obligatoria y admite saltos múltiples en cadena.',
      'Al llegar a la última fila rival la ficha corona en Dama y puede mover y capturar en diagonal tanto hacia delante como hacia atrás.',
      'Gana quien capture todas las fichas rivales o las deje sin movimientos legales. Disponible Vs IA, 2J Local y Online (2J).'
    ],
    controls: 'Toca una ficha iluminada para ver sus movimientos legales y toca la casilla destino.'
  },
  {
    id: 'chess',
    name: 'Ajedrez',
    shortDesc: 'Reglas oficiales 8×8 con enroque, al paso y coronación (IA y Online)',
    category: 'Estrategia',
    rules: [
      'Ajedrez clásico completo con movimiento legal validado, jaque, jaque mate y ahogado.',
      'Incluye enroque corto y largo, captura al paso y promoción de peón (Dama, Torre, Alfil o Caballo).',
      'Disponible contra IA (Normal o Difícil), 2 Jugadores en local (con giro automático opcional) y sala Online (2J).'
    ],
    controls: 'Toca una pieza para ver sus casillas legales y toca el destino para moverla.'
  },
  {
    id: 'cluedo',
    name: 'Cluedo',
    shortDesc: 'Deducción y misterio en la mansión (Solo Online 2–6J)',
    category: 'Estrategia',
    rules: [
      'Modalidad exclusivamente Online de 2 a 6 jugadores. El servidor guarda en secreto el sospechoso, el arma y la estancia del crimen.',
      'En tu turno tira 2 dados, recorre los pasillos o usa los pasadizos secretos de las esquinas (Cocina ↔ Estudio, Invernadero ↔ Salón).',
      'Al entrar en una estancia puedes hacer una Sospecha; el primer jugador en sentido horario que posea alguna de esas 3 cartas te mostrará 1 en secreto.',
      'Anota tus deducciones en la Libreta privada. Si estás seguro, lanza la Acusación final (fallar te elimina de actuar, pero sigues refutando).'
    ],
    controls: 'Tira dados, toca pasillos o estancias iluminadas, sospecha desde tu sala y apunta pistas en la Libreta.'
  },
  {
    id: 'billiards',
    name: 'Billar 2D',
    shortDesc: 'Bola 8 clásico con física 2D realista (Vs IA y Online 2J)',
    category: 'Arcade',
    rules: [
      'Reglas oficiales de Bola 8: tras el tiro de apertura, la primera bola legal embocada asigna tu grupo (Lisas 1–7 o Rayadas 9–15).',
      'Si cometes falta (meter la blanca, no tocar bola o golpear primero bola rival), el oponente obtiene Bola en mano para colocar la blanca.',
      'Limpia todo tu grupo de bolas y emboca limpiamente la Bola 8 negra para ganar (embocarla antes de tiempo o con falta pierde la partida).',
      'Disponible contra la IA (Fácil o Difícil) y en sala Online sincronizada (2J).'
    ],
    controls: 'Toca o arrastra sobre la mesa para apuntar el taco, ajusta la potencia y pulsa Golpear.'
  },
  {
    id: 'rummy',
    name: 'Rummy de Fichas',
    shortDesc: 'Combina tríos y escaleras de fichas 1–13 con comodines (IA y Online)',
    category: 'Tablero',
    rules: [
      'Cada jugador recibe 14 fichas numeradas del 1 al 13 en 4 colores (106 fichas totales, incluidos 2 Comodines).',
      'Para tu jugada de apertura debes bajar combinaciones válidas desde tu atril que sumen al menos 30 puntos.',
      'Combinaciones válidas: Tríos/Cuartetos del mismo número en colores distintos, o Escaleras de 3+ números consecutivos del mismo color.',
      'Una vez hayas abierto puedes añadir fichas o reorganizar los grupos de la mesa, pero todas las series sobre el tapete deben ser válidas al confirmar.'
    ],
    controls: 'Toca fichas de tu atril para seleccionarlas y pulsa Bajar grupo o Añadir a mesa; usa Deshacer turno si quieres corregir.'
  },
  {
    id: 'humanidad',
    name: 'Cartas contra la Humanidad',
    shortDesc: 'Humor negro, memes españoles y +18 con Zar rotatorio (IA, Fiesta y Online)',
    category: 'Social',
    rules: [
      'En cada ronda un jugador hace de Zar y lee en alto la Carta Negra con huecos en blanco.',
      'El resto elige de su mano la Carta Blanca (o 2 cartas si la frase tiene 2 huecos) más loca, absurda o +18 para completarla en secreto.',
      'Las respuestas se mezclan de forma anónima y el Zar corona la combinación más graciosa (+1 punto). Gana quien llegue primero a 5 o 7 puntos.',
      'Incluye modo Vs Bots IA, Fiesta Local pasando el móvil (3–8J) y salas Online (3–8J) con filtro opcional de cartas +18.'
    ],
    controls: 'Toca 1 o 2 cartas blancas de tu mano para previsualizar el combo y pulsa Enviar jugada secreta.'
  }
];
