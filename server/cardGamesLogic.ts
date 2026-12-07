import type {
  ChinchonPublicState,
  ClientToServerMessage,
  MentirosoPublicState,
  PresidentePublicState,
  RondaPublicState,
  RoomGameSnapshot,
  SpanishCardDTO,
  SpanishCardSuit,
  UnoCardDTO,
  UnoColor,
  UnoPublicState,
  UnoValue,
} from './types.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';

export const SPANISH_SUITS: SpanishCardSuit[] = ['oros', 'copas', 'espadas', 'bastos'];
export const SPANISH_RANKS: number[] = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
export const PRESIDENTE_RANK_ORDER: number[] = [3, 4, 5, 6, 7, 10, 11, 12, 1, 2];

export function shuffleArr<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createSpanish40Deck(): SpanishCardDTO[] {
  const deck: SpanishCardDTO[] = [];
  for (const suit of SPANISH_SUITS) {
    for (const rank of SPANISH_RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return shuffleArr(deck);
}

export function spanishRankLabel(rank: number): string {
  if (rank === 1) return 'As';
  if (rank === 10) return 'Sota';
  if (rank === 11) return 'Caballo';
  if (rank === 12) return 'Rey';
  return String(rank);
}

export function presidenteRankStrength(rank: number): number {
  return PRESIDENTE_RANK_ORDER.indexOf(rank);
}

export function sortPresidenteHand(cards: SpanishCardDTO[]): SpanishCardDTO[] {
  return [...cards].sort((a, b) => {
    const diff = presidenteRankStrength(a.rank) - presidenteRankStrength(b.rank);
    if (diff !== 0) return diff;
    return SPANISH_SUITS.indexOf(a.suit) - SPANISH_SUITS.indexOf(b.suit);
  });
}

export function canPlayPresidenteCards(
  selected: SpanishCardDTO[],
  tableRank: number | null,
  tableCount: number
): boolean {
  if (selected.length === 0 || selected.length > 4) return false;
  const rank = selected[0].rank;
  if (!selected.every((c) => c.rank === rank)) return false;
  if (tableRank === null) return true;
  if (rank === 2) {
    // Un 2 corta/limpia la mesa si iguala o supera la cantidad o con cualquier 2 sobre carta única/pareja
    return selected.length >= Math.max(1, tableCount - 1);
  }
  if (selected.length !== tableCount) return false;
  return presidenteRankStrength(rank) > presidenteRankStrength(tableRank);
}

export function chinchonCardValue(rank: number): number {
  return rank >= 10 ? 10 : rank;
}

export interface ChinchonEvalResult {
  deadwoodPoints: number;
  deadwoodIds: string[];
  meldGroups: SpanishCardDTO[][];
  isChinchon: boolean;
  canClose: boolean;
}

export function evaluateChinchonHand(cards: SpanishCardDTO[]): ChinchonEvalResult {
  if (cards.length === 0) {
    return { deadwoodPoints: 0, deadwoodIds: [], meldGroups: [], isChinchon: false, canClose: false };
  }

  // Check 7-card pure Chinchon run (same suit, 7 consecutive cards)
  if (cards.length === 7 && cards.every((c) => c.suit === cards[0].suit)) {
    const idxs = cards.map((c) => SPANISH_RANKS.indexOf(c.rank)).sort((a, b) => a - b);
    let consecutive = true;
    for (let i = 1; i < idxs.length; i++) {
      if (idxs[i] !== idxs[i - 1] + 1) {
        consecutive = false;
        break;
      }
    }
    if (consecutive) {
      return {
        deadwoodPoints: -100,
        deadwoodIds: [],
        meldGroups: [[...cards]],
        isChinchon: true,
        canClose: true,
      };
    }
  }

  // Generate all valid candidate melds from the hand (subsets of size >= 3)
  const melds: { mask: number; cards: SpanishCardDTO[] }[] = [];
  const n = cards.length;

  // Sets (same rank, size 3 or 4)
  const byRank = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const arr = byRank.get(cards[i].rank) ?? [];
    arr.push(i);
    byRank.set(cards[i].rank, arr);
  }
  for (const idxs of byRank.values()) {
    if (idxs.length >= 3) {
      // Size 3 subsets
      for (let a = 0; a < idxs.length; a++) {
        for (let b = a + 1; b < idxs.length; b++) {
          for (let c = b + 1; c < idxs.length; c++) {
            const m = (1 << idxs[a]) | (1 << idxs[b]) | (1 << idxs[c]);
            melds.push({ mask: m, cards: [cards[idxs[a]], cards[idxs[b]], cards[idxs[c]]] });
          }
        }
      }
      if (idxs.length === 4) {
        const m = (1 << idxs[0]) | (1 << idxs[1]) | (1 << idxs[2]) | (1 << idxs[3]);
        melds.push({ mask: m, cards: idxs.map((idx) => cards[idx]) });
      }
    }
  }

  // Runs (same suit consecutive in SPANISH_RANKS, size 3..n)
  for (const suit of SPANISH_SUITS) {
    const suitItems = cards
      .map((c, idx) => ({ c, idx, order: SPANISH_RANKS.indexOf(c.rank) }))
      .filter((x) => x.c.suit === suit)
      .sort((a, b) => a.order - b.order);
    for (let start = 0; start < suitItems.length; start++) {
      const run: typeof suitItems = [suitItems[start]];
      let mask = 1 << suitItems[start].idx;
      for (let end = start + 1; end < suitItems.length; end++) {
        if (suitItems[end].order === suitItems[end - 1].order + 1) {
          run.push(suitItems[end]);
          mask |= 1 << suitItems[end].idx;
          if (run.length >= 3) {
            melds.push({ mask, cards: run.map((r) => r.c) });
          }
        } else {
          break;
        }
      }
    }
  }

  let bestMask = 0;
  let bestDeadwood = cards.reduce((sum, c) => sum + chinchonCardValue(c.rank), 0);
  let bestGroups: SpanishCardDTO[][] = [];

  const search = (meldIdx: number, usedMask: number, chosen: SpanishCardDTO[][]) => {
    let dw = 0;
    for (let i = 0; i < n; i++) {
      if ((usedMask & (1 << i)) === 0) dw += chinchonCardValue(cards[i].rank);
    }
    if (dw < bestDeadwood) {
      bestDeadwood = dw;
      bestMask = usedMask;
      bestGroups = [...chosen];
    }
    for (let i = meldIdx; i < melds.length; i++) {
      if ((usedMask & melds[i].mask) === 0) {
        chosen.push(melds[i].cards);
        search(i + 1, usedMask | melds[i].mask, chosen);
        chosen.pop();
      }
    }
  };

  search(0, 0, []);

  const deadwoodIds: string[] = [];
  for (let i = 0; i < n; i++) {
    if ((bestMask & (1 << i)) === 0) deadwoodIds.push(cards[i].id);
  }
  const finalPoints = bestDeadwood === 0 && bestGroups.length > 0 ? -10 : bestDeadwood;
  const canClose = cards.length === 7 && (bestDeadwood <= 5);

  return {
    deadwoodPoints: finalPoints,
    deadwoodIds,
    meldGroups: bestGroups,
    isChinchon: false,
    canClose,
  };
}

// ============================================================
// 1. EL PRESIDENTE / EL CULO
// ============================================================

export interface PresidenteInternal {
  kind: 'presidente';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  hands: Map<number, SpanishCardDTO[]>;
  passedThisTrick: Set<number>;
  finishOrder: number[];
  turnSeat: number;
  tableRank: number | null;
  tableCount: number;
  tableCards: SpanishCardDTO[];
  lastPlayerSeat: number | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialPresidente(): PresidenteInternal {
  return {
    kind: 'presidente',
    phase: 'waiting',
    activeSeats: [],
    hands: new Map(),
    passedThisTrick: new Set(),
    finishOrder: [],
    turnSeat: 0,
    tableRank: null,
    tableCount: 0,
    tableCards: [],
    lastPlayerSeat: null,
    lastEventText: 'Esperando jugadores (2–6).',
    rematchVotes: new Set(),
  };
}

export function startPresidenteMatch(game: PresidenteInternal, activeSeats: number[]): void {
  const deck = createSpanish40Deck();
  const hands = new Map<number, SpanishCardDTO[]>();
  for (const s of activeSeats) hands.set(s, []);
  deck.forEach((card, i) => {
    const s = activeSeats[i % activeSeats.length];
    hands.get(s)!.push(card);
  });
  let starter = activeSeats[0];
  for (const s of activeSeats) {
    hands.set(s, sortPresidenteHand(hands.get(s)!));
    if (hands.get(s)!.some((c) => c.suit === 'oros' && c.rank === 3)) {
      starter = s;
    }
  }
  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.hands = hands;
  game.passedThisTrick = new Set();
  game.finishOrder = [];
  game.turnSeat = starter;
  game.tableRank = null;
  game.tableCount = 0;
  game.tableCards = [];
  game.lastPlayerSeat = null;
  game.lastEventText = `Comienza J${starter + 1}. ¡Sé el primero en quedarte sin cartas!`;
  game.rematchVotes.clear();
}

export function nextActivePresidenteSeat(game: PresidenteInternal, fromSeat: number, ignorePassed = false): number {
  const idx = game.activeSeats.indexOf(fromSeat);
  for (let offset = 1; offset <= game.activeSeats.length; offset++) {
    const s = game.activeSeats[(idx + offset) % game.activeSeats.length];
    const hand = game.hands.get(s) ?? [];
    if (hand.length === 0) continue;
    if (!ignorePassed && game.passedThisTrick.has(s)) continue;
    return s;
  }
  return fromSeat;
}

export function checkPresidenteRoundEnd(game: PresidenteInternal): void {
  const stillPlaying = game.activeSeats.filter((s) => (game.hands.get(s)?.length ?? 0) > 0);
  if (stillPlaying.length <= 1) {
    for (const s of stillPlaying) {
      if (!game.finishOrder.includes(s)) game.finishOrder.push(s);
    }
    game.phase = 'finished';
    const pres = game.finishOrder[0];
    const culo = game.finishOrder[game.finishOrder.length - 1];
    game.lastEventText = `Partida terminada: J${pres + 1} es Presidente y J${culo + 1} es el Culo.`;
  }
}

export function buildPresidenteSnapshot(
  game: PresidenteInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const players = game.activeSeats.map((s) => {
    const fIdx = game.finishOrder.indexOf(s);
    return {
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      cardCount: game.hands.get(s)?.length ?? 0,
      passedThisTrick: game.passedThisTrick.has(s),
      finishOrder: fIdx >= 0 ? fIdx : null,
    };
  });

  const state: PresidentePublicState = {
    phase: game.phase,
    myHand: game.hands.get(seat) ?? [],
    players,
    turnSeat: game.turnSeat,
    tableRank: game.tableRank,
    tableCount: game.tableCount,
    tableCards: game.tableCards,
    lastPlayerSeat: game.lastPlayerSeat,
    finishOrder: game.finishOrder,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };

  return { gameId: 'presidente', state };
}

export function handlePresidenteMessage(
  game: PresidenteInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'presidente:play') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    const hand = game.hands.get(seat) ?? [];
    const selected = msg.cardIds
      .map((id) => hand.find((c) => c.id === id))
      .filter((c): c is SpanishCardDTO => Boolean(c));
    if (selected.length !== msg.cardIds.length) {
      ctx.sendError(seat, 'Cartas inválidas.');
      return true;
    }
    if (!canPlayPresidenteCards(selected, game.tableRank, game.tableCount)) {
      ctx.sendError(seat, 'Jugada no válida respecto a la mesa.');
      return true;
    }

    const playedIds = new Set(selected.map((c) => c.id));
    const remaining = hand.filter((c) => !playedIds.has(c.id));
    game.hands.set(seat, remaining);

    const playedRank = selected[0].rank;
    const finishedNow = remaining.length === 0;
    if (finishedNow && !game.finishOrder.includes(seat)) {
      game.finishOrder.push(seat);
    }

    if (playedRank === 2) {
      game.tableRank = null;
      game.tableCount = 0;
      game.tableCards = [];
      game.lastPlayerSeat = null;
      game.passedThisTrick.clear();
      game.lastEventText = `J${seat + 1} tiró ${selected.length}x Dos y limpió la mesa.`;
      checkPresidenteRoundEnd(game);
      if (game.phase === 'playing') {
        game.turnSeat = finishedNow ? nextActivePresidenteSeat(game, seat, true) : seat;
      }
      ctx.broadcast();
      return true;
    }

    game.tableRank = playedRank;
    game.tableCount = selected.length;
    game.tableCards = selected;
    game.lastPlayerSeat = seat;
    game.lastEventText = `J${seat + 1} jugó ${selected.length}x ${spanishRankLabel(playedRank)}.`;

    checkPresidenteRoundEnd(game);
    if (game.phase === 'playing') {
      const candidates = game.activeSeats.filter(
        (s) => (game.hands.get(s)?.length ?? 0) > 0 && !game.passedThisTrick.has(s) && s !== seat
      );
      if (candidates.length === 0) {
        game.tableRank = null;
        game.tableCount = 0;
        game.tableCards = [];
        game.lastPlayerSeat = null;
        game.passedThisTrick.clear();
        game.turnSeat = finishedNow ? nextActivePresidenteSeat(game, seat, true) : seat;
      } else {
        game.turnSeat = nextActivePresidenteSeat(game, seat, false);
      }
    }
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'presidente:pass') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    if (game.tableRank === null) {
      ctx.sendError(seat, 'No puedes pasar abriendo baza.');
      return true;
    }
    game.passedThisTrick.add(seat);
    game.lastEventText = `J${seat + 1} pasó.`;

    const remainingActive = game.activeSeats.filter(
      (s) => (game.hands.get(s)?.length ?? 0) > 0 && !game.passedThisTrick.has(s)
    );

    if (
      remainingActive.length === 0 ||
      (remainingActive.length === 1 && remainingActive[0] === game.lastPlayerSeat)
    ) {
      const winnerOfTrick =
        game.lastPlayerSeat !== null && (game.hands.get(game.lastPlayerSeat)?.length ?? 0) > 0
          ? game.lastPlayerSeat
          : nextActivePresidenteSeat(game, seat, true);
      game.tableRank = null;
      game.tableCount = 0;
      game.tableCards = [];
      game.lastPlayerSeat = null;
      game.passedThisTrick.clear();
      game.turnSeat = winnerOfTrick;
      game.lastEventText = `Baza cerrada. Abre J${winnerOfTrick + 1}.`;
    } else {
      game.turnSeat = nextActivePresidenteSeat(game, seat, false);
    }
    ctx.broadcast();
    return true;
  }

  return false;
}

// ============================================================
// 2. EL MENTIROSO (2-6P)
// ============================================================

export interface MentirosoInternal {
  kind: 'mentiroso';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  hands: Map<number, SpanishCardDTO[]>;
  pile: SpanishCardDTO[];
  lastPlayedCards: SpanishCardDTO[];
  lastPlaySeat: number | null;
  currentDeclaredRank: number | null;
  pendingWinnerSeat: number | null;
  turnSeat: number;
  revealedLastPlay: MentirosoPublicState['revealedLastPlay'];
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialMentiroso(): MentirosoInternal {
  return {
    kind: 'mentiroso',
    phase: 'waiting',
    activeSeats: [],
    hands: new Map(),
    pile: [],
    lastPlayedCards: [],
    lastPlaySeat: null,
    currentDeclaredRank: null,
    pendingWinnerSeat: null,
    turnSeat: 0,
    revealedLastPlay: null,
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–6).',
    rematchVotes: new Set(),
  };
}

export function startMentirosoMatch(game: MentirosoInternal, activeSeats: number[]): void {
  const deck = createSpanish40Deck();
  const hands = new Map<number, SpanishCardDTO[]>();
  for (const s of activeSeats) hands.set(s, []);
  deck.forEach((c, idx) => hands.get(activeSeats[idx % activeSeats.length])!.push(c));
  for (const s of activeSeats) hands.set(s, sortPresidenteHand(hands.get(s)!));

  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.hands = hands;
  game.pile = [];
  game.lastPlayedCards = [];
  game.lastPlaySeat = null;
  game.currentDeclaredRank = null;
  game.pendingWinnerSeat = null;
  game.turnSeat = activeSeats[0];
  game.revealedLastPlay = null;
  game.winnerSeat = null;
  game.lastEventText = `Comienza J${activeSeats[0] + 1}. Declara el valor al abrir el montón.`;
  game.rematchVotes.clear();
}

export function nextMentirosoSeat(game: MentirosoInternal, current: number): number {
  const idx = game.activeSeats.indexOf(current);
  return game.activeSeats[(idx + 1) % game.activeSeats.length];
}

export function buildMentirosoSnapshot(
  game: MentirosoInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const state: MentirosoPublicState = {
    phase: game.phase,
    myHand: game.hands.get(seat) ?? [],
    players: game.activeSeats.map((s) => ({
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      cardCount: game.hands.get(s)?.length ?? 0,
    })),
    turnSeat: game.turnSeat,
    pileCount: game.pile.length,
    currentDeclaredRank: game.currentDeclaredRank,
    lastPlaySeat: game.lastPlaySeat,
    lastPlayCount: game.lastPlayedCards.length,
    revealedLastPlay: game.revealedLastPlay,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'mentiroso', state };
}

export function handleMentirosoMessage(
  game: MentirosoInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'mentiroso:play') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    // If previous player emptied hand and next player plays without calling Mentiroso, previous wins
    if (game.pendingWinnerSeat !== null && game.pendingWinnerSeat !== seat) {
      game.phase = 'finished';
      game.winnerSeat = game.pendingWinnerSeat;
      game.lastEventText = `¡J${game.pendingWinnerSeat + 1} ganó sin ser descubierto!`;
      ctx.broadcast();
      return true;
    }

    const hand = game.hands.get(seat) ?? [];
    if (msg.cardIds.length < 1 || msg.cardIds.length > 3) {
      ctx.sendError(seat, 'Juega entre 1 y 3 cartas.');
      return true;
    }
    const chosen = msg.cardIds
      .map((id) => hand.find((c) => c.id === id))
      .filter((c): c is SpanishCardDTO => Boolean(c));
    if (chosen.length !== msg.cardIds.length) {
      ctx.sendError(seat, 'Cartas inválidas.');
      return true;
    }

    let declaredRank = game.currentDeclaredRank;
    if (declaredRank === null) {
      if (!msg.claimedRank || !SPANISH_RANKS.includes(msg.claimedRank)) {
        ctx.sendError(seat, 'Elige qué figura o número declaras.');
        return true;
      }
      declaredRank = msg.claimedRank;
    }

    const chosenIds = new Set(chosen.map((c) => c.id));
    const remaining = hand.filter((c) => !chosenIds.has(c.id));
    game.hands.set(seat, remaining);
    game.pile.push(...chosen);
    game.lastPlayedCards = chosen;
    game.lastPlaySeat = seat;
    game.currentDeclaredRank = declaredRank;
    game.revealedLastPlay = null;

    if (remaining.length === 0) {
      game.pendingWinnerSeat = seat;
      game.lastEventText = `J${seat + 1} jugó sus últimas ${chosen.length} cartas (${spanishRankLabel(declaredRank)}). ¡Puedes llamarle Mentiroso!`;
    } else {
      game.pendingWinnerSeat = null;
      game.lastEventText = `J${seat + 1} tiró ${chosen.length} carta(s) diciendo "${spanishRankLabel(declaredRank)}".`;
    }
    game.turnSeat = nextMentirosoSeat(game, seat);
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'mentiroso:call') {
    if (game.phase !== 'playing') return true;
    if (game.lastPlaySeat === null || game.lastPlaySeat === seat || game.lastPlayedCards.length === 0) {
      return true;
    }
    const targetSeat = game.lastPlaySeat;
    const rank = game.currentDeclaredRank;
    const wasLiar = game.lastPlayedCards.some((c) => c.rank !== rank);

    game.revealedLastPlay = {
      accuserSeat: seat,
      targetSeat,
      wasLiar,
      cards: [...game.lastPlayedCards],
    };

    const loserSeat = wasLiar ? targetSeat : seat;
    const loserHand = game.hands.get(loserSeat) ?? [];
    game.hands.set(loserSeat, sortPresidenteHand([...loserHand, ...game.pile]));
    game.pile = [];
    game.lastPlayedCards = [];
    game.lastPlaySeat = null;
    game.currentDeclaredRank = null;

    if (!wasLiar && game.pendingWinnerSeat === targetSeat) {
      game.phase = 'finished';
      game.winnerSeat = targetSeat;
      game.pendingWinnerSeat = null;
      game.lastEventText = `¡J${targetSeat + 1} decía la verdad y ganó la partida!`;
      ctx.broadcast();
      return true;
    }

    game.pendingWinnerSeat = null;
    game.turnSeat = wasLiar ? seat : targetSeat;
    game.lastEventText = wasLiar
      ? `¡Cazado! J${targetSeat + 1} mentía y se lleva el montón. Abre J${seat + 1}.`
      : `¡Decía la verdad! J${seat + 1} se lleva el montón. Abre J${targetSeat + 1}.`;
    ctx.broadcast();
    return true;
  }

  return false;
}

// ============================================================
// 3. EL UNO (2-6P)
// ============================================================

export interface UnoInternal {
  kind: 'uno';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  deck: UnoCardDTO[];
  discard: UnoCardDTO[];
  hands: Map<number, UnoCardDTO[]>;
  saidUno: Set<number>;
  activeColor: Exclude<UnoColor, 'wild'>;
  direction: 1 | -1;
  turnSeat: number;
  drawnPlayableCardId: string | null;
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

const UNO_COLORS: Exclude<UnoColor, 'wild'>[] = ['red', 'blue', 'green', 'yellow'];

export function createUnoDeck(): UnoCardDTO[] {
  const deck: UnoCardDTO[] = [];
  let seq = 0;
  for (const color of UNO_COLORS) {
    deck.push({ id: `u-${seq++}`, color, value: '0' });
    const vals: UnoValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
    for (const v of vals) {
      deck.push({ id: `u-${seq++}`, color, value: v });
      deck.push({ id: `u-${seq++}`, color, value: v });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `u-${seq++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `u-${seq++}`, color: 'wild', value: 'wild4' });
  }
  return shuffleArr(deck);
}

export function isUnoCardPlayable(
  card: UnoCardDTO,
  topCard: UnoCardDTO | null,
  activeColor: Exclude<UnoColor, 'wild'>
): boolean {
  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (topCard && card.value === topCard.value) return true;
  return false;
}

export function createInitialUno(): UnoInternal {
  return {
    kind: 'uno',
    phase: 'waiting',
    activeSeats: [],
    deck: [],
    discard: [],
    hands: new Map(),
    saidUno: new Set(),
    activeColor: 'red',
    direction: 1,
    turnSeat: 0,
    drawnPlayableCardId: null,
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–6).',
    rematchVotes: new Set(),
  };
}

export function startUnoMatch(game: UnoInternal, activeSeats: number[]): void {
  const deck = createUnoDeck();
  const hands = new Map<number, UnoCardDTO[]>();
  for (const s of activeSeats) hands.set(s, []);
  for (let i = 0; i < 7; i++) {
    for (const s of activeSeats) {
      const card = deck.pop();
      if (card) hands.get(s)!.push(card);
    }
  }
  // Pick a non-wild starting card
  let firstIdx = deck.findIndex((c) => c.color !== 'wild' && !['skip', 'reverse', 'draw2'].includes(c.value));
  if (firstIdx < 0) firstIdx = deck.length - 1;
  const [starterCard] = deck.splice(firstIdx, 1);

  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.deck = deck;
  game.discard = [starterCard];
  game.hands = hands;
  game.saidUno = new Set();
  game.activeColor = starterCard.color === 'wild' ? 'red' : starterCard.color;
  game.direction = 1;
  game.turnSeat = activeSeats[0];
  game.drawnPlayableCardId = null;
  game.winnerSeat = null;
  game.lastEventText = `Comienza J${activeSeats[0] + 1}.`;
  game.rematchVotes.clear();
}

function drawUnoCards(game: UnoInternal, targetSeat: number, count: number): UnoCardDTO[] {
  const hand = game.hands.get(targetSeat) ?? [];
  const drawn: UnoCardDTO[] = [];
  for (let i = 0; i < count; i++) {
    if (game.deck.length === 0) {
      if (game.discard.length <= 1) break;
      const top = game.discard[game.discard.length - 1];
      const recycled = game.discard.slice(0, -1);
      game.deck = shuffleArr(recycled);
      game.discard = [top];
    }
    const c = game.deck.pop();
    if (c) {
      hand.push(c);
      drawn.push(c);
    }
  }
  game.hands.set(targetSeat, hand);
  game.saidUno.delete(targetSeat);
  return drawn;
}

export function stepUnoSeat(game: UnoInternal, fromSeat: number, steps = 1): number {
  const n = game.activeSeats.length;
  const idx = game.activeSeats.indexOf(fromSeat);
  const nextIdx = (((idx + game.direction * steps) % n) + n) % n;
  return game.activeSeats[nextIdx];
}

export function buildUnoSnapshot(game: UnoInternal, seat: number, ctx: ExtraRoomCtx): RoomGameSnapshot {
  const topCard = game.discard.length > 0 ? game.discard[game.discard.length - 1] : null;
  const state: UnoPublicState = {
    phase: game.phase,
    myHand: game.hands.get(seat) ?? [],
    players: game.activeSeats.map((s) => ({
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      cardCount: game.hands.get(s)?.length ?? 0,
      saidUno: game.saidUno.has(s),
    })),
    topCard,
    activeColor: game.activeColor,
    direction: game.direction,
    deckCount: game.deck.length,
    turnSeat: game.turnSeat,
    drawnPlayableCardId: game.turnSeat === seat ? game.drawnPlayableCardId : null,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'uno', state };
}

export function handleUnoMessage(
  game: UnoInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'uno:call_uno') {
    if (game.phase !== 'playing') return true;
    const hand = game.hands.get(seat) ?? [];
    if (hand.length <= 2) {
      game.saidUno.add(seat);
      game.lastEventText = `¡J${seat + 1} gritó UNO!`;
      ctx.broadcast();
    }
    return true;
  }

  if (msg.type === 'uno:catch_uno') {
    if (game.phase !== 'playing' || msg.targetSeat === seat) return true;
    const targetHand = game.hands.get(msg.targetSeat) ?? [];
    if (targetHand.length === 1 && !game.saidUno.has(msg.targetSeat)) {
      drawUnoCards(game, msg.targetSeat, 2);
      game.lastEventText = `¡J${seat + 1} pilló a J${msg.targetSeat + 1} sin decir UNO (+2 cartas)!`;
      ctx.broadcast();
    }
    return true;
  }

  if (msg.type === 'uno:play') {
    if (game.phase !== 'playing' || game.turnSeat !== seat) return true;
    if (game.drawnPlayableCardId && msg.cardId !== game.drawnPlayableCardId) {
      ctx.sendError(seat, 'Solo puedes jugar la carta recién robada o pasar.');
      return true;
    }
    const hand = game.hands.get(seat) ?? [];
    const cardIdx = hand.findIndex((c) => c.id === msg.cardId);
    if (cardIdx < 0) return true;
    const card = hand[cardIdx];
    const topCard = game.discard[game.discard.length - 1] ?? null;

    if (!isUnoCardPlayable(card, topCard, game.activeColor)) {
      ctx.sendError(seat, 'Esa carta no coincide en color o valor.');
      return true;
    }
    if (card.color === 'wild' && (!msg.chosenColor || !UNO_COLORS.includes(msg.chosenColor))) {
      ctx.sendError(seat, 'Elige un color para el comodín.');
      return true;
    }

    hand.splice(cardIdx, 1);
    game.discard.push(card);
    game.drawnPlayableCardId = null;
    game.activeColor = card.color === 'wild' ? msg.chosenColor! : card.color;

    if (hand.length === 0) {
      game.phase = 'finished';
      game.winnerSeat = seat;
      game.lastEventText = `¡J${seat + 1} se quedó sin cartas y ganó el UNO!`;
      ctx.broadcast();
      return true;
    }

    if (hand.length > 1) {
      game.saidUno.delete(seat);
    }

    let step = 1;
    let extraNote = '';
    if (card.value === 'reverse') {
      if (game.activeSeats.length === 2) {
        step = 2;
        extraNote = ' (Cambio = salta turno)';
      } else {
        game.direction = game.direction === 1 ? -1 : 1;
        extraNote = ' (Cambio de sentido)';
      }
    } else if (card.value === 'skip') {
      const skipped = stepUnoSeat(game, seat, 1);
      step = 2;
      extraNote = ` (Salta a J${skipped + 1})`;
    } else if (card.value === 'draw2') {
      const victim = stepUnoSeat(game, seat, 1);
      drawUnoCards(game, victim, 2);
      step = 2;
      extraNote = ` (J${victim + 1} roba +2)`;
    } else if (card.value === 'wild4') {
      const victim = stepUnoSeat(game, seat, 1);
      drawUnoCards(game, victim, 4);
      step = 2;
      extraNote = ` (J${victim + 1} roba +4)`;
    }

    game.turnSeat = stepUnoSeat(game, seat, step);
    game.lastEventText = `J${seat + 1} jugó ${card.value.toUpperCase()}${extraNote}.`;
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'uno:draw') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || game.drawnPlayableCardId) return true;
    const drawn = drawUnoCards(game, seat, 1);
    if (drawn.length === 0) {
      game.turnSeat = stepUnoSeat(game, seat, 1);
      game.lastEventText = `J${seat + 1} pasó (mazo vacío).`;
      ctx.broadcast();
      return true;
    }
    const card = drawn[0];
    const topCard = game.discard[game.discard.length - 1] ?? null;
    if (isUnoCardPlayable(card, topCard, game.activeColor)) {
      game.drawnPlayableCardId = card.id;
      game.lastEventText = `J${seat + 1} robó 1 carta jugable.`;
    } else {
      game.turnSeat = stepUnoSeat(game, seat, 1);
      game.lastEventText = `J${seat + 1} robó 1 carta.`;
    }
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'uno:pass_drawn') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || !game.drawnPlayableCardId) return true;
    game.drawnPlayableCardId = null;
    game.turnSeat = stepUnoSeat(game, seat, 1);
    game.lastEventText = `J${seat + 1} guardó la carta robada y pasó.`;
    ctx.broadcast();
    return true;
  }

  return false;
}

// ============================================================
// 4. LA RONDA ESPAÑOLA (2-4P)
// ============================================================

export interface RondaInternal {
  kind: 'ronda';
  phase: 'waiting' | 'playing' | 'finished';
  activeSeats: number[];
  deck: SpanishCardDTO[];
  tableCards: SpanishCardDTO[];
  hands: Map<number, SpanishCardDTO[]>;
  capturedCount: Map<number, number>;
  bonusPoints: Map<number, number>;
  calls: Map<number, 'Ronda (+1)' | 'Tringa (+5)' | null>;
  lastThrownCard: SpanishCardDTO | null;
  lastThrownSeat: number | null;
  lastCaptureSeat: number | null;
  turnSeat: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialRonda(): RondaInternal {
  return {
    kind: 'ronda',
    phase: 'waiting',
    activeSeats: [],
    deck: [],
    tableCards: [],
    hands: new Map(),
    capturedCount: new Map(),
    bonusPoints: new Map(),
    calls: new Map(),
    lastThrownCard: null,
    lastThrownSeat: null,
    lastCaptureSeat: null,
    turnSeat: 0,
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–4).',
    rematchVotes: new Set(),
  };
}

function dealRondaHands(game: RondaInternal): string {
  const notices: string[] = [];
  for (const s of game.activeSeats) {
    const hand: SpanishCardDTO[] = [];
    for (let i = 0; i < 3; i++) {
      const c = game.deck.pop();
      if (c) hand.push(c);
    }
    game.hands.set(s, hand);
    const counts = new Map<number, number>();
    hand.forEach((c) => counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1));
    const maxSame = Math.max(0, ...counts.values());
    if (maxSame === 3) {
      game.bonusPoints.set(s, (game.bonusPoints.get(s) ?? 0) + 5);
      game.calls.set(s, 'Tringa (+5)');
      notices.push(`¡J${s + 1} canta Tringa (+5)!`);
    } else if (maxSame === 2) {
      game.bonusPoints.set(s, (game.bonusPoints.get(s) ?? 0) + 1);
      game.calls.set(s, 'Ronda (+1)');
      notices.push(`¡J${s + 1} canta Ronda (+1)!`);
    } else {
      game.calls.set(s, null);
    }
  }
  return notices.join(' ');
}

export function startRondaMatch(game: RondaInternal, activeSeats: number[]): void {
  const deck = createSpanish40Deck();
  const tableCards: SpanishCardDTO[] = [];
  const usedRanks = new Set<number>();
  for (let i = deck.length - 1; i >= 0 && tableCards.length < 4; i--) {
    if (!usedRanks.has(deck[i].rank)) {
      usedRanks.add(deck[i].rank);
      tableCards.push(deck.splice(i, 1)[0]);
    }
  }

  game.phase = 'playing';
  game.activeSeats = [...activeSeats];
  game.deck = deck;
  game.tableCards = tableCards;
  game.hands = new Map();
  game.capturedCount = new Map();
  game.bonusPoints = new Map();
  game.calls = new Map();
  for (const s of activeSeats) {
    game.capturedCount.set(s, 0);
    game.bonusPoints.set(s, 0);
    game.calls.set(s, null);
  }
  game.lastThrownCard = null;
  game.lastThrownSeat = null;
  game.lastCaptureSeat = null;
  game.turnSeat = activeSeats[0];
  game.winnerSeat = null;
  const dealMsg = dealRondaHands(game);
  game.lastEventText = dealMsg || `Comienza J${activeSeats[0] + 1}.`;
  game.rematchVotes.clear();
}

export function resolveRondaPlay(
  tableCards: SpanishCardDTO[],
  played: SpanishCardDTO,
  lastThrownCard: SpanishCardDTO | null,
  lastThrownSeat: number | null,
  playerSeat: number
): {
  captured: SpanishCardDTO[];
  nextTable: SpanishCardDTO[];
  caida: boolean;
  mesaLimpia: boolean;
  nextLastThrownCard: SpanishCardDTO | null;
  nextLastThrownSeat: number | null;
} {
  const direct = tableCards.find((c) => c.rank === played.rank);
  if (!direct) {
    return {
      captured: [],
      nextTable: [...tableCards, played],
      caida: false,
      mesaLimpia: false,
      nextLastThrownCard: played,
      nextLastThrownSeat: playerSeat,
    };
  }

  const caida =
    lastThrownCard !== null &&
    lastThrownSeat !== null &&
    lastThrownSeat !== playerSeat &&
    lastThrownCard.rank === played.rank &&
    tableCards.some((c) => c.id === lastThrownCard.id);

  // Capture matching rank + ascending chain in SPANISH_RANKS
  const startIdx = SPANISH_RANKS.indexOf(played.rank);
  const captured: SpanishCardDTO[] = [played];
  const remaining = [...tableCards];

  for (let i = startIdx; i < SPANISH_RANKS.length; i++) {
    const targetRank = SPANISH_RANKS[i];
    const idx = remaining.findIndex((c) => c.rank === targetRank);
    if (idx < 0) {
      if (i > startIdx) break;
      continue;
    }
    captured.push(remaining.splice(idx, 1)[0]);
  }

  return {
    captured,
    nextTable: remaining,
    caida,
    mesaLimpia: remaining.length === 0,
    nextLastThrownCard: null,
    nextLastThrownSeat: null,
  };
}

export function rondaPlayerTotalPoints(game: RondaInternal, seat: number): number {
  const threshold = Math.floor(40 / Math.max(1, game.activeSeats.length));
  const cap = game.capturedCount.get(seat) ?? 0;
  const cardBonus = Math.max(0, cap - threshold);
  return (game.bonusPoints.get(seat) ?? 0) + cardBonus;
}

export function buildRondaSnapshot(
  game: RondaInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const state: RondaPublicState = {
    phase: game.phase,
    myHand: game.hands.get(seat) ?? [],
    tableCards: game.tableCards,
    lastThrownCard: game.lastThrownCard,
    lastThrownSeat: game.lastThrownSeat,
    deckCount: game.deck.length,
    players: game.activeSeats.map((s) => ({
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      handCount: game.hands.get(s)?.length ?? 0,
      capturedCount: game.capturedCount.get(s) ?? 0,
      points: rondaPlayerTotalPoints(game, s),
      bonusPoints: game.bonusPoints.get(s) ?? 0,
      lastCall: game.calls.get(s) ?? null,
    })),
    turnSeat: game.turnSeat,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'ronda', state };
}

export function handleRondaMessage(
  game: RondaInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type !== 'ronda:play') return false;
  if (game.phase !== 'playing' || game.turnSeat !== seat) return true;

  const hand = game.hands.get(seat) ?? [];
  const cardIdx = hand.findIndex((c) => c.id === msg.cardId);
  if (cardIdx < 0) return true;
  const [played] = hand.splice(cardIdx, 1);

  const res = resolveRondaPlay(
    game.tableCards,
    played,
    game.lastThrownCard,
    game.lastThrownSeat,
    seat
  );
  game.tableCards = res.nextTable;
  game.lastThrownCard = res.nextLastThrownCard;
  game.lastThrownSeat = res.nextLastThrownSeat;

  let msgText = `J${seat + 1} tiró ${spanishRankLabel(played.rank)}.`;
  if (res.captured.length > 0) {
    game.lastCaptureSeat = seat;
    game.capturedCount.set(seat, (game.capturedCount.get(seat) ?? 0) + res.captured.length);
    const extras: string[] = [];
    if (res.caida) {
      game.bonusPoints.set(seat, (game.bonusPoints.get(seat) ?? 0) + 1);
      extras.push('¡Caída +1!');
    }
    if (res.mesaLimpia) {
      game.bonusPoints.set(seat, (game.bonusPoints.get(seat) ?? 0) + 1);
      extras.push('¡Mesa Limpia +1!');
    }
    msgText = `J${seat + 1} recogió ${res.captured.length} cartas. ${extras.join(' ')}`.trim();
  }

  // Check if all hands empty
  const anyHandLeft = game.activeSeats.some((s) => (game.hands.get(s)?.length ?? 0) > 0);
  if (!anyHandLeft) {
    if (game.deck.length >= game.activeSeats.length * 3) {
      const dealMsg = dealRondaHands(game);
      if (dealMsg) msgText += ` ${dealMsg}`;
      const idx = game.activeSeats.indexOf(seat);
      game.turnSeat = game.activeSeats[(idx + 1) % game.activeSeats.length];
    } else {
      // End of match: last capturer sweeps remaining table cards
      if (game.lastCaptureSeat !== null && game.tableCards.length > 0) {
        game.capturedCount.set(
          game.lastCaptureSeat,
          (game.capturedCount.get(game.lastCaptureSeat) ?? 0) + game.tableCards.length
        );
        game.tableCards = [];
      }
      game.phase = 'finished';
      let bestPts = -1;
      let winners: number[] = [];
      for (const s of game.activeSeats) {
        const pts = rondaPlayerTotalPoints(game, s);
        if (pts > bestPts) {
          bestPts = pts;
          winners = [s];
        } else if (pts === bestPts) {
          winners.push(s);
        }
      }
      game.winnerSeat = winners.length === 1 ? winners[0] : 'draw';
      msgText =
        game.winnerSeat === 'draw'
          ? `¡Empate a ${bestPts} puntos!`
          : `¡J${game.winnerSeat + 1} ganó La Ronda con ${bestPts} puntos!`;
    }
  } else {
    const idx = game.activeSeats.indexOf(seat);
    game.turnSeat = game.activeSeats[(idx + 1) % game.activeSeats.length];
  }

  game.lastEventText = msgText;
  ctx.broadcast();
  return true;
}

// ============================================================
// 5. EL CHINCHÓN (2-4P)
// ============================================================

export interface ChinchonInternal {
  kind: 'chinchon';
  phase: 'waiting' | 'playing' | 'round_end' | 'finished';
  subPhase: 'draw' | 'discard';
  roundNumber: number;
  activeSeats: number[];
  deck: SpanishCardDTO[];
  discardPile: SpanishCardDTO[];
  hands: Map<number, SpanishCardDTO[]>;
  totalPoints: Map<number, number>;
  eliminated: Set<number>;
  roundDelta: Map<number, number | null>;
  turnSeat: number;
  closerSeat: number | null;
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialChinchon(): ChinchonInternal {
  return {
    kind: 'chinchon',
    phase: 'waiting',
    subPhase: 'draw',
    roundNumber: 0,
    activeSeats: [],
    deck: [],
    discardPile: [],
    hands: new Map(),
    totalPoints: new Map(),
    eliminated: new Set(),
    roundDelta: new Map(),
    turnSeat: 0,
    closerSeat: null,
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (2–4).',
    rematchVotes: new Set(),
  };
}

function startChinchonRound(game: ChinchonInternal): void {
  const deck = createSpanish40Deck();
  const alive = game.activeSeats.filter((s) => !game.eliminated.has(s));
  for (const s of alive) {
    const hand: SpanishCardDTO[] = [];
    for (let i = 0; i < 7; i++) {
      const c = deck.pop();
      if (c) hand.push(c);
    }
    game.hands.set(s, sortPresidenteHand(hand));
    game.roundDelta.set(s, null);
  }
  const firstDiscard = deck.pop();
  game.deck = deck;
  game.discardPile = firstDiscard ? [firstDiscard] : [];
  game.phase = 'playing';
  game.subPhase = 'draw';
  game.roundNumber += 1;
  game.closerSeat = null;
  const starterIdx = (game.roundNumber - 1) % alive.length;
  game.turnSeat = alive[starterIdx];
  game.lastEventText = `Ronda ${game.roundNumber}. Turno de J${game.turnSeat + 1}: roba del mazo o descarte.`;
}

export function startChinchonMatch(game: ChinchonInternal, activeSeats: number[]): void {
  game.activeSeats = [...activeSeats];
  game.roundNumber = 0;
  game.hands = new Map();
  game.totalPoints = new Map();
  game.eliminated = new Set();
  game.roundDelta = new Map();
  for (const s of activeSeats) {
    game.totalPoints.set(s, 0);
    game.roundDelta.set(s, null);
  }
  game.winnerSeat = null;
  game.rematchVotes.clear();
  startChinchonRound(game);
}

export function nextChinchonSeat(game: ChinchonInternal, current: number): number {
  const alive = game.activeSeats.filter((s) => !game.eliminated.has(s));
  if (alive.length === 0) return current;
  const idx = alive.indexOf(current);
  return alive[(idx + 1) % alive.length];
}

export function buildChinchonSnapshot(
  game: ChinchonInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const revealHands = game.phase === 'round_end' || game.phase === 'finished';
  const state: ChinchonPublicState = {
    phase: game.phase,
    subPhase: game.subPhase,
    roundNumber: game.roundNumber,
    myHand: game.hands.get(seat) ?? [],
    discardTop: game.discardPile.length > 0 ? game.discardPile[game.discardPile.length - 1] : null,
    deckCount: game.deck.length,
    players: game.activeSeats.map((s) => ({
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      handCount: game.hands.get(s)?.length ?? 0,
      totalPoints: game.totalPoints.get(s) ?? 0,
      eliminated: game.eliminated.has(s),
      roundDelta: game.roundDelta.get(s) ?? null,
      revealedHand: revealHands ? (game.hands.get(s) ?? null) : null,
    })),
    turnSeat: game.turnSeat,
    closerSeat: game.closerSeat,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };
  return { gameId: 'chinchon', state };
}

export function handleChinchonMessage(
  game: ChinchonInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'chinchon:reorder') {
    const hand = game.hands.get(seat);
    if (!hand) return true;
    const { fromIdx, toIdx } = msg;
    if (fromIdx < 0 || fromIdx >= hand.length || toIdx < 0 || toIdx >= hand.length) return true;
    const [item] = hand.splice(fromIdx, 1);
    hand.splice(toIdx, 0, item);
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'chinchon:next_round') {
    if (game.phase !== 'round_end') return true;
    startChinchonRound(game);
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'chinchon:draw') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || game.subPhase !== 'draw') return true;
    const hand = game.hands.get(seat) ?? [];
    if (msg.source === 'discard') {
      const card = game.discardPile.pop();
      if (!card) {
        ctx.sendError(seat, 'El montón de descartes está vacío.');
        return true;
      }
      hand.push(card);
      game.lastEventText = `J${seat + 1} robó del descarte.`;
    } else {
      if (game.deck.length === 0) {
        if (game.discardPile.length <= 1) {
          ctx.sendError(seat, 'No quedan cartas para robar.');
          return true;
        }
        const top = game.discardPile[game.discardPile.length - 1];
        game.deck = shuffleArr(game.discardPile.slice(0, -1));
        game.discardPile = [top];
      }
      const card = game.deck.pop();
      if (card) hand.push(card);
      game.lastEventText = `J${seat + 1} robó del mazo.`;
    }
    game.subPhase = 'discard';
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'chinchon:discard') {
    if (game.phase !== 'playing' || game.turnSeat !== seat || game.subPhase !== 'discard') return true;
    const hand = game.hands.get(seat) ?? [];
    const idx = hand.findIndex((c) => c.id === msg.cardId);
    if (idx < 0) return true;

    const remainingIfDiscarded = hand.filter((_, i) => i !== idx);
    const evalCloser = evaluateChinchonHand(remainingIfDiscarded);

    if (msg.close && !evalCloser.canClose && !evalCloser.isChinchon) {
      ctx.sendError(seat, 'Para cerrar necesitas tener 5 puntos o menos sueltos.');
      return true;
    }

    const [discarded] = hand.splice(idx, 1);
    game.discardPile.push(discarded);

    if (msg.close || evalCloser.isChinchon) {
      game.closerSeat = seat;
      if (evalCloser.isChinchon) {
        game.phase = 'finished';
        game.winnerSeat = seat;
        game.lastEventText = `¡CHINCHÓN! J${seat + 1} formó escalera de 7 cartas del mismo palo y gana la partida.`;
        ctx.broadcast();
        return true;
      }

      const alive = game.activeSeats.filter((s) => !game.eliminated.has(s));
      for (const s of alive) {
        const res = evaluateChinchonHand(game.hands.get(s) ?? []);
        const delta = res.deadwoodPoints;
        game.roundDelta.set(s, delta);
        const nextTotal = (game.totalPoints.get(s) ?? 0) + delta;
        game.totalPoints.set(s, nextTotal);
        if (nextTotal > 100) {
          game.eliminated.add(s);
        }
      }

      const survivors = game.activeSeats.filter((s) => !game.eliminated.has(s));
      if (survivors.length === 1) {
        game.phase = 'finished';
        game.winnerSeat = survivors[0];
        game.lastEventText = `¡J${survivors[0] + 1} gana El Chinchón tras eliminar a los demás!`;
      } else if (survivors.length === 0) {
        // Whoever has lowest score wins
        let bestSeat = alive[0];
        let bestPts = game.totalPoints.get(bestSeat) ?? 999;
        for (const s of alive) {
          const pts = game.totalPoints.get(s) ?? 999;
          if (pts < bestPts) {
            bestPts = pts;
            bestSeat = s;
          }
        }
        game.phase = 'finished';
        game.winnerSeat = bestSeat;
        game.lastEventText = `¡J${bestSeat + 1} gana con menor puntuación (${bestPts} pts)!`;
      } else {
        game.phase = 'round_end';
        game.lastEventText = `J${seat + 1} cerró la ronda (${evalCloser.deadwoodPoints} pts). Pulsa "Siguiente ronda".`;
      }
      ctx.broadcast();
      return true;
    }

    game.subPhase = 'draw';
    game.turnSeat = nextChinchonSeat(game, seat);
    game.lastEventText = `J${seat + 1} descartó ${spanishRankLabel(discarded.rank)}. Turno de J${game.turnSeat + 1}.`;
    ctx.broadcast();
    return true;
  }

  return false;
}
