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
  | 'pong';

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
      'En modo Supervivencia tienes un límite de tiempo por cada turno.'
    ],
    controls: 'Escribe la palabra y pulsa Enter o Enviar.'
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
      'Blackjack natural paga 3:2. Puedes Doblar o Dividir parejas iniciales.'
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
    shortDesc: 'Baraja española de 40 cartas contra la IA',
    category: 'Cartas',
    rules: [
      'Baraja española (Oros, Copas, Espadas y Bastos). Se reparten 3 cartas y la séptima marca el palo de Triunfo.',
      'Valor de puntos: As (11), Tres (10), Rey (4), Caballo (3) y Sota (2). Gana quien alcance 61 o más de los 120 puntos.',
      'No hay obligación de asistir ni montar. Si el 7 de triunfo está en tu mano y hay una pinta superior, puedes cambiarlo.',
      'Quien gana cada baza roba primero del mazo hasta repartir las 40 cartas.'
    ],
    controls: 'Toca una de tus 3 cartas para jugarla en el tapete y pulsa Cambiar 7 cuando esté disponible.'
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
    shortDesc: 'Duelo arcade a 60 fps contra IA o local',
    category: 'Arcade',
    rules: [
      'El primer jugador en alcanzar 7 puntos gana la partida.',
      'El ángulo de rebote depende de la zona de la pala donde impacta la pelota.',
      'La velocidad aumenta ligeramente con cada intercambio continuo.'
    ],
    controls: 'Teclado: W/S y ↑/↓. Táctil: arrastra el dedo sobre tu lado de la pista.'
  }
];
