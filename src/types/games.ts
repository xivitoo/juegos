export type GameId =
  | 'wordle'
  | 'wordChain'
  | 'mastermind'
  | 'blackjack'
  | 'slots'
  | 'roulette'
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
    shortDesc: 'Ruleta europea con bola física y tablero completo',
    category: 'Azar',
    rules: [
      'Ruleta europea clásica de 37 casillas: 0 verde y números del 1 al 36 en rojo y negro (blanco en modo oscuro).',
      'Elige el valor de tu ficha y toca números individuales (35:1), docenas/columnas (2:1) o apuestas sencillas como Rojo, Negro, Par/Impar y 1–18/19–36 (1:1).',
      'Puedes combinar varias apuestas en la misma tirada, repetir la anterior o doblarla.',
      'Las fichas son compartidas con Blackjack y Tragaperras y se recargan gratis si caen bajo el mínimo.'
    ],
    controls: 'Selecciona ficha, toca el tapete para apostar y pulsa Girar (o barra espaciadora).'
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
