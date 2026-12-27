import { GameId } from '../types/games';
import {
  computeFinalGameXoin,
  createEmptyBoosters,
  createEmptyCollection,
  type EconomyProfileDTO,
} from '../../server/gachaCatalog';
import {
  exportEconomyBackupApi,
  getEconomyAdjustedNow,
  importEconomyBackupApi,
  type SignedEconomyBackup,
  syncDailyApi,
  syncGameRewardApi,
  syncRescueApi,
  syncSpendApi,
} from './gachaClient';
import { idbBackupService } from './idbBackupService';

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
  rummy: SimpleGameStats;
  humanidad: SimpleGameStats;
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
  baseDelta?: number;
  cardBonusPct?: number;
  tempMultiplier?: number;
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
  THEME: 'xiviot-theme',
  SOUND_MUTED: 'xiviot_muted',
  PRESERVE_ENIE: 'xiviot_preserve_enie',
  ACTIVE_GAME: 'xiviot_active_game',
  CHIPS: 'xiviot_chips',
  PLAYER_NAME: 'xiviot_player_name',
  LOYALTY: 'xiviot_loyalty_v1',
  STATS: 'xiviot_stats_v1',
  CHALLENGES: 'xiviot_challenges_v1',
  GACHA_CACHE: 'xiviot_gacha_cache_v1',
  STATE_PREFIX: 'xiviot_state_',
} as const;

const STATIC_KEY_SET = new Set<string>([
  KEYS.THEME,
  KEYS.SOUND_MUTED,
  KEYS.PRESERVE_ENIE,
  KEYS.ACTIVE_GAME,
  KEYS.CHIPS,
  KEYS.PLAYER_NAME,
  KEYS.LOYALTY,
  KEYS.STATS,
  KEYS.CHALLENGES,
  KEYS.GACHA_CACHE,
]);

const VALID_GAME_STATE_KEY_RE = /^xiviot_state_[a-zA-Z0-9_-]{1,40}$/;

function isAllowedStorageKey(key: string): boolean {
  return STATIC_KEY_SET.has(key) || VALID_GAME_STATE_KEY_RE.test(key);
}

export interface XiviotBackupBundle {
  format: 'xiviot-juegos-backup';
  version: 1;
  exportedAt: string;
  originHost: string;
  local: {
    theme: ThemeMode;
    muted: boolean;
    preserveEnie: boolean;
    activeGame: GameId;
    playerName: string;
    chips: number;
    loyalty: DailyLoyaltyState;
    stats: SuiteStats;
    challengeTelemetry: ChallengeTelemetry;
    gameStates: Record<string, string>;
  };
  economy:
    | SignedEconomyBackup
    | {
        profile: EconomyProfileDTO;
        economySignature?: string;
        recoveryKey?: string;
      };
}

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
    rummy: { played: 0, won: 0 },
    humanidad: { played: 0, won: 0 },
  };
}

class StorageService {
  public getTheme(): ThemeMode {
    try {
      const saved =
        localStorage.getItem(KEYS.THEME) || localStorage.getItem('xiviot_theme');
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
      void idbBackupService.setItem(KEYS.THEME, theme);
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
    const val = muted ? '1' : '0';
    try {
      localStorage.setItem(KEYS.SOUND_MUTED, val);
      void idbBackupService.setItem(KEYS.SOUND_MUTED, val);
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
    const val = preserve ? '1' : '0';
    try {
      localStorage.setItem(KEYS.PRESERVE_ENIE, val);
      void idbBackupService.setItem(KEYS.PRESERVE_ENIE, val);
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
        'rummy',
        'humanidad',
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
      void idbBackupService.setItem(KEYS.ACTIVE_GAME, id);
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
      if (clean) {
        localStorage.setItem(KEYS.PLAYER_NAME, clean);
        void idbBackupService.setItem(KEYS.PLAYER_NAME, clean);
      } else {
        localStorage.removeItem(KEYS.PLAYER_NAME);
        void idbBackupService.removeItem(KEYS.PLAYER_NAME);
      }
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
    const serialized = String(clean);
    try {
      localStorage.setItem(KEYS.CHIPS, serialized);
      void idbBackupService.setItem(KEYS.CHIPS, serialized);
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

  public getCachedEconomyProfile(): EconomyProfileDTO {
    try {
      const raw = localStorage.getItem(KEYS.GACHA_CACHE);
      if (raw) {
        const parsed = JSON.parse(raw) as EconomyProfileDTO;
        if (parsed && parsed.collection) {
          const now = getEconomyAdjustedNow();
          const activeBooster =
            parsed.activeBooster && parsed.activeBooster.expiresAt > now
              ? parsed.activeBooster
              : null;
          return {
            ...parsed,
            xoins: this.getChips(),
            activeBooster,
          };
        }
      }
    } catch {
      // Ignore
    }
    return {
      playerId: 'local',
      xoins: this.getChips(),
      collection: createEmptyCollection(),
      boosters: createEmptyBoosters(),
      activeBooster: null,
      packsOpened: { basic: 0, epic: 0, legendary: 0 },
      totalPacksOpened: 0,
      totalJackpots: 0,
      lastDailyClaimDate: null,
      dailyStreak: 0,
      claimedChallenges: {},
      serverNow: Date.now(),
    };
  }

  public applyEconomyProfile(profile: EconomyProfileDTO, syncChips = true): EconomyProfileDTO {
    try {
      const serialized = JSON.stringify(profile);
      localStorage.setItem(KEYS.GACHA_CACHE, serialized);
      void idbBackupService.setItem(KEYS.GACHA_CACHE, serialized);
      if (syncChips) {
        this.setChips(profile.xoins);
      }
      window.dispatchEvent(new CustomEvent('xiviot-gacha-updated', { detail: profile }));
    } catch {
      // Ignore
    }
    return profile;
  }

  public computeGameReward(
    baseAmount: number,
    gameId?: GameId
  ): { finalAmount: number; baseAmount: number; cardBonusPct: number; tempMultiplier: number } {
    const clean = Math.max(0, Math.floor(baseAmount));
    const targetGame = gameId ?? this.getActiveGame();
    const prof = this.getCachedEconomyProfile();
    const entry = prof.collection?.[targetGame];
    const highestTier = entry?.highestTier ?? 'none';
    const now = getEconomyAdjustedNow();
    const tempMult =
      prof.activeBooster && prof.activeBooster.expiresAt > now
        ? prof.activeBooster.multiplier
        : 1;
    const calc = computeFinalGameXoin(clean, highestTier, tempMult);
    return {
      baseAmount: clean,
      finalAmount: calc.finalAmount,
      cardBonusPct: calc.cardBonusPct,
      tempMultiplier: calc.tempMultiplier,
    };
  }

  public addXoin(amount: number, reason?: string, gameId?: GameId): number {
    const clean = Math.floor(amount);
    if (clean <= 0) return this.getChips();
    const targetGame = gameId ?? this.getActiveGame();
    const isExempt =
      reason === 'Regalo diario' ||
      reason === '¡10 días seguidos!' ||
      reason === 'Reto completado' ||
      reason === 'Bolsa de Xoin' ||
      reason === '¡JACKPOT Xoin!' ||
      (reason ? reason.startsWith('Rescate') : false) ||
      (reason ? reason.startsWith('Cobro mesa Póker') : false);

    let finalCredit = clean;
    let cardBonusPct = 0;
    let tempMultiplier = 1;

    if (!isExempt) {
      const calc = this.computeGameReward(clean, targetGame);
      finalCredit = calc.finalAmount;
      cardBonusPct = calc.cardBonusPct;
      tempMultiplier = calc.tempMultiplier;
    }

    const next = this.setChips(this.getChips() + finalCredit);
    this.dispatchXoinEvent({
      delta: finalCredit,
      baseDelta: clean,
      cardBonusPct,
      tempMultiplier,
      reason,
    });

    if (!isExempt) {
      this.recordGameXoin(targetGame, finalCredit, 0);
      void syncGameRewardApi(targetGame, clean, true).then((res) => {
        if (res.ok && res.profile) {
          this.applyEconomyProfile(res.profile);
        }
      });
    }
    return next;
  }

  public settleBetReturn(
    gameId: GameId,
    totalStaked: number,
    baseGrossReturn: number,
    reason?: string
  ): { finalReturn: number; netProfitBoosted: number; nextChips: number } {
    const stake = Math.max(0, Math.floor(totalStaked));
    const gross = Math.max(0, Math.floor(baseGrossReturn));
    if (gross <= 0) {
      return { finalReturn: 0, netProfitBoosted: 0, nextChips: this.getChips() };
    }
    const netProfit = Math.max(0, gross - stake);
    const returnedPrincipal = Math.min(stake, gross);

    let boostedProfit = 0;
    let cardBonusPct = 0;
    let tempMultiplier = 1;
    if (netProfit > 0) {
      const calc = this.computeGameReward(netProfit, gameId);
      boostedProfit = calc.finalAmount;
      cardBonusPct = calc.cardBonusPct;
      tempMultiplier = calc.tempMultiplier;
    }

    const finalReturn = returnedPrincipal + boostedProfit;
    const nextChips = this.setChips(this.getChips() + finalReturn);

    if (netProfit > 0 && (cardBonusPct > 0 || tempMultiplier > 1)) {
      this.dispatchXoinEvent({
        delta: finalReturn,
        baseDelta: gross,
        cardBonusPct,
        tempMultiplier,
        reason: reason || 'Premio potenciado',
      });
    }

    this.recordGameXoin(gameId, finalReturn, 0);
    void (async () => {
      if (returnedPrincipal > 0) {
        const r1 = await syncGameRewardApi(gameId, returnedPrincipal, false);
        if (netProfit <= 0 && r1.ok && r1.profile) {
          this.applyEconomyProfile(r1.profile);
        }
      }
      if (netProfit > 0) {
        const r2 = await syncGameRewardApi(gameId, netProfit, true);
        if (r2.ok && r2.profile) {
          this.applyEconomyProfile(r2.profile);
        }
      }
    })();

    return { finalReturn, netProfitBoosted: boostedProfit, nextChips };
  }

  public syncOnlineBetBonus(
    gameId: GameId,
    netProfit: number,
    reason?: string
  ): { extraBonus: number; nextChips: number } {
    const cleanNet = Math.max(0, Math.floor(netProfit));
    if (cleanNet <= 0) return { extraBonus: 0, nextChips: this.getChips() };
    const calc = this.computeGameReward(cleanNet, gameId);
    const extraBonus = Math.max(0, calc.finalAmount - cleanNet);
    if (extraBonus > 0) {
      const next = this.setChips(this.getChips() + extraBonus);
      this.dispatchXoinEvent({
        delta: extraBonus,
        cardBonusPct: calc.cardBonusPct,
        tempMultiplier: calc.tempMultiplier,
        reason: reason || 'Bonus carta/potenciador',
      });
      void syncGameRewardApi(gameId, extraBonus, false).then((res) => {
        if (res.ok && res.profile) this.applyEconomyProfile(res.profile);
      });
      return { extraBonus, nextChips: next };
    }
    return { extraBonus: 0, nextChips: this.getChips() };
  }

  public claimRescueXoin(reason: string): number {
    if (this.getChips() >= 50) return this.getChips();
    const next = this.setChips(this.getChips() + 50);
    this.dispatchXoinEvent({ delta: 50, reason });
    void syncRescueApi().then((res) => {
      if (res.ok && res.profile) this.applyEconomyProfile(res.profile);
    });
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
    void syncSpendApi(cost).then((res) => {
      if (res.ok && res.profile) {
        this.applyEconomyProfile(res.profile);
      }
    });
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
      const serialized = JSON.stringify(next);
      localStorage.setItem(KEYS.CHALLENGES, serialized);
      void idbBackupService.setItem(KEYS.CHALLENGES, serialized);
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
      const serialized = JSON.stringify(nextLoyalty);
      localStorage.setItem(KEYS.LOYALTY, serialized);
      void idbBackupService.setItem(KEYS.LOYALTY, serialized);
      window.dispatchEvent(new CustomEvent('xiviot-loyalty-updated', { detail: nextLoyalty }));
    } catch {
      // Ignore
    }

    const totalXoin = this.setChips(this.getChips() + reward);
    this.dispatchXoinEvent({
      delta: reward,
      reason: isMilestone10 ? '¡10 días seguidos!' : 'Regalo diario',
    });

    void syncDailyApi(today, yesterday).then((res) => {
      if (res.ok && res.profile) {
        this.applyEconomyProfile(res.profile);
      }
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
        rummy: { ...defaults.rummy, ...(parsed.rummy || {}) },
        humanidad: { ...defaults.humanidad, ...(parsed.humanidad || {}) },
      };
    } catch {
      return defaults;
    }
  }

  public updateStats(updater: (prev: SuiteStats) => SuiteStats): SuiteStats {
    const current = this.getStats();
    const next = updater(current);
    try {
      const serialized = JSON.stringify(next);
      localStorage.setItem(KEYS.STATS, serialized);
      void idbBackupService.setItem(KEYS.STATS, serialized);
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
      const sStats = JSON.stringify(fresh);
      const sChal = JSON.stringify(freshChallenges);
      localStorage.setItem(KEYS.STATS, sStats);
      localStorage.setItem(KEYS.CHALLENGES, sChal);
      void idbBackupService.setMany([
        [KEYS.STATS, sStats],
        [KEYS.CHALLENGES, sChal],
      ]);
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
    const fullKey = `${KEYS.STATE_PREFIX}${key}`;
    try {
      const serialized = JSON.stringify(value);
      localStorage.setItem(fullKey, serialized);
      if (isAllowedStorageKey(fullKey)) {
        void idbBackupService.setItem(fullKey, serialized);
      }
    } catch {
      // Ignore
    }
  }

  public clearGameState(key: string): void {
    const fullKey = `${KEYS.STATE_PREFIX}${key}`;
    try {
      localStorage.removeItem(fullKey);
      void idbBackupService.removeItem(fullKey);
    } catch {
      // Ignore
    }
  }

  public async hydrateFromIndexedDB(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    try {
      const idbEntries = await idbBackupService.getAll();
      const idbKeys = Object.keys(idbEntries).filter(isAllowedStorageKey);
      const toSeed: Array<[string, string]> = [];
      let restored = false;

      // Restore any keys present in IndexedDB that are missing from localStorage
      for (const key of idbKeys) {
        if (localStorage.getItem(key) === null) {
          localStorage.setItem(key, idbEntries[key]);
          restored = true;
        }
      }

      // Mirror any existing localStorage keys missing from IndexedDB
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !isAllowedStorageKey(k)) continue;
        const v = localStorage.getItem(k);
        if (v !== null && idbEntries[k] !== v) {
          toSeed.push([k, v]);
        }
      }
      if (toSeed.length > 0) {
        void idbBackupService.setMany(toSeed);
      }

      if (restored) {
        window.dispatchEvent(new CustomEvent('xiviot-chips-updated', { detail: this.getChips() }));
        window.dispatchEvent(
          new CustomEvent('xiviot-loyalty-updated', { detail: this.getLoyaltyState() })
        );
        window.dispatchEvent(new CustomEvent('xiviot-stats-updated', { detail: this.getStats() }));
        window.dispatchEvent(
          new CustomEvent('xiviot-challenges-updated', { detail: this.getChallengeTelemetry() })
        );
        window.dispatchEvent(
          new CustomEvent('xiviot-gacha-updated', { detail: this.getCachedEconomyProfile() })
        );
      }
      return restored;
    } catch {
      return false;
    }
  }

  public async exportFullBackup(): Promise<{
    filename: string;
    jsonText: string;
    includesServerSignature: boolean;
  }> {
    const gameStates: Record<string, string> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !VALID_GAME_STATE_KEY_RE.test(k)) continue;
        const v = localStorage.getItem(k);
        if (v !== null) gameStates[k] = v;
      }
    } catch {
      // Ignore
    }

    const serverRes = await exportEconomyBackupApi();
    const economy: XiviotBackupBundle['economy'] = serverRes.ok
      ? serverRes.backup
      : { profile: this.getCachedEconomyProfile() };

    const bundle: XiviotBackupBundle = {
      format: 'xiviot-juegos-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      originHost: typeof window !== 'undefined' ? window.location.host : 'xiviot.com',
      local: {
        theme: this.getTheme(),
        muted: this.getMuted(),
        preserveEnie: this.getPreserveEnie(),
        activeGame: this.getActiveGame(),
        playerName: this.getPlayerName(),
        chips: serverRes.ok ? serverRes.backup.profile.xoins : this.getChips(),
        loyalty: this.getLoyaltyState(),
        stats: this.getStats(),
        challengeTelemetry: this.getChallengeTelemetry(),
        gameStates,
      },
      economy,
    };

    const today = getLocalDateKey();
    return {
      filename: `xiviot-juegos-copia-${today}.json`,
      jsonText: JSON.stringify(bundle, null, 2),
      includesServerSignature: serverRes.ok,
    };
  }

  public async importFullBackup(rawText: string): Promise<
    | { ok: true; xoins: number; unlockedCards: number; theme: ThemeMode; muted: boolean; preserveEnie: boolean }
    | { ok: false; error: string }
  > {
    if (!rawText || rawText.length > 2 * 1024 * 1024) {
      return { ok: false, error: 'El archivo está vacío o supera el tamaño máximo permitido (2 MB).' };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { ok: false, error: 'El archivo seleccionado no es un JSON válido.' };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Estructura de copia de seguridad inválida.' };
    }

    const obj = parsed as Record<string, unknown>;
    if (obj.format !== 'xiviot-juegos-backup' || obj.version !== 1) {
      return {
        ok: false,
        error: 'Este archivo no pertenece a una copia válida de Juegos by XivIoT.',
      };
    }

    if (!obj.economy || typeof obj.economy !== 'object' || Array.isArray(obj.economy)) {
      return { ok: false, error: 'Falta el bloque económico (Xoins, cartas y mochila) en el archivo.' };
    }

    const ecoRaw = obj.economy as Record<string, unknown>;
    const serverImport = await importEconomyBackupApi({
      profile: ecoRaw.profile,
      economySignature:
        typeof ecoRaw.economySignature === 'string' ? ecoRaw.economySignature : undefined,
      recoveryKey: typeof ecoRaw.recoveryKey === 'string' ? ecoRaw.recoveryKey : undefined,
    });

    if (!serverImport.ok) {
      return { ok: false, error: serverImport.error };
    }

    const verifiedProfile = serverImport.profile;
    const localRaw =
      obj.local && typeof obj.local === 'object' && !Array.isArray(obj.local)
        ? (obj.local as Record<string, unknown>)
        : {};

    const cleanTheme: ThemeMode = localRaw.theme === 'dark' ? 'dark' : 'light';
    const cleanMuted = Boolean(localRaw.muted);
    const cleanPreserveEnie =
      typeof localRaw.preserveEnie === 'boolean' ? localRaw.preserveEnie : true;

    this.setTheme(cleanTheme);
    this.setMuted(cleanMuted);
    this.setPreserveEnie(cleanPreserveEnie);

    if (typeof localRaw.playerName === 'string') {
      this.setPlayerName(localRaw.playerName);
    }

    // Validate & apply loyalty
    const rawLoyalty =
      localRaw.loyalty && typeof localRaw.loyalty === 'object' && !Array.isArray(localRaw.loyalty)
        ? (localRaw.loyalty as Record<string, unknown>)
        : {};
    const cleanLoyalty: DailyLoyaltyState = {
      lastClaimDate:
        typeof rawLoyalty.lastClaimDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(rawLoyalty.lastClaimDate)
          ? rawLoyalty.lastClaimDate
          : verifiedProfile.lastDailyClaimDate,
      streak:
        typeof rawLoyalty.streak === 'number' && Number.isFinite(rawLoyalty.streak)
          ? Math.max(0, Math.floor(rawLoyalty.streak))
          : verifiedProfile.dailyStreak,
      totalClaimed:
        typeof rawLoyalty.totalClaimed === 'number' && Number.isFinite(rawLoyalty.totalClaimed)
          ? Math.max(0, Math.floor(rawLoyalty.totalClaimed))
          : 0,
    };

    // Validate & apply stats (merged cleanly with defaults)
    const defaults = getDefaultStats();
    const rawStats =
      localRaw.stats && typeof localRaw.stats === 'object' && !Array.isArray(localRaw.stats)
        ? (localRaw.stats as Partial<SuiteStats>)
        : {};
    const mergedStats: SuiteStats = {
      ...defaults,
      ...rawStats,
      wordle: { ...defaults.wordle, ...(rawStats.wordle || {}) },
    };

    // Validate & apply challenge telemetry
    const rawChallenges =
      localRaw.challengeTelemetry &&
      typeof localRaw.challengeTelemetry === 'object' &&
      !Array.isArray(localRaw.challengeTelemetry)
        ? (localRaw.challengeTelemetry as Partial<ChallengeTelemetry>)
        : {};
    const cleanTelemetry: ChallengeTelemetry = {
      xoinEarnedByGame: rawChallenges.xoinEarnedByGame || {},
      xoinBetByGame: rawChallenges.xoinBetByGame || {},
      hintsUsed:
        typeof rawChallenges.hintsUsed === 'number' && Number.isFinite(rawChallenges.hintsUsed)
          ? Math.max(0, Math.floor(rawChallenges.hintsUsed))
          : 0,
      hintsUsedByGame: rawChallenges.hintsUsedByGame || {},
      claimedTiers: {
        ...(rawChallenges.claimedTiers || {}),
        ...(verifiedProfile.claimedChallenges || {}),
      },
    };

    const idbBatch: Array<[string, string]> = [];
    try {
      const sLoyalty = JSON.stringify(cleanLoyalty);
      const sStats = JSON.stringify(mergedStats);
      const sChal = JSON.stringify(cleanTelemetry);

      localStorage.setItem(KEYS.LOYALTY, sLoyalty);
      localStorage.setItem(KEYS.STATS, sStats);
      localStorage.setItem(KEYS.CHALLENGES, sChal);

      idbBatch.push([KEYS.LOYALTY, sLoyalty], [KEYS.STATS, sStats], [KEYS.CHALLENGES, sChal]);

      // Restore saved in-progress game states cleanly
      if (
        localRaw.gameStates &&
        typeof localRaw.gameStates === 'object' &&
        !Array.isArray(localRaw.gameStates)
      ) {
        const statesMap = localRaw.gameStates as Record<string, unknown>;
        for (const [k, v] of Object.entries(statesMap).slice(0, 60)) {
          if (!VALID_GAME_STATE_KEY_RE.test(k) || typeof v !== 'string' || v.length > 250000) {
            continue;
          }
          localStorage.setItem(k, v);
          idbBatch.push([k, v]);
        }
      }
    } catch {
      // Ignore local quota errors
    }

    await idbBackupService.setMany(idbBatch);
    this.applyEconomyProfile(verifiedProfile, true);

    window.dispatchEvent(new CustomEvent('xiviot-loyalty-updated', { detail: cleanLoyalty }));
    window.dispatchEvent(new CustomEvent('xiviot-stats-updated', { detail: mergedStats }));
    window.dispatchEvent(new CustomEvent('xiviot-challenges-updated', { detail: cleanTelemetry }));
    window.dispatchEvent(
      new CustomEvent('xiviot-backup-imported', {
        detail: {
          theme: cleanTheme,
          muted: cleanMuted,
          preserveEnie: cleanPreserveEnie,
        },
      })
    );

    const unlockedCards = Object.values(verifiedProfile.collection).filter(
      (c) => c.highestTier !== 'none'
    ).length;

    return {
      ok: true,
      xoins: verifiedProfile.xoins,
      unlockedCards,
      theme: cleanTheme,
      muted: cleanMuted,
      preserveEnie: cleanPreserveEnie,
    };
  }
}

export const storageService = new StorageService();
