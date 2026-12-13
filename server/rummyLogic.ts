import type {
  ClientToServerMessage,
  RoomGameSnapshot,
  RummyColor,
  RummyMeldDTO,
  RummyPlayerDTO,
  RummyPublicState,
  RummyTileDTO,
} from './types.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';

function getRummySeatName(ctx: ExtraRoomCtx | undefined, s: number): string {
  return ctx?.seats[s]?.name?.trim() || `J${s + 1}`;
}

export const RUMMY_COLORS: readonly RummyColor[] = ['red', 'blue', 'amber', 'black'];

export interface RummyMeldAnalysis {
  valid: boolean;
  kind: 'group' | 'run' | null;
  points: number;
  orderedTiles: RummyTileDTO[];
  resolvedValues: number[];
  reason?: string;
}

export function createRummyDeck(): RummyTileDTO[] {
  const tiles: RummyTileDTO[] = [];
  for (const copy of [0, 1] as const) {
    for (const color of RUMMY_COLORS) {
      for (let num = 1; num <= 13; num++) {
        tiles.push({
          id: `${color}-${num}-${copy}`,
          color,
          num,
          isJoker: false,
        });
      }
    }
  }
  tiles.push({ id: 'joker-0', color: 'red', num: 0, isJoker: true });
  tiles.push({ id: 'joker-1', color: 'black', num: 0, isJoker: true });
  return shuffleRummyArray(tiles);
}

export function shuffleRummyArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function tilePenaltyPoints(tile: RummyTileDTO): number {
  return tile.isJoker ? 30 : tile.num;
}

export function rackPenaltyTotal(tiles: readonly RummyTileDTO[]): number {
  return tiles.reduce((sum, t) => sum + tilePenaltyPoints(t), 0);
}

export function analyzeRummyMeld(rawTiles: readonly RummyTileDTO[]): RummyMeldAnalysis {
  if (!Array.isArray(rawTiles) || rawTiles.length < 3 || rawTiles.length > 13) {
    return {
      valid: false,
      kind: null,
      points: 0,
      orderedTiles: [...(rawTiles || [])],
      resolvedValues: [],
      reason: 'Cada jugada requiere entre 3 y 13 fichas.',
    };
  }

  const reals = rawTiles.filter((t) => !t.isJoker);
  const jokers = rawTiles.filter((t) => t.isJoker);

  if (reals.length === 0) {
    return {
      valid: false,
      kind: null,
      points: 0,
      orderedTiles: [...rawTiles],
      resolvedValues: [],
      reason: 'No puedes jugar solo comodines.',
    };
  }

  // 1. Check Group (Trío o Cuarteto): 3 or 4 tiles, same number, all distinct colors
  if (rawTiles.length <= 4) {
    const targetNum = reals[0].num;
    const allSameNum = reals.every((t) => t.num === targetNum && t.num >= 1 && t.num <= 13);
    const seenColors = new Set<RummyColor>();
    let uniqueColors = true;
    for (const t of reals) {
      if (seenColors.has(t.color)) {
        uniqueColors = false;
        break;
      }
      seenColors.add(t.color);
    }
    if (allSameNum && uniqueColors) {
      const colorRank: Record<RummyColor, number> = { red: 0, blue: 1, amber: 2, black: 3 };
      const sortedReals = [...reals].sort(
        (a, b) => (colorRank[a.color as RummyColor] ?? 9) - (colorRank[b.color as RummyColor] ?? 9)
      );
      const ordered = [...sortedReals, ...jokers];
      return {
        valid: true,
        kind: 'group',
        points: targetNum * rawTiles.length,
        orderedTiles: ordered,
        resolvedValues: ordered.map(() => targetNum),
      };
    }
  }

  // 2. Check Run (Escalera): 3..13 tiles, same color, consecutive numbers 1..13
  const targetColor = reals[0].color;
  const allSameColor = reals.every((t) => t.color === targetColor);
  if (allSameColor) {
    const sortedReals = [...reals].sort((a, b) => a.num - b.num);
    let hasDuplicate = false;
    for (let i = 1; i < sortedReals.length; i++) {
      if (sortedReals[i].num === sortedReals[i - 1].num) {
        hasDuplicate = true;
        break;
      }
    }
    if (!hasDuplicate) {
      const minNum = sortedReals[0].num;
      const maxNum = sortedReals[sortedReals.length - 1].num;
      const span = maxNum - minNum + 1;
      // Total tiles needed to cover [minNum..maxNum] is span; remaining jokers can extend edges
      if (span <= rawTiles.length) {
        const internalGaps = span - sortedReals.length;
        let extraJokers = jokers.length - internalGaps;
        let startNum = minNum;
        let endNum = maxNum;

        // Extend upward first up to 13, then downward down to 1
        while (extraJokers > 0 && endNum < 13) {
          endNum += 1;
          extraJokers -= 1;
        }
        while (extraJokers > 0 && startNum > 1) {
          startNum -= 1;
          extraJokers -= 1;
        }

        if (extraJokers === 0 && startNum >= 1 && endNum <= 13 && endNum - startNum + 1 === rawTiles.length) {
          const realByNum = new Map<number, RummyTileDTO>();
          for (const t of sortedReals) realByNum.set(t.num, t);
          let jokerCursor = 0;
          const ordered: RummyTileDTO[] = [];
          const resolvedValues: number[] = [];
          let points = 0;
          for (let n = startNum; n <= endNum; n++) {
            const real = realByNum.get(n);
            if (real) {
              ordered.push(real);
            } else {
              ordered.push(jokers[jokerCursor++]);
            }
            resolvedValues.push(n);
            points += n;
          }
          return {
            valid: true,
            kind: 'run',
            points,
            orderedTiles: ordered,
            resolvedValues,
          };
        }
      }
    }
  }

  return {
    valid: false,
    kind: null,
    points: 0,
    orderedTiles: [...rawTiles],
    resolvedValues: [],
    reason: 'La combinación debe ser un trío/cuarteto del mismo número (colores distintos) o una escalera del mismo color.',
  };
}

export interface ValidateTurnCommitResult {
  ok: true;
  normalizedTable: RummyMeldDTO[];
  normalizedNextRack: RummyTileDTO[];
  pointsMeldedNew: number;
}

export interface ValidateTurnCommitError {
  ok: false;
  error: string;
}

export function validateRummyTurnCommit(params: {
  prevTable: readonly RummyMeldDTO[];
  prevRack: readonly RummyTileDTO[];
  hasOpened: boolean;
  proposedTable: readonly RummyMeldDTO[];
}): ValidateTurnCommitResult | ValidateTurnCommitError {
  const { prevTable, prevRack, hasOpened, proposedTable } = params;

  const prevTableIds = new Set<string>();
  const prevTileById = new Map<string, RummyTileDTO>();
  for (const meld of prevTable) {
    for (const tile of meld.tiles) {
      prevTableIds.add(tile.id);
      prevTileById.set(tile.id, tile);
    }
  }

  const prevRackIds = new Set<string>();
  for (const tile of prevRack) {
    prevRackIds.add(tile.id);
    prevTileById.set(tile.id, tile);
  }

  if (!Array.isArray(proposedTable) || proposedTable.length > 40) {
    return { ok: false, error: 'Estructura de mesa inválida.' };
  }

  const usedOnProposedTable = new Set<string>();
  const normalizedTable: RummyMeldDTO[] = [];

  for (let i = 0; i < proposedTable.length; i++) {
    const rawMeld = proposedTable[i];
    if (!rawMeld || !Array.isArray(rawMeld.tiles)) {
      return { ok: false, error: 'Grupo inválido en la mesa.' };
    }
    const canonicalInputTiles: RummyTileDTO[] = [];
    for (const t of rawMeld.tiles) {
      if (!t || typeof t.id !== 'string') {
        return { ok: false, error: 'Ficha desconocida.' };
      }
      const authoritativeTile = prevTileById.get(t.id);
      if (!authoritativeTile) {
        return { ok: false, error: 'Se detectó una ficha que no pertenece a esta partida.' };
      }
      if (usedOnProposedTable.has(t.id)) {
        return { ok: false, error: 'No puedes duplicar una ficha en la mesa.' };
      }
      usedOnProposedTable.add(t.id);
      canonicalInputTiles.push(authoritativeTile);
    }

    const analysis = analyzeRummyMeld(canonicalInputTiles);
    if (!analysis.valid) {
      return {
        ok: false,
        error: analysis.reason || 'Todas las combinaciones en la mesa deben ser válidas (mín. 3 fichas).',
      };
    }

    normalizedTable.push({
      id: typeof rawMeld.id === 'string' && rawMeld.id.trim() ? rawMeld.id.slice(0, 48) : `m-${Date.now()}-${i}`,
      tiles: analysis.orderedTiles,
    });
  }

  // Every previous table tile must stay on the table (cannot pocket table tiles!)
  for (const tableTileId of prevTableIds) {
    if (!usedOnProposedTable.has(tableTileId)) {
      return { ok: false, error: 'No puedes devolver fichas de la mesa a tu atril.' };
    }
  }

  // Player must place at least 1 tile from their rack onto the table
  let playedFromRackCount = 0;
  const normalizedNextRack: RummyTileDTO[] = [];
  for (const tile of prevRack) {
    if (usedOnProposedTable.has(tile.id)) {
      playedFromRackCount += 1;
    } else {
      normalizedNextRack.push(tile);
    }
  }

  if (playedFromRackCount === 0) {
    return { ok: false, error: 'Debes bajar al menos una ficha de tu atril o robar ficha.' };
  }

  let pointsMeldedNew = 0;

  if (!hasOpened) {
    // Check that all previous melds remain completely untouched on the table
    const signatureForMeld = (tiles: readonly RummyTileDTO[]) =>
      tiles.map((t) => t.id).sort().join('|');

    const proposedSigCounts = new Map<string, number>();
    for (const m of normalizedTable) {
      const sig = signatureForMeld(m.tiles);
      proposedSigCounts.set(sig, (proposedSigCounts.get(sig) ?? 0) + 1);
    }

    const untouchedMeldsMatched = new Map<string, number>();
    for (const prevMeld of prevTable) {
      const sig = signatureForMeld(prevMeld.tiles);
      const avail = proposedSigCounts.get(sig) ?? 0;
      const used = untouchedMeldsMatched.get(sig) ?? 0;
      if (used >= avail) {
        return {
          ok: false,
          error: 'Antes de abrir con 30+ puntos no puedes modificar los grupos que ya están en la mesa.',
        };
      }
      untouchedMeldsMatched.set(sig, used + 1);
    }

    // Sum points of new melds built purely from rack
    const remainingPrevSigs = new Map(untouchedMeldsMatched);
    for (const m of normalizedTable) {
      const sig = signatureForMeld(m.tiles);
      const prevLeft = remainingPrevSigs.get(sig) ?? 0;
      if (prevLeft > 0) {
        remainingPrevSigs.set(sig, prevLeft - 1);
        continue;
      }
      if (!m.tiles.every((t) => prevRackIds.has(t.id))) {
        return {
          ok: false,
          error: 'Tu jugada de apertura debe formarse únicamente con fichas de tu atril.',
        };
      }
      pointsMeldedNew += analyzeRummyMeld(m.tiles).points;
    }

    if (pointsMeldedNew < 30) {
      return {
        ok: false,
        error: `Para abrir necesitas al menos 30 puntos en tus nuevas jugadas (llevas ${pointsMeldedNew} pts).`,
      };
    }
  } else {
    // Verify sum of newly placed tiles approx for log feedback
    for (const tile of prevRack) {
      if (usedOnProposedTable.has(tile.id)) {
        pointsMeldedNew += tile.isJoker ? 10 : tile.num;
      }
    }
  }

  return {
    ok: true,
    normalizedTable,
    normalizedNextRack,
    pointsMeldedNew,
  };
}

// =========================================================================
// AI MOVE SOLVER (Used in Vs IA modes)
// =========================================================================

interface CandidateMeld {
  tiles: RummyTileDTO[];
  points: number;
  ids: Set<string>;
}

function generateRackCandidateMelds(rack: readonly RummyTileDTO[]): CandidateMeld[] {
  const candidates: CandidateMeld[] = [];
  const jokers = rack.filter((t) => t.isJoker);
  const reals = rack.filter((t) => !t.isJoker);

  // Groups by number (1..13)
  const byNum = new Map<number, RummyTileDTO[]>();
  for (const t of reals) {
    const list = byNum.get(t.num) ?? [];
    // Only keep one tile of each color for a single group
    if (!list.some((x) => x.color === t.color)) {
      list.push(t);
      byNum.set(t.num, list);
    }
  }
  for (const [num, distinct] of byNum.entries()) {
    if (distinct.length >= 3) {
      // 3-subsets and 4-set
      if (distinct.length === 3) {
        candidates.push({
          tiles: distinct,
          points: num * 3,
          ids: new Set(distinct.map((x) => x.id)),
        });
      } else if (distinct.length === 4) {
        candidates.push({
          tiles: distinct,
          points: num * 4,
          ids: new Set(distinct.map((x) => x.id)),
        });
        for (let skip = 0; skip < 4; skip++) {
          const sub = distinct.filter((_, idx) => idx !== skip);
          candidates.push({
            tiles: sub,
            points: num * 3,
            ids: new Set(sub.map((x) => x.id)),
          });
        }
      }
    }
    if (distinct.length === 2 && jokers.length >= 1) {
      const sub = [...distinct, jokers[0]];
      candidates.push({
        tiles: sub,
        points: num * 3,
        ids: new Set(sub.map((x) => x.id)),
      });
    }
  }

  // Runs by color
  for (const color of RUMMY_COLORS) {
    const colorTiles = reals
      .filter((t) => t.color === color)
      .sort((a, b) => a.num - b.num);
    // Deduplicate same num for building candidate runs
    const uniqueNumTiles: RummyTileDTO[] = [];
    for (const t of colorTiles) {
      if (uniqueNumTiles.length === 0 || uniqueNumTiles[uniqueNumTiles.length - 1].num !== t.num) {
        uniqueNumTiles.push(t);
      }
    }

    for (let i = 0; i < uniqueNumTiles.length; i++) {
      for (let j = i + 2; j < uniqueNumTiles.length; j++) {
        const slice = uniqueNumTiles.slice(i, j + 1);
        const span = slice[slice.length - 1].num - slice[0].num + 1;
        if (span === slice.length) {
          const a = analyzeRummyMeld(slice);
          if (a.valid) {
            candidates.push({
              tiles: a.orderedTiles,
              points: a.points,
              ids: new Set(a.orderedTiles.map((x) => x.id)),
            });
          }
        } else if (span - slice.length === 1 && jokers.length >= 1) {
          const withJoker = [...slice, jokers[0]];
          const a = analyzeRummyMeld(withJoker);
          if (a.valid) {
            candidates.push({
              tiles: a.orderedTiles,
              points: a.points,
              ids: new Set(a.orderedTiles.map((x) => x.id)),
            });
          }
        }
      }
      // 2 consecutive + 1 joker
      if (i + 1 < uniqueNumTiles.length && jokers.length >= 1) {
        const pair = [uniqueNumTiles[i], uniqueNumTiles[i + 1]];
        if (pair[1].num - pair[0].num <= 2) {
          const withJoker = [...pair, jokers[0]];
          const a = analyzeRummyMeld(withJoker);
          if (a.valid) {
            candidates.push({
              tiles: a.orderedTiles,
              points: a.points,
              ids: new Set(a.orderedTiles.map((x) => x.id)),
            });
          }
        }
      }
    }
  }

  // Prefer higher tile count, then higher points, avoiding wasting jokers unnecessarily
  return candidates.sort((a, b) => {
    const aHasJoker = a.tiles.some((t) => t.isJoker) ? 1 : 0;
    const bHasJoker = b.tiles.some((t) => t.isJoker) ? 1 : 0;
    if (b.tiles.length !== a.tiles.length) return b.tiles.length - a.tiles.length;
    if (aHasJoker !== bHasJoker) return aHasJoker - bHasJoker;
    return b.points - a.points;
  });
}

function selectBestDisjointMelds(candidates: readonly CandidateMeld[]): CandidateMeld[] {
  let bestCombo: CandidateMeld[] = [];
  let bestTileCount = 0;
  let bestPoints = 0;

  const limited = candidates.slice(0, 36);

  const dfs = (idx: number, used: Set<string>, picked: CandidateMeld[], tilesSum: number, ptsSum: number) => {
    if (tilesSum > bestTileCount || (tilesSum === bestTileCount && ptsSum > bestPoints)) {
      bestCombo = [...picked];
      bestTileCount = tilesSum;
      bestPoints = ptsSum;
    }
    if (idx >= limited.length) return;
    for (let i = idx; i < limited.length; i++) {
      const c = limited[i];
      let overlap = false;
      for (const id of c.ids) {
        if (used.has(id)) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      for (const id of c.ids) used.add(id);
      picked.push(c);
      dfs(i + 1, used, picked, tilesSum + c.tiles.length, ptsSum + c.points);
      picked.pop();
      for (const id of c.ids) used.delete(id);
    }
  };

  dfs(0, new Set<string>(), [], 0, 0);
  return bestCombo;
}

export interface AiRummyTurnPlan {
  action: 'play' | 'draw';
  nextTable: RummyMeldDTO[];
  nextRack: RummyTileDTO[];
  playedCount: number;
  pointsMelded: number;
}

export function findBestAiRummyTurn(params: {
  table: readonly RummyMeldDTO[];
  rack: readonly RummyTileDTO[];
  hasOpened: boolean;
}): AiRummyTurnPlan {
  const { table, rack, hasOpened } = params;
  const candidates = generateRackCandidateMelds(rack);
  const bestRackCombo = selectBestDisjointMelds(candidates);
  const comboPoints = bestRackCombo.reduce((s, c) => s + c.points, 0);

  if (!hasOpened) {
    if (bestRackCombo.length > 0 && comboPoints >= 30) {
      const usedIds = new Set<string>();
      const addedMelds: RummyMeldDTO[] = bestRackCombo.map((c, idx) => {
        c.ids.forEach((id) => usedIds.add(id));
        return {
          id: `ai-m-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          tiles: c.tiles,
        };
      });
      return {
        action: 'play',
        nextTable: [...table, ...addedMelds],
        nextRack: rack.filter((t) => !usedIds.has(t.id)),
        playedCount: usedIds.size,
        pointsMelded: comboPoints,
      };
    }
    return {
      action: 'draw',
      nextTable: [...table],
      nextRack: [...rack],
      playedCount: 0,
      pointsMelded: 0,
    };
  }

  // Already opened: play new disjoint melds from rack AND extend existing table melds
  let workingTable: RummyMeldDTO[] = table.map((m) => ({ id: m.id, tiles: [...m.tiles] }));
  const usedIds = new Set<string>();
  let totalPoints = 0;

  if (bestRackCombo.length > 0) {
    bestRackCombo.forEach((c, idx) => {
      c.ids.forEach((id) => usedIds.add(id));
      totalPoints += c.points;
      workingTable.push({
        id: `ai-m-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        tiles: c.tiles,
      });
    });
  }

  let remainingRack = rack.filter((t) => !usedIds.has(t.id));

  // Try extending existing table melds iteratively (e.g., 4,5,6 -> add 7, then 8)
  let extended = true;
  while (extended) {
    extended = false;
    for (let ri = 0; ri < remainingRack.length; ri++) {
      const tile = remainingRack[ri];
      if (tile.isJoker) continue; // save joker unless needed
      let placed = false;
      for (let mi = 0; mi < workingTable.length; mi++) {
        const attempt = [...workingTable[mi].tiles, tile];
        const check = analyzeRummyMeld(attempt);
        if (check.valid) {
          workingTable[mi] = { id: workingTable[mi].id, tiles: check.orderedTiles };
          totalPoints += tile.num;
          usedIds.add(tile.id);
          remainingRack.splice(ri, 1);
          placed = true;
          extended = true;
          break;
        }
      }
      if (placed) break;
    }
  }

  // If AI only had 1-2 tiles left and one is a joker that can close out onto any valid meld
  if (remainingRack.length <= 2 && remainingRack.some((t) => t.isJoker)) {
    for (let ri = 0; ri < remainingRack.length; ri++) {
      const tile = remainingRack[ri];
      for (let mi = 0; mi < workingTable.length; mi++) {
        const attempt = [...workingTable[mi].tiles, tile];
        const check = analyzeRummyMeld(attempt);
        if (check.valid) {
          workingTable[mi] = { id: workingTable[mi].id, tiles: check.orderedTiles };
          usedIds.add(tile.id);
          remainingRack.splice(ri, 1);
          extended = true;
          break;
        }
      }
      if (extended) break;
    }
  }

  if (usedIds.size > 0) {
    return {
      action: 'play',
      nextTable: workingTable,
      nextRack: remainingRack,
      playedCount: usedIds.size,
      pointsMelded: totalPoints,
    };
  }

  return {
    action: 'draw',
    nextTable: [...table],
    nextRack: [...rack],
    playedCount: 0,
    pointsMelded: 0,
  };
}

// =========================================================================
// ONLINE MULTIPLAYER ROOM ENGINE (2-4P)
// =========================================================================

export interface RummyInternal {
  kind: 'rummy';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  turnSeat: number;
  pool: RummyTileDTO[];
  table: RummyMeldDTO[];
  racks: Map<number, RummyTileDTO[]>;
  opened: Map<number, boolean>;
  consecutivePasses: number;
  lastEventText: string;
  winnerSeat: number | null;
  rematchVotes: Set<number>;
}

export function createInitialRummy(): RummyInternal {
  return {
    kind: 'rummy',
    phase: 'waiting',
    activeSeats: [],
    turnSeat: 0,
    pool: [],
    table: [],
    racks: new Map(),
    opened: new Map(),
    consecutivePasses: 0,
    lastEventText: 'Esperando jugadores (2–4J)...',
    winnerSeat: null,
    rematchVotes: new Set(),
  };
}

export function startRummyMatch(game: RummyInternal, activeSeats: number[]): void {
  const deck = createRummyDeck();
  const seats = [...activeSeats];
  game.phase = 'playing';
  game.activeSeats = seats;
  game.turnSeat = seats[0] ?? 0;
  game.table = [];
  game.racks = new Map();
  game.opened = new Map();
  game.consecutivePasses = 0;
  game.winnerSeat = null;
  game.rematchVotes = new Set();

  for (const s of seats) {
    game.racks.set(s, deck.splice(0, 14));
    game.opened.set(s, false);
  }
  game.pool = deck;
  game.lastEventText = `Partida iniciada (${seats.length} jugadores). Apertura mínima: 30 pts.`;
}

export function nextActiveRummySeat(game: RummyInternal, current: number): number {
  const idx = game.activeSeats.indexOf(current);
  if (idx === -1 || game.activeSeats.length === 0) return game.activeSeats[0] ?? 0;
  return game.activeSeats[(idx + 1) % game.activeSeats.length];
}

export function finishRummyByLowestPenalty(game: RummyInternal, ctx: ExtraRoomCtx, reason: string): void {
  let bestSeat = game.activeSeats[0] ?? 0;
  let bestPenalty = Infinity;
  for (const s of game.activeSeats) {
    const rack = game.racks.get(s) ?? [];
    const pen = rackPenaltyTotal(rack);
    if (pen < bestPenalty) {
      bestPenalty = pen;
      bestSeat = s;
    }
  }
  game.phase = 'finished';
  game.winnerSeat = bestSeat;
  game.lastEventText = `${reason} ¡${getRummySeatName(ctx, bestSeat)} gana con ${bestPenalty} pts restantes!`;
}

export function buildRummySnapshot(
  game: RummyInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const players: RummyPlayerDTO[] = game.activeSeats.map((s) => {
    const rack = game.racks.get(s) ?? [];
    return {
      seat: s,
      name: getRummySeatName(ctx, s),
      connected: Boolean(ctx.seats[s]?.connected),
      tileCount: rack.length,
      hasOpened: Boolean(game.opened.get(s)),
      penaltyPoints: game.phase === 'finished' ? rackPenaltyTotal(rack) : null,
    };
  });

  const payload: RummyPublicState = {
    phase: game.phase,
    mySeat: seat,
    turnSeat: game.turnSeat,
    poolCount: game.pool.length,
    table: game.table,
    myRack: game.racks.get(seat) ?? [],
    myHasOpened: Boolean(game.opened.get(seat)),
    players,
    lastEventText: game.lastEventText,
    winnerSeat: game.winnerSeat,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };

  return { gameId: 'rummy', state: payload };
}

export function handleRummyMessage(
  game: RummyInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (game.phase !== 'playing') return false;
  if (seat !== game.turnSeat) return false;

  if (msg.type === 'rummy:commit') {
    const myRack = game.racks.get(seat) ?? [];
    const hasOpened = Boolean(game.opened.get(seat));
    const check = validateRummyTurnCommit({
      prevTable: game.table,
      prevRack: myRack,
      hasOpened,
      proposedTable: msg.table,
    });

    if (!check.ok) {
      game.lastEventText = `${getRummySeatName(ctx, seat)}: ${check.error}`;
      return true;
    }

    const playedCount = myRack.length - check.normalizedNextRack.length;
    game.table = check.normalizedTable;
    game.racks.set(seat, check.normalizedNextRack);
    if (!hasOpened) game.opened.set(seat, true);
    game.consecutivePasses = 0;

    if (check.normalizedNextRack.length === 0) {
      game.phase = 'finished';
      game.winnerSeat = seat;
      game.lastEventText = `¡${getRummySeatName(ctx, seat)} vacía su atril y gana el Rummy!`;
      return true;
    }

    const nxt = nextActiveRummySeat(game, seat);
    game.turnSeat = nxt;
    game.lastEventText = !hasOpened
      ? `${getRummySeatName(ctx, seat)} abre la mesa con ${check.pointsMeldedNew} pts (${playedCount} fichas). Turno de ${getRummySeatName(ctx, nxt)}.`
      : `${getRummySeatName(ctx, seat)} bajó ${playedCount} ficha${playedCount > 1 ? 's' : ''}. Turno de ${getRummySeatName(ctx, nxt)}.`;
    return true;
  }

  if (msg.type === 'rummy:draw_pass') {
    const myRack = game.racks.get(seat) ?? [];
    if (game.pool.length > 0) {
      const drawn = game.pool.pop()!;
      game.racks.set(seat, [...myRack, drawn]);
      game.consecutivePasses = 0;
      const nxt = nextActiveRummySeat(game, seat);
      game.turnSeat = nxt;
      game.lastEventText = `${getRummySeatName(ctx, seat)} robó una ficha. Turno de ${getRummySeatName(ctx, nxt)}.`;
      return true;
    }

    game.consecutivePasses += 1;
    if (game.consecutivePasses >= game.activeSeats.length) {
      finishRummyByLowestPenalty(game, ctx, 'Pozo agotado y ronda sin jugadas.');
      return true;
    }
    const nxt = nextActiveRummySeat(game, seat);
    game.turnSeat = nxt;
    game.lastEventText = `${getRummySeatName(ctx, seat)} pasó turno (pozo vacío). Turno de ${getRummySeatName(ctx, nxt)}.`;
    return true;
  }

  return false;
}
