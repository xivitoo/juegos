import type {
  ClientToServerMessage,
  DominoChainTileDTO,
  DominoPublicState,
  DominoTileDTO,
  PokerCardDTO,
  PokerPublicState,
  RoomGameSnapshot,
  YahtzeeCategoryId,
  YahtzeeDiceCount,
  YahtzeePublicState,
} from './types.ts';
import { shuffleArr } from './cardGamesLogic.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';

// ============================================================
// 1. YAHTZEE (2-4P · 5 y 6 DADOS)
// ============================================================

export interface YahtzeeCategoryMeta {
  id: YahtzeeCategoryId;
  label: string;
  upper?: boolean;
}

export const YAHTZEE_UPPER_CATEGORIES: YahtzeeCategoryMeta[] = [
  { id: 'ones', label: 'Unos (1)', upper: true },
  { id: 'twos', label: 'Doses (2)', upper: true },
  { id: 'threes', label: 'Treses (3)', upper: true },
  { id: 'fours', label: 'Cuatros (4)', upper: true },
  { id: 'fives', label: 'Cincos (5)', upper: true },
  { id: 'sixes', label: 'Seises (6)', upper: true },
];

export const YAHTZEE_LOWER_CATEGORIES_5: YahtzeeCategoryMeta[] = [
  { id: 'three_kind', label: 'Trío (suma)' },
  { id: 'four_kind', label: 'Póker (suma)' },
  { id: 'full_house', label: 'Full House (25)' },
  { id: 'small_straight', label: 'Escalera Corta (30)' },
  { id: 'large_straight', label: 'Escalera Larga (40)' },
  { id: 'yahtzee', label: 'Yahtzee (50)' },
  { id: 'chance', label: 'Suerte (suma)' },
];

export const YAHTZEE_LOWER_CATEGORIES_6: YahtzeeCategoryMeta[] = [
  { id: 'three_kind', label: 'Trío (suma)' },
  { id: 'four_kind', label: 'Póker (suma)' },
  { id: 'three_pairs', label: '3 Parejas (30)' },
  { id: 'full_house', label: 'Full House (25)' },
  { id: 'double_trio', label: 'Doble Trío (40)' },
  { id: 'small_straight', label: 'Escalera Corta (30)' },
  { id: 'large_straight', label: 'Escalera Larga (40)' },
  { id: 'super_straight', label: 'Gran Escalera 1–6 (50)' },
  { id: 'five_kind', label: 'Repóker · 5× (45)' },
  { id: 'yahtzee', label: 'Yahtzee 6× (75)' },
  { id: 'chance', label: 'Suerte (suma)' },
];

export const YAHTZEE_CATEGORIES: YahtzeeCategoryMeta[] = [
  ...YAHTZEE_UPPER_CATEGORIES,
  ...YAHTZEE_LOWER_CATEGORIES_5,
];

export function getYahtzeeCategories(diceCount: YahtzeeDiceCount): YahtzeeCategoryMeta[] {
  return [
    ...YAHTZEE_UPPER_CATEGORIES,
    ...(diceCount === 6 ? YAHTZEE_LOWER_CATEGORIES_6 : YAHTZEE_LOWER_CATEGORIES_5),
  ];
}

export function getYahtzeeUpperTarget(diceCount: YahtzeeDiceCount): number {
  return diceCount === 6 ? 84 : 63;
}

export function getYahtzeeUpperBonusAmount(diceCount: YahtzeeDiceCount): number {
  return diceCount === 6 ? 50 : 35;
}

export function getYahtzeeBaseScore(diceCount: YahtzeeDiceCount): number {
  return diceCount === 6 ? 75 : 50;
}

const UPPER_BY_FACE: readonly YahtzeeCategoryId[] = [
  'ones',
  'twos',
  'threes',
  'fours',
  'fives',
  'sixes',
];

export function isYahtzeeRoll(dice: number[], diceCount: number = dice.length): boolean {
  return dice.length === diceCount && diceCount > 0 && dice.every((d) => d === dice[0]);
}

export function isReYahtzeeBonusActive(
  dice: number[],
  scores: Partial<Record<YahtzeeCategoryId, number>>,
  diceCount: YahtzeeDiceCount
): boolean {
  return isYahtzeeRoll(dice, diceCount) && scores.yahtzee === getYahtzeeBaseScore(diceCount);
}

export function computeYahtzeeCategoryScore(
  dice: number[],
  cat: YahtzeeCategoryId,
  diceCount: YahtzeeDiceCount = dice.length === 6 ? 6 : 5,
  existingScores?: Partial<Record<YahtzeeCategoryId, number>>
): number {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  let sum = 0;
  for (const d of dice) {
    if (d >= 1 && d <= 6) {
      counts[d]++;
      sum += d;
    }
  }

  const yahtzeeHit = isYahtzeeRoll(dice, diceCount);
  const matchingUpper = dice[0] >= 1 && dice[0] <= 6 ? UPPER_BY_FACE[dice[0] - 1] : undefined;
  const jokerAllowed =
    yahtzeeHit &&
    existingScores !== undefined &&
    existingScores.yahtzee !== undefined &&
    matchingUpper !== undefined &&
    existingScores[matchingUpper] !== undefined;

  switch (cat) {
    case 'ones':
      return counts[1] * 1;
    case 'twos':
      return counts[2] * 2;
    case 'threes':
      return counts[3] * 3;
    case 'fours':
      return counts[4] * 4;
    case 'fives':
      return counts[5] * 5;
    case 'sixes':
      return counts[6] * 6;
    case 'three_kind':
      return counts.some((c) => c >= 3) ? sum : 0;
    case 'four_kind':
      return counts.some((c) => c >= 4) ? sum : 0;
    case 'three_pairs': {
      const pairs = counts.reduce((acc, c) => acc + Math.floor(c / 2), 0);
      return pairs >= 3 || jokerAllowed ? 30 : 0;
    }
    case 'full_house': {
      if (jokerAllowed || yahtzeeHit) return 25;
      if (diceCount === 6) {
        const hasDistinctFull = counts.some(
          (c, face) => face >= 1 && c >= 3 && counts.some((c2, f2) => f2 >= 1 && f2 !== face && c2 >= 2)
        );
        return hasDistinctFull ? 25 : 0;
      }
      const vals = counts.filter((c) => c > 0);
      return (vals.includes(3) && vals.includes(2)) || vals.includes(5) ? 25 : 0;
    }
    case 'double_trio': {
      const trioCount = counts.filter((c) => c >= 3).length;
      return trioCount >= 2 || yahtzeeHit || jokerAllowed ? 40 : 0;
    }
    case 'small_straight': {
      if (jokerAllowed) return 30;
      const u = new Set(dice);
      const straights = [
        [1, 2, 3, 4],
        [2, 3, 4, 5],
        [3, 4, 5, 6],
      ];
      return straights.some((s) => s.every((n) => u.has(n))) ? 30 : 0;
    }
    case 'large_straight': {
      if (jokerAllowed) return 40;
      const u = new Set(dice);
      return ([1, 2, 3, 4, 5].every((n) => u.has(n)) || [2, 3, 4, 5, 6].every((n) => u.has(n)))
        ? 40
        : 0;
    }
    case 'super_straight': {
      if (jokerAllowed) return 50;
      const u = new Set(dice);
      return [1, 2, 3, 4, 5, 6].every((n) => u.has(n)) ? 50 : 0;
    }
    case 'five_kind':
      return counts.some((c) => c >= 5) || jokerAllowed ? 45 : 0;
    case 'yahtzee':
      return counts.some((c) => c >= diceCount) ? getYahtzeeBaseScore(diceCount) : 0;
    case 'chance':
      return sum;
  }
}

export function computeYahtzeeTotals(
  scores: Partial<Record<YahtzeeCategoryId, number>>,
  yahtzeeBonus: number,
  diceCount: YahtzeeDiceCount = 5
): { upperSum: number; upperBonus: number; totalScore: number } {
  const upperSum = UPPER_BY_FACE.reduce((acc, id) => acc + (scores[id] ?? 0), 0);
  const upperTarget = getYahtzeeUpperTarget(diceCount);
  const upperBonus = upperSum >= upperTarget ? getYahtzeeUpperBonusAmount(diceCount) : 0;
  const allCats = Object.values(scores).reduce((acc, v) => acc + (v ?? 0), 0);
  return {
    upperSum,
    upperBonus,
    totalScore: allCats + upperBonus + yahtzeeBonus,
  };
}

function defaultDice(count: YahtzeeDiceCount): number[] {
  return Array.from({ length: count }, (_, i) => i + 1);
}

function defaultHeld(count: YahtzeeDiceCount): boolean[] {
  return Array.from({ length: count }, () => false);
}

export interface YahtzeeInternal {
  kind: 'yahtzee';
  phase: 'waiting' | 'playing' | 'finished';
  diceCount: YahtzeeDiceCount;
  activeSeats: number[];
  scores: Map<number, Partial<Record<YahtzeeCategoryId, number>>>;
  yahtzeeBonus: Map<number, number>;
  turnSeat: number;
  dice: number[];
  held: boolean[];
  rollsLeft: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialYahtzee(): YahtzeeInternal {
  return {
    kind: 'yahtzee',
    phase: 'waiting',
    diceCount: 5,
    activeSeats: [],
    scores: new Map(),
    yahtzeeBonus: new Map(),
    turnSeat: 0,
    dice: defaultDice(5),
    held: defaultHeld(5),
    rollsLeft: 3,
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–4).',
    rematchVotes: new Set(),
  };
}

export function startYahtzeeMatch(game: YahtzeeInternal, activeSeats: number[]): void {
  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.scores = new Map();
  game.yahtzeeBonus = new Map();
  for (const s of activeSeats) {
    game.scores.set(s, {});
    game.yahtzeeBonus.set(s, 0);
  }
  game.turnSeat = activeSeats[0];
  game.dice = defaultDice(game.diceCount);
  game.held = defaultHeld(game.diceCount);
  game.rollsLeft = 3;
  game.winnerSeat = null;
  game.lastEventText = `Yahtzee (${game.diceCount} dados) · Turno de J${activeSeats[0] + 1}. ¡Tira los dados!`;
  game.rematchVotes.clear();
}

export function buildYahtzeeSnapshot(
  game: YahtzeeInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const players = game.activeSeats.map((s) => {
    const sc = game.scores.get(s) ?? {};
    const yb = game.yahtzeeBonus.get(s) ?? 0;
    const totals = computeYahtzeeTotals(sc, yb, game.diceCount);
    return {
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      scores: sc,
      yahtzeeBonus: yb,
      ...totals,
    };
  });
  const state: YahtzeePublicState = {
    phase: game.phase,
    diceCount: game.diceCount,
    players,
    turnSeat: game.turnSeat,
    dice: [...game.dice],
    held: [...game.held],
    rollsLeft: game.rollsLeft,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'yahtzee', state };
}

export function handleYahtzeeMessage(
  game: YahtzeeInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'yahtzee:set_dice_count') {
    if (game.phase !== 'waiting' || seat !== 0) return true;
    const nextCount: YahtzeeDiceCount = msg.diceCount === 6 ? 6 : 5;
    if (game.diceCount !== nextCount) {
      game.diceCount = nextCount;
      game.dice = defaultDice(nextCount);
      game.held = defaultHeld(nextCount);
      game.lastEventText = `Modalidad configurada: ${nextCount} dados.`;
      ctx.broadcast();
    }
    return true;
  }

  if (msg.type === 'yahtzee:roll') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || game.rollsLeft <= 0) return true;
    const isFirstRoll = game.rollsLeft === 3;
    const nextDice = Array.from({ length: game.diceCount }, (_, idx) =>
      !isFirstRoll && game.held[idx] ? game.dice[idx] : 1 + Math.floor(Math.random() * 6)
    );
    game.dice = nextDice;
    game.rollsLeft -= 1;
    if (isFirstRoll) game.held = defaultHeld(game.diceCount);
    game.lastEventText = `J${seat + 1} tiró [${nextDice.join(', ')}] (quedan ${game.rollsLeft} tiradas).`;
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'yahtzee:toggle_hold') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || game.rollsLeft === 3) return true;
    if (msg.dieIndex < 0 || msg.dieIndex >= game.diceCount) return true;
    game.held[msg.dieIndex] = !game.held[msg.dieIndex];
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'yahtzee:score') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    if (game.rollsLeft === 3) {
      ctx.sendError(seat, 'Tira los dados al menos una vez antes de anotar.');
      return true;
    }
    const categories = getYahtzeeCategories(game.diceCount);
    const catMeta = categories.find((c) => c.id === msg.category);
    if (!catMeta) {
      ctx.sendError(seat, 'Categoría no válida para esta modalidad.');
      return true;
    }
    const sc = game.scores.get(seat) ?? {};
    if (sc[msg.category] !== undefined) {
      ctx.sendError(seat, 'Esa casilla ya está ocupada.');
      return true;
    }

    const pts = computeYahtzeeCategoryScore(game.dice, msg.category, game.diceCount, sc);
    const reyahtzee = isReYahtzeeBonusActive(game.dice, sc, game.diceCount);
    if (reyahtzee) {
      game.yahtzeeBonus.set(seat, (game.yahtzeeBonus.get(seat) ?? 0) + 100);
    }
    sc[msg.category] = pts;
    game.scores.set(seat, sc);

    const allDone = game.activeSeats.every(
      (s) => Object.keys(game.scores.get(s) ?? {}).length === categories.length
    );

    if (allDone) {
      game.phase = 'finished';
      let best = -1;
      let winners: number[] = [];
      for (const s of game.activeSeats) {
        const t = computeYahtzeeTotals(
          game.scores.get(s) ?? {},
          game.yahtzeeBonus.get(s) ?? 0,
          game.diceCount
        ).totalScore;
        if (t > best) {
          best = t;
          winners = [s];
        } else if (t === best) {
          winners.push(s);
        }
      }
      game.winnerSeat = winners.length === 1 ? winners[0] : 'draw';
      game.lastEventText =
        game.winnerSeat === 'draw'
          ? `¡Empate final con ${best} puntos!`
          : `¡J${game.winnerSeat + 1} gana Yahtzee con ${best} puntos!`;
    } else {
      const idx = game.activeSeats.indexOf(seat);
      const nextSeat = game.activeSeats[(idx + 1) % game.activeSeats.length];
      game.turnSeat = nextSeat;
      game.rollsLeft = 3;
      game.held = defaultHeld(game.diceCount);
      const bonusNote = reyahtzee ? ' · ¡REYAHTZEE +100!' : '';
      game.lastEventText = `J${seat + 1} anotó ${pts} en ${catMeta.label}${bonusNote}. Turno de J${nextSeat + 1}.`;
    }
    ctx.broadcast();
    return true;
  }

  return false;
}

// ============================================================
// 2. DOMINÓ (2-4P)
// ============================================================

export function createDominoSet(): DominoTileDTO[] {
  const tiles: DominoTileDTO[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      tiles.push({ id: `d-${a}-${b}`, a, b });
    }
  }
  return shuffleArr(tiles);
}

export function canPlaceDominoTile(
  tile: DominoTileDTO,
  leftEnd: number | null,
  rightEnd: number | null
): { canLeft: boolean; canRight: boolean } {
  if (leftEnd === null || rightEnd === null) return { canLeft: true, canRight: true };
  return {
    canLeft: tile.a === leftEnd || tile.b === leftEnd,
    canRight: tile.a === rightEnd || tile.b === rightEnd,
  };
}

export interface DominoInternal {
  kind: 'domino';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  hands: Map<number, DominoTileDTO[]>;
  boneyard: DominoTileDTO[];
  chain: DominoChainTileDTO[];
  leftEnd: number | null;
  rightEnd: number | null;
  turnSeat: number;
  consecutivePasses: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialDomino(): DominoInternal {
  return {
    kind: 'domino',
    phase: 'waiting',
    activeSeats: [],
    hands: new Map(),
    boneyard: [],
    chain: [],
    leftEnd: null,
    rightEnd: null,
    turnSeat: 0,
    consecutivePasses: 0,
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–4).',
    rematchVotes: new Set(),
  };
}

export function startDominoMatch(game: DominoInternal, activeSeats: number[]): void {
  const tiles = createDominoSet();
  const hands = new Map<number, DominoTileDTO[]>();
  for (const s of activeSeats) {
    hands.set(s, tiles.splice(0, 7));
  }
  // Pick player with highest double (or first seat)
  let starter = activeSeats[0];
  let bestDouble = -1;
  for (const s of activeSeats) {
    for (const t of hands.get(s) ?? []) {
      if (t.a === t.b && t.a > bestDouble) {
        bestDouble = t.a;
        starter = s;
      }
    }
  }

  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.hands = hands;
  game.boneyard = tiles;
  game.chain = [];
  game.leftEnd = null;
  game.rightEnd = null;
  game.turnSeat = starter;
  game.consecutivePasses = 0;
  game.winnerSeat = null;
  game.lastEventText = `Comienza J${starter + 1}${bestDouble >= 0 ? ` (doble ${bestDouble})` : ''}.`;
  game.rematchVotes.clear();
}

export function buildDominoSnapshot(
  game: DominoInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const state: DominoPublicState = {
    phase: game.phase,
    myHand: game.hands.get(seat) ?? [],
    chain: game.chain,
    leftEnd: game.leftEnd,
    rightEnd: game.rightEnd,
    boneyardCount: game.boneyard.length,
    players: game.activeSeats.map((s) => {
      const h = game.hands.get(s) ?? [];
      return {
        seat: s,
        connected: Boolean(ctx.seats[s]?.connected),
        tileCount: h.length,
        pipSum:
          game.phase === 'finished' ? h.reduce((acc, t) => acc + t.a + t.b, 0) : null,
      };
    }),
    turnSeat: game.turnSeat,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'domino', state };
}

export function handleDominoMessage(
  game: DominoInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'domino:play') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    const hand = game.hands.get(seat) ?? [];
    const idx = hand.findIndex((t) => t.id === msg.tileId);
    if (idx < 0) return true;
    const tile = hand[idx];
    const fit = canPlaceDominoTile(tile, game.leftEnd, game.rightEnd);

    if (game.chain.length === 0) {
      hand.splice(idx, 1);
      game.chain.push({ id: tile.id, left: tile.a, right: tile.b, bySeat: seat });
      game.leftEnd = tile.a;
      game.rightEnd = tile.b;
    } else if (msg.end === 'left' && fit.canLeft && game.leftEnd !== null) {
      hand.splice(idx, 1);
      const placedLeft = tile.a === game.leftEnd ? tile.b : tile.a;
      const placedRight = game.leftEnd;
      game.chain.unshift({ id: tile.id, left: placedLeft, right: placedRight, bySeat: seat });
      game.leftEnd = placedLeft;
    } else if (msg.end === 'right' && fit.canRight && game.rightEnd !== null) {
      hand.splice(idx, 1);
      const placedLeft = game.rightEnd;
      const placedRight = tile.a === game.rightEnd ? tile.b : tile.a;
      game.chain.push({ id: tile.id, left: placedLeft, right: placedRight, bySeat: seat });
      game.rightEnd = placedRight;
    } else {
      ctx.sendError(seat, 'Esa ficha no encaja en ese extremo.');
      return true;
    }

    game.consecutivePasses = 0;

    if (hand.length === 0) {
      game.phase = 'finished';
      game.winnerSeat = seat;
      game.lastEventText = `¡Dominó! J${seat + 1} colocó su última ficha y gana.`;
    } else {
      const nextSeat =
        game.activeSeats[(game.activeSeats.indexOf(seat) + 1) % game.activeSeats.length];
      game.turnSeat = nextSeat;
      game.lastEventText = `J${seat + 1} colocó [${tile.a}|${tile.b}]. Turno de J${nextSeat + 1}.`;
    }
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'domino:draw') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    const hand = game.hands.get(seat) ?? [];
    const hasMove = hand.some((t) => {
      const f = canPlaceDominoTile(t, game.leftEnd, game.rightEnd);
      return f.canLeft || f.canRight;
    });
    if (hasMove) {
      ctx.sendError(seat, 'Tienes al menos una ficha jugable.');
      return true;
    }
    const tile = game.boneyard.pop();
    if (!tile) {
      ctx.sendError(seat, 'No quedan fichas en el pozo.');
      return true;
    }
    hand.push(tile);
    game.lastEventText = `J${seat + 1} robó 1 ficha del pozo.`;
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'domino:pass') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    const hand = game.hands.get(seat) ?? [];
    const hasMove = hand.some((t) => {
      const f = canPlaceDominoTile(t, game.leftEnd, game.rightEnd);
      return f.canLeft || f.canRight;
    });
    if (hasMove || game.boneyard.length > 0) {
      ctx.sendError(seat, 'Solo puedes pasar si no tienes jugada ni fichas en el pozo.');
      return true;
    }

    game.consecutivePasses += 1;
    if (game.consecutivePasses >= game.activeSeats.length) {
      game.phase = 'finished';
      let minPips = 9999;
      let winners: number[] = [];
      for (const s of game.activeSeats) {
        const pips = (game.hands.get(s) ?? []).reduce((sum, t) => sum + t.a + t.b, 0);
        if (pips < minPips) {
          minPips = pips;
          winners = [s];
        } else if (pips === minPips) {
          winners.push(s);
        }
      }
      game.winnerSeat = winners.length === 1 ? winners[0] : 'draw';
      game.lastEventText =
        game.winnerSeat === 'draw'
          ? `¡Cierre trancado! Empate a ${minPips} puntos.`
          : `¡Cierre trancado! J${game.winnerSeat + 1} gana con menos puntos (${minPips}).`;
    } else {
      const nextSeat =
        game.activeSeats[(game.activeSeats.indexOf(seat) + 1) % game.activeSeats.length];
      game.turnSeat = nextSeat;
      game.lastEventText = `J${seat + 1} pasó. Turno de J${nextSeat + 1}.`;
    }
    ctx.broadcast();
    return true;
  }

  return false;
}

// ============================================================
// 3. PÓKER TEXAS HOLD'EM (2-6P)
// ============================================================

export function createPoker52Deck(): PokerCardDTO[] {
  const suits: PokerCardDTO['suit'][] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const deck: PokerCardDTO[] = [];
  for (const suit of suits) {
    for (let rank = 2; rank <= 14; rank++) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return shuffleArr(deck);
}

export function compareHandVectors(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function evaluate5Cards(cards: PokerCardDTO[]): { vector: number[]; name: string } {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const isFlush = cards.every((c) => c.suit === cards[0].suit);

  const uniqueRanks = [...new Set(ranks)];
  let straightHigh = 0;
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[0] - uniqueRanks[4] === 4) {
      straightHigh = uniqueRanks[0];
    } else if (
      uniqueRanks[0] === 14 &&
      uniqueRanks[1] === 5 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 3 &&
      uniqueRanks[4] === 2
    ) {
      straightHigh = 5;
    }
  }

  const countsMap = new Map<number, number>();
  for (const r of ranks) countsMap.set(r, (countsMap.get(r) ?? 0) + 1);
  const groups = [...countsMap.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  if (isFlush && straightHigh > 0) {
    return {
      vector: [8, straightHigh],
      name: straightHigh === 14 ? 'Escalera Real' : 'Escalera de Color',
    };
  }
  if (groups[0][1] === 4) {
    return { vector: [7, groups[0][0], groups[1][0]], name: 'Póker' };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { vector: [6, groups[0][0], groups[1][0]], name: 'Full House' };
  }
  if (isFlush) {
    return { vector: [5, ...ranks], name: 'Color' };
  }
  if (straightHigh > 0) {
    return { vector: [4, straightHigh], name: 'Escalera' };
  }
  if (groups[0][1] === 3) {
    return {
      vector: [3, groups[0][0], groups[1][0], groups[2][0]],
      name: 'Trío',
    };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    return {
      vector: [2, groups[0][0], groups[1][0], groups[2][0]],
      name: 'Doble Pareja',
    };
  }
  if (groups[0][1] === 2) {
    return {
      vector: [1, groups[0][0], groups[1][0], groups[2][0], groups[3][0]],
      name: 'Pareja',
    };
  }
  return { vector: [0, ...ranks], name: 'Carta Alta' };
}

export function evaluateHoldem7(cards: PokerCardDTO[]): { vector: number[]; handName: string } {
  if (cards.length < 5) {
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    return { vector: [0, ...sorted.map((c) => c.rank)], handName: 'Carta Alta' };
  }
  let best = evaluate5Cards(cards.slice(0, 5));
  const n = cards.length;
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        for (let d = c + 1; d < n; d++) {
          for (let e = d + 1; e < n; e++) {
            const ev = evaluate5Cards([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (compareHandVectors(ev.vector, best.vector) > 0) {
              best = ev;
            }
          }
        }
      }
    }
  }
  return { vector: best.vector, handName: best.name };
}

interface PokerSeatState {
  seat: number;
  chips: number;
  cards: PokerCardDTO[];
  betThisStreet: number;
  totalBetHand: number;
  folded: boolean;
  allIn: boolean;
  busted: boolean;
  actedThisStreet: boolean;
  lastAction: string | null;
  bestHandName: string | null;
}

export interface PokerInternal {
  kind: 'poker';
  phase: 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'finished';
  matchId: number;
  buyIn: number;
  handNumber: number;
  activeSeats: number[];
  seatMap: Map<number, PokerSeatState>;
  deck: PokerCardDTO[];
  community: PokerCardDTO[];
  pot: number;
  currentBet: number;
  minRaise: number;
  dealerSeat: number;
  turnSeat: number | null;
  winnerSeats: number[];
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

const POKER_ALLOWED_BUYINS = new Set([50, 100, 250, 500]);

function getPokerBlinds(buyIn: number): { sb: number; bb: number } {
  const sb = Math.max(5, Math.round(buyIn * 0.05));
  return { sb, bb: sb * 2 };
}

export function createInitialPoker(): PokerInternal {
  return {
    kind: 'poker',
    phase: 'waiting',
    matchId: 0,
    buyIn: 100,
    handNumber: 0,
    activeSeats: [],
    seatMap: new Map(),
    deck: [],
    community: [],
    pot: 0,
    currentBet: 0,
    minRaise: 10,
    dealerSeat: 0,
    turnSeat: null,
    winnerSeats: [],
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–6).',
    rematchVotes: new Set(),
  };
}

export function nextPokerSeatMatching(
  game: PokerInternal,
  fromSeat: number,
  pred: (st: PokerSeatState) => boolean
): number | null {
  const n = game.activeSeats.length;
  const idx = game.activeSeats.indexOf(fromSeat);
  for (let i = 1; i <= n; i++) {
    const s = game.activeSeats[(idx + i) % n];
    const st = game.seatMap.get(s);
    if (st && pred(st)) return s;
  }
  return null;
}

function postPokerForcedBet(game: PokerInternal, st: PokerSeatState, amount: number, label: string) {
  const paid = Math.min(st.chips, amount);
  st.chips -= paid;
  st.betThisStreet += paid;
  st.totalBetHand += paid;
  game.pot += paid;
  if (st.chips === 0) st.allIn = true;
  st.lastAction = `${label} ${paid}`;
}

function startPokerHand(game: PokerInternal): void {
  const alive = game.activeSeats.filter((s) => (game.seatMap.get(s)?.chips ?? 0) > 0);
  if (alive.length <= 1) {
    game.phase = 'finished';
    game.winnerSeat = alive[0] ?? null;
    game.turnSeat = null;
    game.lastEventText =
      game.winnerSeat !== null ? `¡J${game.winnerSeat + 1} gana la mesa de Póker!` : 'Fin de la partida.';
    return;
  }

  game.handNumber += 1;
  game.deck = createPoker52Deck();
  game.community = [];
  game.pot = 0;
  game.winnerSeats = [];

  for (const s of game.activeSeats) {
    const st = game.seatMap.get(s)!;
    st.busted = st.chips <= 0;
    st.cards = st.busted ? [] : [game.deck.pop()!, game.deck.pop()!];
    st.betThisStreet = 0;
    st.totalBetHand = 0;
    st.folded = st.busted;
    st.allIn = false;
    st.actedThisStreet = false;
    st.lastAction = null;
    st.bestHandName = null;
  }

  const nextDealer =
    game.handNumber === 1
      ? alive[0]
      : (nextPokerSeatMatching(game, game.dealerSeat, (st) => !st.busted) ?? alive[0]);
  game.dealerSeat = nextDealer;

  const sbSeat =
    alive.length === 2
      ? nextDealer
      : (nextPokerSeatMatching(game, nextDealer, (st) => !st.busted) ?? alive[0]);
  const bbSeat = nextPokerSeatMatching(game, sbSeat, (st) => !st.busted) ?? alive[0];

  const { sb, bb } = getPokerBlinds(game.buyIn);
  postPokerForcedBet(game, game.seatMap.get(sbSeat)!, sb, 'SB');
  postPokerForcedBet(game, game.seatMap.get(bbSeat)!, bb, 'BB');

  game.phase = 'preflop';
  game.currentBet = Math.max(
    game.seatMap.get(sbSeat)!.betThisStreet,
    game.seatMap.get(bbSeat)!.betThisStreet
  );
  game.minRaise = bb;
  game.turnSeat = nextPokerSeatMatching(
    game,
    bbSeat,
    (st) => !st.folded && !st.busted && !st.allIn
  );

  // If blinds put players all-in with nobody left to act
  if (game.turnSeat === null || countCanActPoker(game) <= 1 && everyoneMatchedPoker(game)) {
    advancePokerStreetOrShowdown(game);
  } else {
    game.lastEventText = `Mano #${game.handNumber}. Ciegas ${sb}/${bb}. Turno de J${game.turnSeat + 1}.`;
  }
}

export function countInHandPoker(game: PokerInternal): number {
  return game.activeSeats.filter((s) => {
    const st = game.seatMap.get(s);
    return st && !st.folded && !st.busted;
  }).length;
}

export function countCanActPoker(game: PokerInternal): number {
  return game.activeSeats.filter((s) => {
    const st = game.seatMap.get(s);
    return st && !st.folded && !st.busted && !st.allIn;
  }).length;
}

export function everyoneMatchedPoker(game: PokerInternal): boolean {
  for (const s of game.activeSeats) {
    const st = game.seatMap.get(s);
    if (!st || st.folded || st.busted || st.allIn) continue;
    if (!st.actedThisStreet || st.betThisStreet < game.currentBet) return false;
  }
  return true;
}

export function settlePokerShowdown(game: PokerInternal, uncontestedWinner: number | null = null): void {
  game.phase = 'showdown';
  game.turnSeat = null;

  if (uncontestedWinner !== null) {
    const st = game.seatMap.get(uncontestedWinner)!;
    st.chips += game.pot;
    game.winnerSeats = [uncontestedWinner];
    game.lastEventText = `J${uncontestedWinner + 1} gana el bote (${game.pot}) sin oposición.`;
  } else {
    while (game.community.length < 5 && game.deck.length > 0) {
      game.community.push(game.deck.pop()!);
    }
    const contenders = game.activeSeats
      .map((s) => game.seatMap.get(s)!)
      .filter((st) => !st.folded && !st.busted);
    const evals = new Map<number, { vector: number[]; handName: string }>();
    for (const st of contenders) {
      const ev = evaluateHoldem7([...st.cards, ...game.community]);
      evals.set(st.seat, ev);
      st.bestHandName = ev.handName;
    }

    // Side-pot resolution by unique bet levels
    const betLevels = [
      ...new Set(
        game.activeSeats
          .map((s) => game.seatMap.get(s)!.totalBetHand)
          .filter((b) => b > 0)
      ),
    ].sort((a, b) => a - b);

    const overallWinners = new Set<number>();
    let prevLevel = 0;

    for (const lvl of betLevels) {
      let slicePot = 0;
      for (const s of game.activeSeats) {
        const st = game.seatMap.get(s)!;
        const contrib = Math.max(0, Math.min(st.totalBetHand, lvl) - prevLevel);
        slicePot += contrib;
      }
      prevLevel = lvl;
      if (slicePot <= 0) continue;

      const eligible = contenders.filter((st) => st.totalBetHand >= lvl);
      if (eligible.length === 0) continue;

      let bestVec = evals.get(eligible[0].seat)!.vector;
      let levelWinners = [eligible[0]];
      for (let i = 1; i < eligible.length; i++) {
        const vec = evals.get(eligible[i].seat)!.vector;
        const cmp = compareHandVectors(vec, bestVec);
        if (cmp > 0) {
          bestVec = vec;
          levelWinners = [eligible[i]];
        } else if (cmp === 0) {
          levelWinners.push(eligible[i]);
        }
      }

      const share = Math.floor(slicePot / levelWinners.length);
      let rem = slicePot - share * levelWinners.length;
      for (const w of levelWinners) {
        w.chips += share + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
        overallWinners.add(w.seat);
      }
    }

    game.winnerSeats = [...overallWinners];
    const desc = game.winnerSeats
      .map((s) => `J${s + 1} (${game.seatMap.get(s)?.bestHandName ?? ''})`)
      .join(', ');
    game.lastEventText = `Showdown · Gana ${desc} el bote de ${game.pot}.`;
  }

  // Check tournament finish
  const stillWithChips = game.activeSeats.filter((s) => (game.seatMap.get(s)?.chips ?? 0) > 0);
  if (stillWithChips.length <= 1) {
    game.phase = 'finished';
    game.winnerSeat = stillWithChips[0] ?? game.winnerSeats[0] ?? null;
  }
}

export function advancePokerStreetOrShowdown(game: PokerInternal): void {
  const remaining = game.activeSeats.filter((s) => {
    const st = game.seatMap.get(s)!;
    return !st.folded && !st.busted;
  });
  if (remaining.length === 1) {
    settlePokerShowdown(game, remaining[0]);
    return;
  }

  if (game.phase === 'river') {
    settlePokerShowdown(game, null);
    return;
  }

  if (game.phase === 'preflop') {
    game.community.push(game.deck.pop()!, game.deck.pop()!, game.deck.pop()!);
    game.phase = 'flop';
  } else if (game.phase === 'flop') {
    game.community.push(game.deck.pop()!);
    game.phase = 'turn';
  } else if (game.phase === 'turn') {
    game.community.push(game.deck.pop()!);
    game.phase = 'river';
  }

  for (const s of game.activeSeats) {
    const st = game.seatMap.get(s)!;
    st.betThisStreet = 0;
    st.actedThisStreet = false;
  }
  game.currentBet = 0;
  game.minRaise = getPokerBlinds(game.buyIn).bb;

  if (countCanActPoker(game) <= 1) {
    advancePokerStreetOrShowdown(game);
    return;
  }

  game.turnSeat = nextPokerSeatMatching(
    game,
    game.dealerSeat,
    (st) => !st.folded && !st.busted && !st.allIn
  );
  game.lastEventText = `Mesa (${game.phase.toUpperCase()}) · Turno de J${(game.turnSeat ?? 0) + 1}.`;
}

export function startPokerMatch(game: PokerInternal, activeSeats: number[]): void {
  game.matchId += 1;
  game.activeSeats = [...activeSeats];
  game.seatMap = new Map();
  game.handNumber = 0;
  game.winnerSeat = null;
  game.rematchVotes.clear();
  for (const s of activeSeats) {
    game.seatMap.set(s, {
      seat: s,
      chips: game.buyIn,
      cards: [],
      betThisStreet: 0,
      totalBetHand: 0,
      folded: false,
      allIn: false,
      busted: false,
      actedThisStreet: false,
      lastAction: null,
      bestHandName: null,
    });
  }
  startPokerHand(game);
}

export function buildPokerSnapshot(
  game: PokerInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const showAll =
    (game.phase === 'showdown' || game.phase === 'finished') && countInHandPoker(game) > 1;
  const players = game.activeSeats.map((s) => {
    const st = game.seatMap.get(s);
    if (!st) {
      return {
        seat: s,
        connected: Boolean(ctx.seats[s]?.connected),
        chips: game.buyIn,
        betThisStreet: 0,
        totalBetHand: 0,
        folded: false,
        allIn: false,
        busted: false,
        lastAction: '',
        revealedCards: null,
        bestHandName: null,
      };
    }
    return {
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      chips: st.chips,
      betThisStreet: st.betThisStreet,
      totalBetHand: st.totalBetHand,
      folded: st.folded,
      allIn: st.allIn,
      busted: st.busted,
      lastAction: st.lastAction,
      revealedCards: showAll && !st.folded && !st.busted ? st.cards : null,
      bestHandName: st.bestHandName,
    };
  });

  const state: PokerPublicState = {
    phase: game.phase,
    matchId: game.matchId,
    buyIn: game.buyIn,
    handNumber: game.handNumber,
    myCards: game.seatMap.get(seat)?.cards ?? [],
    community: game.community,
    pot: game.pot,
    currentBet: game.currentBet,
    minRaise: game.minRaise,
    dealerSeat: game.dealerSeat,
    turnSeat: game.turnSeat,
    players,
    winnerSeats: game.winnerSeats,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'poker', state };
}

export function handlePokerMessage(
  game: PokerInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'poker:set_buyin') {
    if (game.phase !== 'waiting') return false;
    const firstSeat = ctx.seats.findIndex(Boolean);
    const hostSeat = game.activeSeats[0] ?? (firstSeat >= 0 ? firstSeat : 0);
    if (seat !== hostSeat) {
      ctx.sendError(seat, 'Solo el anfitrión puede cambiar la entrada de la mesa.');
      return false;
    }
    const nextBuyIn = Math.round(Number(msg.buyIn));
    if (!POKER_ALLOWED_BUYINS.has(nextBuyIn)) {
      ctx.sendError(seat, 'Entrada no válida (50, 100, 250 o 500 Xoin).');
      return false;
    }
    game.buyIn = nextBuyIn;
    game.lastEventText = `Entrada de la mesa fijada en ${nextBuyIn} Xoin.`;
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'poker:next_hand') {
    if (game.phase !== 'showdown') return true;
    startPokerHand(game);
    ctx.broadcast();
    return true;
  }

  if (msg.type !== 'poker:action') return false;
  if (
    game.phase === 'waiting' ||
    game.phase === 'showdown' ||
    game.phase === 'finished' ||
    game.turnSeat !== seat
  ) {
    return true;
  }

  const st = game.seatMap.get(seat);
  if (!st || st.folded || st.allIn || st.busted) return true;

  if (msg.action === 'fold') {
    st.folded = true;
    st.actedThisStreet = true;
    st.lastAction = 'Retirado';
    game.lastEventText = `J${seat + 1} se retiró.`;
  } else if (msg.action === 'check_call') {
    const toCall = Math.max(0, game.currentBet - st.betThisStreet);
    const paid = Math.min(st.chips, toCall);
    st.chips -= paid;
    st.betThisStreet += paid;
    st.totalBetHand += paid;
    game.pot += paid;
    if (st.chips === 0) st.allIn = true;
    st.actedThisStreet = true;
    st.lastAction = paid === 0 ? 'Check' : `Call ${paid}`;
    game.lastEventText = `J${seat + 1} hizo ${st.lastAction}.`;
  } else if (msg.action === 'allin' || msg.action === 'raise') {
    const maxTotal = st.betThisStreet + st.chips;
    const desiredTotal =
      msg.action === 'allin'
        ? maxTotal
        : Math.min(maxTotal, Math.max(game.currentBet + game.minRaise, Math.round(msg.raiseTo ?? 0)));
    const added = Math.max(0, desiredTotal - st.betThisStreet);
    if (added <= 0) return true;

    st.chips -= added;
    st.betThisStreet += added;
    st.totalBetHand += added;
    game.pot += added;
    if (st.chips === 0) st.allIn = true;
    st.actedThisStreet = true;

    if (st.betThisStreet > game.currentBet) {
      const diff = st.betThisStreet - game.currentBet;
      if (diff >= game.minRaise) game.minRaise = diff;
      game.currentBet = st.betThisStreet;
      for (const s of game.activeSeats) {
        if (s !== seat) {
          const other = game.seatMap.get(s)!;
          if (!other.folded && !other.allIn && !other.busted) {
            other.actedThisStreet = false;
          }
        }
      }
      st.lastAction = st.allIn ? `All-In ${st.betThisStreet}` : `Subió a ${st.betThisStreet}`;
    } else {
      st.lastAction = st.allIn ? `All-In ${st.betThisStreet}` : `Call ${added}`;
    }
    game.lastEventText = `J${seat + 1}: ${st.lastAction}.`;
  }

  if (countInHandPoker(game) <= 1) {
    const sole = game.activeSeats.find((s) => {
      const x = game.seatMap.get(s)!;
      return !x.folded && !x.busted;
    });
    settlePokerShowdown(game, sole ?? null);
    ctx.broadcast();
    return true;
  }

  if (everyoneMatchedPoker(game)) {
    advancePokerStreetOrShowdown(game);
  } else {
    const nxt = nextPokerSeatMatching(
      game,
      seat,
      (x) => !x.folded && !x.busted && !x.allIn && (!x.actedThisStreet || x.betThisStreet < game.currentBet)
    );
    if (nxt === null) {
      advancePokerStreetOrShowdown(game);
    } else {
      game.turnSeat = nxt;
    }
  }

  ctx.broadcast();
  return true;
}
