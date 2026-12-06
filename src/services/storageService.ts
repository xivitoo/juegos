import { GameId } from '../types/games';

export type ThemeMode = 'light' | 'dark';

export interface WordleLengthStats {
  played: number;
  won: number;
  currentStreak: number;
  maxStreak: number;
  distribution: number[]; // index 0..5 for guesses 1..6
  lastDailyDate?: string;
  lastDailyWon?: boolean;
}

export interface WordChainStats {
  bestStreakAI: number;
  bestStreakSurvival: number;
  gamesPlayed: number;
  totalWordsChained: number;
}

export interface MastermindStats {
  played: number;
  won: number;
  bestAttempts: number | null;
}

export interface BlackjackStats {
  handsPlayed: number;
  handsWon: number;
  blackjacks: number;
  bestBank: number;
}

export interface SlotsStats {
  spins: number;
  wins: number;
  biggestWin: number;
}

export interface RouletteStats {
  spins: number;
  wins: number;
  biggestWin: number;
}

export interface SudokuStats {
  completedEasy: number;
  completedMedium: number;
  completedHard: number;
  bestTimeEasy: number | null;
  bestTimeMedium: number | null;
  bestTimeHard: number | null;
}

export interface MinesweeperStats {
  wonBeginner: number;
  wonIntermediate: number;
  wonExpert: number;
  bestTimeBeginner: number | null;
  bestTimeIntermediate: number | null;
  bestTimeExpert: number | null;
}

export interface PongStats {
  winsAI: number;
  lossesAI: number;
  matchesLocal: number;
}

export interface SolitaireStats {
  played: number;
  won: number;
  bestTime: number | null;
  bestMoves: number | null;
}

export interface BriscaStats {
  played: number;
  won: number;
  bestScore: number;
}

export interface TicTacToeStats {
  won: number;
  drawn: number;
  lost: number;
}

export interface Connect4Stats {
  won: number;
  drawn: number;
  lost: number;
}

export interface BattleshipStats {
  played: number;
  won: number;
}

export interface ScrabbleStats {
  played: number;
  won: number;
  bestScore: number;
}

export interface VirusStats {
  played: number;
  won: number;
}

export interface ParchisStats {
  played: number;
  won: number;
}

export interface SimpleGameStats {
  played: number;
  won: number;
}

export interface ScoreGameStats {
  played: number;
  won: number;
  bestScore: number;
}

export interface SuiteStats {
  wordle: Record<number, WordleLengthStats>;
  wordChain: WordChainStats;
  mastermind: MastermindStats;
  blackjack: BlackjackStats;
  slots: SlotsStats;
  roulette: RouletteStats;
  solitaire: SolitaireStats;
  brisca: BriscaStats;
  sudoku: SudokuStats;
  minesweeper: MinesweeperStats;
  pong: PongStats;
  tictactoe: TicTacToeStats;
  connect4: Connect4Stats;
  battleship: BattleshipStats;
  scrabble: ScrabbleStats;
  virus: VirusStats;
  parchis: ParchisStats;
  oca: SimpleGameStats;
  impostor: SimpleGameStats;
  pinturillo: ScoreGameStats;
  yahtzee: ScoreGameStats;
  pueblo: SimpleGameStats;
  domino: SimpleGameStats;
  presidente: SimpleGameStats;
  mentiroso: SimpleGameStats;
  uno: SimpleGameStats;
  ronda: ScoreGameStats;
  jenga: ScoreGameStats;
  chinchon: SimpleGameStats;
  poker: ScoreGameStats;
  monopoly: SimpleGameStats;
  catan: SimpleGameStats;
  memory: ScoreGameStats;
  checkers: TicTacToeStats;
  chess: TicTacToeStats;
  bingo: ScoreGameStats;
  cluedo: SimpleGameStats;
  billiards: TicTacToeStats;
}

export const HINT_COST_XOIN = 10;
export const DAILY_XOIN_REWARD = 50;
export const STREAK_10_XOIN_REWARD = 1000;

export interface DailyLoyaltyState {
  lastClaimDate: string | null;
  streak: number;
  totalClaimed: number;
}

export interface DailyClaimResult {
  streak: number;
  dayInCycle: number;
  reward: number;
  isMilestone10: boolean;
  totalXoin: number;
}

export interface XoinEventDetail {
  delta: number;
  reason?: string;
  insufficient?: boolean;
  required?: number;
}

export interface ChallengeTelemetry {
  xoinEarnedByGame: Partial<Record<GameId, number>>;
  xoinBetByGame: Partial<Record<GameId, number>>;
  hintsUsed: number;
  hintsUsedByGame: Partial<Record<GameId, number>>;
  claimedTiers: Record<string, number>;
}

const KEYS = {
  THEME: 'xiviot_theme',
  SOUND_MUTED: 'xiviot_muted',
  PRESERVE_ENIE: 'xiviot_preserve_enie',
  ACTIVE_GAME: 'xiviot_active_game',
  CHIPS: 'xiviot_chips',
  PLAYER_NAME: 'xiviot_player_name',
  LOYALTY: 'xiviot_loyalty_v1',
  STATS: 'xiviot_stats_v1',
  CHALLENGES: 'xiviot_challenges_v1',
  STATE_PREFIX: 'xiviot_state_',
} as const;

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey(date: Date = new Date()): string {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return getLocalDateKey(prev);
}

function defaultWordleStats(): Record<number, WordleLengthStats> {
  const rec: Record<number, WordleLengthStats> = {};
  for (const len of [4, 5, 6, 7, 8]) {
    rec[len] = {
      played: 0,
      won: 0,
      currentStreak: 0,
      maxStreak: 0,
      distribution: [0, 0, 0, 0, 0, 0],
    };
  }
  return rec;
}

export function getDefaultStats(): SuiteStats {
  return {
    wordle: defaultWordleStats(),
    wordChain: { bestStreakAI: 0, bestStreakSurvival: 0, gamesPlayed: 0, totalWordsChained: 0 },
    mastermind: { played: 0, won: 0, bestAttempts: null },
    blackjack: { handsPlayed: 0, handsWon: 0, blackjacks: 0, bestBank: 1000 },
    slots: { spins: 0, wins: 0, biggestWin: 0 },
    roulette: { spins: 0, wins: 0, biggestWin: 0 },
    solitaire: { played: 0, won: 0, bestTime: null, bestMoves: null },
    brisca: { played: 0, won: 0, bestScore: 0 },
    sudoku: {
      completedEasy: 0,
      completedMedium: 0,
      completedHard: 0,
      bestTimeEasy: null,
      bestTimeMedium: null,
      bestTimeHard: null,
    },
    minesweeper: {
      wonBeginner: 0,
      wonIntermediate: 0,
      wonExpert: 0,
      bestTimeBeginner: null,
      bestTimeIntermediate: null,
      bestTimeExpert: null,
    },
    pong: { winsAI: 0, lossesAI: 0, matchesLocal: 0 },
    tictactoe: { won: 0, drawn: 0, lost: 0 },
    connect4: { won: 0, drawn: 0, lost: 0 },
    battleship: { played: 0, won: 0 },
    scrabble: { played: 0, won: 0, bestScore: 0 },
    virus: { played: 0, won: 0 },
    parchis: { played: 0, won: 0 },
    oca: { played: 0, won: 0 },
    impostor: { played: 0, won: 0 },
    pinturillo: { played: 0, won: 0, bestScore: 0 },
    yahtzee: { played: 0, won: 0, bestScore: 0 },
    pueblo: { played: 0, won: 0 },
    domino: { played: 0, won: 0 },
    presidente: { played: 0, won: 0 },
    mentiroso: { played: 0, won: 0 },
    uno: { played: 0, won: 0 },
    ronda: { played: 0, won: 0, bestScore: 0 },
    jenga: { played: 0, won: 0, bestScore: 0 },
    chinchon: { played: 0, won: 0 },
    poker: { played: 0, won: 0, bestScore: 0 },
    monopoly: { played: 0, won: 0 },
    catan: { played: 0, won: 0 },
    memory: { played: 0, won: 0, bestScore: 0 },
    checkers: { won: 0, drawn: 0, lost: 0 },
    chess: { won: 0, drawn: 0, lost: 0 },
    bingo: { played: 0, won: 0, bestScore: 0 },
    cluedo: { played: 0, won: 0 },
    billiards: { won: 0, drawn: 0, lost: 0 },
  };
}

class StorageService {
  public getTheme(): ThemeMode {
    try {
      const saved = localStorage.getItem(KEYS.THEME);
      if (saved === 'dark' || saved === 'light') return saved;
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // Ignore
    }
    return 'light';
  }

  public setTheme(theme: ThemeMode): void {
    try {
      localStorage.setItem(KEYS.THEME, theme);
    } catch {
      // Ignore
    }
  }

  public getMuted(): boolean {
    try {
      return localStorage.getItem(KEYS.SOUND_MUTED) === '1';
    } catch {
      return false;
    }
  }

  public setMuted(muted: boolean): void {
    try {
      localStorage.setItem(KEYS.SOUND_MUTED, muted ? '1' : '0');
    } catch {
      // Ignore
    }
  }

  public getPreserveEnie(): boolean {
    try {
      const val = localStorage.getItem(KEYS.PRESERVE_ENIE);
      return val === null ? true : val === '1';
    } catch {
      return true;
    }
  }

  public setPreserveEnie(preserve: boolean): void {
    try {
      localStorage.setItem(KEYS.PRESERVE_ENIE, preserve ? '1' : '0');
    } catch {
      // Ignore
    }
  }

  public getActiveGame(): GameId {
    try {
      const hash = window.location.hash.replace('#', '') as GameId;
      const valid: GameId[] = [
        'wordle',
        'wordChain',
        'mastermind',
        'blackjack',
        'slots',
        'roulette',
        'solitaire',
        'brisca',
        'sudoku',
        'minesweeper',
        'pong',
        'parchis',
        'battleship',
        'connect4',
        'tictactoe',
        'scrabble',
        'virus',
        'oca',
        'impostor',
        'pinturillo',
        'yahtzee',
        'pueblo',
        'domino',
        'presidente',
        'mentiroso',
        'uno',
        'ronda',
        'jenga',
        'chinchon',
        'poker',
        'monopoly',
        'catan',
        'memory',
        'checkers',
        'chess',
        'bingo',
        'cluedo',
        'billiards',
      ];
      if (valid.includes(hash)) return hash;
      const saved = localStorage.getItem(KEYS.ACTIVE_GAME) as GameId;
      if (valid.includes(saved)) return saved;
    } catch {
      // Ignore
    }
    return 'wordle';
  }

  public setActiveGame(id: GameId): void {
    try {
      localStorage.setItem(KEYS.ACTIVE_GAME, id);
      if (window.location.hash !== `#${id}`) {
        window.history.replaceState(null, '', `#${id}`);
      }
    } catch {
      // Ignore
    }
  }

  public getPlayerName(): string {
    try {
      const raw = localStorage.getItem(KEYS.PLAYER_NAME);
      if (raw) return raw.trim().slice(0, 18);
    } catch {
      // Ignore
    }
    return '';
  }

  public setPlayerName(name: string): string {
    const clean = name.replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 18);
    try {
      if (clean) localStorage.setItem(KEYS.PLAYER_NAME, clean);
      else localStorage.removeItem(KEYS.PLAYER_NAME);
    } catch {
      // Ignore
    }
    return clean;
  }

  public getChips(): number {
    try {
      const raw = localStorage.getItem(KEYS.CHIPS);
      if (raw !== null) {
        const parsed = parseInt(raw, 10);
        if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
      }
    } catch {
      // Ignore
    }
    return 1000;
  }

  public setChips(amount: number): number {
    const clean = Math.max(0, Math.floor(amount));
    try {
      localStorage.setItem(KEYS.CHIPS, String(clean));
      window.dispatchEvent(new CustomEvent('xiviot-chips-updated', { detail: clean }));
    } catch {
      // Ignore
    }
    return clean;
  }

  private dispatchXoinEvent(detail: XoinEventDetail): void {
    try {
      window.dispatchEvent(new CustomEvent('xiviot-xoin-event', { detail }));
    } catch {
      // Ignore
    }
  }

  public addXoin(amount: number, reason?: string, gameId?: GameId): number {
    const clean = Math.floor(amount);
    if (clean <= 0) return this.getChips();
    const next = this.setChips(this.getChips() + clean);
    this.dispatchXoinEvent({ delta: clean, reason });
    const skipTelemetry =
      reason === 'Regalo diario' ||
      reason === '¡10 días seguidos!' ||
      reason === 'Reto completado' ||
      (reason ? reason.startsWith('Rescate') : false);
    if (!skipTelemetry) {
      this.recordGameXoin(gameId ?? this.getActiveGame(), clean, 0);
    }
    return next;
  }

  public spendXoin(amount: number, reason?: string, gameId?: GameId): boolean {
    const cost = Math.floor(amount);
    if (cost <= 0) return true;
    const current = this.getChips();
    if (current < cost) {
      this.dispatchXoinEvent({ delta: 0, insufficient: true, required: cost, reason });
      return false;
    }
    this.setChips(current - cost);
    this.dispatchXoinEvent({ delta: -cost, reason });
    const targetGame = gameId ?? this.getActiveGame();
    if (reason && reason.toLowerCase().includes('pista')) {
      this.recordHintUsed(targetGame);
    } else if (
      reason &&
      (reason.toLowerCase().includes('apuesta') || reason.toLowerCase().includes('entrada'))
    ) {
      this.recordGameXoin(targetGame, 0, cost);
    }
    return true;
  }

  public getChallengeTelemetry(): ChallengeTelemetry {
    try {
      const raw = localStorage.getItem(KEYS.CHALLENGES);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ChallengeTelemetry>;
        return {
          xoinEarnedByGame: parsed.xoinEarnedByGame || {},
          xoinBetByGame: parsed.xoinBetByGame || {},
          hintsUsed: typeof parsed.hintsUsed === 'number' ? parsed.hintsUsed : 0,
          hintsUsedByGame: parsed.hintsUsedByGame || {},
          claimedTiers: parsed.claimedTiers || {},
        };
      }
    } catch {
      // Ignore
    }
    return {
      xoinEarnedByGame: {},
      xoinBetByGame: {},
      hintsUsed: 0,
      hintsUsedByGame: {},
      claimedTiers: {},
    };
  }

  private saveChallengeTelemetry(next: ChallengeTelemetry): void {
    try {
      localStorage.setItem(KEYS.CHALLENGES, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('xiviot-challenges-updated', { detail: next }));
    } catch {
      // Ignore
    }
  }

  public recordGameXoin(gameId: GameId, earned: number, bet = 0): ChallengeTelemetry {
    const cur = this.getChallengeTelemetry();
    const cleanEarned = Math.max(0, Math.floor(earned));
    const cleanBet = Math.max(0, Math.floor(bet));
    if (cleanEarned === 0 && cleanBet === 0) return cur;
    const next: ChallengeTelemetry = {
      ...cur,
      xoinEarnedByGame:
        cleanEarned > 0
          ? {
              ...cur.xoinEarnedByGame,
              [gameId]: (cur.xoinEarnedByGame[gameId] || 0) + cleanEarned,
            }
          : cur.xoinEarnedByGame,
      xoinBetByGame:
        cleanBet > 0
          ? {
              ...cur.xoinBetByGame,
              [gameId]: (cur.xoinBetByGame[gameId] || 0) + cleanBet,
            }
          : cur.xoinBetByGame,
    };
    this.saveChallengeTelemetry(next);
    return next;
  }

  public recordHintUsed(gameId?: GameId): ChallengeTelemetry {
    const cur = this.getChallengeTelemetry();
    const g = gameId ?? this.getActiveGame();
    const next: ChallengeTelemetry = {
      ...cur,
      hintsUsed: cur.hintsUsed + 1,
      hintsUsedByGame: {
        ...cur.hintsUsedByGame,
        [g]: (cur.hintsUsedByGame[g] || 0) + 1,
      },
    };
    this.saveChallengeTelemetry(next);
    return next;
  }

  public setClaimedTier(challengeId: string, tierCount: number): ChallengeTelemetry {
    const cur = this.getChallengeTelemetry();
    const next: ChallengeTelemetry = {
      ...cur,
      claimedTiers: {
        ...cur.claimedTiers,
        [challengeId]: Math.max(cur.claimedTiers[challengeId] || 0, tierCount),
      },
    };
    this.saveChallengeTelemetry(next);
    return next;
  }

  public getLoyaltyState(): DailyLoyaltyState {
    try {
      const raw = localStorage.getItem(KEYS.LOYALTY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DailyLoyaltyState>;
        return {
          lastClaimDate: typeof parsed.lastClaimDate === 'string' ? parsed.lastClaimDate : null,
          streak: typeof parsed.streak === 'number' && parsed.streak >= 0 ? Math.floor(parsed.streak) : 0,
          totalClaimed:
            typeof parsed.totalClaimed === 'number' && parsed.totalClaimed >= 0
              ? Math.floor(parsed.totalClaimed)
              : 0,
        };
      }
    } catch {
      // Ignore
    }
    return { lastClaimDate: null, streak: 0, totalClaimed: 0 };
  }

  public claimDailyXoinBonus(now: Date = new Date()): DailyClaimResult | null {
    const current = this.getLoyaltyState();
    const today = getLocalDateKey(now);
    if (current.lastClaimDate === today) {
      return null;
    }
    const yesterday = getYesterdayDateKey(now);
    const nextStreak = current.lastClaimDate === yesterday ? current.streak + 1 : 1;
    const isMilestone10 = nextStreak > 0 && nextStreak % 10 === 0;
    const reward = isMilestone10 ? STREAK_10_XOIN_REWARD : DAILY_XOIN_REWARD;
    const nextLoyalty: DailyLoyaltyState = {
      lastClaimDate: today,
      streak: nextStreak,
      totalClaimed: current.totalClaimed + reward,
    };

    try {
      localStorage.setItem(KEYS.LOYALTY, JSON.stringify(nextLoyalty));
      window.dispatchEvent(new CustomEvent('xiviot-loyalty-updated', { detail: nextLoyalty }));
    } catch {
      // Ignore
    }

    const totalXoin = this.setChips(this.getChips() + reward);
    this.dispatchXoinEvent({
      delta: reward,
      reason: isMilestone10 ? '¡10 días seguidos!' : 'Regalo diario',
    });

    return {
      streak: nextStreak,
      dayInCycle: ((nextStreak - 1) % 10) + 1,
      reward,
      isMilestone10,
      totalXoin,
    };
  }

  public getStats(): SuiteStats {
    const defaults = getDefaultStats();
    try {
      const raw = localStorage.getItem(KEYS.STATS);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<SuiteStats>;
      return {
        wordle: { ...defaults.wordle, ...(parsed.wordle || {}) },
        wordChain: { ...defaults.wordChain, ...(parsed.wordChain || {}) },
        mastermind: { ...defaults.mastermind, ...(parsed.mastermind || {}) },
        blackjack: { ...defaults.blackjack, ...(parsed.blackjack || {}) },
        slots: { ...defaults.slots, ...(parsed.slots || {}) },
        roulette: { ...defaults.roulette, ...(parsed.roulette || {}) },
        solitaire: { ...defaults.solitaire, ...(parsed.solitaire || {}) },
        brisca: { ...defaults.brisca, ...(parsed.brisca || {}) },
        sudoku: { ...defaults.sudoku, ...(parsed.sudoku || {}) },
        minesweeper: { ...defaults.minesweeper, ...(parsed.minesweeper || {}) },
        pong: { ...defaults.pong, ...(parsed.pong || {}) },
        tictactoe: { ...defaults.tictactoe, ...(parsed.tictactoe || {}) },
        connect4: { ...defaults.connect4, ...(parsed.connect4 || {}) },
        battleship: { ...defaults.battleship, ...(parsed.battleship || {}) },
        scrabble: { ...defaults.scrabble, ...(parsed.scrabble || {}) },
        virus: { ...defaults.virus, ...(parsed.virus || {}) },
        parchis: { ...defaults.parchis, ...(parsed.parchis || {}) },
        oca: { ...defaults.oca, ...(parsed.oca || {}) },
        impostor: { ...defaults.impostor, ...(parsed.impostor || {}) },
        pinturillo: { ...defaults.pinturillo, ...(parsed.pinturillo || {}) },
        yahtzee: { ...defaults.yahtzee, ...(parsed.yahtzee || {}) },
        pueblo: { ...defaults.pueblo, ...(parsed.pueblo || {}) },
        domino: { ...defaults.domino, ...(parsed.domino || {}) },
        presidente: { ...defaults.presidente, ...(parsed.presidente || {}) },
        mentiroso: { ...defaults.mentiroso, ...(parsed.mentiroso || {}) },
        uno: { ...defaults.uno, ...(parsed.uno || {}) },
        ronda: { ...defaults.ronda, ...(parsed.ronda || {}) },
        jenga: { ...defaults.jenga, ...(parsed.jenga || {}) },
        chinchon: { ...defaults.chinchon, ...(parsed.chinchon || {}) },
        poker: { ...defaults.poker, ...(parsed.poker || {}) },
        monopoly: { ...defaults.monopoly, ...(parsed.monopoly || {}) },
        catan: { ...defaults.catan, ...(parsed.catan || {}) },
        memory: { ...defaults.memory, ...(parsed.memory || {}) },
        checkers: { ...defaults.checkers, ...(parsed.checkers || {}) },
        chess: { ...defaults.chess, ...(parsed.chess || {}) },
        bingo: { ...defaults.bingo, ...(parsed.bingo || {}) },
        cluedo: { ...defaults.cluedo, ...(parsed.cluedo || {}) },
        billiards: { ...defaults.billiards, ...(parsed.billiards || {}) },
      };
    } catch {
      return defaults;
    }
  }

  public updateStats(updater: (prev: SuiteStats) => SuiteStats): SuiteStats {
    const current = this.getStats();
    const next = updater(current);
    try {
      localStorage.setItem(KEYS.STATS, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('xiviot-stats-updated', { detail: next }));
    } catch {
      // Ignore
    }
    return next;
  }

  public resetAllStats(): SuiteStats {
    const fresh = getDefaultStats();
    const freshChallenges: ChallengeTelemetry = {
      xoinEarnedByGame: {},
      xoinBetByGame: {},
      hintsUsed: 0,
      hintsUsedByGame: {},
      claimedTiers: {},
    };
    try {
      localStorage.setItem(KEYS.STATS, JSON.stringify(fresh));
      localStorage.setItem(KEYS.CHALLENGES, JSON.stringify(freshChallenges));
      window.dispatchEvent(new CustomEvent('xiviot-stats-updated', { detail: fresh }));
      window.dispatchEvent(new CustomEvent('xiviot-challenges-updated', { detail: freshChallenges }));
    } catch {
      // Ignore
    }
    return fresh;
  }

  public loadGameState<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(`${KEYS.STATE_PREFIX}${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  public saveGameState<T>(key: string, value: T): void {
    try {
      localStorage.setItem(`${KEYS.STATE_PREFIX}${key}`, JSON.stringify(value));
    } catch {
      // Ignore
    }
  }

  public clearGameState(key: string): void {
    try {
      localStorage.removeItem(`${KEYS.STATE_PREFIX}${key}`);
    } catch {
      // Ignore
    }
  }
}

export const storageService = new StorageService();
