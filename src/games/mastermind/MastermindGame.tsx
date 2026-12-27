import React, { useCallback, useEffect, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { IconBackspace, IconCheck, IconRefresh } from '../../components/Icons';

export interface MastermindRow {
  guess: number[];
  exact: number;
  misplaced: number;
}

interface MastermindGameProps {
  codeLength: 4 | 5;
  allowDuplicates: boolean;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

const SYMBOLS = [1, 2, 3, 4, 5, 6] as const;

const SymbolGlyph: React.FC<{ id: number; className?: string }> = ({ id, className = 'w-4 h-4' }) => {
  switch (id) {
    case 1:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <circle cx="12" cy="12" r="7" />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <polygon points="12,4 20,19 4,19" />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <rect x="5" y="5" width="14" height="14" rx="2" />
        </svg>
      );
    case 4:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <polygon points="12,3 21,12 12,21 3,12" />
        </svg>
      );
    case 5:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <line x1="12" y1="4" x2="12" y2="20" />
          <line x1="4" y1="12" x2="20" y2="12" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.5">
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" />
        </svg>
      );
  }
};

function generateSecret(length: number, allowDuplicates: boolean): number[] {
  const pool = [...SYMBOLS];
  const secret: number[] = [];
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    secret.push(pool[idx]);
    if (!allowDuplicates) {
      pool.splice(idx, 1);
    }
  }
  return secret;
}

function evaluateCode(guess: number[], secret: number[]): { exact: number; misplaced: number } {
  let exact = 0;
  let misplaced = 0;
  const sRem: Record<number, number> = {};
  const gRem: number[] = [];

  for (let i = 0; i < secret.length; i++) {
    if (guess[i] === secret[i]) {
      exact++;
    } else {
      sRem[secret[i]] = (sRem[secret[i]] || 0) + 1;
      gRem.push(guess[i]);
    }
  }
  for (const val of gRem) {
    if (sRem[val] && sRem[val] > 0) {
      misplaced++;
      sRem[val] -= 1;
    }
  }
  return { exact, misplaced };
}

export const MastermindGame: React.FC<MastermindGameProps> = ({
  codeLength,
  allowDuplicates,
  restartNonce,
  stats,
  onStatsChange,
  onMetaChange,
}) => {
  const maxRows = codeLength === 4 ? 10 : 12;
  const [secret, setSecret] = useState<number[]>(() => generateSecret(codeLength, allowDuplicates));
  const [rows, setRows] = useState<MastermindRow[]>([]);
  const [current, setCurrent] = useState<(number | null)[]>(Array(codeLength).fill(null));
  const [activeSlot, setActiveSlot] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const resetGame = useCallback(() => {
    setSecret(generateSecret(codeLength, allowDuplicates));
    setRows([]);
    setCurrent(Array(codeLength).fill(null));
    setActiveSlot(0);
    setStatus('playing');
  }, [codeLength, allowDuplicates]);

  useEffect(() => {
    resetGame();
  }, [resetGame, restartNonce]);

  useEffect(() => {
    onMetaChange(`Intento ${rows.length}/${maxRows} · ${stats.mastermind.won} ganados`);
  }, [rows.length, maxRows, stats.mastermind.won, onMetaChange]);

  const pickSymbol = (sym: number) => {
    if (status !== 'playing') return;
    if (!allowDuplicates && current.includes(sym) && current[activeSlot] !== sym) {
      soundService.error();
      return;
    }
    soundService.tap();
    const next = [...current];
    next[activeSlot] = sym;
    setCurrent(next);

    const nextEmpty = next.findIndex((v, i) => v === null && i > activeSlot);
    if (nextEmpty !== -1) {
      setActiveSlot(nextEmpty);
    } else {
      const anyEmpty = next.findIndex((v) => v === null);
      if (anyEmpty !== -1) setActiveSlot(anyEmpty);
      else setActiveSlot(Math.min(codeLength - 1, activeSlot + 1));
    }
  };

  const clearSlot = () => {
    if (status !== 'playing') return;
    soundService.tap();
    const next = [...current];
    if (next[activeSlot] !== null) {
      next[activeSlot] = null;
      setCurrent(next);
    } else {
      const lastFilled = next.map((v, i) => (v !== null ? i : -1)).filter((i) => i >= 0).pop();
      if (lastFilled !== undefined) {
        next[lastFilled] = null;
        setCurrent(next);
        setActiveSlot(lastFilled);
      }
    }
  };

  const submitRow = () => {
    if (status !== 'playing' || current.some((v) => v === null)) {
      soundService.error();
      return;
    }
    const guess = current as number[];
    const { exact, misplaced } = evaluateCode(guess, secret);
    const nextRows = [...rows, { guess, exact, misplaced }];
    setRows(nextRows);

    const won = exact === codeLength;
    const lost = !won && nextRows.length >= maxRows;

    if (won || lost) {
      setStatus(won ? 'won' : 'lost');
      if (won) {
        soundService.win();
        storageService.addXoin(20, 'Código Mastermind descifrado');
      } else soundService.error();

      const updated = storageService.updateStats((prev) => ({
        ...prev,
        mastermind: {
          played: prev.mastermind.played + 1,
          won: prev.mastermind.won + (won ? 1 : 0),
          bestAttempts: won
            ? prev.mastermind.bestAttempts === null
              ? nextRows.length
              : Math.min(prev.mastermind.bestAttempts, nextRows.length)
            : prev.mastermind.bestAttempts,
        },
      }));
      onStatsChange(updated);
    } else {
      soundService.step();
      setCurrent(Array(codeLength).fill(null));
      setActiveSlot(0);
    }
  };

  return (
    <div className="w-full h-full max-w-lg mx-auto flex flex-col justify-between py-1 sm:py-2 px-2.5 sm:px-6 overflow-hidden">
      {/* Secret header / Reveal */}
      <div className="shrink-0 flex items-center justify-between py-1.5 border-b border-[var(--md-outline-variant)]/45">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {secret.map((sym, i) => (
            <div
              key={i}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] flex items-center justify-center font-mono-tabular text-xs font-bold text-[var(--md-on-surface)]"
            >
              {status === 'playing' ? '?' : (
                <div className="flex items-center gap-0.5">
                  <SymbolGlyph id={sym} className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="text-right font-mono-tabular text-[11px] sm:text-xs text-[var(--md-on-surface-variant)]">
          <div>
            {rows.length}/{maxRows} intentos
          </div>
          <div>{allowDuplicates ? 'Con repetición' : 'Sin repetir'}</div>
        </div>
      </div>

      {/* History + Current active row */}
      <div className="flex-1 min-h-0 overflow-y-auto native-scroll my-1.5 space-y-1.5 pr-1">
        {rows.map((row, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-2xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45"
          >
            <span className="font-mono-tabular text-xs text-[var(--md-on-surface-variant)]/80 w-5">
              {String(idx + 1).padStart(2, '0')}
            </span>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {row.guess.map((sym, sIdx) => (
                <div
                  key={sIdx}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] flex items-center justify-center gap-0.5"
                >
                  <SymbolGlyph id={sym} className="w-3.5 h-3.5" />
                  <span className="font-mono-tabular text-[10px] font-bold">{sym}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1" aria-label={`${row.exact} exactos, ${row.misplaced} en otra posición`}>
                {Array.from({ length: row.exact }).map((_, i) => (
                  <span
                    key={`e-${i}`}
                    className="w-2.5 h-2.5 rounded-full bg-[var(--md-tertiary)]"
                  />
                ))}
                {Array.from({ length: row.misplaced }).map((_, i) => (
                  <span
                    key={`m-${i}`}
                    className="w-2.5 h-2.5 rounded-full border-2 border-[var(--md-tertiary)] dark:border-[var(--md-outline-variant)]/45"
                  />
                ))}
                {Array.from({ length: codeLength - row.exact - row.misplaced }).map((_, i) => (
                  <span
                    key={`n-${i}`}
                    className="w-2 h-2 rounded-full bg-[var(--md-surface-container-highest)]"
                  />
                ))}
              </div>
              <span className="font-mono-tabular text-[11px] text-[var(--md-on-surface-variant)] w-7 text-right">
                {row.exact}·{row.misplaced}
              </span>
            </div>
          </div>
        ))}

        {status === 'playing' && (
          <div className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-2xl bg-[var(--md-surface-container)] border-2 border-[var(--md-tertiary)]">
            <span className="font-mono-tabular text-xs font-bold text-[var(--md-on-surface)] w-5">
              {String(rows.length + 1).padStart(2, '0')}
            </span>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {current.map((sym, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => setActiveSlot(sIdx)}
                  className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center gap-0.5 transition-all ${
                    activeSlot === sIdx
                      ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] ring-2 ring-[var(--md-tertiary)]/20'
                      : 'bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface)]'
                  }`}
                >
                  {sym !== null ? (
                    <>
                      <SymbolGlyph id={sym} className="w-4 h-4" />
                      <span className="font-mono-tabular text-[10px] font-bold">{sym}</span>
                    </>
                  ) : (
                    <span className="text-xs opacity-40">·</span>
                  )}
                </button>
              ))}
            </div>

            <span className="text-[11px] text-[var(--md-on-surface-variant)]">Turno</span>
          </div>
        )}
      </div>

      {/* Bottom symbol pad or game result */}
      <div className="shrink-0 space-y-1.5 pb-0.5">
        {status !== 'playing' ? (
          <div className="p-3.5 rounded-2xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[var(--md-on-surface)]">
                {status === 'won' ? '¡Código descifrado!' : 'Sin intentos restantes'}
              </div>
              <div className="text-xs text-[var(--md-on-surface-variant)]">
                {status === 'won'
                  ? `Resuelto en ${rows.length} intentos`
                  : `Código revelado arriba (${secret.join(' · ')})`}
              </div>
            </div>
            <button
              type="button"
              onClick={resetGame}
              className="min-h-[42px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold flex items-center gap-2 shrink-0"
            >
              <IconRefresh className="w-4 h-4" />
              Jugar otra
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-6 gap-1.5">
              {SYMBOLS.map((sym) => {
                const disabled =
                  !allowDuplicates && current.includes(sym) && current[activeSlot] !== sym;
                return (
                  <button
                    key={sym}
                    type="button"
                    disabled={disabled}
                    onClick={() => pickSymbol(sym)}
                    className={`h-[clamp(38px,5.6dvh,48px)] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-[0.96] ${
                      disabled
                        ? 'opacity-30 border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-high)] cursor-not-allowed'
                        : 'border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                    }`}
                  >
                    <SymbolGlyph id={sym} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold">{sym}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={clearSlot}
                className="h-[clamp(36px,5.4dvh,44px)] px-3.5 sm:px-4 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-xs font-semibold text-[var(--md-on-surface)] flex items-center justify-center gap-1.5"
              >
                <IconBackspace className="w-4 h-4" />
                Borrar
              </button>
              <button
                type="button"
                disabled={current.some((v) => v === null)}
                onClick={submitRow}
                className="flex-1 h-[clamp(36px,5.4dvh,44px)] rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-40 transition-transform active:scale-[0.98]"
              >
                <IconCheck className="w-4 h-4" />
                Comprobar combinación
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
