import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BingoCardDTO, BingoPublicState } from '../../../server/types';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { IconCheck, IconGrid, IconRefresh, IconTrophy } from '../../components/Icons';

type BingoMode = 'solo' | 'local' | 'online';

interface BingoGameProps {
  mode: BingoMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalBingoCard {
  id: number;
  label: string;
  card: BingoCardDTO;
  hasLine: boolean;
  lineRow: number | null;
  hasBingo: boolean;
}

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function getColumnBounds(col: number): [number, number] {
  if (col === 0) return [1, 9];
  if (col === 8) return [80, 90];
  return [col * 10, col * 10 + 9];
}

function createLocalBingoCard(): BingoCardDTO {
  const counts = [1, 1, 1, 1, 1, 1, 1, 1, 1];
  for (let i = 0; i < 6; i++) {
    const eligible = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((c) => counts[c] < 3);
    const chosen = eligible[Math.floor(Math.random() * eligible.length)];
    counts[chosen] += 1;
  }

  const rowLoads = [0, 0, 0];
  const colRows: number[][] = Array.from({ length: 9 }, () => []);
  const colsByCount = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort((a, b) => counts[b] - counts[a]);

  for (const c of colsByCount) {
    const cnt = counts[c];
    if (cnt === 3) {
      colRows[c] = [0, 1, 2];
      rowLoads[0] += 1;
      rowLoads[1] += 1;
      rowLoads[2] += 1;
    } else if (cnt === 2) {
      const order = shuffleArr([0, 1, 2]).sort((r1, r2) => rowLoads[r1] - rowLoads[r2]);
      const picked = [order[0], order[1]].sort((a, b) => a - b);
      colRows[c] = picked;
      rowLoads[picked[0]] += 1;
      rowLoads[picked[1]] += 1;
    } else {
      const available = shuffleArr([0, 1, 2])
        .filter((r) => rowLoads[r] < 5)
        .sort((r1, r2) => rowLoads[r1] - rowLoads[r2]);
      const r = available[0];
      colRows[c] = [r];
      rowLoads[r] += 1;
    }
  }

  const grid: (number | null)[][] = [
    Array(9).fill(null),
    Array(9).fill(null),
    Array(9).fill(null),
  ];
  const marked: boolean[][] = [
    Array(9).fill(false),
    Array(9).fill(false),
    Array(9).fill(false),
  ];

  for (let c = 0; c < 9; c++) {
    const [min, max] = getColumnBounds(c);
    const pool: number[] = [];
    for (let n = min; n <= max; n++) pool.push(n);
    const nums = shuffleArr(pool)
      .slice(0, colRows[c].length)
      .sort((a, b) => a - b);
    colRows[c].forEach((r, idx) => {
      grid[r][c] = nums[idx];
    });
  }

  return { grid, marked };
}

function createCardsBatch(count: number, labelPrefix: string): LocalBingoCard[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx,
    label: count === 1 ? 'Tu cartón' : `${labelPrefix} ${idx + 1}`,
    card: createLocalBingoCard(),
    hasLine: false,
    lineRow: null,
    hasBingo: false,
  }));
}

function getMarkedCount(card: BingoCardDTO): number {
  let total = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 9; c++) {
      if (card.grid[r][c] !== null && card.marked[r][c]) total += 1;
    }
  }
  return total;
}

export const BingoGame: React.FC<BingoGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const isOnline = mode === 'online';
  const {
    connState,
    room,
    errorMsg,
    actionError,
    createRoom,
    joinRoom,
    leaveRoom,
    startRoom,
    sendAction,
  } = useOnlineRoom({
    gameId: 'bingo',
    initialRoomCode: isOnline ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const send = sendAction;
  const voteRematch = useCallback(() => {
    sendAction({ type: 'room:rematch' });
  }, [sendAction]);

  const onlineState: BingoPublicState | null =
    isOnline && room?.snapshot.gameId === 'bingo' ? room.snapshot.state : null;

  const [soloCardCount, setSoloCardCount] = useState<number>(2);
  const [localPlayerCount, setLocalPlayerCount] = useState<number>(2);
  const [drum, setDrum] = useState<number[]>(() => shuffleArr(Array.from({ length: 90 }, (_, i) => i + 1)));
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  const [localCards, setLocalCards] = useState<LocalBingoCard[]>(() => createCardsBatch(2, 'Cartón'));
  const [localLineWinner, setLocalLineWinner] = useState<string | null>(null);
  const [localBingoWinner, setLocalBingoWinner] = useState<string | null>(null);
  const [autoDrawLocal, setAutoDrawLocal] = useState<boolean>(false);
  const [fastSpeed, setFastSpeed] = useState<boolean>(false);
  const [autoMark, setAutoMark] = useState<boolean>(false);
  const [showBoardPanel, setShowBoardPanel] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string>('Pulsa "Sacar bola" o activa el bombo automático.');

  const lastAutoMarkedBallRef = useRef<number | null>(null);
  const lastOnlineBallRef = useRef<number | null>(null);

  const resetLocalMatch = useCallback(
    (overrideCount?: number) => {
      const targetCount =
        overrideCount ?? (mode === 'local' ? localPlayerCount : soloCardCount);
      const prefix = mode === 'local' ? 'Jugador' : 'Cartón';
      const initialDrum = shuffleArr(Array.from({ length: 90 }, (_, i) => i + 1));
      const firstBall = initialDrum.pop()!;
      setDrum(initialDrum);
      setDrawnNumbers([firstBall]);
      setLocalCards(createCardsBatch(targetCount, prefix));
      setLocalLineWinner(null);
      setLocalBingoWinner(null);
      setAutoDrawLocal(false);
      setFeedback(`Bola inicial: ${firstBall}. ¡Marca tu cartón!`);
      lastAutoMarkedBallRef.current = null;
    },
    [mode, localPlayerCount, soloCardCount]
  );

  // Re-initialize on mode or restartNonce
  useEffect(() => {
    if (!isOnline) {
      resetLocalMatch();
    } else {
      lastAutoMarkedBallRef.current = null;
      lastOnlineBallRef.current = null;
    }
  }, [isOnline, mode, restartNonce, resetLocalMatch]);

  // Update header metadata
  useEffect(() => {
    if (isOnline) {
      if (onlineState && onlineState.phase !== 'waiting') {
        onMetaChange(`${onlineState.drawnNumbers.length}/90 bolas`);
      } else {
        onMetaChange('Online (2–10J)');
      }
      return;
    }
    onMetaChange(`${drawnNumbers.length}/90 bolas`);
  }, [isOnline, onlineState, drawnNumbers.length, onMetaChange]);

  const activeDrawnNumbers = isOnline ? (onlineState?.drawnNumbers ?? []) : drawnNumbers;
  const activeDrawnSet = useMemo(() => new Set(activeDrawnNumbers), [activeDrawnNumbers]);
  const activeLastBall = isOnline
    ? onlineState?.lastBall ?? null
    : drawnNumbers.length > 0
    ? drawnNumbers[drawnNumbers.length - 1]
    : null;

  // Sound effect on new ball in Online mode
  useEffect(() => {
    if (!isOnline || !onlineState) return;
    if (onlineState.lastBall !== null && onlineState.lastBall !== lastOnlineBallRef.current) {
      lastOnlineBallRef.current = onlineState.lastBall;
      soundService.step();
    }
  }, [isOnline, onlineState]);

  // Local auto-draw timer
  const drawLocalBall = useCallback(() => {
    if (isOnline || localBingoWinner) return;
    setDrum((prevDrum) => {
      if (prevDrum.length === 0) {
        setAutoDrawLocal(false);
        setFeedback('Salieron las 90 bolas del bombo.');
        return prevDrum;
      }
      const nextDrum = [...prevDrum];
      const ball = nextDrum.pop()!;
      soundService.step();
      setDrawnNumbers((prevDrawn) => [...prevDrawn, ball]);
      setFeedback(`Bola cantada: ${ball}`);
      return nextDrum;
    });
  }, [isOnline, localBingoWinner]);

  useEffect(() => {
    if (isOnline || !autoDrawLocal || localBingoWinner) return;
    const ms = fastSpeed ? 1800 : 3200;
    const id = window.setInterval(drawLocalBall, ms);
    return () => window.clearInterval(id);
  }, [isOnline, autoDrawLocal, fastSpeed, localBingoWinner, drawLocalBall]);

  // Optional auto-mark helper for both Local/Solo and Online
  useEffect(() => {
    if (!autoMark) return;
    if (!isOnline) {
      if (localBingoWinner || activeLastBall === null) return;
      if (lastAutoMarkedBallRef.current === activeLastBall) return;
      lastAutoMarkedBallRef.current = activeLastBall;
      setLocalCards((prev) =>
        prev.map((item) => {
          let changed = false;
          const nextMarked = item.card.marked.map((row, r) =>
            row.map((val, c) => {
              const cellNum = item.card.grid[r][c];
              if (cellNum !== null && activeDrawnSet.has(cellNum) && !val) {
                changed = true;
                return true;
              }
              return val;
            })
          );
          return changed ? { ...item, card: { ...item.card, marked: nextMarked } } : item;
        })
      );
      return;
    }

    if (onlineState && onlineState.phase === 'playing') {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 9; c++) {
          const val = onlineState.myCard.grid[r][c];
          if (val !== null && activeDrawnSet.has(val) && !onlineState.myCard.marked[r][c]) {
            send({ type: 'bingo:toggle_mark', row: r, col: c });
          }
        }
      }
    }
  }, [
    autoMark,
    isOnline,
    localBingoWinner,
    activeLastBall,
    activeDrawnSet,
    onlineState,
    send,
  ]);

  const handleLocalCellTap = (cardIdx: number, row: number, col: number) => {
    if (localBingoWinner) return;
    const target = localCards[cardIdx];
    if (!target) return;
    const num = target.card.grid[row][col];
    if (num === null) return;

    if (!activeDrawnSet.has(num)) {
      soundService.error();
      setFeedback(`El número ${num} todavía no ha salido.`);
      return;
    }

    soundService.tap();
    setLocalCards((prev) =>
      prev.map((item, idx) => {
        if (idx !== cardIdx) return item;
        const nextMarked = item.card.marked.map((rArr, rIdx) =>
          rIdx === row ? rArr.map((v, cIdx) => (cIdx === col ? !v : v)) : rArr
        );
        return { ...item, card: { ...item.card, marked: nextMarked } };
      })
    );
  };

  const handleLocalClaimLine = (cardIdx: number) => {
    if (localBingoWinner || localLineWinner) return;
    const target = localCards[cardIdx];
    if (!target) return;

    let incompleteUnmarked = false;
    for (let r = 0; r < 3; r++) {
      let rowDrawn = true;
      let rowMarked = true;
      for (let c = 0; c < 9; c++) {
        const val = target.card.grid[r][c];
        if (val !== null) {
          if (!activeDrawnSet.has(val)) {
            rowDrawn = false;
            break;
          }
          if (!target.card.marked[r][c]) {
            rowMarked = false;
          }
        }
      }
      if (rowDrawn && rowMarked) {
        soundService.win();
        setLocalLineWinner(target.label);
        setLocalCards((prev) =>
          prev.map((item, idx) =>
            idx === cardIdx ? { ...item, hasLine: true, lineRow: r } : item
          )
        );
        setFeedback(`¡LÍNEA cantada en ${target.label} (fila ${r + 1})!`);
        return;
      }
      if (rowDrawn && !rowMarked) incompleteUnmarked = true;
    }

    soundService.error();
    setFeedback(
      incompleteUnmarked
        ? `Marca primero los 5 números cantados de una fila en ${target.label}.`
        : `${target.label} aún no completa ninguna fila.`
    );
  };

  const handleLocalClaimBingo = (cardIdx: number) => {
    if (localBingoWinner) return;
    const target = localCards[cardIdx];
    if (!target) return;

    let allDrawn = true;
    let allMarked = true;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 9; c++) {
        const val = target.card.grid[r][c];
        if (val !== null) {
          if (!activeDrawnSet.has(val)) {
            allDrawn = false;
            break;
          }
          if (!target.card.marked[r][c]) allMarked = false;
        }
      }
      if (!allDrawn) break;
    }

    if (!allDrawn) {
      soundService.error();
      setFeedback(`${target.label} todavía tiene números sin salir.`);
      return;
    }
    if (!allMarked) {
      soundService.error();
      setFeedback(`Marca los 15 números de ${target.label} antes de cantar Bingo.`);
      return;
    }

    soundService.win();
    setAutoDrawLocal(false);
    setLocalBingoWinner(target.label);
    setLocalCards((prev) =>
      prev.map((item, idx) => (idx === cardIdx ? { ...item, hasBingo: true } : item))
    );
    setFeedback(`¡BINGO! ${target.label} completó los 15 números en ${drawnNumbers.length} bolas.`);

    if (mode === 'solo') {
      const score = Math.max(100, 1000 - drawnNumbers.length * 8);
      const updated = storageService.updateStats((prev) => ({
        ...prev,
        bingo: {
          played: prev.bingo.played + 1,
          won: prev.bingo.won + 1,
          bestScore: Math.max(prev.bingo.bestScore, score),
        },
      }));
      onStatsChange(updated);
    }
  };

  const renderBingoGrid = (
    card: BingoCardDTO,
    onCellClick: (row: number, col: number) => void,
    winningLineRow: number | null,
    disabled: boolean
  ) => (
    <div className="grid grid-cols-9 gap-1 bg-neutral-200/70 dark:bg-neutral-800/70 p-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 select-none">
      {card.grid.map((rowArr, r) =>
        rowArr.map((num, c) => {
          const isBlank = num === null;
          const isMarked = !isBlank && card.marked[r][c];
          const isLineRow = winningLineRow === r && !isBlank;
          if (isBlank) {
            return (
              <div
                key={`${r}-${c}`}
                className="min-h-[42px] sm:min-h-[48px] rounded-lg bg-neutral-100/70 dark:bg-neutral-900/50 border border-neutral-200/70 dark:border-neutral-800/80"
              />
            );
          }
          return (
            <button
              key={`${r}-${c}`}
              type="button"
              disabled={disabled}
              onClick={() => onCellClick(r, c)}
              className={`relative min-h-[42px] sm:min-h-[48px] rounded-lg border font-mono-tabular text-xs sm:text-sm font-bold flex items-center justify-center transition-all active:scale-[0.94] ${
                isMarked
                  ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white shadow-sm'
                  : 'bg-white text-neutral-900 border-neutral-300 hover:border-neutral-500 dark:bg-[#171717] dark:text-neutral-100 dark:border-neutral-700 dark:hover:border-neutral-500'
              } ${
                isLineRow ? 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-[#121212]' : ''
              }`}
            >
              <span>{num}</span>
              {isMarked && (
                <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400 dark:bg-emerald-600" />
              )}
            </button>
          );
        })
      )}
    </div>
  );

  const renderBoard1to90 = () => (
    <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 sm:p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Panel de bolas (1–90)
        </span>
        <span className="font-mono-tabular text-xs font-semibold text-neutral-700 dark:text-neutral-300">
          {activeDrawnNumbers.length}/90
        </span>
      </div>
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => {
          const called = activeDrawnSet.has(n);
          const isLast = n === activeLastBall;
          return (
            <div
              key={n}
              className={`h-6 sm:h-7 rounded-md font-mono-tabular text-[10px] sm:text-xs font-bold flex items-center justify-center transition-colors ${
                isLast
                  ? 'bg-amber-400 text-neutral-950 ring-2 ring-neutral-950 dark:ring-white'
                  : called
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'bg-neutral-100 text-neutral-400 dark:bg-neutral-900 dark:text-neutral-600'
              }`}
            >
              {n}
            </div>
          );
        })}
      </div>
    </div>
  );

  if (isOnline && (!room || !onlineState || onlineState.phase === 'waiting')) {
    return (
      <OnlineRoomLobby
        gameId="bingo"
        gameName="Bingo 90 Bolas"
        subtitle="Sala compartida de 2 a 10 jugadores · Bombo sincronizado"
        connState={connState}
        room={room}
        errorMsg={errorMsg}
        onCreateRoom={createRoom}
        onJoinRoom={joinRoom}
        onLeaveRoom={leaveRoom}
        onStartRoom={startRoom}
      />
    );
  }

  const recentBalls = [...activeDrawnNumbers].slice(-6).reverse();

  if (isOnline && room && onlineState) {
    const isHost = onlineState.mySeat === onlineState.hostSeat;
    const isFinished = onlineState.phase === 'finished';
    const myMarked = getMarkedCount(onlineState.myCard);

    return (
      <div className="w-full h-full max-w-5xl mx-auto flex flex-col gap-2 py-2 px-2.5 sm:px-6 overflow-y-auto native-scroll">
        <OnlineRoomBar
          gameId="bingo"
          gameName="Bingo 90 Bolas"
          room={room}
          onLeaveRoom={leaveRoom}
        />
        <div
          className={`rounded-xl px-3 py-1.5 text-xs font-medium ${
            actionError
              ? 'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900'
              : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
          }`}
        >
          {actionError || onlineState.lastEventText}
        </div>

        {/* Caller & Recent Balls Bar */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 flex flex-col items-center justify-center shrink-0 shadow-sm">
              <span className="text-[9px] uppercase tracking-wider opacity-70">Bola</span>
              <span className="font-mono-tabular text-2xl font-extrabold leading-none">
                {activeLastBall ?? '—'}
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                <span className="font-mono-tabular">
                  {onlineState.drawnNumbers.length}/90 cantadas
                </span>
                {onlineState.lineWinnerSeat !== null && (
                  <>
                    <span>·</span>
                    <span className="text-amber-600 dark:text-amber-400">
                      Línea: J{onlineState.lineWinnerSeat + 1}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1 overflow-x-auto native-scroll">
                {recentBalls.slice(1).map((n) => (
                  <span
                    key={n}
                    className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0"
                  >
                    {n}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setAutoMark((v) => !v);
              }}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                autoMark
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                  : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-neutral-700 dark:text-neutral-200'
              }`}
            >
              Auto-marcar: {autoMark ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setShowBoardPanel((v) => !v);
              }}
              className="min-h-[40px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5"
            >
              <IconGrid className="w-3.5 h-3.5" />
              {showBoardPanel ? 'Ocultar 1–90' : 'Panel 1–90'}
            </button>

            {isHost && !isFinished && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    send({ type: 'bingo:toggle_auto' });
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-700 dark:text-neutral-200"
                >
                  {onlineState.autoDraw ? 'Bombo: Auto' : 'Bombo: Manual'}
                </button>
                <button
                  type="button"
                  disabled={onlineState.remainingCount === 0}
                  onClick={() => {
                    soundService.tap();
                    send({ type: 'bingo:draw_ball' });
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-40"
                >
                  Sacar bola
                </button>
              </>
            )}
          </div>
        </div>

        {/* Winner / Rematch Banner */}
        {isFinished && (
          <div className="rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-neutral-950 dark:text-white">
              <IconTrophy className="w-4 h-4 text-amber-500 shrink-0" />
              <span>{onlineState.lastEventText}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={onlineState.myRematchVoted}
                onClick={() => {
                  soundService.tap();
                  voteRematch();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50"
              >
                {onlineState.myRematchVoted
                  ? `Esperando (${onlineState.rematchVotes}/${onlineState.players.length})`
                  : 'Revancha'}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  leaveRoom();
                }}
                className="min-h-[40px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-200"
              >
                Salir
              </button>
            </div>
          </div>
        )}

        {/* My Card + Claim Actions */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs sm:text-sm font-bold text-neutral-950 dark:text-white">
              Tu cartón · Jugador {onlineState.mySeat + 1}
            </div>
            <div className="font-mono-tabular text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              {myMarked}/15 marcados
            </div>
          </div>

          {renderBingoGrid(
            onlineState.myCard,
            (r, c) => send({ type: 'bingo:toggle_mark', row: r, col: c }),
            onlineState.lineWinnerSeat === onlineState.mySeat
              ? onlineState.lineWinningRow
              : null,
            isFinished
          )}

          {!isFinished && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={onlineState.lineWinnerSeat !== null}
                onClick={() => {
                  soundService.tap();
                  send({ type: 'bingo:claim_line' });
                }}
                className="min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs sm:text-sm font-bold text-neutral-900 dark:text-white disabled:opacity-45 active:scale-[0.98]"
              >
                {onlineState.lineWinnerSeat !== null
                  ? `Línea cantada (J${onlineState.lineWinnerSeat + 1})`
                  : '¡Cantar Línea!'}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  send({ type: 'bingo:claim_bingo' });
                }}
                className="min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs sm:text-sm font-bold active:scale-[0.98]"
              >
                ¡Cantar Bingo!
              </button>
            </div>
          )}
        </div>

        {/* Optional 1-90 Board */}
        {showBoardPanel && renderBoard1to90()}

        {/* Players Strip (2-10 players) */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pb-2">
          {onlineState.players.map((p) => {
            const isMe = p.seat === onlineState.mySeat;
            return (
              <div
                key={p.seat}
                className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-xs ${
                  p.hasBingo
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30'
                    : isMe
                    ? 'border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-900'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      p.connected ? 'bg-emerald-500' : 'bg-neutral-400'
                    }`}
                  />
                  <span className="font-semibold text-neutral-900 dark:text-white truncate">
                    J{p.seat + 1}
                    {isMe ? ' (Tú)' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0 font-mono-tabular text-[11px] font-bold">
                  {p.hasBingo ? (
                    <span className="text-amber-600 dark:text-amber-400">BINGO</span>
                  ) : p.hasLine ? (
                    <span className="text-emerald-600 dark:text-emerald-400">Línea</span>
                  ) : (
                    <span className="text-neutral-500 dark:text-neutral-400">
                      {p.markedCount}/15
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ============================================================
  // SOLO & LOCAL (2-4 PLAYERS ON SAME DEVICE)
  // ============================================================

  return (
    <div className="w-full h-full max-w-5xl mx-auto flex flex-col gap-2.5 py-2 px-2.5 sm:px-6 overflow-y-auto native-scroll">
      {/* Top Setup + Caller Strip */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 flex flex-col items-center justify-center shrink-0 shadow-sm">
              <span className="text-[9px] uppercase tracking-wider opacity-70">Bola</span>
              <span className="font-mono-tabular text-2xl font-extrabold leading-none">
                {activeLastBall ?? '—'}
              </span>
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                {feedback}
              </div>
              <div className="flex items-center gap-1 overflow-x-auto native-scroll">
                <span className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400 mr-1 shrink-0">
                  {drawnNumbers.length}/90 ·
                </span>
                {recentBalls.slice(1).map((n) => (
                  <span
                    key={n}
                    className="w-6 h-6 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0"
                  >
                    {n}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {mode === 'solo' ? (
              <div className="inline-flex rounded-xl p-0.5 bg-neutral-100 dark:bg-neutral-800">
                {[1, 2, 3, 4].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      setSoloCardCount(cnt);
                      resetLocalMatch(cnt);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                      soloCardCount === cnt
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                        : 'text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {cnt} {cnt === 1 ? 'cartón' : 'cartones'}
                  </button>
                ))}
              </div>
            ) : (
              <div className="inline-flex rounded-xl p-0.5 bg-neutral-100 dark:bg-neutral-800">
                {[2, 3, 4].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      setLocalPlayerCount(cnt);
                      resetLocalMatch(cnt);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                      localPlayerCount === cnt
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                        : 'text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {cnt}J
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Drum Controls */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-neutral-100 dark:border-neutral-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={Boolean(localBingoWinner) || drum.length === 0}
              onClick={drawLocalBall}
              className="min-h-[42px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs sm:text-sm font-bold disabled:opacity-40 active:scale-[0.98]"
            >
              Sacar bola
            </button>

            <button
              type="button"
              disabled={Boolean(localBingoWinner) || drum.length === 0}
              onClick={() => {
                soundService.tap();
                setAutoDrawLocal((v) => !v);
              }}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold disabled:opacity-40 ${
                autoDrawLocal
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
              }`}
            >
              {autoDrawLocal ? 'Pausar bombo' : 'Auto-sacar'}
            </button>

            {autoDrawLocal && (
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  setFastSpeed((v) => !v);
                }}
                className="min-h-[42px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-200"
              >
                {fastSpeed ? 'Velocidad: Rápida' : 'Velocidad: Normal'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setAutoMark((v) => !v);
              }}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold ${
                autoMark
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
              }`}
            >
              Auto-marcar: {autoMark ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setShowBoardPanel((v) => !v);
              }}
              className="min-h-[42px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5"
            >
              <IconGrid className="w-3.5 h-3.5" />
              Panel 1–90
            </button>

            <button
              type="button"
              onClick={() => {
                soundService.tap();
                resetLocalMatch();
              }}
              className="min-h-[42px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5"
            >
              <IconRefresh className="w-3.5 h-3.5" />
              Nueva
            </button>
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      <div
        className={`grid gap-3 ${
          localCards.length === 1
            ? 'grid-cols-1 max-w-2xl mx-auto w-full'
            : 'grid-cols-1 lg:grid-cols-2'
        }`}
      >
        {localCards.map((item, idx) => {
          const markedCnt = getMarkedCount(item.card);
          return (
            <div
              key={item.id}
              className={`rounded-2xl border p-3 space-y-2.5 ${
                item.hasBingo
                  ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/20'
                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-neutral-950 dark:text-white">
                  <span>{item.label}</span>
                  {item.hasLine && (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs">
                      <IconCheck className="w-3.5 h-3.5" />
                      Línea
                    </span>
                  )}
                  {item.hasBingo && (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 text-xs">
                      <IconTrophy className="w-3.5 h-3.5" />
                      ¡BINGO!
                    </span>
                  )}
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  {markedCnt}/15
                </span>
              </div>

              {renderBingoGrid(
                item.card,
                (r, c) => handleLocalCellTap(idx, r, c),
                item.lineRow,
                Boolean(localBingoWinner)
              )}

              {!localBingoWinner && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={Boolean(localLineWinner)}
                    onClick={() => handleLocalClaimLine(idx)}
                    className="min-h-[42px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white disabled:opacity-45"
                  >
                    {localLineWinner ? `Línea (${localLineWinner})` : '¡Línea!'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLocalClaimBingo(idx)}
                    className="min-h-[42px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                  >
                    ¡Bingo!
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showBoardPanel && <div className="pb-2">{renderBoard1to90()}</div>}
    </div>
  );
};
