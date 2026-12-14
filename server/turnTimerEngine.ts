import {
  checkPresidenteRoundEnd,
  handleRondaMessage,
  nextActivePresidenteSeat,
  nextChinchonSeat,
  nextMentirosoSeat,
  rondaPlayerTotalPoints,
  spanishRankLabel,
  stepUnoSeat,
  type ChinchonInternal,
  type MentirosoInternal,
  type PresidenteInternal,
  type RondaInternal,
  type UnoInternal,
} from './cardGamesLogic.ts';
import {
  applyCatanBuildRoad,
  applyCatanBuildSettlement,
  applyCatanDiscard,
  applyCatanEndTurn,
  applyCatanMoveRobber,
  canPlaceCatanRoad,
  canPlaceCatanSettlement,
  CATAN_EDGES,
  CATAN_RESOURCES,
  CATAN_VERTICES,
  advanceMonopolyTurn,
  applyMonopolyEndTurn,
  totalCatanResources,
  type CatanInternal,
  type MonopolyInternal,
} from './catanMonopolyLogic.ts';
import {
  applyChessMove,
  getLegalChessMoves,
  type CheckersInternal,
  type ChessInternal,
  type MemoryInternal,
} from './classicBoardLogic.ts';
import {
  advanceCluedoTurn,
  getCluedoSeatName,
  handleCluedoMessage,
  handleCluedoPlayerDrop,
  pushCluedoLog,
  type BilliardsInternal,
  type CluedoInternal,
} from './cluedoBilliardsLogic.ts';
import type { ExtraInternalGame } from './extraGamesHub.ts';
import {
  advanceParchisTurn,
  handleParchisPlayerDrop,
  handleVirusPlayerDrop,
  type BattleshipInternal,
  type Connect4Internal,
  type NewInternalGame,
  type ParchisInternal,
  type ScrabbleInternal,
  type TicTacToeInternal,
  type VirusInternal,
} from './newGamesHandlers.ts';
import type { ExtraRoomCtx } from './partyGamesLogic.ts';
import {
  advancePokerStreetOrShowdown,
  computeYahtzeeTotals,
  countInHandPoker,
  everyoneMatchedPoker,
  nextPokerSeatMatching,
  settlePokerShowdown,
  type DominoInternal,
  type PokerInternal,
  type YahtzeeInternal,
} from './tableGamesLogic.ts';
import {
  finishRummyByLowestPenalty,
  nextActiveRummySeat,
  type RummyInternal,
} from './rummyLogic.ts';
import {
  autoJudgeHumanidad,
  autoSubmitHumanidadForSeat,
  handleHumanidadPlayerDrop,
  type HumanidadInternal,
} from './humanidadLogic.ts';
import type { BattleshipShipDTO, CatanResource, RoomTurnTimerDTO } from './types.ts';

export const MAX_MISSED_TURNS = 2 as const;

export interface RoomTurnTracker {
  lastSubKey: string | null;
  lastTurnSeat: number | null;
  remainingSec: number;
  totalSec: number;
  missedTurns: number[];
}

export interface TurnSpec {
  turnSeat: number;
  subKey: string;
  totalSec: number;
}

export interface TurnTimerHostCallbacks {
  autoBlackjackStand: (seat: number, missedCount: number) => void;
  forfeitBlackjack: (seat: number) => void;
  autoBriscaPlay: (seat: number, missedCount: number) => void;
  forfeitBrisca: (seat: number) => void;
  setNotice: (text: string | null) => void;
  extraCtx: ExtraRoomCtx;
  seatName: (seat: number) => string;
}

export function createTurnTracker(maxPlayers: number): RoomTurnTracker {
  return {
    lastSubKey: null,
    lastTurnSeat: null,
    remainingSec: 0,
    totalSec: 0,
    missedTurns: Array<number>(maxPlayers).fill(0),
  };
}

export function resetTurnTracker(tracker: RoomTurnTracker, maxPlayers: number): void {
  tracker.lastSubKey = null;
  tracker.lastTurnSeat = null;
  tracker.remainingSec = 0;
  tracker.totalSec = 0;
  tracker.missedTurns = Array<number>(maxPlayers).fill(0);
}

export function buildTurnTimerDTO(
  tracker: RoomTurnTracker,
  spec: TurnSpec | null
): RoomTurnTimerDTO | null {
  if (!spec) return null;
  return {
    turnSeat: spec.turnSeat,
    remainingSec: Math.max(0, tracker.remainingSec),
    totalSec: spec.totalSec,
    missedTurns: [...tracker.missedTurns],
    maxMissed: MAX_MISSED_TURNS,
  };
}

// Generic minimal game shape for RoomManager's internal union
export interface RoomGameLike {
  kind: string;
  phase: string;
  turnSeat?: number | null;
}

export function getActiveTurnSpec(
  game: RoomGameLike | NewInternalGame | ExtraInternalGame
): TurnSpec | null {
  switch (game.kind) {
    case 'blackjack': {
      const bj = game as { kind: 'blackjack'; phase: string; roundId: number; turnSeat: number | null };
      if (bj.phase !== 'playing' || bj.turnSeat === null) return null;
      return {
        turnSeat: bj.turnSeat,
        subKey: `bj:${bj.roundId}:${bj.turnSeat}`,
        totalSec: 120,
      };
    }
    case 'brisca': {
      const br = game as {
        kind: 'brisca';
        phase: string;
        turnSeat: number;
        played: [unknown, unknown];
      };
      if (br.phase !== 'playing') return null;
      return {
        turnSeat: br.turnSeat,
        subKey: `brisca:${br.turnSeat}:${br.played[0] ? 1 : 0}:${br.played[1] ? 1 : 0}`,
        totalSec: 120,
      };
    }
    case 'tictactoe': {
      const g = game as TicTacToeInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `ttt:${g.turnSeat}`,
        totalSec: 100,
      };
    }
    case 'connect4': {
      const g = game as Connect4Internal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `c4:${g.turnSeat}`,
        totalSec: 60,
      };
    }
    case 'battleship': {
      const g = game as BattleshipInternal;
      if (g.phase === 'setup') {
        if (g.ready[0] === g.ready[1]) return null;
        const waitingSeat = g.ready[0] ? 1 : 0;
        return {
          turnSeat: waitingSeat,
          subKey: `bs:setup:${waitingSeat}`,
          totalSec: 90,
        };
      }
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `bs:play:${g.turnSeat}`,
        totalSec: 60,
      };
    }
    case 'scrabble': {
      const g = game as ScrabbleInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `scrabble:${g.turnSeat}`,
        totalSec: 120,
      };
    }
    case 'virus': {
      const g = game as VirusInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `virus:${g.turnSeat}`,
        totalSec: 75,
      };
    }
    case 'parchis': {
      const g = game as ParchisInternal;
      if (g.phase !== 'rolling' && g.phase !== 'moving') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `parchis:${g.phase}:${g.turnSeat}:${g.bonusSteps}`,
        totalSec: 60,
      };
    }
    case 'yahtzee': {
      const g = game as YahtzeeInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `yahtzee:${g.turnSeat}:${g.rollsLeft}`,
        totalSec: 75,
      };
    }
    case 'domino': {
      const g = game as DominoInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `domino:${g.turnSeat}`,
        totalSec: 70,
      };
    }
    case 'presidente': {
      const g = game as PresidenteInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `pres:${g.turnSeat}`,
        totalSec: 70,
      };
    }
    case 'mentiroso': {
      const g = game as MentirosoInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `ment:${g.turnSeat}`,
        totalSec: 70,
      };
    }
    case 'uno': {
      const g = game as UnoInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `uno:${g.turnSeat}:${g.drawnPlayableCardId || ''}`,
        totalSec: 60,
      };
    }
    case 'ronda': {
      const g = game as RondaInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `ronda:${g.turnSeat}`,
        totalSec: 60,
      };
    }
    case 'chinchon': {
      const g = game as ChinchonInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `chin:${g.turnSeat}:${g.subPhase}`,
        totalSec: 80,
      };
    }
    case 'poker': {
      const g = game as PokerInternal;
      if (
        (g.phase !== 'preflop' &&
          g.phase !== 'flop' &&
          g.phase !== 'turn' &&
          g.phase !== 'river') ||
        g.turnSeat === null
      ) {
        return null;
      }
      return {
        turnSeat: g.turnSeat,
        subKey: `poker:${g.handNumber}:${g.phase}:${g.turnSeat}`,
        totalSec: 75,
      };
    }
    case 'monopoly': {
      const g = game as MonopolyInternal;
      if (g.phase !== 'rolling' && g.phase !== 'awaiting_buy' && g.phase !== 'turn_end') {
        return null;
      }
      return {
        turnSeat: g.turnSeat,
        subKey: `mono:${g.phase}:${g.turnSeat}`,
        totalSec: 90,
      };
    }
    case 'catan': {
      const g = game as CatanInternal;
      if (
        g.phase !== 'setup_settlement' &&
        g.phase !== 'setup_road' &&
        g.phase !== 'rolling' &&
        g.phase !== 'discard_robber' &&
        g.phase !== 'move_robber' &&
        g.phase !== 'playing'
      ) {
        return null;
      }
      const turnSeat =
        g.phase === 'discard_robber' ? (g.discardNeededSeats[0] ?? g.turnSeat) : g.turnSeat;
      return {
        turnSeat,
        subKey: `catan:${g.phase}:${turnSeat}:${g.setupCursor}`,
        totalSec: 100,
      };
    }
    case 'memory': {
      const g = game as MemoryInternal;
      if (g.phase !== 'playing' || g.resolving) return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `mem:${g.turnSeat}`,
        totalSec: 50,
      };
    }
    case 'checkers': {
      const g = game as CheckersInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `chk:${g.turnSeat}:${g.chainFrom ? 1 : 0}`,
        totalSec: 80,
      };
    }
    case 'chess': {
      const g = game as ChessInternal;
      if (g.phase !== 'playing') return null;
      const turnSeat = g.turn === 'w' ? 0 : 1;
      return {
        turnSeat,
        subKey: `chess:${g.turn}`,
        totalSec: 120,
      };
    }
    case 'cluedo': {
      const g = game as CluedoInternal;
      if (
        g.phase !== 'roll' &&
        g.phase !== 'move' &&
        g.phase !== 'action' &&
        g.phase !== 'refuting'
      ) {
        return null;
      }
      const turnSeat =
        g.phase === 'refuting' ? (g.pendingSuggestion?.refuterSeat ?? g.turnSeat) : g.turnSeat;
      return {
        turnSeat,
        subKey: `cluedo:${g.phase}:${turnSeat}:${g.round}`,
        totalSec: 90,
      };
    }
    case 'billiards': {
      const g = game as BilliardsInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `bill:${g.turnSeat}:${g.shotCount}`,
        totalSec: 90,
      };
    }
    case 'rummy': {
      const g = game as RummyInternal;
      if (g.phase !== 'playing') return null;
      return {
        turnSeat: g.turnSeat,
        subKey: `rummy:${g.turnSeat}:${g.table.length}:${g.pool.length}`,
        totalSec: 100,
      };
    }
    case 'humanidad': {
      const g = game as HumanidadInternal;
      if (g.phase === 'submitting') {
        const pendingSeat = g.activeSeats.find(
          (s) => s !== g.czarSeat && !g.submissions.has(s)
        );
        if (pendingSeat === undefined) return null;
        return {
          turnSeat: pendingSeat,
          subKey: `cah:sub:${g.round}:${pendingSeat}`,
          totalSec: 90,
        };
      }
      if (g.phase === 'judging') {
        return {
          turnSeat: g.czarSeat,
          subKey: `cah:judge:${g.round}:${g.czarSeat}`,
          totalSec: 90,
        };
      }
      return null;
    }
    default:
      return null;
  }
}

export function syncTurnTrackerWithGame(
  tracker: RoomTurnTracker,
  game: RoomGameLike | NewInternalGame | ExtraInternalGame
): TurnSpec | null {
  const spec = getActiveTurnSpec(game);
  if (!spec) {
    tracker.lastSubKey = null;
    tracker.lastTurnSeat = null;
    tracker.remainingSec = 0;
    tracker.totalSec = 0;
    return null;
  }
  if (tracker.lastSubKey !== spec.subKey || tracker.lastTurnSeat !== spec.turnSeat) {
    tracker.lastSubKey = spec.subKey;
    tracker.lastTurnSeat = spec.turnSeat;
    tracker.totalSec = spec.totalSec;
    tracker.remainingSec = spec.totalSec;
  }
  return spec;
}

export function recordManualTurnAction(
  tracker: RoomTurnTracker,
  game: RoomGameLike | NewInternalGame | ExtraInternalGame,
  seat: number,
  prevTurnSeat: number | null
): void {
  const nextSpec = getActiveTurnSpec(game);
  const actedOnTurn = prevTurnSeat === seat || (nextSpec !== null && nextSpec.turnSeat !== prevTurnSeat);
  if (actedOnTurn && seat >= 0 && seat < tracker.missedTurns.length) {
    tracker.missedTurns[seat] = 0;
  }
  if (!nextSpec) {
    tracker.lastSubKey = null;
    tracker.lastTurnSeat = null;
    tracker.remainingSec = 0;
    tracker.totalSec = 0;
    return;
  }
  if (actedOnTurn || tracker.lastSubKey !== nextSpec.subKey || tracker.lastTurnSeat !== nextSpec.turnSeat) {
    tracker.lastSubKey = nextSpec.subKey;
    tracker.lastTurnSeat = nextSpec.turnSeat;
    tracker.totalSec = nextSpec.totalSec;
    tracker.remainingSec = nextSpec.totalSec;
  }
}

function buildAutoBattleshipFleet(): BattleshipShipDTO[] {
  const specs = [
    { id: 'carrier', name: 'Portaaviones', size: 5 },
    { id: 'battleship', name: 'Acorazado', size: 4 },
    { id: 'cruiser', name: 'Crucero', size: 3 },
    { id: 'submarine', name: 'Submarino', size: 3 },
    { id: 'destroyer', name: 'Destructor', size: 2 },
  ];
  const occupied = new Set<string>();
  const fleet: BattleshipShipDTO[] = [];

  for (const spec of specs) {
    let placed: [number, number][] | null = null;
    for (let attempt = 0; attempt < 200; attempt++) {
      const horiz = Math.random() < 0.5;
      const r0 = Math.floor(Math.random() * (horiz ? 10 : 11 - spec.size));
      const c0 = Math.floor(Math.random() * (horiz ? 11 - spec.size : 10));
      const cells: [number, number][] = [];
      let conflict = false;
      for (let i = 0; i < spec.size; i++) {
        const r = horiz ? r0 : r0 + i;
        const c = horiz ? c0 + i : c0;
        if (occupied.has(`${r},${c}`)) {
          conflict = true;
          break;
        }
        cells.push([r, c]);
      }
      if (!conflict) {
        cells.forEach(([r, c]) => occupied.add(`${r},${c}`));
        placed = cells;
        break;
      }
    }
    if (!placed) {
      const row = fleet.length * 2;
      placed = Array.from({ length: spec.size }, (_, i) => [row, i] as [number, number]);
    }
    fleet.push({ id: spec.id, name: spec.name, size: spec.size, cells: placed, sunk: false });
  }
  return fleet;
}

function applyTimeoutOrForfeit(
  game: RoomGameLike | NewInternalGame | ExtraInternalGame,
  seat: number,
  missedCount: number,
  cb: TurnTimerHostCallbacks
): void {
  const isForfeit = missedCount >= MAX_MISSED_TURNS;
  const label = cb.seatName(seat);

  switch (game.kind) {
    case 'blackjack': {
      if (isForfeit) cb.forfeitBlackjack(seat);
      else cb.autoBlackjackStand(seat, missedCount);
      return;
    }
    case 'brisca': {
      if (isForfeit) cb.forfeitBrisca(seat);
      else cb.autoBriscaPlay(seat, missedCount);
      return;
    }
    case 'tictactoe': {
      const g = game as TicTacToeInternal;
      const opp: 0 | 1 = seat === 0 ? 1 : 0;
      if (isForfeit) {
        g.phase = 'finished';
        g.winnerSeat = opp;
        g.scores[opp] += 1;
        cb.setNotice(`${label} perdió por tiempo (2 turnos sin jugar). ¡Victoria para ${cb.seatName(opp)}!`);
      } else {
        g.turnSeat = opp;
        cb.setNotice(`${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS} avisos).`);
      }
      return;
    }
    case 'connect4': {
      const g = game as Connect4Internal;
      const opp: 0 | 1 = seat === 0 ? 1 : 0;
      if (isForfeit) {
        g.phase = 'finished';
        g.winnerSeat = opp;
        g.scores[opp] += 1;
        cb.setNotice(`${label} perdió por tiempo (2 turnos sin jugar). ¡Victoria para ${cb.seatName(opp)}!`);
      } else {
        g.turnSeat = opp;
        cb.setNotice(`${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS} avisos).`);
      }
      return;
    }
    case 'battleship': {
      const g = game as BattleshipInternal;
      const idx: 0 | 1 = seat === 0 ? 0 : 1;
      const opp: 0 | 1 = idx === 0 ? 1 : 0;
      if (g.phase === 'setup') {
        g.ships[idx] = buildAutoBattleshipFleet();
        g.ready[idx] = true;
        if (g.ready[0] && g.ready[1]) {
          g.phase = 'playing';
          g.turnSeat = g.startingSeat;
          g.statusText = `Flota de ${label} desplegada por tiempo. Dispara ${cb.seatName(g.turnSeat)}.`;
        }
        return;
      }
      if (isForfeit) {
        g.phase = 'finished';
        g.winnerSeat = opp;
        g.statusText = `${label} perdió por tiempo (2 turnos sin jugar). Gana ${cb.seatName(opp)}.`;
      } else {
        g.turnSeat = opp;
        g.statusText = `${label} perdió el turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}). Dispara ${cb.seatName(opp)}.`;
      }
      return;
    }
    case 'scrabble': {
      const g = game as ScrabbleInternal;
      const opp: 0 | 1 = seat === 0 ? 1 : 0;
      if (isForfeit) {
        g.phase = 'finished';
        g.winnerSeat = opp;
        g.lastWordSummary = `${label} perdió por tiempo (2 turnos sin jugar). Gana ${cb.seatName(opp)}.`;
      } else {
        g.consecutivePasses += 1;
        g.lastWordSummary = `${label} pasó turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        if (g.consecutivePasses >= 4) {
          const p0 = g.racks[0].reduce((acc, t) => acc + t.points, 0);
          const p1 = g.racks[1].reduce((acc, t) => acc + t.points, 0);
          g.scores[0] = Math.max(0, g.scores[0] - p0);
          g.scores[1] = Math.max(0, g.scores[1] - p1);
          g.phase = 'finished';
          g.winnerSeat = g.scores[0] > g.scores[1] ? 0 : g.scores[1] > g.scores[0] ? 1 : 'draw';
        } else {
          g.turnSeat = opp;
        }
      }
      return;
    }
    case 'virus': {
      const g = game as VirusInternal;
      if (isForfeit) {
        handleVirusPlayerDrop(g, seat);
        g.lastActionText = `${label} eliminado por 2 turnos sin jugar.`;
      } else {
        for (let offset = 1; offset <= 4; offset++) {
          const cand = (seat + offset) % 4;
          if (g.active[cand]) {
            g.turnSeat = cand;
            break;
          }
        }
        g.lastActionText = `${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'parchis': {
      const g = game as ParchisInternal;
      if (isForfeit) {
        handleParchisPlayerDrop(g, seat);
        g.lastEventText = `${label} expulsado por 2 turnos sin jugar.`;
      } else {
        advanceParchisTurn(g);
        g.lastEventText = `${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'yahtzee': {
      const g = game as YahtzeeInternal;
      if (isForfeit) {
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        if (g.activeSeats.length <= 1) {
          g.phase = 'finished';
          g.winnerSeat = g.activeSeats[0] ?? null;
          g.lastEventText =
            g.winnerSeat !== null
              ? `${cb.seatName(g.winnerSeat)} gana por tiempo límite de ${label}.`
              : 'Partida finalizada.';
        } else {
          g.turnSeat = g.activeSeats[0];
          g.rollsLeft = 3;
          g.held = g.held.map(() => false);
          g.lastEventText = `${label} eliminado por 2 turnos sin jugar. Turno de ${cb.seatName(g.turnSeat)}.`;
        }
      } else {
        const idx = g.activeSeats.indexOf(seat);
        const nxt = g.activeSeats[(idx + 1) % g.activeSeats.length] ?? seat;
        g.turnSeat = nxt;
        g.rollsLeft = 3;
        g.held = g.held.map(() => false);
        g.lastEventText = `${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        // Ensure match still concludes if eliminated check applies
        void computeYahtzeeTotals;
      }
      return;
    }
    case 'domino': {
      const g = game as DominoInternal;
      if (isForfeit) {
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        if (g.activeSeats.length <= 1) {
          g.phase = 'finished';
          g.winnerSeat = g.activeSeats[0] ?? null;
          g.lastEventText =
            g.winnerSeat !== null
              ? `${cb.seatName(g.winnerSeat)} gana tras 2 turnos sin jugar de ${label}.`
              : 'Partida finalizada.';
        } else {
          g.turnSeat = g.activeSeats[0];
          g.lastEventText = `${label} eliminado por tiempo límite. Turno de ${cb.seatName(g.turnSeat)}.`;
        }
      } else {
        const nxt = g.activeSeats[(g.activeSeats.indexOf(seat) + 1) % g.activeSeats.length] ?? seat;
        g.turnSeat = nxt;
        g.lastEventText = `${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'presidente': {
      const g = game as PresidenteInternal;
      if (isForfeit) {
        g.hands.set(seat, []);
        g.passedThisTrick.add(seat);
        if (!g.finishOrder.includes(seat)) {
          g.finishOrder.push(seat);
        }
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        checkPresidenteRoundEnd(g);
        if (g.phase === 'playing') {
          g.turnSeat = nextActivePresidenteSeat(g, seat, true);
        }
        g.lastEventText = `${label} expulsado por 2 turnos sin jugar.`;
      } else {
        if (g.tableRank === null) {
          g.turnSeat = nextActivePresidenteSeat(g, seat, true);
        } else {
          g.passedThisTrick.add(seat);
          const remainingActive = g.activeSeats.filter(
            (s) => (g.hands.get(s)?.length ?? 0) > 0 && !g.passedThisTrick.has(s)
          );
          if (
            remainingActive.length === 0 ||
            (remainingActive.length === 1 && remainingActive[0] === g.lastPlayerSeat)
          ) {
            const trickWin =
              g.lastPlayerSeat !== null && (g.hands.get(g.lastPlayerSeat)?.length ?? 0) > 0
                ? g.lastPlayerSeat
                : nextActivePresidenteSeat(g, seat, true);
            g.tableRank = null;
            g.tableCount = 0;
            g.tableCards = [];
            g.lastPlayerSeat = null;
            g.passedThisTrick.clear();
            g.turnSeat = trickWin;
          } else {
            g.turnSeat = nextActivePresidenteSeat(g, seat, false);
          }
        }
        g.lastEventText = `${label} pasó por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'mentiroso': {
      const g = game as MentirosoInternal;
      if (isForfeit) {
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        if (g.activeSeats.length <= 1) {
          g.phase = 'finished';
          g.winnerSeat = g.activeSeats[0] ?? null;
          g.lastEventText =
            g.winnerSeat !== null
              ? `${cb.seatName(g.winnerSeat)} gana tras 2 turnos sin jugar de ${label}.`
              : 'Partida finalizada.';
        } else {
          g.turnSeat = g.activeSeats[0];
          g.lastEventText = `${label} eliminado por 2 turnos sin jugar.`;
        }
      } else {
        if (g.pendingWinnerSeat !== null && g.pendingWinnerSeat !== seat) {
          g.phase = 'finished';
          g.winnerSeat = g.pendingWinnerSeat;
          g.lastEventText = `¡${cb.seatName(g.pendingWinnerSeat)} ganó sin ser descubierto!`;
        } else {
          g.turnSeat = nextMentirosoSeat(g, seat);
          g.lastEventText = `${label} perdió turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        }
      }
      return;
    }
    case 'uno': {
      const g = game as UnoInternal;
      if (isForfeit) {
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        g.drawnPlayableCardId = null;
        if (g.activeSeats.length <= 1) {
          g.phase = 'finished';
          g.winnerSeat = g.activeSeats[0] ?? null;
          g.lastEventText =
            g.winnerSeat !== null
              ? `${cb.seatName(g.winnerSeat)} gana el UNO por tiempo de ${label}.`
              : 'Fin de partida.';
        } else {
          g.turnSeat = g.activeSeats[0];
          g.lastEventText = `${label} eliminado por 2 turnos sin jugar.`;
        }
      } else {
        g.drawnPlayableCardId = null;
        g.turnSeat = stepUnoSeat(g, seat, 1);
        g.lastEventText = `${label} perdió turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'ronda': {
      const g = game as RondaInternal;
      if (isForfeit) {
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        if (g.activeSeats.length <= 1) {
          g.phase = 'finished';
          g.winnerSeat = g.activeSeats[0] ?? null;
          g.lastEventText =
            g.winnerSeat !== null
              ? `${cb.seatName(g.winnerSeat)} gana La Ronda por tiempo de ${label}.`
              : 'Fin de partida.';
        } else {
          g.turnSeat = g.activeSeats[0];
          g.lastEventText = `${label} eliminado por 2 turnos sin jugar.`;
        }
      } else {
        const hand = g.hands.get(seat) ?? [];
        if (hand.length > 0) {
          handleRondaMessage(g, seat, { type: 'ronda:play', cardId: hand[0].id }, cb.extraCtx);
          g.lastEventText = `${label} jugó carta automática por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        } else {
          const idx = g.activeSeats.indexOf(seat);
          g.turnSeat = g.activeSeats[(idx + 1) % g.activeSeats.length] ?? seat;
        }
        void rondaPlayerTotalPoints;
      }
      return;
    }
    case 'chinchon': {
      const g = game as ChinchonInternal;
      if (isForfeit) {
        g.eliminated.add(seat);
        const alive = g.activeSeats.filter((s) => !g.eliminated.has(s));
        if (alive.length <= 1) {
          g.phase = 'finished';
          g.winnerSeat = alive[0] ?? null;
          g.lastEventText =
            g.winnerSeat !== null
              ? `¡${cb.seatName(g.winnerSeat)} gana El Chinchón por tiempo de ${label}!`
              : 'Partida finalizada.';
        } else {
          g.subPhase = 'draw';
          g.turnSeat = alive[0];
          g.lastEventText = `${label} eliminado por 2 turnos sin jugar.`;
        }
      } else {
        const hand = g.hands.get(seat) ?? [];
        if (g.subPhase === 'discard' && hand.length > 7) {
          const discarded = hand.pop()!;
          g.discardPile.push(discarded);
          g.lastEventText = `${label} descartó ${spanishRankLabel(discarded.rank)} por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        } else {
          g.lastEventText = `${label} perdió turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        }
        g.subPhase = 'draw';
        g.turnSeat = nextChinchonSeat(g, seat);
      }
      return;
    }
    case 'poker': {
      const g = game as PokerInternal;
      const st = g.seatMap.get(seat);
      if (isForfeit) {
        if (st) {
          st.folded = true;
          st.busted = true;
          st.chips = 0;
          st.actedThisStreet = true;
          st.lastAction = 'Eliminado (tiempo)';
        }
        const alive = g.activeSeats.filter((s) => {
          const x = g.seatMap.get(s);
          return x && !x.busted && x.chips > 0;
        });
        if (alive.length <= 1) {
          g.phase = 'finished';
          g.turnSeat = null;
          g.winnerSeat = alive[0] ?? null;
          g.lastEventText =
            g.winnerSeat !== null
              ? `${cb.seatName(g.winnerSeat)} gana la mesa de Póker por tiempo de ${label}.`
              : 'Mesa finalizada.';
        } else if (countInHandPoker(g) <= 1) {
          const sole = g.activeSeats.find((s) => {
            const x = g.seatMap.get(s);
            return x && !x.folded && !x.busted;
          });
          settlePokerShowdown(g, sole ?? null);
        } else if (everyoneMatchedPoker(g)) {
          advancePokerStreetOrShowdown(g);
        } else {
          const nxt = nextPokerSeatMatching(
            g,
            seat,
            (x) => !x.folded && !x.busted && !x.allIn && (!x.actedThisStreet || x.betThisStreet < g.currentBet)
          );
          if (nxt === null) advancePokerStreetOrShowdown(g);
          else g.turnSeat = nxt;
        }
        return;
      }

      if (st) {
        const toCall = Math.max(0, g.currentBet - st.betThisStreet);
        if (toCall === 0) {
          st.actedThisStreet = true;
          st.lastAction = 'Check (tiempo)';
          g.lastEventText = `${label} hizo Check por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        } else {
          st.folded = true;
          st.actedThisStreet = true;
          st.lastAction = 'Retirado (tiempo)';
          g.lastEventText = `${label} se retiró por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        }
      }
      if (countInHandPoker(g) <= 1) {
        const sole = g.activeSeats.find((s) => {
          const x = g.seatMap.get(s);
          return x && !x.folded && !x.busted;
        });
        settlePokerShowdown(g, sole ?? null);
      } else if (everyoneMatchedPoker(g)) {
        advancePokerStreetOrShowdown(g);
      } else {
        const nxt = nextPokerSeatMatching(
          g,
          seat,
          (x) => !x.folded && !x.busted && !x.allIn && (!x.actedThisStreet || x.betThisStreet < g.currentBet)
        );
        if (nxt === null) advancePokerStreetOrShowdown(g);
        else g.turnSeat = nxt;
      }
      return;
    }
    case 'monopoly': {
      const g = game as MonopolyInternal;
      if (isForfeit) {
        const p = g.players.get(seat);
        if (p) p.bankrupt = true;
        advanceMonopolyTurn(g);
        if (g.phase === 'finished' && g.winnerSeat !== null) {
          g.lastEventText = `${cb.seatName(g.winnerSeat)} gana Monopoly (2 turnos sin jugar de ${label}).`;
        } else {
          g.lastEventText = `${label} en bancarrota por 2 turnos sin jugar.`;
        }
      } else {
        g.phase = 'turn_end';
        applyMonopolyEndTurn(g, seat);
        g.lastEventText = `${label} perdió turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'catan': {
      const g = game as CatanInternal;
      if (isForfeit) {
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        g.discardNeededSeats = g.discardNeededSeats.filter((s) => s !== seat);
        if (g.activeSeats.length <= 1) {
          g.phase = 'finished';
          g.winnerSeat = g.activeSeats[0] ?? null;
          g.lastEventText =
            g.winnerSeat !== null
              ? `${cb.seatName(g.winnerSeat)} gana Catan tras 2 turnos sin jugar de ${label}.`
              : 'Fin de partida.';
        } else {
          g.turnSeat = g.activeSeats[0];
          g.phase = g.phase === 'setup_settlement' || g.phase === 'setup_road' ? 'setup_settlement' : 'rolling';
          g.lastEventText = `${label} eliminado por 2 turnos sin jugar. Turno de ${cb.seatName(g.turnSeat)}.`;
        }
        return;
      }

      if (g.phase === 'discard_robber') {
        const res = g.resources.get(seat);
        if (res) {
          let need = Math.floor(totalCatanResources(res) / 2);
          const disc: Partial<Record<CatanResource, number>> = {};
          for (const r of CATAN_RESOURCES) {
            if (need <= 0) break;
            const take = Math.min(need, res[r]);
            if (take > 0) {
              disc[r] = take;
              need -= take;
            }
          }
          applyCatanDiscard(g, seat, disc);
        }
        g.lastEventText = `${label} descartó por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        return;
      }

      if (g.phase === 'setup_settlement') {
        const validV = CATAN_VERTICES.find((v) =>
          canPlaceCatanSettlement(v.id, seat, true, g.vertices, g.edges)
        );
        if (validV) applyCatanBuildSettlement(g, seat, validV.id);
        g.lastEventText = `${label} desplegó poblado automático por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        return;
      }

      if (g.phase === 'setup_road') {
        const validE = CATAN_EDGES.find((e) =>
          canPlaceCatanRoad(e.id, seat, g.lastSetupVertexId, g.vertices, g.edges)
        );
        if (validE) applyCatanBuildRoad(g, seat, validE.id);
        g.lastEventText = `${label} desplegó carretera automática por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
        return;
      }

      if (g.phase === 'move_robber') {
        const targetHex = g.hexes.find((h) => h.id !== g.robberHexId)?.id ?? 0;
        applyCatanMoveRobber(g, seat, targetHex);
      }
      g.phase = 'playing';
      applyCatanEndTurn(g, seat);
      g.lastEventText = `${label} perdió turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      return;
    }
    case 'memory': {
      const g = game as MemoryInternal;
      const opp = seat === 0 ? 1 : 0;
      if (isForfeit) {
        g.phase = 'finished';
        g.winnerSeat = opp;
        g.lastEventText = `${cb.seatName(opp)} gana por tiempo límite de ${label} (2 turnos sin jugar).`;
      } else {
        g.firstIndex = null;
        g.secondIndex = null;
        g.resolving = false;
        g.turnSeat = opp;
        g.lastEventText = `${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'checkers': {
      const g = game as CheckersInternal;
      const opp: 0 | 1 = seat === 0 ? 1 : 0;
      if (isForfeit) {
        g.phase = 'finished';
        g.winnerSeat = opp;
        g.lastEventText = `¡${cb.seatName(opp)} gana por tiempo límite (2 turnos sin jugar)!`;
      } else {
        g.chainFrom = null;
        g.turnSeat = opp;
        g.lastEventText = `${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'chess': {
      const g = game as ChessInternal;
      const oppSeat = seat === 0 ? 1 : 0;
      if (isForfeit) {
        g.phase = 'finished';
        g.winnerSeat = oppSeat;
        g.endReason = 'Tiempo agotado (2 turnos sin jugar)';
        g.lastEventText = `¡${cb.seatName(oppSeat)} gana por tiempo límite!`;
      } else {
        if (g.inCheck) {
          const legal = getLegalChessMoves(g);
          if (legal.length > 0) {
            const res = applyChessMove(g, legal[0]);
            g.board = res.nextState.board;
            g.turn = res.nextState.turn;
            g.castling = res.nextState.castling;
            g.enPassant = res.nextState.enPassant;
            g.halfMoveClock = res.nextState.halfMoveClock;
            g.moveCount = res.nextState.moveCount;
            g.capturedByWhite = res.nextState.capturedByWhite;
            g.capturedByBlack = res.nextState.capturedByBlack;
            g.inCheck = res.isCheck;
            g.lastMove = {
              from: [...legal[0].from],
              to: [...legal[0].to],
              notation: res.notation,
            };
            g.lastEventText = `${label} movió por tiempo (${res.notation}) · (${missedCount}/${MAX_MISSED_TURNS}).`;
            return;
          }
        }
        g.enPassant = null;
        g.turn = g.turn === 'w' ? 'b' : 'w';
        g.lastEventText = `${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
    case 'cluedo': {
      const g = game as CluedoInternal;
      if (isForfeit) {
        handleCluedoPlayerDrop(g, seat, cb.extraCtx);
        pushCluedoLog(g, `${getCluedoSeatName(g, seat, cb.extraCtx)} eliminado por 2 turnos sin jugar.`);
      } else if (g.phase === 'refuting' && g.pendingSuggestion?.refuterSeat === seat) {
        const refuter = g.players.get(seat);
        const { suspect, weapon, room } = g.pendingSuggestion;
        const match = refuter?.cards.find(
          (c) => c.id === suspect || c.id === weapon || c.id === room
        );
        if (match) {
          handleCluedoMessage(
            g,
            seat,
            { type: 'cluedo:refute', cardId: match.id },
            cb.extraCtx
          );
          pushCluedoLog(
            g,
            `${getCluedoSeatName(g, seat, cb.extraCtx)} refutó automáticamente por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`
          );
        } else {
          g.pendingSuggestion = null;
          g.phase = 'action';
        }
      } else {
        pushCluedoLog(
          g,
          `${getCluedoSeatName(g, seat, cb.extraCtx)} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`
        );
        advanceCluedoTurn(g, cb.extraCtx);
      }
      return;
    }
    case 'billiards': {
      const g = game as BilliardsInternal;
      const opp: 0 | 1 = seat === 0 ? 1 : 0;
      if (isForfeit) {
        g.phase = 'finished';
        g.winnerSeat = opp;
        g.winReason = 'Tiempo agotado (2 turnos sin jugar)';
        g.lastEventText = `${cb.seatName(opp)} gana: ${label} perdió 2 turnos por tiempo.`;
      } else {
        g.turnSeat = opp;
        g.lastEventText = `${label} perdió su turno por tiempo (${missedCount}/${MAX_MISSED_TURNS}). Turno de ${cb.seatName(opp)}.`;
      }
      return;
    }
    case 'rummy': {
      const g = game as RummyInternal;
      if (isForfeit) {
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        if (g.activeSeats.length <= 1) {
          finishRummyByLowestPenalty(g, cb.extraCtx, `${label} perdió 2 turnos por tiempo.`);
        } else {
          g.turnSeat = g.activeSeats[0];
          g.lastEventText = `${label} eliminado por 2 turnos sin jugar. Turno de ${cb.seatName(g.turnSeat)}.`;
        }
      } else {
        const myRack = g.racks.get(seat) ?? [];
        if (g.pool.length > 0) {
          const drawn = g.pool.pop()!;
          g.racks.set(seat, [...myRack, drawn]);
          g.consecutivePasses = 0;
        } else {
          g.consecutivePasses += 1;
        }
        if (g.pool.length === 0 && g.consecutivePasses >= g.activeSeats.length) {
          finishRummyByLowestPenalty(g, cb.extraCtx, 'Pozo agotado sin jugadas.');
        } else {
          const nxt = nextActiveRummySeat(g, seat);
          g.turnSeat = nxt;
          g.lastEventText = `${label} robó/pasó por tiempo (${missedCount}/${MAX_MISSED_TURNS}). Turno de ${cb.seatName(nxt)}.`;
        }
      }
      return;
    }
    case 'humanidad': {
      const g = game as HumanidadInternal;
      if (isForfeit) {
        g.activeSeats = g.activeSeats.filter((s) => s !== seat);
        handleHumanidadPlayerDrop(g, seat, cb.extraCtx);
        g.lastEventText = `${label} salió por 2 turnos sin jugar.`;
      } else if (g.phase === 'submitting') {
        autoSubmitHumanidadForSeat(g, seat, cb.extraCtx);
        g.lastEventText = `${label} jugó carta automática por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      } else if (g.phase === 'judging') {
        autoJudgeHumanidad(g, cb.extraCtx);
        g.lastEventText = `${label} eligió carta automática por tiempo (${missedCount}/${MAX_MISSED_TURNS}).`;
      }
      return;
    }
  }
}

export function tickRoomTurnTracker(
  tracker: RoomTurnTracker,
  game: RoomGameLike | NewInternalGame | ExtraInternalGame,
  cb: TurnTimerHostCallbacks
): boolean {
  const spec = getActiveTurnSpec(game);
  if (!spec) {
    if (tracker.lastSubKey !== null || tracker.remainingSec !== 0) {
      tracker.lastSubKey = null;
      tracker.lastTurnSeat = null;
      tracker.remainingSec = 0;
      tracker.totalSec = 0;
    }
    return false;
  }

  if (tracker.lastSubKey !== spec.subKey || tracker.lastTurnSeat !== spec.turnSeat) {
    tracker.lastSubKey = spec.subKey;
    tracker.lastTurnSeat = spec.turnSeat;
    tracker.totalSec = spec.totalSec;
    tracker.remainingSec = spec.totalSec;
    return true;
  }

  tracker.remainingSec = Math.max(0, tracker.remainingSec - 1);
  if (tracker.remainingSec === 0) {
    const timedOutSeat = spec.turnSeat;
    const prev = tracker.missedTurns[timedOutSeat] ?? 0;
    const nextMissed = prev + 1;
    if (timedOutSeat >= 0 && timedOutSeat < tracker.missedTurns.length) {
      tracker.missedTurns[timedOutSeat] = nextMissed;
    }
    applyTimeoutOrForfeit(game, timedOutSeat, nextMissed, cb);
    const nextSpec = getActiveTurnSpec(game);
    if (!nextSpec) {
      tracker.lastSubKey = null;
      tracker.lastTurnSeat = null;
      tracker.remainingSec = 0;
      tracker.totalSec = 0;
    } else {
      tracker.lastSubKey = nextSpec.subKey;
      tracker.lastTurnSeat = nextSpec.turnSeat;
      tracker.totalSec = nextSpec.totalSec;
      tracker.remainingSec = nextSpec.totalSec;
    }
  }

  return true;
}
