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

  const toneText = isCritical
    ? 'text-[var(--md-error)]'
    : isWarning
    ? 'text-[var(--md-warning)]'
    : 'text-[var(--md-on-surface)]';

  const toneBar = isCritical
    ? 'bg-[var(--md-error)]'
    : isWarning
    ? 'bg-[var(--md-warning)]'
    : 'bg-[var(--md-tertiary)]';

  return (
    <div
      className={`shrink-0 w-full rounded-2xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 overflow-hidden ${
        compact ? '' : 'my-0.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`w-3.5 h-3.5 shrink-0 ${toneText}`}
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <polyline points="12 7 12 12 15.5 14" />
          </svg>
          <span className={`truncate font-semibold ${toneText}`}>
            {label}
          </span>
          {timer.missedCount > 0 && (
            <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-mono tabular-nums font-semibold bg-[var(--md-warning-container)] text-[var(--md-on-warning-container)]">
              {timer.missedCount}/{timer.maxMissed} sin jugar
            </span>
          )}
        </div>

        <span className={`shrink-0 tabular-nums font-bold ${toneText}`}>
          {timer.remainingSec}s
        </span>
      </div>

      <div className="h-[3px] w-full bg-[var(--md-surface-container-highest)] overflow-hidden">
        <div
          className={`h-full transition-[width] duration-700 linear ${toneBar}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
