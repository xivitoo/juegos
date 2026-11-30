import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { IconChevronDown } from '../../components/Icons';

type SlotSymbolId = 'seven' | 'crown' | 'diamond' | 'bell' | 'star' | 'bar';

interface SlotSymbolDef {
  id: SlotSymbolId;
  label: string;
  weight: number;
  mult3: number;
  mult5: number;
}

const SYMBOLS: SlotSymbolDef[] = [
  { id: 'seven', label: '777', weight: 1, mult3: 25, mult5: 150 },
  { id: 'crown', label: 'Corona', weight: 2, mult3: 14, mult5: 80 },
  { id: 'diamond', label: 'Diamante', weight: 3, mult3: 10, mult5: 50 },
  { id: 'bell', label: 'Campana', weight: 4, mult3: 6, mult5: 28 },
  { id: 'star', label: 'Estrella', weight: 5, mult3: 4, mult5: 18 },
  { id: 'bar', label: 'Barra', weight: 6, mult3: 3, mult5: 12 },
];

const WEIGHTED_POOL: SlotSymbolId[] = SYMBOLS.flatMap((s) => Array(s.weight).fill(s.id));

function pickRandomSymbol(): SlotSymbolId {
  return WEIGHTED_POOL[Math.floor(Math.random() * WEIGHTED_POOL.length)];
}

function createRandomGrid(size: 3 | 5): SlotSymbolId[][] {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => pickRandomSymbol())
  );
}

const SlotGlyph: React.FC<{ id: SlotSymbolId; className?: string }> = ({
  id,
  className = 'w-7 h-7',
}) => {
  switch (id) {
    case 'seven':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M5 5h14l-7 14" />
          <path d="M9 12h6" />
        </svg>
      );
    case 'crown':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M3 18h18l-1.5-9-4.5 4-3-6-3 6-4.5-4L3 18Z" />
          <line x1="4" y1="21" x2="20" y2="21" />
        </svg>
      );
    case 'diamond':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <polygon points="6,4 18,4 22,10 12,21 2,10" />
          <line x1="2" y1="10" x2="22" y2="10" />
          <line x1="12" y1="21" x2="9" y2="10" />
          <line x1="12" y1="21" x2="15" y2="10" />
        </svg>
      );
    case 'bell':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      );
    case 'star':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
        </svg>
      );
    case 'bar':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <rect x="2" y="7" width="20" height="10" rx="2" />
          <line x1="6" y1="12" x2="18" y2="12" />
        </svg>
      );
  }
};

interface SlotsGameProps {
  reelsCount: 3 | 5; // 3 = 3x3, 5 = 5x5
  chips: number;
  onChipsChange: (chips: number) => void;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

const BET_CHOICES = [10, 25, 50, 100];

export const SlotsGame: React.FC<SlotsGameProps> = ({
  reelsCount,
  chips,
  onChipsChange,
  restartNonce,
  onStatsChange,
  onMetaChange,
}) => {
  const [bet, setBet] = useState(25);
  const [spinning, setSpinning] = useState(false);
  // grid[row][col]
  const [grid, setGrid] = useState<SlotSymbolId[][]>(() => createRandomGrid(reelsCount));
  const [colOffsets, setColOffsets] = useState<number[]>(() => Array(reelsCount).fill(0));
  const [winningCells, setWinningCells] = useState<Set<string>>(() => new Set());
  const [lastWin, setLastWin] = useState<{ amount: number; text: string } | null>(null);
  const [showPaytable, setShowPaytable] = useState(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    setGrid(createRandomGrid(reelsCount));
    setColOffsets(Array(reelsCount).fill(0));
    setWinningCells(new Set());
    setLastWin(null);
    setSpinning(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, [reelsCount, restartNonce]);

  useEffect(() => {
    onMetaChange(`${reelsCount}×${reelsCount} · ${chips.toLocaleString('es-ES')} fichas`);
  }, [reelsCount, chips, onMetaChange]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const evaluateGrid = useCallback(
    (
      result: SlotSymbolId[][],
      currentBet: number
    ): { payout: number; text: string; cells: Set<string> } => {
      const n = reelsCount;
      const lines: { coords: [number, number][] }[] = [];

      // Horizontal rows
      for (let r = 0; r < n; r++) {
        lines.push({
          coords: Array.from({ length: n }, (_, c) => [r, c] as [number, number]),
        });
      }
      // Two main diagonals
      lines.push({
        coords: Array.from({ length: n }, (_, i) => [i, i] as [number, number]),
      });
      lines.push({
        coords: Array.from({ length: n }, (_, i) => [i, n - 1 - i] as [number, number]),
      });

      let totalPayout = 0;
      const winCells = new Set<string>();
      const winDescriptions: string[] = [];

      for (const line of lines) {
        const syms = line.coords.map(([r, c]) => result[r][c]);
        if (n === 3) {
          if (syms[0] === syms[1] && syms[1] === syms[2]) {
            const def = SYMBOLS.find((s) => s.id === syms[0])!;
            totalPayout += currentBet * def.mult3;
            line.coords.forEach(([r, c]) => winCells.add(`${r}-${c}`));
            winDescriptions.push(`3× ${def.label}`);
          }
        } else {
          // 5x5: check consecutive matches from left or right (3, 4, or 5 in a line)
          const first = syms[0];
          let runLeft = 1;
          while (runLeft < n && syms[runLeft] === first) runLeft++;

          if (runLeft >= 3) {
            const def = SYMBOLS.find((s) => s.id === first)!;
            const mult =
              runLeft === 5
                ? def.mult5
                : runLeft === 4
                ? Math.max(4, Math.floor(def.mult5 / 3))
                : Math.max(2, Math.floor(def.mult3 * 0.6));
            totalPayout += currentBet * mult;
            for (let k = 0; k < runLeft; k++) {
              const [r, c] = line.coords[k];
              winCells.add(`${r}-${c}`);
            }
            winDescriptions.push(`${runLeft}× ${def.label}`);
          } else {
            // Also check consecutive 3 or 4 from right if not already full 5
            const last = syms[n - 1];
            let runRight = 1;
            while (runRight < n && syms[n - 1 - runRight] === last) runRight++;
            if (runRight >= 3) {
              const def = SYMBOLS.find((s) => s.id === last)!;
              const mult =
                runRight === 4
                  ? Math.max(4, Math.floor(def.mult5 / 3))
                  : Math.max(2, Math.floor(def.mult3 * 0.6));
              totalPayout += currentBet * mult;
              for (let k = 0; k < runRight; k++) {
                const [r, c] = line.coords[n - 1 - k];
                winCells.add(`${r}-${c}`);
              }
              winDescriptions.push(`${runRight}× ${def.label}`);
            }
          }
        }
      }

      if (totalPayout === 0) {
        return { payout: 0, text: 'Sin premio', cells: winCells };
      }

      const uniqueDesc = Array.from(new Set(winDescriptions));
      const summary =
        uniqueDesc.length === 1
          ? uniqueDesc[0]
          : `${winDescriptions.length} líneas (${uniqueDesc[0]})`;

      return { payout: totalPayout, text: summary, cells: winCells };
    },
    [reelsCount]
  );

  const spin = useCallback(() => {
    if (spinning || chips < bet) {
      if (chips < bet) soundService.error();
      return;
    }

    const afterBet = chips - bet;
    onChipsChange(afterBet);
    setSpinning(true);
    setLastWin(null);
    setWinningCells(new Set());
    soundService.tap();

    const targets = createRandomGrid(reelsCount);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const finalize = () => {
      setGrid(targets);
      setColOffsets(Array(reelsCount).fill(0));
      setSpinning(false);
      const { payout, text, cells } = evaluateGrid(targets, bet);
      setWinningCells(cells);
      if (payout > 0) {
        soundService.win();
        onChipsChange(afterBet + payout);
        setLastWin({ amount: payout, text });
      } else {
        soundService.step();
        setLastWin({ amount: 0, text });
      }

      const updated = storageService.updateStats((prev) => ({
        ...prev,
        slots: {
          spins: prev.slots.spins + 1,
          wins: prev.slots.wins + (payout > 0 ? 1 : 0),
          biggestWin: Math.max(prev.slots.biggestWin, payout),
        },
      }));
      onStatsChange(updated);
    };

    if (reducedMotion) {
      finalize();
      return;
    }

    const startTime = performance.now();
    const stopTimes = Array.from({ length: reelsCount }, (_, c) => 480 + c * 170);
    let lastSwap = 0;

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const nextOffsets = Array(reelsCount).fill(0);
      let allDone = true;

      if (now - lastSwap > 70) {
        lastSwap = now;
        setGrid((prev) =>
          prev.map((rowArr, r) =>
            rowArr.map((sym, c) =>
              elapsed < stopTimes[c] ? pickRandomSymbol() : targets[r][c] || sym
            )
          )
        );
      }

      for (let c = 0; c < reelsCount; c++) {
        if (elapsed < stopTimes[c]) {
          allDone = false;
          nextOffsets[c] = Math.sin(elapsed * 0.045 + c) * 10;
        } else {
          nextOffsets[c] = 0;
        }
      }
      setColOffsets(nextOffsets);

      if (!allDone) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        finalize();
      }
    };

    rafRef.current = requestAnimationFrame(frame);
  }, [spinning, chips, bet, onChipsChange, reelsCount, evaluateGrid, onStatsChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'BUTTON') return;
        e.preventDefault();
        spin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [spin]);

  return (
    <div className="w-full h-full max-w-xl mx-auto flex flex-col justify-between py-2 px-3 sm:px-6">
      {/* Bank header */}
      <div className="shrink-0 flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Fichas disponibles
          </div>
          <div className="font-mono-tabular text-xl font-bold text-neutral-950 dark:text-white">
            {chips.toLocaleString('es-ES')}
          </div>
        </div>
        {chips < 10 && !spinning ? (
          <button
            type="button"
            onClick={() => {
              soundService.win();
              onChipsChange(chips + 500);
            }}
            className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
          >
            Recargar +500
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowPaytable((v) => !v)}
            className="min-h-[44px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5"
          >
            Tabla de premios
            <IconChevronDown
              className={`w-4 h-4 transition-transform ${showPaytable ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      {/* Center machine */}
      <div className="flex-1 flex flex-col items-center justify-center min-h-0 gap-2.5 my-1">
        {showPaytable && (
          <div className="w-full p-3 rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 grid grid-cols-2 sm:grid-cols-3 gap-1.5 shrink-0">
            {SYMBOLS.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 px-2 py-1">
                <div className="flex items-center gap-2">
                  <SlotGlyph id={s.id} className="w-4 h-4 text-neutral-950 dark:text-white" />
                  <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    {s.label}
                  </span>
                </div>
                <span className="font-mono-tabular text-xs font-bold text-neutral-950 dark:text-white">
                  ×{reelsCount === 3 ? s.mult3 : s.mult5}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="w-full p-3 sm:p-4 rounded-3xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 shadow-sm">
          <div
            className={`grid gap-1.5 sm:gap-2 mx-auto ${
              reelsCount === 3 ? 'grid-cols-3 max-w-[330px]' : 'grid-cols-5 max-w-[420px]'
            }`}
          >
            {grid.map((rowArr, r) =>
              rowArr.map((sym, c) => {
                const isWinning = winningCells.has(`${r}-${c}`);
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`aspect-square rounded-xl border overflow-hidden flex items-center justify-center transition-colors ${
                      isWinning
                        ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white'
                        : 'bg-neutral-50 text-neutral-950 border-neutral-200 dark:bg-[#0f0f0f] dark:text-white dark:border-neutral-800'
                    }`}
                  >
                    <div
                      className="flex items-center justify-center will-change-transform"
                      style={{ transform: `translateY(${colOffsets[c] || 0}px)` }}
                    >
                      <SlotGlyph
                        id={sym}
                        className={
                          reelsCount === 3
                            ? 'w-8 h-8 sm:w-10 sm:h-10'
                            : 'w-5 h-5 sm:w-7 sm:h-7'
                        }
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-3 min-h-[24px] flex items-center justify-center">
            {spinning ? (
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Girando {reelsCount}×{reelsCount}...
              </span>
            ) : lastWin ? (
              <span className="font-mono-tabular text-xs sm:text-sm font-bold text-neutral-950 dark:text-white">
                {lastWin.amount > 0
                  ? `${lastWin.text} · +${lastWin.amount.toLocaleString('es-ES')} fichas`
                  : lastWin.text}
              </span>
            ) : (
              <span className="text-xs text-neutral-400">
                Alinea símbolos en filas o diagonales
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="shrink-0 space-y-2 pb-1">
        <div className="flex items-center justify-center gap-2">
          {BET_CHOICES.map((val) => (
            <button
              key={val}
              type="button"
              disabled={spinning}
              onClick={() => {
                soundService.tap();
                setBet(val);
              }}
              className={`min-h-[44px] flex-1 rounded-xl border font-mono-tabular text-xs font-semibold transition-colors ${
                bet === val
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                  : 'bg-white dark:bg-[#171717] border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100'
              }`}
            >
              {val}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={spinning || chips < bet}
          onClick={spin}
          className="w-full min-h-[50px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-bold tracking-wide disabled:opacity-40 active:scale-[0.98] transition-transform"
        >
          {spinning ? 'Girando...' : `Girar (${bet} fichas)`}
        </button>
      </div>
    </div>
  );
};
