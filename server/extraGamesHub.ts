import type { ClientToServerMessage, ExtraOnlineGameId, OnlineGameId, RoomGameSnapshot } from './types.ts';
import {
  type ExtraRoomCtx,
  type ImpostorInternal,
  type PinturilloInternal,
  type PuebloInternal,
  buildImpostorSnapshot,
  buildPinturilloSnapshot,
  buildPuebloSnapshot,
  createInitialImpostor,
  createInitialPinturillo,
  createInitialPueblo,
  handleImpostorMessage,
  handlePinturilloMessage,
  handlePuebloMessage,
  handlePuebloPlayerDrop,
  startImpostorMatch,
  startPinturilloMatch,
  startPuebloMatch,
} from './partyGamesLogic.ts';
import {
  type ChinchonInternal,
  type MentirosoInternal,
  type PresidenteInternal,
  type RondaInternal,
  type UnoInternal,
  buildChinchonSnapshot,
  buildMentirosoSnapshot,
  buildPresidenteSnapshot,
  buildRondaSnapshot,
  buildUnoSnapshot,
  createInitialChinchon,
  createInitialMentiroso,
  createInitialPresidente,
  createInitialRonda,
  createInitialUno,
  handleChinchonMessage,
  handleMentirosoMessage,
  handlePresidenteMessage,
  handleRondaMessage,
  handleUnoMessage,
  startChinchonMatch,
  startMentirosoMatch,
  startPresidenteMatch,
  startRondaMatch,
  startUnoMatch,
} from './cardGamesLogic.ts';
import {
  type DominoInternal,
  type PokerInternal,
  type YahtzeeInternal,
  buildDominoSnapshot,
  buildPokerSnapshot,
  buildYahtzeeSnapshot,
  createInitialDomino,
  createInitialPoker,
  createInitialYahtzee,
  handleDominoMessage,
  handlePokerMessage,
  handleYahtzeeMessage,
  startDominoMatch,
  startPokerMatch,
  startYahtzeeMatch,
} from './tableGamesLogic.ts';
import {
  type CatanInternal,
  type MonopolyInternal,
  applyCatanEndTurn,
  applyMonopolyEndTurn,
  buildCatanSnapshot,
  buildMonopolySnapshot,
  createInitialCatan,
  createInitialMonopoly,
  handleCatanMessage,
  handleMonopolyMessage,
  startCatanMatch,
  startMonopolyMatch,
} from './catanMonopolyLogic.ts';
import {
  type CheckersInternal,
  type ChessInternal,
  type MemoryInternal,
  buildCheckersSnapshot,
  buildChessSnapshot,
  buildMemorySnapshot,
  createInitialCheckers,
  createInitialChess,
  createInitialMemory,
  handleCheckersMessage,
  handleChessMessage,
  handleMemoryMessage,
  startCheckersMatch,
  startChessMatch,
  startMemoryMatch,
} from './classicBoardLogic.ts';
import {
  type BingoInternal,
  type RouletteInternal,
  buildBingoSnapshot,
  buildRouletteSnapshot,
  checkRouletteAutoSpin,
  createInitialBingo,
  createInitialRoulette,
  handleBingoMessage,
  handleRouletteMessage,
  startBingoMatch,
  startRouletteMatch,
} from './casinoBingoLogic.ts';
import {
  type BilliardsInternal,
  type CluedoInternal,
  buildBilliardsSnapshot,
  buildCluedoSnapshot,
  createInitialBilliards,
  createInitialCluedo,
  handleBilliardsMessage,
  handleCluedoMessage,
  handleCluedoPlayerDrop,
  startBilliardsMatch,
  startCluedoMatch,
} from './cluedoBilliardsLogic.ts';
import {
  type RummyInternal,
  buildRummySnapshot,
  createInitialRummy,
  finishRummyByLowestPenalty,
  handleRummyMessage,
  nextActiveRummySeat,
  startRummyMatch,
} from './rummyLogic.ts';
import {
  type HumanidadInternal,
  buildHumanidadSnapshot,
  createInitialHumanidad,
  handleHumanidadMessage,
  handleHumanidadPlayerDrop,
  startHumanidadMatch,
} from './humanidadLogic.ts';

export type ExtraInternalGame =
  | ImpostorInternal
  | PinturilloInternal
  | PuebloInternal
  | PresidenteInternal
  | MentirosoInternal
  | UnoInternal
  | RondaInternal
  | ChinchonInternal
  | YahtzeeInternal
  | DominoInternal
  | PokerInternal
  | MonopolyInternal
  | CatanInternal
  | MemoryInternal
  | CheckersInternal
  | ChessInternal
  | RouletteInternal
  | BingoInternal
  | CluedoInternal
  | BilliardsInternal
  | RummyInternal
  | HumanidadInternal;

export const EXTRA_ONLINE_GAME_IDS: ReadonlySet<ExtraOnlineGameId> = new Set([
  'impostor',
  'pinturillo',
  'yahtzee',
  'pueblo',
  'domino',
  'presidente',
  'mentiroso',
  'uno',
  'ronda',
  'chinchon',
  'poker',
  'monopoly',
  'catan',
  'memory',
  'checkers',
  'chess',
  'roulette',
  'bingo',
  'cluedo',
  'billiards',
  'rummy',
  'humanidad',
]);

export function isExtraOnlineGameId(gameId: OnlineGameId): gameId is ExtraOnlineGameId {
  return EXTRA_ONLINE_GAME_IDS.has(gameId as ExtraOnlineGameId);
}

export function getExtraRoomLimits(gameId: ExtraOnlineGameId): { min: number; max: number } {
  switch (gameId) {
    case 'impostor':
    case 'humanidad':
      return { min: 3, max: 8 };
    case 'pinturillo':
      return { min: 2, max: 8 };
    case 'pueblo':
      return { min: 4, max: 12 };
    case 'presidente':
    case 'mentiroso':
    case 'uno':
    case 'poker':
    case 'cluedo':
      return { min: 2, max: 6 };
    case 'yahtzee':
    case 'domino':
    case 'ronda':
    case 'chinchon':
    case 'monopoly':
    case 'catan':
    case 'roulette':
    case 'rummy':
      return { min: 2, max: 4 };
    case 'bingo':
      return { min: 2, max: 10 };
    case 'memory':
    case 'checkers':
    case 'chess':
    case 'billiards':
      return { min: 2, max: 2 };
  }
}

export function createInitialExtraGame(gameId: OnlineGameId): ExtraInternalGame | null {
  switch (gameId) {
    case 'impostor':
      return createInitialImpostor();
    case 'pinturillo':
      return createInitialPinturillo();
    case 'pueblo':
      return createInitialPueblo();
    case 'presidente':
      return createInitialPresidente();
    case 'mentiroso':
      return createInitialMentiroso();
    case 'uno':
      return createInitialUno();
    case 'ronda':
      return createInitialRonda();
    case 'chinchon':
      return createInitialChinchon();
    case 'yahtzee':
      return createInitialYahtzee();
    case 'domino':
      return createInitialDomino();
    case 'poker':
      return createInitialPoker();
    case 'monopoly':
      return createInitialMonopoly();
    case 'catan':
      return createInitialCatan();
    case 'memory':
      return createInitialMemory();
    case 'checkers':
      return createInitialCheckers();
    case 'chess':
      return createInitialChess();
    case 'roulette':
      return createInitialRoulette();
    case 'bingo':
      return createInitialBingo();
    case 'cluedo':
      return createInitialCluedo();
    case 'billiards':
      return createInitialBilliards();
    case 'rummy':
      return createInitialRummy();
    case 'humanidad':
      return createInitialHumanidad();
    default:
      return null;
  }
}

export function startExtraGameMatch(
  game: ExtraInternalGame,
  activeSeats: number[],
  ctx: ExtraRoomCtx
): void {
  ctx.clearLoops();
  switch (game.kind) {
    case 'impostor':
      startImpostorMatch(game, ctx);
      break;
    case 'pinturillo':
      startPinturilloMatch(game, ctx);
      break;
    case 'pueblo':
      startPuebloMatch(game, ctx);
      break;
    case 'presidente':
      startPresidenteMatch(game, activeSeats);
      break;
    case 'mentiroso':
      startMentirosoMatch(game, activeSeats);
      break;
    case 'uno':
      startUnoMatch(game, activeSeats);
      break;
    case 'ronda':
      startRondaMatch(game, activeSeats);
      break;
    case 'chinchon':
      startChinchonMatch(game, activeSeats);
      break;
    case 'yahtzee':
      startYahtzeeMatch(game, activeSeats);
      break;
    case 'domino':
      startDominoMatch(game, activeSeats);
      break;
    case 'poker':
      startPokerMatch(game, activeSeats);
      break;
    case 'monopoly':
      startMonopolyMatch(game, activeSeats);
      break;
    case 'catan':
      startCatanMatch(game, activeSeats);
      break;
    case 'memory':
      startMemoryMatch(game, activeSeats);
      break;
    case 'checkers':
      startCheckersMatch(game, activeSeats);
      break;
    case 'chess':
      startChessMatch(game, activeSeats);
      break;
    case 'roulette':
      startRouletteMatch(game, activeSeats);
      break;
    case 'bingo':
      startBingoMatch(game, activeSeats, ctx);
      break;
    case 'cluedo':
      startCluedoMatch(game, activeSeats, ctx);
      break;
    case 'billiards':
      startBilliardsMatch(game, activeSeats);
      break;
    case 'rummy':
      startRummyMatch(game, activeSeats);
      break;
    case 'humanidad':
      startHumanidadMatch(game, activeSeats, ctx);
      break;
  }
}

export function buildExtraGameSnapshot(
  game: ExtraInternalGame,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  switch (game.kind) {
    case 'impostor':
      return buildImpostorSnapshot(game, seat, ctx);
    case 'pinturillo':
      return buildPinturilloSnapshot(game, seat, ctx);
    case 'pueblo':
      return buildPuebloSnapshot(game, seat, ctx);
    case 'presidente':
      return buildPresidenteSnapshot(game, seat, ctx);
    case 'mentiroso':
      return buildMentirosoSnapshot(game, seat, ctx);
    case 'uno':
      return buildUnoSnapshot(game, seat, ctx);
    case 'ronda':
      return buildRondaSnapshot(game, seat, ctx);
    case 'chinchon':
      return buildChinchonSnapshot(game, seat, ctx);
    case 'yahtzee':
      return buildYahtzeeSnapshot(game, seat, ctx);
    case 'domino':
      return buildDominoSnapshot(game, seat, ctx);
    case 'poker':
      return buildPokerSnapshot(game, seat, ctx);
    case 'monopoly':
      return buildMonopolySnapshot(game, seat, ctx);
    case 'catan':
      return buildCatanSnapshot(game, seat, ctx);
    case 'memory':
      return buildMemorySnapshot(game, seat);
    case 'checkers':
      return buildCheckersSnapshot(game, seat);
    case 'chess':
      return buildChessSnapshot(game, seat);
    case 'roulette':
      return buildRouletteSnapshot(game, seat, ctx);
    case 'bingo':
      return buildBingoSnapshot(game, seat, ctx);
    case 'cluedo':
      return buildCluedoSnapshot(game, seat, ctx);
    case 'billiards':
      return buildBilliardsSnapshot(game, seat);
    case 'rummy':
      return buildRummySnapshot(game, seat, ctx);
    case 'humanidad':
      return buildHumanidadSnapshot(game, seat, ctx);
  }
}

export function handleExtraGameMessage(
  game: ExtraInternalGame,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  switch (game.kind) {
    case 'impostor':
      return handleImpostorMessage(game, seat, msg, ctx);
    case 'pinturillo':
      return handlePinturilloMessage(game, seat, msg, ctx);
    case 'pueblo':
      return handlePuebloMessage(game, seat, msg, ctx);
    case 'presidente':
      return handlePresidenteMessage(game, seat, msg, ctx);
    case 'mentiroso':
      return handleMentirosoMessage(game, seat, msg, ctx);
    case 'uno':
      return handleUnoMessage(game, seat, msg, ctx);
    case 'ronda':
      return handleRondaMessage(game, seat, msg, ctx);
    case 'chinchon':
      return handleChinchonMessage(game, seat, msg, ctx);
    case 'yahtzee':
      return handleYahtzeeMessage(game, seat, msg, ctx);
    case 'domino':
      return handleDominoMessage(game, seat, msg, ctx);
    case 'poker':
      return handlePokerMessage(game, seat, msg, ctx);
    case 'monopoly':
      return handleMonopolyMessage(game, seat, msg, ctx);
    case 'catan':
      return handleCatanMessage(game, seat, msg, ctx);
    case 'memory':
      return handleMemoryMessage(game, seat, msg, ctx);
    case 'checkers':
      return handleCheckersMessage(game, seat, msg, ctx);
    case 'chess':
      return handleChessMessage(game, seat, msg, ctx);
    case 'roulette':
      return handleRouletteMessage(game, seat, msg, ctx);
    case 'bingo':
      return handleBingoMessage(game, seat, msg, ctx);
    case 'cluedo':
      return handleCluedoMessage(game, seat, msg, ctx);
    case 'billiards':
      return handleBilliardsMessage(game, seat, msg, ctx);
    case 'rummy':
      return handleRummyMessage(game, seat, msg, ctx);
    case 'humanidad':
      return handleHumanidadMessage(game, seat, msg, ctx);
  }
}

export function handleExtraGameRematch(
  game: ExtraInternalGame,
  seat: number,
  activeSeats: number[],
  ctx: ExtraRoomCtx
): boolean {
  if (game.phase !== 'finished') return false;
  const minRequired = getExtraRoomLimits(game.kind).min;
  let allVoted = false;
  if (Array.isArray(game.rematchVotes)) {
    game.rematchVotes[seat] = true;
    allVoted =
      activeSeats.length >= minRequired &&
      activeSeats.every((s) => Boolean((game.rematchVotes as boolean[])[s]));
  } else {
    game.rematchVotes.add(seat);
    allVoted =
      activeSeats.length >= minRequired &&
      activeSeats.every((s) => (game.rematchVotes as Set<number>).has(s));
  }
  if (allVoted) {
    startExtraGameMatch(game, activeSeats, ctx);
  }
  return true;
}

export function handleExtraPlayerDrop(
  game: ExtraInternalGame,
  droppedSeat: number,
  remainingSeats: number[],
  ctx: ExtraRoomCtx
): void {
  if (game.phase === 'waiting') {
    game.activeSeats = [...remainingSeats];
    return;
  }

  // If fewer than minimum players remain in active match, conclude cleanly
  const minRequired =
    game.kind === 'impostor' || game.kind === 'humanidad'
      ? 3
      : game.kind === 'pueblo'
      ? 4
      : 2;
  if (remainingSeats.length < minRequired && game.phase !== 'finished') {
    ctx.clearLoops();
    if (remainingSeats.length === 1) {
      if ('winnerSeat' in game) {
        game.winnerSeat = remainingSeats[0];
      } else if (game.kind === 'presidente') {
        if (!game.finishOrder.includes(remainingSeats[0])) {
          game.finishOrder.push(remainingSeats[0]);
        }
      }
    }
    game.phase = 'finished';
    if ('lastEventText' in game) {
      game.lastEventText = `Partida finalizada por abandono de J${droppedSeat + 1}.`;
    } else if ('statusText' in game) {
      game.statusText = `Partida finalizada por abandono de J${droppedSeat + 1}.`;
    }
    return;
  }

  // Keep turn progressing cleanly when a multi-player match continues
  game.activeSeats = game.activeSeats.filter((s) => s !== droppedSeat);

  if (game.kind === 'monopoly') {
    const p = game.players.get(droppedSeat);
    if (p) p.bankrupt = true;
    if (game.turnSeat === droppedSeat) {
      game.phase = 'turn_end';
      applyMonopolyEndTurn(game, droppedSeat);
    }
  } else if (game.kind === 'catan') {
    if (game.turnSeat === droppedSeat && game.phase === 'playing') {
      applyCatanEndTurn(game, droppedSeat);
    } else if (game.turnSeat === droppedSeat) {
      game.turnSeat = game.activeSeats[0] ?? 0;
      if (game.phase === 'setup_settlement' || game.phase === 'setup_road') {
        game.phase = 'setup_settlement';
      } else {
        game.phase = 'rolling';
      }
    }
  } else if (game.kind === 'chinchon') {
    game.eliminated.add(droppedSeat);
    if (game.turnSeat === droppedSeat) {
      game.subPhase = 'draw';
      game.turnSeat = game.activeSeats[0] ?? 0;
    }
  } else if (game.kind === 'rummy') {
    if (game.activeSeats.length <= 1) {
      const droppedName = ctx.seats[droppedSeat]?.name?.trim() || `J${droppedSeat + 1}`;
      finishRummyByLowestPenalty(game, ctx, `Abandono de ${droppedName}.`);
    } else if (game.turnSeat === droppedSeat) {
      game.turnSeat = nextActiveRummySeat(game, droppedSeat);
    }
  } else if (game.kind === 'humanidad') {
    handleHumanidadPlayerDrop(game, droppedSeat, ctx);
  } else if (
    (game.kind === 'presidente' ||
      game.kind === 'mentiroso' ||
      game.kind === 'uno' ||
      game.kind === 'ronda' ||
      game.kind === 'yahtzee' ||
      game.kind === 'domino') &&
    game.turnSeat === droppedSeat
  ) {
    game.turnSeat = game.activeSeats[0] ?? 0;
  } else if (game.kind === 'pueblo') {
    handlePuebloPlayerDrop(game, droppedSeat, ctx);
  } else if (game.kind === 'roulette') {
    checkRouletteAutoSpin(game, ctx);
  } else if (game.kind === 'poker') {
    const st = game.seatMap.get(droppedSeat);
    if (st) {
      st.folded = true;
      st.busted = true;
    }
    if (game.turnSeat === droppedSeat) {
      handlePokerMessage(game, droppedSeat, { type: 'poker:action', action: 'fold' }, ctx);
    }
  } else if (game.kind === 'cluedo') {
    handleCluedoPlayerDrop(game, droppedSeat, ctx);
  }
}
