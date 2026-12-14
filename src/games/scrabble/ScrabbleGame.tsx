import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ScrabblePlacedTileDTO,
  ScrabblePlacementInput,
  ScrabbleTileDTO,
} from '../../../server/types';
import {
  SCRABBLE_BOARD_BONUS,
  SCRABBLE_BONUS_LABEL,
  SPANISH_SCRABBLE_LETTERS,
  createEmptyScrabbleBoard,
  evaluateScrabbleMove,
  getDisplayLetter,
  shuffleScrabbleBag,
} from '../../../server/scrabbleLogic';
import { DictionaryData } from '../../services/dictionaryService';
import { SuiteStats, storageService } from '../../services/storageService';
import { soundService } from '../../services/soundService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type ScrabbleMode = 'ai' | 'online';

interface ScrabbleGameProps {
  mode: ScrabbleMode;
  dictionary: DictionaryData | null;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface DraftPlacement {
  row: number;
  col: number;
  tile: ScrabbleTileDTO;
  assignedLetter?: string;
}

function findBestAIScrabbleMove(
  board: (ScrabblePlacedTileDTO | null)[][],
  rack: ScrabbleTileDTO[],
  dict: DictionaryData
): ScrabblePlacementInput[] | null {
  if (!dict || dict.allWords.length === 0 || rack.length === 0) return null;

  const rackLetterCounts = new Map<string, ScrabbleTileDTO[]>();
  const blanks: ScrabbleTileDTO[] = [];
  for (const t of rack) {
    if (t.letter === '*') blanks.push(t);
    else {
      const list = rackLetterCounts.get(t.letter) || [];
      list.push(t);
      rackLetterCounts.set(t.letter, list);
    }
  }

  let boardHasTiles = false;
  const anchors: { row: number; col: number; letter: string }[] = [];
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const cell = board[r][c];
      if (cell) {
        boardHasTiles = true;
        anchors.push({ row: r, col: c, letter: getDisplayLetter(cell.tile) });
      }
    }
  }

  const canBuildWordFromRack = (
    word: string,
    fixedIdx: number | null,
    fixedLetter: string | null
  ): { tile: ScrabbleTileDTO; assignedLetter?: string }[] | null => {
    const usedIds = new Set<string>();
    const result: { tile: ScrabbleTileDTO; assignedLetter?: string }[] = [];
    for (let i = 0; i < word.length; i++) {
      if (i === fixedIdx && word[i] === fixedLetter) continue;
      const ch = word[i];
      const pool = rackLetterCounts.get(ch) || [];
      const avail = pool.find((t) => !usedIds.has(t.id));
      if (avail) {
        usedIds.add(avail.id);
        result.push({ tile: avail });
      } else {
        const blk = blanks.find((b) => !usedIds.has(b.id));
        if (!blk) return null;
        usedIds.add(blk.id);
        result.push({ tile: blk, assignedLetter: ch });
      }
    }
    return result;
  };

  let bestMove: ScrabblePlacementInput[] | null = null;
  let bestScore = -1;
  let checked = 0;

  if (!boardHasTiles) {
    for (const w of dict.allWords) {
      if (w.length < 2 || w.length > 7) continue;
      const built = canBuildWordFromRack(w, null, null);
      if (!built) continue;
      const startCol = Math.max(0, 7 - Math.floor(w.length / 2));
      const placements: ScrabblePlacementInput[] = built.map((b, idx) => ({
        row: 7,
        col: startCol + idx,
        tileId: b.tile.id,
        assignedLetter: b.assignedLetter,
      }));
      const ev = evaluateScrabbleMove(board, rack, placements, 1, dict.allSet);
      if (ev.valid && ev.score > bestScore) {
        bestScore = ev.score;
        bestMove = placements;
      }
      checked++;
      if (checked > 160) break;
    }
    return bestMove;
  }

  // Shuffle anchors slightly for variety
  const shuffledAnchors = [...anchors].sort(() => Math.random() - 0.5).slice(0, 26);

  for (const anchor of shuffledAnchors) {
    if (checked > 220) break;
    for (const w of dict.allWords) {
      if (w.length < 2 || w.length > 7) continue;
      const idx = w.indexOf(anchor.letter);
      if (idx < 0) continue;

      const built = canBuildWordFromRack(w, idx, anchor.letter);
      if (!built) continue;

      for (const horiz of [true, false]) {
        const sr = horiz ? anchor.row : anchor.row - idx;
        const sc = horiz ? anchor.col - idx : anchor.col;
        const er = horiz ? sr : sr + w.length - 1;
        const ec = horiz ? sc + w.length - 1 : sc;
        if (sr < 0 || sc < 0 || er >= 15 || ec >= 15) continue;

        const placements: ScrabblePlacementInput[] = [];
        let bCursor = 0;
        let conflict = false;
        for (let k = 0; k < w.length; k++) {
          const rr = horiz ? sr : sr + k;
          const cc = horiz ? sc + k : sc;
          if (k === idx) continue;
          if (board[rr][cc] !== null) {
            conflict = true;
            break;
          }
          const b = built[bCursor++];
          placements.push({
            row: rr,
            col: cc,
            tileId: b.tile.id,
            assignedLetter: b.assignedLetter,
          });
        }
        if (conflict || placements.length === 0) continue;

        const ev = evaluateScrabbleMove(board, rack, placements, 1, dict.allSet);
        checked++;
        if (ev.valid && ev.score > bestScore) {
          bestScore = ev.score;
          bestMove = placements;
        }
        if (checked > 220) break;
      }
      if (checked > 220) break;
    }
  }

  return bestMove;
}

export const ScrabbleGame: React.FC<ScrabbleGameProps> = ({
  mode,
  dictionary,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  // Solo state
  const [soloBoard, setSoloBoard] = useState<(ScrabblePlacedTileDTO | null)[][]>(() =>
    createEmptyScrabbleBoard()
  );
  const [soloRacks, setSoloRacks] = useState<[ScrabbleTileDTO[], ScrabbleTileDTO[]]>([[], []]);
  const [soloBag, setSoloBag] = useState<ScrabbleTileDTO[]>([]);
  const [soloScores, setSoloScores] = useState<[number, number]>([0, 0]);
  const [soloTurn, setSoloTurn] = useState<0 | 1>(0);
  const [soloPasses, setSoloPasses] = useState<number>(0);
  const [soloPhase, setSoloPhase] = useState<'playing' | 'finished'>('playing');
  const [soloWinner, setSoloWinner] = useState<0 | 1 | 'draw' | null>(null);
  const [soloSummary, setSoloSummary] = useState<string>('Coloca una palabra en el centro (★)');

  // Interactive rack / board draft state
  const [selectedRackTileId, setSelectedRackTileId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftPlacement[]>([]);
  const [swapMode, setSwapMode] = useState<boolean>(false);
  const [swapIds, setSwapIds] = useState<Set<string>>(new Set());
  const [pendingBlankCell, setPendingBlankCell] = useState<{
    row: number;
    col: number;
    tile: ScrabbleTileDTO;
  } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [roundNonce, setRoundNonce] = useState<number>(0);
  const recordedOnlineRef = useRef<string | null>(null);

  const online = useOnlineRoom({
    gameId: 'scrabble',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const initSolo = useCallback(() => {
    const bag = shuffleScrabbleBag();
    const r0 = bag.splice(0, 7);
    const r1 = bag.splice(0, 7);
    setSoloBoard(createEmptyScrabbleBoard());
    setSoloRacks([r0, r1]);
    setSoloBag(bag);
    setSoloScores([0, 0]);
    setSoloTurn(0);
    setSoloPasses(0);
    setSoloPhase('playing');
    setSoloWinner(null);
    setSoloSummary('Empiezas tú desde la casilla central (★)');
    setDrafts([]);
    setSelectedRackTileId(null);
    setSwapMode(false);
    setSwapIds(new Set());
    setLocalError(null);
    setRoundNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (mode !== 'online') initSolo();
  }, [mode, restartNonce, initSolo]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  const onlineState =
    mode === 'online' && online.room?.snapshot.gameId === 'scrabble'
      ? online.room.snapshot.state
      : null;

  const activeBoard = onlineState ? onlineState.board : soloBoard;
  const activeRack = onlineState ? onlineState.myRack : soloRacks[0];
  const activeScores = onlineState ? onlineState.scores : soloScores;
  const activeTurn = onlineState ? onlineState.turnSeat : soloTurn;
  const activeBagCount = onlineState ? onlineState.bagCount : soloBag.length;
  const activePhase = onlineState ? onlineState.phase : soloPhase;
  const myOnlineSeat = online.room?.mySeat ?? 0;
  const isMyTurn =
    activePhase === 'playing' && (mode === 'online' ? activeTurn === myOnlineSeat : soloTurn === 0);

  // Clear drafts whenever turn or board changes
  useEffect(() => {
    setDrafts([]);
    setSelectedRackTileId(null);
    setSwapMode(false);
    setSwapIds(new Set());
    setPendingBlankCell(null);
  }, [activeTurn, activeScores[0], activeScores[1], activeBagCount]);

  useEffect(() => {
    if (mode === 'online') {
      onMetaChange(
        onlineState
          ? `Sala ${online.room?.roomCode} · ${activeScores[0]}–${activeScores[1]}`
          : 'Online (2J) · Español'
      );
    } else {
      onMetaChange(`Vs IA · Tú ${soloScores[0]} – IA ${soloScores[1]}`);
    }
  }, [mode, onlineState, online.room?.roomCode, activeScores, soloScores, onMetaChange]);

  // Solo AI turn
  useEffect(() => {
    if (mode !== 'ai' || soloPhase !== 'playing' || soloTurn !== 1 || !dictionary) return;
    const timer = window.setTimeout(() => {
      const move = findBestAIScrabbleMove(soloBoard, soloRacks[1], dictionary);
      if (move && move.length > 0) {
        const ev = evaluateScrabbleMove(soloBoard, soloRacks[1], move, 1, dictionary.allSet);
        if (ev.valid) {
          const nextBoard = soloBoard.map((row) => [...row]);
          const usedIds = new Set(ev.placed.map((p) => p.tile.id));
          for (const p of ev.placed) {
            nextBoard[p.row][p.col] = { row: p.row, col: p.col, tile: p.tile, bySeat: 1 };
          }
          const bagCopy = [...soloBag];
          const nextAiRack = soloRacks[1].filter((t) => !usedIds.has(t.id));
          const draw = Math.min(7 - nextAiRack.length, bagCopy.length);
          if (draw > 0) nextAiRack.push(...bagCopy.splice(0, draw));

          const nextScores: [number, number] = [soloScores[0], soloScores[1] + ev.score];
          setSoloBoard(nextBoard);
          setSoloRacks([soloRacks[0], nextAiRack]);
          setSoloBag(bagCopy);
          setSoloPasses(0);
          setSoloSummary(`IA jugó ${ev.words.map((w) => w.word).join('+')} (+${ev.score} pts)`);

          if (nextAiRack.length === 0 && bagCopy.length === 0) {
            const p0Rem = soloRacks[0].reduce((a, t) => a + t.points, 0);
            nextScores[1] += p0Rem;
            nextScores[0] = Math.max(0, nextScores[0] - p0Rem);
            setSoloScores(nextScores);
            setSoloPhase('finished');
            const w = nextScores[0] > nextScores[1] ? 0 : nextScores[1] > nextScores[0] ? 1 : 'draw';
            setSoloWinner(w);
            if (w === 0) {
              soundService.win();
              storageService.addXoin(25, 'Victoria en Scrabble');
            } else if (w === 'draw') {
              storageService.addXoin(5, 'Empate en Scrabble');
            }
            onStatsChange(
              storageService.updateStats((st) => ({
                ...st,
                scrabble: {
                  played: st.scrabble.played + 1,
                  won: st.scrabble.won + (w === 0 ? 1 : 0),
                  bestScore: Math.max(st.scrabble.bestScore, nextScores[0]),
                },
              }))
            );
            return;
          }

          soundService.step();
          setSoloScores(nextScores);
          setSoloTurn(0);
          return;
        }
      }

      // If no move, swap if bag >= 2 else pass
      if (soloBag.length >= 2 && soloRacks[1].length >= 2) {
        const bagCopy = [...soloBag];
        const aiRack = [...soloRacks[1]];
        const swapped = aiRack.splice(0, Math.min(3, bagCopy.length));
        const drawn = bagCopy.splice(0, swapped.length);
        aiRack.push(...drawn);
        bagCopy.push(...swapped);
        for (let i = bagCopy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [bagCopy[i], bagCopy[j]] = [bagCopy[j], bagCopy[i]];
        }
        setSoloRacks([soloRacks[0], aiRack]);
        setSoloBag(bagCopy);
        setSoloPasses((p) => p + 1);
        setSoloSummary(`IA cambió ${swapped.length} fichas`);
        setSoloTurn(0);
      } else {
        const nextPasses = soloPasses + 1;
        setSoloPasses(nextPasses);
        setSoloSummary('IA pasó turno');
        if (nextPasses >= 4) {
          const r0 = soloRacks[0].reduce((a, t) => a + t.points, 0);
          const r1 = soloRacks[1].reduce((a, t) => a + t.points, 0);
          const finalScores: [number, number] = [
            Math.max(0, soloScores[0] - r0),
            Math.max(0, soloScores[1] - r1),
          ];
          setSoloScores(finalScores);
          setSoloPhase('finished');
          const w = finalScores[0] > finalScores[1] ? 0 : finalScores[1] > finalScores[0] ? 1 : 'draw';
          setSoloWinner(w);
          if (w === 0) {
            soundService.win();
            storageService.addXoin(25, 'Victoria en Scrabble');
          } else if (w === 'draw') {
            storageService.addXoin(5, 'Empate en Scrabble');
          }
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              scrabble: {
                played: st.scrabble.played + 1,
                won: st.scrabble.won + (w === 0 ? 1 : 0),
                bestScore: Math.max(st.scrabble.bestScore, finalScores[0]),
              },
            }))
          );
        } else {
          setSoloTurn(0);
        }
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [mode, soloPhase, soloTurn, dictionary, soloBoard, soloRacks, soloBag, soloScores, soloPasses, onStatsChange]);

  // Online stats
  useEffect(() => {
    if (!onlineState || onlineState.phase !== 'finished' || !online.room) return;
    const key = `${online.room.roomCode}-${onlineState.scores[0]}-${onlineState.scores[1]}`;
    if (recordedOnlineRef.current === key) return;
    recordedOnlineRef.current = key;
    const myIdx = online.room.mySeat === 0 ? 0 : 1;
    const won = onlineState.winnerSeat === online.room.mySeat;
    if (won) {
      soundService.win();
      storageService.addXoin(25, 'Victoria Scrabble Online');
    } else {
      soundService.step();
      if (onlineState.winnerSeat === 'draw') {
        storageService.addXoin(5, 'Empate Scrabble Online');
      }
    }
    onStatsChange(
      storageService.updateStats((st) => ({
        ...st,
        scrabble: {
          played: st.scrabble.played + 1,
          won: st.scrabble.won + (won ? 1 : 0),
          bestScore: Math.max(st.scrabble.bestScore, onlineState.scores[myIdx]),
        },
      }))
    );
  }, [onlineState, online.room, onStatsChange]);

  const draftUsedIds = useMemo(() => new Set(drafts.map((d) => d.tile.id)), [drafts]);
  const draftByCoord = useMemo(() => {
    const m = new Map<string, DraftPlacement>();
    for (const d of drafts) m.set(`${d.row},${d.col}`, d);
    return m;
  }, [drafts]);

  const liveEval = useMemo(() => {
    if (drafts.length === 0 || !dictionary) return null;
    const placements: ScrabblePlacementInput[] = drafts.map((d) => ({
      row: d.row,
      col: d.col,
      tileId: d.tile.id,
      assignedLetter: d.assignedLetter,
    }));
    return evaluateScrabbleMove(activeBoard, activeRack, placements, myOnlineSeat, dictionary.allSet);
  }, [drafts, dictionary, activeBoard, activeRack, myOnlineSeat]);

  const turnTimer = useTurnTimer({
    enabled: mode === 'ai' && soloPhase === 'playing',
    isTurnActive: soloPhase === 'playing' && soloTurn === 0,
    turnKey: `${soloTurn}-${soloScores[0]}-${soloScores[1]}-${soloBag.length}-${soloPasses}`,
    strikeKey: 'player',
    durationSec: 120,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (soloPhase !== 'playing' || soloTurn !== 0) return;
      soundService.step();
      setDrafts([]);
      setSwapMode(false);
      setSwapIds(new Set());
      setPendingBlankCell(null);
      setSoloSummary('Tiempo agotado · Turno de la IA');
      setSoloTurn(1);
    },
    onForfeit: () => {
      if (soloPhase !== 'playing') return;
      soundService.error();
      setDrafts([]);
      setSwapMode(false);
      setSwapIds(new Set());
      setPendingBlankCell(null);
      setSoloPhase('finished');
      setSoloWinner(1);
      setSoloSummary('2 turnos sin jugar · Victoria para la IA');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          scrabble: {
            played: st.scrabble.played + 1,
            won: st.scrabble.won,
            bestScore: Math.max(st.scrabble.bestScore, soloScores[0]),
          },
        }))
      );
    },
  });

  if (mode === 'online' && (!online.room || online.room.playerCount < 2)) {
    return (
      <OnlineRoomLobby
        gameId="scrabble"
        gameName="Scrabble"
        subtitle="Palabras cruzadas en español · Sala para 2 jugadores"
        connState={online.connState}
        room={online.room}
        errorMsg={online.errorMsg}
        onCreateRoom={online.createRoom}
        onJoinRoom={online.joinRoom}
        onLeaveRoom={online.leaveRoom}
      />
    );
  }

  const handleBoardCellClick = (r: number, c: number) => {
    if (!isMyTurn || activePhase !== 'playing' || swapMode) return;
    setLocalError(null);
    online.clearActionError();

    // Clicking an existing draft returns it to rack
    const existingDraft = draftByCoord.get(`${r},${c}`);
    if (existingDraft) {
      soundService.tap();
      setDrafts((prev) => prev.filter((d) => !(d.row === r && d.col === c)));
      setSelectedRackTileId(existingDraft.tile.id);
      return;
    }

    if (activeBoard[r][c] !== null) return;

    // Pick selected tile or first available rack tile
    const availableRack = activeRack.filter((t) => !draftUsedIds.has(t.id));
    const chosen = availableRack.find((t) => t.id === selectedRackTileId) || availableRack[0];
    if (!chosen) return;

    if (chosen.letter === '*') {
      soundService.tap();
      setPendingBlankCell({ row: r, col: c, tile: chosen });
      return;
    }

    soundService.tap();
    setDrafts((prev) => [...prev, { row: r, col: c, tile: chosen }]);
    const remaining = availableRack.filter((t) => t.id !== chosen.id);
    setSelectedRackTileId(remaining[0]?.id ?? null);
  };

  const assignBlankLetter = (letter: string) => {
    if (!pendingBlankCell) return;
    soundService.tap();
    const { row, col, tile } = pendingBlankCell;
    setDrafts((prev) => [...prev, { row, col, tile, assignedLetter: letter }]);
    setPendingBlankCell(null);
    const available = activeRack.filter((t) => !draftUsedIds.has(t.id) && t.id !== tile.id);
    setSelectedRackTileId(available[0]?.id ?? null);
  };

  const submitPlay = () => {
    if (!isMyTurn || drafts.length === 0) return;
    const placements: ScrabblePlacementInput[] = drafts.map((d) => ({
      row: d.row,
      col: d.col,
      tileId: d.tile.id,
      assignedLetter: d.assignedLetter,
    }));

    if (mode === 'online') {
      online.sendAction({ type: 'scrabble:play', placements });
      return;
    }

    if (!dictionary) return;
    const ev = evaluateScrabbleMove(soloBoard, soloRacks[0], placements, 0, dictionary.allSet);
    if (!ev.valid) {
      soundService.error();
      setLocalError(ev.error || 'Jugada inválida.');
      return;
    }

    const nextBoard = soloBoard.map((row) => [...row]);
    const usedIds = new Set(ev.placed.map((p) => p.tile.id));
    for (const p of ev.placed) {
      nextBoard[p.row][p.col] = { row: p.row, col: p.col, tile: p.tile, bySeat: 0 };
    }
    const bagCopy = [...soloBag];
    const nextMyRack = soloRacks[0].filter((t) => !usedIds.has(t.id));
    const draw = Math.min(7 - nextMyRack.length, bagCopy.length);
    if (draw > 0) nextMyRack.push(...bagCopy.splice(0, draw));

    const nextScores: [number, number] = [soloScores[0] + ev.score, soloScores[1]];
    setSoloBoard(nextBoard);
    setSoloRacks([nextMyRack, soloRacks[1]]);
    setSoloBag(bagCopy);
    setSoloPasses(0);
    setSoloSummary(`Tú: ${ev.words.map((w) => w.word).join('+')} (+${ev.score} pts)`);
    setDrafts([]);

    if (nextMyRack.length === 0 && bagCopy.length === 0) {
      const p1Rem = soloRacks[1].reduce((a, t) => a + t.points, 0);
      nextScores[0] += p1Rem;
      nextScores[1] = Math.max(0, nextScores[1] - p1Rem);
      setSoloScores(nextScores);
      setSoloPhase('finished');
      const w = nextScores[0] > nextScores[1] ? 0 : nextScores[1] > nextScores[0] ? 1 : 'draw';
      setSoloWinner(w);
      if (w === 0) {
        soundService.win();
        storageService.addXoin(25, 'Victoria en Scrabble');
      } else if (w === 'draw') {
        storageService.addXoin(5, 'Empate en Scrabble');
      }
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          scrabble: {
            played: st.scrabble.played + 1,
            won: st.scrabble.won + (w === 0 ? 1 : 0),
            bestScore: Math.max(st.scrabble.bestScore, nextScores[0]),
          },
        }))
      );
      return;
    }

    soundService.win();
    setSoloScores(nextScores);
    setSoloTurn(1);
  };

  const confirmSwap = () => {
    const ids = Array.from(swapIds);
    if (ids.length === 0 || activeBagCount === 0) return;
    if (mode === 'online') {
      online.sendAction({ type: 'scrabble:swap', tileIds: ids });
      return;
    }
    const bagCopy = [...soloBag];
    const myRack = soloRacks[0].filter((t) => !swapIds.has(t.id));
    const swappedOut = soloRacks[0].filter((t) => swapIds.has(t.id));
    const drawn = bagCopy.splice(0, swappedOut.length);
    myRack.push(...drawn);
    bagCopy.push(...swappedOut);
    for (let i = bagCopy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bagCopy[i], bagCopy[j]] = [bagCopy[j], bagCopy[i]];
    }
    setSoloRacks([myRack, soloRacks[1]]);
    setSoloBag(bagCopy);
    setSoloPasses((p) => p + 1);
    setSoloSummary(`Cambiaste ${swappedOut.length} fichas`);
    setSwapMode(false);
    setSwapIds(new Set());
    soundService.step();
    setSoloTurn(1);
  };

  const handlePass = () => {
    if (!isMyTurn) return;
    soundService.tap();
    if (mode === 'online') {
      online.sendAction({ type: 'scrabble:pass' });
      return;
    }
    const nextPasses = soloPasses + 1;
    setSoloPasses(nextPasses);
    setSoloSummary('Pasaste turno');
    setDrafts([]);
    if (nextPasses >= 4) {
      const r0 = soloRacks[0].reduce((a, t) => a + t.points, 0);
      const r1 = soloRacks[1].reduce((a, t) => a + t.points, 0);
      const finalScores: [number, number] = [
        Math.max(0, soloScores[0] - r0),
        Math.max(0, soloScores[1] - r1),
      ];
      setSoloScores(finalScores);
      setSoloPhase('finished');
      const w = finalScores[0] > finalScores[1] ? 0 : finalScores[1] > finalScores[0] ? 1 : 'draw';
      setSoloWinner(w);
      if (w === 0) {
        soundService.win();
        storageService.addXoin(25, 'Victoria en Scrabble');
      } else if (w === 'draw') {
        storageService.addXoin(5, 'Empate en Scrabble');
      }
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          scrabble: {
            played: st.scrabble.played + 1,
            won: st.scrabble.won + (w === 0 ? 1 : 0),
            bestScore: Math.max(st.scrabble.bestScore, finalScores[0]),
          },
        }))
      );
    } else {
      setSoloTurn(1);
    }
  };

  const myScore = mode === 'online' ? activeScores[myOnlineSeat === 0 ? 0 : 1] : soloScores[0];
  const oppScore = mode === 'online' ? activeScores[myOnlineSeat === 0 ? 1 : 0] : soloScores[1];
  const displayError = online.actionError || localError;
  const winnerVal = onlineState ? onlineState.winnerSeat : soloWinner;

  return (
    <div className="w-full h-full flex flex-col overflow-hidden px-2 sm:px-5 py-1 gap-1.5 max-w-6xl mx-auto">
      {mode === 'online' && online.room && (
        <div className="w-full shrink-0">
          <OnlineRoomBar
            gameId="scrabble"
            gameName="Scrabble"
            room={online.room}
            onLeaveRoom={online.leaveRoom}
          />
        </div>
      )}

      {/* Split Workspace: 15x15 Board + Side HUD & Rack */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_280px] lg:grid-cols-[minmax(0,1fr)_310px] gap-2 overflow-hidden">
        {/* 15x15 Scrabble Board */}
        <div
          className="flex-1 min-h-0 w-full flex items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="aspect-square rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-200 dark:bg-neutral-800 p-0.5 sm:p-1 shadow-sm"
            style={{ width: 'min(100cqw, 100cqh)' }}
          >
            <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] grid-rows-[repeat(15,minmax(0,1fr))] gap-[1px] sm:gap-[2px] w-full h-full">
            {Array.from({ length: 225 }, (_, i) => {
              const r = Math.floor(i / 15);
              const c = i % 15;
              const fixed = activeBoard[r][c];
              const draft = draftByCoord.get(`${r},${c}`);
              const tile = fixed?.tile ?? draft?.tile ?? null;
              const bonus = SCRABBLE_BOARD_BONUS[r][c];

              const bonusStyle =
                bonus === 'TW'
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/65 dark:text-rose-200'
                  : bonus === 'DW' || bonus === 'STAR'
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                  : bonus === 'TL'
                  ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/65 dark:text-sky-200'
                  : bonus === 'DL'
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'bg-white dark:bg-[#141414] text-neutral-400';

              return (
                <button
                  key={i}
                  type="button"
                  disabled={!isMyTurn || activePhase !== 'playing' || (Boolean(fixed) && !draft)}
                  onClick={() => handleBoardCellClick(r, c)}
                  className={`relative rounded-[3px] flex items-center justify-center select-none transition-colors ${
                    fixed
                      ? 'bg-amber-50 dark:bg-neutral-100 text-neutral-950 font-bold border border-amber-300/80 dark:border-white'
                      : draft
                      ? 'bg-neutral-900 text-white dark:bg-amber-300 dark:text-neutral-950 font-bold ring-1 ring-neutral-950 dark:ring-white'
                      : bonusStyle
                  }`}
                >
                  {tile ? (
                    <>
                      <span className="text-[10px] sm:text-xs font-extrabold leading-none">
                        {draft ? (draft.assignedLetter || getDisplayLetter(tile)) : getDisplayLetter(tile)}
                      </span>
                      <span className="hidden sm:block absolute bottom-[1px] right-[2px] text-[7px] font-mono-tabular leading-none opacity-75">
                        {tile.points}
                      </span>
                    </>
                  ) : bonus ? (
                    <span className="text-[7px] sm:text-[8px] font-bold leading-none tracking-tighter">
                      {SCRABBLE_BONUS_LABEL[bonus]}
                    </span>
                  ) : null}
                </button>
              );
            })}
            </div>
          </div>
        </div>

        {/* Right / Bottom: Scores + Timer + Rack + Actions */}
        <div className="shrink-0 md:h-full flex flex-col justify-between gap-1.5">
          <div className="space-y-1.5">
            {mode === 'ai' && (
              <TurnTimerBar timer={turnTimer} label="Tu turno · Forma una palabra" compact />
            )}

            {/* Score Strip */}
            <div className="grid grid-cols-3 gap-1 text-xs">
              <div
                className={`rounded-xl border px-2 py-1 flex items-center justify-between ${
                  activePhase === 'playing' && isMyTurn
                    ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#171717]'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white/75 dark:bg-[#171717]/75'
                }`}
              >
                <span className="font-semibold text-neutral-800 dark:text-neutral-200">Tú</span>
                <span className="font-mono-tabular font-bold text-sm text-neutral-950 dark:text-white">
                  {myScore}
                </span>
              </div>

              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/75 dark:bg-[#171717]/75 px-1.5 py-0.5 text-center flex flex-col justify-center">
                <span className="font-mono-tabular text-[10px] text-neutral-500 dark:text-neutral-400">
                  Bolsa: {activeBagCount}
                </span>
                <span className="text-[10px] font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                  {activePhase === 'finished'
                    ? winnerVal === 'draw'
                      ? 'Empate'
                      : (mode === 'online' ? winnerVal === myOnlineSeat : winnerVal === 0)
                      ? '¡Ganaste!'
                      : 'Fin'
                    : isMyTurn
                    ? 'Tu turno'
                    : mode === 'online'
                    ? 'Rival'
                    : 'IA...'}
                </span>
              </div>

              <div
                className={`rounded-xl border px-2 py-1 flex items-center justify-between ${
                  activePhase === 'playing' && !isMyTurn
                    ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#171717]'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white/75 dark:bg-[#171717]/75'
                }`}
              >
                <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                  {mode === 'online' ? 'Rival' : 'IA'}
                </span>
                <span className="font-mono-tabular font-bold text-sm text-neutral-950 dark:text-white">
                  {oppScore}
                </span>
              </div>
            </div>

            {/* Status / Validation feedback */}
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 px-2.5 py-1 text-center text-[11px] font-medium truncate">
              {displayError ? (
                <span className="text-red-600 dark:text-red-400 font-semibold">{displayError}</span>
              ) : liveEval ? (
                liveEval.valid ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    {liveEval.words.map((w) => w.word).join(' + ')} · +{liveEval.score} pts
                  </span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-400">{liveEval.error}</span>
                )
              ) : (
                <span className="text-neutral-500 dark:text-neutral-400">
                  {onlineState?.lastWordSummary ?? soloSummary}
                </span>
              )}
            </div>
          </div>

          {/* Rack & Action Bar */}
          {activePhase === 'finished' ? (
            <div className="w-full">
              {mode === 'online' && onlineState ? (
                <button
                  type="button"
                  disabled={onlineState.myRematchVoted}
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'room:rematch' });
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold disabled:opacity-50"
                >
                  {onlineState.myRematchVoted
                    ? `Esperando revancha (${onlineState.rematchVotes}/2)...`
                    : `Jugar revancha (${onlineState.rematchVotes}/2)`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    initSolo();
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
                >
                  Nueva partida de Scrabble
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              {/* Player 7-Tile Rack */}
              <div className="flex items-center justify-center gap-1">
                {activeRack.map((tile) => {
                  const placedInDraft = draftUsedIds.has(tile.id);
                  const isSelected = swapMode ? swapIds.has(tile.id) : selectedRackTileId === tile.id;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={!isMyTurn || (!swapMode && placedInDraft)}
                      onClick={() => {
                        soundService.tap();
                        if (swapMode) {
                          setSwapIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(tile.id)) next.delete(tile.id);
                            else next.add(tile.id);
                            return next;
                          });
                        } else {
                          setSelectedRackTileId(tile.id);
                        }
                      }}
                      className={`relative h-9 w-9 sm:h-10 sm:w-10 rounded-xl border font-bold flex items-center justify-center transition-all ${
                        placedInDraft
                          ? 'opacity-25 border-dashed border-neutral-300 dark:border-neutral-700'
                          : isSelected
                          ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white -translate-y-0.5 shadow-sm'
                          : 'bg-white dark:bg-[#171717] text-neutral-950 dark:text-white border-neutral-300 dark:border-neutral-700 hover:border-neutral-500'
                      }`}
                    >
                      <span className="text-sm">{tile.letter === '*' ? '★' : tile.letter}</span>
                      <span className="absolute bottom-1 right-1 text-[8px] font-mono-tabular opacity-70 leading-none">
                        {tile.points}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Control Buttons */}
              {swapMode ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSwapMode(false);
                      setSwapIds(new Set());
                    }}
                    className="min-h-[38px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={swapIds.size === 0 || swapIds.size > activeBagCount}
                    onClick={confirmSwap}
                    className="min-h-[38px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold disabled:opacity-40"
                  >
                    Cambiar ({swapIds.size})
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-4 md:grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!isMyTurn || drafts.length === 0}
                    onClick={() => {
                      soundService.tap();
                      setDrafts([]);
                      setLocalError(null);
                    }}
                    className="min-h-[38px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200 disabled:opacity-40"
                  >
                    Retirar
                  </button>
                  <button
                    type="button"
                    disabled={!isMyTurn || activeBagCount === 0}
                    onClick={() => {
                      soundService.tap();
                      setDrafts([]);
                      setSwapMode(true);
                    }}
                    className="min-h-[38px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200 disabled:opacity-40"
                  >
                    Cambiar
                  </button>
                  <button
                    type="button"
                    disabled={!isMyTurn}
                    onClick={handlePass}
                    className="min-h-[38px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200 disabled:opacity-40"
                  >
                    Pasar
                  </button>
                  <button
                    type="button"
                    disabled={!isMyTurn || drafts.length === 0}
                    onClick={submitPlay}
                    className="min-h-[38px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold disabled:opacity-40"
                  >
                    Jugar{liveEval?.valid ? ` +${liveEval.score}` : ''}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Blank Wildcard Letter Picker */}
      {pendingBlankCell && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingBlankCell(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-4 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-bold text-neutral-950 dark:text-white text-center">
              Elige letra para el comodín
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {SPANISH_SCRABBLE_LETTERS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => assignBlankLetter(ch)}
                  className="h-9 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111111] text-xs font-bold text-neutral-950 dark:text-white hover:bg-neutral-900 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950"
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
