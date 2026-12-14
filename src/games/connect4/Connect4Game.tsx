import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SuiteStats, storageService } from '../../services/storageService';
import { soundService } from '../../services/soundService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type Connect4Mode = 'ai-easy' | 'ai-hard' | 'local' | 'online';

interface Connect4GameProps {
  mode: Connect4Mode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const ROWS = 6;
const COLS = 7;

function createEmptyBoard(): (0 | 1 | null)[][] {
  return Array.from({ length: ROWS }, () => Array<0 | 1 | null>(COLS).fill(null));
}

function getAvailableRow(board: (0 | 1 | null)[][], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === null) return r;
  }
  return -1;
}

function checkWinnerC4(board: (0 | 1 | null)[][]): { winner: 0 | 1 | 'draw' | null; cells: [number, number][] | null } {
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p === null) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== p) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) return { winner: p, cells: line };
      }
    }
  }
  if (board[0].every((v) => v !== null)) {
    return { winner: 'draw', cells: null };
  }
  return { winner: null, cells: null };
}

function scoreWindow(win: (0 | 1 | null)[], piece: 0 | 1): number {
  const opp: 0 | 1 = piece === 0 ? 1 : 0;
  let ownCount = 0;
  let oppCount = 0;
  let emptyCount = 0;
  for (const v of win) {
    if (v === piece) ownCount++;
    else if (v === opp) oppCount++;
    else emptyCount++;
  }
  if (ownCount === 4) return 10000;
  if (oppCount === 4) return -10000;
  if (ownCount === 3 && emptyCount === 1) return 12;
  if (ownCount === 2 && emptyCount === 2) return 3;
  if (oppCount === 3 && emptyCount === 1) return -18;
  return 0;
}

function evaluateBoardHeuristic(board: (0 | 1 | null)[][], aiSeat: 0 | 1): number {
  let score = 0;
  // Center column preference
  for (let r = 0; r < ROWS; r++) {
    if (board[r][3] === aiSeat) score += 4;
  }
  // Horizontal
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], aiSeat);
    }
  }
  // Vertical
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      score += scoreWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], aiSeat);
    }
  }
  // Diag \
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]],
        aiSeat
      );
    }
  }
  // Diag /
  for (let r = 3; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r - 1][c + 1], board[r - 2][c + 2], board[r - 3][c + 3]],
        aiSeat
      );
    }
  }
  return score;
}

const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];

function minimaxC4(
  board: (0 | 1 | null)[][],
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean
): { col: number; score: number } {
  const validCols = COL_ORDER.filter((c) => board[0][c] === null);
  const status = checkWinnerC4(board);
  if (status.winner === 1) return { col: -1, score: 100000 + depth };
  if (status.winner === 0) return { col: -1, score: -100000 - depth };
  if (status.winner === 'draw' || depth === 0 || validCols.length === 0) {
    return { col: -1, score: evaluateBoardHeuristic(board, 1) };
  }

  let bestCol = validCols[0];
  if (maximizing) {
    let val = -Infinity;
    for (const c of validCols) {
      const r = getAvailableRow(board, c);
      board[r][c] = 1;
      const nextScore = minimaxC4(board, depth - 1, alpha, beta, false).score;
      board[r][c] = null;
      if (nextScore > val) {
        val = nextScore;
        bestCol = c;
      }
      alpha = Math.max(alpha, val);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: val };
  } else {
    let val = Infinity;
    for (const c of validCols) {
      const r = getAvailableRow(board, c);
      board[r][c] = 0;
      const nextScore = minimaxC4(board, depth - 1, alpha, beta, true).score;
      board[r][c] = null;
      if (nextScore < val) {
        val = nextScore;
        bestCol = c;
      }
      beta = Math.min(beta, val);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: val };
  }
}

function pickAIMoveC4(board: (0 | 1 | null)[][], hard: boolean): number {
  const validCols = COL_ORDER.filter((c) => board[0][c] === null);
  if (validCols.length === 0) return 0;

  if (!hard) {
    // Check immediate win or immediate block, otherwise random weighted toward center
    for (const piece of [1, 0] as const) {
      for (const c of validCols) {
        const r = getAvailableRow(board, c);
        board[r][c] = piece;
        const win = checkWinnerC4(board).winner === piece;
        board[r][c] = null;
        if (win) return c;
      }
    }
    return validCols[Math.floor(Math.random() * validCols.length)];
  }

  const clone = board.map((row) => [...row]);
  return minimaxC4(clone, 5, -Infinity, Infinity, true).col;
}

export const Connect4Game: React.FC<Connect4GameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [board, setBoard] = useState<(0 | 1 | null)[][]>(() => createEmptyBoard());
  const [turn, setTurn] = useState<0 | 1>(0);
  const [starter, setStarter] = useState<0 | 1>(0);
  const [lastMove, setLastMove] = useState<{ row: number; col: number } | null>(null);
  const [winner, setWinner] = useState<0 | 1 | 'draw' | null>(null);
  const [winCells, setWinCells] = useState<[number, number][] | null>(null);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [roundNonce, setRoundNonce] = useState(0);
  const [forfeitMsg, setForfeitMsg] = useState<string | null>(null);
  const recordedOnlineRef = useRef<string | null>(null);

  const online = useOnlineRoom({
    gameId: 'connect4',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const resetLocal = useCallback((nextStarter?: 0 | 1) => {
    const s = nextStarter ?? starter;
    setBoard(createEmptyBoard());
    setTurn(s);
    setLastMove(null);
    setWinner(null);
    setWinCells(null);
    setForfeitMsg(null);
    setRoundNonce((n) => n + 1);
  }, [starter]);

  useEffect(() => {
    if (mode !== 'online') {
      resetLocal(0);
    }
  }, [mode, restartNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  const isAIMode = mode === 'ai-easy' || mode === 'ai-hard';

  // AI turn
  useEffect(() => {
    if (!isAIMode || winner !== null || turn !== 1) return;
    const timer = window.setTimeout(() => {
      const col = pickAIMoveC4(board, mode === 'ai-hard');
      const row = getAvailableRow(board, col);
      if (row < 0) return;
      const next = board.map((r) => [...r]);
      next[row][col] = 1;
      setBoard(next);
      setLastMove({ row, col });

      const res = checkWinnerC4(next);
      if (res.winner !== null) {
        setWinner(res.winner);
        setWinCells(res.cells);
        if (res.winner === 1) {
          soundService.error();
          setScores(([a, b]) => [a, b + 1]);
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              connect4: { ...st.connect4, lost: st.connect4.lost + 1 },
            }))
          );
        } else {
          soundService.step();
          storageService.addXoin(5, 'Empate 4 en Raya');
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              connect4: { ...st.connect4, drawn: st.connect4.drawn + 1 },
            }))
          );
        }
      } else {
        soundService.tap();
        setTurn(0);
      }
    }, 340);
    return () => window.clearTimeout(timer);
  }, [isAIMode, mode, winner, turn, board, onStatsChange]);

  const onlineState =
    mode === 'online' && online.room?.snapshot.gameId === 'connect4'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Online (2J) · Sin registro');
      else onMetaChange(`Sala ${online.room?.roomCode} · ${onlineState.scores[0]}–${onlineState.scores[1]}`);
    } else {
      onMetaChange(
        isAIMode
          ? `${mode === 'ai-hard' ? 'IA Difícil' : 'IA Fácil'} · ${scores[0]}–${scores[1]}`
          : `2J Local · ${scores[0]}–${scores[1]}`
      );
    }
  }, [mode, isAIMode, onlineState, online.room?.roomCode, scores, onMetaChange]);

  useEffect(() => {
    if (!onlineState || onlineState.phase !== 'finished' || !online.room) return;
    const key = `${online.room.roomCode}-${onlineState.scores[0]}-${onlineState.scores[1]}-${onlineState.lastMove?.row}-${onlineState.lastMove?.col}`;
    if (recordedOnlineRef.current === key) return;
    recordedOnlineRef.current = key;

    const mySeat = online.room.mySeat;
    if (onlineState.winnerSeat === 'draw') {
      soundService.step();
      storageService.addXoin(5, 'Empate 4 en Raya Online');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          connect4: { ...st.connect4, drawn: st.connect4.drawn + 1 },
        }))
      );
    } else if (onlineState.winnerSeat === mySeat) {
      soundService.win();
      storageService.addXoin(20, 'Victoria 4 en Raya Online');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          connect4: { ...st.connect4, won: st.connect4.won + 1 },
        }))
      );
    } else {
      soundService.error();
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          connect4: { ...st.connect4, lost: st.connect4.lost + 1 },
        }))
      );
    }
  }, [onlineState, online.room, onStatsChange]);

  const localPieceCount = board.reduce((acc, row) => acc + row.filter((v) => v !== null).length, 0);
  const turnTimer = useTurnTimer({
    enabled: mode !== 'online' && winner === null,
    isTurnActive: winner === null && (mode === 'local' || turn === 0),
    turnKey: `${turn}-${localPieceCount}`,
    strikeKey: isAIMode ? 'human' : turn,
    durationSec: 60,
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
      setWinCells(null);
      setForfeitMsg(
        isAIMode
          ? '2 turnos sin jugar · Gana IA'
          : `2 turnos sin jugar · Gana ${opp === 0 ? 'J1' : 'J2'}`
      );
      setScores(([a, b]) => (opp === 0 ? [a + 1, b] : [a, b + 1]));
      if (isAIMode) {
        soundService.error();
        onStatsChange(
          storageService.updateStats((st) => ({
            ...st,
            connect4: { ...st.connect4, lost: st.connect4.lost + 1 },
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
        gameId="connect4"
        gameName="4 en Raya"
        subtitle="Partida online para 2 jugadores sin registro"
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
  const activeLastMove = onlineState ? onlineState.lastMove : lastMove;
  const activeWinner = onlineState ? onlineState.winnerSeat : winner;
  const activeWinCells = onlineState ? onlineState.winCells : winCells;
  const isFinished = onlineState ? onlineState.phase === 'finished' : winner !== null;
  const myOnlineSeat = online.room?.mySeat ?? 0;

  const canInteract =
    !isFinished &&
    (mode === 'online'
      ? activeTurn === myOnlineSeat
      : mode === 'local' || activeTurn === 0);

  const dropCol = (col: number) => {
    if (!canInteract || activeBoard[0][col] !== null) return;
    if (mode === 'online') {
      soundService.tap();
      online.sendAction({ type: 'c4:drop', col });
      return;
    }

    const row = getAvailableRow(board, col);
    if (row < 0) return;
    const next = board.map((r) => [...r]);
    next[row][col] = turn;
    setBoard(next);
    setLastMove({ row, col });

    const res = checkWinnerC4(next);
    if (res.winner !== null) {
      setWinner(res.winner);
      setWinCells(res.cells);
      if (res.winner === 'draw') {
        soundService.step();
        if (isAIMode) {
          storageService.addXoin(5, 'Empate 4 en Raya');
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              connect4: { ...st.connect4, drawn: st.connect4.drawn + 1 },
            }))
          );
        }
      } else {
        soundService.win();
        setScores(([a, b]) => (res.winner === 0 ? [a + 1, b] : [a, b + 1]));
        if (isAIMode) {
          storageService.addXoin(20, 'Victoria 4 en Raya');
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              connect4: { ...st.connect4, won: st.connect4.won + 1 },
            }))
          );
        }
      }
    } else {
      soundService.tap();
      setTurn(turn === 0 ? 1 : 0);
    }
  };

  const winSet = new Set((activeWinCells || []).map(([r, c]) => `${r},${c}`));

  const statusText = (() => {
    if (onlineState) {
      if (onlineState.phase === 'finished') {
        if (onlineState.winnerSeat === 'draw') return 'Empate en el tablero';
        return onlineState.winnerSeat === myOnlineSeat ? '¡Has ganado!' : 'Gana tu rival';
      }
      return onlineState.turnSeat === myOnlineSeat ? 'Tu turno' : 'Turno del rival...';
    }
    if (forfeitMsg) return forfeitMsg;
    if (activeWinner === 'draw') return 'Tablero lleno · Empate';
    if (activeWinner !== null) {
      if (isAIMode) return activeWinner === 0 ? '¡Has ganado!' : 'Gana la IA';
      return activeWinner === 0 ? 'Gana Jugador 1' : 'Gana Jugador 2';
    }
    if (isAIMode) return activeTurn === 0 ? 'Tu turno' : 'Pensando IA...';
    return activeTurn === 0 ? 'Turno J1' : 'Turno J2';
  })();

  return (
    <div className="w-full h-full flex flex-col items-center justify-between px-3 sm:px-6 py-1.5 sm:py-2 gap-1.5 sm:gap-2.5 max-w-lg mx-auto overflow-hidden">
      {mode === 'online' && online.room && (
        <div className="w-full">
          <OnlineRoomBar
            gameId="connect4"
            gameName="4 en Raya"
            room={online.room}
            onLeaveRoom={online.leaveRoom}
          />
        </div>
      )}

      {mode !== 'online' && (
        <TurnTimerBar
          timer={turnTimer}
          label={mode === 'local' ? (turn === 0 ? 'Turno J1 (Rojo)' : 'Turno J2 (Amarillo)') : 'Tu turno'}
        />
      )}

      {/* Score & Status Header */}
      <div className="w-full grid grid-cols-3 gap-2">
        <div
          className={`rounded-xl border px-3 py-1.5 flex items-center justify-between ${
            !isFinished && activeTurn === 0
              ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#171717]'
              : 'border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-[#171717]/70'
          }`}
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
            <span className="w-3.5 h-3.5 rounded-full bg-rose-600 ring-1 ring-black/15 inline-block" />
            {onlineState ? (myOnlineSeat === 0 ? 'Tú' : 'Rival') : isAIMode ? 'Tú' : 'J1'}
          </span>
          <span className="font-mono-tabular text-base font-bold text-neutral-950 dark:text-white">
            {onlineState ? onlineState.scores[0] : scores[0]}
          </span>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-[#171717]/70 px-2 py-1.5 flex items-center justify-center text-center">
          <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
            {statusText}
          </span>
        </div>

        <div
          className={`rounded-xl border px-3 py-1.5 flex items-center justify-between ${
            !isFinished && activeTurn === 1
              ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#171717]'
              : 'border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-[#171717]/70'
          }`}
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
            <span className="w-3.5 h-3.5 rounded-full bg-amber-400 ring-1 ring-black/15 inline-block" />
            {onlineState ? (myOnlineSeat === 1 ? 'Tú' : 'Rival') : isAIMode ? 'IA' : 'J2'}
          </span>
          <span className="font-mono-tabular text-base font-bold text-neutral-950 dark:text-white">
            {onlineState ? onlineState.scores[1] : scores[1]}
          </span>
        </div>
      </div>

      {/* 6x7 Board */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <div
          className="rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-900 dark:bg-[#1b1b1b] p-2 sm:p-3 shadow-md shrink-0"
          style={{ width: 'min(100cqw, calc(100cqh * 7 / 6.3), 460px)' }}
        >
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {Array.from({ length: COLS }, (_, col) => {
            const colFull = activeBoard[0][col] !== null;
            return (
              <button
                key={`col-${col}`}
                type="button"
                disabled={!canInteract || colFull}
                onClick={() => dropCol(col)}
                aria-label={`Soltar ficha en columna ${col + 1}`}
                className={`group flex flex-col gap-1.5 sm:gap-2 rounded-xl p-0.5 transition-colors ${
                  canInteract && !colFull ? 'hover:bg-white/5 active:scale-[0.99]' : 'cursor-default'
                }`}
              >
                {Array.from({ length: ROWS }, (_, row) => {
                  const val = activeBoard[row][col];
                  const isWin = winSet.has(`${row},${col}`);
                  const isLast = activeLastMove?.row === row && activeLastMove?.col === col;
                  return (
                    <div
                      key={`${row}-${col}`}
                      className={`w-full aspect-square rounded-full transition-transform duration-150 flex items-center justify-center ${
                        val === null
                          ? 'bg-neutral-200 dark:bg-[#0f0f0f] border border-black/10 dark:border-white/10'
                          : val === 0
                          ? 'bg-rose-600 shadow-inner'
                          : 'bg-amber-400 shadow-inner'
                      } ${isWin ? 'ring-2 sm:ring-3 ring-white scale-105' : isLast ? 'ring-2 ring-white/60' : ''}`}
                    >
                      {val === 0 && (
                        <span className="w-2 h-2 rounded-full border border-white/45" />
                      )}
                      {val === 1 && (
                        <span className="w-2 h-2 rounded-full bg-amber-700/35" />
                      )}
                    </div>
                  );
                })}
              </button>
            );
          })}
          </div>
        </div>
      </div>

      {/* Rematch / Next Round */}
      <div className="w-full max-w-[min(94vw,430px)] min-h-[44px] flex items-center justify-center">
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
                resetLocal(nextS);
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
