import React from 'react';
import type { TurnTimerState } from '../hooks/useTurnTimer';

interface TurnTimerBarProps {
  timer: TurnTimerState;
  label?: string;
  compact?: boolean;
}

export const TurnTimerBar: React.FC<TurnTimerBarProps> = ({
  timer,
  label = 'Tu turno',
  compact = false,
}) => {
  if (!timer.isActive) return null;

  const pct =
    timer.totalSec > 0
      ? Math.max(0, Math.min(100, (timer.remainingSec / timer.totalSec) * 100))
      : 0;
  const isCritical = timer.remainingSec <= 5;
  const isWarning = timer.remainingSec <= 12 && timer.remainingSec > 5;

  return (
    <div
      className={`shrink-0 w-full rounded-xl bg-white/85 dark:bg-[#171717]/85 border border-neutral-200 dark:border-neutral-800 overflow-hidden ${
        compact ? '' : 'my-0.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`w-3.5 h-3.5 shrink-0 ${
              isCritical
                ? 'text-rose-600 dark:text-rose-400'
                : isWarning
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-neutral-900 dark:text-white'
            }`}
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <polyline points="12 7 12 12 15.5 14" />
          </svg>
          <span
            className={`truncate font-semibold ${
              isCritical
                ? 'text-rose-700 dark:text-rose-300'
                : isWarning
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-neutral-900 dark:text-white'
            }`}
          >
            {label}
          </span>
          {timer.missedCount > 0 && (
            <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono-tabular font-bold uppercase tracking-wider bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
              {timer.missedCount}/{timer.maxMissed} sin jugar
            </span>
          )}
        </div>

        <span
          className={`shrink-0 font-mono-tabular font-bold ${
            isCritical
              ? 'text-rose-600 dark:text-rose-400'
              : isWarning
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-neutral-900 dark:text-white'
          }`}
        >
          {timer.remainingSec}s
        </span>
      </div>

      <div className="h-[3px] w-full bg-neutral-200/80 dark:bg-neutral-800 overflow-hidden">
        <div
          className={`h-full transition-[width] duration-700 linear ${
            isCritical
              ? 'bg-rose-500'
              : isWarning
              ? 'bg-amber-500'
              : 'bg-neutral-900 dark:bg-white'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
