import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ChessCoreState,
  type ChessMove,
  applyChessMove,
  chooseBestChessMove,
  createInitialChessState,
  getLegalChessMoves,
  isKingInCheck,
} from '../../../server/classicBoardLogic';
import type {
  ChessColor,
  ChessPieceDTO,
  ChessPieceType,
  ChessPublicState,
} from '../../../server/extraTypes';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type ChessMode = 'ai-easy' | 'ai-hard' | 'local' | 'online';

interface ChessGameProps {
  mode: ChessMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const PIECE_VALUES: Record<ChessPieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PROMO_LABELS: Record<'q' | 'r' | 'b' | 'n', string> = {
  q: 'Dama',
  r: 'Torre',
  b: 'Alfil',
  n: 'Caballo',
};

const ChessPieceSvg: React.FC<{ piece: ChessPieceDTO; className?: string }> = ({
  piece,
  className = 'w-[80%] h-[80%]',
}) => {
  const isWhite = piece.color === 'w';
  const fill = isWhite ? '#ffffff' : '#171717';
  const stroke = isWhite ? '#171717' : '#f5f5f5';
  const detailStroke = isWhite ? '#171717' : '#d4d4d4';

  switch (piece.type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M22.5 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-2.5 9.5c-2.5 1.5-3.5 4.2-2.2 6.8h9.4c1.3-2.6.3-5.3-2.2-6.8H20Zm-4.5 8.5-2 7.5h18l-2-7.5h-14Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <rect x="11.5" y="34.5" width="22" height="3.5" rx="1.2" fill={fill} stroke={stroke} strokeWidth="1.9" />
        </svg>
      );
    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M12 10h4v3h3.5v-3h6v3H29v-3h4v7l-3 2.5V31l3 3.5H12L15 31V19.5L12 17v-7Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <rect x="10.5" y="34.5" width="24" height="3.5" rx="1.2" fill={fill} stroke={stroke} strokeWidth="1.9" />
          <line x1="15" y1="19.5" x2="30" y2="19.5" stroke={detailStroke} strokeWidth="1.5" />
        </svg>
      );
    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M22 10c4 0 9 3 10.5 9.5 1 4.5-.2 10-1.5 14.5H13.5c.8-4.2 3-7 5.5-9.5-2.8.8-5.5.3-6.5-1.5 1.2-2.5 3.6-4.5 5.2-5.8-.7-1.6-1.2-3.5-.8-5.2 1.8.8 3.2 1.5 5.1-2Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="17.5" r="1.3" fill={detailStroke} />
          <rect x="11.5" y="34" width="22" height="3.8" rx="1.2" fill={fill} stroke={stroke} strokeWidth="1.9" />
        </svg>
      );
    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="22.5" cy="8" r="2.6" fill={fill} stroke={stroke} strokeWidth="1.8" />
          <path
            d="M22.5 11.2c-4.5 3-7.5 8-5.5 13.8h11c2-5.8-1-10.8-5.5-13.8Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M19.5 18.5 25.5 24.5M25.5 18.5 19.5 24.5" stroke={detailStroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M15.5 27.5h14l2 6.5h-18l2-6.5Z" fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
          <rect x="11.5" y="34.5" width="22" height="3.5" rx="1.2" fill={fill} stroke={stroke} strokeWidth="1.9" />
        </svg>
      );
    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="9" cy="13.5" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="15.5" cy="10" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="22.5" cy="8.5" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="29.5" cy="10" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="36" cy="13.5" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <path
            d="M10 16 14 31.5h17L35 16l-6.5 6.5L22.5 12l-6 10.5L10 16Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <rect x="11.5" y="32.5" width="22" height="4.8" rx="1.4" fill={fill} stroke={stroke} strokeWidth="1.9" />
        </svg>
      );
    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path d="M22.5 6v7.5M19 9.5h7" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M22.5 15.5c-2-2.2-6.5-2.5-8.5 1-2 3.8 0 9.5 3.5 13h10c3.5-3.5 5.5-9.2 3.5-13-2-3.5-6.5-3.2-8.5-1Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <line x1="22.5" y1="15.5" x2="22.5" y2="29.5" stroke={detailStroke} strokeWidth="1.6" />
          <rect x="12" y="31" width="21" height="5.5" rx="1.4" fill={fill} stroke={stroke} strokeWidth="2" />
        </svg>
      );
  }
};

interface LocalChessState {
  core: ChessCoreState;
  lastMove: { from: [number, number]; to: [number, number]; notation: string } | null;
  inCheck: boolean;
  winner: ChessColor | 'draw' | null;
  statusText: string;
}

function createLocalChess(): LocalChessState {
  return {
    core: createInitialChessState(),
    lastMove: null,
    inCheck: false,
    winner: null,
    statusText: 'Mueven Blancas',
  };
}

export const ChessGame: React.FC<ChessGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [local, setLocal] = useState<LocalChessState>(createLocalChess);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [pendingPromoMove, setPendingPromoMove] = useState<{ from: [number, number]; to: [number, number] } | null>(null);
  const [flipLocalBoard, setFlipLocalBoard] = useState(false);
  const [roundNonce, setRoundNonce] = useState(0);

  const recordedRef = useRef(false);
  const onlineRecordedKeyRef = useRef('');

  const online = useOnlineRoom({
    gameId: 'chess',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  useEffect(() => {
    if (mode === 'online') return;
    recordedRef.current = false;
    setSelected(null);
    setPendingPromoMove(null);
    setLocal(createLocalChess());
    setRoundNonce((n) => n + 1);
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  const onlineState: ChessPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'chess'
      ? online.room.snapshot.state
      : null;

  const isOnlineActive =
    mode === 'online' &&
    Boolean(online.room && online.room.playerCount >= 2 && onlineState && onlineState.phase !== 'waiting');

  useEffect(() => {
    if (mode === 'online') {
      if (onlineState && onlineState.phase !== 'waiting') {
        onMetaChange(
          `Jugada ${Math.ceil(onlineState.moveCount / 2)} · ${
            onlineState.turnSeat === 0 ? 'Blancas' : 'Negras'
          }`
        );
      } else {
        onMetaChange('Ajedrez Online (2J)');
      }
    } else {
      onMetaChange(
        `Jugada ${Math.ceil(local.core.moveCount / 2)} · ${
          local.core.turn === 'w' ? 'Blancas' : 'Negras'
        }`
      );
    }
  }, [mode, onlineState, local.core.moveCount, local.core.turn, onMetaChange]);

  // Online stats + SFX
  useEffect(() => {
    if (!onlineState) {
      onlineRecordedKeyRef.current = '';
      return;
    }
    const key = `${online.room?.roomCode}-${onlineState.phase}-${onlineState.moveCount}-${onlineState.winnerSeat}`;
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
        chess: {
          won: prev.chess.won + (won ? 1 : 0),
          drawn: prev.chess.drawn + (draw ? 1 : 0),
          lost: prev.chess.lost + (!won && !draw ? 1 : 0),
        },
      }));
      onStatsChange(updated);
      if (won) storageService.addXoin(30, 'Victoria en Ajedrez');
      else if (draw) storageService.addXoin(10, 'Tablas en Ajedrez');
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
        chess: {
          won: prev.chess.won + (local.winner === 'w' ? 1 : 0),
          drawn: prev.chess.drawn + (local.winner === 'draw' ? 1 : 0),
          lost: prev.chess.lost + (local.winner === 'b' ? 1 : 0),
        },
      }));
      onStatsChange(updated);
      if (local.winner === 'w') storageService.addXoin(30, 'Victoria en Ajedrez');
      else if (local.winner === 'draw') storageService.addXoin(10, 'Tablas en Ajedrez');
    }
  }, [mode, local.winner, onStatsChange]);

  const executeLocalMove = useCallback(
    (move: ChessMove) => {
      setLocal((prev) => {
        if (prev.winner) return prev;
        const res = applyChessMove(prev.core, move);
        soundService.step();

        if (res.isCheckmate) {
          return {
            core: res.nextState,
            lastMove: { from: [...move.from], to: [...move.to], notation: res.notation },
            inCheck: true,
            winner: prev.core.turn,
            statusText:
              prev.core.turn === 'w'
                ? `¡Jaque mate (${res.notation})! Ganan Blancas`
                : mode === 'local'
                  ? `¡Jaque mate (${res.notation})! Ganan Negras`
                  : `Jaque mate (${res.notation}) · Gana la IA`,
          };
        }
        if (res.isDraw) {
          return {
            core: res.nextState,
            lastMove: { from: [...move.from], to: [...move.to], notation: res.notation },
            inCheck: false,
            winner: 'draw',
            statusText: `${res.drawReason ?? 'Tablas'} (${res.notation})`,
          };
        }

        const nextName =
          res.nextState.turn === 'w'
            ? 'Blancas'
            : mode === 'local'
              ? 'Negras'
              : 'IA (Negras)';
        return {
          core: res.nextState,
          lastMove: { from: [...move.from], to: [...move.to], notation: res.notation },
          inCheck: res.isCheck,
          winner: null,
          statusText: `${res.notation}${res.isCheck ? ' · ¡Jaque!' : ''} · Turno de ${nextName}`,
        };
      });
    },
    [mode]
  );

  // AI move trigger
  useEffect(() => {
    if ((mode !== 'ai-easy' && mode !== 'ai-hard') || local.winner || local.core.turn !== 'b') return;
    const t = window.setTimeout(() => {
      const move = chooseBestChessMove(local.core, mode === 'ai-hard');
      if (move) executeLocalMove(move);
    }, 320);
    return () => window.clearTimeout(t);
  }, [mode, local.core, local.winner, executeLocalMove]);

  const activeCore: ChessCoreState = useMemo(() => {
    if (isOnlineActive && onlineState) {
      return {
        board: onlineState.board,
        turn: onlineState.turnSeat === 0 ? 'w' : 'b',
        castling: onlineState.castling,
        enPassant: onlineState.enPassant,
        halfMoveClock: onlineState.halfMoveClock,
        moveCount: onlineState.moveCount,
        capturedByWhite: onlineState.capturedByWhite,
        capturedByBlack: onlineState.capturedByBlack,
      };
    }
    return local.core;
  }, [isOnlineActive, onlineState, local.core]);

  const activeTurnSeat = isOnlineActive
    ? onlineState!.turnSeat
    : local.core.turn === 'w'
      ? 0
      : 1;
  const activeLastMove = isOnlineActive ? onlineState!.lastMove : local.lastMove;
  const activeInCheck = isOnlineActive ? onlineState!.inCheck : local.inCheck;
  const isFinished = isOnlineActive ? onlineState!.phase === 'finished' : Boolean(local.winner);

  const canInteract = isOnlineActive
    ? onlineState!.phase === 'playing' && onlineState!.turnSeat === (online.room?.mySeat ?? 0)
    : !local.winner && (mode === 'local' || local.core.turn === 'w');

  const legalMoves = useMemo(() => {
    if (!canInteract || isFinished) return [];
    return getLegalChessMoves(activeCore);
  }, [canInteract, isFinished, activeCore]);

  const legalMovesFromSelected = useMemo(() => {
    if (!selected) return [];
    return legalMoves.filter((m) => m.from[0] === selected[0] && m.from[1] === selected[1]);
  }, [selected, legalMoves]);

  const turnTimer = useTurnTimer({
    enabled: mode !== 'online' && !local.winner,
    isTurnActive: !local.winner && (mode === 'local' || local.core.turn === 'w'),
    turnKey: `${local.core.turn}-${local.core.moveCount}`,
    strikeKey: mode === 'local' ? local.core.turn : 'w',
    durationSec: 120,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      setSelected(null);
      setPendingPromoMove(null);
      soundService.step();
      setLocal((prev) => {
        if (prev.winner) return prev;
        if (prev.inCheck || isKingInCheck(prev.core.board, prev.core.turn)) {
          const legal = getLegalChessMoves(prev.core);
          if (legal.length > 0) {
            const move = legal[0];
            const res = applyChessMove(prev.core, move);
            if (res.isCheckmate) {
              return {
                core: res.nextState,
                lastMove: { from: [...move.from], to: [...move.to], notation: res.notation },
                inCheck: true,
                winner: prev.core.turn,
                statusText: `¡Jaque mate (${res.notation})!`,
              };
            }
            if (res.isDraw) {
              return {
                core: res.nextState,
                lastMove: { from: [...move.from], to: [...move.to], notation: res.notation },
                inCheck: false,
                winner: 'draw',
                statusText: `${res.drawReason ?? 'Tablas'} (${res.notation})`,
              };
            }
            return {
              core: res.nextState,
              lastMove: { from: [...move.from], to: [...move.to], notation: res.notation },
              inCheck: res.isCheck,
              winner: null,
              statusText: `Tiempo agotado · ${res.notation}`,
            };
          }
        }
        const nextTurn: ChessColor = prev.core.turn === 'w' ? 'b' : 'w';
        return {
          ...prev,
          core: {
            ...prev.core,
            turn: nextTurn,
            enPassant: null,
            moveCount: prev.core.moveCount + 1,
          },
          inCheck: false,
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
      setPendingPromoMove(null);
      setLocal((prev) => {
        if (prev.winner) return prev;
        const opp: ChessColor = prev.core.turn === 'w' ? 'b' : 'w';
        return {
          ...prev,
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
        gameId="chess"
        gameName="Ajedrez"
        subtitle="Partida clásica 8×8 · Sin registro"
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

  const shouldFlip = isOnlineActive
    ? online.room?.mySeat === 1
    : mode === 'local' && flipLocalBoard;

  const rowIndices = shouldFlip ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colIndices = shouldFlip ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const dispatchMove = (move: ChessMove) => {
    setSelected(null);
    setPendingPromoMove(null);
    if (isOnlineActive) {
      soundService.step();
      online.sendAction({
        type: 'chess:move',
        fromR: move.from[0],
        fromC: move.from[1],
        toR: move.to[0],
        toC: move.to[1],
        promotion: move.promotion,
      });
    } else {
      executeLocalMove(move);
    }
  };

  const handleSquareClick = (r: number, c: number) => {
    if (!canInteract || pendingPromoMove) return;

    const matching = legalMovesFromSelected.filter((m) => m.to[0] === r && m.to[1] === c);
    if (matching.length > 0) {
      if (matching.some((m) => m.promotion)) {
        soundService.tap();
        setPendingPromoMove({ from: matching[0].from, to: matching[0].to });
        return;
      }
      dispatchMove(matching[0]);
      return;
    }

    const piece = activeCore.board[r][c];
    if (piece && piece.color === activeCore.turn) {
      soundService.tap();
      setSelected([r, c]);
    } else {
      setSelected(null);
    }
  };

  const wPoints = activeCore.capturedByWhite.reduce((acc, t) => acc + PIECE_VALUES[t], 0);
  const bPoints = activeCore.capturedByBlack.reduce((acc, t) => acc + PIECE_VALUES[t], 0);
  const diff = wPoints - bPoints;

  const isInCheckKingSquare = (r: number, c: number): boolean => {
    if (!activeInCheck) return false;
    const p = activeCore.board[r][c];
    return Boolean(p && p.type === 'k' && p.color === activeCore.turn);
  };

  return (
    <div className="w-full h-full max-w-xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2.5 sm:px-6 gap-1.5 sm:gap-2 overflow-hidden relative">
      {isOnlineActive && online.room && (
        <OnlineRoomBar
          gameId="chess"
          gameName="Ajedrez"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />
      )}

      {mode !== 'online' && (
        <TurnTimerBar
          timer={turnTimer}
          label={
            mode === 'local'
              ? local.core.turn === 'w'
                ? 'Turno Blancas'
                : 'Turno Negras'
              : 'Tu turno (Blancas)'
          }
        />
      )}

      {/* Compact Top & Status HUD */}
      <div className="shrink-0 flex items-center justify-between gap-2 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/85 dark:bg-[#171717]/85 px-3 py-1.5 text-xs">
        <div className="min-w-0">
          <div className="font-bold text-neutral-950 dark:text-white truncate">
            {isOnlineActive
              ? onlineState!.lastEventText
              : local.statusText}
          </div>
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
            <span>
              Turno: {activeTurnSeat === 0 ? 'Blancas' : 'Negras'}
              {diff !== 0 ? ` · Ventaja ${diff > 0 ? `Blancas +${diff}` : `Negras +${Math.abs(diff)}`}` : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {mode === 'local' && !isFinished && (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setFlipLocalBoard((f) => !f);
              }}
              className="h-8 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              Girar
            </button>
          )}
          {isOnlineActive && !isFinished && (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'chess:resign' });
              }}
              className="h-8 px-2.5 rounded-lg border border-rose-300 dark:border-rose-800 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              Rendirse
            </button>
          )}
        </div>
      </div>

      {/* Captured strip */}
      <div className="shrink-0 flex items-center justify-between px-1 min-h-[20px]">
        <div className="flex items-center gap-0.5 flex-wrap">
          {activeCore.capturedByWhite.slice(-10).map((t, i) => (
            <span key={i} className="w-4 h-4 inline-flex items-center justify-center">
              <ChessPieceSvg piece={{ color: 'b', type: t }} className="w-4 h-4" />
            </span>
          ))}
        </div>
        <div className="flex items-center gap-0.5 flex-wrap justify-end">
          {activeCore.capturedByBlack.slice(-10).map((t, i) => (
            <span key={i} className="w-4 h-4 inline-flex items-center justify-center">
              <ChessPieceSvg piece={{ color: 'w', type: t }} className="w-4 h-4" />
            </span>
          ))}
        </div>
      </div>

      {/* 8x8 Chessboard */}
      <div className="flex-1 flex items-center justify-center min-h-0 w-full" style={{ containerType: 'size' }}>
        <div
          className="relative aspect-square rounded-xl border-2 border-neutral-800 dark:border-neutral-600 overflow-hidden shadow-md grid grid-cols-8 grid-rows-8 select-none"
          style={{ width: 'min(100cqw, 100cqh, 460px)' }}
        >
          {rowIndices.map((r, visR) =>
            colIndices.map((c, visC) => {
              const light = (r + c) % 2 === 0;
              const piece = activeCore.board[r][c];
              const isSel = selected?.[0] === r && selected?.[1] === c;
              const isTarget = legalMovesFromSelected.some((m) => m.to[0] === r && m.to[1] === c);
              const isLast =
                (activeLastMove?.from[0] === r && activeLastMove?.from[1] === c) ||
                (activeLastMove?.to[0] === r && activeLastMove?.to[1] === c);
              const kingCheck = isInCheckKingSquare(r, c);
              const hasCapture = isTarget && (Boolean(piece) || (activeCore.enPassant?.[0] === r && activeCore.enPassant?.[1] === c && activeCore.board[selected![0]][selected![1]]?.type === 'p'));

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  aria-label={`${String.fromCharCode(97 + c)}${8 - r}`}
                  className={`relative flex items-center justify-center transition-colors ${
                    kingCheck
                      ? 'bg-rose-500/80'
                      : isSel
                        ? 'bg-amber-300 dark:bg-amber-600/80'
                        : isLast
                          ? light
                            ? 'bg-amber-200/85 dark:bg-amber-800/50'
                            : 'bg-amber-500/55 dark:bg-amber-900/60'
                          : light
                            ? 'bg-stone-200 dark:bg-stone-400/75'
                            : 'bg-stone-600 dark:bg-neutral-800'
                  } ${
                    isTarget || (canInteract && piece?.color === activeCore.turn)
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  }`}
                >
                  {visC === 0 && (
                    <span
                      className={`absolute top-0.5 left-0.5 text-[8px] sm:text-[9px] font-mono-tabular font-bold leading-none pointer-events-none ${
                        light ? 'text-stone-600 dark:text-neutral-900' : 'text-stone-200/80'
                      }`}
                    >
                      {8 - r}
                    </span>
                  )}
                  {visR === 7 && (
                    <span
                      className={`absolute bottom-0.5 right-0.5 text-[8px] sm:text-[9px] font-mono-tabular font-bold leading-none pointer-events-none ${
                        light ? 'text-stone-600 dark:text-neutral-900' : 'text-stone-200/80'
                      }`}
                    >
                      {String.fromCharCode(97 + c)}
                    </span>
                  )}

                  {isTarget && !hasCapture && (
                    <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-neutral-900/35 dark:bg-white/60 z-10 pointer-events-none" />
                  )}
                  {hasCapture && (
                    <span className="absolute inset-0.5 rounded-full border-[3px] border-emerald-500/90 z-10 pointer-events-none" />
                  )}

                  {piece && (
                    <span className="relative z-[5] w-full h-full flex items-center justify-center">
                      <ChessPieceSvg piece={piece} />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Promotion Modal */}
      {pendingPromoMove && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-4 shadow-2xl space-y-3">
            <div className="text-sm font-bold text-center text-neutral-950 dark:text-white">
              Elige pieza de coronación
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    const match = legalMoves.find(
                      (m) =>
                        m.from[0] === pendingPromoMove.from[0] &&
                        m.from[1] === pendingPromoMove.from[1] &&
                        m.to[0] === pendingPromoMove.to[0] &&
                        m.to[1] === pendingPromoMove.to[1] &&
                        m.promotion === promo
                    );
                    if (match) dispatchMove(match);
                  }}
                  className="flex flex-col items-center gap-1 p-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <ChessPieceSvg piece={{ color: activeCore.turn, type: promo }} className="w-8 h-8" />
                  <span className="text-[10px] font-semibold text-neutral-800 dark:text-neutral-200">
                    {PROMO_LABELS[promo]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Footer action */}
      <div className="shrink-0 flex justify-center min-h-[42px] items-center">
        {isOnlineActive ? (
          onlineState!.phase === 'finished' ? (
            <button
              type="button"
              disabled={onlineState!.myRematchVoted}
              onClick={() => online.sendAction({ type: 'room:rematch' })}
              className="min-h-[42px] px-5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {onlineState!.myRematchVoted
                ? `Esperando revancha (${onlineState!.rematchVotes}/2)`
                : `Jugar revancha (${onlineState!.rematchVotes}/2)`}
            </button>
          ) : (
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {canInteract ? 'Tu turno · Toca una pieza' : 'Esperando al oponente...'}
            </div>
          )
        ) : (
          <button
            type="button"
            onClick={() => {
              recordedRef.current = false;
              setSelected(null);
              setPendingPromoMove(null);
              soundService.tap();
              setLocal(createLocalChess());
              setRoundNonce((n) => n + 1);
            }}
            className={`min-h-[42px] px-5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              local.winner
                ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                : 'border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
          >
            {local.winner ? 'Nueva partida' : 'Reiniciar partida'}
          </button>
        )}
      </div>
    </div>
  );
};
