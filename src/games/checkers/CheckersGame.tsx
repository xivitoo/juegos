import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyCheckersMove,
  chooseBestCheckersMove,
  countCheckersPieces,
  createInitialCheckersBoard,
  getLegalCheckersMoves,
} from '../../../server/classicBoardLogic';
import type { CheckersPieceDTO, CheckersPublicState } from '../../../server/extraTypes';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type CheckersMode = 'ai-easy' | 'ai-hard' | 'local' | 'online';

interface CheckersGameProps {
  mode: CheckersMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalCheckersState {
  board: (CheckersPieceDTO | null)[][];
  turn: 'w' | 'b';
  chainFrom: [number, number] | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  winner: 'w' | 'b' | 'draw' | null;
  statusText: string;
}

function createLocalCheckers(): LocalCheckersState {
  return {
    board: createInitialCheckersBoard(),
    turn: 'w',
    chainFrom: null,
    lastMove: null,
    winner: null,
    statusText: 'Mueven Blancas',
  };
}

const CrownSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M4 17h16l-1.3-8.5-4.2 3.5L12 5.5 9.5 12 5.3 8.5 4 17Z" />
  </svg>
);

export const CheckersGame: React.FC<CheckersGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [local, setLocal] = useState<LocalCheckersState>(createLocalCheckers);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [roundNonce, setRoundNonce] = useState(0);
  const recordedRef = useRef(false);
  const onlineRecordedKeyRef = useRef('');

  const online = useOnlineRoom({
    gameId: 'checkers',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  useEffect(() => {
    if (mode === 'online') return;
    recordedRef.current = false;
    setSelected(null);
    setLocal(createLocalCheckers());
    setRoundNonce((n) => n + 1);
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  const onlineState: CheckersPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'checkers'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'online') {
      if (onlineState && onlineState.phase !== 'waiting') {
        onMetaChange(`Blancas ${onlineState.counts[0]} – ${onlineState.counts[1]} Negras`);
      } else {
        onMetaChange('Damas Online (2J)');
      }
    } else {
      const [w, b] = countCheckersPieces(local.board);
      onMetaChange(`Blancas ${w} – ${b} Negras`);
    }
  }, [mode, onlineState, local.board, onMetaChange]);

  // Online stats + sound
  useEffect(() => {
    if (!onlineState) {
      onlineRecordedKeyRef.current = '';
      return;
    }
    const key = `${online.room?.roomCode}-${onlineState.phase}-${onlineState.counts.join('-')}-${onlineState.winnerSeat}`;
    if (onlineState.phase === 'finished' && onlineRecordedKeyRef.current !== key) {
      onlineRecordedKeyRef.current = key;
      const mySeat = online.room?.mySeat ?? 0;
      const won = onlineState.winnerSeat === mySeat;
      const draw = onlineState.winnerSeat === 'draw';
      if (won) soundService.win();
      else if (draw) soundService.step();
      else soundService.error();

      const updated = storageService.updateStats((prev) => ({
        ...prev,
        checkers: {
          won: prev.checkers.won + (won ? 1 : 0),
          drawn: prev.checkers.drawn + (draw ? 1 : 0),
          lost: prev.checkers.lost + (!won && !draw ? 1 : 0),
        },
      }));
      onStatsChange(updated);
      if (won) storageService.addXoin(20, 'Victoria en Damas');
      else if (draw) storageService.addXoin(5, 'Empate en Damas');
    } else if (onlineState.phase === 'playing') {
      onlineRecordedKeyRef.current = '';
    }
  }, [onlineState, online.room?.roomCode, online.room?.mySeat, onStatsChange]);

  // Local stats on finish
  useEffect(() => {
    if (mode === 'online' || !local.winner || recordedRef.current) return;
    recordedRef.current = true;
    const isAI = mode === 'ai-easy' || mode === 'ai-hard';
    if (local.winner === 'w') soundService.win();
    else if (local.winner === 'draw') soundService.step();
    else soundService.error();

    if (isAI) {
      const updated = storageService.updateStats((prev) => ({
        ...prev,
        checkers: {
          won: prev.checkers.won + (local.winner === 'w' ? 1 : 0),
          drawn: prev.checkers.drawn + (local.winner === 'draw' ? 1 : 0),
          lost: prev.checkers.lost + (local.winner === 'b' ? 1 : 0),
        },
      }));
      onStatsChange(updated);
      if (local.winner === 'w') storageService.addXoin(20, 'Victoria en Damas');
      else if (local.winner === 'draw') storageService.addXoin(5, 'Empate en Damas');
    }
  }, [mode, local.winner, onStatsChange]);

  const executeLocalMove = useCallback(
    (fromR: number, fromC: number, toR: number, toC: number) => {
      setLocal((prev) => {
        if (prev.winner) return prev;
        const legal = getLegalCheckersMoves(prev.board, prev.turn, prev.chainFrom);
        const move = legal.find(
          (m) =>
            m.from[0] === fromR && m.from[1] === fromC && m.to[0] === toR && m.to[1] === toC
        );
        if (!move) return prev;

        const res = applyCheckersMove(prev.board, move);
        soundService.step();

        if (res.canContinueChain) {
          setSelected([...move.to]);
          return {
            ...prev,
            board: res.board,
            chainFrom: [...move.to],
            lastMove: { from: [...move.from], to: [...move.to] },
            statusText: 'Captura múltiple · Continúa saltando',
          };
        }

        setSelected(null);
        const nextTurn: 'w' | 'b' = prev.turn === 'w' ? 'b' : 'w';
        const nextLegal = getLegalCheckersMoves(res.board, nextTurn, null);
        if (nextLegal.length === 0) {
          return {
            ...prev,
            board: res.board,
            chainFrom: null,
            lastMove: { from: [...move.from], to: [...move.to] },
            winner: prev.turn,
            statusText:
              prev.turn === 'w'
                ? '¡Victoria de Blancas!'
                : mode === 'local'
                  ? '¡Victoria de Negras!'
                  : 'Gana la IA (Negras)',
          };
        }

        return {
          ...prev,
          board: res.board,
          turn: nextTurn,
          chainFrom: null,
          lastMove: { from: [...move.from], to: [...move.to] },
          statusText:
            nextTurn === 'w'
              ? 'Mueven Blancas'
              : mode === 'local'
                ? 'Mueven Negras'
                : 'IA pensando...',
        };
      });
    },
    [mode]
  );

  // AI turn effect
  useEffect(() => {
    if ((mode !== 'ai-easy' && mode !== 'ai-hard') || local.winner || local.turn !== 'b') return;
    const t = window.setTimeout(() => {
      const move = chooseBestCheckersMove(
        local.board,
        'b',
        local.chainFrom,
        mode === 'ai-hard'
      );
      if (move) {
        executeLocalMove(move.from[0], move.from[1], move.to[0], move.to[1]);
      }
    }, 340);
    return () => window.clearTimeout(t);
  }, [mode, local.board, local.turn, local.chainFrom, local.winner, executeLocalMove]);

  // Active board & legal moves calculation (supports both online & local)
  const isOnlineActive =
    mode === 'online' &&
    Boolean(online.room && online.room.playerCount >= 2 && onlineState && onlineState.phase !== 'waiting');

  const activeBoard = isOnlineActive ? onlineState!.board : local.board;
  const myOnlineColor: 'w' | 'b' = (online.room?.mySeat ?? 0) === 0 ? 'w' : 'b';
  const activeColor: 'w' | 'b' = isOnlineActive
    ? onlineState!.turnSeat === 0
      ? 'w'
      : 'b'
    : local.turn;
  const activeChain = isOnlineActive ? onlineState!.chainFrom : local.chainFrom;
  const activeLastMove = isOnlineActive ? onlineState!.lastMove : local.lastMove;
  const isFinished = isOnlineActive ? onlineState!.phase === 'finished' : Boolean(local.winner);
  const canInteract = isOnlineActive
    ? onlineState!.phase === 'playing' && onlineState!.turnSeat === (online.room?.mySeat ?? 0)
    : !local.winner && (mode === 'local' || local.turn === 'w');

  const legalMoves = useMemo(() => {
    if (!canInteract || isFinished) return [];
    return getLegalCheckersMoves(activeBoard, activeColor, activeChain);
  }, [canInteract, isFinished, activeBoard, activeColor, activeChain]);

  // Auto-select chained piece during multi-jump
  useEffect(() => {
    if (activeChain && canInteract) {
      setSelected(activeChain);
    }
  }, [activeChain, canInteract]);

  const legalTargetsForSelected = useMemo(() => {
    if (!selected) return [];
    return legalMoves.filter((m) => m.from[0] === selected[0] && m.from[1] === selected[1]);
  }, [selected, legalMoves]);

  const movableOriginsSet = useMemo(() => {
    const s = new Set<string>();
    for (const m of legalMoves) s.add(`${m.from[0]},${m.from[1]}`);
    return s;
  }, [legalMoves]);

  const localTurnKey = `${local.turn}-${local.chainFrom ? local.chainFrom.join(',') : 'n'}-${
    local.lastMove ? `${local.lastMove.from.join(',')}-${local.lastMove.to.join(',')}` : 'start'
  }`;

  const turnTimer = useTurnTimer({
    enabled: mode !== 'online' && !local.winner,
    isTurnActive: !local.winner && (mode === 'local' || local.turn === 'w'),
    turnKey: localTurnKey,
    strikeKey: mode === 'local' ? local.turn : 'w',
    durationSec: 80,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      setSelected(null);
      setLocal((prev) => {
        if (prev.winner) return prev;
        soundService.step();
        const nextTurn: 'w' | 'b' = prev.turn === 'w' ? 'b' : 'w';
        const nextLegal = getLegalCheckersMoves(prev.board, nextTurn, null);
        if (nextLegal.length === 0) {
          return {
            ...prev,
            chainFrom: null,
            winner: prev.turn,
            statusText: prev.turn === 'w' ? '¡Victoria de Blancas!' : '¡Victoria de Negras!',
          };
        }
        return {
          ...prev,
          turn: nextTurn,
          chainFrom: null,
          statusText:
            nextTurn === 'w'
              ? 'Tiempo agotado · Mueven Blancas'
              : mode === 'local'
                ? 'Tiempo agotado · Mueven Negras'
                : 'Tiempo agotado · Turno de la IA',
        };
      });
    },
    onForfeit: () => {
      setSelected(null);
      setLocal((prev) => {
        if (prev.winner) return prev;
        const opp: 'w' | 'b' = prev.turn === 'w' ? 'b' : 'w';
        return {
          ...prev,
          chainFrom: null,
          winner: opp,
          statusText:
            opp === 'w'
              ? '2 turnos sin jugar · Ganan Blancas'
              : mode === 'local'
                ? '2 turnos sin jugar · Ganan Negras'
                : '2 turnos sin jugar · Gana la IA',
        };
      });
    },
  });

  if (mode === 'online' && (!online.room || online.room.playerCount < 2 || !onlineState || onlineState.phase === 'waiting')) {
    return (
      <OnlineRoomLobby
        gameId="checkers"
        gameName="Damas"
        subtitle="Tablero 8×8 con capturas obligatorias · Sin registro"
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

  const flipBoard = isOnlineActive && myOnlineColor === 'b';
  const rowIndices = flipBoard ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colIndices = flipBoard ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const counts = isOnlineActive ? onlineState!.counts : countCheckersPieces(local.board);

  const handleCellClick = (r: number, c: number) => {
    if (!canInteract) return;

    const targetMove = legalTargetsForSelected.find((m) => m.to[0] === r && m.to[1] === c);
    if (targetMove) {
      setSelected(null);
      if (isOnlineActive) {
        soundService.step();
        online.sendAction({
          type: 'checkers:move',
          fromR: targetMove.from[0],
          fromC: targetMove.from[1],
          toR: targetMove.to[0],
          toC: targetMove.to[1],
        });
      } else {
        executeLocalMove(targetMove.from[0], targetMove.from[1], targetMove.to[0], targetMove.to[1]);
      }
      return;
    }

    const piece = activeBoard[r][c];
    if (piece && piece.color === activeColor && movableOriginsSet.has(`${r},${c}`)) {
      soundService.tap();
      setSelected([r, c]);
    } else if (!activeChain) {
      setSelected(null);
    }
  };

  return (
    <div className="w-full h-full max-w-xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-3 sm:px-6 gap-1.5 sm:gap-2 overflow-hidden">
      {isOnlineActive && online.room && (
        <OnlineRoomBar
          gameId="checkers"
          gameName="Damas"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />
      )}

      {mode !== 'online' && (
        <TurnTimerBar
          timer={turnTimer}
          label={
            mode === 'local'
              ? local.turn === 'w'
                ? 'Turno Blancas'
                : 'Turno Negras'
              : 'Tu turno (Blancas)'
          }
        />
      )}

      {/* HUD */}
      <div className="shrink-0 grid grid-cols-3 items-center gap-2 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]/85 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-full bg-stone-100 border-2 border-[var(--md-tertiary)] shrink-0" />
          <div>
            <div className="text-[10px] text-[var(--md-on-surface-variant)]">
              {isOnlineActive && online.room?.mySeat === 0 ? 'Tú (Blancas)' : 'Blancas'}
            </div>
            <div className="font-mono-tabular font-bold text-sm text-[var(--md-on-surface)]">
              {counts[0]} fichas
            </div>
          </div>
        </div>

        <div className="text-center text-[11px] font-semibold text-[var(--md-on-surface-variant)] leading-tight">
          {isOnlineActive ? onlineState!.lastEventText : local.statusText}
        </div>

        <div className="flex items-center justify-end gap-2 text-right">
          <div>
            <div className="text-[10px] text-[var(--md-on-surface-variant)]">
              {isOnlineActive && online.room?.mySeat === 1 ? 'Tú (Negras)' : mode === 'local' ? 'Negras' : isOnlineActive ? 'Negras' : 'IA (Negras)'}
            </div>
            <div className="font-mono-tabular font-bold text-sm text-[var(--md-on-surface)]">
              {counts[1]} fichas
            </div>
          </div>
          <span className="w-3.5 h-3.5 rounded-full bg-[var(--md-tertiary)] border border-[var(--md-outline)]/65 shrink-0" />
        </div>
      </div>

      {/* 8x8 Board */}
      <div className="flex-1 flex items-center justify-center min-h-0 w-full" style={{ containerType: 'size' }}>
        <div
          className="aspect-square rounded-2xl border-2 border-[var(--md-tertiary)] border-[var(--md-outline-variant)]/65 overflow-hidden shadow-md grid grid-cols-8 grid-rows-8"
          style={{ width: 'min(100cqw, 100cqh, 460px)' }}
        >
          {rowIndices.map((r) =>
            colIndices.map((c) => {
              const isDarkSq = (r + c) % 2 === 1;
              const piece = activeBoard[r][c];
              const isSelected = selected?.[0] === r && selected?.[1] === c;
              const isTarget = legalTargetsForSelected.some((m) => m.to[0] === r && m.to[1] === c);
              const isMovable = canInteract && movableOriginsSet.has(`${r},${c}`);
              const isLastSq =
                (activeLastMove?.from[0] === r && activeLastMove?.from[1] === c) ||
                (activeLastMove?.to[0] === r && activeLastMove?.to[1] === c);

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  disabled={!isDarkSq || (!isTarget && !isMovable)}
                  onClick={() => handleCellClick(r, c)}
                  aria-label={`Fila ${8 - r} columna ${String.fromCharCode(97 + c)}`}
                  className={`relative flex items-center justify-center transition-colors ${
                    isDarkSq
                      ? isSelected
                        ? 'bg-amber-700/80 dark:bg-amber-800/70'
                        : isLastSq
                          ? 'bg-amber-900/55 dark:bg-amber-900/45'
                          : 'bg-stone-600 bg-[var(--md-surface-container)]'
                      : 'bg-stone-200 bg-[var(--md-surface-container-highest)]/80'
                  } ${isTarget || isMovable ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {isTarget && (
                    <span className="absolute w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-emerald-400/85 ring-2 ring-white/80 z-10 pointer-events-none" />
                  )}

                  {piece && (
                    <span
                      className={`w-[76%] h-[76%] rounded-full flex items-center justify-center shadow-md border-2 transition-transform ${
                        piece.color === 'w'
                          ? 'bg-stone-100 border-stone-400 text-amber-700'
                          : 'bg-[var(--md-tertiary)] border-[var(--md-outline)]/65 text-amber-400'
                      } ${isSelected ? 'scale-110 ring-2 ring-amber-400' : ''} ${
                        isMovable && !isSelected ? 'ring-1 ring-white/50' : ''
                      }`}
                    >
                      {piece.king && <CrownSvg className="w-[54%] h-[54%]" />}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Footer action */}
      <div className="shrink-0 flex justify-center min-h-[44px] items-center">
        {isOnlineActive ? (
          onlineState!.phase === 'finished' ? (
            <button
              type="button"
              disabled={onlineState!.myRematchVoted}
              onClick={() => online.sendAction({ type: 'room:rematch' })}
              className="min-h-[42px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {onlineState!.myRematchVoted
                ? `Esperando revancha (${onlineState!.rematchVotes}/2)`
                : `Jugar revancha (${onlineState!.rematchVotes}/2)`}
            </button>
          ) : (
            <div className="text-[11px] text-[var(--md-on-surface-variant)]">
              {legalMoves.some((m) => m.captured !== null)
                ? 'Captura obligatoria disponible'
                : canInteract
                  ? 'Elige una ficha para mover'
                  : 'Esperando jugada del rival...'}
            </div>
          )
        ) : (
          <button
            type="button"
            onClick={() => {
              recordedRef.current = false;
              setSelected(null);
              soundService.tap();
              setLocal(createLocalCheckers());
              setRoundNonce((n) => n + 1);
            }}
            className={`min-h-[42px] px-5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              local.winner
                ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
                : 'border border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
            }`}
          >
            {local.winner ? 'Nueva partida' : 'Reiniciar tablero'}
          </button>
        )}
      </div>
    </div>
  );
};
