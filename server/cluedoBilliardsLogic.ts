import {
  cloneBalls,
  createInitialRack,
  isCueBallPositionValid,
  resolveEightBallShot,
  simulateBilliardsShot,
} from './billiardsPhysics.ts';
import type {
  BilliardsBallDTO,
  BilliardsGroup,
  BilliardsPublicState,
  BilliardsShotRecord,
  ClientToServerMessage,
  CluedoCardDTO,
  CluedoPendingSuggestion,
  CluedoPublicState,
  CluedoRoomId,
  CluedoSecretClueDTO,
  CluedoSuspectId,
  CluedoWeaponId,
  RoomGameSnapshot,
} from './types.ts';

interface CluedoRoomCtx {
  seats: ({ connected: boolean; name?: string } | null)[];
  broadcast: () => void;
  sendError: (seat: number, message: string) => void;
  setNotice: (text: string | null) => void;
  addInterval: (fn: () => void, ms: number) => void;
  addTimeout: (fn: () => void, ms: number) => void;
  clearLoops: () => void;
}

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ==================== CLUEDO CONSTANTS & BOARD ====================

export const CLUEDO_BOARD_SIZE = 11;

export const CLUEDO_SUSPECTS: {
  id: CluedoSuspectId;
  name: string;
  color: string;
  startR: number;
  startC: number;
}[] = [
  { id: 'scarlett', name: 'Srta. Escarlata', color: '#dc2626', startR: 0, startC: 3 },
  { id: 'mustard', name: 'Coronel Rubio', color: '#ca8a04', startR: 3, startC: 10 },
  { id: 'white', name: 'Sra. Blanco', color: '#e5e5e5', startR: 7, startC: 10 },
  { id: 'green', name: 'Sr. Prado', color: '#16a34a', startR: 10, startC: 7 },
  { id: 'peacock', name: 'Sra. Celeste', color: '#2563eb', startR: 10, startC: 3 },
  { id: 'plum', name: 'Profesor Mora', color: '#9333ea', startR: 3, startC: 0 },
];

export const CLUEDO_WEAPONS: { id: CluedoWeaponId; name: string }[] = [
  { id: 'candlestick', name: 'Candelabro' },
  { id: 'dagger', name: 'Puñal' },
  { id: 'pipe', name: 'Tubería' },
  { id: 'revolver', name: 'Revólver' },
  { id: 'rope', name: 'Cuerda' },
  { id: 'wrench', name: 'Llave Inglesa' },
];

export interface CluedoRoomMeta {
  id: CluedoRoomId;
  name: string;
  rMin: number;
  rMax: number;
  cMin: number;
  cMax: number;
  centerR: number;
  centerC: number;
  doors: [number, number][]; // corridor coordinates right outside the room
  passageTo?: CluedoRoomId;
}

export const CLUEDO_ROOMS: CluedoRoomMeta[] = [
  {
    id: 'kitchen',
    name: 'Cocina',
    rMin: 0,
    rMax: 2,
    cMin: 0,
    cMax: 2,
    centerR: 1,
    centerC: 1,
    doors: [
      [3, 1],
      [1, 3],
    ],
    passageTo: 'study',
  },
  {
    id: 'ballroom',
    name: 'Salón de Baile',
    rMin: 0,
    rMax: 2,
    cMin: 4,
    cMax: 6,
    centerR: 1,
    centerC: 5,
    doors: [
      [3, 5],
      [1, 3],
      [1, 7],
    ],
  },
  {
    id: 'conservatory',
    name: 'Invernadero',
    rMin: 0,
    rMax: 2,
    cMin: 8,
    cMax: 10,
    centerR: 1,
    centerC: 9,
    doors: [
      [3, 9],
      [1, 7],
    ],
    passageTo: 'lounge',
  },
  {
    id: 'dining',
    name: 'Comedor',
    rMin: 4,
    rMax: 6,
    cMin: 0,
    cMax: 2,
    centerR: 5,
    centerC: 1,
    doors: [
      [3, 1],
      [5, 3],
      [7, 1],
    ],
  },
  {
    id: 'hall',
    name: 'Vestíbulo',
    rMin: 4,
    rMax: 6,
    cMin: 4,
    cMax: 6,
    centerR: 5,
    centerC: 5,
    doors: [
      [3, 5],
      [5, 3],
      [5, 7],
      [7, 5],
    ],
  },
  {
    id: 'billiard',
    name: 'Sala de Billar',
    rMin: 4,
    rMax: 6,
    cMin: 8,
    cMax: 10,
    centerR: 5,
    centerC: 9,
    doors: [
      [3, 9],
      [5, 7],
      [7, 9],
    ],
  },
  {
    id: 'lounge',
    name: 'Salón',
    rMin: 8,
    rMax: 10,
    cMin: 0,
    cMax: 2,
    centerR: 9,
    centerC: 1,
    doors: [
      [7, 1],
      [9, 3],
    ],
    passageTo: 'conservatory',
  },
  {
    id: 'library',
    name: 'Biblioteca',
    rMin: 8,
    rMax: 10,
    cMin: 4,
    cMax: 6,
    centerR: 9,
    centerC: 5,
    doors: [
      [7, 5],
      [9, 3],
      [9, 7],
    ],
  },
  {
    id: 'study',
    name: 'Estudio',
    rMin: 8,
    rMax: 10,
    cMin: 8,
    cMax: 10,
    centerR: 9,
    centerC: 9,
    doors: [
      [7, 9],
      [9, 7],
    ],
    passageTo: 'kitchen',
  },
];

export function getCluedoRoomMeta(roomId: CluedoRoomId): CluedoRoomMeta {
  return CLUEDO_ROOMS.find((r) => r.id === roomId)!;
}

export function getCluedoCellRoom(r: number, c: number): CluedoRoomId | null {
  for (const room of CLUEDO_ROOMS) {
    if (r >= room.rMin && r <= room.rMax && c >= room.cMin && c <= room.cMax) {
      return room.id;
    }
  }
  return null;
}

export function isCluedoCorridor(r: number, c: number): boolean {
  if (r < 0 || r >= CLUEDO_BOARD_SIZE || c < 0 || c >= CLUEDO_BOARD_SIZE) return false;
  return r === 3 || r === 7 || c === 3 || c === 7;
}

export function getCluedoCardName(id: string): string {
  const s = CLUEDO_SUSPECTS.find((x) => x.id === id);
  if (s) return s.name;
  const w = CLUEDO_WEAPONS.find((x) => x.id === id);
  if (w) return w.name;
  const r = CLUEDO_ROOMS.find((x) => x.id === id);
  if (r) return r.name;
  return id;
}

export function computeCluedoReachable(
  startR: number,
  startC: number,
  startRoomId: CluedoRoomId | null,
  steps: number,
  occupiedCorridorKeys: Set<string>
): { corridorCells: Set<string>; rooms: Set<CluedoRoomId> } {
  const corridorCells = new Set<string>();
  const rooms = new Set<CluedoRoomId>();
  if (steps <= 0) return { corridorCells, rooms };

  const visitedDist = new Map<string, number>();
  const queue: { r: number; c: number; dist: number }[] = [];

  if (startRoomId) {
    const meta = getCluedoRoomMeta(startRoomId);
    for (const [dr, dc] of meta.doors) {
      const k = `${dr},${dc}`;
      visitedDist.set(k, 1);
      queue.push({ r: dr, c: dc, dist: 1 });
      if (!occupiedCorridorKeys.has(k)) {
        corridorCells.add(k);
      }
    }
  } else {
    const k0 = `${startR},${startC}`;
    visitedDist.set(k0, 0);
    queue.push({ r: startR, c: startC, dist: 0 });
  }

  let head = 0;
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.dist >= steps) continue;

    // Can step from current corridor cell into any adjacent doorway room
    for (const room of CLUEDO_ROOMS) {
      if (room.id === startRoomId) continue;
      if (room.doors.some(([dr, dc]) => dr === cur.r && dc === cur.c)) {
        rooms.add(room.id);
      }
    }

    // Step along orthogonal corridors
    for (const [dr, dc] of dirs) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (!isCluedoCorridor(nr, nc)) continue;
      const key = `${nr},${nc}`;
      const nd = cur.dist + 1;
      const prev = visitedDist.get(key);
      if (prev !== undefined && prev <= nd) continue;
      visitedDist.set(key, nd);
      queue.push({ r: nr, c: nc, dist: nd });
      if (!occupiedCorridorKeys.has(key)) {
        corridorCells.add(key);
      }
    }
  }

  return { corridorCells, rooms };
}

// ==================== CLUEDO SERVER ENGINE ====================

interface CluedoInternalPlayer {
  seat: number;
  suspectId: CluedoSuspectId;
  eliminated: boolean;
  r: number;
  c: number;
  roomId: CluedoRoomId | null;
  pulledIntoRoom: boolean;
  cards: CluedoCardDTO[];
}

export interface CluedoInternal {
  kind: 'cluedo';
  phase: 'waiting' | 'roll' | 'move' | 'action' | 'refuting' | 'finished';
  activeSeats: number[];
  seatNames: string[];
  turnSeat: number;
  round: number;
  dice: [number, number] | null;
  stepsLeft: number;
  suggestedThisTurn: boolean;
  players: Map<number, CluedoInternalPlayer>;
  suspectPositions: Record<CluedoSuspectId, { r: number; c: number; roomId: CluedoRoomId | null }>;
  secretCluesBySeat: Map<number, CluedoSecretClueDTO[]>;
  pendingSuggestion: CluedoPendingSuggestion | null;
  solution: {
    suspect: CluedoSuspectId;
    weapon: CluedoWeaponId;
    room: CluedoRoomId;
  };
  log: string[];
  lastEventText: string;
  winnerSeat: number | null;
  rematchVotes: Set<number>;
}

export function createInitialCluedo(): CluedoInternal {
  const suspectPositions = {} as CluedoInternal['suspectPositions'];
  for (const s of CLUEDO_SUSPECTS) {
    suspectPositions[s.id] = { r: s.startR, c: s.startC, roomId: null };
  }
  return {
    kind: 'cluedo',
    phase: 'waiting',
    activeSeats: [],
    seatNames: [],
    turnSeat: 0,
    round: 1,
    dice: null,
    stepsLeft: 0,
    suggestedThisTurn: false,
    players: new Map(),
    suspectPositions,
    secretCluesBySeat: new Map(),
    pendingSuggestion: null,
    solution: { suspect: 'scarlett', weapon: 'candlestick', room: 'kitchen' },
    log: [],
    lastEventText: 'Esperando entre 2 y 6 jugadores...',
    winnerSeat: null,
    rematchVotes: new Set(),
  };
}

export function getCluedoSeatName(g: CluedoInternal, seat: number, ctx?: CluedoRoomCtx): string {
  return ctx?.seats?.[seat]?.name || g.seatNames[seat] || `Jugador ${seat + 1}`;
}

export function startCluedoMatch(
  g: CluedoInternal,
  activeSeats: number[],
  ctx: CluedoRoomCtx
): void {
  g.activeSeats = [...activeSeats];
  g.seatNames = [];
  for (let s = 0; s < 6; s++) {
    g.seatNames[s] = ctx.seats[s]?.name || `Jugador ${s + 1}`;
  }

  const suspects = shuffleArr(CLUEDO_SUSPECTS);
  const weapons = shuffleArr(CLUEDO_WEAPONS);
  const rooms = shuffleArr(CLUEDO_ROOMS);

  const solSuspect = suspects[0];
  const solWeapon = weapons[0];
  const solRoom = rooms[0];
  g.solution = {
    suspect: solSuspect.id,
    weapon: solWeapon.id,
    room: solRoom.id,
  };

  const remainingCards: CluedoCardDTO[] = shuffleArr([
    ...suspects.slice(1).map((s) => ({ id: s.id, category: 'suspect' as const, name: s.name })),
    ...weapons.slice(1).map((w) => ({ id: w.id, category: 'weapon' as const, name: w.name })),
    ...rooms.slice(1).map((r) => ({ id: r.id, category: 'room' as const, name: r.name })),
  ]);

  g.players.clear();
  g.secretCluesBySeat.clear();
  for (const s of CLUEDO_SUSPECTS) {
    g.suspectPositions[s.id] = { r: s.startR, c: s.startC, roomId: null };
  }

  // Assign suspects in classic character order to seats
  activeSeats.forEach((seat, idx) => {
    const sus = CLUEDO_SUSPECTS[idx % CLUEDO_SUSPECTS.length];
    g.players.set(seat, {
      seat,
      suspectId: sus.id,
      eliminated: false,
      r: sus.startR,
      c: sus.startC,
      roomId: null,
      pulledIntoRoom: false,
      cards: [],
    });
    g.secretCluesBySeat.set(seat, []);
  });

  // Deal 18 cards evenly clockwise
  remainingCards.forEach((card, i) => {
    const targetSeat = activeSeats[i % activeSeats.length];
    g.players.get(targetSeat)!.cards.push(card);
  });

  g.phase = 'roll';
  g.turnSeat = activeSeats[0] ?? 0;
  g.round = 1;
  g.dice = null;
  g.stepsLeft = 0;
  g.suggestedThisTurn = false;
  g.pendingSuggestion = null;
  g.winnerSeat = null;
  g.rematchVotes.clear();
  const starterName = getCluedoSeatName(g, g.turnSeat, ctx);
  g.lastEventText = `¡El misterio ha comenzado! Turno de ${starterName}.`;
  g.log = [`Cartas repartidas entre ${activeSeats.length} detectives. Turno de ${starterName}.`];
}

export function pushCluedoLog(g: CluedoInternal, line: string): void {
  g.log.unshift(line);
  if (g.log.length > 24) g.log.length = 24;
  g.lastEventText = line;
}

export function advanceCluedoTurn(g: CluedoInternal, ctx?: CluedoRoomCtx): void {
  const active = g.activeSeats.filter((s) => {
    const p = g.players.get(s);
    return p && !p.eliminated;
  });
  if (active.length === 0) {
    g.phase = 'finished';
    g.winnerSeat = null;
    pushCluedoLog(g, 'Todos los detectives fallaron su acusación. ¡El crimen queda sin resolver!');
    return;
  }
  const curIdx = g.activeSeats.indexOf(g.turnSeat);
  for (let offset = 1; offset <= g.activeSeats.length; offset++) {
    const nextIdx = (curIdx + offset) % g.activeSeats.length;
    const candidateSeat = g.activeSeats[nextIdx];
    const p = g.players.get(candidateSeat);
    if (p && !p.eliminated) {
      if (nextIdx <= curIdx) g.round++;
      g.turnSeat = candidateSeat;
      g.phase = 'roll';
      g.dice = null;
      g.stepsLeft = 0;
      g.suggestedThisTurn = false;
      g.pendingSuggestion = null;
      const name = getCluedoSeatName(g, candidateSeat, ctx);
      pushCluedoLog(g, `Turno de ${name} (${getCluedoCardName(p.suspectId)}).`);
      return;
    }
  }
}

export function buildCluedoSnapshot(
  g: CluedoInternal,
  seat: number,
  ctx: CluedoRoomCtx
): RoomGameSnapshot {
  const me = g.players.get(seat);
  const hostSeat = g.activeSeats[0] ?? 0;

  let refuteCandidateIds: string[] = [];
  if (
    g.phase === 'refuting' &&
    g.pendingSuggestion &&
    g.pendingSuggestion.refuterSeat === seat &&
    me
  ) {
    const { suspect, weapon, room } = g.pendingSuggestion;
    refuteCandidateIds = me.cards
      .filter((c) => c.id === suspect || c.id === weapon || c.id === room)
      .map((c) => c.id);
  }

  const players = g.activeSeats
    .map((s) => {
      const p = g.players.get(s);
      if (!p) return null;
      return {
        seat: p.seat,
        name: getCluedoSeatName(g, s, ctx),
        suspectId: p.suspectId,
        connected: Boolean(ctx.seats[s]?.connected),
        eliminated: p.eliminated,
        r: p.r,
        c: p.c,
        roomId: p.roomId,
        pulledIntoRoom: p.pulledIntoRoom,
        cardCount: p.cards.length,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const state: CluedoPublicState = {
    phase: g.phase,
    mySeat: seat,
    hostSeat,
    turnSeat: g.turnSeat,
    round: g.round,
    dice: g.dice,
    stepsLeft: g.stepsLeft,
    suggestedThisTurn: g.suggestedThisTurn,
    myCards: me ? me.cards : [],
    mySecretClues: g.secretCluesBySeat.get(seat) || [],
    suspectPositions: { ...g.suspectPositions },
    players,
    pendingSuggestion: g.pendingSuggestion,
    refuteCandidateIds,
    solution: g.phase === 'finished' ? g.solution : null,
    log: g.log,
    lastEventText: g.lastEventText,
    winnerSeat: g.winnerSeat,
    rematchVotes: g.rematchVotes.size,
    myRematchVoted: g.rematchVotes.has(seat),
  };

  return { gameId: 'cluedo', state };
}

export function handleCluedoMessage(
  g: CluedoInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: CluedoRoomCtx
): boolean {
  if (g.phase === 'waiting' || g.phase === 'finished') return false;

  if (msg.type === 'cluedo:refute') {
    if (
      g.phase !== 'refuting' ||
      !g.pendingSuggestion ||
      g.pendingSuggestion.refuterSeat !== seat
    ) {
      return false;
    }
    const refuter = g.players.get(seat);
    if (!refuter) return false;
    const { bySeat, suspect, weapon, room } = g.pendingSuggestion;
    const card = refuter.cards.find(
      (c) =>
        c.id === msg.cardId && (c.id === suspect || c.id === weapon || c.id === room)
    );
    if (!card) {
      ctx.sendError(seat, 'Carta de refutación no válida.');
      return false;
    }
    const clues = g.secretCluesBySeat.get(bySeat) || [];
    clues.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fromSeat: seat,
      fromName: getCluedoSeatName(g, seat, ctx),
      card,
      round: g.round,
    });
    g.secretCluesBySeat.set(bySeat, clues);
    const refName = getCluedoSeatName(g, seat, ctx);
    const sugName = getCluedoSeatName(g, bySeat, ctx);
    pushCluedoLog(g, `${refName} mostró una pista en secreto a ${sugName}.`);
    g.pendingSuggestion = null;
    g.phase = 'action';
    ctx.broadcast();
    return true;
  }

  // All other actions belong to the current turnSeat (must not be eliminated)
  const actor = g.players.get(seat);
  if (!actor || actor.eliminated || g.turnSeat !== seat) return false;

  if (msg.type === 'cluedo:roll') {
    if (g.phase !== 'roll') return false;
    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    g.dice = [d1, d2];
    g.stepsLeft = d1 + d2;
    actor.pulledIntoRoom = false;
    g.phase = 'move';
    const name = getCluedoSeatName(g, seat, ctx);
    pushCluedoLog(g, `${name} sacó ${d1 + d2} (${d1}+${d2}).`);
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'cluedo:move') {
    if (msg.usePassage) {
      if (g.phase !== 'roll' && g.phase !== 'move') return false;
      if (!actor.roomId) return false;
      const meta = getCluedoRoomMeta(actor.roomId);
      if (!meta.passageTo) return false;
      const destMeta = getCluedoRoomMeta(meta.passageTo);
      actor.r = destMeta.centerR;
      actor.c = destMeta.centerC;
      actor.roomId = destMeta.id;
      actor.pulledIntoRoom = false;
      g.suspectPositions[actor.suspectId] = { r: actor.r, c: actor.c, roomId: actor.roomId };
      g.stepsLeft = 0;
      g.phase = 'action';
      pushCluedoLog(
        g,
        `${getCluedoSeatName(g, seat, ctx)} usó el pasadizo secreto hacia ${destMeta.name}.`
      );
      ctx.broadcast();
      return true;
    }

    if (g.phase !== 'move') return false;
    const occupied = new Set<string>();
    for (const p of g.players.values()) {
      if (p.seat !== seat && p.roomId === null) {
        occupied.add(`${p.r},${p.c}`);
      }
    }
    const reach = computeCluedoReachable(
      actor.r,
      actor.c,
      actor.roomId,
      g.stepsLeft,
      occupied
    );
    const targetRoom = getCluedoCellRoom(msg.r, msg.c);
    if (targetRoom) {
      if (!reach.rooms.has(targetRoom)) {
        ctx.sendError(seat, 'Esa estancia no está a tu alcance con esta tirada.');
        return false;
      }
      const meta = getCluedoRoomMeta(targetRoom);
      actor.r = meta.centerR;
      actor.c = meta.centerC;
      actor.roomId = targetRoom;
      actor.pulledIntoRoom = false;
      g.suspectPositions[actor.suspectId] = { r: actor.r, c: actor.c, roomId: targetRoom };
      g.stepsLeft = 0;
      g.phase = 'action';
      pushCluedoLog(g, `${getCluedoSeatName(g, seat, ctx)} entró en ${meta.name}.`);
      ctx.broadcast();
      return true;
    }

    const key = `${msg.r},${msg.c}`;
    if (!reach.corridorCells.has(key)) {
      ctx.sendError(seat, 'Casilla fuera de alcance.');
      return false;
    }
    actor.r = msg.r;
    actor.c = msg.c;
    actor.roomId = null;
    actor.pulledIntoRoom = false;
    g.suspectPositions[actor.suspectId] = { r: actor.r, c: actor.c, roomId: null };
    g.stepsLeft = 0;
    g.phase = 'action';
    pushCluedoLog(g, `${getCluedoSeatName(g, seat, ctx)} avanzó por el pasillo.`);
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'cluedo:suggest') {
    const canSuggestNow =
      (g.phase === 'action' || (g.phase === 'roll' && actor.pulledIntoRoom)) &&
      actor.roomId !== null &&
      !g.suggestedThisTurn;
    if (!canSuggestNow || !actor.roomId) return false;
    if (
      !CLUEDO_SUSPECTS.some((s) => s.id === msg.suspect) ||
      !CLUEDO_WEAPONS.some((w) => w.id === msg.weapon)
    ) {
      return false;
    }

    const roomMeta = getCluedoRoomMeta(actor.roomId);
    g.suggestedThisTurn = true;
    actor.pulledIntoRoom = false;

    // Summon suspect token (and any player using that suspect) to the room
    g.suspectPositions[msg.suspect] = {
      r: roomMeta.centerR,
      c: roomMeta.centerC,
      roomId: roomMeta.id,
    };
    for (const p of g.players.values()) {
      if (p.suspectId === msg.suspect && p.seat !== seat) {
        p.r = roomMeta.centerR;
        p.c = roomMeta.centerC;
        p.roomId = roomMeta.id;
        p.pulledIntoRoom = true;
      }
    }

    const actorName = getCluedoSeatName(g, seat, ctx);
    const susName = getCluedoCardName(msg.suspect);
    const wpnName = getCluedoCardName(msg.weapon);

    // Search clockwise for first player holding any of the 3 cards
    const curIdx = g.activeSeats.indexOf(seat);
    let refuterSeat: number | null = null;
    for (let offset = 1; offset < g.activeSeats.length; offset++) {
      const checkSeat = g.activeSeats[(curIdx + offset) % g.activeSeats.length];
      const cp = g.players.get(checkSeat);
      if (!cp) continue;
      const hasMatch = cp.cards.some(
        (c) => c.id === msg.suspect || c.id === msg.weapon || c.id === roomMeta.id
      );
      if (hasMatch) {
        refuterSeat = checkSeat;
        break;
      }
    }

    if (refuterSeat !== null) {
      g.pendingSuggestion = {
        bySeat: seat,
        suspect: msg.suspect,
        weapon: msg.weapon,
        room: roomMeta.id,
        refuterSeat,
      };
      g.phase = 'refuting';
      const refName = getCluedoSeatName(g, refuterSeat, ctx);
      pushCluedoLog(
        g,
        `${actorName} sospecha: ${susName} con ${wpnName} en ${roomMeta.name}. ${refName} debe refutar.`
      );
    } else {
      g.pendingSuggestion = null;
      g.phase = 'action';
      pushCluedoLog(
        g,
        `${actorName} sospechó (${susName}, ${wpnName}, ${roomMeta.name}) y nadie pudo refutar.`
      );
    }
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'cluedo:accuse') {
    if (g.phase !== 'roll' && g.phase !== 'move' && g.phase !== 'action') return false;
    const actorName = getCluedoSeatName(g, seat, ctx);
    const susName = getCluedoCardName(msg.suspect);
    const wpnName = getCluedoCardName(msg.weapon);
    const roomName = getCluedoCardName(msg.room);

    const exact =
      g.solution.suspect === msg.suspect &&
      g.solution.weapon === msg.weapon &&
      g.solution.room === msg.room;

    if (exact) {
      g.phase = 'finished';
      g.winnerSeat = seat;
      pushCluedoLog(
        g,
        `¡${actorName} resolvió el misterio! Fue ${susName} con ${wpnName} en ${roomName}.`
      );
      ctx.broadcast();
      return true;
    }

    actor.eliminated = true;
    pushCluedoLog(
      g,
      `${actorName} falló su acusación (${susName}, ${wpnName}, ${roomName}) y queda eliminado.`
    );

    const remaining = g.activeSeats.filter((s) => {
      const p = g.players.get(s);
      return p && !p.eliminated;
    });
    if (remaining.length === 1) {
      const soloWinner = remaining[0];
      g.phase = 'finished';
      g.winnerSeat = soloWinner;
      pushCluedoLog(
        g,
        `¡${getCluedoSeatName(g, soloWinner, ctx)} gana por ser el único detective restante!`
      );
      ctx.broadcast();
      return true;
    }

    advanceCluedoTurn(g, ctx);
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'cluedo:end_turn') {
    if (g.phase !== 'action' && g.phase !== 'move') return false;
    advanceCluedoTurn(g, ctx);
    ctx.broadcast();
    return true;
  }

  return false;
}

export function handleCluedoPlayerDrop(
  g: CluedoInternal,
  droppedSeat: number,
  ctx: CluedoRoomCtx
): void {
  const dropped = g.players.get(droppedSeat);
  if (dropped) {
    dropped.eliminated = true;
  }

  // If the dropped player was supposed to refute a pending suggestion, advance clockwise or resolve
  if (g.phase === 'refuting' && g.pendingSuggestion && g.pendingSuggestion.refuterSeat === droppedSeat) {
    const { bySeat, suspect, weapon, room } = g.pendingSuggestion;
    const byIdx = g.activeSeats.indexOf(bySeat);
    let nextRefuter: number | null = null;
    for (let offset = 1; offset < g.activeSeats.length; offset++) {
      const checkSeat = g.activeSeats[(byIdx + offset) % g.activeSeats.length];
      if (checkSeat === bySeat || checkSeat === droppedSeat) continue;
      const cp = g.players.get(checkSeat);
      if (!cp) continue;
      if (cp.cards.some((c) => c.id === suspect || c.id === weapon || c.id === room)) {
        nextRefuter = checkSeat;
        break;
      }
    }
    if (nextRefuter !== null) {
      g.pendingSuggestion.refuterSeat = nextRefuter;
      pushCluedoLog(
        g,
        `${getCluedoSeatName(g, droppedSeat, ctx)} salió. ${getCluedoSeatName(g, nextRefuter, ctx)} debe refutar.`
      );
    } else {
      g.pendingSuggestion = null;
      g.phase = 'action';
      pushCluedoLog(g, `${getCluedoSeatName(g, droppedSeat, ctx)} salió antes de refutar.`);
    }
  }

  const remaining = g.activeSeats.filter((s) => {
    const p = g.players.get(s);
    return p && !p.eliminated;
  });
  if (remaining.length === 1 && g.phase !== 'finished') {
    g.phase = 'finished';
    g.winnerSeat = remaining[0];
    pushCluedoLog(
      g,
      `¡${getCluedoSeatName(g, remaining[0], ctx)} gana la partida tras la retirada rival!`
    );
    return;
  }

  if (g.turnSeat === droppedSeat && g.phase !== 'finished') {
    advanceCluedoTurn(g, ctx);
  }
}

// ==================== BILLAR 2D ONLINE ENGINE ====================

export interface BilliardsInternal {
  kind: 'billiards';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  turnSeat: 0 | 1;
  shotCount: number;
  balls: BilliardsBallDTO[];
  groups: [BilliardsGroup | null, BilliardsGroup | null];
  ballInHand: boolean;
  isBreakShot: boolean;
  lastShot: BilliardsShotRecord | null;
  winnerSeat: 0 | 1 | null;
  winReason: string | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialBilliards(): BilliardsInternal {
  return {
    kind: 'billiards',
    phase: 'waiting',
    activeSeats: [],
    turnSeat: 0,
    shotCount: 0,
    balls: createInitialRack(),
    groups: [null, null],
    ballInHand: true,
    isBreakShot: true,
    lastShot: null,
    winnerSeat: null,
    winReason: null,
    lastEventText: 'Esperando al segundo jugador...',
    rematchVotes: new Set(),
  };
}

export function startBilliardsMatch(g: BilliardsInternal, activeSeats: number[]): void {
  g.activeSeats = [...activeSeats];
  g.phase = 'playing';
  g.turnSeat = 0;
  g.shotCount = 0;
  g.balls = createInitialRack();
  g.groups = [null, null];
  g.ballInHand = true;
  g.isBreakShot = true;
  g.lastShot = null;
  g.winnerSeat = null;
  g.winReason = null;
  g.lastEventText = 'Turno de J1 · Tiro de apertura';
  g.rematchVotes.clear();
}

export function buildBilliardsSnapshot(g: BilliardsInternal, seat: number): RoomGameSnapshot {
  const state: BilliardsPublicState = {
    phase: g.phase,
    mySeat: seat,
    turnSeat: g.turnSeat,
    shotCount: g.shotCount,
    balls: g.balls,
    groups: g.groups,
    ballInHand: g.ballInHand,
    isBreakShot: g.isBreakShot,
    lastShot: g.lastShot,
    winnerSeat: g.winnerSeat,
    winReason: g.winReason,
    lastEventText: g.lastEventText,
    rematchVotes: g.rematchVotes.size,
    myRematchVoted: g.rematchVotes.has(seat),
  };
  return { gameId: 'billiards', state };
}

export function handleBilliardsMessage(
  g: BilliardsInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: CluedoRoomCtx
): boolean {
  if (g.phase !== 'playing') return false;
  if (msg.type !== 'billiards:shoot') return false;
  if (seat !== g.turnSeat) return false;
  if (typeof msg.angle !== 'number' || !Number.isFinite(msg.angle)) return false;
  if (typeof msg.power !== 'number' || !Number.isFinite(msg.power)) return false;

  const ballsBefore = cloneBalls(g.balls);
  if (
    g.ballInHand &&
    typeof msg.cueX === 'number' &&
    typeof msg.cueY === 'number' &&
    Number.isFinite(msg.cueX) &&
    Number.isFinite(msg.cueY)
  ) {
    if (!isCueBallPositionValid(msg.cueX, msg.cueY, ballsBefore, g.isBreakShot)) {
      ctx.sendError(seat, 'Posición de bola blanca no válida.');
      return false;
    }
    const cue = ballsBefore.find((b) => b.id === 0);
    if (cue) {
      cue.x = msg.cueX;
      cue.y = msg.cueY;
      cue.pocketed = false;
    }
  }

  const power = Math.max(0.08, Math.min(1, msg.power));
  const simResult = simulateBilliardsShot(ballsBefore, msg.angle, power);
  const res = resolveEightBallShot({
    shooterSeat: g.turnSeat,
    groups: g.groups,
    isBreakShot: g.isBreakShot,
    ballsBefore,
    simResult,
  });

  g.shotCount += 1;
  g.lastShot = {
    shotId: g.shotCount,
    shooterSeat: seat,
    angle: msg.angle,
    power,
    ballsBefore,
    pocketedIds: simResult.pocketedIds,
    firstHitBallId: simResult.firstHitBallId,
    foulReason: res.foulReason,
  };
  g.balls = simResult.balls;
  g.groups = res.nextGroups;
  g.ballInHand = res.nextBallInHand;
  g.isBreakShot = false;
  g.turnSeat = res.nextTurnSeat;

  if (res.winnerSeat !== null) {
    g.phase = 'finished';
    g.winnerSeat = res.winnerSeat;
    g.winReason = res.winReason;
    g.lastEventText = `J${res.winnerSeat + 1} gana: ${res.winReason}`;
  } else {
    g.lastEventText = `J${res.nextTurnSeat + 1} · ${res.summaryText}`;
  }

  ctx.broadcast();
  return true;
}
