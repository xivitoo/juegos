import type {
  BingoCardDTO,
  BingoPlayerDTO,
  BingoPublicState,
  ClientToServerMessage,
  RoomGameSnapshot,
  RouletteOnlinePlayerDTO,
  RouletteOnlinePublicState,
} from './types.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';

function shuffleNums(arr: number[]): number[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

// ============================================================
// 1. RULETA EUROPEA ONLINE (2-4 JUGADORES)
// ============================================================

export const ROULETTE_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const ROULETTE_RED_NUMBERS = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

const STARTING_ROULETTE_CHIPS = 1000;
const ROULETTE_SPIN_DURATION_MS = 4700;

function isValidSplitKey(key: string): boolean {
  if (!key.startsWith('split:')) return false;
  const parts = key.slice(6).split('-');
  if (parts.length !== 2) return false;
  const a = Number(parts[0]);
  const b = Number(parts[1]);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b > 36 || a >= b) return false;
  if (a === 0) return b === 1 || b === 2 || b === 3;
  // Horizontal neighbor on felt (same row, consecutive column)
  if (b === a + 3 && a >= 1 && b <= 36) return true;
  // Vertical neighbor on felt (same column: (a-1)%3 === 0 or 1, b === a+1)
  if (b === a + 1 && (a - 1) % 3 !== 2) return true;
  return false;
}

export function isValidRouletteBetKey(key: string): boolean {
  if (key.startsWith('num:')) {
    const n = Number(key.slice(4));
    return Number.isInteger(n) && n >= 0 && n <= 36;
  }
  if (key.startsWith('split:')) {
    return isValidSplitKey(key);
  }
  if (key === 'dozen:1' || key === 'dozen:2' || key === 'dozen:3') return true;
  if (key === 'col:1' || key === 'col:2' || key === 'col:3') return true;
  return (
    key === 'color:red' ||
    key === 'color:black' ||
    key === 'parity:even' ||
    key === 'parity:odd' ||
    key === 'half:low' ||
    key === 'half:high'
  );
}

export function evaluateRouletteBet(key: string, amount: number, win: number): number {
  if (amount <= 0) return 0;
  if (key.startsWith('num:')) {
    const target = Number(key.slice(4));
    return target === win ? amount * 36 : 0;
  }
  if (key.startsWith('split:')) {
    const [a, b] = key.slice(6).split('-').map(Number);
    return win === a || win === b ? amount * 18 : 0;
  }
  if (win === 0) return 0;
  if (key === 'dozen:1') return win >= 1 && win <= 12 ? amount * 3 : 0;
  if (key === 'dozen:2') return win >= 13 && win <= 24 ? amount * 3 : 0;
  if (key === 'dozen:3') return win >= 25 && win <= 36 ? amount * 3 : 0;
  if (key === 'col:1') return win % 3 === 1 ? amount * 3 : 0;
  if (key === 'col:2') return win % 3 === 2 ? amount * 3 : 0;
  if (key === 'col:3') return win % 3 === 0 ? amount * 3 : 0;
  if (key === 'color:red') return ROULETTE_RED_NUMBERS.has(win) ? amount * 2 : 0;
  if (key === 'color:black') return !ROULETTE_RED_NUMBERS.has(win) ? amount * 2 : 0;
  if (key === 'parity:even') return win % 2 === 0 ? amount * 2 : 0;
  if (key === 'parity:odd') return win % 2 === 1 ? amount * 2 : 0;
  if (key === 'half:low') return win >= 1 && win <= 18 ? amount * 2 : 0;
  if (key === 'half:high') return win >= 19 && win <= 36 ? amount * 2 : 0;
  return 0;
}

interface RouletteSeatInternal {
  chips: number;
  bets: Record<string, number>;
  betHistory: Record<string, number>[];
  lastRoundBets: Record<string, number> | null;
  ready: boolean;
  lastReturned: number;
  lastNet: number;
}

export interface RouletteInternal {
  kind: 'roulette';
  phase: 'waiting' | 'betting' | 'spinning' | 'finished';
  activeSeats: number[];
  roundNumber: number;
  spinId: number;
  winningNumber: number | null;
  history: number[];
  seatMap: Map<number, RouletteSeatInternal>;
  lastEventText: string;
  winnerSeat: number | 'draw' | null;
  rematchVotes: Set<number>;
}

function emptyRouletteSeat(): RouletteSeatInternal {
  return {
    chips: STARTING_ROULETTE_CHIPS,
    bets: {},
    betHistory: [],
    lastRoundBets: null,
    ready: false,
    lastReturned: 0,
    lastNet: 0,
  };
}

function sumBets(bets: Record<string, number>): number {
  let sum = 0;
  for (const v of Object.values(bets)) sum += v;
  return sum;
}

export function createInitialRoulette(): RouletteInternal {
  return {
    kind: 'roulette',
    phase: 'waiting',
    activeSeats: [],
    roundNumber: 1,
    spinId: 0,
    winningNumber: null,
    history: [],
    seatMap: new Map(),
    lastEventText: 'Esperando jugadores en la mesa...',
    winnerSeat: null,
    rematchVotes: new Set(),
  };
}

export function startRouletteMatch(game: RouletteInternal, activeSeats: number[]): void {
  game.phase = 'betting';
  game.activeSeats = [...activeSeats];
  game.roundNumber = 1;
  game.spinId = 0;
  game.winningNumber = null;
  game.history = [];
  game.seatMap.clear();
  for (const s of activeSeats) {
    game.seatMap.set(s, emptyRouletteSeat());
  }
  game.lastEventText = 'Mesa abierta · Hagan sus apuestas y pulsen Listo.';
  game.winnerSeat = null;
  game.rematchVotes.clear();
}

export function buildRouletteSnapshot(
  game: RouletteInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const players: RouletteOnlinePlayerDTO[] = game.activeSeats.map((s) => {
    const st = game.seatMap.get(s) ?? emptyRouletteSeat();
    return {
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      chips: st.chips,
      bets: { ...st.bets },
      totalBet: sumBets(st.bets),
      ready: st.ready,
      canUndo: st.betHistory.length > 0,
      canRepeat: Boolean(st.lastRoundBets && sumBets(st.lastRoundBets) > 0),
      lastReturned: st.lastReturned,
      lastNet: st.lastNet,
    };
  });

  const state: RouletteOnlinePublicState = {
    phase: game.phase,
    roundNumber: game.roundNumber,
    spinId: game.spinId,
    mySeat: seat,
    hostSeat: game.activeSeats[0] ?? 0,
    winningNumber: game.winningNumber,
    history: [...game.history],
    players,
    lastEventText: game.lastEventText,
    winnerSeat: game.winnerSeat,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'roulette', state };
}

function triggerRouletteSpin(game: RouletteInternal, ctx: ExtraRoomCtx): void {
  if (game.phase !== 'betting') return;
  const winIdx = Math.floor(Math.random() * ROULETTE_WHEEL_ORDER.length);
  const winningNumber = ROULETTE_WHEEL_ORDER[winIdx];
  game.phase = 'spinning';
  game.winningNumber = winningNumber;
  game.spinId += 1;
  game.lastEventText = '¡No va más! Girando la ruleta...';

  const currentSpinId = game.spinId;
  ctx.broadcast();

  ctx.addTimeout(() => {
    if (game.phase !== 'spinning' || game.spinId !== currentSpinId) return;

    const colorLabel =
      winningNumber === 0
        ? 'Verde'
        : ROULETTE_RED_NUMBERS.has(winningNumber)
        ? 'Rojo'
        : 'Negro';

    const roundHighlights: string[] = [];
    for (const s of game.activeSeats) {
      const st = game.seatMap.get(s);
      if (!st) continue;
      const totalStaked = sumBets(st.bets);
      let returned = 0;
      for (const [k, amt] of Object.entries(st.bets)) {
        returned += evaluateRouletteBet(k, amt, winningNumber);
      }
      st.chips += returned;
      st.lastReturned = returned;
      st.lastNet = returned - totalStaked;
      if (totalStaked > 0) {
        st.lastRoundBets = { ...st.bets };
      }
      if (returned > 0) {
        roundHighlights.push(`J${s + 1} +${returned}`);
      }
      st.bets = {};
      st.betHistory = [];
      st.ready = false;
    }

    game.history = [winningNumber, ...game.history].slice(0, 16);
    game.roundNumber += 1;
    game.phase = 'betting';
    game.lastEventText =
      roundHighlights.length > 0
        ? `Salió el ${winningNumber} (${colorLabel}) · Premios: ${roundHighlights.join(', ')}`
        : `Salió el ${winningNumber} (${colorLabel}) · Sin premios en mesa.`;
    ctx.broadcast();
  }, ROULETTE_SPIN_DURATION_MS);
}

export function checkRouletteAutoSpin(game: RouletteInternal, ctx: ExtraRoomCtx): void {
  if (game.phase !== 'betting') return;
  const connectedActive = game.activeSeats.filter((s) => Boolean(ctx.seats[s]?.connected));
  if (connectedActive.length === 0) return;

  let anyBet = false;
  for (const s of game.activeSeats) {
    const st = game.seatMap.get(s);
    if (st && sumBets(st.bets) > 0) {
      anyBet = true;
      break;
    }
  }
  if (!anyBet) return;

  const allReady = connectedActive.every((s) => Boolean(game.seatMap.get(s)?.ready));
  if (allReady) {
    triggerRouletteSpin(game, ctx);
  }
}

export function handleRouletteMessage(
  game: RouletteInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (game.phase !== 'betting') {
    if (msg.type.startsWith('roulette:')) {
      ctx.sendError(seat, 'Espera a que termine el giro actual.');
    }
    return false;
  }

  const st = game.seatMap.get(seat);
  if (!st) return false;

  switch (msg.type) {
    case 'roulette:place_bets': {
      if (st.ready) {
        ctx.sendError(seat, 'Desmarca "Listo" si quieres modificar tus apuestas.');
        return false;
      }
      const entries = Object.entries(msg.entries || {});
      if (entries.length === 0) return false;

      let addedCost = 0;
      const sanitized: Record<string, number> = {};
      for (const [k, rawAmt] of entries) {
        if (!isValidRouletteBetKey(k)) {
          ctx.sendError(seat, 'Tipo de apuesta no válido.');
          return false;
        }
        const amt = Math.floor(Number(rawAmt));
        if (!Number.isFinite(amt) || amt <= 0) {
          ctx.sendError(seat, 'Importe de Xoin inválido.');
          return false;
        }
        addedCost += amt;
        sanitized[k] = (sanitized[k] ?? 0) + amt;
      }

      if (addedCost <= 0 || addedCost > st.chips) {
        ctx.sendError(seat, 'No tienes suficientes Xoin.');
        return false;
      }

      st.chips -= addedCost;
      for (const [k, amt] of Object.entries(sanitized)) {
        st.bets[k] = (st.bets[k] ?? 0) + amt;
      }
      st.betHistory.push(sanitized);
      ctx.broadcast();
      return true;
    }

    case 'roulette:sync_wallet': {
      if (sumBets(st.bets) > 0) return false;
      const nextChips = Math.max(0, Math.min(100_000_000, Math.floor(Number(msg.chips) || 0)));
      if (st.chips !== nextChips) {
        st.chips = nextChips;
        ctx.broadcast();
      }
      return true;
    }

    case 'roulette:undo': {
      if (st.ready) return false;
      const last = st.betHistory.pop();
      if (!last) return false;
      let refunded = 0;
      for (const [k, amt] of Object.entries(last)) {
        const cur = st.bets[k] ?? 0;
        const remove = Math.min(cur, amt);
        refunded += remove;
        const next = cur - remove;
        if (next <= 0) {
          delete st.bets[k];
        } else {
          st.bets[k] = next;
        }
      }
      st.chips += refunded;
      ctx.broadcast();
      return true;
    }

    case 'roulette:clear': {
      if (st.ready) return false;
      const total = sumBets(st.bets);
      if (total === 0) return false;
      st.chips += total;
      st.bets = {};
      st.betHistory = [];
      ctx.broadcast();
      return true;
    }

    case 'roulette:double': {
      if (st.ready) return false;
      const total = sumBets(st.bets);
      if (total === 0) return false;
      if (st.chips < total) {
        ctx.sendError(seat, 'No tienes suficientes Xoin para doblar.');
        return false;
      }
      const added: Record<string, number> = {};
      for (const [k, amt] of Object.entries(st.bets)) {
        added[k] = amt;
        st.bets[k] = amt * 2;
      }
      st.chips -= total;
      st.betHistory.push(added);
      ctx.broadcast();
      return true;
    }

    case 'roulette:repeat': {
      if (st.ready) return false;
      if (sumBets(st.bets) > 0 || !st.lastRoundBets) return false;
      const cost = sumBets(st.lastRoundBets);
      if (cost <= 0 || cost > st.chips) {
        ctx.sendError(seat, 'No tienes suficientes Xoin para repetir la apuesta.');
        return false;
      }
      st.chips -= cost;
      st.bets = { ...st.lastRoundBets };
      st.betHistory = [{ ...st.lastRoundBets }];
      ctx.broadcast();
      return true;
    }

    case 'roulette:reload': {
      if (st.chips >= 10 || sumBets(st.bets) > 0) {
        ctx.sendError(seat, 'Solo puedes solicitar rescate cuando tengas menos de 10 Xoin.');
        return false;
      }
      st.chips += 50;
      game.lastEventText = `J${seat + 1} recibió +50 Xoin de rescate.`;
      ctx.broadcast();
      return true;
    }

    case 'roulette:toggle_ready': {
      st.ready = !st.ready;
      let anyBet = false;
      for (const s of game.activeSeats) {
        const p = game.seatMap.get(s);
        if (p && sumBets(p.bets) > 0) {
          anyBet = true;
          break;
        }
      }
      if (st.ready && !anyBet) {
        game.lastEventText = 'Coloquen al menos una apuesta de Xoin en la mesa antes de girar.';
      } else {
        const readyCount = game.activeSeats.filter((s) => game.seatMap.get(s)?.ready).length;
        game.lastEventText = `Ronda ${game.roundNumber} · ${readyCount}/${game.activeSeats.length} jugadores listos.`;
      }
      checkRouletteAutoSpin(game, ctx);
      if (game.phase === 'betting') {
        ctx.broadcast();
      }
      return true;
    }

    case 'roulette:spin': {
      const hostSeat = game.activeSeats[0] ?? 0;
      if (seat !== hostSeat) {
        ctx.sendError(seat, 'Solo el anfitrión puede forzar el giro manual.');
        return false;
      }
      let anyBet = false;
      for (const s of game.activeSeats) {
        const p = game.seatMap.get(s);
        if (p && sumBets(p.bets) > 0) {
          anyBet = true;
          break;
        }
      }
      if (!anyBet) {
        ctx.sendError(seat, 'Debe haber al menos una apuesta en la mesa para girar.');
        return false;
      }
      triggerRouletteSpin(game, ctx);
      return true;
    }

    default:
      return false;
  }
}

// ============================================================
// 2. BINGO ESPAÑOL DE 90 BOLAS (2-10 JUGADORES)
// ============================================================

const BINGO_AUTO_DRAW_MS = 3400;

function getBingoColumnBounds(col: number): [number, number] {
  if (col === 0) return [1, 9];
  if (col === 8) return [80, 90];
  return [col * 10, col * 10 + 9];
}

export function generateBingo90Card(): BingoCardDTO {
  // 1. Choose 1..3 numbers per column summing to 15
  const counts = [1, 1, 1, 1, 1, 1, 1, 1, 1];
  for (let i = 0; i < 6; i++) {
    const eligible = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((c) => counts[c] < 3);
    const chosen = eligible[Math.floor(Math.random() * eligible.length)];
    counts[chosen] += 1;
  }

  // 2. Assign rows so every row gets exactly 5 numbers
  const rowLoads = [0, 0, 0];
  const colRows: number[][] = Array.from({ length: 9 }, () => []);
  const colsByCount = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort((a, b) => counts[b] - counts[a]);

  for (const c of colsByCount) {
    const cnt = counts[c];
    if (cnt === 3) {
      colRows[c] = [0, 1, 2];
      rowLoads[0] += 1;
      rowLoads[1] += 1;
      rowLoads[2] += 1;
    } else if (cnt === 2) {
      const order = shuffleNums([0, 1, 2]).sort((r1, r2) => rowLoads[r1] - rowLoads[r2]);
      const picked = [order[0], order[1]].sort((a, b) => a - b);
      colRows[c] = picked;
      rowLoads[picked[0]] += 1;
      rowLoads[picked[1]] += 1;
    } else {
      const available = shuffleNums([0, 1, 2])
        .filter((r) => rowLoads[r] < 5)
        .sort((r1, r2) => rowLoads[r1] - rowLoads[r2]);
      const r = available[0];
      colRows[c] = [r];
      rowLoads[r] += 1;
    }
  }

  // 3. Populate ascending column numbers
  const grid: (number | null)[][] = [
    Array(9).fill(null),
    Array(9).fill(null),
    Array(9).fill(null),
  ];
  const marked: boolean[][] = [
    Array(9).fill(false),
    Array(9).fill(false),
    Array(9).fill(false),
  ];

  for (let c = 0; c < 9; c++) {
    const [min, max] = getBingoColumnBounds(c);
    const pool: number[] = [];
    for (let n = min; n <= max; n++) pool.push(n);
    const chosenNums = shuffleNums(pool)
      .slice(0, colRows[c].length)
      .sort((a, b) => a - b);
    colRows[c].forEach((r, idx) => {
      grid[r][c] = chosenNums[idx];
    });
  }

  return { grid, marked };
}

interface BingoSeatInternal {
  card: BingoCardDTO;
  hasLine: boolean;
  hasBingo: boolean;
}

const BINGO_ALLOWED_STAKES = new Set([10, 25, 50, 100]);

export interface BingoInternal {
  kind: 'bingo';
  phase: 'waiting' | 'playing' | 'finished';
  matchId: number;
  stake: number;
  pot: number;
  activeSeats: number[];
  drum: number[];
  drawnNumbers: number[];
  drawnSet: Set<number>;
  lastBall: number | null;
  autoDraw: boolean;
  lineWinnerSeat: number | null;
  lineWinningRow: number | null;
  bingoWinnerSeat: number | null;
  winnerSeat: number | null;
  seatMap: Map<number, BingoSeatInternal>;
  pendingCards: Map<number, BingoCardDTO>;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialBingo(): BingoInternal {
  return {
    kind: 'bingo',
    phase: 'waiting',
    matchId: 0,
    stake: 25,
    pot: 0,
    activeSeats: [],
    drum: [],
    drawnNumbers: [],
    drawnSet: new Set(),
    lastBall: null,
    autoDraw: true,
    lineWinnerSeat: null,
    lineWinningRow: null,
    bingoWinnerSeat: null,
    winnerSeat: null,
    seatMap: new Map(),
    pendingCards: new Map(),
    lastEventText: 'Esperando jugadores (2–10)... Puedes cambiar tu cartón antes de empezar.',
    rematchVotes: new Set(),
  };
}

function drawNextBingoBall(game: BingoInternal): number | null {
  if (game.phase !== 'playing' || game.drum.length === 0) return null;
  const ball = game.drum.pop()!;
  game.drawnNumbers.push(ball);
  game.drawnSet.add(ball);
  game.lastBall = ball;
  game.lastEventText = `Bola ${ball} (${game.drawnNumbers.length}/90 cantadas)`;
  return ball;
}

function startBingoAutoLoop(game: BingoInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  if (!game.autoDraw || game.phase !== 'playing') return;
  ctx.addInterval(() => {
    if (game.phase !== 'playing' || !game.autoDraw) {
      ctx.clearLoops();
      return;
    }
    const ball = drawNextBingoBall(game);
    if (ball === null) {
      game.lastEventText = 'Han salido las 90 bolas. ¡Pulsa ¡Bingo! o ¡Línea! si completaste tu cartón!';
      ctx.clearLoops();
    }
    ctx.broadcast();
  }, BINGO_AUTO_DRAW_MS);
}

export function startBingoMatch(
  game: BingoInternal,
  activeSeats: number[],
  ctx: ExtraRoomCtx
): void {
  game.phase = 'playing';
  game.matchId += 1;
  game.activeSeats = [...activeSeats];
  game.pot = activeSeats.length * game.stake;
  const all90 = Array.from({ length: 90 }, (_, i) => i + 1);
  game.drum = shuffleNums(all90);
  game.drawnNumbers = [];
  game.drawnSet = new Set();
  game.lastBall = null;
  game.autoDraw = true;
  game.lineWinnerSeat = null;
  game.lineWinningRow = null;
  game.bingoWinnerSeat = null;
  game.winnerSeat = null;
  game.rematchVotes.clear();
  game.seatMap.clear();

  for (const s of activeSeats) {
    const preCard = game.pendingCards.get(s);
    const card: BingoCardDTO = preCard
      ? {
          grid: preCard.grid.map((row) => [...row]),
          marked: [Array(9).fill(false), Array(9).fill(false), Array(9).fill(false)],
        }
      : generateBingo90Card();
    game.seatMap.set(s, {
      card,
      hasLine: false,
      hasBingo: false,
    });
  }
  game.pendingCards.clear();

  drawNextBingoBall(game);
  startBingoAutoLoop(game, ctx);
}

function countMarked(card: BingoCardDTO): number {
  let cnt = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 9; c++) {
      if (card.grid[r][c] !== null && card.marked[r][c]) cnt++;
    }
  }
  return cnt;
}

export function buildBingoSnapshot(
  game: BingoInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const firstSeat = ctx.seats.findIndex(Boolean);
  const hostSeat = game.activeSeats[0] ?? (firstSeat >= 0 ? firstSeat : 0);

  if (game.phase === 'waiting' && !game.pendingCards.has(seat)) {
    game.pendingCards.set(seat, generateBingo90Card());
  }

  const activeCard =
    game.phase === 'waiting'
      ? game.pendingCards.get(seat)
      : game.seatMap.get(seat)?.card;

  const emptyCard: BingoCardDTO = {
    grid: [Array(9).fill(null), Array(9).fill(null), Array(9).fill(null)],
    marked: [Array(9).fill(false), Array(9).fill(false), Array(9).fill(false)],
  };

  const lobbyCount = Math.max(1, ctx.seats.filter(Boolean).length);
  const effectivePot = game.phase === 'waiting' ? lobbyCount * game.stake : game.pot;
  const linePrize = Math.floor(effectivePot * 0.3);
  const bingoPrize = effectivePot - linePrize;

  const players: BingoPlayerDTO[] = game.activeSeats.map((s) => {
    const st = game.seatMap.get(s);
    return {
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      markedCount: st ? countMarked(st.card) : 0,
      hasLine: st?.hasLine ?? false,
      hasBingo: st?.hasBingo ?? false,
    };
  });

  const state: BingoPublicState = {
    phase: game.phase,
    matchId: game.matchId,
    stake: game.stake,
    pot: effectivePot,
    linePrize,
    bingoPrize,
    mySeat: seat,
    hostSeat,
    myCard: activeCard
      ? {
          grid: activeCard.grid.map((row) => [...row]),
          marked: activeCard.marked.map((row) => [...row]),
        }
      : emptyCard,
    drawnNumbers: [...game.drawnNumbers],
    lastBall: game.lastBall,
    remainingCount: game.drum.length,
    autoDraw: game.autoDraw,
    lineWinnerSeat: game.lineWinnerSeat,
    lineWinningRow: game.lineWinningRow,
    bingoWinnerSeat: game.bingoWinnerSeat,
    winnerSeat: game.winnerSeat,
    players,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'bingo', state };
}

export function handleBingoMessage(
  game: BingoInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  const firstSeat = ctx.seats.findIndex(Boolean);
  const hostSeat = game.activeSeats[0] ?? (firstSeat >= 0 ? firstSeat : 0);

  if (msg.type === 'bingo:reroll_card') {
    if (game.phase !== 'waiting') {
      ctx.sendError(seat, 'Solo puedes cambiar de cartón antes de empezar la partida.');
      return false;
    }
    game.pendingCards.set(seat, generateBingo90Card());
    game.lastEventText = `J${seat + 1} cambió de cartón antes de empezar.`;
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'bingo:set_stake') {
    if (game.phase !== 'waiting') {
      ctx.sendError(seat, 'Solo puedes ajustar la apuesta antes de empezar la partida.');
      return false;
    }
    if (seat !== hostSeat) {
      ctx.sendError(seat, 'Solo el anfitrión puede cambiar la apuesta de entrada.');
      return false;
    }
    const nextStake = Math.round(Number(msg.stake));
    if (!BINGO_ALLOWED_STAKES.has(nextStake)) {
      ctx.sendError(seat, 'Apuesta no válida (elige 10, 25, 50 o 100 Xoin).');
      return false;
    }
    game.stake = nextStake;
    game.lastEventText = `Apuesta fijada en ${nextStake} Xoin por cartón.`;
    ctx.broadcast();
    return true;
  }

  if (game.phase !== 'playing') return false;
  const st = game.seatMap.get(seat);
  if (!st) return false;

  switch (msg.type) {
    case 'bingo:toggle_mark': {
      const { row, col } = msg;
      if (row < 0 || row > 2 || col < 0 || col > 8) return false;
      const num = st.card.grid[row][col];
      if (num === null) return false;
      if (!game.drawnSet.has(num)) {
        ctx.sendError(seat, `El ${num} aún no ha salido del bombo.`);
        return false;
      }
      st.card.marked[row][col] = !st.card.marked[row][col];
      ctx.broadcast();
      return true;
    }

    case 'bingo:draw_ball': {
      if (seat !== hostSeat) {
        ctx.sendError(seat, 'Solo el anfitrión puede sacar bolas manualmente.');
        return false;
      }
      if (game.drum.length === 0) {
        ctx.sendError(seat, 'Ya han salido todas las bolas.');
        return false;
      }
      drawNextBingoBall(game);
      if (game.autoDraw) {
        startBingoAutoLoop(game, ctx);
      }
      ctx.broadcast();
      return true;
    }

    case 'bingo:toggle_auto': {
      if (seat !== hostSeat) {
        ctx.sendError(seat, 'Solo el anfitrión puede cambiar el modo automático.');
        return false;
      }
      game.autoDraw = !game.autoDraw;
      if (game.autoDraw) {
        startBingoAutoLoop(game, ctx);
      } else {
        ctx.clearLoops();
      }
      game.lastEventText = game.autoDraw
        ? 'Bombo automático activado.'
        : 'Bombo en modo manual (saca las bolas el anfitrión).';
      ctx.broadcast();
      return true;
    }

    case 'bingo:claim_line': {
      if (game.lineWinnerSeat !== null) {
        ctx.sendError(seat, `La Línea ya fue cantada por J${game.lineWinnerSeat + 1}.`);
        return false;
      }
      let foundCompleteUnmarked = false;
      for (let r = 0; r < 3; r++) {
        let rowDrawn = true;
        let rowMarked = true;
        for (let c = 0; c < 9; c++) {
          const val = st.card.grid[r][c];
          if (val !== null) {
            if (!game.drawnSet.has(val)) {
              rowDrawn = false;
              break;
            }
            if (!st.card.marked[r][c]) {
              rowMarked = false;
            }
          }
        }
        if (rowDrawn && rowMarked) {
          st.hasLine = true;
          game.lineWinnerSeat = seat;
          game.lineWinningRow = r;
          game.lastEventText = `¡LÍNEA! Jugador ${seat + 1} completa la fila ${r + 1}.`;
          ctx.broadcast();
          return true;
        }
        if (rowDrawn && !rowMarked) {
          foundCompleteUnmarked = true;
        }
      }
      ctx.sendError(
        seat,
        foundCompleteUnmarked
          ? 'Marca los 5 números cantados de esa fila antes de cantar Línea.'
          : 'Aún no tienes los 5 números de una fila completa.'
      );
      return false;
    }

    case 'bingo:claim_bingo': {
      let allDrawn = true;
      let allMarked = true;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 9; c++) {
          const val = st.card.grid[r][c];
          if (val !== null) {
            if (!game.drawnSet.has(val)) {
              allDrawn = false;
              break;
            }
            if (!st.card.marked[r][c]) {
              allMarked = false;
            }
          }
        }
        if (!allDrawn) break;
      }

      if (!allDrawn) {
        ctx.sendError(seat, 'Todavía faltan números por salir para completar tu cartón.');
        return false;
      }
      if (!allMarked) {
        ctx.sendError(seat, 'Marca los 15 números de tu cartón antes de cantar Bingo.');
        return false;
      }

      st.hasBingo = true;
      game.bingoWinnerSeat = seat;
      game.winnerSeat = seat;
      game.phase = 'finished';
      game.lastEventText = `¡BINGO! Jugador ${seat + 1} gana la partida (${game.drawnNumbers.length} bolas).`;
      ctx.clearLoops();
      ctx.broadcast();
      return true;
    }

    default:
      return false;
  }
}
