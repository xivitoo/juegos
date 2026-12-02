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
  | 'virus';

export type SidebarTab = 'games' | 'daily' | 'records';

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
      'No se pueden repetir palabras durante la misma sesión.',
      'En modo Supervivencia o Online (2J) tienes un límite de tiempo por cada turno.'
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
      'Las fichas son compartidas con Blackjack y se recargan gratis si caen bajo el mínimo.'
    ],
    controls: 'Ajusta la apuesta y pulsa Girar (o barra espaciadora).'
  },
  {
    id: 'roulette',
    name: 'Ruleta',
    shortDesc: 'Ruleta europea con caballos, sectores y bola física',
    category: 'Azar',
    rules: [
      'Ruleta europea clásica de 37 casillas: 0 verde y números del 1 al 36 en rojo y negro (blanco en modo oscuro).',
      'Apuesta a Plenos (35:1), Caballos entre 2 números adyacentes (17:1), Docenas/Columnas (2:1) o Rojo/Negro/Par/Impar (1:1).',
      'Consulta y apuesta directamente por Sectores de la rueda: Voisins du Zéro, Tiers du Cylindre, Orphelins, Jeu Zéro o Vecinos (±2).',
      'Las fichas son compartidas con Blackjack y Tragaperras y se recargan gratis si caen bajo el mínimo.'
    ],
    controls: 'Toca el tapete, usa Caballo (2) o la pestaña Sectores y pulsa Girar.'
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
      'Toca dos veces una carta (o sobre una ya seleccionada) para enviarla automáticamente si tiene destino válido.'
    ],
    controls: 'Toca una carta o columna para seleccionarla y toca su destino; usa Deshacer, Pista o Completar.'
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
      'Puedes usar Deshacer, Borrar y hasta 3 pistas por partida.'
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
  }
];
