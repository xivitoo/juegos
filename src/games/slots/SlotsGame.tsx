import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { IconChevronDown } from '../../components/Icons';
import { useContainerSize } from '../../hooks/useContainerSize';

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

interface ReelRenderState {
  tapes: SlotSymbolId[][];
  totalSteps: number[];
  positions: number[];
  velocities: number[];
  settledCols: boolean[];
}

function easeOutBackSoft(u: number): number {
  if (u >= 1) return 1;
  const c1 = 1.05;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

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
  const [leverPulled, setLeverPulled] = useState(false);
  // grid[row][col]
  const [grid, setGrid] = useState<SlotSymbolId[][]>(() => createRandomGrid(reelsCount));
  const [reelAnim, setReelAnim] = useState<ReelRenderState | null>(null);
  const [winningCells, setWinningCells] = useState<Set<string>>(() => new Set());
  const [lastWin, setLastWin] = useState<{ amount: number; text: string } | null>(null);
  const [showPaytable, setShowPaytable] = useState(false);
  const rafRef = useRef<number | null>(null);
  const leverTimerRef = useRef<number | null>(null);
  const machineAreaRef = useRef<HTMLDivElement>(null);
  const machineSize = useContainerSize(machineAreaRef);

  useEffect(() => {
    setGrid(createRandomGrid(reelsCount));
    setReelAnim(null);
    setWinningCells(new Set());
    setLastWin(null);
    setSpinning(false);
    setLeverPulled(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (leverTimerRef.current) clearTimeout(leverTimerRef.current);
  }, [reelsCount, restartNonce]);

  useEffect(() => {
    onMetaChange(`${reelsCount}×${reelsCount} · ${chips.toLocaleString('es-ES')} Xoin`);
  }, [reelsCount, chips, onMetaChange]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (leverTimerRef.current) clearTimeout(leverTimerRef.current);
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

    if (!storageService.spendXoin(bet, 'Apuesta Tragaperras', 'slots')) {
      soundService.error();
      return;
    }
    const afterBet = storageService.getChips();
    onChipsChange(afterBet);
    setSpinning(true);
    setLastWin(null);
    setWinningCells(new Set());
    soundService.tap();

    setLeverPulled(true);
    if (leverTimerRef.current) clearTimeout(leverTimerRef.current);
    leverTimerRef.current = window.setTimeout(() => {
      setLeverPulled(false);
    }, 340);

    const targets = createRandomGrid(reelsCount);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const finalize = () => {
      setGrid(targets);
      setReelAnim(null);
      setSpinning(false);
      const { payout, text, cells } = evaluateGrid(targets, bet);
      setWinningCells(cells);
      if (payout > 0) {
        soundService.win();
        const { finalReturn, nextChips } = storageService.settleBetReturn(
          'slots',
          bet,
          payout,
          'Premio Tragaperras'
        );
        onChipsChange(nextChips);
        setLastWin({
          amount: finalReturn,
          text: finalReturn > payout ? `${text} (potenciado)` : text,
        });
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

    // Build vertical symbol tapes per column:
    // index 0..reelsCount-1 = target rows; index totalSteps..totalSteps+reelsCount-1 = starting rows
    const totalSteps = Array.from({ length: reelsCount }, (_, c) => 16 + c * 6);
    const tapes: SlotSymbolId[][] = Array.from({ length: reelsCount }, (_, c) => {
      const steps = totalSteps[c];
      const tape: SlotSymbolId[] = new Array(steps + reelsCount);
      for (let r = 0; r < reelsCount; r++) {
        tape[r] = targets[r][c];
        tape[steps + r] = grid[r]?.[c] ?? pickRandomSymbol();
      }
      for (let i = reelsCount; i < steps; i++) {
        tape[i] = pickRandomSymbol();
      }
      return tape;
    });

    const startTime = performance.now();
    const durations = Array.from({ length: reelsCount }, (_, c) => 950 + c * 280);
    const delays = Array.from({ length: reelsCount }, (_, c) => c * 70);
    const settled = Array(reelsCount).fill(false);

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const positions = new Array<number>(reelsCount);
      const velocities = new Array<number>(reelsCount);
      let allDone = true;

      for (let c = 0; c < reelsCount; c++) {
        const localElapsed = Math.max(0, elapsed - delays[c]);
        const u = Math.min(1, localElapsed / durations[c]);
        const eased = easeOutBackSoft(u);
        positions[c] = eased * totalSteps[c];
        velocities[c] = u < 0.72 && u > 0.05 ? 1 - u : 0;

        if (u < 1) {
          allDone = false;
        } else if (!settled[c]) {
          settled[c] = true;
          soundService.step();
        }
      }

      setReelAnim({
        tapes,
        totalSteps,
        positions,
        velocities,
        settledCols: [...settled],
      });

      if (!allDone) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        finalize();
      }
    };

    rafRef.current = requestAnimationFrame(frame);
  }, [spinning, chips, bet, onChipsChange, reelsCount, grid, evaluateGrid, onStatsChange]);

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

  const paytableReserve = showPaytable ? 116 : 0;
  const gridMaxWidthPx =
    machineSize.width > 0 && machineSize.height > 0
      ? Math.max(
          156,
          Math.min(
            reelsCount === 3 ? 310 : 380,
            Math.floor(
              Math.min(
                machineSize.width - 88,
                machineSize.height - 68 - paytableReserve
              )
            )
          )
        )
      : reelsCount === 3
      ? 260
      : 320;

  const iconSizeClass =
    reelsCount === 3
      ? gridMaxWidthPx < 220
        ? 'w-6 h-6 sm:w-8 sm:h-8'
        : 'w-8 h-8 sm:w-10 sm:h-10'
      : gridMaxWidthPx < 240
      ? 'w-4 h-4 sm:w-6 sm:h-6'
      : 'w-5 h-5 sm:w-7 sm:h-7';

  return (
    <div className="w-full h-full max-w-xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2.5 sm:px-6 overflow-hidden">
      {/* Bank header */}
      <div className="shrink-0 flex items-center justify-between py-1.5 border-b border-[var(--md-outline-variant)]/45">
        <div>
          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
            Xoin disponibles
          </div>
          <div className="font-mono-tabular text-lg sm:text-xl font-bold text-[var(--md-on-surface)] leading-tight">
            {chips.toLocaleString('es-ES')}
          </div>
        </div>
        {chips < 10 && !spinning ? (
          <button
            type="button"
            onClick={() => {
              soundService.win();
              storageService.claimRescueXoin('Rescate Tragaperras');
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold"
          >
            Rescate +50 Xoin
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowPaytable((v) => !v)}
            className="min-h-[38px] px-3 rounded-xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] text-xs font-semibold text-[var(--md-on-surface)] flex items-center gap-1.5"
          >
            Tabla de premios
            <IconChevronDown
              className={`w-4 h-4 transition-transform ${showPaytable ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      {/* Center machine + Pull Lever */}
      <div
        ref={machineAreaRef}
        className="flex-1 w-full flex flex-col items-center justify-center min-h-0 overflow-hidden gap-1.5 my-0.5"
      >
        {showPaytable && (
          <div className="w-full max-h-[108px] overflow-y-auto native-scroll p-2.5 rounded-2xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 grid grid-cols-2 sm:grid-cols-3 gap-1 shrink-0">
            {SYMBOLS.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 px-1.5 py-0.5">
                <div className="flex items-center gap-1.5">
                  <SlotGlyph id={s.id} className="w-3.5 h-3.5 text-[var(--md-on-surface)]" />
                  <span className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                    {s.label}
                  </span>
                </div>
                <span className="font-mono-tabular text-[11px] font-bold text-[var(--md-on-surface)]">
                  ×{reelsCount === 3 ? s.mult3 : s.mult5}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="w-full flex items-center justify-center gap-2 sm:gap-3 min-h-0">
          <div className="flex-1 min-w-0 p-2.5 sm:p-4 rounded-3xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 shadow-sm">
            <div
              style={{ maxWidth: `${gridMaxWidthPx}px` }}
              className={`grid gap-1 sm:gap-2 mx-auto ${
                reelsCount === 3 ? 'grid-cols-3' : 'grid-cols-5'
              }`}
            >
              {grid.map((rowArr, r) =>
                rowArr.map((sym, c) => {
                  const isWinning = winningCells.has(`${r}-${c}`);
                  const pos = reelAnim ? reelAnim.positions[c] : 0;
                  const steps = reelAnim ? reelAnim.totalSteps[c] : 0;
                  const tape = reelAnim ? reelAnim.tapes[c] : null;
                  const vel = reelAnim ? reelAnim.velocities[c] : 0;

                  let currentSym = sym;
                  let nextSym = sym;
                  let frac = 0;

                  if (tape) {
                    const maxIdx = tape.length - 1;
                    const clampedPos = Math.max(0, Math.min(steps + 0.25, pos));
                    if (clampedPos >= steps) {
                      // Slight mechanical overshoot settle on final symbol
                      const over = clampedPos - steps;
                      currentSym = tape[r];
                      nextSym = tape[r];
                      frac = over * 0.45;
                    } else {
                      const baseStep = Math.floor(clampedPos);
                      frac = clampedPos - baseStep;
                      const currIdx = Math.max(0, Math.min(maxIdx, steps - baseStep + r));
                      const nextIdx = Math.max(0, Math.min(maxIdx, currIdx - 1));
                      currentSym = tape[currIdx];
                      nextSym = tape[nextIdx];
                    }
                  }

                  return (
                    <div
                      key={`${r}-${c}`}
                      className={`relative aspect-square rounded-xl border overflow-hidden flex items-center justify-center transition-colors ${
                        isWinning
                          ? 'animate-tile-pop bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                          : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface)] border-[var(--md-outline-variant)]/45 bg-[var(--md-surface)]  border-[var(--md-outline-variant)]/45'
                      }`}
                    >
                      {tape ? (
                        <>
                          <div
                            className="absolute inset-0 flex items-center justify-center will-change-transform"
                            style={{
                              transform: `translateY(${(frac - 1) * 100}%)`,
                              opacity: vel > 0.25 ? 0.88 : 1,
                            }}
                          >
                            <SlotGlyph id={nextSym} className={iconSizeClass} />
                          </div>
                          <div
                            className="absolute inset-0 flex items-center justify-center will-change-transform"
                            style={{
                              transform: `translateY(${frac * 100}%)`,
                              opacity: vel > 0.25 ? 0.88 : 1,
                            }}
                          >
                            <SlotGlyph id={currentSym} className={iconSizeClass} />
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center justify-center">
                          <SlotGlyph id={sym} className={iconSizeClass} />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-2 min-h-[20px] flex items-center justify-center">
              {spinning ? (
                <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                  Girando rodillos {reelsCount}×{reelsCount}...
                </span>
              ) : lastWin ? (
                <span className="font-mono-tabular text-xs sm:text-sm font-bold text-[var(--md-on-surface)]">
                  {lastWin.amount > 0
                    ? `${lastWin.text} · +${lastWin.amount.toLocaleString('es-ES')} Xoin`
                    : lastWin.text}
                </span>
              ) : (
                <span className="text-[11px] sm:text-xs text-[var(--md-on-surface-variant)]/80">
                  Alinea símbolos en filas o diagonales
                </span>
              )}
            </div>
          </div>

          {/* Interactive Mechanical Pull Lever */}
          <button
            type="button"
            disabled={spinning || chips < bet}
            onClick={spin}
            aria-label="Tirar de la palanca"
            title="Tirar de la palanca"
            className="shrink-0 w-9 sm:w-11 h-[clamp(112px,22dvh,200px)] rounded-2xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 shadow-sm flex flex-col items-center justify-center relative disabled:opacity-45 group cursor-pointer select-none"
          >
            {/* Vertical slot track */}
            <div className="w-2 h-24 sm:h-32 rounded-full bg-[var(--md-surface-container-highest)] relative">
              {/* Pivot base */}
              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--md-outline-variant)] bg-[var(--md-surface-container-highest)]" />
              {/* Moving shaft + knob */}
              <div
                className="absolute inset-x-0 top-0 flex flex-col items-center transition-transform duration-300 ease-out"
                style={{
                  transform: leverPulled ? 'translateY(56px)' : 'translateY(0px)',
                }}
              >
                <div className="w-6 h-6 sm:w-7 sm:h-7 -mt-2 rounded-full bg-[var(--md-tertiary)] border-2 border-white border-[var(--md-outline-variant)]/45 shadow-md group-hover:scale-105 transition-transform" />
                <div
                  className={`w-1.5 bg-[var(--md-secondary)] dark:bg-[var(--md-surface-container-highest)] rounded-full transition-all duration-300 ${
                    leverPulled ? 'h-6' : 'h-16 sm:h-24'
                  }`}
                />
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="shrink-0 space-y-1.5 pb-0.5">
        <div className="flex items-center justify-center gap-1.5 sm:gap-2">
          {BET_CHOICES.map((val) => (
            <button
              key={val}
              type="button"
              disabled={spinning}
              onClick={() => {
                soundService.tap();
                setBet(val);
              }}
              className={`h-[clamp(34px,5.2dvh,44px)] flex-1 rounded-xl border font-mono-tabular text-xs font-semibold transition-colors ${
                bet === val
                  ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                  : 'bg-[var(--md-surface-container-low)] border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface)]'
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
          className="w-full h-[clamp(40px,6dvh,50px)] rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-sm font-bold tracking-wide disabled:opacity-40 active:scale-[0.98] transition-transform"
        >
          {spinning ? 'Girando...' : `Tirar (${bet} Xoin)`}
        </button>
      </div>
    </div>
  );
};
