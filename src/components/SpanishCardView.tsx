import React from 'react';
import type { SpanishCardDTO, SpanishCardSuit } from '../../server/extraTypes';

export const SUIT_META: Record<
  SpanishCardSuit,
  { name: string; colorClass: string; badgeBg: string }
> = {
  oros: {
    name: 'Oros',
    colorClass: 'text-amber-600 dark:text-amber-400',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700/70',
  },
  copas: {
    name: 'Copas',
    colorClass: 'text-rose-600 dark:text-rose-400',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700/70',
  },
  espadas: {
    name: 'Espadas',
    colorClass: 'text-sky-600 dark:text-sky-400',
    badgeBg: 'bg-sky-50 dark:bg-sky-950/50 border-sky-300 dark:border-sky-700/70',
  },
  bastos: {
    name: 'Bastos',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700/70',
  },
};

export const SpanishSuitSvg: React.FC<{ suit: SpanishCardSuit; className?: string }> = ({
  suit,
  className = 'w-5 h-5',
}) => {
  switch (suit) {
    case 'oros':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" className="fill-amber-400 stroke-amber-700 dark:stroke-amber-300" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="5.5" fill="none" className="stroke-amber-800/80" strokeWidth="1.2" />
          <path d="M12 7.5v9M7.5 12h9" className="stroke-amber-800/80" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'copas':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M6.5 4h11l-1 6.2a4.6 4.6 0 0 1-9 0L6.5 4Z"
            className="fill-red-500 stroke-red-800 dark:stroke-red-300"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M12 14v5M8.5 19.5h7" className="stroke-red-700 dark:stroke-red-300" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'espadas':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 2.5 14.2 6v9.5h-4.4V6L12 2.5Z"
            className="fill-sky-500 stroke-sky-800 dark:stroke-sky-200"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M7.5 15.5h9M12 15.5v5M10 20.5h4" className="stroke-sky-700 dark:stroke-sky-200" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'bastos':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M10.2 20.5 9.2 7.2C9 4.8 10.4 3.2 12 3.2s3 1.6 2.8 4l-1 13.3h-3.6Z"
            className="fill-emerald-600 stroke-emerald-900 dark:stroke-emerald-300"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M9.6 9.5l-2-1.2M14.4 12.5l2-1.2" className="stroke-emerald-800 dark:stroke-emerald-200" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
  }
};

export function shortRank(rank: number): string {
  if (rank === 1) return '1';
  if (rank === 10) return 'S';
  if (rank === 11) return 'C';
  if (rank === 12) return 'R';
  return String(rank);
}

export function fullRankName(rank: number): string {
  if (rank === 1) return 'As';
  if (rank === 10) return 'Sota';
  if (rank === 11) return 'Caballo';
  if (rank === 12) return 'Rey';
  return String(rank);
}

interface SpanishCardViewProps {
  card: SpanishCardDTO;
  selected?: boolean;
  highlighted?: boolean;
  disabled?: boolean;
  compact?: boolean;
  faceDown?: boolean;
  onClick?: () => void;
}

export const SpanishCardView: React.FC<SpanishCardViewProps> = ({
  card,
  selected = false,
  highlighted = false,
  disabled = false,
  compact = false,
  faceDown = false,
  onClick,
}) => {
  if (faceDown) {
    return (
      <div
        className={`${
          compact ? 'w-11 h-16' : 'w-14 h-20 sm:w-16 sm:h-24'
        } rounded-xl bg-neutral-900 dark:bg-neutral-200 border-2 border-neutral-950 dark:border-white flex items-center justify-center shadow-sm select-none`}
      >
        <div className="w-[74%] h-[78%] rounded-lg border border-dashed border-neutral-500/70 dark:border-neutral-600/70" />
      </div>
    );
  }

  const meta = SUIT_META[card.suit];
  const rLabel = shortRank(card.rank);
  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      disabled={onClick ? disabled : undefined}
      onClick={onClick}
      aria-label={`${fullRankName(card.rank)} de ${meta.name}`}
      className={`relative flex flex-col justify-between rounded-xl border transition-all select-none shadow-sm ${
        compact ? 'w-11 h-16 p-1' : 'w-14 h-20 sm:w-16 sm:h-24 p-1.5'
      } ${
        selected
          ? '-translate-y-2 border-neutral-950 dark:border-white ring-2 ring-neutral-900 dark:ring-white shadow-md bg-white dark:bg-[#1c1c1c]'
          : highlighted
            ? 'border-emerald-500 ring-2 ring-emerald-500/40 bg-emerald-50/60 dark:bg-emerald-950/30'
            : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1c1c1c] hover:border-neutral-500 dark:hover:border-neutral-500'
      } ${onClick && !disabled ? 'cursor-pointer active:scale-[0.96]' : ''} ${
        disabled && onClick ? 'opacity-60 cursor-not-allowed' : ''
      }`}
    >
      <div className="flex items-start justify-between w-full leading-none">
        <span className="font-mono-tabular text-[11px] sm:text-xs font-extrabold text-neutral-950 dark:text-white leading-none">
          {rLabel}
        </span>
        <SpanishSuitSvg
          suit={card.suit}
          className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'}
        />
      </div>

      <div className="flex-1 flex items-center justify-center w-full">
        <SpanishSuitSvg
          suit={card.suit}
          className={compact ? 'w-6 h-6' : 'w-7 h-7 sm:w-8 sm:h-8'}
        />
      </div>

      <div className="flex items-end justify-between w-full leading-none">
        <span className="text-[8px] sm:text-[9px] font-semibold text-neutral-500 dark:text-neutral-400 truncate">
          {meta.name.slice(0, 3)}
        </span>
        <span className="font-mono-tabular text-[10px] font-extrabold text-neutral-950 dark:text-white rotate-180 leading-none">
          {rLabel}
        </span>
      </div>
    </Tag>
  );
};
