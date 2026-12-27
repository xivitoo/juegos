import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { formatSeconds } from '../../components/SidebarContent';
import { IconFlag, IconRefresh } from '../../components/Icons';
import { useContainerSize } from '../../hooks/useContainerSize';

export type MinesDifficulty = 'beginner' | 'intermediate' | 'expert';

interface MinesConfig {
  cols: number;
  rows: number;
  mines: number;
}

const CONFIGS: Record<MinesDifficulty, MinesConfig> = {
  beginner: { cols: 9, rows: 9, mines: 10 },
  intermediate: { cols: 16, rows: 16, mines: 40 },
  expert: { cols: 30, rows: 16, mines: 99 },
};

interface Cell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

interface MinesweeperGameProps {
  difficulty: MinesDifficulty;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

function createEmptyGrid(rows: number, cols: number): Cell[] {
  return Array.from({ length: rows * cols }, () => ({
    mine: false,
    revealed: false,
    flagged: false,
    adjacent: 0,
  }));
}

function getNeighbors(idx: number, rows: number, cols: number): number[] {
  const r = Math.floor(idx / cols);
  const c = idx % cols;
  const res: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        res.push(nr * cols + nc);
      }
    }
  }
  return res;
}

function populateMines(grid: Cell[], safeIdx: number, rows: number, cols: number, mines: number): Cell[] {
  const next = grid.map((c) => ({ ...c }));
  const forbidden = new Set<number>([safeIdx, ...getNeighbors(safeIdx, rows, cols)]);
  const pool: number[] = [];
  for (let i = 0; i < rows * cols; i++) {
    if (!forbidden.has(i)) pool.push(i);
  }

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  for (let i = 0; i < Math.min(mines, pool.length); i++) {
    next[pool[i]].mine = true;
  }

  for (let i = 0; i < rows * cols; i++) {
    if (!next[i].mine) {
      next[i].adjacent = getNeighbors(i, rows, cols).filter((n) => next[n].mine).length;
    }
  }
  return next;
}

export const MinesweeperGame: React.FC<MinesweeperGameProps> = ({
  difficulty,
  restartNonce,
  onStatsChange,
  onMetaChange,
}) => {
  const cfg = CONFIGS[difficulty];
  const [grid, setGrid] = useState<Cell[]>(() => createEmptyGrid(cfg.rows, cfg.cols));
  const [minesPlaced, setMinesPlaced] = useState(false);
  const [flagMode, setFlagMode] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [status, setStatus] = useState<'ready' | 'playing' | 'won' | 'lost'>('ready');
  const boardBoxRef = useRef<HTMLDivElement>(null);
  const boardBoxSize = useContainerSize(boardBoxRef);

  const resetBoard = useCallback(() => {
    const c = CONFIGS[difficulty];
    setGrid(createEmptyGrid(c.rows, c.cols));
    setMinesPlaced(false);
    setSeconds(0);
    setStatus('ready');
  }, [difficulty]);

  useEffect(() => {
    resetBoard();
  }, [resetBoard, restartNonce]);

  const flaggedCount = grid.filter((c) => c.flagged).length;
  const minesLeft = cfg.mines - flaggedCount;

  useEffect(() => {
    onMetaChange(`${minesLeft} minas · ${formatSeconds(seconds)}`);
  }, [minesLeft, seconds, onMetaChange]);

  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const checkWin = useCallback(
    (working: Cell[]) => {
      const nonMinesRevealed = working.filter((c) => !c.mine && c.revealed).length;
      if (nonMinesRevealed === cfg.rows * cfg.cols - cfg.mines) {
        const finalGrid = working.map((c) => (c.mine ? { ...c, flagged: true } : c));
        setGrid(finalGrid);
        setStatus('won');
        soundService.win();
        const reward = difficulty === 'beginner' ? 15 : difficulty === 'intermediate' ? 20 : 30;
        storageService.addXoin(reward, 'Buscaminas resuelto');
        const updated = storageService.updateStats((prev) => {
          const m = { ...prev.minesweeper };
          if (difficulty === 'beginner') {
            m.wonBeginner += 1;
            m.bestTimeBeginner =
              m.bestTimeBeginner === null ? seconds : Math.min(m.bestTimeBeginner, seconds);
          } else if (difficulty === 'intermediate') {
            m.wonIntermediate += 1;
            m.bestTimeIntermediate =
              m.bestTimeIntermediate === null
                ? seconds
                : Math.min(m.bestTimeIntermediate, seconds);
          } else {
            m.wonExpert += 1;
            m.bestTimeExpert =
              m.bestTimeExpert === null ? seconds : Math.min(m.bestTimeExpert, seconds);
          }
          return { ...prev, minesweeper: m };
        });
        onStatsChange(updated);
        return true;
      }
      return false;
    },
    [cfg.rows, cfg.cols, cfg.mines, difficulty, seconds, onStatsChange]
  );

  const floodReveal = (working: Cell[], startIdx: number): { hitMine: boolean } => {
    const queue = [startIdx];
    const visited = new Set<number>();

    while (queue.length > 0) {
      const idx = queue.shift()!;
      if (visited.has(idx)) continue;
      visited.add(idx);

      const cell = working[idx];
      if (cell.flagged || cell.revealed) continue;
      cell.revealed = true;

      if (cell.mine) {
        return { hitMine: true };
      }
      if (cell.adjacent === 0) {
        for (const n of getNeighbors(idx, cfg.rows, cfg.cols)) {
          if (!working[n].revealed && !working[n].flagged) {
            queue.push(n);
          }
        }
      }
    }
    return { hitMine: false };
  };

  const handleCellClick = (idx: number) => {
    if (status === 'won' || status === 'lost') return;

    if (flagMode && !grid[idx].revealed) {
      toggleFlag(idx);
      return;
    }

    let working = grid.map((c) => ({ ...c }));
    if (!minesPlaced) {
      working = populateMines(working, idx, cfg.rows, cfg.cols, cfg.mines);
      setMinesPlaced(true);
      setStatus('playing');
    }

    const cell = working[idx];
    if (cell.flagged) return;

    // Chording on already revealed numbered cell
    if (cell.revealed && cell.adjacent > 0) {
      const neighbors = getNeighbors(idx, cfg.rows, cfg.cols);
      const flagsAround = neighbors.filter((n) => working[n].flagged).length;
      if (flagsAround === cell.adjacent) {
        let hit = false;
        for (const n of neighbors) {
          if (!working[n].revealed && !working[n].flagged) {
            const res = floodReveal(working, n);
            if (res.hitMine) hit = true;
          }
        }
        if (hit) {
          working.forEach((c) => {
            if (c.mine) c.revealed = true;
          });
          setGrid(working);
          setStatus('lost');
          soundService.error();
          return;
        }
        soundService.step();
        if (!checkWin(working)) setGrid(working);
      }
      return;
    }

    if (cell.revealed) return;

    const { hitMine } = floodReveal(working, idx);
    if (hitMine) {
      working.forEach((c) => {
        if (c.mine) c.revealed = true;
      });
      setGrid(working);
      setStatus('lost');
      soundService.error();
      return;
    }

    soundService.tap();
    if (!checkWin(working)) {
      setGrid(working);
    }
  };

  const toggleFlag = (idx: number, e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (status === 'won' || status === 'lost' || grid[idx].revealed) return;
    soundService.tap();
    setGrid((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, flagged: !c.flagged } : c))
    );
  };

  const fitCellPx =
    boardBoxSize.width > 0 && boardBoxSize.height > 0
      ? Math.floor(
          Math.min(
            (boardBoxSize.width - 18 - (cfg.cols - 1) * 3) / cfg.cols,
            (boardBoxSize.height - 18 - (cfg.rows - 1) * 3) / cfg.rows
          )
        )
      : difficulty === 'beginner'
      ? 32
      : difficulty === 'intermediate'
      ? 22
      : 18;

  const minCellPx = difficulty === 'expert' ? 18 : difficulty === 'intermediate' ? 16 : 22;
  const cellPx = Math.max(minCellPx, Math.min(44, fitCellPx));
  const cellFontClass =
    cellPx < 22 ? 'text-[10px]' : cellPx < 28 ? 'text-xs' : 'text-sm';

  return (
    <div className="w-full h-full max-w-5xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2 sm:px-6 overflow-hidden">
      {/* HUD */}
      <div className="shrink-0 flex items-center justify-between gap-2 py-1 border-b border-[var(--md-outline-variant)]/45">
        <div className="flex items-center gap-3 sm:gap-4">
          <div>
            <div className="text-[10px] sm:text-[11px] text-[var(--md-on-surface-variant)]">Minas</div>
            <div className="font-mono-tabular text-sm sm:text-lg font-bold text-[var(--md-on-surface)] leading-tight">
              {String(minesLeft).padStart(2, '0')}
            </div>
          </div>
          <div>
            <div className="text-[10px] sm:text-[11px] text-[var(--md-on-surface-variant)]">Tiempo</div>
            <div className="font-mono-tabular text-sm sm:text-lg font-bold text-[var(--md-on-surface)] leading-tight">
              {formatSeconds(seconds)}
            </div>
          </div>
        </div>

        {/* Prominent Touch Mode Switch */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[var(--md-surface-container-highest)]/80 bg-[var(--md-surface-container-high)]">
          <button
            type="button"
            onClick={() => setFlagMode(false)}
            className={`min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs font-semibold transition-colors ${
              !flagMode
                ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
                : 'text-[var(--md-on-surface-variant)]'
            }`}
          >
            Descubrir
          </button>
          <button
            type="button"
            onClick={() => setFlagMode(true)}
            className={`min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              flagMode
                ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
                : 'text-[var(--md-on-surface-variant)]'
            }`}
          >
            <IconFlag className="w-3.5 h-3.5" />
            Bandera
          </button>
        </div>
      </div>

      {/* Board */}
      <div
        ref={boardBoxRef}
        className="flex-1 min-h-0 flex items-center justify-center overflow-auto native-scroll my-1"
      >
        <div
          className="inline-grid gap-[3px] p-1.5 sm:p-2 rounded-2xl bg-[var(--md-surface-container-highest)] border border-[var(--md-outline-variant)]/65"
          style={{ gridTemplateColumns: `repeat(${cfg.cols}, ${cellPx}px)` }}
        >
          {grid.map((cell, idx) => {
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleCellClick(idx)}
                onContextMenu={(e) => toggleFlag(idx, e)}
                style={{ width: `${cellPx}px`, height: `${cellPx}px` }}
                className={`${cellFontClass} rounded-md font-mono-tabular font-bold flex items-center justify-center select-none transition-colors border ${
                  cell.revealed
                    ? cell.mine
                      ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                      : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-[var(--md-on-surface)] border-[var(--md-outline-variant)]/45'
                    : cell.flagged
                    ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                    : 'bg-[var(--md-surface-container)] text-transparent border-[var(--md-outline-variant)]/65 hover:bg-[var(--md-surface-container-high)] shadow-xs'
                }`}
              >
                {cell.revealed ? (
                  cell.mine ? (
                    <span className="text-[10px] font-bold">✕</span>
                  ) : cell.adjacent > 0 ? (
                    cell.adjacent
                  ) : (
                    ''
                  )
                ) : cell.flagged ? (
                  <IconFlag className="w-3 h-3" />
                ) : (
                  ''
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* End banner */}
      {(status === 'won' || status === 'lost') && (
        <div className="shrink-0 py-1">
          <div className="px-3 py-2 rounded-2xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-sm font-bold text-[var(--md-on-surface)]">
                {status === 'won' ? '¡Campo despejado!' : 'Mina detonada'}
              </div>
              <div className="font-mono-tabular text-[11px] text-[var(--md-on-surface-variant)]">
                Tiempo: {formatSeconds(seconds)}
              </div>
            </div>
            <button
              type="button"
              onClick={resetBoard}
              className="min-h-[38px] px-3.5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold flex items-center gap-1.5"
            >
              <IconRefresh className="w-3.5 h-3.5" />
              Reintentar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
