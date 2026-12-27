import type { WebSocket } from 'ws';
import { getServerDictionary, normalizeSpanishWord } from './dictionary.ts';
import {
  type NewInternalGame,
  buildNewGameSnapshot,
  createInitialNewGame,
  handleNewGameMessage,
  handleNewGameRematch,
  handleParchisPlayerDrop,
  handleVirusPlayerDrop,
  isNewOnlineGameId,
  startNewGameMatch,
} from './newGamesHandlers.ts';
import { PARCHIS_COLOR_LABELS, createInitialParchisPlayers } from './parchisLogic.ts';
import {
  EXTRA_ONLINE_GAME_IDS,
  type ExtraInternalGame,
  buildExtraGameSnapshot,
  createInitialExtraGame,
  getExtraRoomLimits,
  handleExtraGameMessage,
  handleExtraGameRematch,
  handleExtraPlayerDrop,
  isExtraOnlineGameId,
  startExtraGameMatch,
} from './extraGamesHub.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';
import {
  type RoomTurnTracker,
  type TurnTimerHostCallbacks,
  buildTurnTimerDTO,
  createTurnTracker,
  getActiveTurnSpec,
  recordManualTurnAction,
  resetTurnTracker,
  syncTurnTrackerWithGame,
  tickRoomTurnTracker,
} from './turnTimerEngine.ts';
import type {
  BJCard,
  BJSeatPublicState,
  BlackjackPublicState,
  BriscaCardDTO,
  BriscaPublicState,
  ClientToServerMessage,
  OnlineGameId,
  PongPublicState,
  RoomGameSnapshot,
  RoomPublicPayload,
  SeatIndex,
  ServerToClientMessage,
  SpanishSuit,
  WordChainEntryDTO,
  WordChainPublicState,
} from './types.ts';

interface SeatRecord {
  clientId: string;
  name: string;
  ws: WebSocket | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

interface BlackjackSeatInternal {
  bet: number;
  betReady: boolean;
  cards: BJCard[];
  stood: boolean;
  doubled: boolean;
  busted: boolean;
  isBlackjack: boolean;
  outcome: string | null;
  returned: number;
  netDelta: number;
  nextRoundReady: boolean;
}

interface BlackjackInternal {
  kind: 'blackjack';
  roundId: number;
  phase: 'waiting_players' | 'betting' | 'playing' | 'settled';
  turnSeat: SeatIndex | null;
  deck: BJCard[];
  dealerCards: BJCard[];
  seats: [BlackjackSeatInternal, BlackjackSeatInternal];
  statusText: string;
}

interface BriscaInternal {
  kind: 'brisca';
  phase: 'waiting' | 'playing' | 'resolving' | 'finished';
  deck: BriscaCardDTO[];
  trumpCard: BriscaCardDTO | null;
  trumpSuit: SpanishSuit;
  trumpTaken: boolean;
  hands: [BriscaCardDTO[], BriscaCardDTO[]];
  played: [BriscaCardDTO | null, BriscaCardDTO | null];
  trickLeader: SeatIndex;
  turnSeat: SeatIndex;
  points: [number, number];
  tricks: [number, number];
  sweepWinnerSeat: SeatIndex | null;
  statusText: string;
  winnerSeat: SeatIndex | 'draw' | null;
  rematchVotes: [boolean, boolean];
  startingSeat: SeatIndex;
}

interface PongInternal {
  kind: 'pong';
  phase: 'waiting' | 'playing' | 'finished';
  paused: boolean;
  leftY: number;
  rightY: number;
  ballX: number;
  ballY: number;
  ballVX: number;
  ballVY: number;
  speedMult: number;
  leftScore: number;
  rightScore: number;
  winner: 'left' | 'right' | null;
  pendingSfx: PongPublicState['sfx'];
  rematchVotes: [boolean, boolean];
  tickCounter: number;
}

interface WordChainInternal {
  kind: 'wordChain';
  phase: 'waiting' | 'playing' | 'finished';
  chain: WordChainEntryDTO[];
  turnSeat: SeatIndex;
  timeLeft: number;
  winnerSeat: SeatIndex | null;
  endReason: 'timeout' | 'no_words' | 'opponent_left' | null;
  rematchVotes: [boolean, boolean];
}

type InternalGame =
  | BlackjackInternal
  | BriscaInternal
  | PongInternal
  | WordChainInternal
  | NewInternalGame
  | ExtraInternalGame;

interface RoomRecord {
  code: string;
  gameId: OnlineGameId;
  seats: (SeatRecord | null)[];
  notice: string | null;
  lastActivityAt: number;
  timers: Set<ReturnType<typeof setTimeout>>;
  intervals: Set<ReturnType<typeof setInterval>>;
  turnTracker: RoomTurnTracker;
  game: InternalGame;
}

const ALL_ONLINE_GAME_IDS: ReadonlySet<OnlineGameId> = new Set([
  'blackjack',
  'brisca',
  'pong',
  'wordChain',
  'tictactoe',
  'connect4',
  'battleship',
  'scrabble',
  'virus',
  'parchis',
  ...EXTRA_ONLINE_GAME_IDS,
]);

function getRoomLimits(gameId: OnlineGameId): { min: number; max: number } {
  if (isExtraOnlineGameId(gameId)) return getExtraRoomLimits(gameId);
  if (gameId === 'parchis' || gameId === 'virus') return { min: 2, max: 4 };
  return { min: 2, max: 2 };
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;
const DISCONNECT_GRACE_MS = 45 * 1000;

const BJ_SUITS: BJCard['suit'][] = ['spades', 'hearts', 'diamonds', 'clubs'];
const BJ_RANKS: BJCard['rank'][] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const BRISCA_SUITS: SpanishSuit[] = ['oros', 'copas', 'espadas', 'bastos'];
const BRISCA_RANKS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const BRISCA_STRENGTH = [2, 4, 5, 6, 7, 10, 11, 12, 3, 1];
const SUIT_LABELS: Record<SpanishSuit, string> = {
  oros: 'Oros',
  copas: 'Copas',
  espadas: 'Espadas',
  bastos: 'Bastos',
};

const PONG_WIN_SCORE = 7;
const WORDCHAIN_TURN_SEC = 40;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function createBJDeck(): BJCard[] {
  const deck: BJCard[] = [];
  for (const suit of BJ_SUITS) {
    for (const rank of BJ_RANKS) {
      deck.push({ suit, rank });
    }
  }
  return shuffle(deck);
}

function bjCardValue(rank: BJCard['rank']): number {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J') return 10;
  return parseInt(rank, 10);
}

function evaluateBJHand(cards: BJCard[]): {
  total: number;
  isSoft: boolean;
  isBust: boolean;
  isBlackjack: boolean;
} {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') aces++;
    total += bjCardValue(c.rank);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return {
    total,
    isSoft: aces > 0 && total <= 21,
    isBust: total > 21,
    isBlackjack: cards.length === 2 && total === 21,
  };
}

function emptyBJSeat(): BlackjackSeatInternal {
  return {
    bet: 25,
    betReady: false,
    cards: [],
    stood: false,
    doubled: false,
    busted: false,
    isBlackjack: false,
    outcome: null,
    returned: 0,
    netDelta: 0,
    nextRoundReady: false,
  };
}

function createSpanishDeck(): BriscaCardDTO[] {
  const deck: BriscaCardDTO[] = [];
  for (const suit of BRISCA_SUITS) {
    for (const rank of BRISCA_RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return shuffle(deck);
}

function getBriscaPoints(rank: number): number {
  if (rank === 1) return 11;
  if (rank === 3) return 10;
  if (rank === 12) return 4;
  if (rank === 11) return 3;
  if (rank === 10) return 2;
  return 0;
}

function getBriscaStrength(rank: number): number {
  return BRISCA_STRENGTH.indexOf(rank);
}

function getBriscaRankTitle(rank: number): string {
  if (rank === 1) return 'As';
  if (rank === 3) return 'Tres';
  if (rank === 10) return 'Sota';
  if (rank === 11) return 'Caballo';
  if (rank === 12) return 'Rey';
  return String(rank);
}

function resolveBriscaTrick(
  lead: BriscaCardDTO,
  follow: BriscaCardDTO,
  trumpSuit: SpanishSuit
): 'lead' | 'follow' {
  if (lead.suit === follow.suit) {
    return getBriscaStrength(follow.rank) > getBriscaStrength(lead.rank) ? 'follow' : 'lead';
  }
  if (follow.suit === trumpSuit) return 'follow';
  return 'lead';
}

function getBriscaSwapRank(
  hand: BriscaCardDTO[],
  trumpCard: BriscaCardDTO | null,
  trumpSuit: SpanishSuit,
  trumpTaken: boolean
): 7 | 2 | null {
  if (trumpTaken || !trumpCard) return null;
  if (
    getBriscaPoints(trumpCard.rank) > 0 &&
    hand.some((c) => c.suit === trumpSuit && c.rank === 7)
  ) {
    return 7;
  }
  if (
    trumpCard.rank >= 4 &&
    trumpCard.rank <= 7 &&
    hand.some((c) => c.suit === trumpSuit && c.rank === 2)
  ) {
    return 2;
  }
  return null;
}

function createInitialGame(gameId: OnlineGameId): InternalGame {
  const newGame = createInitialNewGame(gameId);
  if (newGame) return newGame;
  const extraGame = createInitialExtraGame(gameId);
  if (extraGame) return extraGame;

  switch (gameId) {
    case 'blackjack':
      return {
        kind: 'blackjack',
        roundId: 0,
        phase: 'waiting_players',
        turnSeat: null,
        deck: createBJDeck(),
        dealerCards: [],
        seats: [emptyBJSeat(), emptyBJSeat()],
        statusText: 'Esperando al segundo jugador...',
      };
    case 'brisca':
      return {
        kind: 'brisca',
        phase: 'waiting',
        deck: [],
        trumpCard: null,
        trumpSuit: 'oros',
        trumpTaken: false,
        hands: [[], []],
        played: [null, null],
        trickLeader: 0,
        turnSeat: 0,
        points: [0, 0],
        tricks: [0, 0],
        sweepWinnerSeat: null,
        statusText: 'Esperando al segundo jugador...',
        winnerSeat: null,
        rematchVotes: [false, false],
        startingSeat: 0,
      };
    case 'pong':
      return {
        kind: 'pong',
        phase: 'waiting',
        paused: false,
        leftY: 0.5,
        rightY: 0.5,
        ballX: 0.5,
        ballY: 0.5,
        ballVX: 0.44,
        ballVY: 0.14,
        speedMult: 1,
        leftScore: 0,
        rightScore: 0,
        winner: null,
        pendingSfx: null,
        rematchVotes: [false, false],
        tickCounter: 0,
      };
    case 'wordChain':
    default:
      return {
        kind: 'wordChain',
        phase: 'waiting',
        chain: [],
        turnSeat: 0,
        timeLeft: WORDCHAIN_TURN_SEC,
        winnerSeat: null,
        endReason: null,
        rematchVotes: [false, false],
      };
  }
}

export class RoomManager {
  private rooms: Map<string, RoomRecord> = new Map();
  private wsToRoom: Map<WebSocket, { roomCode: string; seat: SeatIndex }> = new Map();
  private cleanupInterval: ReturnType<typeof setInterval>;
  private turnInterval: ReturnType<typeof setInterval>;

  constructor() {
    this.cleanupInterval = setInterval(() => this.pruneExpiredRooms(), 60_000);
    this.turnInterval = setInterval(() => this.tickAllRoomTimers(), 1000);
  }

  public dispose(): void {
    clearInterval(this.cleanupInterval);
    clearInterval(this.turnInterval);
    for (const room of this.rooms.values()) {
      this.clearRoomLoops(room);
      for (const seat of room.seats) {
        if (seat?.disconnectTimer) clearTimeout(seat.disconnectTimer);
      }
    }
    this.rooms.clear();
    this.wsToRoom.clear();
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `${Date.now().toString(36).toUpperCase().slice(-6)}`;
  }

  private clearRoomLoops(room: RoomRecord): void {
    for (const t of room.timers) clearTimeout(t);
    room.timers.clear();
    for (const i of room.intervals) clearInterval(i);
    room.intervals.clear();
  }

  private addTimeout(room: RoomRecord, fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      room.timers.delete(id);
      fn();
    }, ms);
    room.timers.add(id);
  }

  private send(ws: WebSocket | null | undefined, msg: ServerToClientMessage): void {
    if (!ws || ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed socket errors
    }
  }

  private countConnectedAndClaimed(room: RoomRecord): number {
    const { max } = getRoomLimits(room.gameId);
    let count = 0;
    for (let i = 0; i < max; i++) {
      if (room.seats[i]) count++;
    }
    return count;
  }

  private getFirstOccupiedSeat(room: RoomRecord): SeatIndex {
    for (let idx = 0; idx < room.seats.length; idx++) {
      if (room.seats[idx]) return idx;
    }
    return 0;
  }

  private sanitizePlayerName(
    raw: unknown,
    seatIdx: number,
    existingNames: (string | null | undefined)[]
  ): string {
    const cleaned =
      typeof raw === 'string'
        ? raw.replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 18)
        : '';
    const base = cleaned || `Jugador ${seatIdx + 1}`;
    const used = new Set(
      existingNames.filter((n): n is string => Boolean(n)).map((n) => n.toLowerCase())
    );
    if (!used.has(base.toLowerCase())) return base;
    for (let suffix = 2; suffix <= 20; suffix++) {
      const candidate = `${base.slice(0, 14)} (${suffix})`;
      if (!used.has(candidate.toLowerCase())) return candidate;
    }
    return `${base.slice(0, 14)} #${seatIdx + 1}`;
  }

  private getExtraCtx(room: RoomRecord): ExtraRoomCtx {
    return {
      seats: room.seats.map((s) => (s ? { connected: Boolean(s.ws), name: s.name } : null)),
      broadcast: () => this.broadcastRoom(room),
      sendError: (seatIdx, message) => {
        const ws = room.seats[seatIdx]?.ws;
        this.send(ws, { type: 'room:error', message, code: 'INVALID' });
      },
      setNotice: (text) => {
        room.notice = text;
      },
      addInterval: (fn, ms) => {
        const id = setInterval(fn, ms);
        room.intervals.add(id);
      },
      addTimeout: (fn, ms) => this.addTimeout(room, fn, ms),
      clearLoops: () => this.clearRoomLoops(room),
    };
  }

  private buildSnapshotForSeat(room: RoomRecord, seat: SeatIndex): RoomGameSnapshot {
    if (isNewOnlineGameId(room.gameId)) {
      return buildNewGameSnapshot(room.game as NewInternalGame, seat);
    }
    if (isExtraOnlineGameId(room.gameId)) {
      return buildExtraGameSnapshot(
        room.game as ExtraInternalGame,
        seat,
        this.getExtraCtx(room)
      );
    }

    const g = room.game;
    const s2: 0 | 1 = seat === 0 ? 0 : 1;
    const oppSeat: 0 | 1 = s2 === 0 ? 1 : 0;

    if (g.kind === 'blackjack') {
      const holeHidden = g.phase === 'playing';
      const dealerVisibleCards = holeHidden && g.dealerCards.length > 0 ? [g.dealerCards[0]] : g.dealerCards;
      const dealerTotal = dealerVisibleCards.length > 0 ? evaluateBJHand(dealerVisibleCards).total : 0;

      const makeSeatState = (idx: 0 | 1): BJSeatPublicState => {
        const s = g.seats[idx];
        const ev = evaluateBJHand(s.cards);
        return {
          seat: idx,
          connected: Boolean(room.seats[idx]?.ws),
          bet: s.bet,
          betReady: s.betReady,
          cards: s.cards,
          total: ev.total,
          isSoft: ev.isSoft,
          stood: s.stood,
          doubled: s.doubled,
          busted: s.busted,
          isBlackjack: s.isBlackjack,
          outcome: s.outcome,
          returned: s.returned,
          netDelta: s.netDelta,
          nextRoundReady: s.nextRoundReady,
        };
      };

      const state: BlackjackPublicState = {
        roundId: g.roundId,
        phase: g.phase,
        turnSeat: g.turnSeat,
        deckRemaining: g.deck.length,
        dealerCards: dealerVisibleCards,
        dealerHoleHidden: holeHidden,
        dealerTotal,
        seats: [makeSeatState(0), makeSeatState(1)],
        statusText: g.statusText,
      };
      return { gameId: 'blackjack', state };
    }

    if (g.kind === 'brisca') {
      const state: BriscaPublicState = {
        phase: g.phase,
        mySeat: s2,
        myHand: g.hands[s2],
        opponentCount: g.hands[oppSeat].length,
        myPlayed: g.played[s2],
        opponentPlayed: g.played[oppSeat],
        trumpCard: g.trumpTaken ? null : g.trumpCard,
        trumpSuit: g.trumpSuit,
        trumpTaken: g.trumpTaken,
        deckCount: g.deck.length,
        myPoints: g.points[s2],
        opponentPoints: g.points[oppSeat],
        myTricks: g.tricks[s2],
        opponentTricks: g.tricks[oppSeat],
        isMyTurn: g.phase === 'playing' && g.turnSeat === s2 && !g.played[s2],
        trickLeaderIsMe: g.trickLeader === s2,
        sweepWinner:
          g.sweepWinnerSeat === null
            ? null
            : g.sweepWinnerSeat === s2
            ? 'me'
            : 'opponent',
        canSwapRank:
          g.phase === 'playing' && g.turnSeat === s2 && !g.played[s2]
            ? getBriscaSwapRank(g.hands[s2], g.trumpCard, g.trumpSuit, g.trumpTaken)
            : null,
        statusText: g.statusText,
        winner:
          g.winnerSeat === null
            ? null
            : g.winnerSeat === 'draw'
            ? 'draw'
            : g.winnerSeat === s2
            ? 'me'
            : 'opponent',
        rematchVotes: (g.rematchVotes[0] ? 1 : 0) + (g.rematchVotes[1] ? 1 : 0),
        myRematchVoted: g.rematchVotes[s2],
      };
      return { gameId: 'brisca', state };
    }

    if (g.kind === 'pong') {
      const state: PongPublicState = {
        phase: g.phase,
        paused: g.paused,
        leftY: g.leftY,
        rightY: g.rightY,
        ballX: g.ballX,
        ballY: g.ballY,
        ballVX: g.ballVX,
        ballVY: g.ballVY,
        speedMult: g.speedMult,
        leftScore: g.leftScore,
        rightScore: g.rightScore,
        winner: g.winner,
        sfx: g.pendingSfx,
        rematchVotes: (g.rematchVotes[0] ? 1 : 0) + (g.rematchVotes[1] ? 1 : 0),
        myRematchVoted: g.rematchVotes[s2],
      };
      return { gameId: 'pong', state };
    }

    if (g.kind !== 'wordChain') {
      throw new Error(`Unhandled snapshot game kind: ${g.kind}`);
    }
    const prefixInfo = this.getWordChainTargetPrefix(g.chain);
    const state: WordChainPublicState = {
      phase: g.phase,
      chain: g.chain,
      turnSeat: g.turnSeat,
      timeLeft: g.timeLeft,
      targetPrefix: prefixInfo.prefix,
      targetLen: prefixInfo.len,
      winnerSeat: g.winnerSeat,
      endReason: g.endReason,
      rematchVotes: (g.rematchVotes[0] ? 1 : 0) + (g.rematchVotes[1] ? 1 : 0),
      myRematchVoted: g.rematchVotes[s2],
    };
    return { gameId: 'wordChain', state };
  }

  private getTurnTimerCallbacks(room: RoomRecord): TurnTimerHostCallbacks {
    return {
      autoBlackjackStand: (seat, missedCount) => {
        if (room.game.kind !== 'blackjack' || room.game.phase !== 'playing' || (seat !== 0 && seat !== 1)) return;
        const g = room.game;
        g.seats[seat].stood = true;
        g.statusText = `${room.seats[seat]?.name || `J${seat + 1}`} se plantó por tiempo (${missedCount}/2 avisos).`;
        this.advanceBlackjackTurn(room);
      },
      forfeitBlackjack: (seat) => {
        if (room.game.kind !== 'blackjack' || room.game.phase !== 'playing' || (seat !== 0 && seat !== 1)) return;
        const g = room.game;
        g.seats[seat].busted = true;
        g.seats[seat].stood = true;
        this.settleBlackjackRound(room);
        g.statusText = `${room.seats[seat]?.name || `J${seat + 1}`} perdió la mano por 2 turnos sin jugar.`;
      },
      autoBriscaPlay: (seat, missedCount) => {
        if (room.game.kind !== 'brisca' || room.game.phase !== 'playing' || (seat !== 0 && seat !== 1)) return;
        const card = room.game.hands[seat][0];
        if (!card) return;
        room.notice = `${room.seats[seat]?.name || `J${seat + 1}`} jugó por tiempo (${missedCount}/2 avisos).`;
        this.handleBriscaPlay(room, seat, card.id);
      },
      forfeitBrisca: (seat) => {
        if (room.game.kind !== 'brisca' || (seat !== 0 && seat !== 1)) return;
        const opp: 0 | 1 = seat === 0 ? 1 : 0;
        this.clearRoomLoops(room);
        room.game.phase = 'finished';
        room.game.winnerSeat = opp;
        room.game.statusText = `${room.seats[opp]?.name || `J${opp + 1}`} gana por tiempo (2 turnos sin jugar).`;
      },
      setNotice: (text) => {
        room.notice = text;
      },
      extraCtx: this.getExtraCtx(room),
      seatName: (seat) => room.seats[seat]?.name || `J${seat + 1}`,
    };
  }

  private tickAllRoomTimers(): void {
    for (const room of this.rooms.values()) {
      const anyConnected = room.seats.some((s) => Boolean(s?.ws));
      if (!anyConnected) continue;
      const shouldBroadcast = tickRoomTurnTracker(
        room.turnTracker,
        room.game,
        this.getTurnTimerCallbacks(room)
      );
      if (shouldBroadcast) {
        this.broadcastRoom(room);
      }
    }
  }

  private broadcastRoom(room: RoomRecord): void {
    const limits = getRoomLimits(room.gameId);
    const seatIndices: SeatIndex[] = Array.from({ length: limits.max }, (_, i) => i);
    const connectedSeats = seatIndices.map((i) => Boolean(room.seats[i]?.ws));
    const seatNames = seatIndices.map((i) => room.seats[i]?.name ?? null);
    const playerCount = this.countConnectedAndClaimed(room);
    const hostSeat = this.getFirstOccupiedSeat(room);
    const activeTurnSpec = syncTurnTrackerWithGame(room.turnTracker, room.game);
    const turnTimer = buildTurnTimerDTO(room.turnTracker, activeTurnSpec);

    for (const idx of seatIndices) {
      const seatRec = room.seats[idx];
      if (!seatRec?.ws) continue;
      const opponentConnected = connectedSeats.some((c, j) => j !== idx && c);
      const canStart =
        (room.game.kind === 'parchis' ||
          room.game.kind === 'virus' ||
          isExtraOnlineGameId(room.gameId)) &&
        room.game.phase === 'waiting' &&
        idx === hostSeat &&
        playerCount >= limits.min;

      const payload: RoomPublicPayload = {
        roomCode: room.code,
        gameId: room.gameId,
        mySeat: idx,
        playerCount,
        minPlayers: limits.min,
        maxPlayers: limits.max,
        canStart,
        connectedSeats,
        seatNames,
        opponentConnected,
        notice: room.notice,
        turnTimer,
        snapshot: this.buildSnapshotForSeat(room, idx),
      };
      this.send(seatRec.ws, { type: 'room:state', payload });
    }
    if (room.game.kind === 'pong') {
      room.game.pendingSfx = null;
    }
  }

  public handleMessage(ws: WebSocket, raw: string): void {
    let msg: ClientToServerMessage;
    try {
      msg = JSON.parse(raw) as ClientToServerMessage;
    } catch {
      this.send(ws, { type: 'room:error', message: 'Mensaje inválido.', code: 'INVALID' });
      return;
    }

    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'room:create':
        this.createRoom(ws, msg.gameId, msg.clientId, msg.playerName);
        return;
      case 'room:join':
        this.joinRoom(ws, msg.gameId, msg.roomCode, msg.clientId, msg.playerName);
        return;
      case 'room:leave':
        this.leaveRoom(ws);
        return;
      default:
        break;
    }

    const link = this.wsToRoom.get(ws);
    if (!link) {
      this.send(ws, {
        type: 'room:error',
        message: 'No estás conectado a ninguna sala.',
        code: 'NOT_FOUND',
      });
      return;
    }

    const room = this.rooms.get(link.roomCode);
    if (!room) {
      this.wsToRoom.delete(ws);
      this.send(ws, {
        type: 'room:error',
        message: 'La sala ya no existe.',
        code: 'NOT_FOUND',
      });
      return;
    }

    room.lastActivityAt = Date.now();
    const seat = link.seat;
    const prevTurnSeat = getActiveTurnSpec(room.game)?.turnSeat ?? null;

    switch (msg.type) {
      case 'room:set_name':
        this.handleSetName(room, seat, msg.playerName);
        break;
      case 'room:start':
        this.handleRoomStart(room, seat);
        break;
      case 'room:rematch':
        this.handleRematch(room, seat);
        break;
      case 'bj:ready':
        this.handleBJReady(room, seat, msg.bet);
        break;
      case 'bj:unready':
        this.handleBJUnready(room, seat);
        break;
      case 'bj:action':
        this.handleBJAction(room, seat, msg.action);
        break;
      case 'bj:next_round':
        this.handleBJNextRound(room, seat);
        break;
      case 'brisca:play':
        this.handleBriscaPlay(room, seat, msg.cardId);
        break;
      case 'brisca:swap':
        this.handleBriscaSwap(room, seat);
        break;
      case 'pong:paddle':
        this.handlePongPaddle(room, seat, msg.y);
        break;
      case 'pong:pause':
        this.handlePongPause(room);
        break;
      case 'wordchain:submit':
        this.handleWordChainSubmit(room, ws, seat, msg.word);
        break;
      case 'ttt:move':
      case 'c4:drop':
      case 'bs:place':
      case 'bs:fire':
      case 'scrabble:play':
      case 'scrabble:swap':
      case 'scrabble:pass':
      case 'virus:action':
      case 'parchis:roll':
      case 'parchis:move':
        if (isNewOnlineGameId(room.gameId)) {
          const changed = handleNewGameMessage(
            room.game as NewInternalGame,
            room.seats,
            seat,
            msg,
            (errMsg) => this.send(ws, errMsg)
          );
          if (changed) {
            recordManualTurnAction(room.turnTracker, room.game, seat, prevTurnSeat);
            this.broadcastRoom(room);
          }
        }
        break;
      default:
        if (isExtraOnlineGameId(room.gameId)) {
          const changed = handleExtraGameMessage(
            room.game as ExtraInternalGame,
            seat,
            msg,
            this.getExtraCtx(room)
          );
          if (changed) {
            recordManualTurnAction(room.turnTracker, room.game, seat, prevTurnSeat);
          }
        }
        break;
    }
  }

  public handleDisconnect(ws: WebSocket): void {
    const link = this.wsToRoom.get(ws);
    if (!link) return;
    this.wsToRoom.delete(ws);

    const room = this.rooms.get(link.roomCode);
    if (!room) return;

    const seatRec = room.seats[link.seat];
    if (!seatRec || seatRec.ws !== ws) return;

    seatRec.ws = null;
    if (seatRec.disconnectTimer) clearTimeout(seatRec.disconnectTimer);

    const anyOtherConnected = room.seats.some((s, idx) => idx !== link.seat && Boolean(s?.ws));
    if (!anyOtherConnected) {
      seatRec.disconnectTimer = setTimeout(() => {
        if (!room.seats.some((s) => Boolean(s?.ws))) {
          this.clearRoomLoops(room);
          this.rooms.delete(room.code);
        }
      }, DISCONNECT_GRACE_MS);
      return;
    }

    const seatLabel = seatRec.name || `Jugador ${link.seat + 1}`;
    if (room.game.kind === 'parchis') {
      const pl = room.game.players[link.seat];
      if (pl) pl.connected = false;
      room.notice = `${seatLabel} (${pl ? PARCHIS_COLOR_LABELS[pl.color] : ''}) perdió la conexión. Esperando reconexión...`;
    } else if (room.game.kind === 'virus') {
      room.game.connected[link.seat] = false;
      room.notice = `${seatLabel} perdió la conexión. Esperando reconexión...`;
    } else if (isExtraOnlineGameId(room.gameId)) {
      room.notice = `${seatLabel} perdió la conexión. Esperando reconexión...`;
    } else {
      room.notice = 'Tu rival perdió la conexión. Esperando reconexión...';
    }
    if (room.game.kind === 'pong' && room.game.phase === 'playing') {
      room.game.paused = true;
    }
    this.broadcastRoom(room);

    seatRec.disconnectTimer = setTimeout(() => {
      const currentRoom = this.rooms.get(room.code);
      if (!currentRoom) return;
      const currentSeat = currentRoom.seats[link.seat];
      if (currentSeat && !currentSeat.ws) {
        this.vacateSeat(
          currentRoom,
          link.seat,
          currentRoom.game.kind === 'parchis' ||
            currentRoom.game.kind === 'virus' ||
            isExtraOnlineGameId(currentRoom.gameId)
            ? `${seatLabel} se desconectó de la sala.`
            : 'Tu rival se desconectó de la sala.'
        );
      }
    }, DISCONNECT_GRACE_MS);
  }

  private createRoom(
    ws: WebSocket,
    gameId: OnlineGameId,
    clientId: string,
    playerName?: string
  ): void {
    if (!ALL_ONLINE_GAME_IDS.has(gameId)) {
      this.send(ws, { type: 'room:error', message: 'Juego no compatible online.', code: 'INVALID' });
      return;
    }
    const cleanClientId = (clientId || '').trim().slice(0, 64) || this.generateCode();
    this.detachSocketSilently(ws);

    const code = this.generateCode();
    const limits = getRoomLimits(gameId);
    const hostName = this.sanitizePlayerName(playerName, 0, []);
    const initialSeats: (SeatRecord | null)[] = Array.from({ length: limits.max }, (_, idx) =>
      idx === 0 ? { clientId: cleanClientId, name: hostName, ws, disconnectTimer: null } : null
    );
    const room: RoomRecord = {
      code,
      gameId,
      seats: initialSeats,
      notice: null,
      lastActivityAt: Date.now(),
      timers: new Set(),
      intervals: new Set(),
      turnTracker: createTurnTracker(limits.max),
      game: createInitialGame(gameId),
    };

    this.rooms.set(code, room);
    this.wsToRoom.set(ws, { roomCode: code, seat: 0 });
    this.broadcastRoom(room);
  }

  private handleSetName(room: RoomRecord, seat: SeatIndex, rawName: string): void {
    const rec = room.seats[seat];
    if (!rec) return;
    if (room.game.phase !== 'waiting' && room.game.phase !== 'waiting_players') {
      return;
    }
    const otherNames = room.seats.map((s, i) => (i !== seat && s ? s.name : null));
    const nextName = this.sanitizePlayerName(rawName, seat, otherNames);
    if (rec.name !== nextName) {
      rec.name = nextName;
      this.broadcastRoom(room);
    }
  }

  private joinRoom(
    ws: WebSocket,
    gameId: OnlineGameId,
    rawCode: string,
    clientId: string,
    playerName?: string
  ): void {
    const code = (rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, {
        type: 'room:error',
        message: 'Sala no encontrada o expirada.',
        code: 'NOT_FOUND',
      });
      return;
    }
    if (room.gameId !== gameId) {
      this.send(ws, {
        type: 'room:error',
        message: 'Ese código corresponde a otro juego.',
        code: 'WRONG_GAME',
      });
      return;
    }

    const cleanClientId = (clientId || '').trim().slice(0, 64);
    const limits = getRoomLimits(room.gameId);
    const allowedIndices: SeatIndex[] = Array.from({ length: limits.max }, (_, i) => i);

    // Reconnect to existing claimed seat
    for (const idx of allowedIndices) {
      const existing = room.seats[idx];
      if (existing && cleanClientId && existing.clientId === cleanClientId) {
        const curLink = this.wsToRoom.get(ws);
        if (!curLink || curLink.roomCode !== room.code || curLink.seat !== idx) {
          this.detachSocketSilently(ws);
        }
        if (existing.disconnectTimer) {
          clearTimeout(existing.disconnectTimer);
          existing.disconnectTimer = null;
        }
        existing.ws = ws;
        if (
          typeof playerName === 'string' &&
          playerName.trim() &&
          (room.game.phase === 'waiting' || room.game.phase === 'waiting_players')
        ) {
          const otherNames = room.seats.map((s, i) => (i !== idx && s ? s.name : null));
          existing.name = this.sanitizePlayerName(playerName, idx, otherNames);
        }
        if (room.game.kind === 'parchis' && room.game.players[idx]) {
          room.game.players[idx].connected = true;
        } else if (room.game.kind === 'virus') {
          room.game.connected[idx] = true;
        }
        room.notice = null;
        room.lastActivityAt = Date.now();
        this.wsToRoom.set(ws, { roomCode: room.code, seat: idx });
        this.broadcastRoom(room);
        return;
      }
    }

    if (
      (room.game.kind === 'parchis' ||
        room.game.kind === 'virus' ||
        isExtraOnlineGameId(room.gameId)) &&
      room.game.phase !== 'waiting'
    ) {
      this.send(ws, {
        type: 'room:error',
        message: 'La partida ya ha comenzado.',
        code: 'FULL',
      });
      return;
    }

    // Find open seat
    let emptySeat: SeatIndex | null = null;
    for (const idx of allowedIndices) {
      if (room.seats[idx] === null) {
        emptySeat = idx;
        break;
      }
    }

    if (emptySeat === null) {
      this.send(ws, {
        type: 'room:error',
        message: `La sala está llena (máximo ${limits.max} jugadores).`,
        code: 'FULL',
      });
      return;
    }

    this.detachSocketSilently(ws);
    const otherNames = room.seats.map((s) => s?.name ?? null);
    room.seats[emptySeat] = {
      clientId: cleanClientId || `${code}-${emptySeat}-${Date.now()}`,
      name: this.sanitizePlayerName(playerName, emptySeat, otherNames),
      ws,
      disconnectTimer: null,
    };
    room.notice = null;
    room.lastActivityAt = Date.now();
    this.wsToRoom.set(ws, { roomCode: room.code, seat: emptySeat });

    if (room.game.kind === 'parchis' && room.game.phase === 'waiting') {
      const activeSeats = allowedIndices.filter((i) => room.seats[i] !== null);
      room.game.players = createInitialParchisPlayers(activeSeats);
      for (const pl of room.game.players) {
        if (pl.active) pl.connected = Boolean(room.seats[pl.seat]?.ws);
      }
      room.game.lastEventText = `${activeSeats.length}/4 jugadores en sala`;
      if (activeSeats.length >= limits.max) {
        this.startMatchIfWaiting(room);
      }
    } else if (room.game.kind === 'virus' && room.game.phase === 'waiting') {
      const activeSeats = allowedIndices.filter((i) => room.seats[i] !== null);
      room.game.active = [false, false, false, false];
      room.game.connected = [false, false, false, false];
      for (const i of activeSeats) {
        room.game.active[i] = true;
        room.game.connected[i] = Boolean(room.seats[i]?.ws);
      }
      room.game.lastActionText = `${activeSeats.length}/4 jugadores en sala`;
      if (activeSeats.length >= limits.max) {
        this.startMatchIfWaiting(room);
      }
    } else if (isExtraOnlineGameId(room.gameId) && room.game.phase === 'waiting') {
      const activeSeats = allowedIndices.filter((i) => room.seats[i] !== null);
      (room.game as ExtraInternalGame).activeSeats = [...activeSeats];
      if (activeSeats.length >= limits.max) {
        this.startMatchIfWaiting(room);
      }
    } else if (this.countConnectedAndClaimed(room) >= limits.max) {
      this.startMatchIfWaiting(room);
    }

    this.broadcastRoom(room);
  }

  private detachSocketSilently(ws: WebSocket): void {
    const prev = this.wsToRoom.get(ws);
    if (!prev) return;
    this.wsToRoom.delete(ws);
    const room = this.rooms.get(prev.roomCode);
    if (!room) return;
    this.vacateSeat(room, prev.seat, 'Un jugador abandonó la sala.');
  }

  private leaveRoom(ws: WebSocket): void {
    const link = this.wsToRoom.get(ws);
    if (!link) {
      this.send(ws, { type: 'room:left' });
      return;
    }
    this.wsToRoom.delete(ws);
    const room = this.rooms.get(link.roomCode);
    const leavingName = room?.seats[link.seat]?.name || `Jugador ${link.seat + 1}`;
    this.send(ws, { type: 'room:left' });
    if (!room) return;
    this.vacateSeat(
      room,
      link.seat,
      room.game.kind === 'parchis' ||
        room.game.kind === 'virus' ||
        isExtraOnlineGameId(room.gameId)
        ? `${leavingName} salió de la sala.`
        : 'Tu rival salió de la sala. Comparte el código para esperar a otro jugador.'
    );
  }

  private vacateSeat(room: RoomRecord, seat: SeatIndex, noticeMsg: string): void {
    const rec = room.seats[seat];
    if (rec?.disconnectTimer) clearTimeout(rec.disconnectTimer);
    room.seats[seat] = null;

    const remainingCount = this.countConnectedAndClaimed(room);
    if (remainingCount === 0) {
      this.clearRoomLoops(room);
      this.rooms.delete(room.code);
      return;
    }

    if (room.game.kind === 'parchis') {
      if (room.game.phase === 'waiting') {
        const activeSeats = ([0, 1, 2, 3] as SeatIndex[]).filter((i) => room.seats[i] !== null);
        room.game.players = createInitialParchisPlayers(activeSeats);
        for (const pl of room.game.players) {
          if (pl.active) pl.connected = Boolean(room.seats[pl.seat]?.ws);
        }
        room.game.lastEventText = `${activeSeats.length}/4 jugadores en sala`;
      } else {
        handleParchisPlayerDrop(room.game, seat);
      }
      room.notice = noticeMsg;
      this.broadcastRoom(room);
      return;
    }

    if (room.game.kind === 'virus') {
      if (room.game.phase === 'waiting') {
        const activeSeats = ([0, 1, 2, 3] as SeatIndex[]).filter((i) => room.seats[i] !== null);
        room.game.active = [false, false, false, false];
        room.game.connected = [false, false, false, false];
        for (const i of activeSeats) {
          room.game.active[i] = true;
          room.game.connected[i] = Boolean(room.seats[i]?.ws);
        }
        room.game.lastActionText = `${activeSeats.length}/4 jugadores en sala`;
      } else {
        handleVirusPlayerDrop(room.game, seat);
      }
      room.notice = noticeMsg;
      this.broadcastRoom(room);
      return;
    }

    if (isExtraOnlineGameId(room.gameId)) {
      const remainingSeats = room.seats
        .map((s, idx) => (s ? idx : -1))
        .filter((idx) => idx >= 0);
      handleExtraPlayerDrop(
        room.game as ExtraInternalGame,
        seat,
        remainingSeats,
        this.getExtraCtx(room)
      );
      room.notice = noticeMsg;
      this.broadcastRoom(room);
      return;
    }

    this.clearRoomLoops(room);
    resetTurnTracker(room.turnTracker, getRoomLimits(room.gameId).max);
    room.game = createInitialGame(room.gameId);
    room.notice = noticeMsg;
    this.broadcastRoom(room);
  }

  private handleRoomStart(room: RoomRecord, seat: SeatIndex): void {
    const limits = getRoomLimits(room.gameId);
    const isLobbyGame =
      room.game.kind === 'parchis' ||
      room.game.kind === 'virus' ||
      isExtraOnlineGameId(room.gameId);
    if (!isLobbyGame || room.game.phase !== 'waiting') {
      return;
    }
    if (seat !== this.getFirstOccupiedSeat(room)) return;
    if (this.countConnectedAndClaimed(room) < limits.min) return;

    resetTurnTracker(room.turnTracker, limits.max);
    if (isExtraOnlineGameId(room.gameId)) {
      const activeSeats = room.seats
        .map((s, idx) => (s ? idx : -1))
        .filter((idx) => idx >= 0);
      startExtraGameMatch(
        room.game as ExtraInternalGame,
        activeSeats,
        this.getExtraCtx(room)
      );
    } else {
      startNewGameMatch(room.game as NewInternalGame, room.seats, seat);
    }
    this.broadcastRoom(room);
  }

  private startMatchIfWaiting(room: RoomRecord): void {
    resetTurnTracker(room.turnTracker, getRoomLimits(room.gameId).max);
    if (isNewOnlineGameId(room.gameId)) {
      startNewGameMatch(room.game as NewInternalGame, room.seats, 0);
      return;
    }
    if (isExtraOnlineGameId(room.gameId)) {
      const activeSeats = room.seats
        .map((s, idx) => (s ? idx : -1))
        .filter((idx) => idx >= 0);
      startExtraGameMatch(
        room.game as ExtraInternalGame,
        activeSeats,
        this.getExtraCtx(room)
      );
      return;
    }

    const g = room.game;
    if (g.kind === 'blackjack' && g.phase === 'waiting_players') {
      g.phase = 'betting';
      g.statusText = 'Elijan sus apuestas para repartir';
      return;
    }
    if (g.kind === 'brisca' && g.phase === 'waiting') {
      this.dealBriscaMatch(room, 0);
      return;
    }
    if (g.kind === 'pong' && g.phase === 'waiting') {
      this.startPongMatch(room);
      return;
    }
    if (g.kind === 'wordChain' && g.phase === 'waiting') {
      this.startWordChainMatch(room);
    }
  }

  private handleRematch(room: RoomRecord, seat: SeatIndex): void {
    const limits = getRoomLimits(room.gameId);
    if (isNewOnlineGameId(room.gameId)) {
      if (handleNewGameRematch(room.game as NewInternalGame, room.seats, seat)) {
        if (room.game.phase !== 'finished') {
          resetTurnTracker(room.turnTracker, limits.max);
        }
        this.broadcastRoom(room);
      }
      return;
    }
    if (isExtraOnlineGameId(room.gameId)) {
      const activeSeats = room.seats
        .map((s, idx) => (s ? idx : -1))
        .filter((idx) => idx >= 0);
      if (
        handleExtraGameRematch(
          room.game as ExtraInternalGame,
          seat,
          activeSeats,
          this.getExtraCtx(room)
        )
      ) {
        if (room.game.phase !== 'finished') {
          resetTurnTracker(room.turnTracker, limits.max);
        }
        this.broadcastRoom(room);
      }
      return;
    }

    if (!room.seats[0] || !room.seats[1]) return;
    const s2: 0 | 1 = seat === 0 ? 0 : 1;
    const g = room.game;
    if (g.kind === 'brisca' && g.phase === 'finished') {
      g.rematchVotes[s2] = true;
      if (g.rematchVotes[0] && g.rematchVotes[1]) {
        resetTurnTracker(room.turnTracker, limits.max);
        const nextStarter: SeatIndex = g.startingSeat === 0 ? 1 : 0;
        this.dealBriscaMatch(room, nextStarter);
      }
      this.broadcastRoom(room);
      return;
    }
    if (g.kind === 'pong' && g.phase === 'finished') {
      g.rematchVotes[s2] = true;
      if (g.rematchVotes[0] && g.rematchVotes[1]) {
        this.startPongMatch(room);
      }
      this.broadcastRoom(room);
      return;
    }
    if (g.kind === 'wordChain' && g.phase === 'finished') {
      g.rematchVotes[s2] = true;
      if (g.rematchVotes[0] && g.rematchVotes[1]) {
        this.startWordChainMatch(room);
      }
      this.broadcastRoom(room);
    }
  }

  // ---------------- BLACKJACK (2 PLAYERS VS DEALER) ----------------

  private handleBJReady(room: RoomRecord, seat: SeatIndex, rawBet: number): void {
    if (room.game.kind !== 'blackjack' || (seat !== 0 && seat !== 1)) return;
    const g = room.game;
    if (g.phase !== 'betting') return;
    if (!room.seats[0] || !room.seats[1]) return;

    const bet = Math.max(10, Math.min(250, Math.round(Number(rawBet) || 25)));
    g.seats[seat].bet = bet;
    g.seats[seat].betReady = true;

    if (g.seats[0].betReady && g.seats[1].betReady) {
      this.dealBlackjackRound(room);
    } else {
      g.statusText = `Jugador ${seat + 1} listo (${bet} Xoin). Esperando al compañero...`;
    }
    this.broadcastRoom(room);
  }

  private handleBJUnready(room: RoomRecord, seat: SeatIndex): void {
    if (room.game.kind !== 'blackjack' || (seat !== 0 && seat !== 1)) return;
    const g = room.game;
    if (g.phase !== 'betting') return;
    g.seats[seat].betReady = false;
    g.statusText = 'Ajustando apuestas...';
    this.broadcastRoom(room);
  }

  private drawBJCard(g: BlackjackInternal): BJCard {
    if (g.deck.length < 15) {
      g.deck = createBJDeck();
    }
    return g.deck.pop()!;
  }

  private dealBlackjackRound(room: RoomRecord): void {
    if (room.game.kind !== 'blackjack') return;
    const g = room.game;
    if (g.deck.length < 15) {
      g.deck = createBJDeck();
    }
    g.roundId += 1;

    const p0Cards = [this.drawBJCard(g), this.drawBJCard(g)];
    const p1Cards = [this.drawBJCard(g), this.drawBJCard(g)];
    const dealerCards = [this.drawBJCard(g), this.drawBJCard(g)];
    g.dealerCards = dealerCards;

    for (const idx of [0, 1] as const) {
      const cards = idx === 0 ? p0Cards : p1Cards;
      const ev = evaluateBJHand(cards);
      g.seats[idx] = {
        bet: g.seats[idx].bet,
        betReady: true,
        cards,
        stood: ev.isBlackjack,
        doubled: false,
        busted: false,
        isBlackjack: ev.isBlackjack,
        outcome: null,
        returned: 0,
        netDelta: 0,
        nextRoundReady: false,
      };
    }

    const dEval = evaluateBJHand(dealerCards);
    if (dEval.isBlackjack || (g.seats[0].isBlackjack && g.seats[1].isBlackjack)) {
      this.settleBlackjackRound(room);
      return;
    }

    g.phase = 'playing';
    g.turnSeat = !g.seats[0].stood ? 0 : 1;
    g.statusText = `Turno de Jugador ${g.turnSeat + 1}`;
  }

  private handleBJAction(
    room: RoomRecord,
    seat: SeatIndex,
    action: 'hit' | 'stand' | 'double'
  ): void {
    if (room.game.kind !== 'blackjack' || (seat !== 0 && seat !== 1)) return;
    const g = room.game;
    if (g.phase !== 'playing' || g.turnSeat !== seat) return;

    const prevTurnSeat = g.turnSeat;
    const s = g.seats[seat];
    if (action === 'double' && s.cards.length !== 2) return;
    recordManualTurnAction(room.turnTracker, room.game, seat, prevTurnSeat);

    if (action === 'hit') {
      s.cards.push(this.drawBJCard(g));
      const ev = evaluateBJHand(s.cards);
      if (ev.isBust) {
        s.busted = true;
        s.stood = true;
      } else if (ev.total === 21) {
        s.stood = true;
      }
    } else if (action === 'stand') {
      s.stood = true;
    } else if (action === 'double') {
      if (s.cards.length !== 2) return;
      s.bet *= 2;
      s.doubled = true;
      s.cards.push(this.drawBJCard(g));
      const ev = evaluateBJHand(s.cards);
      s.stood = true;
      s.busted = ev.isBust;
    }

    if (s.stood || s.busted) {
      this.advanceBlackjackTurn(room);
    }
    this.broadcastRoom(room);
  }

  private advanceBlackjackTurn(room: RoomRecord): void {
    if (room.game.kind !== 'blackjack') return;
    const g = room.game;
    if (g.turnSeat === 0 && !g.seats[1].stood && !g.seats[1].busted) {
      g.turnSeat = 1;
      g.statusText = 'Turno de Jugador 2';
      return;
    }
    this.settleBlackjackRound(room);
  }

  private settleBlackjackRound(room: RoomRecord): void {
    if (room.game.kind !== 'blackjack') return;
    const g = room.game;
    const bothBust = g.seats[0].busted && g.seats[1].busted;

    if (!bothBust) {
      while (evaluateBJHand(g.dealerCards).total < 17) {
        g.dealerCards.push(this.drawBJCard(g));
      }
    }

    const dEval = evaluateBJHand(g.dealerCards);
    for (const idx of [0, 1] as const) {
      const s = g.seats[idx];
      const pEval = evaluateBJHand(s.cards);
      let returned = 0;
      let outcome = '';

      if (pEval.isBust) {
        outcome = 'Se pasó';
      } else if (s.isBlackjack && !dEval.isBlackjack) {
        outcome = 'Blackjack (3:2)';
        returned = Math.floor(s.bet * 2.5);
      } else if (dEval.isBlackjack && !s.isBlackjack) {
        outcome = 'Banca Blackjack';
      } else if (dEval.isBust) {
        outcome = 'Gana (Banca se pasó)';
        returned = s.bet * 2;
      } else if (pEval.total > dEval.total) {
        outcome = 'Gana a la banca';
        returned = s.bet * 2;
      } else if (pEval.total === dEval.total) {
        outcome = 'Empate';
        returned = s.bet;
      } else {
        outcome = 'Gana la banca';
      }

      s.outcome = outcome;
      s.returned = returned;
      s.netDelta = returned - s.bet;
    }

    g.phase = 'settled';
    g.turnSeat = null;
    g.statusText = `Banca: ${dEval.total} · Ronda finalizada`;
  }

  private handleBJNextRound(room: RoomRecord, seat: SeatIndex): void {
    if (room.game.kind !== 'blackjack' || (seat !== 0 && seat !== 1)) return;
    const g = room.game;
    if (g.phase !== 'settled') return;
    g.seats[seat].nextRoundReady = true;

    if (g.seats[0].nextRoundReady && g.seats[1].nextRoundReady) {
      const prevBet0 = Math.min(250, g.seats[0].doubled ? g.seats[0].bet / 2 : g.seats[0].bet);
      const prevBet1 = Math.min(250, g.seats[1].doubled ? g.seats[1].bet / 2 : g.seats[1].bet);
      g.phase = 'betting';
      g.dealerCards = [];
      g.turnSeat = null;
      resetTurnTracker(room.turnTracker, 2);
      g.seats = [
        { ...emptyBJSeat(), bet: prevBet0 },
        { ...emptyBJSeat(), bet: prevBet1 },
      ];
      g.statusText = 'Elijan sus apuestas para la siguiente ronda';
    } else {
      g.statusText = `Jugador ${seat + 1} listo para la siguiente ronda`;
    }
    this.broadcastRoom(room);
  }

  // ---------------- BRISCA (2 PLAYERS HEAD-TO-HEAD) ----------------

  private dealBriscaMatch(room: RoomRecord, starter: SeatIndex): void {
    this.clearRoomLoops(room);
    const shuffled = createSpanishDeck();
    const h0 = shuffled.slice(0, 3);
    const h1 = shuffled.slice(3, 6);
    const tCard = shuffled[6];
    const stack = shuffled.slice(7);

    room.game = {
      kind: 'brisca',
      phase: 'playing',
      deck: stack,
      trumpCard: tCard,
      trumpSuit: tCard.suit,
      trumpTaken: false,
      hands: [h0, h1],
      played: [null, null],
      trickLeader: starter,
      turnSeat: starter,
      points: [0, 0],
      tricks: [0, 0],
      sweepWinnerSeat: null,
      statusText: `Triunfo: ${SUIT_LABELS[tCard.suit]} · Sale Jugador ${starter + 1}`,
      winnerSeat: null,
      rematchVotes: [false, false],
      startingSeat: starter,
    };
  }

  private handleBriscaSwap(room: RoomRecord, seat: SeatIndex): void {
    if (room.game.kind !== 'brisca' || (seat !== 0 && seat !== 1)) return;
    const g = room.game;
    if (g.phase !== 'playing' || g.turnSeat !== seat || g.played[seat] || g.trumpTaken || !g.trumpCard) {
      return;
    }

    const swapRank = getBriscaSwapRank(g.hands[seat], g.trumpCard, g.trumpSuit, g.trumpTaken);
    if (!swapRank) return;

    const handCardIdx = g.hands[seat].findIndex(
      (c) => c.suit === g.trumpSuit && c.rank === swapRank
    );
    if (handCardIdx < 0) return;

    recordManualTurnAction(room.turnTracker, room.game, seat, g.turnSeat);
    const swappedOut = g.hands[seat][handCardIdx];
    const takenFromTable = g.trumpCard;
    g.hands[seat] = g.hands[seat].map((c, idx) => (idx === handCardIdx ? takenFromTable : c));
    g.trumpCard = swappedOut;
    g.statusText = `Jugador ${seat + 1} cambió el ${swapRank} por el ${getBriscaRankTitle(takenFromTable.rank)} de ${SUIT_LABELS[g.trumpSuit]}`;
    this.broadcastRoom(room);
  }

  private handleBriscaPlay(room: RoomRecord, seat: SeatIndex, cardId: string): void {
    if (room.game.kind !== 'brisca' || (seat !== 0 && seat !== 1)) return;
    const g = room.game;
    if (g.phase !== 'playing' || g.turnSeat !== seat || g.played[seat]) return;

    const cardIdx = g.hands[seat].findIndex((c) => c.id === cardId);
    if (cardIdx < 0) return;

    recordManualTurnAction(room.turnTracker, room.game, seat, g.turnSeat);
    const card = g.hands[seat][cardIdx];
    g.hands[seat] = g.hands[seat].filter((_, idx) => idx !== cardIdx);
    g.played[seat] = card;

    const otherSeat: SeatIndex = seat === 0 ? 1 : 0;
    if (!g.played[otherSeat]) {
      g.turnSeat = otherSeat;
      g.statusText = `Turno de Jugador ${otherSeat + 1}`;
      this.broadcastRoom(room);
      return;
    }

    // Both cards on table -> resolve trick
    g.phase = 'resolving';
    const leaderSeat: 0 | 1 = g.trickLeader === 1 ? 1 : 0;
    const leadCard = g.played[leaderSeat]!;
    const followSeat: 0 | 1 = leaderSeat === 0 ? 1 : 0;
    const followCard = g.played[followSeat]!;

    const outcome = resolveBriscaTrick(leadCard, followCard, g.trumpSuit);
    const winner: 0 | 1 = outcome === 'lead' ? leaderSeat : followSeat;
    const pts = getBriscaPoints(leadCard.rank) + getBriscaPoints(followCard.rank);

    g.statusText =
      pts > 0
        ? `Baza para Jugador ${winner + 1} (+${pts} pts)`
        : `Baza para Jugador ${winner + 1}`;
    this.broadcastRoom(room);

    this.addTimeout(room, () => {
      if (room.game.kind !== 'brisca') return;
      room.game.sweepWinnerSeat = winner;
      this.broadcastRoom(room);

      this.addTimeout(room, () => {
        if (room.game.kind !== 'brisca') return;
        const br = room.game;
        br.sweepWinnerSeat = null;
        br.played = [null, null];
        br.points[winner] += pts;
        br.tricks[winner] += 1;

        const drawOne = (): BriscaCardDTO | null => {
          if (br.deck.length > 0) return br.deck.shift()!;
          if (!br.trumpTaken && br.trumpCard) {
            br.trumpTaken = true;
            return br.trumpCard;
          }
          return null;
        };

        const loser: 0 | 1 = winner === 0 ? 1 : 0;
        const wDraw = drawOne();
        const lDraw = drawOne();
        if (wDraw) br.hands[winner].push(wDraw);
        if (lDraw) br.hands[loser].push(lDraw);

        if (br.hands[0].length === 0 && br.hands[1].length === 0) {
          br.phase = 'finished';
          if (br.points[0] > br.points[1]) {
            br.winnerSeat = 0;
            br.statusText = `Gana Jugador 1 (${br.points[0]} – ${br.points[1]})`;
          } else if (br.points[1] > br.points[0]) {
            br.winnerSeat = 1;
            br.statusText = `Gana Jugador 2 (${br.points[1]} – ${br.points[0]})`;
          } else {
            br.winnerSeat = 'draw';
            br.statusText = 'Empate exacto a 60 puntos';
          }
          this.broadcastRoom(room);
          return;
        }

        br.trickLeader = winner;
        br.turnSeat = winner;
        br.phase = 'playing';
        br.statusText = `Sale Jugador ${winner + 1}`;
        this.broadcastRoom(room);
      }, 250);
    }, 760);
  }

  // ---------------- PING PONG 2D (REAL-TIME 2P) ----------------

  private startPongMatch(room: RoomRecord): void {
    this.clearRoomLoops(room);
    const dir = Math.random() > 0.5 ? 1 : -1;
    const angle = (Math.random() - 0.5) * 0.55;
    room.game = {
      kind: 'pong',
      phase: 'playing',
      paused: false,
      leftY: 0.5,
      rightY: 0.5,
      ballX: 0.5,
      ballY: 0.5,
      ballVX: dir * 0.44 * Math.cos(angle),
      ballVY: 0.44 * Math.sin(angle),
      speedMult: 1,
      leftScore: 0,
      rightScore: 0,
      winner: null,
      pendingSfx: null,
      rematchVotes: [false, false],
      tickCounter: 0,
    };

    const interval = setInterval(() => this.stepPongPhysics(room), 16);
    room.intervals.add(interval);
  }

  private handlePongPaddle(room: RoomRecord, seat: SeatIndex, y: number): void {
    if (room.game.kind !== 'pong') return;
    const g = room.game;
    if (g.phase !== 'playing') return;
    const clamped = Math.max(0.1, Math.min(0.9, Number(y) || 0.5));
    if (seat === 0) g.leftY = clamped;
    else g.rightY = clamped;
  }

  private handlePongPause(room: RoomRecord): void {
    if (room.game.kind !== 'pong') return;
    const g = room.game;
    if (g.phase !== 'playing') return;
    g.paused = !g.paused;
    this.broadcastRoom(room);
  }

  private stepPongPhysics(room: RoomRecord): void {
    if (room.game.kind !== 'pong') return;
    const g = room.game;
    if (g.phase !== 'playing' || g.paused) return;

    const dt = 0.016;
    const paddleH = 0.2;
    const paddleW = 0.018;
    const paddleMargin = 0.035;
    const ballR = 0.014;
    const aspectApprox = 1.45;
    const rY = ballR * aspectApprox;

    g.ballX += g.ballVX * g.speedMult * dt;
    g.ballY += g.ballVY * g.speedMult * dt;

    let importantEvent = false;

    if (g.ballY - rY < 0) {
      g.ballY = rY;
      g.ballVY = Math.abs(g.ballVY);
      g.pendingSfx = 'wall';
      importantEvent = true;
    } else if (g.ballY + rY > 1) {
      g.ballY = 1 - rY;
      g.ballVY = -Math.abs(g.ballVY);
      g.pendingSfx = 'wall';
      importantEvent = true;
    }

    const leftEdge = paddleMargin + paddleW;
    if (
      g.ballVX < 0 &&
      g.ballX - ballR <= leftEdge &&
      g.ballX >= paddleMargin - 0.015 &&
      Math.abs(g.ballY - g.leftY) <= paddleH / 2 + rY
    ) {
      const hitOffset = Math.max(-1, Math.min(1, (g.ballY - g.leftY) / (paddleH / 2)));
      const bounceAngle = hitOffset * (Math.PI / 3.2);
      const mag = Math.hypot(g.ballVX, g.ballVY);
      g.ballVX = Math.abs(mag * Math.cos(bounceAngle));
      g.ballVY = mag * Math.sin(bounceAngle);
      g.speedMult = Math.min(2.1, g.speedMult + 0.045);
      g.ballX = leftEdge + ballR;
      g.pendingSfx = 'hit';
      importantEvent = true;
    }

    const rightEdge = 1 - paddleMargin - paddleW;
    if (
      g.ballVX > 0 &&
      g.ballX + ballR >= rightEdge &&
      g.ballX <= 1 - paddleMargin + 0.015 &&
      Math.abs(g.ballY - g.rightY) <= paddleH / 2 + rY
    ) {
      const hitOffset = Math.max(-1, Math.min(1, (g.ballY - g.rightY) / (paddleH / 2)));
      const bounceAngle = hitOffset * (Math.PI / 3.2);
      const mag = Math.hypot(g.ballVX, g.ballVY);
      g.ballVX = -Math.abs(mag * Math.cos(bounceAngle));
      g.ballVY = mag * Math.sin(bounceAngle);
      g.speedMult = Math.min(2.1, g.speedMult + 0.045);
      g.ballX = rightEdge - ballR;
      g.pendingSfx = 'hit';
      importantEvent = true;
    }

    const resetBall = (serveRight: boolean) => {
      g.ballX = 0.5;
      g.ballY = 0.5;
      g.speedMult = 1;
      const angle = (Math.random() - 0.5) * 0.65;
      const dir = serveRight ? 1 : -1;
      g.ballVX = dir * 0.44 * Math.cos(angle);
      g.ballVY = 0.44 * Math.sin(angle);
    };

    if (g.ballX < -0.02) {
      g.rightScore += 1;
      importantEvent = true;
      if (g.rightScore >= PONG_WIN_SCORE) {
        g.phase = 'finished';
        g.winner = 'right';
        g.pendingSfx = 'win';
        this.clearRoomLoops(room);
      } else {
        g.pendingSfx = 'score_right';
        resetBall(true);
      }
    } else if (g.ballX > 1.02) {
      g.leftScore += 1;
      importantEvent = true;
      if (g.leftScore >= PONG_WIN_SCORE) {
        g.phase = 'finished';
        g.winner = 'left';
        g.pendingSfx = 'win';
        this.clearRoomLoops(room);
      } else {
        g.pendingSfx = 'score_left';
        resetBall(false);
      }
    }

    g.tickCounter += 1;
    if (importantEvent || g.tickCounter % 2 === 0) {
      this.broadcastRoom(room);
    }
  }

  // ---------------- PALABRAS ENCADENADAS (TURN-BASED 2P) ----------------

  private getWordChainTargetPrefix(chain: WordChainEntryDTO[]): { prefix: string; len: number } {
    if (chain.length === 0) return { prefix: '', len: 2 };
    const dict = getServerDictionary();
    const used = new Set(chain.map((c) => c.word));
    const lastWord = chain[chain.length - 1].word;
    const p2 = lastWord.slice(-2);
    const list2 = (dict.byPrefix2.get(p2) || []).filter((w) => !used.has(w) && w.length >= 3);
    if (list2.length > 0) return { prefix: p2, len: 2 };
    return { prefix: lastWord.slice(-1), len: 1 };
  }

  private startWordChainMatch(room: RoomRecord): void {
    this.clearRoomLoops(room);
    const dict = getServerDictionary();
    const pool = dict.words5.length > 0 ? dict.words5 : ['CARTA', 'MUNDO', 'LIBRO', 'PLAZA'];
    const seed = pool[Math.floor(Math.random() * pool.length)] || 'CARTA';

    room.game = {
      kind: 'wordChain',
      phase: 'playing',
      chain: [{ word: seed, bySeat: 'seed', linkLen: 0 }],
      turnSeat: 0,
      timeLeft: WORDCHAIN_TURN_SEC,
      winnerSeat: null,
      endReason: null,
      rematchVotes: [false, false],
    };

    const timer = setInterval(() => {
      if (room.game.kind !== 'wordChain' || room.game.phase !== 'playing') return;
      room.game.timeLeft -= 1;
      if (room.game.timeLeft <= 0) {
        room.game.timeLeft = 0;
        room.game.phase = 'finished';
        room.game.endReason = 'timeout';
        room.game.winnerSeat = room.game.turnSeat === 0 ? 1 : 0;
        this.clearRoomLoops(room);
      }
      this.broadcastRoom(room);
    }, 1000);
    room.intervals.add(timer);
  }

  private handleWordChainSubmit(
    room: RoomRecord,
    ws: WebSocket,
    seat: SeatIndex,
    rawWord: string
  ): void {
    if (room.game.kind !== 'wordChain') return;
    const g = room.game;
    if (g.phase !== 'playing' || g.turnSeat !== seat) return;

    const dict = getServerDictionary();
    const clean = normalizeSpanishWord(rawWord || '', true);

    if (clean.length < 3) {
      this.send(ws, { type: 'wordchain:error', message: 'Mínimo 3 letras' });
      return;
    }
    if (!dict.allSet.has(clean)) {
      this.send(ws, { type: 'wordchain:error', message: `"${clean}" no figura en el diccionario` });
      return;
    }
    const used = new Set(g.chain.map((c) => c.word));
    if (used.has(clean)) {
      this.send(ws, { type: 'wordchain:error', message: `"${clean}" ya fue usada en esta sala` });
      return;
    }

    const reqPrefix = this.getWordChainTargetPrefix(g.chain);
    if (!clean.startsWith(reqPrefix.prefix)) {
      this.send(ws, {
        type: 'wordchain:error',
        message: `Debe empezar por "${reqPrefix.prefix}"`,
      });
      return;
    }

    g.chain.push({
      word: clean,
      bySeat: seat,
      linkLen: reqPrefix.len,
    });
    used.add(clean);

    const p2 = clean.slice(-2);
    const next2 = (dict.byPrefix2.get(p2) || []).some((w) => !used.has(w) && w.length >= 3);
    const p1 = clean.slice(-1);
    const next1 = next2
      ? true
      : (dict.byPrefix1.get(p1) || []).some((w) => !used.has(w) && w.length >= 3);

    if (!next1) {
      g.phase = 'finished';
      g.endReason = 'no_words';
      g.winnerSeat = seat;
      this.clearRoomLoops(room);
      this.broadcastRoom(room);
      return;
    }

    g.turnSeat = seat === 0 ? 1 : 0;
    g.timeLeft = WORDCHAIN_TURN_SEC;
    this.broadcastRoom(room);
  }

  private pruneExpiredRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = room.seats.some((s) => Boolean(s?.ws));
      if (now - room.lastActivityAt > ROOM_IDLE_TTL_MS || (!anyConnected && now - room.lastActivityAt > 60_000)) {
        this.clearRoomLoops(room);
        for (const s of room.seats) {
          if (s?.disconnectTimer) clearTimeout(s.disconnectTimer);
        }
        this.rooms.delete(code);
      }
    }
  }
}
