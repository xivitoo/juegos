import type { WebSocket } from 'ws';
import { getServerDictionary } from './dictionary.ts';
import {
  PARCHIS_COLOR_LABELS,
  createInitialParchisPlayers,
  getMovablePieceIds,
  simulateParchisMove,
} from './parchisLogic.ts';
import {
  createEmptyScrabbleBoard,
  evaluateScrabbleMove,
  shuffleScrabbleBag,
} from './scrabbleLogic.ts';
import type {
  BattleshipPublicState,
  BattleshipShipDTO,
  ClientToServerMessage,
  Connect4PublicState,
  OnlineGameId,
  ParchisPlayerDTO,
  ParchisPublicState,
  RoomGameSnapshot,
  ScrabblePlacedTileDTO,
  ScrabblePublicState,
  ScrabbleTileDTO,
  SeatIndex,
  ServerToClientMessage,
  TicTacToePublicState,
  VirusPublicState,
} from './types.ts';
import {
  type VirusEngineState,
  applyVirusAction,
  createVirusDeck,
} from './virusLogic.ts';

export interface NewSeatRecord {
  clientId: string;
  ws: WebSocket | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

export interface TicTacToeInternal {
  kind: 'tictactoe';
  phase: 'waiting' | 'playing' | 'finished';
  board: (0 | 1 | null)[];
  turnSeat: SeatIndex;
  startingSeat: SeatIndex;
  winnerSeat: SeatIndex | 'draw' | null;
  winLine: number[] | null;
  scores: [number, number];
  rematchVotes: [boolean, boolean];
}

export interface Connect4Internal {
  kind: 'connect4';
  phase: 'waiting' | 'playing' | 'finished';
  board: (0 | 1 | null)[][];
  turnSeat: SeatIndex;
  startingSeat: SeatIndex;
  lastMove: { row: number; col: number } | null;
  winnerSeat: SeatIndex | 'draw' | null;
  winCells: [number, number][] | null;
  scores: [number, number];
  rematchVotes: [boolean, boolean];
}

export interface BattleshipInternal {
  kind: 'battleship';
  phase: 'waiting' | 'setup' | 'playing' | 'finished';
  ships: [BattleshipShipDTO[], BattleshipShipDTO[]];
  ready: [boolean, boolean];
  shotsBy: [Record<string, 'miss' | 'hit'>, Record<string, 'miss' | 'hit'>];
  turnSeat: SeatIndex;
  startingSeat: SeatIndex;
  winnerSeat: SeatIndex | null;
  statusText: string;
  rematchVotes: [boolean, boolean];
}

export interface ScrabbleInternal {
  kind: 'scrabble';
  phase: 'waiting' | 'playing' | 'finished';
  board: (ScrabblePlacedTileDTO | null)[][];
  racks: [ScrabbleTileDTO[], ScrabbleTileDTO[]];
  bag: ScrabbleTileDTO[];
  scores: [number, number];
  turnSeat: SeatIndex;
  startingSeat: SeatIndex;
  consecutivePasses: number;
  lastWordSummary: string | null;
  winnerSeat: SeatIndex | 'draw' | null;
  rematchVotes: [boolean, boolean];
}

export interface VirusInternal extends VirusEngineState {
  kind: 'virus';
  phase: 'waiting' | 'playing' | 'finished';
  connected: [boolean, boolean, boolean, boolean];
  turnSeat: SeatIndex;
  startingSeat: SeatIndex;
  winnerSeat: SeatIndex | null;
  lastActionText: string;
  rematchVotes: [boolean, boolean, boolean, boolean];
}

export interface ParchisInternal {
  kind: 'parchis';
  phase: 'waiting' | 'rolling' | 'moving' | 'finished';
  players: ParchisPlayerDTO[];
  turnSeat: SeatIndex;
  dice: number | null;
  effectiveSteps: number;
  bonusSteps: number;
  consecutiveSixes: number;
  lastMovedPieceId: number | null;
  movablePieceIds: number[];
  winnerSeat: SeatIndex | null;
  lastEventText: string;
  rematchVotes: [boolean, boolean, boolean, boolean];
}

export type NewInternalGame =
  | TicTacToeInternal
  | Connect4Internal
  | BattleshipInternal
  | ScrabbleInternal
  | VirusInternal
  | ParchisInternal;

export function isNewOnlineGameId(gameId: OnlineGameId): boolean {
  return (
    gameId === 'tictactoe' ||
    gameId === 'connect4' ||
    gameId === 'battleship' ||
    gameId === 'scrabble' ||
    gameId === 'virus' ||
    gameId === 'parchis'
  );
}

export function createInitialNewGame(gameId: OnlineGameId): NewInternalGame | null {
  switch (gameId) {
    case 'tictactoe':
      return {
        kind: 'tictactoe',
        phase: 'waiting',
        board: Array<0 | 1 | null>(9).fill(null),
        turnSeat: 0,
        startingSeat: 0,
        winnerSeat: null,
        winLine: null,
        scores: [0, 0],
        rematchVotes: [false, false],
      };
    case 'connect4':
      return {
        kind: 'connect4',
        phase: 'waiting',
        board: Array.from({ length: 6 }, () => Array<0 | 1 | null>(7).fill(null)),
        turnSeat: 0,
        startingSeat: 0,
        lastMove: null,
        winnerSeat: null,
        winCells: null,
        scores: [0, 0],
        rematchVotes: [false, false],
      };
    case 'battleship':
      return {
        kind: 'battleship',
        phase: 'waiting',
        ships: [[], []],
        ready: [false, false],
        shotsBy: [{}, {}],
        turnSeat: 0,
        startingSeat: 0,
        winnerSeat: null,
        statusText: 'Esperando al segundo jugador...',
        rematchVotes: [false, false],
      };
    case 'scrabble':
      return {
        kind: 'scrabble',
        phase: 'waiting',
        board: createEmptyScrabbleBoard(),
        racks: [[], []],
        bag: [],
        scores: [0, 0],
        turnSeat: 0,
        startingSeat: 0,
        consecutivePasses: 0,
        lastWordSummary: null,
        winnerSeat: null,
        rematchVotes: [false, false],
      };
    case 'virus':
      return {
        kind: 'virus',
        phase: 'waiting',
        hands: [[], [], [], []],
        bodies: [[], [], [], []],
        active: [true, false, false, false],
        connected: [true, false, false, false],
        deck: [],
        discard: [],
        slotSeq: 0,
        turnSeat: 0,
        startingSeat: 0,
        winnerSeat: null,
        lastActionText: 'Esperando jugadores (2 a 4)...',
        rematchVotes: [false, false, false, false],
      };
    case 'parchis':
      return {
        kind: 'parchis',
        phase: 'waiting',
        players: createInitialParchisPlayers([0]),
        turnSeat: 0,
        dice: null,
        effectiveSteps: 0,
        bonusSteps: 0,
        consecutiveSixes: 0,
        lastMovedPieceId: null,
        movablePieceIds: [],
        winnerSeat: null,
        lastEventText: 'Esperando jugadores (2 a 4)...',
        rematchVotes: [false, false, false, false],
      };
    default:
      return null;
  }
}

export function startNewGameMatch(
  game: NewInternalGame,
  seats: (NewSeatRecord | null)[],
  starterSeat: SeatIndex = 0
): void {
  if (game.kind === 'tictactoe') {
    game.phase = 'playing';
    game.board = Array<0 | 1 | null>(9).fill(null);
    game.turnSeat = starterSeat;
    game.startingSeat = starterSeat;
    game.winnerSeat = null;
    game.winLine = null;
    game.rematchVotes = [false, false];
    return;
  }
  if (game.kind === 'connect4') {
    game.phase = 'playing';
    game.board = Array.from({ length: 6 }, () => Array<0 | 1 | null>(7).fill(null));
    game.turnSeat = starterSeat;
    game.startingSeat = starterSeat;
    game.lastMove = null;
    game.winnerSeat = null;
    game.winCells = null;
    game.rematchVotes = [false, false];
    return;
  }
  if (game.kind === 'battleship') {
    game.phase = 'setup';
    game.ships = [[], []];
    game.ready = [false, false];
    game.shotsBy = [{}, {}];
    game.turnSeat = starterSeat;
    game.startingSeat = starterSeat;
    game.winnerSeat = null;
    game.statusText = 'Coloquen su flota de 5 barcos para comenzar';
    game.rematchVotes = [false, false];
    return;
  }
  if (game.kind === 'scrabble') {
    const bag = shuffleScrabbleBag();
    const r0 = bag.splice(0, 7);
    const r1 = bag.splice(0, 7);
    game.phase = 'playing';
    game.board = createEmptyScrabbleBoard();
    game.racks = [r0, r1];
    game.bag = bag;
    game.scores = [0, 0];
    game.turnSeat = starterSeat;
    game.startingSeat = starterSeat;
    game.consecutivePasses = 0;
    game.lastWordSummary = null;
    game.winnerSeat = null;
    game.rematchVotes = [false, false];
    return;
  }
  if (game.kind === 'virus') {
    const activeSeats: SeatIndex[] = [];
    for (const idx of [0, 1, 2, 3] as const) {
      if (seats[idx]) activeSeats.push(idx);
    }
    if (activeSeats.length < 2) return;
    const deck = createVirusDeck();
    game.hands = [[], [], [], []];
    game.bodies = [[], [], [], []];
    game.active = [false, false, false, false];
    game.connected = [false, false, false, false];
    for (const idx of activeSeats) {
      game.active[idx] = true;
      game.connected[idx] = Boolean(seats[idx]?.ws);
      game.hands[idx] = deck.splice(0, 3);
    }
    game.phase = 'playing';
    game.deck = deck;
    game.discard = [];
    game.slotSeq = 0;
    const firstTurn = activeSeats.includes(starterSeat) ? starterSeat : activeSeats[0];
    game.turnSeat = firstTurn;
    game.startingSeat = firstTurn;
    game.winnerSeat = null;
    game.lastActionText = `Empieza Jugador ${firstTurn + 1}`;
    game.rematchVotes = [false, false, false, false];
    return;
  }
  if (game.kind === 'parchis') {
    const activeSeats: SeatIndex[] = [];
    for (const idx of [0, 1, 2, 3] as const) {
      if (seats[idx]) activeSeats.push(idx);
    }
    if (activeSeats.length < 2) return;
    game.phase = 'rolling';
    game.players = createInitialParchisPlayers(activeSeats);
    for (const pl of game.players) {
      if (pl.active) pl.connected = Boolean(seats[pl.seat]?.ws);
    }
    game.turnSeat = activeSeats[0];
    game.dice = null;
    game.effectiveSteps = 0;
    game.bonusSteps = 0;
    game.consecutiveSixes = 0;
    game.lastMovedPieceId = null;
    game.movablePieceIds = [];
    game.winnerSeat = null;
    game.lastEventText = `Comienza la partida · Turno de ${PARCHIS_COLOR_LABELS[game.players[game.turnSeat].color]}`;
    game.rematchVotes = [false, false, false, false];
  }
}

export function buildNewGameSnapshot(game: NewInternalGame, seat: SeatIndex): RoomGameSnapshot {
  const oppSeat: SeatIndex = seat === 0 ? 1 : 0;

  const s2: 0 | 1 = seat === 0 ? 0 : 1;

  if (game.kind === 'tictactoe') {
    const state: TicTacToePublicState = {
      phase: game.phase,
      board: game.board,
      turnSeat: game.turnSeat,
      winnerSeat: game.winnerSeat,
      winLine: game.winLine,
      scores: game.scores,
      rematchVotes: (game.rematchVotes[0] ? 1 : 0) + (game.rematchVotes[1] ? 1 : 0),
      myRematchVoted: game.rematchVotes[s2],
    };
    return { gameId: 'tictactoe', state };
  }

  if (game.kind === 'connect4') {
    const state: Connect4PublicState = {
      phase: game.phase,
      board: game.board,
      turnSeat: game.turnSeat,
      lastMove: game.lastMove,
      winnerSeat: game.winnerSeat,
      winCells: game.winCells,
      scores: game.scores,
      rematchVotes: (game.rematchVotes[0] ? 1 : 0) + (game.rematchVotes[1] ? 1 : 0),
      myRematchVoted: game.rematchVotes[s2],
    };
    return { gameId: 'connect4', state };
  }

  if (game.kind === 'battleship') {
    const myIdx: 0 | 1 = seat === 0 ? 0 : 1;
    const oppIdx: 0 | 1 = myIdx === 0 ? 1 : 0;
    const myShotsRaw = game.shotsBy[myIdx];
    const myShots: BattleshipPublicState['myShots'] = {};
    for (const [k, v] of Object.entries(myShotsRaw)) {
      myShots[k] = v;
    }
    const opponentSunkShips: BattleshipShipDTO[] = [];
    for (const ship of game.ships[oppIdx]) {
      if (ship.sunk) {
        opponentSunkShips.push(ship);
        for (const [r, c] of ship.cells) {
          myShots[`${r},${c}`] = 'sunk';
        }
      }
    }

    const state: BattleshipPublicState = {
      phase: game.phase,
      myShips: game.ships[myIdx],
      myReady: game.ready[myIdx],
      opponentReady: game.ready[oppIdx],
      incomingShots: game.shotsBy[oppIdx],
      myShots,
      opponentSunkShips,
      turnSeat: game.turnSeat,
      winnerSeat: game.winnerSeat,
      statusText: game.statusText,
      rematchVotes: (game.rematchVotes[0] ? 1 : 0) + (game.rematchVotes[1] ? 1 : 0),
      myRematchVoted: game.rematchVotes[myIdx],
    };
    return { gameId: 'battleship', state };
  }

  if (game.kind === 'scrabble') {
    const myIdx: 0 | 1 = seat === 0 ? 0 : 1;
    const oppIdx: 0 | 1 = myIdx === 0 ? 1 : 0;
    const state: ScrabblePublicState = {
      phase: game.phase,
      board: game.board,
      myRack: game.racks[myIdx],
      opponentRackCount: game.racks[oppIdx].length,
      bagCount: game.bag.length,
      scores: game.scores,
      turnSeat: game.turnSeat,
      consecutivePasses: game.consecutivePasses,
      lastWordSummary: game.lastWordSummary,
      winnerSeat: game.winnerSeat,
      rematchVotes: (game.rematchVotes[0] ? 1 : 0) + (game.rematchVotes[1] ? 1 : 0),
      myRematchVoted: game.rematchVotes[myIdx],
    };
    return { gameId: 'scrabble', state };
  }

  if (game.kind === 'virus') {
    const state: VirusPublicState = {
      phase: game.phase,
      myHand: game.hands[seat],
      players: ([0, 1, 2, 3] as SeatIndex[]).map((idx) => ({
        seat: idx,
        active: game.active[idx],
        connected: game.connected[idx],
        handCount: game.hands[idx].length,
        body: game.bodies[idx],
      })),
      deckCount: game.deck.length,
      discardTop: game.discard.length > 0 ? game.discard[game.discard.length - 1] : null,
      turnSeat: game.turnSeat,
      winnerSeat: game.winnerSeat,
      lastActionText: game.lastActionText,
      rematchVotes: game.rematchVotes.filter(Boolean).length,
      myRematchVoted: game.rematchVotes[seat] ?? false,
    };
    return { gameId: 'virus', state };
  }

  // Parchis
  const state: ParchisPublicState = {
    phase: game.phase,
    players: game.players,
    turnSeat: game.turnSeat,
    dice: game.dice,
    effectiveSteps: game.effectiveSteps,
    bonusSteps: game.bonusSteps,
    consecutiveSixes: game.consecutiveSixes,
    movablePieceIds: game.movablePieceIds,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.filter(Boolean).length,
    myRematchVoted: game.rematchVotes[seat] ?? false,
  };
  void oppSeat;
  return { gameId: 'parchis', state };
}

const TTT_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkC4Winner(board: (0 | 1 | null)[][]): { winner: 0 | 1; cells: [number, number][] } | null {
  const rows = 6;
  const cols = 7;
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = board[r][c];
      if (p === null) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || board[nr][nc] !== p) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) return { winner: p, cells: line };
      }
    }
  }
  return null;
}

const REQUIRED_BATTLESHIP_SPECS: { id: string; name: string; size: number }[] = [
  { id: 'carrier', name: 'Portaaviones', size: 5 },
  { id: 'battleship', name: 'Acorazado', size: 4 },
  { id: 'cruiser', name: 'Crucero', size: 3 },
  { id: 'submarine', name: 'Submarino', size: 3 },
  { id: 'destroyer', name: 'Destructor', size: 2 },
];

function validateBattleshipFleet(
  rawShips: { id: string; name: string; size: number; cells: [number, number][] }[]
): BattleshipShipDTO[] | null {
  if (!Array.isArray(rawShips) || rawShips.length !== REQUIRED_BATTLESHIP_SPECS.length) return null;
  const occupied = new Set<string>();
  const validated: BattleshipShipDTO[] = [];

  for (const spec of REQUIRED_BATTLESHIP_SPECS) {
    const found = rawShips.find((s) => s.id === spec.id);
    if (!found || !Array.isArray(found.cells) || found.cells.length !== spec.size) return null;

    const cleanCells: [number, number][] = [];
    for (const pair of found.cells) {
      if (!Array.isArray(pair) || pair.length !== 2) return null;
      const r = Math.floor(pair[0]);
      const c = Math.floor(pair[1]);
      if (r < 0 || r >= 10 || c < 0 || c >= 10) return null;
      const key = `${r},${c}`;
      if (occupied.has(key)) return null;
      occupied.add(key);
      cleanCells.push([r, c]);
    }

    // Must be straight horizontal or vertical contiguous line
    const sameRow = cleanCells.every(([r]) => r === cleanCells[0][0]);
    const sameCol = cleanCells.every(([, c]) => c === cleanCells[0][1]);
    if (!sameRow && !sameCol) return null;
    if (sameRow) {
      const cols = cleanCells.map(([, c]) => c).sort((a, b) => a - b);
      for (let i = 1; i < cols.length; i++) {
        if (cols[i] !== cols[i - 1] + 1) return null;
      }
    } else {
      const rows = cleanCells.map(([r]) => r).sort((a, b) => a - b);
      for (let i = 1; i < rows.length; i++) {
        if (rows[i] !== rows[i - 1] + 1) return null;
      }
    }

    validated.push({
      id: spec.id,
      name: spec.name,
      size: spec.size,
      cells: cleanCells,
      sunk: false,
    });
  }

  return validated;
}

export function advanceParchisTurn(game: ParchisInternal): void {
  const active = game.players.filter((p) => p.active && p.finishedCount < 4);
  if (active.length === 0) return;
  for (let offset = 1; offset <= 4; offset++) {
    const nextSeat = ((game.turnSeat + offset) % 4) as SeatIndex;
    const candidate = game.players[nextSeat];
    if (candidate && candidate.active && candidate.finishedCount < 4) {
      game.turnSeat = nextSeat;
      break;
    }
  }
  game.phase = 'rolling';
  game.dice = null;
  game.effectiveSteps = 0;
  game.bonusSteps = 0;
  game.consecutiveSixes = 0;
  game.lastMovedPieceId = null;
  game.movablePieceIds = [];
}

export function handleNewGameRematch(
  game: NewInternalGame,
  seats: (NewSeatRecord | null)[],
  seat: SeatIndex
): boolean {
  if (game.kind === 'parchis' || game.kind === 'virus') {
    if (game.phase !== 'finished') return false;
    game.rematchVotes[seat] = true;
    const connectedActive = ([0, 1, 2, 3] as SeatIndex[]).filter((idx) => Boolean(seats[idx]?.ws));
    if (connectedActive.length >= 2 && connectedActive.every((idx) => game.rematchVotes[idx])) {
      startNewGameMatch(game, seats, connectedActive[0]);
    }
    return true;
  }

  if (game.phase !== 'finished') return false;
  if ((seat !== 0 && seat !== 1) || !seats[0] || !seats[1]) return false;
  game.rematchVotes[seat] = true;
  if (game.rematchVotes[0] && game.rematchVotes[1]) {
    const nextStarter: SeatIndex = game.startingSeat === 0 ? 1 : 0;
    startNewGameMatch(game, seats, nextStarter);
  }
  return true;
}

export function handleVirusPlayerDrop(game: VirusInternal, droppedSeat: SeatIndex): boolean {
  if (!game.active[droppedSeat]) return false;

  if (game.phase === 'waiting') {
    game.active[droppedSeat] = false;
    game.connected[droppedSeat] = false;
    return true;
  }

  if (game.phase === 'finished') {
    game.connected[droppedSeat] = false;
    return true;
  }

  game.active[droppedSeat] = false;
  game.connected[droppedSeat] = false;
  // Move dropped player's cards back to discard pile
  game.discard.push(...game.hands[droppedSeat]);
  game.hands[droppedSeat] = [];
  for (const slot of game.bodies[droppedSeat]) {
    game.discard.push(slot.organ, ...slot.modifiers);
  }
  game.bodies[droppedSeat] = [];

  const remaining = ([0, 1, 2, 3] as SeatIndex[]).filter((idx) => game.active[idx]);
  if (remaining.length <= 1) {
    game.phase = 'finished';
    game.winnerSeat = remaining[0] ?? null;
    game.lastActionText = `Jugador ${droppedSeat + 1} abandonó · Victoria para ${
      remaining[0] !== undefined ? `Jugador ${remaining[0] + 1}` : 'el jugador restante'
    }`;
    return true;
  }

  game.lastActionText = `Jugador ${droppedSeat + 1} salió de la partida`;
  if (game.turnSeat === droppedSeat) {
    for (let offset = 1; offset <= 4; offset++) {
      const cand = ((droppedSeat + offset) % 4) as SeatIndex;
      if (game.active[cand]) {
        game.turnSeat = cand;
        break;
      }
    }
  }
  return true;
}

export function handleParchisPlayerDrop(game: ParchisInternal, droppedSeat: SeatIndex): boolean {
  const pl = game.players[droppedSeat];
  if (!pl || !pl.active) return false;

  if (game.phase === 'waiting') {
    pl.active = false;
    pl.connected = false;
    return true;
  }

  if (game.phase === 'finished') {
    pl.connected = false;
    return true;
  }

  pl.active = false;
  pl.connected = false;
  const remaining = game.players.filter((p) => p.active);
  if (remaining.length <= 1) {
    game.phase = 'finished';
    game.winnerSeat = remaining[0]?.seat ?? null;
    game.movablePieceIds = [];
    game.lastEventText = `${PARCHIS_COLOR_LABELS[pl.color]} abandonó · Victoria para ${
      remaining[0] ? PARCHIS_COLOR_LABELS[remaining[0].color] : 'el jugador restante'
    }`;
    return true;
  }

  game.lastEventText = `${PARCHIS_COLOR_LABELS[pl.color]} salió de la partida`;
  if (game.turnSeat === droppedSeat) {
    advanceParchisTurn(game);
  }
  return true;
}

export function handleNewGameMessage(
  game: NewInternalGame,
  seats: (NewSeatRecord | null)[],
  seat: SeatIndex,
  msg: ClientToServerMessage,
  sendToSocket: (msg: ServerToClientMessage) => void
): boolean {
  if (msg.type === 'ttt:move' && game.kind === 'tictactoe') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return false;
    const cell = Math.floor(msg.cell);
    if (cell < 0 || cell > 8 || game.board[cell] !== null) return false;
    const sym: 0 | 1 = seat === 0 ? 0 : 1;
    game.board[cell] = sym;

    for (const line of TTT_LINES) {
      const [a, b, c] = line;
      if (game.board[a] !== null && game.board[a] === game.board[b] && game.board[a] === game.board[c]) {
        game.phase = 'finished';
        game.winnerSeat = seat;
        game.winLine = line;
        game.scores[sym] += 1;
        return true;
      }
    }

    if (game.board.every((v) => v !== null)) {
      game.phase = 'finished';
      game.winnerSeat = 'draw';
      game.winLine = null;
      return true;
    }

    game.turnSeat = seat === 0 ? 1 : 0;
    return true;
  }

  if (msg.type === 'c4:drop' && game.kind === 'connect4') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return false;
    const col = Math.floor(msg.col);
    if (col < 0 || col > 6) return false;

    let targetRow = -1;
    for (let r = 5; r >= 0; r--) {
      if (game.board[r][col] === null) {
        targetRow = r;
        break;
      }
    }
    if (targetRow < 0) return false;

    const sym: 0 | 1 = seat === 0 ? 0 : 1;
    game.board[targetRow][col] = sym;
    game.lastMove = { row: targetRow, col };

    const win = checkC4Winner(game.board);
    if (win) {
      game.phase = 'finished';
      game.winnerSeat = seat;
      game.winCells = win.cells;
      game.scores[sym] += 1;
      return true;
    }

    if (game.board[0].every((v) => v !== null)) {
      game.phase = 'finished';
      game.winnerSeat = 'draw';
      return true;
    }

    game.turnSeat = seat === 0 ? 1 : 0;
    return true;
  }

  if (msg.type === 'bs:place' && game.kind === 'battleship') {
    if (game.phase !== 'setup' || seat > 1) return false;
    const myIdx: 0 | 1 = seat === 0 ? 0 : 1;
    if (game.ready[myIdx]) return false;

    const validFleet = validateBattleshipFleet(msg.ships);
    if (!validFleet) {
      sendToSocket({ type: 'game:error', message: 'Colocación de barcos inválida.' });
      return false;
    }
    game.ships[myIdx] = validFleet;
    game.ready[myIdx] = true;

    if (game.ready[0] && game.ready[1]) {
      game.phase = 'playing';
      game.turnSeat = game.startingSeat;
      game.statusText = `¡Batalla iniciada! Dispara Jugador ${game.turnSeat + 1}`;
    } else {
      game.statusText = `Jugador ${myIdx + 1} listo. Esperando flota rival...`;
    }
    return true;
  }

  if (msg.type === 'bs:fire' && game.kind === 'battleship') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || seat > 1) return false;
    const row = Math.floor(msg.row);
    const col = Math.floor(msg.col);
    if (row < 0 || row >= 10 || col < 0 || col >= 10) return false;

    const myIdx: 0 | 1 = seat === 0 ? 0 : 1;
    const oppIdx: 0 | 1 = myIdx === 0 ? 1 : 0;
    const key = `${row},${col}`;
    if (game.shotsBy[myIdx][key]) return false;

    const hitShip = game.ships[oppIdx].find((s) =>
      s.cells.some(([r, c]) => r === row && c === col)
    );

    if (!hitShip) {
      game.shotsBy[myIdx][key] = 'miss';
      game.turnSeat = oppIdx;
      game.statusText = `Agua · Turno de Jugador ${oppIdx + 1}`;
      return true;
    }

    game.shotsBy[myIdx][key] = 'hit';
    const isNowSunk = hitShip.cells.every(([r, c]) => game.shotsBy[myIdx][`${r},${c}`] === 'hit');
    if (isNowSunk) {
      hitShip.sunk = true;
      const allSunk = game.ships[oppIdx].every((s) => s.sunk);
      if (allSunk) {
        game.phase = 'finished';
        game.winnerSeat = seat;
        game.statusText = `¡Flota hundida! Victoria de Jugador ${myIdx + 1}`;
        return true;
      }
      game.statusText = `¡${hitShip.name} hundido! Repite turno J${myIdx + 1}`;
    } else {
      game.statusText = `¡Tocado! Repite turno J${myIdx + 1}`;
    }
    return true;
  }

  if (game.kind === 'scrabble') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || seat > 1) return false;
    const myIdx: 0 | 1 = seat === 0 ? 0 : 1;
    const oppIdx: 0 | 1 = myIdx === 0 ? 1 : 0;

    if (msg.type === 'scrabble:play') {
      const dict = getServerDictionary();
      const ev = evaluateScrabbleMove(
        game.board,
        game.racks[myIdx],
        msg.placements,
        seat,
        dict.allSet
      );
      if (!ev.valid) {
        sendToSocket({ type: 'game:error', message: ev.error || 'Jugada inválida.' });
        return false;
      }

      const usedIds = new Set(ev.placed.map((p) => p.tile.id));
      for (const p of ev.placed) {
        game.board[p.row][p.col] = {
          row: p.row,
          col: p.col,
          tile: p.tile,
          bySeat: seat,
        };
      }
      game.racks[myIdx] = game.racks[myIdx].filter((t) => !usedIds.has(t.id));
      const drawCount = Math.min(7 - game.racks[myIdx].length, game.bag.length);
      if (drawCount > 0) {
        game.racks[myIdx].push(...game.bag.splice(0, drawCount));
      }

      game.scores[myIdx] += ev.score;
      game.consecutivePasses = 0;
      const wordsStr = ev.words.map((w) => w.word).join(' + ');
      game.lastWordSummary = `J${myIdx + 1}: ${wordsStr} (+${ev.score} pts)`;

      if (game.racks[myIdx].length === 0 && game.bag.length === 0) {
        const oppRem = game.racks[oppIdx].reduce((acc, t) => acc + t.points, 0);
        game.scores[myIdx] += oppRem;
        game.scores[oppIdx] = Math.max(0, game.scores[oppIdx] - oppRem);
        game.phase = 'finished';
        game.winnerSeat =
          game.scores[0] > game.scores[1] ? 0 : game.scores[1] > game.scores[0] ? 1 : 'draw';
        return true;
      }

      game.turnSeat = oppIdx;
      return true;
    }

    if (msg.type === 'scrabble:swap') {
      if (game.bag.length === 0) {
        sendToSocket({ type: 'game:error', message: 'La bolsa está vacía, no puedes cambiar fichas.' });
        return false;
      }
      const idSet = new Set(msg.tileIds);
      const toSwap = game.racks[myIdx].filter((t) => idSet.has(t.id));
      if (toSwap.length === 0 || toSwap.length > game.bag.length) {
        sendToSocket({
          type: 'game:error',
          message: `Selecciona entre 1 y ${Math.min(7, game.bag.length)} fichas.`,
        });
        return false;
      }
      game.racks[myIdx] = game.racks[myIdx].filter((t) => !idSet.has(t.id));
      const drawn = game.bag.splice(0, toSwap.length);
      game.racks[myIdx].push(...drawn);
      game.bag.push(...toSwap);
      // Reshuffle bag
      for (let i = game.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = game.bag[i];
        game.bag[i] = game.bag[j];
        game.bag[j] = tmp;
      }
      game.consecutivePasses += 1;
      game.lastWordSummary = `J${myIdx + 1} cambió ${toSwap.length} ${toSwap.length === 1 ? 'ficha' : 'fichas'}`;
      game.turnSeat = oppIdx;
      return true;
    }

    if (msg.type === 'scrabble:pass') {
      game.consecutivePasses += 1;
      game.lastWordSummary = `J${myIdx + 1} pasó turno`;
      if (game.consecutivePasses >= 4) {
        const p0 = game.racks[0].reduce((acc, t) => acc + t.points, 0);
        const p1 = game.racks[1].reduce((acc, t) => acc + t.points, 0);
        game.scores[0] = Math.max(0, game.scores[0] - p0);
        game.scores[1] = Math.max(0, game.scores[1] - p1);
        game.phase = 'finished';
        game.winnerSeat =
          game.scores[0] > game.scores[1] ? 0 : game.scores[1] > game.scores[0] ? 1 : 'draw';
        return true;
      }
      game.turnSeat = oppIdx;
      return true;
    }
  }

  if (msg.type === 'virus:action' && game.kind === 'virus') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return false;
    const res = applyVirusAction(game, seat, msg.payload);
    if (!res.ok) {
      sendToSocket({ type: 'game:error', message: res.error || 'Jugada inválida.' });
      return false;
    }
    game.lastActionText = res.actionText;
    if (res.winnerSeat !== null) {
      game.phase = 'finished';
      game.winnerSeat = res.winnerSeat;
      return true;
    }
    for (let offset = 1; offset <= 4; offset++) {
      const nextSeat = ((seat + offset) % 4) as SeatIndex;
      if (game.active[nextSeat]) {
        game.turnSeat = nextSeat;
        break;
      }
    }
    return true;
  }

  if (game.kind === 'parchis') {
    if (game.turnSeat !== seat) return false;
    const currentPlayer = game.players[seat];
    if (!currentPlayer || !currentPlayer.active) return false;
    const colorName = PARCHIS_COLOR_LABELS[currentPlayer.color];

    if (msg.type === 'parchis:roll') {
      if (game.phase !== 'rolling') return false;
      const roll = Math.floor(Math.random() * 6) + 1;
      game.dice = roll;

      if (roll === 6) {
        game.consecutiveSixes += 1;
      } else {
        game.consecutiveSixes = 0;
      }

      // Three consecutive 6s penalty
      if (game.consecutiveSixes >= 3) {
        if (game.lastMovedPieceId !== null) {
          const penalized = currentPlayer.pieces.find((pc) => pc.id === game.lastMovedPieceId);
          if (penalized && penalized.pos >= 0 && penalized.pos < 100) {
            penalized.pos = -1;
          }
        }
        game.lastEventText = `${colorName} sacó tres 6 seguidos: ficha a casa y pierde turno`;
        advanceParchisTurn(game);
        return true;
      }

      const { movableIds, effectiveSteps } = getMovablePieceIds(game.players, seat, roll, 0);
      game.effectiveSteps = effectiveSteps;
      game.movablePieceIds = movableIds;

      if (movableIds.length === 0) {
        if (roll === 6) {
          game.phase = 'rolling';
          game.lastEventText = `${colorName} sacó un 6 sin movimientos · Vuelve a tirar`;
        } else {
          game.lastEventText = `${colorName} sacó un ${roll} sin movimientos`;
          advanceParchisTurn(game);
        }
        return true;
      }

      game.phase = 'moving';
      game.lastEventText =
        effectiveSteps === 7
          ? `${colorName} sacó 6 (todas fuera → avanza 7)`
          : `${colorName} sacó un ${roll}`;
      return true;
    }

    if (msg.type === 'parchis:move') {
      if (game.phase !== 'moving') return false;
      if (!game.movablePieceIds.includes(msg.pieceId)) return false;

      const steps = game.bonusSteps > 0 ? game.bonusSteps : game.effectiveSteps;
      const sim = simulateParchisMove(game.players, seat, msg.pieceId, steps);
      if (!sim.valid) return false;

      const piece = currentPlayer.pieces.find((pc) => pc.id === msg.pieceId)!;
      piece.pos = sim.targetPos;
      game.lastMovedPieceId = piece.id;

      let eventDesc = '';
      let nextBonus = 0;

      if (sim.capture) {
        const victimPlayer = game.players[sim.capture.seat];
        const victimPiece = victimPlayer?.pieces.find((pc) => pc.id === sim.capture!.pieceId);
        if (victimPiece) victimPiece.pos = -1;
        nextBonus = 20;
        eventDesc = `${colorName} comió una ficha ${PARCHIS_COLOR_LABELS[victimPlayer.color]} (+20)`;
      } else if (sim.reachedGoal) {
        currentPlayer.finishedCount = currentPlayer.pieces.filter((pc) => pc.pos === 107).length;
        if (currentPlayer.finishedCount >= 4) {
          game.phase = 'finished';
          game.winnerSeat = seat;
          game.movablePieceIds = [];
          game.bonusSteps = 0;
          game.lastEventText = `¡${colorName} ha metido las 4 fichas y gana el Parchís!`;
          return true;
        }
        nextBonus = 10;
        eventDesc = `${colorName} metió una ficha en la meta (+10)`;
      } else {
        eventDesc = `${colorName} movió ${steps === 5 && piece.pos < 68 && sim.targetPos === piece.pos ? 'su ficha' : `${steps} casillas`}`;
      }

      // Apply bonus steps (+20 / +10) if a legal piece can move those steps
      if (nextBonus > 0) {
        const bonusEval = getMovablePieceIds(game.players, seat, 0, nextBonus);
        if (bonusEval.movableIds.length > 0) {
          game.bonusSteps = nextBonus;
          game.effectiveSteps = bonusEval.effectiveSteps;
          game.movablePieceIds = bonusEval.movableIds;
          game.phase = 'moving';
          game.lastEventText = `${eventDesc} · Elige ficha para avanzar ${nextBonus}`;
          return true;
        }
      }

      game.bonusSteps = 0;
      game.movablePieceIds = [];

      // Keep turn if dice was 6 (and didn't forfeit)
      if (game.dice === 6) {
        game.phase = 'rolling';
        game.dice = null;
        game.effectiveSteps = 0;
        game.lastEventText = `${eventDesc} · Tira otra vez por sacar 6`;
      } else {
        game.lastEventText = eventDesc;
        advanceParchisTurn(game);
      }
      return true;
    }
  }

  return false;
}
