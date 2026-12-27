import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createMemoryPairIds } from '../../../server/classicBoardLogic';
import type { MemoryPublicState } from '../../../server/extraTypes';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type MemoryMode = 'solo' | 'ai' | 'local' | 'online';
export type MemoryGrid = '4x4' | '4x5' | '6x4';

interface MemoryGameProps {
  mode: MemoryMode;
  gridSize: MemoryGrid;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const SYMBOL_LABELS = [
  'Estrella',
  'Sol',
  'Luna',
  'Diamante',
  'Trébol',
  'Corazón',
  'Hexágono',
  'Rayo',
  'Corona',
  'Espiral',
  'Triángulo',
  'Brújula',
];

const MemorySymbolSvg: React.FC<{ pairId: number; className?: string }> = ({
  pairId,
  className = 'w-6 h-6 sm:w-8 sm:h-8',
}) => {
  const id = pairId % 12;
  switch (id) {
    case 0:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-amber-500`} fill="currentColor">
          <path d="M12 2.5 14.9 8.4l6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5Z" />
        </svg>
      );
    case 1:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-orange-500`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4.5" fill="currentColor" />
          <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-indigo-500`} fill="currentColor">
          <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-sky-500`} fill="currentColor">
          <polygon points="12,2.5 21,12 12,21.5 3,12" />
        </svg>
      );
    case 4:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-emerald-500`} fill="currentColor">
          <circle cx="12" cy="7.5" r="4" />
          <circle cx="7.8" cy="14" r="4" />
          <circle cx="16.2" cy="14" r="4" />
          <path d="M11 15h2v6.5h-2z" />
        </svg>
      );
    case 5:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-rose-500`} fill="currentColor">
          <path d="M12 21s-7.5-4.7-9.2-9.5C1.5 7.9 4 4.5 7.5 4.5c2 0 3.7 1 4.5 2.5.8-1.5 2.5-2.5 4.5-2.5 3.5 0 6 3.4 4.7 7C19.5 16.3 12 21 12 21Z" />
        </svg>
      );
    case 6:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-teal-500`} fill="none" stroke="currentColor" strokeWidth="2.2">
          <polygon points="12,2.5 20,7 20,17 12,21.5 4,17 4,7" fill="currentColor" fillOpacity="0.2" />
          <circle cx="12" cy="12" r="3" fill="currentColor" />
        </svg>
      );
    case 7:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-yellow-500`} fill="currentColor">
          <polygon points="13.5,2 4.5,13.5 11.5,13.5 10.5,22 19.5,10.5 12.5,10.5" />
        </svg>
      );
    case 8:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-violet-500`} fill="currentColor">
          <path d="M3 18h18l-1.5-9.5-4.5 4L12 5.5 9 12.5l-4.5-4L3 18Z" />
          <rect x="4" y="19.5" width="16" height="2" rx="1" />
        </svg>
      );
    case 9:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-cyan-500`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case 10:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-fuchsia-500`} fill="currentColor">
          <polygon points="12,3 21.5,19.5 2.5,19.5" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-lime-600 dark:text-lime-400`} fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <polygon points="12,5 14.5,12 12,19 9.5,12" fill="currentColor" />
        </svg>
      );
  }
};

function getGridDims(grid: MemoryGrid): { cols: number; rows: number } {
  if (grid === '4x4') return { cols: 4, rows: 4 };
  if (grid === '4x5') return { cols: 4, rows: 5 };
  return { cols: 4, rows: 6 };
}

interface LocalMemoryState {
  cols: number;
  rows: number;
  pairIds: number[];
  matchedBy: (number | null)[];
  flipped: number[];
  resolving: boolean;
  turn: 0 | 1;
  scores: [number, number];
  attempts: number;
  finished: boolean;
  winner: 0 | 1 | 'draw' | null;
  statusText: string;
}

function createLocalMemory(mode: MemoryMode, grid: MemoryGrid): LocalMemoryState {
  const { cols, rows } = getGridDims(grid);
  const pairCount = (cols * rows) / 2;
  return {
    cols,
    rows,
    pairIds: createMemoryPairIds(pairCount),
    matchedBy: Array(cols * rows).fill(null),
    flipped: [],
    resolving: false,
    turn: 0,
    scores: [0, 0],
    attempts: 0,
    finished: false,
    winner: null,
    statusText:
      mode === 'solo'
        ? 'Destapa 2 cartas para encontrar parejas'
        : mode === 'ai'
          ? 'Tu turno · Elige 2 cartas'
          : 'Turno de Jugador 1',
  };
}

export const MemoryGame: React.FC<MemoryGameProps> = ({
  mode,
  gridSize,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [local, setLocal] = useState<LocalMemoryState>(() => createLocalMemory(mode, gridSize));
  const [roundNonce, setRoundNonce] = useState(0);
  const aiMemoryRef = useRef<Map<number, number>>(new Map());
  const timersRef = useRef<number[]>([]);
  const recordedRef = useRef(false);
  const onlineRecordedKeyRef = useRef('');

  const online = useOnlineRoom({
    gameId: 'memory',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  useEffect(() => {
    if (mode === 'online') return;
    clearTimers();
    aiMemoryRef.current.clear();
    recordedRef.current = false;
    setLocal(createLocalMemory(mode, gridSize));
    setRoundNonce((n) => n + 1);
  }, [mode, gridSize, restartNonce, clearTimers]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  const onlineState: MemoryPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'memory'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'online') {
      if (onlineState && onlineState.phase !== 'waiting') {
        const me = online.room?.mySeat ?? 0;
        const opp = me === 0 ? 1 : 0;
        onMetaChange(`Tú ${onlineState.scores[me]} – ${onlineState.scores[opp]} Rival`);
      } else {
        onMetaChange('Parejas Online (2J)');
      }
    } else if (mode === 'solo') {
      onMetaChange(`${local.scores[0]}/${local.pairIds.length / 2} parejas · ${local.attempts} int.`);
    } else {
      onMetaChange(`J1 ${local.scores[0]} – ${local.scores[1]} ${mode === 'ai' ? 'IA' : 'J2'}`);
    }
  }, [mode, onlineState, online.room?.mySeat, local, onMetaChange]);

  // Online stats + SFX
  useEffect(() => {
    if (!onlineState) {
      onlineRecordedKeyRef.current = '';
      return;
    }
    const key = `${online.room?.roomCode}-${onlineState.phase}-${onlineState.movesCount}`;
    if (onlineState.phase === 'finished' && onlineRecordedKeyRef.current !== key) {
      onlineRecordedKeyRef.current = key;
      const mySeat = online.room?.mySeat ?? 0;
      const won = onlineState.winnerSeat === mySeat;
      if (won) soundService.win();
      else if (onlineState.winnerSeat === 'draw') soundService.step();
      else soundService.error();

      const updated = storageService.updateStats((prev) => ({
        ...prev,
        memory: {
          played: prev.memory.played + 1,
          won: prev.memory.won + (won ? 1 : 0),
          bestScore: Math.max(prev.memory.bestScore, onlineState.scores[mySeat] * 10),
        },
      }));
      onStatsChange(updated);
      if (won) storageService.addXoin(20, 'Victoria en Parejas');
      else if (onlineState.winnerSeat === 'draw') storageService.addXoin(5, 'Empate en Parejas');
    } else if (onlineState.phase === 'playing') {
      onlineRecordedKeyRef.current = '';
    }
  }, [onlineState, online.room?.roomCode, online.room?.mySeat, onStatsChange]);

  // Local record stats on finish
  useEffect(() => {
    if (mode === 'online' || !local.finished || recordedRef.current) return;
    recordedRef.current = true;
    const won = mode === 'solo' || local.winner === 0;
    if (won) soundService.win();
    else if (local.winner === 'draw') soundService.step();
    else soundService.error();

    const pairCount = local.pairIds.length / 2;
    const score =
      mode === 'solo'
        ? Math.max(10, pairCount * 20 - Math.max(0, local.attempts - pairCount) * 4)
        : local.scores[0] * 10;

    const updated = storageService.updateStats((prev) => ({
      ...prev,
      memory: {
        played: prev.memory.played + 1,
        won: prev.memory.won + (won ? 1 : 0),
        bestScore: Math.max(prev.memory.bestScore, score),
      },
    }));
    onStatsChange(updated);
    if (mode === 'solo') {
      storageService.addXoin(15, 'Parejas completado');
    } else if (mode === 'ai') {
      if (local.winner === 0) storageService.addXoin(20, 'Victoria en Parejas vs IA');
      else if (local.winner === 'draw') storageService.addXoin(5, 'Empate en Parejas vs IA');
    }
  }, [mode, local, onStatsChange]);

  const flipLocalCard = useCallback(
    (idx: number) => {
      setLocal((prev) => {
        if (prev.finished || prev.resolving) return prev;
        if (prev.matchedBy[idx] !== null || prev.flipped.includes(idx)) return prev;

        aiMemoryRef.current.set(idx, prev.pairIds[idx]);
        const nextFlipped = [...prev.flipped, idx];

        if (nextFlipped.length === 1) {
          soundService.tap();
          return { ...prev, flipped: nextFlipped };
        }

        const [a, b] = nextFlipped;
        const match = prev.pairIds[a] === prev.pairIds[b];
        const attempts = prev.attempts + 1;

        if (match) {
          soundService.step();
          const matchedBy = [...prev.matchedBy];
          matchedBy[a] = prev.turn;
          matchedBy[b] = prev.turn;
          aiMemoryRef.current.delete(a);
          aiMemoryRef.current.delete(b);

          const scores: [number, number] = [prev.scores[0], prev.scores[1]];
          scores[prev.turn] += 1;
          const allDone = matchedBy.every((m) => m !== null);
          let winner: 0 | 1 | 'draw' | null = null;
          let statusText =
            mode === 'solo'
              ? '¡Pareja encontrada!'
              : prev.turn === 0
                ? '¡Pareja! Sigues jugando'
                : mode === 'ai'
                  ? 'La IA encontró pareja y repite'
                  : '¡Pareja para J2! Repite';

          if (allDone) {
            if (mode === 'solo') {
              winner = 0;
              statusText = `¡Tablero completado en ${attempts} intentos!`;
            } else if (scores[0] > scores[1]) {
              winner = 0;
              statusText = `¡Victoria! ${scores[0]} – ${scores[1]}`;
            } else if (scores[1] > scores[0]) {
              winner = 1;
              statusText = `${mode === 'ai' ? 'Gana la IA' : 'Gana J2'} (${scores[1]} – ${scores[0]})`;
            } else {
              winner = 'draw';
              statusText = `Empate a ${scores[0]} parejas`;
            }
          }

          return {
            ...prev,
            matchedBy,
            flipped: [],
            scores,
            attempts,
            finished: allDone,
            winner,
            statusText,
          };
        }

        soundService.tap();
        return {
          ...prev,
          flipped: nextFlipped,
          resolving: true,
          attempts,
          statusText: 'No coinciden...',
        };
      });
    },
    [mode]
  );

  // Resolve mismatch timer
  useEffect(() => {
    if (mode === 'online' || !local.resolving) return;
    const t = window.setTimeout(() => {
      setLocal((prev) => {
        if (!prev.resolving) return prev;
        const nextTurn: 0 | 1 = mode === 'solo' ? 0 : prev.turn === 0 ? 1 : 0;
        return {
          ...prev,
          flipped: [],
          resolving: false,
          turn: nextTurn,
          statusText:
            mode === 'solo'
              ? 'Sigue buscando parejas'
              : nextTurn === 0
                ? mode === 'ai'
                  ? 'Tu turno'
                  : 'Turno de Jugador 1'
                : mode === 'ai'
                  ? 'Turno de la IA...'
                  : 'Turno de Jugador 2',
        };
      });
    }, 760);
    timersRef.current.push(t);
    return () => window.clearTimeout(t);
  }, [mode, local.resolving]);

  // AI turn execution
  useEffect(() => {
    if (mode !== 'ai' || local.finished || local.resolving || local.turn !== 1) return;
    if (local.flipped.length !== 0) return;

    const available: number[] = [];
    for (let i = 0; i < local.pairIds.length; i++) {
      if (local.matchedBy[i] === null) available.push(i);
    }
    if (available.length < 2) return;

    // Look for known pair in AI memory
    const seenByPid = new Map<number, number[]>();
    for (const idx of available) {
      const pid = aiMemoryRef.current.get(idx);
      if (pid !== undefined) {
        const list = seenByPid.get(pid) ?? [];
        list.push(idx);
        seenByPid.set(pid, list);
      }
    }

    let pick1 = available[Math.floor(Math.random() * available.length)];
    let pick2: number | null = null;

    for (const indices of seenByPid.values()) {
      if (indices.length >= 2) {
        pick1 = indices[0];
        pick2 = indices[1];
        break;
      }
    }

    if (pick2 === null) {
      const unknown = available.filter((i) => !aiMemoryRef.current.has(i));
      if (unknown.length > 0) {
        pick1 = unknown[Math.floor(Math.random() * unknown.length)];
      }
      const pid1 = local.pairIds[pick1];
      const knownMatch = available.find(
        (i) => i !== pick1 && aiMemoryRef.current.get(i) === pid1
      );
      if (knownMatch !== undefined) {
        pick2 = knownMatch;
      } else {
        const rest = available.filter((i) => i !== pick1);
        pick2 = rest[Math.floor(Math.random() * rest.length)];
      }
    }

    const t1 = window.setTimeout(() => {
      flipLocalCard(pick1);
      const t2 = window.setTimeout(() => {
        if (pick2 !== null) flipLocalCard(pick2);
      }, 420);
      timersRef.current.push(t2);
    }, 450);
    timersRef.current.push(t1);

    return () => window.clearTimeout(t1);
  }, [mode, local.finished, local.resolving, local.turn, local.flipped.length, local.pairIds, local.matchedBy, flipLocalCard]);

  const turnTimer = useTurnTimer({
    enabled: (mode === 'ai' || mode === 'local') && !local.finished,
    isTurnActive: !local.finished && !local.resolving && (mode === 'local' || local.turn === 0),
    turnKey: `${local.turn}-${local.flipped.length}-${local.attempts}`,
    strikeKey: mode === 'local' ? local.turn : 0,
    durationSec: 50,
    resetKey: `${mode}-${gridSize}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      soundService.step();
      setLocal((prev) => {
        if (prev.finished || prev.resolving) return prev;
        const nextTurn: 0 | 1 = prev.turn === 0 ? 1 : 0;
        return {
          ...prev,
          flipped: [],
          turn: nextTurn,
          statusText:
            nextTurn === 0
              ? mode === 'ai'
                ? 'Tiempo agotado · Tu turno'
                : 'Tiempo agotado · Turno de J1'
              : mode === 'ai'
                ? 'Tiempo agotado · Turno de la IA...'
                : 'Tiempo agotado · Turno de J2',
        };
      });
    },
    onForfeit: () => {
      setLocal((prev) => {
        if (prev.finished) return prev;
        const opp: 0 | 1 = prev.turn === 0 ? 1 : 0;
        return {
          ...prev,
          flipped: [],
          resolving: false,
          finished: true,
          winner: opp,
          statusText:
            opp === 0
              ? '2 turnos sin jugar · ¡Gana Jugador 1!'
              : mode === 'ai'
                ? '2 turnos sin jugar · Gana la IA'
                : '2 turnos sin jugar · ¡Gana Jugador 2!',
        };
      });
    },
  });

  // ---------------- RENDER ONLINE ----------------
  if (mode === 'online') {
    if (!online.room || online.room.playerCount < 2 || !onlineState || onlineState.phase === 'waiting') {
      return (
        <OnlineRoomLobby
          gameId="memory"
          gameName="Parejas de Cartas"
          subtitle="Duelo de memoria 4×5 · Sin registro"
          connState={online.connState}
          room={online.room}
          errorMsg={online.errorMsg}
          onCreateRoom={online.createRoom}
          onJoinRoom={online.joinRoom}
          onLeaveRoom={online.leaveRoom}
          onStartRoom={online.startRoom}
        />
      );
    }

    const mySeat = online.room.mySeat;
    const isMyTurn = onlineState.phase === 'playing' && !onlineState.resolving && onlineState.turnSeat === mySeat;
    const oppSeat = mySeat === 0 ? 1 : 0;

    return (
      <div className="w-full h-full max-w-xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-3 sm:px-6 gap-1.5 sm:gap-2 overflow-hidden">
        <OnlineRoomBar
          gameId="memory"
          gameName="Parejas"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        <div className="shrink-0 grid grid-cols-3 items-center gap-2 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]/85 px-3 py-2 text-xs">
          <div>
            <div className="text-[10px] text-[var(--md-on-surface-variant)]">Tú (J{mySeat + 1})</div>
            <div className="font-mono-tabular text-base font-bold text-[var(--md-on-surface)]">
              {onlineState.scores[mySeat]} par.
            </div>
          </div>
          <div className="text-center text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
            {onlineState.lastEventText}
          </div>
          <div className="text-right">
            <div className="text-[10px] text-[var(--md-on-surface-variant)]">Rival (J{oppSeat + 1})</div>
            <div className="font-mono-tabular text-base font-bold text-[var(--md-on-surface)]">
              {onlineState.scores[oppSeat]} par.
            </div>
          </div>
        </div>

        <div
          className="flex-1 flex items-center justify-center min-h-0 w-full"
          style={{ containerType: 'size' }}
        >
          <div
            className="grid grid-cols-4 gap-1.5 sm:gap-2.5"
            style={{ width: 'min(100cqw, calc(100cqh * 4 / (5 * 1.18)), 380px)' }}
          >
            {onlineState.cards.map((card) => {
              const canClick = isMyTurn && !card.revealed && card.matchedBy === null;
              return (
                <button
                  key={card.index}
                  type="button"
                  disabled={!canClick}
                  aria-label={
                    card.revealed && card.pairId !== null
                      ? SYMBOL_LABELS[card.pairId % 12]
                      : `Carta ${card.index + 1} boca abajo`
                  }
                  onClick={() => {
                    if (!canClick) return;
                    soundService.tap();
                    online.sendAction({ type: 'memory:flip', index: card.index });
                  }}
                  className={`aspect-[3/3.4] rounded-xl border flex items-center justify-center transition-all select-none ${
                    card.matchedBy !== null
                      ? 'border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/30 opacity-85'
                      : card.revealed
                        ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container)] shadow-sm scale-[1.02]'
                        : 'border-[var(--md-tertiary)] dark:border-[var(--md-outline-variant)]/65 bg-[var(--md-tertiary)] dark:bg-[var(--md-surface-container-highest)] hover:opacity-90 active:scale-95'
                  } ${canClick ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {card.revealed && card.pairId !== null ? (
                    <MemorySymbolSvg pairId={card.pairId} className="w-6 h-6 sm:w-8 sm:h-8" />
                  ) : (
                    <div className="w-[68%] h-[72%] rounded-lg border border-dashed border-[var(--md-outline)]/65 border-[var(--md-outline)]/65" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {onlineState.phase === 'finished' && (
          <div className="flex justify-center pb-1">
            <button
              type="button"
              disabled={onlineState.myRematchVoted}
              onClick={() => online.sendAction({ type: 'room:rematch' })}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {onlineState.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/2)`
                : `Jugar revancha (${onlineState.rematchVotes}/2)`}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- RENDER SOLO / AI / LOCAL ----------------
  const canHumanFlip = !local.finished && !local.resolving && (mode !== 'ai' || local.turn === 0);

  return (
    <div className="w-full h-full max-w-xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-3 sm:px-6 gap-1.5 sm:gap-2 overflow-hidden">
      {(mode === 'ai' || mode === 'local') && (
        <TurnTimerBar
          timer={turnTimer}
          label={mode === 'local' ? `Turno J${local.turn + 1}` : 'Tu turno'}
        />
      )}

      {/* HUD */}
      <div className="shrink-0 grid grid-cols-3 items-center gap-2 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]/85 px-3 py-2 text-xs">
        <div>
          <div className="text-[10px] text-[var(--md-on-surface-variant)]">
            {mode === 'solo' ? 'Parejas' : mode === 'ai' ? 'Tú' : 'Jugador 1'}
          </div>
          <div className="font-mono-tabular text-base font-bold text-[var(--md-on-surface)]">
            {local.scores[0]}
            {mode === 'solo' ? ` / ${local.pairIds.length / 2}` : ''}
          </div>
        </div>

        <div className="text-center text-[11px] font-semibold text-[var(--md-on-surface-variant)] leading-snug">
          {local.statusText}
        </div>

        <div className="text-right">
          <div className="text-[10px] text-[var(--md-on-surface-variant)]">
            {mode === 'solo' ? 'Intentos' : mode === 'ai' ? 'IA' : 'Jugador 2'}
          </div>
          <div className="font-mono-tabular text-base font-bold text-[var(--md-on-surface)]">
            {mode === 'solo' ? local.attempts : local.scores[1]}
          </div>
        </div>
      </div>

      {/* Card Grid */}
      <div
        className="flex-1 flex items-center justify-center min-h-0 w-full"
        style={{ containerType: 'size' }}
      >
        <div
          className="grid grid-cols-4 gap-1.5 sm:gap-2.5"
          style={{
            width: `min(100cqw, calc(100cqh * ${local.cols} / (${local.rows} * 1.18)), ${
              local.rows === 6 ? 340 : 390
            }px)`,
          }}
        >
          {local.pairIds.map((pid, idx) => {
            const matched = local.matchedBy[idx] !== null;
            const flipped = matched || local.flipped.includes(idx);
            const canClick = canHumanFlip && !flipped;
            return (
              <button
                key={idx}
                type="button"
                disabled={!canClick}
                aria-label={flipped ? SYMBOL_LABELS[pid % 12] : `Carta ${idx + 1} boca abajo`}
                onClick={() => flipLocalCard(idx)}
                className={`aspect-[3/3.35] rounded-xl border flex items-center justify-center transition-all select-none ${
                  matched
                    ? 'border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/30 opacity-85'
                    : flipped
                      ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container)] shadow-sm scale-[1.02]'
                      : 'border-[var(--md-tertiary)] dark:border-[var(--md-outline-variant)]/65 bg-[var(--md-tertiary)] dark:bg-[var(--md-surface-container-highest)] hover:opacity-90 active:scale-95'
                } ${canClick ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {flipped ? (
                  <MemorySymbolSvg
                    pairId={pid}
                    className={local.rows === 6 ? 'w-5 h-5 sm:w-7 sm:h-7' : 'w-6 h-6 sm:w-8 sm:h-8'}
                  />
                ) : (
                  <div className="w-[68%] h-[72%] rounded-lg border border-dashed border-[var(--md-outline)]/65 border-[var(--md-outline)]/65" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Action */}
      <div className="shrink-0 flex justify-center min-h-[44px] items-center">
        <button
          type="button"
          onClick={() => {
            clearTimers();
            aiMemoryRef.current.clear();
            recordedRef.current = false;
            soundService.tap();
            setLocal(createLocalMemory(mode, gridSize));
            setRoundNonce((n) => n + 1);
          }}
          className={`min-h-[42px] px-5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            local.finished
              ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
              : 'border border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
          }`}
        >
          {local.finished ? 'Jugar de nuevo' : 'Mezclar de nuevo'}
        </button>
      </div>
    </div>
  );
};
