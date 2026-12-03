import type {
  CheckersPieceDTO,
  CheckersPublicState,
  ChessCastlingRights,
  ChessColor,
  ChessPieceDTO,
  ChessPieceType,
  ChessPublicState,
  ClientToServerMessage,
  MemoryPublicState,
  RoomGameSnapshot,
} from './types.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';

function shuffleArr<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// =========================================================================
// 1. PAREJAS DE CARTAS / MEMORY
// =========================================================================

export function createMemoryPairIds(pairCount: number): number[] {
  const list: number[] = [];
  for (let i = 0; i < pairCount; i++) {
    list.push(i, i);
  }
  return shuffleArr(list);
}

export interface MemoryInternal {
  kind: 'memory';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  cols: number;
  rows: number;
  pairIds: number[];
  matchedBy: (number | null)[];
  firstIndex: number | null;
  secondIndex: number | null;
  resolving: boolean;
  scores: [number, number];
  turnSeat: number;
  movesCount: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialMemory(): MemoryInternal {
  return {
    kind: 'memory',
    phase: 'waiting',
    activeSeats: [],
    cols: 4,
    rows: 5,
    pairIds: [],
    matchedBy: [],
    firstIndex: null,
    secondIndex: null,
    resolving: false,
    scores: [0, 0],
    turnSeat: 0,
    movesCount: 0,
    winnerSeat: null,
    lastEventText: 'Esperando al segundo jugador...',
    rematchVotes: new Set(),
  };
}

export function startMemoryMatch(game: MemoryInternal, activeSeats: number[]): void {
  const cols = 4;
  const rows = 5;
  const pairIds = createMemoryPairIds((cols * rows) / 2);
  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.cols = cols;
  game.rows = rows;
  game.pairIds = pairIds;
  game.matchedBy = Array(pairIds.length).fill(null);
  game.firstIndex = null;
  game.secondIndex = null;
  game.resolving = false;
  game.scores = [0, 0];
  game.turnSeat = 0;
  game.movesCount = 0;
  game.winnerSeat = null;
  game.lastEventText = 'Partida iniciada · Turno de J1';
  game.rematchVotes.clear();
}

export function buildMemorySnapshot(game: MemoryInternal, seat: number): RoomGameSnapshot {
  const state: MemoryPublicState = {
    phase: game.phase,
    cols: game.cols,
    rows: game.rows,
    cards: game.pairIds.map((pid, idx) => {
      const matched = game.matchedBy[idx] !== null;
      const revealed = matched || game.firstIndex === idx || game.secondIndex === idx;
      return {
        index: idx,
        pairId: revealed ? pid : null,
        revealed,
        matchedBy: game.matchedBy[idx],
      };
    }),
    scores: [...game.scores] as [number, number],
    turnSeat: game.turnSeat,
    firstIndex: game.firstIndex,
    secondIndex: game.secondIndex,
    resolving: game.resolving,
    movesCount: game.movesCount,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'memory', state };
}

export function handleMemoryMessage(
  game: MemoryInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type !== 'memory:flip') return false;
  if (game.phase !== 'playing' || game.resolving || game.turnSeat !== seat) return true;
  const idx = msg.index;
  if (
    !Number.isInteger(idx) ||
    idx < 0 ||
    idx >= game.pairIds.length ||
    game.matchedBy[idx] !== null ||
    game.firstIndex === idx
  ) {
    return true;
  }

  if (game.firstIndex === null) {
    game.firstIndex = idx;
    game.lastEventText = `J${seat + 1} destapó su primera carta`;
    ctx.broadcast();
    return true;
  }

  const first = game.firstIndex;
  game.secondIndex = idx;
  game.movesCount += 1;

  if (game.pairIds[first] === game.pairIds[idx]) {
    game.matchedBy[first] = seat;
    game.matchedBy[idx] = seat;
    game.scores[seat] = (game.scores[seat] ?? 0) + 1;
    game.firstIndex = null;
    game.secondIndex = null;

    if (game.matchedBy.every((m) => m !== null)) {
      game.phase = 'finished';
      if (game.scores[0] > game.scores[1]) {
        game.winnerSeat = 0;
        game.lastEventText = `¡Gana J1 (${game.scores[0]} – ${game.scores[1]} parejas)!`;
      } else if (game.scores[1] > game.scores[0]) {
        game.winnerSeat = 1;
        game.lastEventText = `¡Gana J2 (${game.scores[1]} – ${game.scores[0]} parejas)!`;
      } else {
        game.winnerSeat = 'draw';
        game.lastEventText = `Empate a ${game.scores[0]} parejas`;
      }
    } else {
      game.lastEventText = `¡Pareja para J${seat + 1}! Mantiene el turno.`;
    }
    ctx.broadcast();
    return true;
  }

  game.resolving = true;
  game.lastEventText = `No coinciden · Turno cambia tras revelar`;
  ctx.broadcast();

  ctx.addTimeout(() => {
    if (game.phase !== 'playing') return;
    game.firstIndex = null;
    game.secondIndex = null;
    game.resolving = false;
    game.turnSeat = seat === 0 ? 1 : 0;
    game.lastEventText = `Turno de J${game.turnSeat + 1}`;
    ctx.broadcast();
  }, 850);

  return true;
}

// =========================================================================
// 2. DAMAS / CHECKERS (8x8)
// =========================================================================

export interface CheckersMove {
  from: [number, number];
  to: [number, number];
  captured: [number, number] | null;
}

export function createInitialCheckersBoard(): (CheckersPieceDTO | null)[][] {
  const board: (CheckersPieceDTO | null)[][] = Array.from({ length: 8 }, () =>
    Array<CheckersPieceDTO | null>(8).fill(null)
  );
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 !== 1) continue;
      if (r <= 2) board[r][c] = { color: 'b', king: false };
      else if (r >= 5) board[r][c] = { color: 'w', king: false };
    }
  }
  return board;
}

export function cloneCheckersBoard(
  board: (CheckersPieceDTO | null)[][]
): (CheckersPieceDTO | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function countCheckersPieces(board: (CheckersPieceDTO | null)[][]): [number, number] {
  let w = 0;
  let b = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.color === 'w') w++;
      else b++;
    }
  }
  return [w, b];
}

function checkersDirs(piece: CheckersPieceDTO): [number, number][] {
  if (piece.king) {
    return [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];
  }
  return piece.color === 'w'
    ? [
        [-1, -1],
        [-1, 1],
      ]
    : [
        [1, -1],
        [1, 1],
      ];
}

export function getCheckersCapturesFrom(
  board: (CheckersPieceDTO | null)[][],
  r: number,
  c: number
): CheckersMove[] {
  const piece = board[r][c];
  if (!piece) return [];
  const opp: 'w' | 'b' = piece.color === 'w' ? 'b' : 'w';
  const moves: CheckersMove[] = [];

  for (const [dr, dc] of checkersDirs(piece)) {
    const mr = r + dr;
    const mc = c + dc;
    const tr = r + dr * 2;
    const tc = c + dc * 2;
    if (tr < 0 || tr >= 8 || tc < 0 || tc >= 8) continue;
    const mid = board[mr][mc];
    if (mid && mid.color === opp && board[tr][tc] === null) {
      moves.push({ from: [r, c], to: [tr, tc], captured: [mr, mc] });
    }
  }
  return moves;
}

export function getLegalCheckersMoves(
  board: (CheckersPieceDTO | null)[][],
  color: 'w' | 'b',
  chainFrom: [number, number] | null = null
): CheckersMove[] {
  if (chainFrom) {
    const [cr, cc] = chainFrom;
    const p = board[cr]?.[cc];
    if (!p || p.color !== color) return [];
    return getCheckersCapturesFrom(board, cr, cc);
  }

  const captures: CheckersMove[] = [];
  const quiet: CheckersMove[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== color) continue;
      captures.push(...getCheckersCapturesFrom(board, r, c));
      if (captures.length === 0) {
        for (const [dr, dc] of checkersDirs(piece)) {
          const tr = r + dr;
          const tc = c + dc;
          if (tr < 0 || tr >= 8 || tc < 0 || tc >= 8) continue;
          if (board[tr][tc] === null) {
            quiet.push({ from: [r, c], to: [tr, tc], captured: null });
          }
        }
      }
    }
  }

  return captures.length > 0 ? captures : quiet;
}

export function applyCheckersMove(
  board: (CheckersPieceDTO | null)[][],
  move: CheckersMove
): {
  board: (CheckersPieceDTO | null)[][];
  promoted: boolean;
  canContinueChain: boolean;
} {
  const next = cloneCheckersBoard(board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const piece = next[fr][fc]!;
  next[fr][fc] = null;
  if (move.captured) {
    next[move.captured[0]][move.captured[1]] = null;
  }
  const justPromoted =
    !piece.king && ((piece.color === 'w' && tr === 0) || (piece.color === 'b' && tr === 7));
  next[tr][tc] = { color: piece.color, king: piece.king || justPromoted };

  const canContinueChain =
    Boolean(move.captured) &&
    !justPromoted &&
    getCheckersCapturesFrom(next, tr, tc).length > 0;

  return { board: next, promoted: justPromoted, canContinueChain };
}

function evaluateCheckersBoard(board: (CheckersPieceDTO | null)[][], aiColor: 'w' | 'b'): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const adv = p.color === 'w' ? 7 - r : r;
      const centerBonus = c >= 2 && c <= 5 ? 8 : 0;
      const edgeBonus = c === 0 || c === 7 ? 5 : 0;
      const val = (p.king ? 260 : 100 + adv * 6) + centerBonus + edgeBonus;
      score += p.color === aiColor ? val : -val;
    }
  }
  return score;
}

function minimaxCheckers(
  board: (CheckersPieceDTO | null)[][],
  turn: 'w' | 'b',
  chainFrom: [number, number] | null,
  depth: number,
  alpha: number,
  beta: number,
  aiColor: 'w' | 'b'
): number {
  const moves = getLegalCheckersMoves(board, turn, chainFrom);
  if (moves.length === 0) {
    return turn === aiColor ? -10000 - depth : 10000 + depth;
  }
  if (depth <= 0) {
    return evaluateCheckersBoard(board, aiColor);
  }

  const maximizing = turn === aiColor;
  let best = maximizing ? -Infinity : Infinity;
  const opp: 'w' | 'b' = turn === 'w' ? 'b' : 'w';

  for (const m of moves) {
    const res = applyCheckersMove(board, m);
    const nextTurn = res.canContinueChain ? turn : opp;
    const nextChain = res.canContinueChain ? m.to : null;
    const nextDepth = res.canContinueChain ? depth : depth - 1;
    const val = minimaxCheckers(res.board, nextTurn, nextChain, nextDepth, alpha, beta, aiColor);
    if (maximizing) {
      if (val > best) best = val;
      if (val > alpha) alpha = val;
    } else {
      if (val < best) best = val;
      if (val < beta) beta = val;
    }
    if (beta <= alpha) break;
  }
  return best;
}

export function chooseBestCheckersMove(
  board: (CheckersPieceDTO | null)[][],
  color: 'w' | 'b',
  chainFrom: [number, number] | null,
  hard: boolean
): CheckersMove | null {
  const moves = getLegalCheckersMoves(board, color, chainFrom);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];

  const depth = hard ? 4 : 1;
  const opp: 'w' | 'b' = color === 'w' ? 'b' : 'w';
  let bestVal = -Infinity;
  let bestMoves: CheckersMove[] = [];

  for (const m of moves) {
    const res = applyCheckersMove(board, m);
    const nextTurn = res.canContinueChain ? color : opp;
    const nextChain = res.canContinueChain ? m.to : null;
    const val = minimaxCheckers(res.board, nextTurn, nextChain, depth - 1, -Infinity, Infinity, color);
    if (val > bestVal) {
      bestVal = val;
      bestMoves = [m];
    } else if (val === bestVal) {
      bestMoves.push(m);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? moves[0];
}

export interface CheckersInternal {
  kind: 'checkers';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  board: (CheckersPieceDTO | null)[][];
  turnSeat: 0 | 1;
  chainFrom: [number, number] | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialCheckers(): CheckersInternal {
  return {
    kind: 'checkers',
    phase: 'waiting',
    activeSeats: [],
    board: createInitialCheckersBoard(),
    turnSeat: 0,
    chainFrom: null,
    lastMove: null,
    winnerSeat: null,
    lastEventText: 'Esperando al segundo jugador...',
    rematchVotes: new Set(),
  };
}

export function startCheckersMatch(game: CheckersInternal, activeSeats: number[]): void {
  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.board = createInitialCheckersBoard();
  game.turnSeat = 0;
  game.chainFrom = null;
  game.lastMove = null;
  game.winnerSeat = null;
  game.lastEventText = 'Partida iniciada · Mueven Blancas (J1)';
  game.rematchVotes.clear();
}

export function buildCheckersSnapshot(game: CheckersInternal, seat: number): RoomGameSnapshot {
  const state: CheckersPublicState = {
    phase: game.phase,
    board: cloneCheckersBoard(game.board),
    turnSeat: game.turnSeat,
    chainFrom: game.chainFrom ? [...game.chainFrom] : null,
    lastMove: game.lastMove
      ? { from: [...game.lastMove.from], to: [...game.lastMove.to] }
      : null,
    counts: countCheckersPieces(game.board),
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'checkers', state };
}

export function handleCheckersMessage(
  game: CheckersInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type !== 'checkers:move') return false;
  if (game.phase !== 'playing' || game.turnSeat !== seat) return true;

  const color: 'w' | 'b' = seat === 0 ? 'w' : 'b';
  const legal = getLegalCheckersMoves(game.board, color, game.chainFrom);
  const found = legal.find(
    (m) =>
      m.from[0] === msg.fromR &&
      m.from[1] === msg.fromC &&
      m.to[0] === msg.toR &&
      m.to[1] === msg.toC
  );
  if (!found) {
    ctx.sendError(seat, 'Movimiento no permitido (recuerda que la captura es obligatoria).');
    return true;
  }

  const res = applyCheckersMove(game.board, found);
  game.board = res.board;
  game.lastMove = { from: [...found.from], to: [...found.to] };

  if (res.canContinueChain) {
    game.chainFrom = [...found.to];
    game.lastEventText = `J${seat + 1} capturó y encadena otro salto`;
    ctx.broadcast();
    return true;
  }

  game.chainFrom = null;
  const nextSeat: 0 | 1 = seat === 0 ? 1 : 0;
  const nextColor: 'w' | 'b' = nextSeat === 0 ? 'w' : 'b';
  const nextLegal = getLegalCheckersMoves(game.board, nextColor, null);

  if (nextLegal.length === 0) {
    game.phase = 'finished';
    game.winnerSeat = seat;
    game.lastEventText = `¡J${seat + 1} (${color === 'w' ? 'Blancas' : 'Negras'}) gana la partida!`;
  } else {
    game.turnSeat = nextSeat;
    game.lastEventText = `${res.promoted ? '¡Dama coronada! · ' : ''}Turno de J${nextSeat + 1} (${nextColor === 'w' ? 'Blancas' : 'Negras'})`;
  }
  ctx.broadcast();
  return true;
}

// =========================================================================
// 3. AJEDREZ / CHESS (8x8 FULL LEGAL ENGINE)
// =========================================================================

export interface ChessCoreState {
  board: (ChessPieceDTO | null)[][];
  turn: ChessColor;
  castling: ChessCastlingRights;
  enPassant: [number, number] | null;
  halfMoveClock: number;
  moveCount: number;
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
}

export interface ChessMove {
  from: [number, number];
  to: [number, number];
  promotion?: 'q' | 'r' | 'b' | 'n';
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
}

const BACK_RANK: ChessPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

export function createInitialChessState(): ChessCoreState {
  const board: (ChessPieceDTO | null)[][] = Array.from({ length: 8 }, () =>
    Array<ChessPieceDTO | null>(8).fill(null)
  );
  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', type: BACK_RANK[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: BACK_RANK[c] };
  }
  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfMoveClock: 0,
    moveCount: 0,
    capturedByWhite: [],
    capturedByBlack: [],
  };
}

export function cloneChessBoard(board: (ChessPieceDTO | null)[][]): (ChessPieceDTO | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function isSquareAttacked(
  board: (ChessPieceDTO | null)[][],
  r: number,
  c: number,
  byColor: ChessColor
): boolean {
  // Pawn attacks
  const pawnFromDr = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = r + pawnFromDr;
    const pc = c + dc;
    if (pr >= 0 && pr < 8 && pc >= 0 && pc < 8) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Knight attacks
  const knightSteps = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ];
  for (const [dr, dc] of knightSteps) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // Orthogonal rays (rook/queen)
  const ortho = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of ortho) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal rays (bishop/queen)
  const diag = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  for (const [dr, dc] of diag) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // King adjacency
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = board[nr][nc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  return false;
}

export function findKingPos(
  board: (ChessPieceDTO | null)[][],
  color: ChessColor
): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') return [r, c];
    }
  }
  return null;
}

export function isKingInCheck(board: (ChessPieceDTO | null)[][], color: ChessColor): boolean {
  const k = findKingPos(board, color);
  if (!k) return false;
  return isSquareAttacked(board, k[0], k[1], color === 'w' ? 'b' : 'w');
}

function generatePseudoChessMoves(state: ChessCoreState): ChessMove[] {
  const moves: ChessMove[] = [];
  const { board, turn, castling, enPassant } = state;
  const opp: ChessColor = turn === 'w' ? 'b' : 'w';

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== turn) continue;

      if (p.type === 'p') {
        const dir = turn === 'w' ? -1 : 1;
        const startRow = turn === 'w' ? 6 : 1;
        const promoRow = turn === 'w' ? 0 : 7;

        const r1 = r + dir;
        if (r1 >= 0 && r1 < 8 && board[r1][c] === null) {
          if (r1 === promoRow) {
            for (const promo of ['q', 'r', 'b', 'n'] as const) {
              moves.push({ from: [r, c], to: [r1, c], promotion: promo });
            }
          } else {
            moves.push({ from: [r, c], to: [r1, c] });
            const r2 = r + dir * 2;
            if (r === startRow && board[r2][c] === null) {
              moves.push({ from: [r, c], to: [r2, c] });
            }
          }
        }

        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc < 0 || nc >= 8 || r1 < 0 || r1 >= 8) continue;
          const target = board[r1][nc];
          if (target && target.color === opp) {
            if (r1 === promoRow) {
              for (const promo of ['q', 'r', 'b', 'n'] as const) {
                moves.push({ from: [r, c], to: [r1, nc], promotion: promo });
              }
            } else {
              moves.push({ from: [r, c], to: [r1, nc] });
            }
          } else if (enPassant && enPassant[0] === r1 && enPassant[1] === nc) {
            moves.push({ from: [r, c], to: [r1, nc], isEnPassant: true });
          }
        }
      } else if (p.type === 'n') {
        for (const [dr, dc] of [
          [-2, -1],
          [-2, 1],
          [-1, -2],
          [-1, 2],
          [1, -2],
          [1, 2],
          [2, -1],
          [2, 1],
        ]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
          const target = board[nr][nc];
          if (!target || target.color === opp) moves.push({ from: [r, c], to: [nr, nc] });
        }
      } else if (p.type === 'b' || p.type === 'r' || p.type === 'q') {
        const dirs: [number, number][] = [];
        if (p.type === 'b' || p.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        if (p.type === 'r' || p.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const target = board[nr][nc];
            if (!target) {
              moves.push({ from: [r, c], to: [nr, nc] });
            } else {
              if (target.color === opp) moves.push({ from: [r, c], to: [nr, nc] });
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (p.type === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
            const target = board[nr][nc];
            if (!target || target.color === opp) moves.push({ from: [r, c], to: [nr, nc] });
          }
        }

        const homeRow = turn === 'w' ? 7 : 0;
        if (r === homeRow && c === 4 && !isSquareAttacked(board, homeRow, 4, opp)) {
          const canK = turn === 'w' ? castling.wK : castling.bK;
          if (
            canK &&
            board[homeRow][5] === null &&
            board[homeRow][6] === null &&
            board[homeRow][7]?.color === turn &&
            board[homeRow][7]?.type === 'r' &&
            !isSquareAttacked(board, homeRow, 5, opp) &&
            !isSquareAttacked(board, homeRow, 6, opp)
          ) {
            moves.push({ from: [homeRow, 4], to: [homeRow, 6], isCastle: 'K' });
          }

          const canQ = turn === 'w' ? castling.wQ : castling.bQ;
          if (
            canQ &&
            board[homeRow][3] === null &&
            board[homeRow][2] === null &&
            board[homeRow][1] === null &&
            board[homeRow][0]?.color === turn &&
            board[homeRow][0]?.type === 'r' &&
            !isSquareAttacked(board, homeRow, 3, opp) &&
            !isSquareAttacked(board, homeRow, 2, opp)
          ) {
            moves.push({ from: [homeRow, 4], to: [homeRow, 2], isCastle: 'Q' });
          }
        }
      }
    }
  }
  return moves;
}

function applyRawChessMove(state: ChessCoreState, move: ChessMove): {
  nextState: ChessCoreState;
  capturedType: ChessPieceType | null;
  movedPiece: ChessPieceDTO;
} {
  const board = cloneChessBoard(state.board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const piece = board[fr][fc]!;
  let capturedType: ChessPieceType | null = board[tr][tc]?.type ?? null;

  board[fr][fc] = null;

  if (move.isEnPassant) {
    const capRow = piece.color === 'w' ? tr + 1 : tr - 1;
    capturedType = board[capRow][tc]?.type ?? 'p';
    board[capRow][tc] = null;
  }

  if (move.isCastle === 'K') {
    board[tr][5] = board[tr][7];
    board[tr][7] = null;
  } else if (move.isCastle === 'Q') {
    board[tr][3] = board[tr][0];
    board[tr][0] = null;
  }

  const finalType: ChessPieceType = move.promotion ?? piece.type;
  board[tr][tc] = { color: piece.color, type: finalType };

  const castling: ChessCastlingRights = { ...state.castling };
  if (piece.type === 'k') {
    if (piece.color === 'w') {
      castling.wK = false;
      castling.wQ = false;
    } else {
      castling.bK = false;
      castling.bQ = false;
    }
  }
  if (fr === 7 && fc === 7) castling.wK = false;
  if (fr === 7 && fc === 0) castling.wQ = false;
  if (fr === 0 && fc === 7) castling.bK = false;
  if (fr === 0 && fc === 0) castling.bQ = false;
  if (tr === 7 && tc === 7) castling.wK = false;
  if (tr === 7 && tc === 0) castling.wQ = false;
  if (tr === 0 && tc === 7) castling.bK = false;
  if (tr === 0 && tc === 0) castling.bQ = false;

  let enPassant: [number, number] | null = null;
  if (piece.type === 'p' && Math.abs(tr - fr) === 2) {
    enPassant = [(fr + tr) / 2, fc];
  }

  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (capturedType) {
    if (piece.color === 'w') capturedByWhite.push(capturedType);
    else capturedByBlack.push(capturedType);
  }

  const nextState: ChessCoreState = {
    board,
    turn: state.turn === 'w' ? 'b' : 'w',
    castling,
    enPassant,
    halfMoveClock: piece.type === 'p' || capturedType ? 0 : state.halfMoveClock + 1,
    moveCount: state.moveCount + 1,
    capturedByWhite,
    capturedByBlack,
  };
  return { nextState, capturedType, movedPiece: piece };
}

export function getLegalChessMoves(state: ChessCoreState): ChessMove[] {
  const pseudo = generatePseudoChessMoves(state);
  return pseudo.filter((m) => {
    const { nextState } = applyRawChessMove(state, m);
    return !isKingInCheck(nextState.board, state.turn);
  });
}

function hasInsufficientMaterial(board: (ChessPieceDTO | null)[][]): boolean {
  const pieces: { color: ChessColor; type: ChessPieceType }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type !== 'k') pieces.push(p);
    }
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true;
  return false;
}

const FILES = 'abcdefgh';
const PIECE_LETTER: Record<ChessPieceType, string> = {
  p: '',
  n: 'C',
  b: 'A',
  r: 'T',
  q: 'D',
  k: 'R',
};

export function formatChessNotation(
  movedPiece: ChessPieceDTO,
  move: ChessMove,
  capturedType: ChessPieceType | null,
  isCheck: boolean,
  isCheckmate: boolean
): string {
  if (move.isCastle === 'K') return `0-0${isCheckmate ? '#' : isCheck ? '+' : ''}`;
  if (move.isCastle === 'Q') return `0-0-0${isCheckmate ? '#' : isCheck ? '+' : ''}`;
  const toSq = `${FILES[move.to[1]]}${8 - move.to[0]}`;
  const prefix =
    movedPiece.type === 'p'
      ? capturedType
        ? FILES[move.from[1]]
        : ''
      : PIECE_LETTER[movedPiece.type];
  const cap = capturedType ? '×' : '';
  const promo = move.promotion ? `=${PIECE_LETTER[move.promotion]}` : '';
  const suffix = isCheckmate ? '#' : isCheck ? '+' : '';
  return `${prefix}${cap}${toSq}${promo}${suffix}`;
}

export function applyChessMove(state: ChessCoreState, move: ChessMove): {
  nextState: ChessCoreState;
  notation: string;
  isCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  drawReason: string | null;
} {
  const { nextState, capturedType, movedPiece } = applyRawChessMove(state, move);
  const nextMoves = getLegalChessMoves(nextState);
  const inCheck = isKingInCheck(nextState.board, nextState.turn);
  const isCheckmate = inCheck && nextMoves.length === 0;
  const isStalemate = !inCheck && nextMoves.length === 0;
  const insufficient = !isCheckmate && !isStalemate && hasInsufficientMaterial(nextState.board);
  const fiftyRule = !isCheckmate && !isStalemate && nextState.halfMoveClock >= 100;
  const isDraw = isStalemate || insufficient || fiftyRule;
  const drawReason = isStalemate
    ? 'Tablas por ahogado'
    : insufficient
    ? 'Tablas por material insuficiente'
    : fiftyRule
    ? 'Tablas por regla de 50 jugadas'
    : null;

  const notation = formatChessNotation(movedPiece, move, capturedType, inCheck, isCheckmate);
  return {
    nextState,
    notation,
    isCheck: inCheck,
    isCheckmate,
    isStalemate,
    isDraw,
    drawReason,
  };
}

// ---------------- CHESS AI ENGINE ----------------
const CHESS_VAL: Record<ChessPieceType, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [0, 0, 0, 22, 22, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

function evaluateChessBoard(board: (ChessPieceDTO | null)[][], aiColor: ChessColor): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const pr = p.color === 'w' ? r : 7 - r;
      let pst = 0;
      if (p.type === 'p') pst = PAWN_PST[pr][c];
      else if (p.type === 'n') pst = KNIGHT_PST[pr][c];
      else if (p.type === 'b' || p.type === 'q') {
        pst = (c >= 2 && c <= 5 && r >= 2 && r <= 5) ? 14 : 0;
      }
      const val = CHESS_VAL[p.type] + pst;
      score += p.color === aiColor ? val : -val;
    }
  }
  return score;
}

function orderChessMoves(board: (ChessPieceDTO | null)[][], moves: ChessMove[]): ChessMove[] {
  return [...moves].sort((a, b) => {
    const capA = board[a.to[0]][a.to[1]];
    const capB = board[b.to[0]][b.to[1]];
    const scoreA = (capA ? CHESS_VAL[capA.type] : 0) + (a.promotion ? 800 : 0);
    const scoreB = (capB ? CHESS_VAL[capB.type] : 0) + (b.promotion ? 800 : 0);
    return scoreB - scoreA;
  });
}

function minimaxChess(
  state: ChessCoreState,
  depth: number,
  alpha: number,
  beta: number,
  aiColor: ChessColor
): number {
  const moves = getLegalChessMoves(state);
  if (moves.length === 0) {
    if (isKingInCheck(state.board, state.turn)) {
      return state.turn === aiColor ? -50000 - depth : 50000 + depth;
    }
    return 0; // stalemate
  }
  if (depth <= 0) {
    return evaluateChessBoard(state.board, aiColor);
  }

  const ordered = orderChessMoves(state.board, moves);
  const maximizing = state.turn === aiColor;
  let best = maximizing ? -Infinity : Infinity;

  for (const m of ordered) {
    const { nextState } = applyRawChessMove(state, m);
    const val = minimaxChess(nextState, depth - 1, alpha, beta, aiColor);
    if (maximizing) {
      if (val > best) best = val;
      if (val > alpha) alpha = val;
    } else {
      if (val < best) best = val;
      if (val < beta) beta = val;
    }
    if (beta <= alpha) break;
  }
  return best;
}

export function chooseBestChessMove(state: ChessCoreState, hard: boolean): ChessMove | null {
  const moves = orderChessMoves(state.board, getLegalChessMoves(state));
  if (moves.length === 0) return null;

  const aiColor = state.turn;
  const depth = hard ? 3 : 1;
  const scored: { move: ChessMove; score: number }[] = [];

  for (const m of moves) {
    const { nextState } = applyRawChessMove(state, m);
    const score = minimaxChess(nextState, depth - 1, -Infinity, Infinity, aiColor);
    scored.push({ move: m, score });
  }

  scored.sort((a, b) => b.score - a.score);
  if (!hard && scored.length > 2) {
    // Easy mode chooses randomly from top 3 near-best moves
    const topSlice = scored.slice(0, Math.min(3, scored.length));
    return topSlice[Math.floor(Math.random() * topSlice.length)].move;
  }
  const bestScore = scored[0].score;
  const tied = scored.filter((s) => s.score === bestScore);
  return tied[Math.floor(Math.random() * tied.length)].move;
}

export interface ChessInternal extends ChessCoreState {
  kind: 'chess';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  lastMove: { from: [number, number]; to: [number, number]; notation: string } | null;
  inCheck: boolean;
  winnerSeat: number | 'draw' | null;
  endReason: string | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialChess(): ChessInternal {
  return {
    kind: 'chess',
    phase: 'waiting',
    activeSeats: [],
    ...createInitialChessState(),
    lastMove: null,
    inCheck: false,
    winnerSeat: null,
    endReason: null,
    lastEventText: 'Esperando al segundo jugador...',
    rematchVotes: new Set(),
  };
}

export function startChessMatch(game: ChessInternal, activeSeats: number[]): void {
  const init = createInitialChessState();
  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.board = init.board;
  game.turn = init.turn;
  game.castling = init.castling;
  game.enPassant = init.enPassant;
  game.halfMoveClock = init.halfMoveClock;
  game.moveCount = init.moveCount;
  game.capturedByWhite = [];
  game.capturedByBlack = [];
  game.lastMove = null;
  game.inCheck = false;
  game.winnerSeat = null;
  game.endReason = null;
  game.lastEventText = 'Partida iniciada · Mueven Blancas (J1)';
  game.rematchVotes.clear();
}

export function buildChessSnapshot(game: ChessInternal, seat: number): RoomGameSnapshot {
  const state: ChessPublicState = {
    phase: game.phase,
    board: cloneChessBoard(game.board),
    turnSeat: game.turn === 'w' ? 0 : 1,
    castling: { ...game.castling },
    enPassant: game.enPassant ? [...game.enPassant] : null,
    halfMoveClock: game.halfMoveClock,
    moveCount: game.moveCount,
    lastMove: game.lastMove
      ? {
          from: [...game.lastMove.from],
          to: [...game.lastMove.to],
          notation: game.lastMove.notation,
        }
      : null,
    inCheck: game.inCheck,
    capturedByWhite: [...game.capturedByWhite],
    capturedByBlack: [...game.capturedByBlack],
    winnerSeat: game.winnerSeat,
    endReason: game.endReason,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'chess', state };
}

export function handleChessMessage(
  game: ChessInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'chess:resign') {
    if (game.phase !== 'playing') return true;
    const otherSeat = seat === 0 ? 1 : 0;
    game.phase = 'finished';
    game.winnerSeat = otherSeat;
    game.endReason = `J${seat + 1} abandonó la partida`;
    game.lastEventText = `J${otherSeat + 1} gana por abandono de J${seat + 1}`;
    ctx.broadcast();
    return true;
  }

  if (msg.type !== 'chess:move') return false;
  const currentSeat = game.turn === 'w' ? 0 : 1;
  if (game.phase !== 'playing' || currentSeat !== seat) return true;

  const legal = getLegalChessMoves(game);
  const found = legal.find(
    (m) =>
      m.from[0] === msg.fromR &&
      m.from[1] === msg.fromC &&
      m.to[0] === msg.toR &&
      m.to[1] === msg.toC &&
      (!m.promotion || m.promotion === (msg.promotion ?? 'q'))
  );
  if (!found) {
    ctx.sendError(seat, 'Jugada ilegal en ajedrez.');
    return true;
  }

  const res = applyChessMove(game, found);
  game.board = res.nextState.board;
  game.turn = res.nextState.turn;
  game.castling = res.nextState.castling;
  game.enPassant = res.nextState.enPassant;
  game.halfMoveClock = res.nextState.halfMoveClock;
  game.moveCount = res.nextState.moveCount;
  game.capturedByWhite = res.nextState.capturedByWhite;
  game.capturedByBlack = res.nextState.capturedByBlack;
  game.inCheck = res.isCheck;
  game.lastMove = {
    from: [...found.from],
    to: [...found.to],
    notation: res.notation,
  };

  if (res.isCheckmate) {
    game.phase = 'finished';
    game.winnerSeat = seat;
    game.endReason = 'Jaque mate';
    game.lastEventText = `¡Jaque mate (${res.notation})! Gana J${seat + 1}`;
  } else if (res.isDraw) {
    game.phase = 'finished';
    game.winnerSeat = 'draw';
    game.endReason = res.drawReason ?? 'Tablas';
    game.lastEventText = `${res.drawReason ?? 'Tablas'} (${res.notation})`;
  } else {
    const nextSeat = game.turn === 'w' ? 0 : 1;
    const colorName = game.turn === 'w' ? 'Blancas' : 'Negras';
    game.lastEventText = `${res.notation}${res.isCheck ? ' · ¡Jaque!' : ''} · Turno de J${nextSeat + 1} (${colorName})`;
  }

  ctx.broadcast();
  return true;
}
