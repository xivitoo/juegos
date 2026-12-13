import { GAME_CATALOG, GameId } from '../types/games';
import { syncChallengeClaimApi } from './gachaClient';
import {
  ChallengeTelemetry,
  DailyLoyaltyState,
  storageService,
  SuiteStats,
} from './storageService';

export type ChallengeScope = GameId | 'suite';

export type ChallengeKind =
  | 'xoin'
  | 'bet'
  | 'wins'
  | 'played'
  | 'score'
  | 'streak'
  | 'speed'
  | 'special';

export interface ChallengeContext {
  stats: SuiteStats;
  chips: number;
  loyalty: DailyLoyaltyState;
  telemetry: ChallengeTelemetry;
}

export interface ChallengeDefinition {
  id: string;
  gameId: ChallengeScope;
  gameName: string;
  title: string;
  kind: ChallengeKind;
  unit: string;
  comparator?: 'gte' | 'lte';
  tiers: number[];
  rewards: number[];
  describe: (target: number) => string;
  getValue: (ctx: ChallengeContext) => number | null;
}

export interface EvaluatedChallenge {
  def: ChallengeDefinition;
  claimedCount: number;
  totalTiers: number;
  isAllCompleted: boolean;
  activeTierIndex: number;
  currentTarget: number;
  currentReward: number;
  rawValue: number | null;
  progressPct: number;
  isReadyToClaim: boolean;
}

const fmt = (n: number): string => n.toLocaleString('es-ES');

const gameNameMap: Record<GameId, string> = GAME_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item.name;
    return acc;
  },
  {} as Record<GameId, string>
);

function getGameWins(stats: SuiteStats, id: GameId): number {
  switch (id) {
    case 'wordle':
      return Object.values(stats.wordle).reduce((a, s) => a + s.won, 0);
    case 'wordChain':
      return stats.wordChain.bestStreakAI;
    case 'mastermind':
      return stats.mastermind.won;
    case 'blackjack':
      return stats.blackjack.handsWon;
    case 'slots':
      return stats.slots.wins;
    case 'roulette':
      return stats.roulette.wins;
    case 'solitaire':
      return stats.solitaire.won;
    case 'brisca':
      return stats.brisca.won;
    case 'sudoku':
      return (
        stats.sudoku.completedEasy +
        stats.sudoku.completedMedium +
        stats.sudoku.completedHard
      );
    case 'minesweeper':
      return (
        stats.minesweeper.wonBeginner +
        stats.minesweeper.wonIntermediate +
        stats.minesweeper.wonExpert
      );
    case 'pong':
      return stats.pong.winsAI;
    case 'parchis':
      return stats.parchis.won;
    case 'battleship':
      return stats.battleship.won;
    case 'connect4':
      return stats.connect4.won;
    case 'tictactoe':
      return stats.tictactoe.won;
    case 'scrabble':
      return stats.scrabble.won;
    case 'virus':
      return stats.virus.won;
    case 'oca':
      return stats.oca.won;
    case 'impostor':
      return stats.impostor.won;
    case 'pinturillo':
      return stats.pinturillo.won;
    case 'yahtzee':
      return stats.yahtzee.won;
    case 'pueblo':
      return stats.pueblo.won;
    case 'domino':
      return stats.domino.won;
    case 'presidente':
      return stats.presidente.won;
    case 'mentiroso':
      return stats.mentiroso.won;
    case 'uno':
      return stats.uno.won;
    case 'ronda':
      return stats.ronda.won;
    case 'jenga':
      return stats.jenga.won;
    case 'chinchon':
      return stats.chinchon.won;
    case 'poker':
      return stats.poker.won;
    case 'monopoly':
      return stats.monopoly.won;
    case 'catan':
      return stats.catan.won;
    case 'memory':
      return stats.memory.won;
    case 'checkers':
      return stats.checkers.won;
    case 'chess':
      return stats.chess.won;
    case 'bingo':
      return stats.bingo.won;
    case 'cluedo':
      return stats.cluedo.won;
    case 'billiards':
      return stats.billiards.won;
    case 'rummy':
      return stats.rummy.won;
    case 'humanidad':
      return stats.humanidad.won;
  }
}

function getGamePlayed(stats: SuiteStats, id: GameId): number {
  switch (id) {
    case 'wordle':
      return Object.values(stats.wordle).reduce((a, s) => a + s.played, 0);
    case 'wordChain':
      return stats.wordChain.gamesPlayed;
    case 'mastermind':
      return stats.mastermind.played;
    case 'blackjack':
      return stats.blackjack.handsPlayed;
    case 'slots':
      return stats.slots.spins;
    case 'roulette':
      return stats.roulette.spins;
    case 'solitaire':
      return stats.solitaire.played;
    case 'brisca':
      return stats.brisca.played;
    case 'sudoku':
      return (
        stats.sudoku.completedEasy +
        stats.sudoku.completedMedium +
        stats.sudoku.completedHard
      );
    case 'minesweeper':
      return (
        stats.minesweeper.wonBeginner +
        stats.minesweeper.wonIntermediate +
        stats.minesweeper.wonExpert
      );
    case 'pong':
      return stats.pong.winsAI + stats.pong.lossesAI + stats.pong.matchesLocal;
    case 'parchis':
      return stats.parchis.played;
    case 'battleship':
      return stats.battleship.played;
    case 'connect4':
      return stats.connect4.won + stats.connect4.drawn + stats.connect4.lost;
    case 'tictactoe':
      return stats.tictactoe.won + stats.tictactoe.drawn + stats.tictactoe.lost;
    case 'scrabble':
      return stats.scrabble.played;
    case 'virus':
      return stats.virus.played;
    case 'oca':
      return stats.oca.played;
    case 'impostor':
      return stats.impostor.played;
    case 'pinturillo':
      return stats.pinturillo.played;
    case 'yahtzee':
      return stats.yahtzee.played;
    case 'pueblo':
      return stats.pueblo.played;
    case 'domino':
      return stats.domino.played;
    case 'presidente':
      return stats.presidente.played;
    case 'mentiroso':
      return stats.mentiroso.played;
    case 'uno':
      return stats.uno.played;
    case 'ronda':
      return stats.ronda.played;
    case 'jenga':
      return stats.jenga.played;
    case 'chinchon':
      return stats.chinchon.played;
    case 'poker':
      return stats.poker.played;
    case 'monopoly':
      return stats.monopoly.played;
    case 'catan':
      return stats.catan.played;
    case 'memory':
      return stats.memory.played;
    case 'checkers':
      return stats.checkers.won + stats.checkers.drawn + stats.checkers.lost;
    case 'chess':
      return stats.chess.won + stats.chess.drawn + stats.chess.lost;
    case 'bingo':
      return stats.bingo.played;
    case 'cluedo':
      return stats.cluedo.played;
    case 'billiards':
      return stats.billiards.won + stats.billiards.drawn + stats.billiards.lost;
    case 'rummy':
      return stats.rummy.played;
    case 'humanidad':
      return stats.humanidad.played;
  }
}

function getTotalGamesPlayed(stats: SuiteStats): number {
  return GAME_CATALOG.reduce((sum, g) => sum + getGamePlayed(stats, g.id), 0);
}

function getDistinctGamesWon(stats: SuiteStats): number {
  let count = 0;
  for (const g of GAME_CATALOG) {
    if (g.id === 'wordChain') {
      if (stats.wordChain.bestStreakAI > 0 || stats.wordChain.bestStreakSurvival > 0) count++;
    } else if (getGameWins(stats, g.id) > 0) {
      count++;
    }
  }
  return count;
}

function getTotalXoinEarned(telemetry: ChallengeTelemetry): number {
  return Object.values(telemetry.xoinEarnedByGame).reduce((acc, v) => acc + (v || 0), 0);
}

function winsChallenge(
  gameId: GameId,
  idSuffix: string,
  title: string,
  tiers: number[],
  rewards: number[],
  describe?: (t: number) => string
): ChallengeDefinition {
  const name = gameNameMap[gameId];
  return {
    id: `${gameId}_${idSuffix}`,
    gameId,
    gameName: name,
    title,
    kind: 'wins',
    unit: 'victorias',
    tiers,
    rewards,
    describe: describe || ((t) => `Gana ${fmt(t)} ${t === 1 ? 'partida' : 'partidas'} en ${name}`),
    getValue: (ctx) => getGameWins(ctx.stats, gameId),
  };
}

function playedChallenge(
  gameId: GameId,
  idSuffix: string,
  title: string,
  tiers: number[],
  rewards: number[],
  describe?: (t: number) => string
): ChallengeDefinition {
  const name = gameNameMap[gameId];
  return {
    id: `${gameId}_${idSuffix}`,
    gameId,
    gameName: name,
    title,
    kind: 'played',
    unit: 'partidas',
    tiers,
    rewards,
    describe: describe || ((t) => `Completa ${fmt(t)} partidas en ${name}`),
    getValue: (ctx) => getGamePlayed(ctx.stats, gameId),
  };
}

function xoinChallenge(
  gameId: GameId,
  idSuffix: string,
  title: string,
  tiers: number[],
  rewards: number[],
  describe?: (t: number) => string
): ChallengeDefinition {
  const name = gameNameMap[gameId];
  return {
    id: `${gameId}_${idSuffix}`,
    gameId,
    gameName: name,
    title,
    kind: 'xoin',
    unit: 'Xoin',
    tiers,
    rewards,
    describe: describe || ((t) => `Gana ${fmt(t)} Xoin en ${name}`),
    getValue: (ctx) => ctx.telemetry.xoinEarnedByGame[gameId] || 0,
  };
}

function betChallenge(
  gameId: GameId,
  idSuffix: string,
  title: string,
  tiers: number[],
  rewards: number[],
  describe?: (t: number) => string
): ChallengeDefinition {
  const name = gameNameMap[gameId];
  return {
    id: `${gameId}_${idSuffix}`,
    gameId,
    gameName: name,
    title,
    kind: 'bet',
    unit: 'Xoin',
    tiers,
    rewards,
    describe: describe || ((t) => `Apuesta un total de ${fmt(t)} Xoin en ${name}`),
    getValue: (ctx) => ctx.telemetry.xoinBetByGame[gameId] || 0,
  };
}

export const CHALLENGES_CATALOG: ChallengeDefinition[] = [
  // ========================
  // SUITE GLOBAL (ASCENDING)
  // ========================
  {
    id: 'suite_wallet_peak',
    gameId: 'suite',
    gameName: 'Suite XivIoT',
    title: 'Bóveda en crecimiento',
    kind: 'xoin',
    unit: 'Xoin',
    tiers: [1500, 5000, 15000, 50000, 150000],
    rewards: [75, 250, 750, 2500, 6000],
    describe: (t) => `Reúne ${fmt(t)} Xoin en tu cartera única`,
    getValue: (ctx) => ctx.chips,
  },
  {
    id: 'suite_xoin_earned',
    gameId: 'suite',
    gameName: 'Suite XivIoT',
    title: 'Fortuna acumulada',
    kind: 'xoin',
    unit: 'Xoin',
    tiers: [1000, 10000, 50000, 200000],
    rewards: [100, 500, 2000, 7500],
    describe: (t) => `Gana ${fmt(t)} Xoin sumando premios de todos los juegos`,
    getValue: (ctx) => getTotalXoinEarned(ctx.telemetry),
  },
  {
    id: 'suite_total_played',
    gameId: 'suite',
    gameName: 'Suite XivIoT',
    title: 'Maratón de la Suite',
    kind: 'played',
    unit: 'partidas',
    tiers: [10, 50, 150, 400, 1000],
    rewards: [40, 120, 350, 900, 2500],
    describe: (t) => `Juega ${fmt(t)} partidas acumuladas entre todos los juegos`,
    getValue: (ctx) => getTotalGamesPlayed(ctx.stats),
  },
  {
    id: 'suite_explorer_wins',
    gameId: 'suite',
    gameName: 'Suite XivIoT',
    title: 'Campeón versátil',
    kind: 'special',
    unit: 'juegos',
    tiers: [5, 12, 24, GAME_CATALOG.length],
    rewards: [60, 200, 600, 2000],
    describe: (t) => `Consigue al menos 1 victoria en ${fmt(t)} juegos distintos`,
    getValue: (ctx) => getDistinctGamesWon(ctx.stats),
  },
  {
    id: 'suite_loyalty_streak',
    gameId: 'suite',
    gameName: 'Suite XivIoT',
    title: 'Fidelidad diaria',
    kind: 'streak',
    unit: 'días',
    tiers: [3, 7, 10, 20, 30],
    rewards: [40, 100, 250, 600, 1500],
    describe: (t) => `Mantén una racha de ${fmt(t)} días seguidos entrando a la suite`,
    getValue: (ctx) => ctx.loyalty.streak,
  },
  {
    id: 'suite_hints_used',
    gameId: 'suite',
    gameName: 'Suite XivIoT',
    title: 'Consultor de pistas',
    kind: 'special',
    unit: 'pistas',
    tiers: [1, 5, 15, 40],
    rewards: [15, 45, 120, 300],
    describe: (t) => `Utiliza ${fmt(t)} ${t === 1 ? 'pista' : 'pistas'} con Xoin en juegos de lógica o palabras`,
    getValue: (ctx) => ctx.telemetry.hintsUsed,
  },

  // ========================
  // CASINO & AZAR (XOIN + GIROS + PREMIOS)
  // ========================
  xoinChallenge(
    'blackjack',
    'xoin',
    'Fiebre del 21',
    [1000, 10000, 50000, 250000],
    [100, 500, 2000, 8000],
    (t) => `Gana ${fmt(t)} Xoin en Blackjack`
  ),
  winsChallenge('blackjack', 'wins', 'Manos ganadoras en 21', [5, 25, 100, 300], [35, 120, 400, 1200], (t) => `Gana ${fmt(t)} manos frente a la banca`),
  {
    id: 'blackjack_naturals',
    gameId: 'blackjack',
    gameName: 'Blackjack',
    title: 'Blackjack natural',
    kind: 'special',
    unit: 'Blackjacks',
    tiers: [1, 5, 20, 60],
    rewards: [40, 150, 500, 1500],
    describe: (t) => `Consigue ${fmt(t)} ${t === 1 ? 'Blackjack natural (As + 10/figura)' : 'Blackjacks naturales'}`,
    getValue: (ctx) => ctx.stats.blackjack.blackjacks,
  },
  betChallenge('blackjack', 'bets', 'Apostador de mesa', [500, 5000, 25000, 100000], [40, 200, 750, 2500]),

  xoinChallenge(
    'roulette',
    'xoin',
    'Rey de la Ruleta',
    [1000, 10000, 50000, 200000],
    [100, 500, 2000, 7500],
    (t) => `Gana ${fmt(t)} Xoin en la Ruleta`
  ),
  playedChallenge('roulette', 'spins', 'Giro europeo', [10, 50, 200, 600], [30, 120, 400, 1200], (t) => `Realiza ${fmt(t)} giros de Ruleta`),
  winsChallenge('roulette', 'wins', 'Acierto en el tapete', [3, 15, 60, 200], [35, 130, 450, 1300], (t) => `Acierta premio en ${fmt(t)} tiradas de Ruleta`),
  {
    id: 'roulette_biggest',
    gameId: 'roulette',
    gameName: 'Ruleta',
    title: 'Pleno de película',
    kind: 'score',
    unit: 'Xoin',
    tiers: [200, 750, 2000, 5000],
    rewards: [50, 180, 550, 1500],
    describe: (t) => `Consigue un premio de ${fmt(t)} Xoin o más en un solo giro de Ruleta`,
    getValue: (ctx) => ctx.stats.roulette.biggestWin,
  },

  xoinChallenge(
    'slots',
    'xoin',
    'Cazador de Jackpots',
    [500, 3000, 15000, 75000],
    [60, 250, 1000, 4000],
    (t) => `Gana ${fmt(t)} Xoin en Tragaperras`
  ),
  playedChallenge('slots', 'spins', 'Rodillos girando', [15, 75, 250, 800], [30, 110, 380, 1100], (t) => `Haz girar los rodillos ${fmt(t)} veces`),
  winsChallenge('slots', 'wins', 'Líneas alineadas', [5, 25, 100, 350], [35, 120, 400, 1200], (t) => `Obtén ${fmt(t)} tiradas premiadas en Tragaperras`),
  {
    id: 'slots_biggest',
    gameId: 'slots',
    gameName: 'Tragaperras',
    title: 'Super línea 5×5',
    kind: 'score',
    unit: 'Xoin',
    tiers: [150, 500, 1500, 4000],
    rewards: [45, 160, 480, 1200],
    describe: (t) => `Gana ${fmt(t)} Xoin o más en una sola tirada de Tragaperras`,
    getValue: (ctx) => ctx.stats.slots.biggestWin,
  },

  xoinChallenge(
    'bingo',
    'xoin',
    'Fortuna del Bombo',
    [500, 2500, 10000, 50000],
    [60, 220, 800, 3000],
    (t) => `Gana ${fmt(t)} Xoin cantando Línea o Bingo`
  ),
  winsChallenge('bingo', 'wins', '¡BINGO! cantados', [1, 5, 15, 40], [40, 150, 450, 1200], (t) => `Canta ¡Bingo! victorioso ${fmt(t)} ${t === 1 ? 'vez' : 'veces'}`),
  playedChallenge('bingo', 'played', 'Asiduo de la sala', [3, 15, 40, 100], [25, 90, 280, 750], (t) => `Participa en ${fmt(t)} partidas de Bingo 90 Bolas`),
  betChallenge('bingo', 'bets', 'Cartones en juego', [100, 1000, 5000, 20000], [30, 120, 420, 1400], (t) => `Apuesta un total de ${fmt(t)} Xoin en cartones de Bingo`),

  xoinChallenge(
    'poker',
    'xoin',
    'Tiburón del Hold\'em',
    [500, 5000, 25000, 100000],
    [70, 300, 1200, 4500],
    (t) => `Cobra ${fmt(t)} Xoin en mesas de Póker Hold'em`
  ),
  winsChallenge('poker', 'wins', 'Rey de la mesa', [1, 5, 20, 60], [45, 160, 500, 1500]),
  playedChallenge('poker', 'played', 'Ciegas y faroles', [3, 15, 50, 150], [30, 110, 350, 1000]),

  winsChallenge('yahtzee', 'wins', 'Póker de dados', [1, 5, 20, 60], [35, 120, 400, 1100]),
  {
    id: 'yahtzee_score',
    gameId: 'yahtzee',
    gameName: 'Yahtzee',
    title: 'Reyahtzee y 6 dados',
    kind: 'score',
    unit: 'pts',
    tiers: [180, 260, 360, 500],
    rewards: [30, 90, 250, 750],
    describe: (t) => `Supera los ${fmt(t)} puntos en una partida de Yahtzee`,
    getValue: (ctx) => ctx.stats.yahtzee.bestScore,
  },
  playedChallenge('yahtzee', 'played', 'Cubilete incansable', [3, 15, 50, 150], [20, 75, 220, 600]),

  // ========================
  // PALABRAS
  // ========================
  winsChallenge('wordle', 'wins', 'Léxico español', [5, 25, 100, 300], [35, 120, 400, 1200], (t) => `Adivina ${fmt(t)} palabras ocultas en Wordle`),
  {
    id: 'wordle_streak',
    gameId: 'wordle',
    gameName: 'Wordle',
    title: 'Racha diaria imparable',
    kind: 'streak',
    unit: 'victorias',
    tiers: [3, 10, 25, 50],
    rewards: [35, 120, 380, 1000],
    describe: (t) => `Alcanza una racha máxima de ${fmt(t)} victorias en cualquier tamaño de Wordle`,
    getValue: (ctx) => Math.max(...Object.values(ctx.stats.wordle).map((s) => s.maxStreak), 0),
  },
  {
    id: 'wordle_fast',
    gameId: 'wordle',
    gameName: 'Wordle',
    title: 'Ojo clínico (≤3 intentos)',
    kind: 'special',
    unit: 'palabras',
    tiers: [3, 15, 50, 150],
    rewards: [30, 110, 350, 950],
    describe: (t) => `Resuelve ${fmt(t)} palabras de Wordle en 3 intentos o menos`,
    getValue: (ctx) =>
      Object.values(ctx.stats.wordle).reduce(
        (acc, s) => acc + (s.distribution[0] || 0) + (s.distribution[1] || 0) + (s.distribution[2] || 0),
        0
      ),
  },
  {
    id: 'wordle_polyglot',
    gameId: 'wordle',
    gameName: 'Wordle',
    title: 'Todas las longitudes (4–8)',
    kind: 'special',
    unit: 'modos',
    tiers: [2, 3, 4, 5],
    rewards: [25, 60, 140, 320],
    describe: (t) => `Gana al menos una partida en ${fmt(t)} longitudes diferentes (4 a 8 letras)`,
    getValue: (ctx) => Object.values(ctx.stats.wordle).filter((s) => s.won > 0).length,
  },

  {
    id: 'wordChain_chained',
    gameId: 'wordChain',
    gameName: 'Palabras Encadenadas',
    title: 'Cadena infinita',
    kind: 'score',
    unit: 'palabras',
    tiers: [25, 150, 500, 1500],
    rewards: [30, 110, 350, 1000],
    describe: (t) => `Conecta ${fmt(t)} palabras en Palabras Encadenadas`,
    getValue: (ctx) => ctx.stats.wordChain.totalWordsChained,
  },
  {
    id: 'wordChain_ai_streak',
    gameId: 'wordChain',
    gameName: 'Palabras Encadenadas',
    title: 'Duelo contra la IA',
    kind: 'streak',
    unit: 'palabras',
    tiers: [5, 15, 35, 75],
    rewards: [25, 85, 250, 700],
    describe: (t) => `Alcanza una racha de ${fmt(t)} palabras en modo IA`,
    getValue: (ctx) => ctx.stats.wordChain.bestStreakAI,
  },
  {
    id: 'wordChain_survival',
    gameId: 'wordChain',
    gameName: 'Palabras Encadenadas',
    title: 'Supervivencia contrarreloj',
    kind: 'streak',
    unit: 'palabras',
    tiers: [5, 15, 30, 60],
    rewards: [30, 95, 280, 750],
    describe: (t) => `Encadena ${fmt(t)} palabras en modo Supervivencia`,
    getValue: (ctx) => ctx.stats.wordChain.bestStreakSurvival,
  },

  winsChallenge('scrabble', 'wins', 'Maestro del atril', [1, 5, 20, 50], [40, 150, 480, 1300]),
  {
    id: 'scrabble_best',
    gameId: 'scrabble',
    gameName: 'Scrabble',
    title: 'Casilla triple (×3P)',
    kind: 'score',
    unit: 'pts',
    tiers: [80, 150, 240, 350],
    rewards: [30, 100, 280, 750],
    describe: (t) => `Logra una puntuación de ${fmt(t)} puntos en una partida de Scrabble`,
    getValue: (ctx) => ctx.stats.scrabble.bestScore,
  },
  playedChallenge('scrabble', 'played', 'Palabras cruzadas', [3, 15, 40, 100], [25, 90, 260, 700]),

  // ========================
  // LÓGICA, PUZLES & SOLITARIO
  // ========================
  winsChallenge('mastermind', 'wins', 'Descifrador de códigos', [3, 15, 50, 150], [30, 110, 350, 950]),
  {
    id: 'mastermind_min_attempts',
    gameId: 'mastermind',
    gameName: 'Mastermind',
    title: 'Deducción quirúrgica',
    kind: 'speed',
    unit: 'intentos',
    comparator: 'lte',
    tiers: [6, 4, 3],
    rewards: [40, 140, 400],
    describe: (t) => `Resuelve un código secreto de Mastermind en ${t} intentos o menos`,
    getValue: (ctx) => ctx.stats.mastermind.bestAttempts,
  },
  playedChallenge('mastermind', 'played', 'Analista de símbolos', [5, 25, 80, 200], [20, 75, 240, 650]),

  {
    id: 'sudoku_easy',
    gameId: 'sudoku',
    gameName: 'Sudoku',
    title: 'Lógica en 9×9 (Fácil)',
    kind: 'wins',
    unit: 'Sudokus',
    tiers: [1, 5, 15, 40],
    rewards: [25, 90, 260, 700],
    describe: (t) => `Completa ${fmt(t)} Sudokus en dificultad Fácil`,
    getValue: (ctx) => ctx.stats.sudoku.completedEasy,
  },
  {
    id: 'sudoku_medium',
    gameId: 'sudoku',
    gameName: 'Sudoku',
    title: 'Orden táctico (Medio)',
    kind: 'wins',
    unit: 'Sudokus',
    tiers: [1, 5, 15, 40],
    rewards: [35, 120, 360, 950],
    describe: (t) => `Completa ${fmt(t)} Sudokus en dificultad Media`,
    getValue: (ctx) => ctx.stats.sudoku.completedMedium,
  },
  {
    id: 'sudoku_hard',
    gameId: 'sudoku',
    gameName: 'Sudoku',
    title: 'Mente maestra (Difícil)',
    kind: 'wins',
    unit: 'Sudokus',
    tiers: [1, 5, 15, 40],
    rewards: [50, 180, 520, 1400],
    describe: (t) => `Completa ${fmt(t)} Sudokus en dificultad Difícil`,
    getValue: (ctx) => ctx.stats.sudoku.completedHard,
  },
  {
    id: 'sudoku_speed',
    gameId: 'sudoku',
    gameName: 'Sudoku',
    title: 'Contrarreloj en Sudoku',
    kind: 'speed',
    unit: 'seg',
    comparator: 'lte',
    tiers: [600, 300, 180],
    rewards: [35, 120, 350],
    describe: (t) => `Completa un Sudoku Fácil en ${Math.floor(t / 60)} minutos o menos`,
    getValue: (ctx) => ctx.stats.sudoku.bestTimeEasy,
  },

  {
    id: 'minesweeper_beg',
    gameId: 'minesweeper',
    gameName: 'Buscaminas',
    title: 'Campo minado 9×9',
    kind: 'wins',
    unit: 'victorias',
    tiers: [1, 5, 20, 50],
    rewards: [25, 90, 280, 750],
    describe: (t) => `Despeja ${fmt(t)} tableros Principiante (9×9) en Buscaminas`,
    getValue: (ctx) => ctx.stats.minesweeper.wonBeginner,
  },
  {
    id: 'minesweeper_int',
    gameId: 'minesweeper',
    gameName: 'Buscaminas',
    title: 'Zapador 16×16',
    kind: 'wins',
    unit: 'victorias',
    tiers: [1, 5, 15, 40],
    rewards: [40, 140, 420, 1100],
    describe: (t) => `Gana ${fmt(t)} partidas en Buscaminas Intermedio (16×16)`,
    getValue: (ctx) => ctx.stats.minesweeper.wonIntermediate,
  },
  {
    id: 'minesweeper_exp',
    gameId: 'minesweeper',
    gameName: 'Buscaminas',
    title: 'Escuadrón Experto (30×16)',
    kind: 'wins',
    unit: 'victorias',
    tiers: [1, 3, 10, 25],
    rewards: [65, 220, 650, 1600],
    describe: (t) => `Supera ${fmt(t)} tableros Experto sin detonar minas`,
    getValue: (ctx) => ctx.stats.minesweeper.wonExpert,
  },
  {
    id: 'minesweeper_speed',
    gameId: 'minesweeper',
    gameName: 'Buscaminas',
    title: 'Reflejos de desactivación',
    kind: 'speed',
    unit: 'seg',
    comparator: 'lte',
    tiers: [120, 60, 30],
    rewards: [30, 110, 320],
    describe: (t) => `Completa Buscaminas 9×9 en ${t} segundos o menos`,
    getValue: (ctx) => ctx.stats.minesweeper.bestTimeBeginner,
  },

  winsChallenge('solitaire', 'wins', 'Fundación completa', [1, 5, 20, 60], [35, 130, 400, 1100]),
  playedChallenge('solitaire', 'played', 'Barajas de Klondike', [5, 20, 60, 150], [20, 75, 230, 600]),
  {
    id: 'solitaire_speed',
    gameId: 'solitaire',
    gameName: 'Solitario',
    title: 'Manos rápidas en Solitario',
    kind: 'speed',
    unit: 'seg',
    comparator: 'lte',
    tiers: [480, 240, 150],
    rewards: [35, 120, 340],
    describe: (t) => `Gana un Solitario en ${t} segundos o menos`,
    getValue: (ctx) => ctx.stats.solitaire.bestTime,
  },

  winsChallenge('memory', 'wins', 'Memoria fotográfica', [1, 5, 20, 60], [30, 110, 350, 950]),
  playedChallenge('memory', 'played', 'Entrenamiento visual', [3, 15, 50, 150], [20, 70, 210, 580]),
  {
    id: 'memory_best',
    gameId: 'memory',
    gameName: 'Parejas de Cartas',
    title: 'Tablero limpio',
    kind: 'score',
    unit: 'parejas',
    tiers: [6, 10, 12],
    rewards: [25, 80, 220],
    describe: (t) => `Consigue ${fmt(t)} parejas o puntos en una partida`,
    getValue: (ctx) => ctx.stats.memory.bestScore,
  },

  // ========================
  // ARCADE & HABILIDAD
  // ========================
  winsChallenge('billiards', 'wins', 'Bola 8 impecable', [1, 5, 20, 60], [35, 130, 420, 1200]),
  playedChallenge('billiards', 'played', 'Taco y tiza', [3, 15, 50, 150], [20, 75, 240, 650]),
  xoinChallenge('billiards', 'xoin', 'Premios en el tapete', [40, 200, 800, 2500], [30, 110, 360, 1000]),

  winsChallenge('pong', 'wins', 'Pala invencible vs IA', [1, 5, 20, 60], [30, 110, 350, 950]),
  {
    id: 'pong_local',
    gameId: 'pong',
    gameName: 'Ping Pong 2D',
    title: 'Duelo compartido',
    kind: 'special',
    unit: 'duelos',
    tiers: [1, 5, 15, 40],
    rewards: [25, 80, 240, 650],
    describe: (t) => `Juega ${fmt(t)} duelos locales en Ping Pong 2D`,
    getValue: (ctx) => ctx.stats.pong.matchesLocal,
  },
  playedChallenge('pong', 'played', 'Pista arcade', [3, 15, 50, 150], [20, 75, 230, 600]),

  {
    id: 'jenga_height',
    gameId: 'jenga',
    gameName: 'Jenga 3D',
    title: 'Pulso de cirujano',
    kind: 'score',
    unit: 'bloques',
    tiers: [5, 12, 22, 35],
    rewards: [30, 110, 340, 950],
    describe: (t) => `Extrae ${fmt(t)} bloques en una sola torre de Jenga 3D`,
    getValue: (ctx) => ctx.stats.jenga.bestScore,
  },
  winsChallenge('jenga', 'wins', 'Torre en pie', [1, 5, 20, 60], [30, 110, 350, 950]),
  playedChallenge('jenga', 'played', 'Arquitecto de madera', [3, 15, 45, 120], [20, 75, 220, 600]),

  // ========================
  // TABLERO & ESTRATEGIA
  // ========================
  winsChallenge('chess', 'wins', 'Jaque mate real', [1, 5, 20, 60], [45, 160, 520, 1450]),
  playedChallenge('chess', 'played', 'Estudio de aperturas', [3, 15, 50, 150], [25, 85, 260, 700]),
  xoinChallenge('chess', 'xoin', 'Gran Maestro en Xoin', [40, 200, 800, 2500], [30, 115, 360, 1000]),

  winsChallenge('checkers', 'wins', 'Coronación en Damas', [1, 5, 20, 60], [35, 130, 420, 1150]),
  playedChallenge('checkers', 'played', 'Capturas encadenadas', [3, 15, 50, 150], [20, 75, 230, 620]),
  xoinChallenge('checkers', 'xoin', 'Trofeos de Damas', [40, 200, 800, 2500], [30, 110, 350, 950]),

  winsChallenge('connect4', 'wins', 'Cuatro en línea', [1, 5, 20, 60], [30, 110, 350, 950]),
  playedChallenge('connect4', 'played', 'Gravedad táctica', [5, 20, 60, 150], [20, 75, 230, 620]),
  xoinChallenge('connect4', 'xoin', 'Xoin en 4 en Raya', [40, 200, 800, 2500], [30, 110, 350, 950]),

  winsChallenge('tictactoe', 'wins', 'Tres en línea', [1, 5, 20, 60], [25, 90, 280, 780]),
  {
    id: 'tictactoe_unbeaten',
    gameId: 'tictactoe',
    gameName: '3 en Raya',
    title: 'Muro imbatible (V + E)',
    kind: 'special',
    unit: 'partidas',
    tiers: [5, 25, 75, 200],
    rewards: [20, 75, 220, 600],
    describe: (t) => `Suma ${fmt(t)} victorias o empates en 3 en Raya`,
    getValue: (ctx) => ctx.stats.tictactoe.won + ctx.stats.tictactoe.drawn,
  },
  playedChallenge('tictactoe', 'played', 'Veterano del 3×3', [5, 20, 60, 150], [20, 70, 210, 560]),

  winsChallenge('battleship', 'wins', 'Almirante de flota', [1, 5, 20, 60], [40, 150, 460, 1250]),
  playedChallenge('battleship', 'played', 'Radar naval 10×10', [3, 15, 45, 120], [25, 85, 250, 680]),
  xoinChallenge('battleship', 'xoin', 'Botín naval', [50, 250, 1000, 3000], [35, 125, 400, 1100]),

  winsChallenge('parchis', 'wins', 'Rey del Parchís', [1, 5, 20, 60], [40, 150, 460, 1250]),
  playedChallenge('parchis', 'played', 'Seguros y puentes', [3, 15, 45, 120], [25, 85, 250, 680]),
  xoinChallenge('parchis', 'xoin', 'Fichas en meta', [50, 250, 1000, 3000], [35, 125, 400, 1100]),

  winsChallenge('oca', 'wins', 'De oca a oca', [1, 5, 20, 60], [35, 125, 390, 1050]),
  playedChallenge('oca', 'played', 'Camino al jardín', [3, 15, 45, 120], [20, 75, 225, 600]),

  winsChallenge('monopoly', 'wins', 'Magnate inmobiliario', [1, 5, 15, 40], [50, 180, 560, 1500]),
  playedChallenge('monopoly', 'played', 'Calles y hoteles', [3, 10, 30, 80], [30, 100, 300, 800]),
  xoinChallenge('monopoly', 'xoin', 'Dividendos en Xoin', [60, 300, 1200, 3600], [40, 140, 450, 1250]),

  winsChallenge('catan', 'wins', 'Señor de Catan', [1, 5, 15, 40], [50, 180, 560, 1500]),
  playedChallenge('catan', 'played', 'Colonizador insular', [3, 10, 30, 80], [30, 100, 300, 800]),
  xoinChallenge('catan', 'xoin', 'Rutas comerciales', [60, 300, 1200, 3600], [40, 140, 450, 1250]),

  winsChallenge('domino', 'wins', 'Doble seis maestro', [1, 5, 20, 60], [35, 130, 410, 1100]),
  playedChallenge('domino', 'played', 'Fichas sobre la mesa', [3, 15, 45, 120], [20, 75, 225, 600]),
  xoinChallenge('domino', 'xoin', 'Trancas ganadas', [40, 200, 800, 2500], [30, 110, 350, 950]),

  winsChallenge('cluedo', 'wins', 'Detective de mansión', [1, 5, 15, 40], [55, 190, 580, 1550], (t) => `Resuelve correctamente el misterio de Cluedo ${fmt(t)} ${t === 1 ? 'vez' : 'veces'}`),
  playedChallenge('cluedo', 'played', 'Noches de investigación', [3, 10, 30, 80], [30, 100, 300, 820]),
  xoinChallenge('cluedo', 'xoin', 'Honorarios del caso', [60, 300, 1200, 3600], [40, 140, 450, 1250]),

  winsChallenge('rummy', 'wins', 'Maestro del Rummy', [1, 5, 20, 60], [40, 145, 450, 1200]),
  playedChallenge('rummy', 'played', 'Tríos y escaleras', [3, 15, 45, 120], [25, 85, 250, 680]),
  xoinChallenge('rummy', 'xoin', 'Botín de fichas', [50, 250, 1000, 3000], [35, 125, 400, 1100]),

  // ========================
  // CARTAS ESPAÑOLAS Y MODERNAS
  // ========================
  winsChallenge('brisca', 'wins', 'Rey del Triunfo', [1, 5, 20, 60], [35, 130, 410, 1100]),
  {
    id: 'brisca_score',
    gameId: 'brisca',
    gameName: 'Brisca',
    title: 'Cosecha de tantos',
    kind: 'score',
    unit: 'pts',
    tiers: [70, 90, 105, 115],
    rewards: [25, 85, 250, 680],
    describe: (t) => `Alcanza ${fmt(t)} o más tantos de los 120 posibles en Brisca`,
    getValue: (ctx) => ctx.stats.brisca.bestScore,
  },
  playedChallenge('brisca', 'played', 'Baraja de 40 cartas', [3, 15, 50, 150], [20, 75, 230, 620]),

  winsChallenge('ronda', 'wins', 'Campeón de La Ronda', [1, 5, 20, 60], [35, 130, 410, 1100]),
  {
    id: 'ronda_score',
    gameId: 'ronda',
    gameName: 'La Ronda Española',
    title: 'Ronda, Tringa y Caída',
    kind: 'score',
    unit: 'pts',
    tiers: [15, 25, 35, 45],
    rewards: [25, 85, 250, 680],
    describe: (t) => `Alcanza ${fmt(t)} puntos en una partida de La Ronda`,
    getValue: (ctx) => ctx.stats.ronda.bestScore,
  },
  playedChallenge('ronda', 'played', 'Tapete español', [3, 15, 45, 120], [20, 75, 225, 600]),

  winsChallenge('chinchon', 'wins', 'Cierre perfecto', [1, 5, 20, 60], [35, 130, 410, 1100]),
  playedChallenge('chinchon', 'played', 'Escaleras al corte', [3, 15, 45, 120], [20, 75, 225, 600]),

  winsChallenge('uno', 'wins', '¡UNO! definitivo', [1, 5, 20, 60], [35, 130, 410, 1100]),
  playedChallenge('uno', 'played', 'Lluvia de +4', [3, 15, 45, 120], [20, 75, 225, 600]),

  winsChallenge('presidente', 'wins', 'En la cima', [1, 5, 20, 60], [35, 130, 410, 1100]),
  playedChallenge('presidente', 'played', 'Jerarquía española', [3, 15, 45, 120], [20, 75, 225, 600]),

  winsChallenge('mentiroso', 'wins', 'Cara de póker', [1, 5, 20, 60], [35, 130, 410, 1100]),
  playedChallenge('mentiroso', 'played', 'Cazador de faroles', [3, 15, 45, 120], [20, 75, 225, 600]),

  winsChallenge('virus', 'wins', 'Cuerpo sano e inmune', [1, 5, 20, 60], [35, 130, 410, 1100]),
  playedChallenge('virus', 'played', 'Guardia de laboratorio', [3, 15, 45, 120], [20, 75, 225, 600]),

  // ========================
  // SOCIALES & FIESTA
  // ========================
  winsChallenge('pueblo', 'wins', 'Superviviente de la aldea', [1, 5, 20, 50], [40, 145, 440, 1200]),
  playedChallenge('pueblo', 'played', 'Noches bajo la luna', [3, 15, 45, 120], [25, 85, 250, 680]),

  winsChallenge('impostor', 'wins', 'Detector de impostores', [1, 5, 20, 50], [40, 145, 440, 1200]),
  playedChallenge('impostor', 'played', 'Rondas de sospecha', [3, 15, 45, 120], [25, 85, 250, 680]),

  winsChallenge('pinturillo', 'wins', 'Artista veloz', [1, 5, 20, 50], [35, 130, 400, 1100]),
  {
    id: 'pinturillo_score',
    gameId: 'pinturillo',
    gameName: 'Pinturillo',
    title: 'Lienzo brillante',
    kind: 'score',
    unit: 'pts',
    tiers: [100, 300, 700, 1500],
    rewards: [30, 100, 300, 820],
    describe: (t) => `Consigue ${fmt(t)} puntos en una partida de Pinturillo`,
    getValue: (ctx) => ctx.stats.pinturillo.bestScore,
  },
  playedChallenge('pinturillo', 'played', 'Adivinos y pinceles', [3, 15, 45, 120], [20, 75, 225, 600]),

  winsChallenge('humanidad', 'wins', 'Favorito del Zar', [1, 5, 20, 50], [40, 145, 440, 1200], (t) => `Gana ${fmt(t)} partidas de Cartas contra la Humanidad`),
  playedChallenge('humanidad', 'played', 'Sin filtros ni piedad', [3, 15, 45, 120], [25, 85, 250, 680]),
  xoinChallenge('humanidad', 'xoin', 'Comedia en Xoin', [50, 250, 1000, 3000], [35, 125, 400, 1100]),
];

export function evaluateChallenge(
  def: ChallengeDefinition,
  ctx: ChallengeContext
): EvaluatedChallenge {
  const claimedCount = Math.min(
    def.tiers.length,
    Math.max(0, ctx.telemetry.claimedTiers[def.id] || 0)
  );
  const isAllCompleted = claimedCount >= def.tiers.length;
  const activeTierIndex = isAllCompleted ? def.tiers.length - 1 : claimedCount;
  const currentTarget = def.tiers[activeTierIndex];
  const currentReward = def.rewards[activeTierIndex] ?? 25;
  const rawValue = def.getValue(ctx);
  const comp = def.comparator ?? 'gte';

  let isReady = false;
  let progressPct = 0;

  if (isAllCompleted) {
    isReady = false;
    progressPct = 100;
  } else if (comp === 'lte') {
    if (rawValue !== null && rawValue > 0) {
      isReady = rawValue <= currentTarget;
      progressPct = isReady
        ? 100
        : Math.max(5, Math.min(95, Math.round((currentTarget / rawValue) * 100)));
    } else {
      progressPct = 0;
    }
  } else {
    const numVal = rawValue ?? 0;
    isReady = numVal >= currentTarget;
    progressPct =
      currentTarget > 0
        ? Math.max(0, Math.min(100, Math.round((numVal / currentTarget) * 100)))
        : 100;
  }

  return {
    def,
    claimedCount,
    totalTiers: def.tiers.length,
    isAllCompleted,
    activeTierIndex,
    currentTarget,
    currentReward,
    rawValue,
    progressPct,
    isReadyToClaim: isReady,
  };
}

export function evaluateAllChallenges(ctx: ChallengeContext): EvaluatedChallenge[] {
  return CHALLENGES_CATALOG.map((def) => evaluateChallenge(def, ctx));
}

export function claimChallengeTier(
  challengeId: string,
  ctx: ChallengeContext
): { claimedReward: number; nextTelemetry: ChallengeTelemetry } | null {
  const def = CHALLENGES_CATALOG.find((c) => c.id === challengeId);
  if (!def) return null;
  const evaluated = evaluateChallenge(def, ctx);
  if (!evaluated.isReadyToClaim || evaluated.isAllCompleted) return null;

  const nextTierCount = evaluated.claimedCount + 1;
  const nextTelemetry = storageService.setClaimedTier(challengeId, nextTierCount);
  storageService.addXoin(evaluated.currentReward, 'Reto completado');
  void syncChallengeClaimApi([
    { challengeId, tierCount: nextTierCount, reward: evaluated.currentReward },
  ]).then((res) => {
    if (res.ok && res.profile) storageService.applyEconomyProfile(res.profile);
  });
  return { claimedReward: evaluated.currentReward, nextTelemetry };
}

export function claimAllReadyChallenges(
  ctx: ChallengeContext
): { totalReward: number; count: number; nextTelemetry: ChallengeTelemetry } {
  let currentCtx = { ...ctx };
  let totalReward = 0;
  let count = 0;
  const serverClaims: Array<{ challengeId: string; tierCount: number; reward: number }> = [];

  // Claim iteratively so if someone surpassed multiple ascending tiers in a single challenge, they get all completed tiers cleanly
  let guard = 0;
  while (guard < 300) {
    guard++;
    const evaluated = evaluateAllChallenges(currentCtx).filter((e) => e.isReadyToClaim);
    if (evaluated.length === 0) break;
    for (const item of evaluated) {
      const nextCount = item.claimedCount + 1;
      currentCtx = {
        ...currentCtx,
        telemetry: storageService.setClaimedTier(item.def.id, nextCount),
      };
      serverClaims.push({
        challengeId: item.def.id,
        tierCount: nextCount,
        reward: item.currentReward,
      });
      totalReward += item.currentReward;
      count++;
    }
  }

  if (totalReward > 0) {
    storageService.addXoin(totalReward, 'Reto completado');
    void syncChallengeClaimApi(serverClaims).then((res) => {
      if (res.ok && res.profile) storageService.applyEconomyProfile(res.profile);
    });
  }

  return {
    totalReward,
    count,
    nextTelemetry: currentCtx.telemetry,
  };
}
