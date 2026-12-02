import type { ParchisColor, ParchisPlayerDTO, SeatIndex } from './types.ts';

// 68-square Spanish Parchis track (0-indexed: 0..67, representing squares 1..68)
// Safe squares (Seguros) 1-based: 5, 12, 17, 22, 29, 34, 39, 46, 51, 56, 63, 68
// 0-based safe indices: 4, 11, 16, 21, 28, 33, 38, 45, 50, 55, 62, 67
export const PARCHIS_SAFE_SQUARES = new Set<number>([
  4, 11, 16, 21, 28, 33, 38, 45, 50, 55, 62, 67,
]);

export const PARCHIS_START_SQUARE: Record<ParchisColor, number> = {
  yellow: 4,  // casilla 5
  blue: 21,   // casilla 22
  red: 38,    // casilla 39
  green: 55,  // casilla 56
};

// Entry square into the final 7-tile pasillo (meta = 107)
export const PARCHIS_GATE_SQUARE: Record<ParchisColor, number> = {
  yellow: 67, // casilla 68
  blue: 16,   // casilla 17
  red: 33,    // casilla 34
  green: 50,  // casilla 51
};

export const PARCHIS_COLOR_LABELS: Record<ParchisColor, string> = {
  red: 'Rojo',
  green: 'Verde',
  yellow: 'Amarillo',
  blue: 'Azul',
};

export const PARCHIS_COLORS_ORDER: ParchisColor[] = ['red', 'green', 'yellow', 'blue'];

export function createInitialParchisPlayers(activeSeats: SeatIndex[]): ParchisPlayerDTO[] {
  // For 2 players, place on opposite corners (Rojo & Amarillo)
  const twoPlayerColors: Record<number, ParchisColor> = { 0: 'red', 1: 'yellow' };
  const activeSet = new Set(activeSeats);

  return ([0, 1, 2, 3] as SeatIndex[]).map((seat) => {
    const color: ParchisColor =
      activeSeats.length === 2
        ? twoPlayerColors[seat] ?? PARCHIS_COLORS_ORDER[seat]
        : PARCHIS_COLORS_ORDER[seat];
    return {
      seat,
      active: activeSet.has(seat),
      connected: activeSet.has(seat),
      color,
      pieces: [
        { id: 0, pos: -1 },
        { id: 1, pos: -1 },
        { id: 2, pos: -1 },
        { id: 3, pos: -1 },
      ],
      finishedCount: 0,
    };
  });
}

export function getTrackOccupancy(players: ParchisPlayerDTO[], trackPos: number): {
  playerSeat: SeatIndex;
  color: ParchisColor;
  pieceId: number;
}[] {
  const res: { playerSeat: SeatIndex; color: ParchisColor; pieceId: number }[] = [];
  if (trackPos < 0 || trackPos > 67) return res;
  for (const pl of players) {
    if (!pl.active) continue;
    for (const pc of pl.pieces) {
      if (pc.pos === trackPos) {
        res.push({ playerSeat: pl.seat, color: pl.color, pieceId: pc.id });
      }
    }
  }
  return res;
}

export function isTrackBarrier(players: ParchisPlayerDTO[], trackPos: number): boolean {
  if (trackPos < 0 || trackPos > 67) return false;
  return getTrackOccupancy(players, trackPos).length >= 2;
}

export function computeSingleStepPos(color: ParchisColor, pos: number): number | null {
  if (pos < 0 || pos === 107) return null;
  if (pos >= 100) {
    return pos < 107 ? pos + 1 : null;
  }
  const gate = PARCHIS_GATE_SQUARE[color];
  if (pos === gate) {
    return 100; // first pasillo square
  }
  return (pos + 1) % 68;
}

export function simulateParchisMove(
  players: ParchisPlayerDTO[],
  seat: SeatIndex,
  pieceId: number,
  steps: number
): { valid: boolean; targetPos: number; capture: { seat: SeatIndex; pieceId: number } | null; reachedGoal: boolean } {
  const player = players.find((p) => p.seat === seat);
  if (!player || !player.active) {
    return { valid: false, targetPos: -1, capture: null, reachedGoal: false };
  }
  const piece = player.pieces.find((pc) => pc.id === pieceId);
  if (!piece || piece.pos === 107) {
    return { valid: false, targetPos: -1, capture: null, reachedGoal: false };
  }

  // Exiting home base on a 5
  if (piece.pos === -1) {
    if (steps !== 5) {
      return { valid: false, targetPos: -1, capture: null, reachedGoal: false };
    }
    const startSq = PARCHIS_START_SQUARE[player.color];
    const occ = getTrackOccupancy(players, startSq);
    if (occ.length >= 2) {
      return { valid: false, targetPos: -1, capture: null, reachedGoal: false };
    }
    // Check if an opponent occupies start square alone -> capture on exit
    const opp = occ.find((o) => o.playerSeat !== seat) ?? null;
    return {
      valid: true,
      targetPos: startSq,
      capture: opp ? { seat: opp.playerSeat, pieceId: opp.pieceId } : null,
      reachedGoal: false,
    };
  }

  let cur = piece.pos;
  for (let s = 1; s <= steps; s++) {
    const next = computeSingleStepPos(player.color, cur);
    if (next === null) {
      return { valid: false, targetPos: -1, capture: null, reachedGoal: false };
    }
    // Check barrier on main track
    if (next >= 0 && next <= 67) {
      if (isTrackBarrier(players, next)) {
        return { valid: false, targetPos: -1, capture: null, reachedGoal: false };
      }
    } else if (next >= 100 && next <= 106) {
      // Max 2 pieces of same color in a pasillo square
      const pasilloOcc = player.pieces.filter((pc) => pc.pos === next).length;
      if (pasilloOcc >= 2) {
        return { valid: false, targetPos: -1, capture: null, reachedGoal: false };
      }
    }
    cur = next;
  }

  // Determine capture if landing on non-safe track square occupied by 1 enemy
  let capture: { seat: SeatIndex; pieceId: number } | null = null;
  if (cur >= 0 && cur <= 67 && !PARCHIS_SAFE_SQUARES.has(cur)) {
    const occ = getTrackOccupancy(players, cur);
    if (occ.length === 1 && occ[0].playerSeat !== seat) {
      capture = { seat: occ[0].playerSeat, pieceId: occ[0].pieceId };
    }
  }

  return {
    valid: true,
    targetPos: cur,
    capture,
    reachedGoal: cur === 107,
  };
}

export function getMovablePieceIds(
  players: ParchisPlayerDTO[],
  seat: SeatIndex,
  rawDice: number,
  bonusSteps: number
): { movableIds: number[]; effectiveSteps: number } {
  const player = players.find((p) => p.seat === seat);
  if (!player || !player.active) return { movableIds: [], effectiveSteps: rawDice };

  if (bonusSteps > 0) {
    const movableIds = player.pieces
      .filter((pc) => pc.pos >= 0 && pc.pos < 107 && simulateParchisMove(players, seat, pc.id, bonusSteps).valid)
      .map((pc) => pc.id);
    return { movableIds, effectiveSteps: bonusSteps };
  }

  const allOut = player.pieces.every((pc) => pc.pos !== -1);
  const effectiveSteps = rawDice === 6 && allOut ? 7 : rawDice;

  // Forced barrier break on 6 if player has a same-color barrier and at least one can move
  const posCounts = new Map<number, number[]>();
  for (const pc of player.pieces) {
    if (pc.pos >= 0 && pc.pos <= 67) {
      const list = posCounts.get(pc.pos) || [];
      list.push(pc.id);
      posCounts.set(pc.pos, list);
    }
  }

  if (rawDice === 6) {
    const barrierIds: number[] = [];
    for (const ids of posCounts.values()) {
      if (ids.length >= 2) {
        for (const id of ids) {
          if (simulateParchisMove(players, seat, id, effectiveSteps).valid) {
            barrierIds.push(id);
          }
        }
      }
    }
    if (barrierIds.length > 0) {
      return { movableIds: barrierIds, effectiveSteps };
    }
  }

  // Forced exit from Casa on 5 if start square isn't blocked by 2 own pieces (or full)
  if (rawDice === 5) {
    const homePieces = player.pieces.filter((pc) => pc.pos === -1);
    const startSq = PARCHIS_START_SQUARE[player.color];
    const startOcc = getTrackOccupancy(players, startSq);
    if (homePieces.length > 0 && startOcc.length < 2) {
      return { movableIds: [homePieces[0].id], effectiveSteps: 5 };
    }
  }

  const movableIds = player.pieces
    .filter((pc) => simulateParchisMove(players, seat, pc.id, effectiveSteps).valid)
    .map((pc) => pc.id);

  return { movableIds, effectiveSteps };
}
