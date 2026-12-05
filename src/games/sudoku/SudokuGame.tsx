import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { HINT_COST_XOIN, storageService, SuiteStats } from '../../services/storageService';
import { generateSudoku, SudokuDifficulty } from './sudokuEngine';
import { formatSeconds } from '../../components/SidebarContent';
import { IconEraser, IconLightbulb, IconPencil, IconRefresh, IconUndo } from '../../components/Icons';
import { useContainerSize } from '../../hooks/useContainerSize';

interface SudokuSavedState {
  difficulty: SudokuDifficulty;
  puzzle: number[];
  solution: number[];
  board: number[];
  notes: number[][];
  seconds: number;
  hintsLeft: number;
  completed: boolean;
}

interface SudokuGameProps {
  difficulty: SudokuDifficulty;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

export const SudokuGame: React.FC<SudokuGameProps> = ({
  difficulty,
  restartNonce,
  stats,
  onStatsChange,
  onMetaChange,
}) => {
  const [puzzle, setPuzzle] = useState<number[]>(() => Array(81).fill(0));
  const [solution, setSolution] = useState<number[]>(() => Array(81).fill(0));
  const [board, setBoard] = useState<number[]>(() => Array(81).fill(0));
  const [notes, setNotes] = useState<number[][]>(() => Array.from({ length: 81 }, () => []));
  const [history, setHistory] = useState<{ board: number[]; notes: number[][] }[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [showConflicts, setShowConflicts] = useState(true);
  const [hintsLeft, setHintsLeft] = useState(3);
  const [seconds, setSeconds] = useState(0);
  const [completed, setCompleted] = useState(false);
  const boardBoxRef = useRef<HTMLDivElement>(null);
  const boardBoxSize = useContainerSize(boardBoxRef);

  const stateKey = `sudoku_${difficulty}`;

  const createNewGame = useCallback(() => {
    const gen = generateSudoku(difficulty);
    const freshNotes = Array.from({ length: 81 }, () => []);
    setPuzzle(gen.puzzle);
    setSolution(gen.solution);
    setBoard([...gen.puzzle]);
    setNotes(freshNotes);
    setHistory([]);
    setSelected(null);
    setHintsLeft(3);
    setSeconds(0);
    setCompleted(false);
    storageService.saveGameState<SudokuSavedState>(stateKey, {
      difficulty,
      puzzle: gen.puzzle,
      solution: gen.solution,
      board: [...gen.puzzle],
      notes: freshNotes,
      seconds: 0,
      hintsLeft: 3,
      completed: false,
    });
  }, [difficulty, stateKey]);

  useEffect(() => {
    const saved = storageService.loadGameState<SudokuSavedState>(stateKey);
    if (saved && saved.puzzle?.length === 81 && !saved.completed) {
      setPuzzle(saved.puzzle);
      setSolution(saved.solution);
      setBoard(saved.board);
      setNotes(saved.notes || Array.from({ length: 81 }, () => []));
      setSeconds(saved.seconds || 0);
      setHintsLeft(saved.hintsLeft ?? 3);
      setCompleted(false);
      setHistory([]);
      setSelected(null);
    } else {
      createNewGame();
    }
  }, [stateKey, createNewGame]);

  useEffect(() => {
    if (restartNonce > 0) {
      soundService.tap();
      createNewGame();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restartNonce]);

  // Timer
  useEffect(() => {
    if (completed || puzzle.every((v) => v === 0)) return;
    const id = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [completed, puzzle]);

  // Autosave
  useEffect(() => {
    if (puzzle.every((v) => v === 0)) return;
    storageService.saveGameState<SudokuSavedState>(stateKey, {
      difficulty,
      puzzle,
      solution,
      board,
      notes,
      seconds,
      hintsLeft,
      completed,
    });
  }, [stateKey, difficulty, puzzle, solution, board, notes, seconds, hintsLeft, completed]);

  useEffect(() => {
    onMetaChange(`${formatSeconds(seconds)} · Pista ${HINT_COST_XOIN} Xoin`);
  }, [seconds, onMetaChange]);

  const conflicts = useMemo(() => {
    const bad = new Set<number>();
    if (!showConflicts) return bad;
    for (let i = 0; i < 81; i++) {
      const val = board[i];
      if (val === 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      for (let k = 0; k < 9; k++) {
        const ri = r * 9 + k;
        if (ri !== i && board[ri] === val) bad.add(i);
        const ci = k * 9 + c;
        if (ci !== i && board[ci] === val) bad.add(i);
      }
      const br = Math.floor(r / 3) * 3;
      const bc = Math.floor(c / 3) * 3;
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          const bi = (br + dr) * 9 + (bc + dc);
          if (bi !== i && board[bi] === val) bad.add(i);
        }
      }
    }
    return bad;
  }, [board, showConflicts]);

  const checkCompletion = useCallback(
    (nextBoard: number[]) => {
      if (nextBoard.every((v, idx) => v !== 0 && v === solution[idx])) {
        setCompleted(true);
        soundService.win();
        const reward = difficulty === 'easy' ? 15 : difficulty === 'medium' ? 20 : 30;
        storageService.addXoin(reward, 'Sudoku completado');
        const updated = storageService.updateStats((prev) => {
          const s = { ...prev.sudoku };
          if (difficulty === 'easy') {
            s.completedEasy += 1;
            s.bestTimeEasy = s.bestTimeEasy === null ? seconds : Math.min(s.bestTimeEasy, seconds);
          } else if (difficulty === 'medium') {
            s.completedMedium += 1;
            s.bestTimeMedium =
              s.bestTimeMedium === null ? seconds : Math.min(s.bestTimeMedium, seconds);
          } else {
            s.completedHard += 1;
            s.bestTimeHard = s.bestTimeHard === null ? seconds : Math.min(s.bestTimeHard, seconds);
          }
          return { ...prev, sudoku: s };
        });
        onStatsChange(updated);
      }
    },
    [solution, difficulty, seconds, onStatsChange]
  );

  const pushHistory = useCallback(() => {
    setHistory((prev) => [
      ...prev.slice(-30),
      { board: [...board], notes: notes.map((n) => [...n]) },
    ]);
  }, [board, notes]);

  const inputDigit = useCallback(
    (num: number) => {
      if (completed || selected === null || puzzle[selected] !== 0) return;
      pushHistory();
      if (notesMode) {
        soundService.tap();
        const nextNotes = notes.map((n) => [...n]);
        const idx = nextNotes[selected].indexOf(num);
        if (idx >= 0) nextNotes[selected].splice(idx, 1);
        else nextNotes[selected].push(num);
        nextNotes[selected].sort((a, b) => a - b);
        setNotes(nextNotes);
      } else {
        soundService.step();
        const nextBoard = [...board];
        nextBoard[selected] = num;
        const nextNotes = notes.map((n, i) => (i === selected ? [] : [...n]));
        setBoard(nextBoard);
        setNotes(nextNotes);
        checkCompletion(nextBoard);
      }
    },
    [completed, selected, puzzle, pushHistory, notesMode, notes, board, checkCompletion]
  );

  const eraseCell = useCallback(() => {
    if (completed || selected === null || puzzle[selected] !== 0) return;
    if (board[selected] === 0 && notes[selected].length === 0) return;
    pushHistory();
    soundService.tap();
    const nextBoard = [...board];
    nextBoard[selected] = 0;
    const nextNotes = notes.map((n, i) => (i === selected ? [] : [...n]));
    setBoard(nextBoard);
    setNotes(nextNotes);
  }, [completed, selected, puzzle, board, notes, pushHistory]);

  const undo = () => {
    if (completed || history.length === 0) return;
    soundService.tap();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBoard(prev.board);
    setNotes(prev.notes);
  };

  const useHint = () => {
    if (completed) return;
    const candidates: number[] = [];
    if (selected !== null && board[selected] !== solution[selected]) {
      candidates.push(selected);
    } else {
      for (let i = 0; i < 81; i++) {
        if (board[i] !== solution[i]) candidates.push(i);
      }
    }
    if (candidates.length === 0) return;
    if (!storageService.spendXoin(HINT_COST_XOIN, 'Pista Sudoku')) {
      soundService.error();
      return;
    }
    const targetIdx = candidates[Math.floor(Math.random() * candidates.length)];
    pushHistory();
    soundService.win();
    const nextBoard = [...board];
    nextBoard[targetIdx] = solution[targetIdx];
    const nextNotes = notes.map((n, i) => (i === targetIdx ? [] : [...n]));
    setBoard(nextBoard);
    setNotes(nextNotes);
    setSelected(targetIdx);
    setHintsLeft((h) => Math.max(0, h - 1));
    checkCompletion(nextBoard);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (completed) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT') return;
      if (e.key >= '1' && e.key <= '9') {
        inputDigit(parseInt(e.key, 10));
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        eraseCell();
      } else if (e.key === 'n' || e.key === 'N') {
        setNotesMode((v) => !v);
      } else if (selected !== null) {
        const r = Math.floor(selected / 9);
        const c = selected % 9;
        if (e.key === 'ArrowUp') setSelected(((r + 8) % 9) * 9 + c);
        if (e.key === 'ArrowDown') setSelected(((r + 1) % 9) * 9 + c);
        if (e.key === 'ArrowLeft') setSelected(r * 9 + ((c + 8) % 9));
        if (e.key === 'ArrowRight') setSelected(r * 9 + ((c + 1) % 9));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [completed, inputDigit, eraseCell, selected]);

  const selRow = selected !== null ? Math.floor(selected / 9) : -1;
  const selCol = selected !== null ? selected % 9 : -1;
  const selBox = selected !== null ? Math.floor(selRow / 3) * 3 + Math.floor(selCol / 3) : -1;
  const selVal = selected !== null ? board[selected] : 0;

  const boardPx =
    boardBoxSize.width > 0 && boardBoxSize.height > 0
      ? Math.max(176, Math.min(410, Math.floor(Math.min(boardBoxSize.width, boardBoxSize.height) - 4)))
      : 280;

  return (
    <div className="w-full h-full max-w-lg mx-auto flex flex-col justify-between py-1 sm:py-2 px-2 sm:px-4 overflow-y-auto native-scroll">
      {/* Timer & conflict toggle */}
      <div className="shrink-0 flex items-center justify-between py-1 px-1">
        <div className="font-mono-tabular text-sm font-bold text-neutral-950 dark:text-white">
          {formatSeconds(seconds)}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowConflicts((v) => !v)}
            className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium border transition-colors ${
              showConflicts
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
            }`}
          >
            {showConflicts ? 'Errores visibles' : 'Sin aviso'}
          </button>
        </div>
      </div>

      {/* 9x9 Grid */}
      <div
        ref={boardBoxRef}
        className="flex-1 w-full flex items-center justify-center min-h-0 overflow-hidden my-0.5"
      >
        <div
          style={{ width: `${boardPx}px`, height: `${boardPx}px` }}
          className="shrink-0 bg-neutral-950 dark:bg-neutral-300 p-[2px] rounded-xl grid grid-cols-9 grid-rows-9 shadow-sm"
        >
          {board.map((val, idx) => {
            const r = Math.floor(idx / 9);
            const c = idx % 9;
            const box = Math.floor(r / 3) * 3 + Math.floor(c / 3);
            const isFixed = puzzle[idx] !== 0;
            const isSel = selected === idx;
            const isRelated = selected !== null && (r === selRow || c === selCol || box === selBox);
            const isSameNum = selVal !== 0 && val === selVal && !isSel;
            const isConflict = conflicts.has(idx);

            const borderRight =
              c === 2 || c === 5
                ? 'border-r-2 border-r-neutral-950 dark:border-r-neutral-300'
                : c < 8
                ? 'border-r border-r-neutral-200 dark:border-r-neutral-800'
                : '';
            const borderBottom =
              r === 2 || r === 5
                ? 'border-b-2 border-b-neutral-950 dark:border-b-neutral-300'
                : r < 8
                ? 'border-b border-b-neutral-200 dark:border-b-neutral-800'
                : '';

            let bg = 'bg-white dark:bg-[#171717]';
            if (isSel) bg = 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950';
            else if (isSameNum) bg = 'bg-neutral-300 dark:bg-neutral-700';
            else if (isRelated) bg = 'bg-neutral-100 dark:bg-[#212121]';

            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelected(idx)}
                className={`relative flex items-center justify-center select-none transition-colors ${bg} ${borderRight} ${borderBottom}`}
              >
                {val !== 0 ? (
                  <span
                    className={`font-mono-tabular leading-none ${
                      boardPx < 250 ? 'text-sm' : 'text-base sm:text-xl'
                    } ${
                      isSel
                        ? 'font-bold'
                        : isFixed
                        ? 'font-bold text-neutral-950 dark:text-white'
                        : 'font-medium text-neutral-600 dark:text-neutral-300'
                    } ${isConflict && !isSel ? 'underline decoration-2 underline-offset-2' : ''}`}
                  >
                    {val}
                  </span>
                ) : notes[idx]?.length > 0 ? (
                  <div
                    className={`grid grid-cols-3 grid-rows-3 w-full h-full p-0.5 font-mono-tabular leading-none text-neutral-500 dark:text-neutral-400 ${
                      boardPx < 250 ? 'text-[7px]' : 'text-[8px] sm:text-[9px]'
                    }`}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                      <span key={n} className="flex items-center justify-center">
                        {notes[idx].includes(n) ? n : ''}
                      </span>
                    ))}
                  </div>
                ) : null}
                {isConflict && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-neutral-950 dark:bg-white"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="shrink-0 space-y-1.5 pb-0.5">
        {completed ? (
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-neutral-950 dark:text-white">
                ¡Sudoku completado!
              </div>
              <div className="font-mono-tabular text-xs text-neutral-500 dark:text-neutral-400">
                Tiempo: {formatSeconds(seconds)}
              </div>
            </div>
            <button
              type="button"
              onClick={createNewGame}
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center gap-2"
            >
              <IconRefresh className="w-4 h-4" />
              Nuevo tablero
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={undo}
                disabled={history.length === 0}
                className="h-[clamp(34px,5.2dvh,44px)] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[11px] sm:text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center justify-center gap-1 disabled:opacity-35"
              >
                <IconUndo className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Deshacer
              </button>
              <button
                type="button"
                onClick={eraseCell}
                className="h-[clamp(34px,5.2dvh,44px)] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[11px] sm:text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center justify-center gap-1"
              >
                <IconEraser className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Borrar
              </button>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  setNotesMode((v) => !v);
                }}
                className={`h-[clamp(34px,5.2dvh,44px)] rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                  notesMode
                    ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                    : 'bg-white dark:bg-[#171717] border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100'
                }`}
              >
                <IconPencil className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Notas
              </button>
              <button
                type="button"
                onClick={useHint}
                title={`Pista (${HINT_COST_XOIN} Xoin)`}
                className="h-[clamp(34px,5.2dvh,44px)] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[11px] sm:text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center justify-center gap-1"
              >
                <IconLightbulb className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="font-mono-tabular">Pista ({HINT_COST_XOIN})</span>
              </button>
            </div>

            <div className="grid grid-cols-9 gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => inputDigit(num)}
                  className="h-[clamp(36px,5.5dvh,46px)] rounded-xl bg-white dark:bg-[#171717] border border-neutral-300 dark:border-neutral-700 font-mono-tabular text-sm sm:text-base font-bold text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.95] transition-transform"
                >
                  {num}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
