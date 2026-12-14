import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BingoCardDTO, BingoPublicState } from '../../../server/types';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { IconCheck, IconGrid, IconRefresh, IconTrophy } from '../../components/Icons';
import { formatBingoSpeechCallout } from './bingoSpeech';

type BingoMode = 'solo' | 'local' | 'online';
type LocalMatchPhase = 'setup' | 'playing' | 'finished';

const BINGO_STAKES = [10, 25, 50, 100] as const;
const SOLO_RIVAL_COUNT = 3;

interface BingoGameProps {
  mode: BingoMode;
  chips: number;
  onChipsChange: (next: number) => void;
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

function findCompletedRow(card: BingoCardDTO): number | null {
  for (let r = 0; r < 3; r++) {
    let ok = true;
    for (let c = 0; c < 9; c++) {
      if (card.grid[r][c] !== null && !card.marked[r][c]) {
        ok = false;
        break;
      }
    }
    if (ok) return r;
  }
  return null;
}

export const BingoGame: React.FC<BingoGameProps> = ({
  mode,
  chips,
  onChipsChange,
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

  const [localPhase, setLocalPhase] = useState<LocalMatchPhase>('setup');
  const [stake, setStake] = useState<number>(25);
  const [soloCardCount, setSoloCardCount] = useState<number>(2);
  const [localPlayerCount, setLocalPlayerCount] = useState<number>(2);
  const [drum, setDrum] = useState<number[]>(() =>
    shuffleArr(Array.from({ length: 90 }, (_, i) => i + 1))
  );
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  const [localCards, setLocalCards] = useState<LocalBingoCard[]>(() =>
    createCardsBatch(2, 'Cartón')
  );
  const [rivalCards, setRivalCards] = useState<LocalBingoCard[]>(() =>
    createCardsBatch(SOLO_RIVAL_COUNT, 'Sala')
  );
  const [localLineWinner, setLocalLineWinner] = useState<string | null>(null);
  const [localBingoWinner, setLocalBingoWinner] = useState<string | null>(null);
  const [autoDrawLocal, setAutoDrawLocal] = useState<boolean>(false);
  const [fastSpeed, setFastSpeed] = useState<boolean>(false);
  const [autoMark, setAutoMark] = useState<boolean>(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [showBoardPanel, setShowBoardPanel] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string>(
    'Elige tu apuesta y cambia los cartones que quieras antes de empezar.'
  );

  const lastAutoMarkedBallRef = useRef<number | null>(null);
  const lastOnlineBallRef = useRef<number | null>(null);
  const lastSpokenBallRef = useRef<number | null>(null);

  // Online Xoin settlement guards
  const debitedMatchRef = useRef<string>('');
  const creditedLineRef = useRef<string>('');
  const creditedBingoRef = useRef<string>('');
  const statsRecordedMatchRef = useRef<string>('');

  // Reset local setup cleanly
  const prepareLocalSetup = useCallback(
    (overrideCount?: number) => {
      const targetCount =
        overrideCount ?? (mode === 'local' ? localPlayerCount : soloCardCount);
      const prefix = mode === 'local' ? 'Jugador' : 'Cartón';
      setLocalPhase('setup');
      setDrum(shuffleArr(Array.from({ length: 90 }, (_, i) => i + 1)));
      setDrawnNumbers([]);
      setLocalCards(createCardsBatch(targetCount, prefix));
      setRivalCards(createCardsBatch(SOLO_RIVAL_COUNT, 'Sala'));
      setLocalLineWinner(null);
      setLocalBingoWinner(null);
      setAutoDrawLocal(false);
      setFeedback('Elige tu apuesta y cambia los cartones que quieras antes de empezar.');
      lastAutoMarkedBallRef.current = null;
      lastSpokenBallRef.current = null;
      soundService.stopSpeech();
    },
    [mode, localPlayerCount, soloCardCount]
  );

  // Update card count while preserving previously swapped cards when in setup
  const updateSetupCardCount = (nextCount: number) => {
    soundService.tap();
    if (mode === 'solo') setSoloCardCount(nextCount);
    else setLocalPlayerCount(nextCount);

    const prefix = mode === 'local' ? 'Jugador' : 'Cartón';
    setLocalCards((prev) => {
      const resized: LocalBingoCard[] = [];
      for (let i = 0; i < nextCount; i++) {
        if (prev[i]) {
          resized.push({
            ...prev[i],
            id: i,
            label: nextCount === 1 ? 'Tu cartón' : `${prefix} ${i + 1}`,
          });
        } else {
          resized.push({
            id: i,
            label: nextCount === 1 ? 'Tu cartón' : `${prefix} ${i + 1}`,
            card: createLocalBingoCard(),
            hasLine: false,
            lineRow: null,
            hasBingo: false,
          });
        }
      }
      return resized;
    });
  };

  // Swap one single card in setup phase
  const rerollSingleCard = (cardIdx: number) => {
    if (localPhase !== 'setup') return;
    soundService.tap();
    setLocalCards((prev) =>
      prev.map((item, idx) =>
        idx === cardIdx
          ? {
              ...item,
              card: createLocalBingoCard(),
              hasLine: false,
              lineRow: null,
              hasBingo: false,
            }
          : item
      )
    );
    setFeedback(`Cartón ${cardIdx + 1} renovado antes de apostar.`);
  };

  // Re-initialize on mode or restartNonce
  useEffect(() => {
    if (!isOnline) {
      prepareLocalSetup();
    } else {
      lastAutoMarkedBallRef.current = null;
      lastOnlineBallRef.current = null;
      lastSpokenBallRef.current = null;
    }
  }, [isOnline, mode, restartNonce, prepareLocalSetup]);

  useEffect(() => () => soundService.stopSpeech(), []);

  // Reset online refs when leaving room
  useEffect(() => {
    if (!isOnline || !room || !onlineState) {
      debitedMatchRef.current = '';
      creditedLineRef.current = '';
      creditedBingoRef.current = '';
      statsRecordedMatchRef.current = '';
      lastSpokenBallRef.current = null;
    }
  }, [isOnline, room, onlineState]);

  // Online Xoin deduction, prize payout, and stats
  useEffect(() => {
    if (!isOnline || !room || !onlineState) return;
    if (onlineState.matchId <= 0) return;

    const matchKey = `${room.roomCode}:${onlineState.matchId}`;
    const inMatch = onlineState.players.some((p) => p.seat === onlineState.mySeat);
    if (!inMatch) return;

    if (
      (onlineState.phase === 'playing' || onlineState.phase === 'finished') &&
      debitedMatchRef.current !== matchKey
    ) {
      debitedMatchRef.current = matchKey;
      const available = storageService.getChips();
      const paid = Math.min(available, onlineState.stake);
      if (paid > 0) {
        storageService.spendXoin(paid, 'Apuesta Bingo Online');
        onChipsChange(storageService.getChips());
      }
    }

    if (
      onlineState.lineWinnerSeat === onlineState.mySeat &&
      onlineState.linePrize > 0 &&
      creditedLineRef.current !== matchKey
    ) {
      creditedLineRef.current = matchKey;
      const next = storageService.addXoin(onlineState.linePrize, '¡Línea en Bingo Online!');
      onChipsChange(next);
      soundService.win();
    }

    if (
      onlineState.bingoWinnerSeat === onlineState.mySeat &&
      onlineState.bingoPrize > 0 &&
      creditedBingoRef.current !== matchKey
    ) {
      creditedBingoRef.current = matchKey;
      const next = storageService.addXoin(onlineState.bingoPrize, '¡BINGO Online!');
      onChipsChange(next);
      soundService.win();
    }

    if (onlineState.phase === 'finished' && statsRecordedMatchRef.current !== matchKey) {
      statsRecordedMatchRef.current = matchKey;
      const wonBingo = onlineState.bingoWinnerSeat === onlineState.mySeat;
      const myPrize =
        (onlineState.lineWinnerSeat === onlineState.mySeat ? onlineState.linePrize : 0) +
        (wonBingo ? onlineState.bingoPrize : 0);
      const updated = storageService.updateStats((prev) => ({
        ...prev,
        bingo: {
          played: prev.bingo.played + 1,
          won: prev.bingo.won + (wonBingo ? 1 : 0),
          bestScore: Math.max(prev.bingo.bestScore, myPrize),
        },
      }));
      onStatsChange(updated);
    }
  }, [isOnline, room, onlineState, onChipsChange, onStatsChange]);

  const activePlayerCardsCount = mode === 'local' ? localPlayerCount : soloCardCount;
  const totalRoomCardsCount =
    mode === 'solo' ? activePlayerCardsCount + SOLO_RIVAL_COUNT : activePlayerCardsCount;
  const localPot = totalRoomCardsCount * stake;
  const localLinePrize = Math.floor(localPot * 0.3);
  const localBingoPrize = localPot - localLinePrize;
  const localMyCost = mode === 'solo' ? activePlayerCardsCount * stake : stake;

  const startLocalMatch = () => {
    if (localPhase === 'playing') return;
    const paid = storageService.spendXoin(
      localMyCost,
      mode === 'solo' ? 'Apuesta Bingo' : 'Apuesta Bingo Local'
    );
    if (!paid) {
      soundService.error();
      setFeedback(`Necesitas ${localMyCost} Xoin en tu cartera para empezar.`);
      return;
    }
    onChipsChange(storageService.getChips());

    const initialDrum = shuffleArr(Array.from({ length: 90 }, (_, i) => i + 1));
    const firstBall = initialDrum.pop()!;
    soundService.step();
    setDrum(initialDrum);
    setDrawnNumbers([firstBall]);
    setLocalLineWinner(null);
    setLocalBingoWinner(null);
    setAutoDrawLocal(false);
    setLocalCards((prev) =>
      prev.map((c) => ({
        ...c,
        hasLine: false,
        lineRow: null,
        hasBingo: false,
        card: {
          ...c.card,
          marked: [Array(9).fill(false), Array(9).fill(false), Array(9).fill(false)],
        },
      }))
    );
    setRivalCards(createCardsBatch(SOLO_RIVAL_COUNT, 'Sala'));
    setLocalPhase('playing');
    lastSpokenBallRef.current = null;
    const firstCallout = formatBingoSpeechCallout(firstBall);
    setFeedback(`Bote de ${localPot} Xoin · Bola ${firstBall}: ${firstCallout.displayText}`);
    lastAutoMarkedBallRef.current = null;
  };

  // Update header metadata
  useEffect(() => {
    if (isOnline) {
      if (onlineState && onlineState.phase !== 'waiting') {
        onMetaChange(`${onlineState.drawnNumbers.length}/90 · Bote ${onlineState.pot} Xoin`);
      } else {
        onMetaChange('Online (2–10J)');
      }
      return;
    }
    if (localPhase === 'setup') {
      onMetaChange(`Preparación · ${localMyCost} Xoin`);
    } else {
      onMetaChange(`${drawnNumbers.length}/90 · Bote ${localPot} Xoin`);
    }
  }, [
    isOnline,
    onlineState,
    localPhase,
    localMyCost,
    localPot,
    drawnNumbers.length,
    onMetaChange,
  ]);

  const activeDrawnNumbers = isOnline ? onlineState?.drawnNumbers ?? [] : drawnNumbers;
  const activeDrawnSet = useMemo(() => new Set(activeDrawnNumbers), [activeDrawnNumbers]);
  const activeLastBall = isOnline
    ? onlineState?.lastBall ?? null
    : drawnNumbers.length > 0
    ? drawnNumbers[drawnNumbers.length - 1]
    : null;
  const activeCallout = useMemo(
    () => (activeLastBall !== null ? formatBingoSpeechCallout(activeLastBall) : null),
    [activeLastBall]
  );

  // Sound effect on new ball in Online mode
  useEffect(() => {
    if (!isOnline || !onlineState) return;
    if (onlineState.lastBall !== null && onlineState.lastBall !== lastOnlineBallRef.current) {
      lastOnlineBallRef.current = onlineState.lastBall;
      soundService.step();
    }
  }, [isOnline, onlineState]);

  // Voice announcement (full number + digit by digit, e.g. "treinta y tres, tres, tres")
  useEffect(() => {
    const isPlayingMatch = isOnline
      ? onlineState?.phase === 'playing'
      : localPhase === 'playing' && !localBingoWinner;

    if (!isPlayingMatch || activeLastBall === null) return;
    if (lastSpokenBallRef.current === activeLastBall) return;
    lastSpokenBallRef.current = activeLastBall;
    if (!voiceEnabled) return;

    const callout = formatBingoSpeechCallout(activeLastBall);
    soundService.speak(callout.spokenText);
  }, [isOnline, onlineState?.phase, localPhase, localBingoWinner, activeLastBall, voiceEnabled]);

  // Local auto-draw timer
  const drawLocalBall = useCallback(() => {
    if (isOnline || localPhase !== 'playing' || localBingoWinner) return;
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
      const callout = formatBingoSpeechCallout(ball);
      setFeedback(`Bola ${ball} · ${callout.displayText}`);
      return nextDrum;
    });
  }, [isOnline, localPhase, localBingoWinner]);

  useEffect(() => {
    if (isOnline || localPhase !== 'playing' || !autoDrawLocal || localBingoWinner) return;
    const ms = fastSpeed ? 1800 : 3200;
    const id = window.setInterval(drawLocalBall, ms);
    return () => window.clearInterval(id);
  }, [isOnline, localPhase, autoDrawLocal, fastSpeed, localBingoWinner, drawLocalBall]);

  // Mark Solo virtual hall rival cards and claim after a short human reaction window
  useEffect(() => {
    if (isOnline || mode !== 'solo' || localPhase !== 'playing' || localBingoWinner) return;
    if (activeDrawnNumbers.length === 0) return;

    setRivalCards((prev) =>
      prev.map((rCard) => ({
        ...rCard,
        card: {
          ...rCard.card,
          marked: rCard.card.grid.map((row, r) =>
            row.map((val, c) =>
              val !== null && activeDrawnSet.has(val) ? true : rCard.card.marked[r][c]
            )
          ),
        },
      }))
    );

    const timer = window.setTimeout(() => {
      setRivalCards((prevRivals) => {
        let lineClaimedName: string | null = null;
        let bingoClaimedName: string | null = null;

        const nextRivals = prevRivals.map((rCard) => {
          const updatedMarked = rCard.card.grid.map((row) =>
            row.map((val) => val !== null && activeDrawnSet.has(val))
          );
          const nextCardDto: BingoCardDTO = { grid: rCard.card.grid, marked: updatedMarked };
          const markedCnt = getMarkedCount(nextCardDto);
          let hasLine = rCard.hasLine;
          let lineRow = rCard.lineRow;
          let hasBingo = rCard.hasBingo;

          if (!localLineWinner && !lineClaimedName) {
            const rowIdx = findCompletedRow(nextCardDto);
            if (rowIdx !== null) {
              hasLine = true;
              lineRow = rowIdx;
              lineClaimedName = rCard.label;
            }
          }

          if (!bingoClaimedName && markedCnt === 15) {
            hasBingo = true;
            bingoClaimedName = rCard.label;
          }

          return {
            ...rCard,
            card: nextCardDto,
            hasLine,
            lineRow,
            hasBingo,
          };
        });

        if (lineClaimedName && !localLineWinner) {
          setLocalLineWinner(lineClaimedName);
          soundService.error();
          setFeedback(
            `¡LÍNEA de ${lineClaimedName}! Se llevó los ${localLinePrize} Xoin de la Línea.`
          );
        }

        if (bingoClaimedName) {
          setAutoDrawLocal(false);
          setLocalBingoWinner(bingoClaimedName);
          setLocalPhase('finished');
          soundService.error();
          setFeedback(
            `¡BINGO de ${bingoClaimedName}! La sala se llevó el premio de ${localBingoPrize} Xoin.`
          );
          const updated = storageService.updateStats((prev) => ({
            ...prev,
            bingo: {
              ...prev.bingo,
              played: prev.bingo.played + 1,
            },
          }));
          onStatsChange(updated);
        }

        return nextRivals;
      });
    }, 950);

    return () => window.clearTimeout(timer);
  }, [
    isOnline,
    mode,
    localPhase,
    localBingoWinner,
    localLineWinner,
    localLinePrize,
    localBingoPrize,
    activeDrawnNumbers.length,
    activeDrawnSet,
    onStatsChange,
  ]);

  // Optional auto-mark helper for both Local/Solo and Online
  useEffect(() => {
    if (!autoMark) return;
    if (!isOnline) {
      if (localPhase !== 'playing' || localBingoWinner || activeLastBall === null) return;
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
    localPhase,
    localBingoWinner,
    activeLastBall,
    activeDrawnSet,
    onlineState,
    send,
  ]);

  const handleLocalCellTap = (cardIdx: number, row: number, col: number) => {
    if (localPhase !== 'playing' || localBingoWinner) return;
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
    if (localPhase !== 'playing' || localBingoWinner || localLineWinner) return;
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
        const playerEarns = mode === 'solo' || cardIdx === 0;
        if (playerEarns) {
          const next = storageService.addXoin(localLinePrize, '¡Línea en Bingo!');
          onChipsChange(next);
          setFeedback(
            `¡LÍNEA cantada en ${target.label} (fila ${r + 1})! +${localLinePrize} Xoin.`
          );
        } else {
          setFeedback(`¡LÍNEA cantada en ${target.label} (fila ${r + 1})!`);
        }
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
    if (localPhase !== 'playing' || localBingoWinner) return;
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
    setLocalPhase('finished');
    setLocalCards((prev) =>
      prev.map((item, idx) => (idx === cardIdx ? { ...item, hasBingo: true } : item))
    );

    const playerEarns = mode === 'solo' || cardIdx === 0;
    if (playerEarns) {
      const next = storageService.addXoin(localBingoPrize, '¡BINGO!');
      onChipsChange(next);
      setFeedback(
        `¡BINGO! ${target.label} completó los 15 números en ${drawnNumbers.length} bolas (+${localBingoPrize} Xoin).`
      );
    } else {
      setFeedback(
        `¡BINGO! ${target.label} completó los 15 números en ${drawnNumbers.length} bolas.`
      );
    }

    if (mode === 'solo') {
      const updated = storageService.updateStats((prev) => ({
        ...prev,
        bingo: {
          played: prev.bingo.played + 1,
          won: prev.bingo.won + 1,
          bestScore: Math.max(prev.bingo.bestScore, localBingoPrize),
        },
      }));
      onStatsChange(updated);
    }
  };

  const renderBingoGrid = (
    card: BingoCardDTO,
    onCellClick: (row: number, col: number) => void,
    winningLineRow: number | null,
    disabled: boolean,
    compact = false
  ) => (
    <div className="grid grid-cols-9 gap-1 bg-neutral-200/70 dark:bg-neutral-800/70 p-1 rounded-xl border border-neutral-300 dark:border-neutral-700 select-none">
      {card.grid.map((rowArr, r) =>
        rowArr.map((num, c) => {
          const isBlank = num === null;
          const isMarked = !isBlank && card.marked[r][c];
          const isLineRow = winningLineRow === r && !isBlank;
          const cellSize = compact
            ? 'min-h-[26px] sm:min-h-[30px] text-[10px] sm:text-xs'
            : 'min-h-[34px] sm:min-h-[42px] text-xs sm:text-sm';
          if (isBlank) {
            return (
              <div
                key={`${r}-${c}`}
                className={`${cellSize} rounded-lg bg-neutral-100/70 dark:bg-neutral-900/50 border border-neutral-200/70 dark:border-neutral-800/80`}
              />
            );
          }
          return (
            <button
              key={`${r}-${c}`}
              type="button"
              disabled={disabled}
              onClick={() => onCellClick(r, c)}
              className={`relative ${cellSize} rounded-lg border font-mono-tabular font-bold flex items-center justify-center transition-all active:scale-[0.94] ${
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
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => setShowBoardPanel(false)}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3.5 sm:p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2.5 gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
              Panel de bolas (1–90)
            </span>
            <span className="font-mono-tabular text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              {activeDrawnNumbers.length}/90
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowBoardPanel(false)}
            className="min-h-[32px] px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200"
          >
            Cerrar
          </button>
        </div>
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => {
            const called = activeDrawnSet.has(n);
            const isLast = n === activeLastBall;
            return (
              <div
                key={n}
                className={`h-7 sm:h-8 rounded-md font-mono-tabular text-[11px] sm:text-xs font-bold flex items-center justify-center transition-colors ${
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
    </div>
  );

  // ============================================================
  // ONLINE WAITING LOBBY (2-10 PLAYERS)
  // ============================================================

  if (isOnline && (!room || !onlineState || onlineState.phase === 'waiting')) {
    const isLobbyHost = Boolean(
      room && onlineState && room.mySeat === onlineState.hostSeat
    );
    const currentStake = onlineState?.stake ?? 25;
    const hasEnoughXoin = chips >= currentStake;

    const bingoLobbyExtra =
      room && onlineState ? (
        <div className="space-y-3 pt-1 border-t border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-neutral-500 dark:text-neutral-400">
              Tu cartera:{' '}
              <strong className="font-mono-tabular text-neutral-950 dark:text-white">
                {chips.toLocaleString('es-ES')} Xoin
              </strong>
            </span>
            {chips < 10 && (
              <button
                type="button"
                onClick={() => {
                  soundService.win();
                  onChipsChange(storageService.claimRescueXoin('Rescate Bingo'));
                }}
                className="px-2.5 py-1 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-bold"
              >
                +50 Xoin
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              <span>Apuesta por cartón</span>
              {!isLobbyHost && <span>Solo anfitrión</span>}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {BINGO_STAKES.map((val) => {
                const active = currentStake === val;
                return (
                  <button
                    key={val}
                    type="button"
                    disabled={!isLobbyHost}
                    onClick={() => {
                      soundService.tap();
                      send({ type: 'bingo:set_stake', stake: val });
                    }}
                    className={`min-h-[36px] rounded-xl font-mono-tabular text-xs font-bold border transition-colors ${
                      active
                        ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                        : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                    } disabled:opacity-65`}
                  >
                    {val} Xoin
                  </button>
                );
              })}
            </div>
            <div className="rounded-xl bg-neutral-100 dark:bg-neutral-900 px-3 py-2 flex items-center justify-between text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
              <span>Bote: {onlineState.pot} Xoin</span>
              <span className="font-mono-tabular">
                Línea 30% ({onlineState.linePrize}) · Bingo 70% ({onlineState.bingoPrize})
              </span>
            </div>
          </div>

          {!hasEnoughXoin && (
            <div className="rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Te faltan {currentStake - chips} Xoin para esta apuesta.
            </div>
          )}

          {/* Individual Card Preview & Swap before starting */}
          <div className="space-y-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-neutral-900 dark:text-white">
                Tu cartón asignado (J{onlineState.mySeat + 1})
              </span>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  send({ type: 'bingo:reroll_card' });
                }}
                className="min-h-[34px] px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[11px] font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.97]"
              >
                <IconRefresh className="w-3.5 h-3.5" />
                Cambiar cartón
              </button>
            </div>
            {renderBingoGrid(onlineState.myCard, () => {}, null, true, true)}
          </div>
        </div>
      ) : null;

    return (
      <OnlineRoomLobby
        gameId="bingo"
        gameName="Bingo 90 Bolas"
        subtitle="Sala compartida de 2 a 10 jugadores · Bote real en Xoin"
        connState={connState}
        room={room}
        errorMsg={errorMsg || actionError}
        onCreateRoom={createRoom}
        onJoinRoom={joinRoom}
        onLeaveRoom={leaveRoom}
        onStartRoom={() => {
          if (!hasEnoughXoin) {
            soundService.error();
            storageService.spendXoin(currentStake, 'Entrada Bingo Online');
            return;
          }
          startRoom();
        }}
        lobbyExtra={bingoLobbyExtra}
      />
    );
  }

  const recentBalls = [...activeDrawnNumbers].slice(-6).reverse();

  // ============================================================
  // ONLINE MATCH (PLAYING / FINISHED)
  // ============================================================

  if (isOnline && room && onlineState) {
    const isHost = onlineState.mySeat === onlineState.hostSeat;
    const isFinished = onlineState.phase === 'finished';
    const myMarked = getMarkedCount(onlineState.myCard);

    return (
      <div className="w-full h-full max-w-5xl mx-auto flex flex-col justify-between gap-1.5 py-1.5 px-2.5 sm:px-6 overflow-hidden">
        <div className="shrink-0 space-y-1">
          <OnlineRoomBar
            gameId="bingo"
            gameName="Bingo 90 Bolas"
            room={room}
            onLeaveRoom={leaveRoom}
          />

          {/* Pot & Status Bar */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 font-semibold text-neutral-800 dark:text-neutral-200">
              <span className="font-mono-tabular">Bote: {onlineState.pot} Xoin</span>
              <span className="text-neutral-400">·</span>
              <span className="font-mono-tabular text-neutral-600 dark:text-neutral-300">
                Línea {onlineState.linePrize} · Bingo {onlineState.bingoPrize}
              </span>
            </div>
            <span
              className={`font-medium truncate max-w-full ${
                actionError ? 'text-red-600 dark:text-red-400' : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {actionError || onlineState.lastEventText}
            </span>
          </div>
        </div>

        {/* Caller & Recent Balls Bar */}
        <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2 sm:p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 flex flex-col items-center justify-center shrink-0 shadow-sm">
              <span className="text-[9px] uppercase tracking-wider opacity-70">Bola</span>
              <span className="font-mono-tabular text-2xl font-extrabold leading-none">
                {activeLastBall ?? '—'}
              </span>
            </div>
            <div className="space-y-1">
              {activeCallout && (
                <div className="text-xs sm:text-sm font-bold text-neutral-950 dark:text-white">
                  {activeCallout.displayText}
                </div>
              )}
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
                setVoiceEnabled((prev) => {
                  const next = !prev;
                  if (!next) soundService.stopSpeech();
                  else if (activeCallout) soundService.speak(activeCallout.spokenText);
                  return next;
                });
              }}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                voiceEnabled
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                  : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-neutral-700 dark:text-neutral-200'
              }`}
            >
              Voz: {voiceEnabled ? 'ON' : 'OFF'}
            </button>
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
            <div className="flex flex-wrap items-center gap-2">
              {chips < 10 && (
                <button
                  type="button"
                  onClick={() => {
                    soundService.win();
                    onChipsChange(storageService.claimRescueXoin('Rescate Bingo'));
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-bold text-neutral-900 dark:text-white"
                >
                  +50 Xoin
                </button>
              )}
              <button
                type="button"
                disabled={onlineState.myRematchVoted || chips < onlineState.stake}
                onClick={() => {
                  soundService.tap();
                  voteRematch();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50"
              >
                {onlineState.myRematchVoted
                  ? `Esperando (${onlineState.rematchVotes}/${onlineState.players.length})`
                  : chips < onlineState.stake
                  ? `Faltan Xoin (${onlineState.stake})`
                  : `Revancha (${onlineState.stake} Xoin)`}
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
        <div className="flex-1 min-h-0 flex flex-col justify-center">
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 sm:p-3 space-y-2 max-w-2xl w-full mx-auto">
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
                  className="min-h-[40px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs sm:text-sm font-bold text-neutral-900 dark:text-white disabled:opacity-45 active:scale-[0.98]"
                >
                  {onlineState.lineWinnerSeat !== null
                    ? `Línea cantada (J${onlineState.lineWinnerSeat + 1})`
                    : `¡Cantar Línea! (${onlineState.linePrize} Xoin)`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    send({ type: 'bingo:claim_bingo' });
                  }}
                  className="min-h-[40px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs sm:text-sm font-bold active:scale-[0.98]"
                >
                  ¡Cantar Bingo! ({onlineState.bingoPrize} Xoin)
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Optional 1-90 Board */}
        {showBoardPanel && renderBoard1to90()}

        {/* Players Strip (2-10 players) */}
        <div className="shrink-0 flex overflow-x-auto sm:grid sm:grid-cols-5 gap-1.5 pb-0.5 native-scroll">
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
  // SOLO & LOCAL (SETUP PHASE WITH STAKES + INDIVIDUAL CARD SWAP)
  // ============================================================

  if (localPhase === 'setup') {
    const canAfford = chips >= localMyCost;
    return (
      <div className="w-full h-full max-w-5xl mx-auto flex flex-col gap-2 py-1.5 px-2.5 sm:px-6 overflow-hidden">
        <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 sm:p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white">
                {mode === 'solo' ? 'Sala de Bingo · Solitario' : 'Bingo Local (2–4 Jugadores)'}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                {mode === 'solo'
                  ? `Compites con ${SOLO_RIVAL_COUNT} cartones virtuales de sala. Cambia tus cartones antes de apostar.`
                  : 'Elige cuántos jugadores participan, apuesta y personaliza cada cartón antes de empezar.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-xl bg-neutral-100 dark:bg-neutral-900 px-3 py-1.5 font-mono-tabular text-xs font-bold text-neutral-950 dark:text-white">
                Cartera: {chips.toLocaleString('es-ES')} Xoin
              </span>
              {chips < 10 && (
                <button
                  type="button"
                  onClick={() => {
                    soundService.win();
                    onChipsChange(storageService.claimRescueXoin('Rescate Bingo'));
                  }}
                  className="min-h-[34px] px-3 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                >
                  +50 Xoin
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-neutral-100 dark:border-neutral-800">
            {/* Stake selector */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Apuesta por cartón
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {BINGO_STAKES.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      setStake(val);
                    }}
                    className={`min-h-[38px] rounded-xl font-mono-tabular text-xs font-bold border transition-colors ${
                      stake === val
                        ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                        : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {val} Xoin
                  </button>
                ))}
              </div>
            </div>

            {/* Card / Player count selector */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {mode === 'solo' ? 'Tus cartones en sala' : 'Jugadores en mesa'}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(mode === 'solo' ? [1, 2, 3, 4] : [2, 3, 4]).map((cnt) => {
                  const active =
                    mode === 'solo' ? soloCardCount === cnt : localPlayerCount === cnt;
                  return (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => updateSetupCardCount(cnt)}
                      className={`min-h-[38px] rounded-xl text-xs font-bold border transition-colors ${
                        active
                          ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                          : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {mode === 'solo' ? `${cnt} ${cnt === 1 ? 'cartón' : 'cart.'}` : `${cnt}J`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Pot Summary + Start Match CTA */}
          <div className="rounded-xl bg-neutral-100 dark:bg-neutral-900 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <div className="font-bold text-neutral-950 dark:text-white font-mono-tabular">
                Bote total: {localPot} Xoin ({totalRoomCardsCount} cartones × {stake} Xoin)
              </div>
              <div className="text-neutral-600 dark:text-neutral-300 font-mono-tabular">
                Línea (30%): {localLinePrize} Xoin · Bingo (70%): {localBingoPrize} Xoin
              </div>
            </div>

            <button
              type="button"
              onClick={startLocalMatch}
              className={`min-h-[44px] px-5 rounded-xl text-xs sm:text-sm font-bold transition-transform active:scale-[0.98] ${
                canAfford
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'bg-neutral-300 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-400'
              }`}
            >
              Apostar {localMyCost} Xoin y empezar
            </button>
          </div>
        </div>

        {/* Individual Cards Preview with Individual Swap Button */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto native-scroll grid gap-2 sm:gap-3 content-start ${
            localCards.length === 1
              ? 'grid-cols-1 max-w-2xl mx-auto w-full'
              : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {localCards.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs sm:text-sm font-bold text-neutral-950 dark:text-white">
                  {item.label}
                  {mode === 'local' && idx === 0 ? ' (Tu cartera)' : ''}
                </div>
                <button
                  type="button"
                  onClick={() => rerollSingleCard(idx)}
                  className="min-h-[32px] px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.97]"
                >
                  <IconRefresh className="w-3.5 h-3.5" />
                  Cambiar cartón
                </button>
              </div>
              {renderBingoGrid(item.card, () => {}, null, true, localCards.length > 1)}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ============================================================
  // SOLO & LOCAL (PLAYING / FINISHED)
  // ============================================================

  return (
    <div className="w-full h-full max-w-5xl mx-auto flex flex-col justify-between gap-1.5 py-1.5 px-2.5 sm:px-6 overflow-hidden">
      {/* Pot & Prizes Strip */}
      <div className="shrink-0 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-mono-tabular font-bold text-neutral-950 dark:text-white">
          Bote: {localPot} Xoin ({stake} Xoin/cartón)
        </div>
        <div className="font-mono-tabular text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
          Línea: {localLinePrize} Xoin · Bingo: {localBingoPrize} Xoin
        </div>
      </div>

      {/* Top Caller Strip */}
      <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2 sm:p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 flex flex-col items-center justify-center shrink-0 shadow-sm">
              <span className="text-[9px] uppercase tracking-wider opacity-70">Bola</span>
              <span className="font-mono-tabular text-2xl font-extrabold leading-none">
                {activeLastBall ?? '—'}
              </span>
            </div>
            <div className="min-w-0 space-y-1 flex-1">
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
                setVoiceEnabled((prev) => {
                  const next = !prev;
                  if (!next) soundService.stopSpeech();
                  else if (activeCallout) soundService.speak(activeCallout.spokenText);
                  return next;
                });
              }}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold ${
                voiceEnabled
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
              }`}
            >
              Voz: {voiceEnabled ? 'ON' : 'OFF'}
            </button>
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
                prepareLocalSetup();
              }}
              className="min-h-[42px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5"
            >
              <IconRefresh className="w-3.5 h-3.5" />
              Nueva partida
            </button>
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      <div
        className={`flex-1 min-h-0 overflow-y-auto native-scroll grid gap-2 content-start sm:content-center ${
          localCards.length === 1
            ? 'grid-cols-1 max-w-2xl mx-auto w-full'
            : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {localCards.map((item, idx) => {
          const markedCnt = getMarkedCount(item.card);
          return (
            <div
              key={item.id}
              className={`rounded-2xl border p-2 sm:p-2.5 space-y-1.5 ${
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
                Boolean(localBingoWinner),
                localCards.length > 1
              )}

              {!localBingoWinner && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(localLineWinner)}
                    onClick={() => handleLocalClaimLine(idx)}
                    className="min-h-[36px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white disabled:opacity-45"
                  >
                    {localLineWinner
                      ? `Línea (${localLineWinner})`
                      : `¡Línea! (${localLinePrize} Xoin)`}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLocalClaimBingo(idx)}
                    className="min-h-[36px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                  >
                    ¡Bingo! ({localBingoPrize} Xoin)
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Solo Virtual Hall Rivals Progress */}
      {mode === 'solo' && (
        <div className="shrink-0 grid grid-cols-3 gap-1.5">
          {rivalCards.map((rc) => (
            <div
              key={rc.id}
              className={`rounded-xl border px-2.5 py-1.5 flex items-center justify-between text-xs ${
                rc.hasBingo
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30'
                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717]'
              }`}
            >
              <span className="font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                {rc.label}
              </span>
              <span className="font-mono-tabular text-[11px] font-bold text-neutral-500 dark:text-neutral-400">
                {rc.hasBingo
                  ? 'BINGO'
                  : rc.hasLine
                  ? 'Línea'
                  : `${getMarkedCount(rc.card)}/15`}
              </span>
            </div>
          ))}
        </div>
      )}

      {showBoardPanel && renderBoard1to90()}
    </div>
  );
};
