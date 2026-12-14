import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SuiteStats, storageService } from '../../services/storageService';
import { soundService } from '../../services/soundService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type TicTacToeMode = 'ai' | 'local' | 'online';

interface TicTacToeGameProps {
  mode: TicTacToeMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: (0 | 1 | null)[]): { winner: 0 | 1 | 'draw' | null; line: number[] | null } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((v) => v !== null)) {
    return { winner: 'draw', line: null };
  }
  return { winner: null, line: null };
}

function minimaxTTT(board: (0 | 1 | null)[], depth: number, isMax: boolean): number {
  const { winner } = checkWinner(board);
  if (winner === 1) return 10 - depth;
  if (winner === 0) return depth - 10;
  if (winner === 'draw') return 0;

  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) continue;
    board[i] = isMax ? 1 : 0;
    const score = minimaxTTT(board, depth + 1, !isMax);
    board[i] = null;
    best = isMax ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

function pickBestAIMove(board: (0 | 1 | null)[]): number {
  let bestScore = -Infinity;
  const bestMoves: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) continue;
    board[i] = 1;
    const score = minimaxTTT(board, 0, false);
    board[i] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMoves.length = 0;
      bestMoves.push(i);
    } else if (score === bestScore) {
      bestMoves.push(i);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? 0;
}

export const TicTacToeGame: React.FC<TicTacToeGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [board, setBoard] = useState<(0 | 1 | null)[]>(() => Array<0 | 1 | null>(9).fill(null));
  const [turn, setTurn] = useState<0 | 1>(0);
  const [starter, setStarter] = useState<0 | 1>(0);
  const [winner, setWinner] = useState<0 | 1 | 'draw' | null>(null);
  const [winLine, setWinLine] = useState<number[] | null>(null);
  const [scores, setScores] = useState<[number, number, number]>([0, 0, 0]); // X, draw, O
  const [roundNonce, setRoundNonce] = useState(0);
  const [forfeitMsg, setForfeitMsg] = useState<string | null>(null);
  const recordedOnlineRef = useRef<string | null>(null);

  const online = useOnlineRoom({
    gameId: 'tictactoe',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const resetLocalBoard = useCallback((nextStarter?: 0 | 1) => {
    const s = nextStarter ?? starter;
    setBoard(Array<0 | 1 | null>(9).fill(null));
    setTurn(s);
    setWinner(null);
    setWinLine(null);
    setForfeitMsg(null);
    setRoundNonce((n) => n + 1);
  }, [starter]);

  useEffect(() => {
    if (mode !== 'online') {
      resetLocalBoard(0);
    }
  }, [mode, restartNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  // AI move trigger
  useEffect(() => {
    if (mode !== 'ai' || winner !== null || turn !== 1) return;
    const timer = window.setTimeout(() => {
      const copy = [...board];
      const aiCell = pickBestAIMove(copy);
      copy[aiCell] = 1;
      setBoard(copy);
      const res = checkWinner(copy);
      if (res.winner !== null) {
        setWinner(res.winner);
        setWinLine(res.line);
        if (res.winner === 1) {
          soundService.error();
          setScores(([x, d, o]) => [x, d, o + 1]);
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              tictactoe: { ...st.tictactoe, lost: st.tictactoe.lost + 1 },
            }))
          );
        } else {
          soundService.step();
          storageService.addXoin(5, 'Empate 3 en Raya');
          setScores(([x, d, o]) => [x, d + 1, o]);
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              tictactoe: { ...st.tictactoe, drawn: st.tictactoe.drawn + 1 },
            }))
          );
        }
      } else {
        soundService.tap();
        setTurn(0);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [mode, winner, turn, board, onStatsChange]);

  const onlineState =
    mode === 'online' && online.room?.snapshot.gameId === 'tictactoe'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) {
        onMetaChange('Online (2J) · Sin registro');
      } else {
        onMetaChange(`Sala ${online.room?.roomCode} · ${onlineState.scores[0]}–${onlineState.scores[1]}`);
      }
    } else {
      onMetaChange(
        mode === 'ai'
          ? `Vs IA · ${scores[0]}V ${scores[1]}E ${scores[2]}D`
          : `2J Local · X ${scores[0]} – O ${scores[2]}`
      );
    }
  }, [mode, onlineState, online.room?.roomCode, scores, onMetaChange]);

  // Record online stats once per finished board
  useEffect(() => {
    if (!onlineState || onlineState.phase !== 'finished' || !online.room) return;
    const key = `${online.room.roomCode}-${onlineState.scores[0]}-${onlineState.scores[1]}-${onlineState.board.join(',')}`;
    if (recordedOnlineRef.current === key) return;
    recordedOnlineRef.current = key;

    const mySeat = online.room.mySeat;
    if (onlineState.winnerSeat === 'draw') {
      soundService.step();
      storageService.addXoin(5, 'Empate 3 en Raya Online');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          tictactoe: { ...st.tictactoe, drawn: st.tictactoe.drawn + 1 },
        }))
      );
    } else if (onlineState.winnerSeat === mySeat) {
      soundService.win();
      storageService.addXoin(15, 'Victoria 3 en Raya Online');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          tictactoe: { ...st.tictactoe, won: st.tictactoe.won + 1 },
        }))
      );
    } else {
      soundService.error();
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          tictactoe: { ...st.tictactoe, lost: st.tictactoe.lost + 1 },
        }))
      );
    }
  }, [onlineState, online.room, onStatsChange]);

  const localMoveCount = board.filter((c) => c !== null).length;
  const turnTimer = useTurnTimer({
    enabled: mode !== 'online' && winner === null,
    isTurnActive: winner === null && (mode === 'local' || turn === 0),
    turnKey: `${turn}-${localMoveCount}`,
    strikeKey: mode === 'ai' ? 'human' : turn,
    durationSec: 50,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (winner !== null) return;
      soundService.step();
      setTurn((t) => (t === 0 ? 1 : 0));
    },
    onForfeit: () => {
      if (winner !== null) return;
      const opp: 0 | 1 = turn === 0 ? 1 : 0;
      setWinner(opp);
      setWinLine(null);
      setForfeitMsg(
        mode === 'ai'
          ? '2 turnos sin jugar · Victoria para la IA'
          : `2 turnos sin jugar · Gana ${opp === 0 ? 'J1 (X)' : 'J2 (O)'}`
      );
      setScores(([x, d, o]) => (opp === 0 ? [x + 1, d, o] : [x, d, o + 1]));
      if (mode === 'ai') {
        soundService.error();
        onStatsChange(
          storageService.updateStats((st) => ({
            ...st,
            tictactoe: { ...st.tictactoe, lost: st.tictactoe.lost + 1 },
          }))
        );
      } else {
        soundService.win();
      }
    },
  });

  if (mode === 'online' && (!online.room || online.room.playerCount < 2)) {
    return (
      <OnlineRoomLobby
        gameId="tictactoe"
        gameName="3 en Raya"
        subtitle="Duelo clásico 3×3 en sala temporal para 2 jugadores"
        connState={online.connState}
        room={online.room}
        errorMsg={online.errorMsg}
        onCreateRoom={online.createRoom}
        onJoinRoom={online.joinRoom}
        onLeaveRoom={online.leaveRoom}
      />
    );
  }

  const activeBoard = onlineState ? onlineState.board : board;
  const activeTurn = onlineState ? onlineState.turnSeat : turn;
  const activeWinner = onlineState ? onlineState.winnerSeat : winner;
  const activeWinLine = onlineState ? onlineState.winLine : winLine;
  const isFinished = onlineState ? onlineState.phase === 'finished' : winner !== null;
  const myOnlineSeat = online.room?.mySeat ?? 0;
  const canClick =
    !isFinished &&
    (mode === 'online'
      ? activeTurn === myOnlineSeat
      : mode === 'local' || activeTurn === 0);

  const handleCellClick = (idx: number) => {
    if (!canClick || activeBoard[idx] !== null) return;
    if (mode === 'online') {
      soundService.tap();
      online.sendAction({ type: 'ttt:move', cell: idx });
      return;
    }

    const next = [...board];
    next[idx] = turn;
    setBoard(next);
    const res = checkWinner(next);
    if (res.winner !== null) {
      setWinner(res.winner);
      setWinLine(res.line);
      if (res.winner === 'draw') {
        soundService.step();
        setScores(([x, d, o]) => [x, d + 1, o]);
        if (mode === 'ai') {
          storageService.addXoin(5, 'Empate 3 en Raya');
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              tictactoe: { ...st.tictactoe, drawn: st.tictactoe.drawn + 1 },
            }))
          );
        }
      } else {
        soundService.win();
        setScores(([x, d, o]) => (res.winner === 0 ? [x + 1, d, o] : [x, d, o + 1]));
        if (mode === 'ai') {
          storageService.addXoin(15, 'Victoria 3 en Raya');
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              tictactoe: { ...st.tictactoe, won: st.tictactoe.won + 1 },
            }))
          );
        }
      }
    } else {
      soundService.tap();
      setTurn(turn === 0 ? 1 : 0);
    }
  };

  const statusLabel = (() => {
    if (onlineState) {
      if (onlineState.phase === 'finished') {
        if (onlineState.winnerSeat === 'draw') return 'Empate exacto';
        return onlineState.winnerSeat === myOnlineSeat ? '¡Has ganado!' : 'Has perdido';
      }
      return onlineState.turnSeat === myOnlineSeat
        ? `Tu turno (${myOnlineSeat === 0 ? 'X' : 'O'})`
        : `Turno del rival (${myOnlineSeat === 0 ? 'O' : 'X'})`;
    }
    if (forfeitMsg) return forfeitMsg;
    if (winner === 'draw') return 'Empate';
    if (winner !== null) {
      if (mode === 'ai') return winner === 0 ? '¡Has ganado!' : 'Gana la IA';
      return `Gana ${winner === 0 ? 'Jugador 1 (X)' : 'Jugador 2 (O)'}`;
    }
    if (mode === 'ai') return turn === 0 ? 'Tu turno (X)' : 'Pensando IA (O)...';
    return `Turno: ${turn === 0 ? 'Jugador 1 (X)' : 'Jugador 2 (O)'}`;
  })();

  return (
    <div className="w-full h-full flex flex-col items-center justify-between px-3 sm:px-6 py-1 sm:py-2 gap-1.5 sm:gap-2.5 max-w-md mx-auto overflow-hidden">
      {mode === 'online' && online.room && (
        <div className="w-full shrink-0">
          <OnlineRoomBar
            gameId="tictactoe"
            gameName="3 en Raya"
            room={online.room}
            onLeaveRoom={online.leaveRoom}
          />
        </div>
      )}

      {mode !== 'online' && (
        <div className="w-full shrink-0">
          <TurnTimerBar
            timer={turnTimer}
            label={mode === 'local' ? (turn === 0 ? 'Turno J1 (X)' : 'Turno J2 (O)') : 'Tu turno (X)'}
          />
        </div>
      )}

      {/* Scoreboard */}
      <div className="w-full shrink-0 grid grid-cols-3 gap-2">
        <div
          className={`rounded-xl border px-3 py-2 text-center transition-colors ${
            !isFinished && activeTurn === 0
              ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#171717]'
              : 'border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-[#171717]/70'
          }`}
        >
          <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {onlineState ? (myOnlineSeat === 0 ? 'Tú (X)' : 'Rival (X)') : mode === 'ai' ? 'Tú (X)' : 'J1 (X)'}
          </div>
          <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
            {onlineState ? onlineState.scores[0] : scores[0]}
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-[#171717]/70 px-3 py-2 text-center flex flex-col justify-center">
          <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">Estado</div>
          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
            {statusLabel}
          </div>
        </div>

        <div
          className={`rounded-xl border px-3 py-2 text-center transition-colors ${
            !isFinished && activeTurn === 1
              ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#171717]'
              : 'border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-[#171717]/70'
          }`}
        >
          <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {onlineState ? (myOnlineSeat === 1 ? 'Tú (O)' : 'Rival (O)') : mode === 'ai' ? 'IA (O)' : 'J2 (O)'}
          </div>
          <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
            {onlineState ? onlineState.scores[1] : scores[2]}
          </div>
        </div>
      </div>

      {/* 3x3 Board */}
      <div
        className="flex-1 min-h-0 w-full flex items-center justify-center"
        style={{ containerType: 'size' }}
      >
        <div
          style={{ width: 'min(100cqw, 100cqh, 360px)' }}
          className="aspect-square rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 sm:p-3 shadow-sm grid grid-cols-3 grid-rows-3 gap-2 sm:gap-2.5 shrink-0"
        >
        {activeBoard.map((cell, idx) => {
          const isWinCell = activeWinLine?.includes(idx) ?? false;
          return (
            <button
              key={idx}
              type="button"
              disabled={!canClick || cell !== null}
              onClick={() => handleCellClick(idx)}
              aria-label={`Casilla ${idx + 1}${cell === 0 ? ' X' : cell === 1 ? ' O' : ' vacía'}`}
              className={`rounded-xl border flex items-center justify-center transition-all active:scale-[0.96] ${
                isWinCell
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                  : cell !== null
                  ? 'bg-neutral-50 dark:bg-[#121212] border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-white'
                  : canClick
                  ? 'bg-neutral-50/60 dark:bg-[#121212] border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                  : 'bg-neutral-50/40 dark:bg-[#121212]/60 border-neutral-200 dark:border-neutral-800 opacity-80'
              }`}
            >
              {cell === 0 && (
                <svg viewBox="0 0 24 24" className="w-10 h-10 sm:w-12 sm:h-12" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                  <line x1="6" y1="6" x2="18" y2="18" />
                  <line x1="18" y1="6" x2="6" y2="18" />
                </svg>
              )}
              {cell === 1 && (
                <svg viewBox="0 0 24 24" className="w-10 h-10 sm:w-12 sm:h-12" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <circle cx="12" cy="12" r="6.5" />
                </svg>
              )}
            </button>
          );
        })}
        </div>
      </div>

      {/* Actions */}
      <div className="w-full shrink-0 max-w-[min(86vw,340px)] flex items-center justify-center gap-2 min-h-[44px]">
        {isFinished && (
          mode === 'online' ? (
            <button
              type="button"
              disabled={onlineState?.myRematchVoted}
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'room:rematch' });
              }}
              className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold disabled:opacity-50 hover:opacity-90 active:scale-[0.98]"
            >
              {onlineState?.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/2)...`
                : `Jugar revancha (${onlineState?.rematchVotes ?? 0}/2)`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                const nextS: 0 | 1 = starter === 0 ? 1 : 0;
                setStarter(nextS);
                resetLocalBoard(nextS);
              }}
              className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 active:scale-[0.98]"
            >
              Siguiente ronda
            </button>
          )
        )}
      </div>
    </div>
  );
};
