import type {
  CatanDevCard,
  CatanHexDTO,
  CatanPublicState,
  CatanResource,
  CatanTerrain,
  CatanTradeOfferDTO,
  CatanVertexStateDTO,
  ClientToServerMessage,
  MonopolyColorGroup,
  MonopolyPublicState,
  MonopolySquareOwnershipDTO,
  RoomGameSnapshot,
} from './types.ts';
import { shuffleArr } from './cardGamesLogic.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';

// ============================================================
// 1. MONOPOLY (2-4P)
// ============================================================

export type MonopolySquareKind =
  | 'go'
  | 'property'
  | 'station'
  | 'utility'
  | 'tax'
  | 'chance'
  | 'chest'
  | 'jail'
  | 'parking'
  | 'go_to_jail';

export interface MonopolySquareDef {
  idx: number;
  name: string;
  kind: MonopolySquareKind;
  group?: MonopolyColorGroup;
  price?: number;
  houseCost?: number;
  rents?: number[]; // [base, 1h, 2h, 3h, 4h, hotel]
  taxAmount?: number;
}

export const MONOPOLY_GROUP_COLORS: Record<MonopolyColorGroup, string> = {
  brown: '#78350f',
  lightblue: '#38bdf8',
  pink: '#ec4899',
  orange: '#f97316',
  red: '#ef4444',
  yellow: '#eab308',
  green: '#16a34a',
  darkblue: '#1d4ed8',
  station: '#404040',
  utility: '#64748b',
};

export const MONOPOLY_SQUARES: MonopolySquareDef[] = [
  { idx: 0, name: 'Salida', kind: 'go' },
  { idx: 1, name: 'Ronda de Valencia', kind: 'property', group: 'brown', price: 60, houseCost: 50, rents: [2, 10, 30, 90, 160, 250] },
  { idx: 2, name: 'Caja Comunidad', kind: 'chest' },
  { idx: 3, name: 'Plaza Lavapiés', kind: 'property', group: 'brown', price: 60, houseCost: 50, rents: [4, 20, 60, 180, 320, 450] },
  { idx: 4, name: 'Impuesto Capital', kind: 'tax', taxAmount: 200 },
  { idx: 5, name: 'Estación de Goya', kind: 'station', group: 'station', price: 200 },
  { idx: 6, name: 'Cuatro Caminos', kind: 'property', group: 'lightblue', price: 100, houseCost: 50, rents: [6, 30, 90, 270, 400, 550] },
  { idx: 7, name: 'Suerte', kind: 'chance' },
  { idx: 8, name: 'Reina Victoria', kind: 'property', group: 'lightblue', price: 100, houseCost: 50, rents: [6, 30, 90, 270, 400, 550] },
  { idx: 9, name: 'Bravo Murillo', kind: 'property', group: 'lightblue', price: 120, houseCost: 50, rents: [8, 40, 100, 300, 450, 600] },
  { idx: 10, name: 'Cárcel / Visita', kind: 'jail' },
  { idx: 11, name: 'Glorieta Bilbao', kind: 'property', group: 'pink', price: 140, houseCost: 100, rents: [10, 50, 150, 450, 625, 750] },
  { idx: 12, name: 'Compañía Eléctrica', kind: 'utility', group: 'utility', price: 150 },
  { idx: 13, name: 'Alberto Aguilera', kind: 'property', group: 'pink', price: 140, houseCost: 100, rents: [10, 50, 150, 450, 625, 750] },
  { idx: 14, name: 'Calle Fuencarral', kind: 'property', group: 'pink', price: 160, houseCost: 100, rents: [12, 60, 180, 500, 700, 900] },
  { idx: 15, name: 'Estación Delicias', kind: 'station', group: 'station', price: 200 },
  { idx: 16, name: 'Av. Felipe II', kind: 'property', group: 'orange', price: 180, houseCost: 100, rents: [14, 70, 200, 550, 750, 950] },
  { idx: 17, name: 'Caja Comunidad', kind: 'chest' },
  { idx: 18, name: 'Calle Velázquez', kind: 'property', group: 'orange', price: 180, houseCost: 100, rents: [14, 70, 200, 550, 750, 950] },
  { idx: 19, name: 'Calle Goya', kind: 'property', group: 'orange', price: 200, houseCost: 100, rents: [16, 80, 220, 600, 800, 1000] },
  { idx: 20, name: 'Parking Gratuito', kind: 'parking' },
  { idx: 21, name: 'María de Molina', kind: 'property', group: 'red', price: 220, houseCost: 150, rents: [18, 90, 250, 700, 875, 1050] },
  { idx: 22, name: 'Suerte', kind: 'chance' },
  { idx: 23, name: 'Cea Bermúdez', kind: 'property', group: 'red', price: 220, houseCost: 150, rents: [18, 90, 250, 700, 875, 1050] },
  { idx: 24, name: 'Reyes Católicos', kind: 'property', group: 'red', price: 240, houseCost: 150, rents: [20, 100, 300, 750, 925, 1100] },
  { idx: 25, name: 'Estación Mediodía', kind: 'station', group: 'station', price: 200 },
  { idx: 26, name: 'Calle Bailén', kind: 'property', group: 'yellow', price: 260, houseCost: 150, rents: [22, 110, 330, 800, 975, 1150] },
  { idx: 27, name: 'Plaza de España', kind: 'property', group: 'yellow', price: 260, houseCost: 150, rents: [22, 110, 330, 800, 975, 1150] },
  { idx: 28, name: 'Compañía de Aguas', kind: 'utility', group: 'utility', price: 150 },
  { idx: 29, name: 'Gran Vía', kind: 'property', group: 'yellow', price: 280, houseCost: 150, rents: [24, 120, 360, 850, 1025, 1200] },
  { idx: 30, name: '¡Ve a la Cárcel!', kind: 'go_to_jail' },
  { idx: 31, name: 'Puerta del Sol', kind: 'property', group: 'green', price: 300, houseCost: 200, rents: [26, 130, 390, 900, 1100, 1275] },
  { idx: 32, name: 'Calle Alcalá', kind: 'property', group: 'green', price: 300, houseCost: 200, rents: [26, 130, 390, 900, 1100, 1275] },
  { idx: 33, name: 'Caja Comunidad', kind: 'chest' },
  { idx: 34, name: 'Calle Serrano', kind: 'property', group: 'green', price: 320, houseCost: 200, rents: [28, 150, 450, 1000, 1200, 1400] },
  { idx: 35, name: 'Estación del Norte', kind: 'station', group: 'station', price: 200 },
  { idx: 36, name: 'Suerte', kind: 'chance' },
  { idx: 37, name: 'Paseo del Prado', kind: 'property', group: 'darkblue', price: 350, houseCost: 200, rents: [35, 175, 500, 1100, 1300, 1500] },
  { idx: 38, name: 'Impuesto de Lujo', kind: 'tax', taxAmount: 100 },
  { idx: 39, name: 'Paseo de la Castellana', kind: 'property', group: 'darkblue', price: 400, houseCost: 200, rents: [50, 200, 600, 1400, 1700, 2000] },
];

export function monopolyGroupSquares(group: MonopolyColorGroup): MonopolySquareDef[] {
  return MONOPOLY_SQUARES.filter((s) => s.group === group);
}

export function ownsFullMonopolyGroup(
  boardState: Record<number, MonopolySquareOwnershipDTO>,
  seat: number,
  group: MonopolyColorGroup
): boolean {
  const squares = monopolyGroupSquares(group);
  return squares.length > 0 && squares.every((s) => boardState[s.idx]?.ownerSeat === seat);
}

export interface MonopolyPlayerState {
  seat: number;
  money: number;
  pos: number;
  inJail: boolean;
  jailTurns: number;
  bankrupt: boolean;
}

export interface MonopolyCoreState {
  phase: 'waiting' | 'rolling' | 'awaiting_buy' | 'turn_end' | 'finished';
  activeSeats: number[];
  players: Map<number, MonopolyPlayerState>;
  boardState: Record<number, MonopolySquareOwnershipDTO>;
  turnSeat: number;
  lastDice: [number, number] | null;
  doublesCount: number;
  winnerSeat: number | null;
  lastEventText: string;
}

export interface MonopolyInternal extends MonopolyCoreState {
  kind: 'monopoly';
  rematchVotes: Set<number>;
}

export function createMonopolyBoardState(): Record<number, MonopolySquareOwnershipDTO> {
  const bs: Record<number, MonopolySquareOwnershipDTO> = {};
  for (const sq of MONOPOLY_SQUARES) {
    if (sq.kind === 'property' || sq.kind === 'station' || sq.kind === 'utility') {
      bs[sq.idx] = { ownerSeat: null, houses: 0, mortgaged: false };
    }
  }
  return bs;
}

export function createInitialMonopoly(): MonopolyInternal {
  return {
    kind: 'monopoly',
    phase: 'waiting',
    activeSeats: [],
    players: new Map(),
    boardState: createMonopolyBoardState(),
    turnSeat: 0,
    lastDice: null,
    doublesCount: 0,
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–4).',
    rematchVotes: new Set(),
  };
}

export function startMonopolyMatch(game: MonopolyCoreState, activeSeats: number[]): void {
  game.phase = 'rolling';
  game.activeSeats = [...activeSeats];
  game.players = new Map();
  for (const s of activeSeats) {
    game.players.set(s, {
      seat: s,
      money: 1500,
      pos: 0,
      inJail: false,
      jailTurns: 0,
      bankrupt: false,
    });
  }
  game.boardState = createMonopolyBoardState();
  game.turnSeat = activeSeats[0];
  game.lastDice = null;
  game.doublesCount = 0;
  game.winnerSeat = null;
  game.lastEventText = `Comienza J${activeSeats[0] + 1}. ¡Tira los dados!`;
}

export function computeMonopolyRent(
  sqIdx: number,
  diceSum: number,
  boardState: Record<number, MonopolySquareOwnershipDTO>
): number {
  const def = MONOPOLY_SQUARES[sqIdx];
  const own = boardState[sqIdx];
  if (!def || !own || own.ownerSeat === null || own.mortgaged) return 0;
  const owner = own.ownerSeat;
  if (def.kind === 'station') {
    const count = monopolyGroupSquares('station').filter(
      (s) => boardState[s.idx]?.ownerSeat === owner && !boardState[s.idx]?.mortgaged
    ).length;
    return 25 * Math.pow(2, Math.max(0, count - 1));
  }
  if (def.kind === 'utility') {
    const count = monopolyGroupSquares('utility').filter(
      (s) => boardState[s.idx]?.ownerSeat === owner && !boardState[s.idx]?.mortgaged
    ).length;
    return diceSum * (count >= 2 ? 10 : 4);
  }
  if (def.kind === 'property' && def.rents && def.group) {
    if (own.houses === 0 && ownsFullMonopolyGroup(boardState, owner, def.group)) {
      return def.rents[0] * 2;
    }
    return def.rents[Math.min(own.houses, def.rents.length - 1)];
  }
  return 0;
}

export function advanceMonopolyTurn(game: MonopolyCoreState): void {
  const alive = game.activeSeats.filter((s) => !game.players.get(s)?.bankrupt);
  if (alive.length <= 1) {
    game.phase = 'finished';
    game.winnerSeat = alive[0] ?? null;
    game.lastEventText =
      game.winnerSeat !== null ? `¡J${game.winnerSeat + 1} gana el Monopoly!` : 'Fin de partida.';
    return;
  }
  const idx = game.activeSeats.indexOf(game.turnSeat);
  for (let i = 1; i <= game.activeSeats.length; i++) {
    const nxt = game.activeSeats[(idx + i) % game.activeSeats.length];
    if (!game.players.get(nxt)?.bankrupt) {
      game.turnSeat = nxt;
      break;
    }
  }
  game.phase = 'rolling';
  game.doublesCount = 0;
}

function chargeMonopolyMoney(
  game: MonopolyCoreState,
  debtorSeat: number,
  amount: number,
  creditorSeat: number | null
): boolean {
  const p = game.players.get(debtorSeat)!;
  if (p.money >= amount) {
    p.money -= amount;
    if (creditorSeat !== null) {
      const cred = game.players.get(creditorSeat);
      if (cred) cred.money += amount;
    }
    return true;
  }
  // Auto-liquidate houses then mortgage properties to cover debt
  for (const sq of MONOPOLY_SQUARES) {
    const own = game.boardState[sq.idx];
    if (!own || own.ownerSeat !== debtorSeat) continue;
    while (own.houses > 0 && p.money < amount) {
      own.houses -= 1;
      p.money += Math.floor((sq.houseCost ?? 100) / 2);
    }
  }
  for (const sq of MONOPOLY_SQUARES) {
    const own = game.boardState[sq.idx];
    if (!own || own.ownerSeat !== debtorSeat || own.mortgaged || own.houses > 0) continue;
    if (p.money >= amount) break;
    own.mortgaged = true;
    p.money += Math.floor((sq.price ?? 100) / 2);
  }

  if (p.money >= amount) {
    p.money -= amount;
    if (creditorSeat !== null) {
      const cred = game.players.get(creditorSeat);
      if (cred) cred.money += amount;
    }
    return true;
  }

  // Bankrupt!
  const remainingCash = Math.max(0, p.money);
  p.money = 0;
  p.bankrupt = true;
  if (creditorSeat !== null) {
    const cred = game.players.get(creditorSeat);
    if (cred) cred.money += remainingCash;
  }
  for (const sq of MONOPOLY_SQUARES) {
    const own = game.boardState[sq.idx];
    if (own && own.ownerSeat === debtorSeat) {
      own.ownerSeat = creditorSeat;
      own.houses = 0;
      own.mortgaged = false;
    }
  }
  return false;
}

const CHANCE_CARDS: { text: string; delta?: number; moveTo?: number }[] = [
  { text: 'Avanza hasta la Salida (+200M)', moveTo: 0 },
  { text: 'Dividendo bancario (+50M)', delta: 50 },
  { text: 'Obras en la calle (-100M)', delta: -100 },
  { text: 'Multa de velocidad (-50M)', delta: -50 },
  { text: 'Subvención de vivienda (+150M)', delta: 150 },
  { text: 'Avanza hasta Paseo de la Castellana', moveTo: 39 },
  { text: 'Ve a la Cárcel', moveTo: 10 },
];

export function applyMonopolyRoll(game: MonopolyCoreState, seat: number): void {
  if (game.phase !== 'rolling' || game.turnSeat !== seat) return;
  const p = game.players.get(seat)!;
  const d1 = 1 + Math.floor(Math.random() * 6);
  const d2 = 1 + Math.floor(Math.random() * 6);
  const isDoubles = d1 === d2;
  const sum = d1 + d2;
  game.lastDice = [d1, d2];

  if (p.inJail) {
    if (isDoubles) {
      p.inJail = false;
      p.jailTurns = 0;
      game.doublesCount = 0;
    } else {
      p.jailTurns += 1;
      if (p.jailTurns >= 3) {
        chargeMonopolyMoney(game, seat, 50, null);
        p.inJail = false;
        p.jailTurns = 0;
      } else {
        game.lastEventText = `J${seat + 1} sacó ${d1}+${d2} y sigue en la Cárcel.`;
        game.phase = 'turn_end';
        return;
      }
    }
  } else if (isDoubles) {
    game.doublesCount += 1;
    if (game.doublesCount >= 3) {
      p.pos = 10;
      p.inJail = true;
      p.jailTurns = 0;
      game.lastEventText = `J${seat + 1} sacó 3 dobles seguidos y va a la Cárcel.`;
      game.phase = 'turn_end';
      return;
    }
  } else {
    game.doublesCount = 0;
  }

  let newPos = p.pos + sum;
  let passedGo = false;
  if (newPos >= 40) {
    newPos -= 40;
    p.money += 200;
    passedGo = true;
  }
  p.pos = newPos;
  const sq = MONOPOLY_SQUARES[newPos];
  let eventMsg = `J${seat + 1} sacó ${d1}+${d2} → ${sq.name}${passedGo ? ' (+200M Salida)' : ''}.`;

  if (sq.kind === 'go_to_jail') {
    p.pos = 10;
    p.inJail = true;
    p.jailTurns = 0;
    game.doublesCount = 0;
    game.phase = 'turn_end';
    game.lastEventText = `${eventMsg} ¡Directo a la Cárcel!`;
    return;
  }

  if (sq.kind === 'tax') {
    const ok = chargeMonopolyMoney(game, seat, sq.taxAmount ?? 100, null);
    eventMsg += ok ? ` Pagó ${sq.taxAmount}M.` : ' ¡Bancarrota!';
  } else if (sq.kind === 'chance' || sq.kind === 'chest') {
    const card = CHANCE_CARDS[Math.floor(Math.random() * CHANCE_CARDS.length)];
    eventMsg += ` Carta: ${card.text}.`;
    if (card.delta) {
      if (card.delta > 0) p.money += card.delta;
      else chargeMonopolyMoney(game, seat, -card.delta, null);
    } else if (card.moveTo !== undefined) {
      if (card.moveTo === 10) {
        p.pos = 10;
        p.inJail = true;
        game.doublesCount = 0;
        game.phase = 'turn_end';
        game.lastEventText = eventMsg;
        return;
      }
      if (card.moveTo < p.pos) p.money += 200;
      p.pos = card.moveTo;
    }
  } else if (sq.kind === 'property' || sq.kind === 'station' || sq.kind === 'utility') {
    const own = game.boardState[sq.idx];
    if (own.ownerSeat === null) {
      if (p.money >= (sq.price ?? 0)) {
        game.phase = 'awaiting_buy';
        game.lastEventText = `${eventMsg} Disponible por ${sq.price}M.`;
        return;
      }
      eventMsg += ' Sin saldo suficiente para comprar.';
    } else if (own.ownerSeat !== seat && !own.mortgaged) {
      const rent = computeMonopolyRent(sq.idx, sum, game.boardState);
      const ok = chargeMonopolyMoney(game, seat, rent, own.ownerSeat);
      eventMsg += ok
        ? ` Pagó ${rent}M de alquiler a J${own.ownerSeat + 1}.`
        : ` ¡Bancarrota pagando a J${own.ownerSeat + 1}!`;
    }
  }

  if (p.bankrupt) {
    game.lastEventText = eventMsg;
    advanceMonopolyTurn(game);
    return;
  }

  const alive = game.activeSeats.filter((s) => !game.players.get(s)?.bankrupt);
  if (alive.length <= 1) {
    game.phase = 'finished';
    game.winnerSeat = alive[0] ?? null;
    game.lastEventText = eventMsg;
    return;
  }

  game.phase = isDoubles && game.doublesCount > 0 && !p.inJail ? 'rolling' : 'turn_end';
  game.lastEventText = eventMsg + (game.phase === 'rolling' ? ' (¡Dobles: tira otra vez!)' : '');
}

export function applyMonopolyBuy(game: MonopolyCoreState, seat: number): void {
  if (game.phase !== 'awaiting_buy' || game.turnSeat !== seat) return;
  const p = game.players.get(seat)!;
  const sq = MONOPOLY_SQUARES[p.pos];
  const own = game.boardState[sq.idx];
  const price = sq.price ?? 0;
  if (!own || own.ownerSeat !== null || p.money < price) return;
  p.money -= price;
  own.ownerSeat = seat;
  game.phase = game.doublesCount > 0 ? 'rolling' : 'turn_end';
  game.lastEventText = `J${seat + 1} compró ${sq.name} por ${price}M.`;
}

export function applyMonopolyDeclineBuy(game: MonopolyCoreState, seat: number): void {
  if (game.phase !== 'awaiting_buy' || game.turnSeat !== seat) return;
  const sq = MONOPOLY_SQUARES[game.players.get(seat)!.pos];
  game.phase = game.doublesCount > 0 ? 'rolling' : 'turn_end';
  game.lastEventText = `J${seat + 1} no compró ${sq.name}.`;
}

export function canBuildMonopolyHouse(
  game: MonopolyCoreState,
  seat: number,
  sqIdx: number
): boolean {
  const def = MONOPOLY_SQUARES[sqIdx];
  const own = game.boardState[sqIdx];
  const p = game.players.get(seat);
  if (!def || def.kind !== 'property' || !def.group || !own || !p) return false;
  if (own.ownerSeat !== seat || own.mortgaged || own.houses >= 5) return false;
  if (!ownsFullMonopolyGroup(game.boardState, seat, def.group)) return false;
  const groupSq = monopolyGroupSquares(def.group);
  if (groupSq.some((s) => game.boardState[s.idx].mortgaged)) return false;
  const minHouses = Math.min(...groupSq.map((s) => game.boardState[s.idx].houses));
  if (own.houses > minHouses) return false;
  return p.money >= (def.houseCost ?? 100);
}

export function applyMonopolyBuild(game: MonopolyCoreState, seat: number, sqIdx: number): boolean {
  if (!canBuildMonopolyHouse(game, seat, sqIdx)) return false;
  const def = MONOPOLY_SQUARES[sqIdx];
  const p = game.players.get(seat)!;
  p.money -= def.houseCost ?? 100;
  game.boardState[sqIdx].houses += 1;
  game.lastEventText = `J${seat + 1} edificó en ${def.name}.`;
  return true;
}

export function applyMonopolySellHouse(game: MonopolyCoreState, seat: number, sqIdx: number): boolean {
  const def = MONOPOLY_SQUARES[sqIdx];
  const own = game.boardState[sqIdx];
  const p = game.players.get(seat);
  if (!def || def.kind !== 'property' || !own || !p || own.ownerSeat !== seat || own.houses <= 0) {
    return false;
  }
  own.houses -= 1;
  p.money += Math.floor((def.houseCost ?? 100) / 2);
  game.lastEventText = `J${seat + 1} vendió casa en ${def.name}.`;
  return true;
}

export function applyMonopolyMortgage(game: MonopolyCoreState, seat: number, sqIdx: number): boolean {
  const def = MONOPOLY_SQUARES[sqIdx];
  const own = game.boardState[sqIdx];
  const p = game.players.get(seat);
  if (!def || !own || !p || own.ownerSeat !== seat || own.houses > 0) return false;
  const price = def.price ?? 100;
  if (!own.mortgaged) {
    own.mortgaged = true;
    p.money += Math.floor(price / 2);
    game.lastEventText = `J${seat + 1} hipotecó ${def.name}.`;
    return true;
  } else {
    const cost = Math.round(price * 0.55);
    if (p.money < cost) return false;
    p.money -= cost;
    own.mortgaged = false;
    game.lastEventText = `J${seat + 1} levantó la hipoteca de ${def.name}.`;
    return true;
  }
}

export function applyMonopolyEndTurn(game: MonopolyCoreState, seat: number): void {
  if (game.turnSeat !== seat || (game.phase !== 'turn_end' && game.phase !== 'awaiting_buy')) return;
  advanceMonopolyTurn(game);
}

export function buildMonopolySnapshot(
  game: MonopolyInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const state: MonopolyPublicState = {
    phase: game.phase,
    turnSeat: game.turnSeat,
    lastDice: game.lastDice,
    doublesCount: game.doublesCount,
    players: game.activeSeats.map((s) => {
      const p = game.players.get(s);
      if (!p) {
        return {
          seat: s,
          connected: Boolean(ctx.seats[s]?.connected),
          money: 1500,
          pos: 0,
          inJail: false,
          jailTurns: 0,
          bankrupt: false,
        };
      }
      return {
        seat: s,
        connected: Boolean(ctx.seats[s]?.connected),
        money: p.money,
        pos: p.pos,
        inJail: p.inJail,
        jailTurns: p.jailTurns,
        bankrupt: p.bankrupt,
      };
    }),
    boardState: game.boardState,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'monopoly', state };
}

export function handleMonopolyMessage(
  game: MonopolyInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'monopoly:roll') {
    applyMonopolyRoll(game, seat);
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'monopoly:buy') {
    applyMonopolyBuy(game, seat);
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'monopoly:decline_buy') {
    applyMonopolyDeclineBuy(game, seat);
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'monopoly:build') {
    if (game.turnSeat !== seat) return true;
    applyMonopolyBuild(game, seat, msg.squareIdx);
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'monopoly:sell_house') {
    if (game.turnSeat !== seat) return true;
    applyMonopolySellHouse(game, seat, msg.squareIdx);
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'monopoly:mortgage') {
    if (game.turnSeat !== seat) return true;
    applyMonopolyMortgage(game, seat, msg.squareIdx);
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'monopoly:pay_jail') {
    if (game.phase !== 'rolling' || game.turnSeat !== seat) return true;
    const p = game.players.get(seat)!;
    if (p.inJail && p.money >= 50) {
      p.money -= 50;
      p.inJail = false;
      p.jailTurns = 0;
      game.lastEventText = `J${seat + 1} pagó 50M de fianza y salió de la Cárcel.`;
      ctx.broadcast();
    }
    return true;
  }
  if (msg.type === 'monopoly:end_turn') {
    applyMonopolyEndTurn(game, seat);
    ctx.broadcast();
    return true;
  }
  return false;
}

// ============================================================
// 2. CATAN (2-4P) — Exact axial geometry (19 hex, 54 vertices, 72 edges)
// ============================================================

export interface CatanVertexMeta {
  id: number;
  x: number;
  y: number;
  adjHexIds: number[];
  adjVertices: number[];
  adjEdges: number[];
}

export interface CatanEdgeMeta {
  id: number;
  v1: number;
  v2: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  adjHexIds: number[];
}

export interface CatanHarborMeta {
  id: number;
  edgeId: number;
  v1: number;
  v2: number;
  kind: CatanResource | 'any';
  rate: 2 | 3;
}

export const CATAN_HEX_COORDS: { id: number; q: number; r: number }[] = (() => {
  const coords: { id: number; q: number; r: number }[] = [];
  let id = 0;
  for (let r = -2; r <= 2; r++) {
    for (let q = -2; q <= 2; q++) {
      if (Math.abs(q + r) <= 2) {
        coords.push({ id: id++, q, r });
      }
    }
  }
  return coords;
})();

const HEX_SIZE = 54;

export function axialToPixel(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX_SIZE * Math.sqrt(3) * (q + r / 2),
    y: HEX_SIZE * 1.5 * r,
  };
}

export const {
  vertices: CATAN_VERTICES,
  edges: CATAN_EDGES,
  harbors: CATAN_HARBORS,
  hexVertices: CATAN_HEX_VERTICES,
} = (() => {
  const vertexByKey = new Map<string, CatanVertexMeta>();
  const vertices: CatanVertexMeta[] = [];
  const edgeByKey = new Map<string, CatanEdgeMeta>();
  const edges: CatanEdgeMeta[] = [];
  const hexVertices: number[][] = [];

  for (const hex of CATAN_HEX_COORDS) {
    const center = axialToPixel(hex.q, hex.r);
    const vIds: number[] = [];
    for (let k = 0; k < 6; k++) {
      const angle = ((60 * k - 30) * Math.PI) / 180;
      const vx = center.x + HEX_SIZE * Math.cos(angle);
      const vy = center.y + HEX_SIZE * Math.sin(angle);
      const key = `${Math.round(vx * 2)}:${Math.round(vy * 2)}`;
      let v = vertexByKey.get(key);
      if (!v) {
        v = {
          id: vertices.length,
          x: vx,
          y: vy,
          adjHexIds: [],
          adjVertices: [],
          adjEdges: [],
        };
        vertexByKey.set(key, v);
        vertices.push(v);
      }
      if (!v.adjHexIds.includes(hex.id)) v.adjHexIds.push(hex.id);
      vIds.push(v.id);
    }
    hexVertices[hex.id] = vIds;

    for (let k = 0; k < 6; k++) {
      const v1Id = vIds[k];
      const v2Id = vIds[(k + 1) % 6];
      const minV = Math.min(v1Id, v2Id);
      const maxV = Math.max(v1Id, v2Id);
      const eKey = `${minV}-${maxV}`;
      let edge = edgeByKey.get(eKey);
      if (!edge) {
        const va = vertices[minV];
        const vb = vertices[maxV];
        edge = {
          id: edges.length,
          v1: minV,
          v2: maxV,
          x1: va.x,
          y1: va.y,
          x2: vb.x,
          y2: vb.y,
          adjHexIds: [],
        };
        edgeByKey.set(eKey, edge);
        edges.push(edge);
        if (!va.adjVertices.includes(vb.id)) va.adjVertices.push(vb.id);
        if (!vb.adjVertices.includes(va.id)) vb.adjVertices.push(va.id);
        va.adjEdges.push(edge.id);
        vb.adjEdges.push(edge.id);
      }
      if (!edge.adjHexIds.includes(hex.id)) edge.adjHexIds.push(hex.id);
    }
  }

  // Pick 9 coastal edges evenly spaced by angle around origin for harbors
  const coastalEdges = edges
    .filter((e) => e.adjHexIds.length === 1)
    .map((e) => {
      const mx = (e.x1 + e.x2) / 2;
      const my = (e.y1 + e.y2) / 2;
      return { edge: e, angle: Math.atan2(my, mx) };
    })
    .sort((a, b) => a.angle - b.angle);

  const harborKinds: (CatanResource | 'any')[] = [
    'any',
    'wood',
    'any',
    'brick',
    'sheep',
    'any',
    'wheat',
    'any',
    'ore',
  ];
  const harbors: CatanHarborMeta[] = [];
  for (let i = 0; i < 9; i++) {
    const idx = Math.floor((i * coastalEdges.length) / 9);
    const ce = coastalEdges[idx]?.edge;
    if (ce) {
      const kind = harborKinds[i];
      harbors.push({
        id: i,
        edgeId: ce.id,
        v1: ce.v1,
        v2: ce.v2,
        kind,
        rate: kind === 'any' ? 3 : 2,
      });
    }
  }

  return { vertices, edges, harbors, hexVertices };
})();

export const CATAN_RESOURCES: CatanResource[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];

export const CATAN_RESOURCE_LABELS: Record<CatanResource, string> = {
  wood: 'Madera',
  brick: 'Ladrillo',
  sheep: 'Oveja',
  wheat: 'Trigo',
  ore: 'Mineral',
};

export const CATAN_COLOR_ORDER: ('red' | 'blue' | 'amber' | 'emerald')[] = [
  'red',
  'blue',
  'amber',
  'emerald',
];

export function emptyCatanResources(): Record<CatanResource, number> {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

export function totalCatanResources(res: Record<CatanResource, number>): number {
  return res.wood + res.brick + res.sheep + res.wheat + res.ore;
}

export function hasCatanCost(
  res: Record<CatanResource, number>,
  cost: Partial<Record<CatanResource, number>>
): boolean {
  return CATAN_RESOURCES.every((r) => res[r] >= (cost[r] ?? 0));
}

export function payCatanCost(
  res: Record<CatanResource, number>,
  cost: Partial<Record<CatanResource, number>>
): void {
  for (const r of CATAN_RESOURCES) res[r] -= cost[r] ?? 0;
}

export function computeLongestRoadForSeat(
  seat: number,
  edges: Record<number, number>,
  vertices: Record<number, CatanVertexStateDTO>
): number {
  const playerEdges = CATAN_EDGES.filter((e) => edges[e.id] === seat);
  if (playerEdges.length === 0) return 0;

  let best = 0;
  const visited = new Set<number>();

  const dfs = (vId: number, len: number) => {
    if (len > best) best = len;
    // Opponent settlement breaks continuous road
    const occ = vertices[vId];
    if (len > 0 && occ && occ.ownerSeat !== seat) return;

    for (const eId of CATAN_VERTICES[vId].adjEdges) {
      if (edges[eId] !== seat || visited.has(eId)) continue;
      const e = CATAN_EDGES[eId];
      const nxtV = e.v1 === vId ? e.v2 : e.v1;
      visited.add(eId);
      dfs(nxtV, len + 1);
      visited.delete(eId);
    }
  };

  for (const e of playerEdges) {
    visited.add(e.id);
    dfs(e.v1, 1);
    dfs(e.v2, 1);
    visited.delete(e.id);
  }
  return best;
}

export function getCatanTradeRate(
  seat: number,
  give: CatanResource,
  vertices: Record<number, CatanVertexStateDTO>
): number {
  let rate = 4;
  for (const h of CATAN_HARBORS) {
    const hasAccess =
      vertices[h.v1]?.ownerSeat === seat || vertices[h.v2]?.ownerSeat === seat;
    if (!hasAccess) continue;
    if (h.kind === give) return 2;
    if (h.kind === 'any') rate = Math.min(rate, 3);
  }
  return rate;
}

export function canPlaceCatanSettlement(
  vertexId: number,
  seat: number,
  isSetup: boolean,
  vertices: Record<number, CatanVertexStateDTO>,
  edges: Record<number, number>
): boolean {
  const meta = CATAN_VERTICES[vertexId];
  if (!meta || vertices[vertexId]) return false;
  // Distance rule: no adjacent vertex occupied
  if (meta.adjVertices.some((av) => Boolean(vertices[av]))) return false;
  if (isSetup) return true;
  // Must connect to an owned road
  return meta.adjEdges.some((ae) => edges[ae] === seat);
}

export function canPlaceCatanRoad(
  edgeId: number,
  seat: number,
  setupVertexId: number | null,
  vertices: Record<number, CatanVertexStateDTO>,
  edges: Record<number, number>
): boolean {
  const e = CATAN_EDGES[edgeId];
  if (!e || edges[edgeId] !== undefined) return false;
  if (setupVertexId !== null) {
    return e.v1 === setupVertexId || e.v2 === setupVertexId;
  }
  return [e.v1, e.v2].some((vId) => {
    const occ = vertices[vId];
    if (occ?.ownerSeat === seat) return true;
    if (occ && occ.ownerSeat !== seat) return false;
    return CATAN_VERTICES[vId].adjEdges.some((ae) => ae !== edgeId && edges[ae] === seat);
  });
}

export interface CatanCoreState {
  phase: CatanPublicState['phase'];
  activeSeats: number[];
  hexes: CatanHexDTO[];
  vertices: Record<number, CatanVertexStateDTO>;
  edges: Record<number, number>;
  robberHexId: number;
  devDeck: CatanDevCard[];
  resources: Map<number, Record<CatanResource, number>>;
  devCards: Map<number, CatanDevCard[]>;
  newDevCards: Map<number, CatanDevCard[]>;
  knightsPlayed: Map<number, number>;
  longestRoadSeat: number | null;
  largestArmySeat: number | null;
  setupSequence: number[];
  setupCursor: number;
  lastSetupVertexId: number | null;
  turnSeat: number;
  lastDice: [number, number] | null;
  playedDevThisTurn: boolean;
  freeRoadsRemaining: number;
  discardNeededSeats: number[];
  tradeOffer: CatanTradeOfferDTO | null;
  winnerSeat: number | null;
  lastEventText: string;
}

export interface CatanInternal extends CatanCoreState {
  kind: 'catan';
  rematchVotes: Set<number>;
}

function buildRandomCatanHexes(): { hexes: CatanHexDTO[]; desertId: number } {
  const terrains: CatanTerrain[] = shuffleArr([
    'wood', 'wood', 'wood', 'wood',
    'sheep', 'sheep', 'sheep', 'sheep',
    'wheat', 'wheat', 'wheat', 'wheat',
    'brick', 'brick', 'brick',
    'ore', 'ore', 'ore',
    'desert',
  ]);
  const tokens = shuffleArr([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
  let desertId = 0;
  const hexes: CatanHexDTO[] = CATAN_HEX_COORDS.map((c, idx) => {
    const t = terrains[idx];
    if (t === 'desert') {
      desertId = c.id;
      return { id: c.id, q: c.q, r: c.r, terrain: t, numberToken: null };
    }
    return { id: c.id, q: c.q, r: c.r, terrain: t, numberToken: tokens.pop()! };
  });
  return { hexes, desertId };
}

function buildCatanDevDeck(): CatanDevCard[] {
  return shuffleArr([
    ...Array<CatanDevCard>(14).fill('knight'),
    ...Array<CatanDevCard>(5).fill('vp'),
    ...Array<CatanDevCard>(2).fill('road_building'),
    ...Array<CatanDevCard>(2).fill('year_plenty'),
    ...Array<CatanDevCard>(2).fill('monopoly'),
  ]);
}

export function createInitialCatan(): CatanInternal {
  const { hexes, desertId } = buildRandomCatanHexes();
  return {
    kind: 'catan',
    phase: 'waiting',
    activeSeats: [],
    hexes,
    vertices: {},
    edges: {},
    robberHexId: desertId,
    devDeck: [],
    resources: new Map(),
    devCards: new Map(),
    newDevCards: new Map(),
    knightsPlayed: new Map(),
    longestRoadSeat: null,
    largestArmySeat: null,
    setupSequence: [],
    setupCursor: 0,
    lastSetupVertexId: null,
    turnSeat: 0,
    lastDice: null,
    playedDevThisTurn: false,
    freeRoadsRemaining: 0,
    discardNeededSeats: [],
    tradeOffer: null,
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–4).',
    rematchVotes: new Set(),
  };
}

export function startCatanMatch(game: CatanCoreState, activeSeats: number[]): void {
  const { hexes, desertId } = buildRandomCatanHexes();
  game.activeSeats = [...activeSeats];
  game.hexes = hexes;
  game.vertices = {};
  game.edges = {};
  game.robberHexId = desertId;
  game.devDeck = buildCatanDevDeck();
  game.resources = new Map();
  game.devCards = new Map();
  game.newDevCards = new Map();
  game.knightsPlayed = new Map();
  for (const s of activeSeats) {
    game.resources.set(s, emptyCatanResources());
    game.devCards.set(s, []);
    game.newDevCards.set(s, []);
    game.knightsPlayed.set(s, 0);
  }
  game.longestRoadSeat = null;
  game.largestArmySeat = null;
  game.setupSequence = [...activeSeats, ...[...activeSeats].reverse()];
  game.setupCursor = 0;
  game.lastSetupVertexId = null;
  game.turnSeat = game.setupSequence[0];
  game.phase = 'setup_settlement';
  game.lastDice = null;
  game.playedDevThisTurn = false;
  game.freeRoadsRemaining = 0;
  game.discardNeededSeats = [];
  game.tradeOffer = null;
  game.winnerSeat = null;
  game.lastEventText = `Despliegue inicial · J${game.turnSeat + 1} coloca su 1er poblado.`;
}

export function computeCatanPlayerVP(
  game: CatanCoreState,
  seat: number,
  includeSecretVP = true
): number {
  let vp = 0;
  for (const v of Object.values(game.vertices)) {
    if (v.ownerSeat === seat) vp += v.level;
  }
  if (game.longestRoadSeat === seat) vp += 2;
  if (game.largestArmySeat === seat) vp += 2;
  if (includeSecretVP) {
    const cards = [...(game.devCards.get(seat) ?? []), ...(game.newDevCards.get(seat) ?? [])];
    vp += cards.filter((c) => c === 'vp').length;
  }
  return vp;
}

function updateLongestRoadAndArmyAndVictory(game: CatanCoreState): void {
  // Update Longest Road holder
  const bestRoadBySeat = new Map<number, number>();
  for (const s of game.activeSeats) {
    bestRoadBySeat.set(s, computeLongestRoadForSeat(s, game.edges, game.vertices));
  }
  const currentHolderLen =
    game.longestRoadSeat !== null ? (bestRoadBySeat.get(game.longestRoadSeat) ?? 0) : 0;
  if (game.longestRoadSeat !== null && currentHolderLen < 5) {
    game.longestRoadSeat = null;
  }
  for (const s of game.activeSeats) {
    const len = bestRoadBySeat.get(s) ?? 0;
    const needed = game.longestRoadSeat === null ? 5 : (bestRoadBySeat.get(game.longestRoadSeat) ?? 4) + 1;
    if (len >= needed) {
      game.longestRoadSeat = s;
    }
  }

  // Update Largest Army
  for (const s of game.activeSeats) {
    const k = game.knightsPlayed.get(s) ?? 0;
    const needed =
      game.largestArmySeat === null ? 3 : (game.knightsPlayed.get(game.largestArmySeat) ?? 2) + 1;
    if (k >= needed) {
      game.largestArmySeat = s;
    }
  }

  // Victory check (10 VP)
  for (const s of game.activeSeats) {
    if (computeCatanPlayerVP(game, s, true) >= 10) {
      game.phase = 'finished';
      game.winnerSeat = s;
      game.lastEventText = `¡J${s + 1} alcanzó 10 puntos de victoria y conquista Catan!`;
      return;
    }
  }
}

export function applyCatanBuildSettlement(
  game: CatanCoreState,
  seat: number,
  vertexId: number
): boolean {
  if (game.turnSeat !== seat) return false;
  const isSetup = game.phase === 'setup_settlement';
  if (!isSetup && game.phase !== 'playing') return false;
  if (!canPlaceCatanSettlement(vertexId, seat, isSetup, game.vertices, game.edges)) return false;

  if (!isSetup) {
    const res = game.resources.get(seat)!;
    const cost = { wood: 1, brick: 1, sheep: 1, wheat: 1 };
    if (!hasCatanCost(res, cost)) return false;
    payCatanCost(res, cost);
  }

  game.vertices[vertexId] = { ownerSeat: seat, level: 1 };

  if (isSetup) {
    // On 2nd placement (cursor >= activeSeats.length), grant adjacent resources!
    if (game.setupCursor >= game.activeSeats.length) {
      const res = game.resources.get(seat)!;
      for (const hId of CATAN_VERTICES[vertexId].adjHexIds) {
        const hex = game.hexes[hId];
        if (hex && hex.terrain !== 'desert') {
          res[hex.terrain] += 1;
        }
      }
    }
    game.lastSetupVertexId = vertexId;
    game.phase = 'setup_road';
    game.lastEventText = `J${seat + 1} colocó poblado. Coloca carretera adyacente.`;
    return true;
  }

  game.lastEventText = `J${seat + 1} construyó un poblado.`;
  updateLongestRoadAndArmyAndVictory(game);
  return true;
}

export function applyCatanBuildRoad(game: CatanCoreState, seat: number, edgeId: number): boolean {
  if (game.turnSeat !== seat) return false;
  const isSetup = game.phase === 'setup_road';
  if (!isSetup && game.phase !== 'playing') return false;
  if (
    !canPlaceCatanRoad(
      edgeId,
      seat,
      isSetup ? game.lastSetupVertexId : null,
      game.vertices,
      game.edges
    )
  ) {
    return false;
  }

  if (!isSetup) {
    if (game.freeRoadsRemaining > 0) {
      game.freeRoadsRemaining -= 1;
    } else {
      const res = game.resources.get(seat)!;
      const cost = { wood: 1, brick: 1 };
      if (!hasCatanCost(res, cost)) return false;
      payCatanCost(res, cost);
    }
  }

  game.edges[edgeId] = seat;

  if (isSetup) {
    game.setupCursor += 1;
    game.lastSetupVertexId = null;
    if (game.setupCursor >= game.setupSequence.length) {
      game.phase = 'rolling';
      game.turnSeat = game.activeSeats[0];
      game.lastEventText = `¡Despliegue completo! Turno de J${game.turnSeat + 1}: tira los dados.`;
    } else {
      game.phase = 'setup_settlement';
      game.turnSeat = game.setupSequence[game.setupCursor];
      game.lastEventText = `Turno inicial: J${game.turnSeat + 1} coloca poblado.`;
    }
    updateLongestRoadAndArmyAndVictory(game);
    return true;
  }

  game.lastEventText = `J${seat + 1} construyó una carretera.`;
  updateLongestRoadAndArmyAndVictory(game);
  return true;
}

export function applyCatanUpgradeCity(
  game: CatanCoreState,
  seat: number,
  vertexId: number
): boolean {
  if (game.phase !== 'playing' || game.turnSeat !== seat) return false;
  const v = game.vertices[vertexId];
  if (!v || v.ownerSeat !== seat || v.level !== 1) return false;
  const res = game.resources.get(seat)!;
  const cost = { wheat: 2, ore: 3 };
  if (!hasCatanCost(res, cost)) return false;
  payCatanCost(res, cost);
  v.level = 2;
  game.lastEventText = `J${seat + 1} amplió a ciudad.`;
  updateLongestRoadAndArmyAndVictory(game);
  return true;
}

export function applyCatanRoll(game: CatanCoreState, seat: number): void {
  if (game.phase !== 'rolling' || game.turnSeat !== seat) return;
  const d1 = 1 + Math.floor(Math.random() * 6);
  const d2 = 1 + Math.floor(Math.random() * 6);
  const sum = d1 + d2;
  game.lastDice = [d1, d2];

  if (sum === 7) {
    const mustDiscard = game.activeSeats.filter(
      (s) => totalCatanResources(game.resources.get(s)!) > 7
    );
    game.discardNeededSeats = mustDiscard;
    if (mustDiscard.length > 0) {
      game.phase = 'discard_robber';
      game.lastEventText = `¡Salió un 7! Jugadores con >7 cartas deben descartar la mitad.`;
    } else {
      game.phase = 'move_robber';
      game.lastEventText = `¡Salió un 7! J${seat + 1} mueve el ladrón.`;
    }
    return;
  }

  for (const hex of game.hexes) {
    if (hex.numberToken !== sum || hex.id === game.robberHexId || hex.terrain === 'desert') {
      continue;
    }
    for (const vId of CATAN_HEX_VERTICES[hex.id]) {
      const occ = game.vertices[vId];
      if (!occ) continue;
      const res = game.resources.get(occ.ownerSeat)!;
      res[hex.terrain] += occ.level;
    }
  }
  game.phase = 'playing';
  game.lastEventText = `Dados: ${d1}+${d2}=${sum}. Recursos repartidos.`;
}

export function applyCatanDiscard(
  game: CatanCoreState,
  seat: number,
  discard: Partial<Record<CatanResource, number>>
): boolean {
  if (game.phase !== 'discard_robber' || !game.discardNeededSeats.includes(seat)) return false;
  const res = game.resources.get(seat)!;
  const needed = Math.floor(totalCatanResources(res) / 2);
  let given = 0;
  for (const r of CATAN_RESOURCES) {
    const amt = Math.max(0, Math.floor(discard[r] ?? 0));
    if (amt > res[r]) return false;
    given += amt;
  }
  if (given !== needed) return false;
  payCatanCost(res, discard);
  game.discardNeededSeats = game.discardNeededSeats.filter((s) => s !== seat);
  if (game.discardNeededSeats.length === 0) {
    game.phase = 'move_robber';
    game.lastEventText = `Descartes listos. J${game.turnSeat + 1} mueve el ladrón.`;
  }
  return true;
}

export function applyCatanMoveRobber(
  game: CatanCoreState,
  seat: number,
  hexId: number,
  stealSeat?: number
): boolean {
  if (game.phase !== 'move_robber' || game.turnSeat !== seat) return false;
  if (hexId === game.robberHexId || hexId < 0 || hexId >= game.hexes.length) return false;
  game.robberHexId = hexId;

  const adjOwners = new Set<number>();
  for (const vId of CATAN_HEX_VERTICES[hexId]) {
    const occ = game.vertices[vId];
    if (occ && occ.ownerSeat !== seat && totalCatanResources(game.resources.get(occ.ownerSeat)!) > 0) {
      adjOwners.add(occ.ownerSeat);
    }
  }

  let victim: number | null = null;
  if (stealSeat !== undefined && adjOwners.has(stealSeat)) victim = stealSeat;
  else if (adjOwners.size > 0) victim = [...adjOwners][0];

  let stealMsg = '';
  if (victim !== null) {
    const vRes = game.resources.get(victim)!;
    const pool: CatanResource[] = [];
    for (const r of CATAN_RESOURCES) {
      for (let i = 0; i < vRes[r]; i++) pool.push(r);
    }
    if (pool.length > 0) {
      const picked = pool[Math.floor(Math.random() * pool.length)];
      vRes[picked] -= 1;
      game.resources.get(seat)![picked] += 1;
      stealMsg = ` y robó 1 carta a J${victim + 1}`;
    }
  }

  game.phase = 'playing';
  game.lastEventText = `J${seat + 1} movió el ladrón${stealMsg}.`;
  return true;
}

export function applyCatanEndTurn(game: CatanCoreState, seat: number): void {
  if (game.phase !== 'playing' || game.turnSeat !== seat) return;
  const fresh = game.newDevCards.get(seat) ?? [];
  if (fresh.length > 0) {
    game.devCards.set(seat, [...(game.devCards.get(seat) ?? []), ...fresh]);
    game.newDevCards.set(seat, []);
  }
  game.playedDevThisTurn = false;
  game.freeRoadsRemaining = 0;
  game.tradeOffer = null;
  const nxt = game.activeSeats[(game.activeSeats.indexOf(seat) + 1) % game.activeSeats.length];
  game.turnSeat = nxt;
  game.phase = 'rolling';
  game.lastEventText = `Turno de J${nxt + 1}: tira los dados.`;
}

export function buildCatanSnapshot(
  game: CatanInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const players = game.activeSeats.map((s) => {
    const res = game.resources.get(s) ?? emptyCatanResources();
    const devs = [...(game.devCards.get(s) ?? []), ...(game.newDevCards.get(s) ?? [])];
    return {
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      color: CATAN_COLOR_ORDER[s % CATAN_COLOR_ORDER.length],
      resourceCount: totalCatanResources(res),
      devCardCount: devs.length,
      knightsPlayed: game.knightsPlayed.get(s) ?? 0,
      longestRoadLen: computeLongestRoadForSeat(s, game.edges, game.vertices),
      publicVP: computeCatanPlayerVP(game, s, game.phase === 'finished' || s === seat),
      hasLongestRoad: game.longestRoadSeat === s,
      hasLargestArmy: game.largestArmySeat === s,
    };
  });

  const state: CatanPublicState = {
    phase: game.phase,
    turnSeat: game.turnSeat,
    lastDice: game.lastDice,
    robberHexId: game.robberHexId,
    hexes: game.hexes,
    vertices: game.vertices,
    edges: game.edges,
    myResources: game.resources.get(seat) ?? emptyCatanResources(),
    myDevCards: [...(game.devCards.get(seat) ?? []), ...(game.newDevCards.get(seat) ?? [])],
    playedDevThisTurn: game.playedDevThisTurn,
    freeRoadsRemaining: game.freeRoadsRemaining,
    discardNeededSeats: game.discardNeededSeats,
    tradeOffer: game.tradeOffer,
    players,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'catan', state };
}

export function handleCatanMessage(
  game: CatanInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'catan:roll') {
    applyCatanRoll(game, seat);
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:build_settlement') {
    if (!applyCatanBuildSettlement(game, seat, msg.vertexId)) {
      ctx.sendError(seat, 'No se puede construir poblado ahí o faltan recursos.');
    }
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:build_road') {
    if (!applyCatanBuildRoad(game, seat, msg.edgeId)) {
      ctx.sendError(seat, 'No se puede construir carretera ahí o faltan recursos.');
    }
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:upgrade_city') {
    if (!applyCatanUpgradeCity(game, seat, msg.vertexId)) {
      ctx.sendError(seat, 'Necesitas 2 Trigo + 3 Mineral sobre un poblado propio.');
    }
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:buy_dev') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    const res = game.resources.get(seat)!;
    const cost = { sheep: 1, wheat: 1, ore: 1 };
    if (!hasCatanCost(res, cost) || game.devDeck.length === 0) {
      ctx.sendError(seat, 'Sin recursos o mazo de desarrollo vacío.');
      return true;
    }
    payCatanCost(res, cost);
    const card = game.devDeck.pop()!;
    game.newDevCards.get(seat)!.push(card);
    game.lastEventText = `J${seat + 1} compró una carta de desarrollo.`;
    updateLongestRoadAndArmyAndVictory(game);
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:play_dev') {
    if ((game.phase !== 'playing' && game.phase !== 'rolling') || game.turnSeat !== seat) return true;
    if (game.playedDevThisTurn) {
      ctx.sendError(seat, 'Solo puedes jugar 1 carta de desarrollo por turno.');
      return true;
    }
    const devs = game.devCards.get(seat) ?? [];
    const idx = devs.indexOf(msg.card);
    if (idx < 0) {
      ctx.sendError(seat, 'Las cartas compradas este turno se juegan en el siguiente.');
      return true;
    }
    devs.splice(idx, 1);
    game.playedDevThisTurn = true;

    if (msg.card === 'knight') {
      game.knightsPlayed.set(seat, (game.knightsPlayed.get(seat) ?? 0) + 1);
      updateLongestRoadAndArmyAndVictory(game);
      if ((game as CatanCoreState).phase !== 'finished') {
        if (msg.hexId !== undefined && msg.hexId !== game.robberHexId) {
          game.phase = 'move_robber';
          applyCatanMoveRobber(game, seat, msg.hexId, msg.stealSeat);
        } else {
          game.phase = 'move_robber';
          game.lastEventText = `J${seat + 1} jugó Caballero: mueve el ladrón.`;
        }
      }
    } else if (msg.card === 'road_building') {
      game.freeRoadsRemaining += 2;
      game.lastEventText = `J${seat + 1} jugó Construcción de Carreteras (+2 gratis).`;
    } else if (msg.card === 'year_plenty') {
      const r1 = msg.resource1 ?? 'wood';
      const r2 = msg.resource2 ?? 'brick';
      const res = game.resources.get(seat)!;
      res[r1] += 1;
      res[r2] += 1;
      game.lastEventText = `J${seat + 1} jugó Año de Abundancia (+${CATAN_RESOURCE_LABELS[r1]} y +${CATAN_RESOURCE_LABELS[r2]}).`;
    } else if (msg.card === 'monopoly') {
      const targetR = msg.resource1 ?? 'wheat';
      let stolen = 0;
      for (const s of game.activeSeats) {
        if (s === seat) continue;
        const other = game.resources.get(s)!;
        stolen += other[targetR];
        other[targetR] = 0;
      }
      game.resources.get(seat)![targetR] += stolen;
      game.lastEventText = `J${seat + 1} jugó Monopolio sobre ${CATAN_RESOURCE_LABELS[targetR]} (+${stolen}).`;
    }
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:discard') {
    if (!applyCatanDiscard(game, seat, msg.discard)) {
      ctx.sendError(seat, 'Selecciona la mitad exacta de tus cartas.');
    }
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:move_robber') {
    if (!applyCatanMoveRobber(game, seat, msg.hexId, msg.stealSeat)) {
      ctx.sendError(seat, 'Elige un hexágono distinto al actual.');
    }
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:bank_trade') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || msg.give === msg.get) return true;
    const rate = getCatanTradeRate(seat, msg.give, game.vertices);
    const res = game.resources.get(seat)!;
    if (res[msg.give] < rate) {
      ctx.sendError(seat, `Necesitas ${rate}x ${CATAN_RESOURCE_LABELS[msg.give]} para comerciar.`);
      return true;
    }
    res[msg.give] -= rate;
    res[msg.get] += 1;
    game.lastEventText = `J${seat + 1} cambió ${rate}x ${CATAN_RESOURCE_LABELS[msg.give]} por 1x ${CATAN_RESOURCE_LABELS[msg.get]}.`;
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:propose_trade') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    const res = game.resources.get(seat)!;
    if (!hasCatanCost(res, msg.give)) {
      ctx.sendError(seat, 'No tienes suficientes recursos para esa oferta.');
      return true;
    }
    game.tradeOffer = { fromSeat: seat, give: msg.give, want: msg.want };
    game.lastEventText = `J${seat + 1} propuso un intercambio.`;
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:respond_trade') {
    if (game.phase !== 'playing' || !game.tradeOffer) return true;
    const offer = game.tradeOffer;
    if (!msg.accept) {
      if (seat === offer.fromSeat) game.tradeOffer = null;
      else game.lastEventText = `J${seat + 1} rechazó la oferta.`;
      ctx.broadcast();
      return true;
    }
    if (seat === offer.fromSeat) return true;
    const fromRes = game.resources.get(offer.fromSeat)!;
    const toRes = game.resources.get(seat)!;
    if (!hasCatanCost(fromRes, offer.give) || !hasCatanCost(toRes, offer.want)) {
      ctx.sendError(seat, 'Faltan recursos para completar el intercambio.');
      return true;
    }
    payCatanCost(fromRes, offer.give);
    payCatanCost(toRes, offer.want);
    for (const r of CATAN_RESOURCES) {
      fromRes[r] += offer.want[r] ?? 0;
      toRes[r] += offer.give[r] ?? 0;
    }
    game.tradeOffer = null;
    game.lastEventText = `¡Intercambio completado entre J${offer.fromSeat + 1} y J${seat + 1}!`;
    ctx.broadcast();
    return true;
  }
  if (msg.type === 'catan:end_turn') {
    applyCatanEndTurn(game, seat);
    ctx.broadcast();
    return true;
  }

  return false;
}
