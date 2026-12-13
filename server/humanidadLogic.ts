import {
  CAH_BLACK_CARDS,
  CAH_WHITE_CARDS,
  type CahBlackCard,
  type CahWhiteCard,
} from './cahDeck.ts';
import type {
  ClientToServerMessage,
  HumanidadPlayerDTO,
  HumanidadPublicState,
  HumanidadSubmissionDTO,
  RoomGameSnapshot,
} from './types.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';

function getHumanidadSeatName(ctx: ExtraRoomCtx | undefined, s: number): string {
  return ctx?.seats[s]?.name?.trim() || `J${s + 1}`;
}

function shuffleList<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface HumanidadInternal {
  kind: 'humanidad';
  phase: 'waiting' | 'submitting' | 'judging' | 'round_end' | 'finished';
  activeSeats: number[];
  hostSeat: number;
  round: number;
  targetScore: 5 | 7;
  includeSpicy: boolean;
  czarSeat: number;
  blackDeck: CahBlackCard[];
  whiteDeck: CahWhiteCard[];
  currentBlack: CahBlackCard;
  hands: Map<number, CahWhiteCard[]>;
  scores: Map<number, number>;
  submissions: Map<number, CahWhiteCard[]>;
  shuffledOrder: number[]; // anonymized seat order revealed during judging/round_end
  roundWinnerSeat: number | null;
  lastWinningCards: CahWhiteCard[];
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: Set<number>;
}

export function createInitialHumanidad(): HumanidadInternal {
  return {
    kind: 'humanidad',
    phase: 'waiting',
    activeSeats: [],
    hostSeat: 0,
    round: 1,
    targetScore: 5,
    includeSpicy: true,
    czarSeat: 0,
    blackDeck: [],
    whiteDeck: [],
    currentBlack: CAH_BLACK_CARDS[0],
    hands: new Map(),
    scores: new Map(),
    submissions: new Map(),
    shuffledOrder: [],
    roundWinnerSeat: null,
    lastWinningCards: [],
    winnerSeat: null,
    lastEventText: 'Esperando jugadores (3–8J)...',
    rematchVotes: new Set(),
  };
}

function drawWhiteCards(game: HumanidadInternal, count: number): CahWhiteCard[] {
  const out: CahWhiteCard[] = [];
  for (let i = 0; i < count; i++) {
    if (game.whiteDeck.length === 0) {
      const pool = game.includeSpicy
        ? CAH_WHITE_CARDS
        : CAH_WHITE_CARDS.filter((c) => c.spice === 'normal');
      game.whiteDeck = shuffleList(pool);
    }
    const card = game.whiteDeck.pop();
    if (card) out.push(card);
  }
  return out;
}

function drawBlackCard(game: HumanidadInternal): CahBlackCard {
  if (game.blackDeck.length === 0) {
    const pool = game.includeSpicy
      ? CAH_BLACK_CARDS
      : CAH_BLACK_CARDS.filter((c) => c.spice === 'normal');
    game.blackDeck = shuffleList(pool);
  }
  return game.blackDeck.pop() ?? CAH_BLACK_CARDS[0];
}

export function startHumanidadMatch(
  game: HumanidadInternal,
  activeSeats: number[],
  ctx?: ExtraRoomCtx
): void {
  const seats = [...activeSeats];
  const blackPool = game.includeSpicy
    ? CAH_BLACK_CARDS
    : CAH_BLACK_CARDS.filter((c) => c.spice === 'normal');
  const whitePool = game.includeSpicy
    ? CAH_WHITE_CARDS
    : CAH_WHITE_CARDS.filter((c) => c.spice === 'normal');

  game.phase = 'submitting';
  game.activeSeats = seats;
  game.hostSeat = seats[0] ?? 0;
  game.round = 1;
  game.czarSeat = seats[0] ?? 0;
  game.blackDeck = shuffleList(blackPool);
  game.whiteDeck = shuffleList(whitePool);
  game.currentBlack = drawBlackCard(game);
  game.hands = new Map();
  game.scores = new Map();
  game.submissions = new Map();
  game.shuffledOrder = [];
  game.roundWinnerSeat = null;
  game.lastWinningCards = [];
  game.winnerSeat = null;
  game.rematchVotes = new Set();

  for (const s of seats) {
    game.hands.set(s, drawWhiteCards(game, 10));
    game.scores.set(s, 0);
  }

  const czarName = getHumanidadSeatName(ctx, game.czarSeat);
  game.lastEventText = `Ronda 1 · ${czarName} es el Zar. Elige ${game.currentBlack.pick === 2 ? '2 cartas' : '1 carta'}.`;
}

export function advanceHumanidadRound(game: HumanidadInternal, ctx?: ExtraRoomCtx): void {
  if (game.activeSeats.length < 3) {
    game.phase = 'finished';
    game.winnerSeat = game.activeSeats[0] ?? null;
    game.lastEventText = 'Partida finalizada por falta de jugadores.';
    return;
  }

  const idx = game.activeSeats.indexOf(game.czarSeat);
  const nextCzar = game.activeSeats[(idx + 1) % game.activeSeats.length] ?? game.activeSeats[0];

  game.round += 1;
  game.phase = 'submitting';
  game.czarSeat = nextCzar;
  game.currentBlack = drawBlackCard(game);
  game.submissions = new Map();
  game.shuffledOrder = [];
  game.roundWinnerSeat = null;
  game.lastWinningCards = [];

  for (const s of game.activeSeats) {
    const hand = game.hands.get(s) ?? [];
    if (hand.length < 10) {
      game.hands.set(s, [...hand, ...drawWhiteCards(game, 10 - hand.length)]);
    }
  }

  const czarName = getHumanidadSeatName(ctx, nextCzar);
  game.lastEventText = `Ronda ${game.round} · ${czarName} es el Zar.`;
}

function checkHumanidadAllSubmitted(game: HumanidadInternal, ctx?: ExtraRoomCtx): void {
  const nonCzar = game.activeSeats.filter((s) => s !== game.czarSeat);
  if (nonCzar.length === 0) return;
  if (nonCzar.every((s) => game.submissions.has(s))) {
    game.shuffledOrder = shuffleList(nonCzar);
    game.phase = 'judging';
    const czarName = getHumanidadSeatName(ctx, game.czarSeat);
    game.lastEventText = `Todas las cartas sobre la mesa. ${czarName} elige la ganadora.`;
  }
}

export function autoSubmitHumanidadForSeat(
  game: HumanidadInternal,
  seat: number,
  ctx?: ExtraRoomCtx
): void {
  if (game.phase !== 'submitting' || seat === game.czarSeat || game.submissions.has(seat)) return;
  const hand = game.hands.get(seat) ?? [];
  const need = game.currentBlack.pick;
  const picked = hand.slice(0, need);
  if (picked.length < need) return;
  const pickedIds = new Set(picked.map((c) => c.id));
  game.hands.set(seat, hand.filter((c) => !pickedIds.has(c.id)));
  game.submissions.set(seat, picked);
  checkHumanidadAllSubmitted(game, ctx);
}

export function autoJudgeHumanidad(game: HumanidadInternal, ctx?: ExtraRoomCtx): void {
  if (game.phase !== 'judging' || game.shuffledOrder.length === 0) return;
  const winner = game.shuffledOrder[Math.floor(Math.random() * game.shuffledOrder.length)];
  applyHumanidadRoundWinner(game, winner, ctx);
}

function applyHumanidadRoundWinner(
  game: HumanidadInternal,
  winnerSeat: number,
  ctx?: ExtraRoomCtx
): void {
  const nextScore = (game.scores.get(winnerSeat) ?? 0) + 1;
  game.scores.set(winnerSeat, nextScore);
  game.roundWinnerSeat = winnerSeat;
  game.lastWinningCards = game.submissions.get(winnerSeat) ?? [];

  const winnerName = getHumanidadSeatName(ctx, winnerSeat);
  if (nextScore >= game.targetScore) {
    game.phase = 'finished';
    game.winnerSeat = winnerSeat;
    game.lastEventText = `¡${winnerName} gana Cartas contra la Humanidad con ${nextScore} puntos!`;
  } else {
    game.phase = 'round_end';
    game.lastEventText = `¡Punto para ${winnerName}! (${nextScore}/${game.targetScore})`;
  }
}

export function handleHumanidadPlayerDrop(
  game: HumanidadInternal,
  droppedSeat: number,
  ctx?: ExtraRoomCtx
): void {
  game.submissions.delete(droppedSeat);
  game.shuffledOrder = game.shuffledOrder.filter((s) => s !== droppedSeat);

  if (game.activeSeats.length < 3) {
    let topSeat = game.activeSeats[0] ?? null;
    let topScore = -1;
    for (const s of game.activeSeats) {
      const sc = game.scores.get(s) ?? 0;
      if (sc > topScore) {
        topScore = sc;
        topSeat = s;
      }
    }
    game.phase = 'finished';
    game.winnerSeat = topSeat;
    game.lastEventText = 'Partida finalizada: quedan menos de 3 jugadores.';
    return;
  }

  if (game.czarSeat === droppedSeat) {
    advanceHumanidadRound(game, ctx);
    return;
  }

  if (game.phase === 'submitting') {
    checkHumanidadAllSubmitted(game, ctx);
  } else if (game.phase === 'judging' && game.shuffledOrder.length === 0) {
    advanceHumanidadRound(game, ctx);
  }
}

export function buildHumanidadSnapshot(
  game: HumanidadInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const players: HumanidadPlayerDTO[] = game.activeSeats.map((s) => ({
    seat: s,
    name: getHumanidadSeatName(ctx, s),
    connected: Boolean(ctx.seats[s]?.connected),
    score: game.scores.get(s) ?? 0,
    isCzar: s === game.czarSeat,
    hasSubmitted: game.submissions.has(s),
  }));

  const reveal = game.phase === 'judging' || game.phase === 'round_end' || game.phase === 'finished';
  const submissions: HumanidadSubmissionDTO[] = reveal
    ? game.shuffledOrder
        .filter((s) => game.submissions.has(s))
        .map((s, idx) => ({
          id: `sub-${idx}`,
          ownerSeat: game.phase === 'judging' ? null : s,
          cards: game.submissions.get(s) ?? [],
          isWinner: game.roundWinnerSeat === s,
        }))
    : [];

  const payload: HumanidadPublicState = {
    phase: game.phase,
    mySeat: seat,
    hostSeat: game.hostSeat,
    round: game.round,
    targetScore: game.targetScore,
    includeSpicy: game.includeSpicy,
    czarSeat: game.czarSeat,
    currentBlack: game.currentBlack,
    myHand: game.hands.get(seat) ?? [],
    mySubmittedCards: game.submissions.get(seat) ?? [],
    players,
    submissions,
    roundWinnerSeat: game.roundWinnerSeat,
    winnerSeat: game.winnerSeat,
    lastEventText: game.lastEventText,
    rematchVotes: game.rematchVotes.size,
    myRematchVoted: game.rematchVotes.has(seat),
  };

  return { gameId: 'humanidad', state: payload };
}

export function handleHumanidadMessage(
  game: HumanidadInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (msg.type === 'humanidad:set_options' && game.phase === 'waiting') {
    if (seat !== (game.activeSeats[0] ?? 0)) return false;
    if (msg.targetScore === 5 || msg.targetScore === 7) {
      game.targetScore = msg.targetScore;
    }
    if (typeof msg.includeSpicy === 'boolean') {
      game.includeSpicy = msg.includeSpicy;
    }
    return true;
  }

  if (msg.type === 'humanidad:submit' && game.phase === 'submitting') {
    if (seat === game.czarSeat || game.submissions.has(seat)) return false;
    const hand = game.hands.get(seat) ?? [];
    const need = game.currentBlack.pick;
    if (!Array.isArray(msg.cardIds) || msg.cardIds.length !== need) return false;

    const chosen: CahWhiteCard[] = [];
    const usedIds = new Set<string>();
    for (const cid of msg.cardIds) {
      if (typeof cid !== 'string' || usedIds.has(cid)) return false;
      const found = hand.find((c) => c.id === cid);
      if (!found) return false;
      usedIds.add(cid);
      chosen.push(found);
    }

    game.hands.set(seat, hand.filter((c) => !usedIds.has(c.id)));
    game.submissions.set(seat, chosen);
    game.lastEventText = `${getHumanidadSeatName(ctx, seat)} lanzó su jugada secreta.`;
    checkHumanidadAllSubmitted(game, ctx);
    return true;
  }

  if (msg.type === 'humanidad:pick_winner' && game.phase === 'judging') {
    if (seat !== game.czarSeat) return false;
    const match = /^sub-(\d+)$/.exec(msg.submissionId);
    if (!match) return false;
    const idx = Number(match[1]);
    const ownerSeat = game.shuffledOrder[idx];
    if (ownerSeat === undefined || !game.submissions.has(ownerSeat)) return false;
    applyHumanidadRoundWinner(game, ownerSeat, ctx);
    return true;
  }

  if (msg.type === 'humanidad:next_round' && game.phase === 'round_end') {
    if (seat !== game.czarSeat && seat !== game.hostSeat) return false;
    advanceHumanidadRound(game, ctx);
    return true;
  }

  return false;
}
