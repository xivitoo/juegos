import React from 'react';
import { GameId } from '../types/games';

interface IconProps {
  className?: string;
}

const baseSvg = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export const BrandLogo: React.FC<{ className?: string }> = ({ className = 'h-11 w-11 rounded-2xl' }) => (
  <div
    className={`overflow-hidden shrink-0 bg-[var(--md-surface-container-highest)] border border-[var(--md-outline-variant)]/45 ${className}`}
  >
    <img
      src="./assets/aistudio/Gemini_Generated_Image_8g05qu8g05qu8g05_08895fc2.jpg"
      alt="Juegos by XivIoT"
      width={44}
      height={44}
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover"
    />
  </div>
);

export const GameIcon: React.FC<{ id: GameId; className?: string }> = ({ id, className = 'w-5 h-5' }) => {
  switch (id) {
    case 'wordle':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'wordChain':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      );
    case 'mastermind':
      return (
        <svg {...baseSvg} className={className}>
          <circle cx="8" cy="8" r="2.5" />
          <circle cx="16" cy="8" r="2.5" />
          <circle cx="8" cy="16" r="2.5" />
          <circle cx="16" cy="16" r="2.5" />
        </svg>
      );
    case 'blackjack':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="4" y="3" width="12" height="17" rx="2" />
          <path d="M16 7h2a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-1" />
          <path d="M10 9l-2 3 2 3 2-3-2-3z" />
        </svg>
      );
    case 'slots':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <line x1="9" y1="5" x2="9" y2="19" />
          <line x1="15" y1="5" x2="15" y2="19" />
          <path d="M5.5 10h1.5l-1 4" />
          <path d="M11.5 10h1.5l-1 4" />
          <path d="M17.5 10h1.5l-1 4" />
        </svg>
      );
    case 'roulette':
      return (
        <svg {...baseSvg} className={className}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4.5" />
          <line x1="12" y1="3" x2="12" y2="7.5" />
          <line x1="12" y1="16.5" x2="12" y2="21" />
          <line x1="3" y1="12" x2="7.5" y2="12" />
          <line x1="16.5" y1="12" x2="21" y2="12" />
          <circle cx="16" cy="8" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'solitaire':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="4" width="11" height="15" rx="2" />
          <path d="M14 7h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2" />
          <path d="M8.5 9.5c-1.5 1.8-2.5 2.8-2.5 4a2.5 2.5 0 0 0 5 0c0-1.2-1-2.2-2.5-4Z" />
        </svg>
      );
    case 'brisca':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="4" y="3" width="16" height="18" rx="2.5" />
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="6" x2="12" y2="8" />
          <line x1="12" y1="16" x2="12" y2="18" />
          <line x1="6" y1="12" x2="8" y2="12" />
          <line x1="16" y1="12" x2="18" y2="12" />
        </svg>
      );
    case 'sudoku':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <line x1="9" y1="3" x2="9" y2="21" />
          <line x1="15" y1="3" x2="15" y2="21" />
          <line x1="3" y1="9" x2="21" y2="9" />
          <line x1="3" y1="15" x2="21" y2="15" />
        </svg>
      );
    case 'minesweeper':
      return (
        <svg {...baseSvg} className={className}>
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="3" x2="12" y2="6" />
          <line x1="12" y1="18" x2="12" y2="21" />
          <line x1="3" y1="12" x2="6" y2="12" />
          <line x1="18" y1="12" x2="21" y2="12" />
          <line x1="5.6" y1="5.6" x2="7.8" y2="7.8" />
          <line x1="16.2" y1="16.2" x2="18.4" y2="18.4" />
          <line x1="18.4" y1="5.6" x2="16.2" y2="7.8" />
          <line x1="7.8" y1="16.2" x2="5.6" y2="18.4" />
        </svg>
      );
    case 'pong':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <line x1="12" y1="4" x2="12" y2="20" strokeDasharray="2 2" />
          <line x1="6" y1="8" x2="6" y2="14" />
          <line x1="18" y1="10" x2="18" y2="16" />
          <circle cx="12" cy="12" r="1" />
        </svg>
      );
    case 'parchis':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
          <rect x="14" y="14" width="7" height="7" />
          <polygon points="10,10 14,10 12,12" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      );
    case 'battleship':
      return (
        <svg {...baseSvg} className={className}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
          <line x1="12" y1="2" x2="12" y2="6" />
          <line x1="12" y1="18" x2="12" y2="22" />
          <line x1="2" y1="12" x2="6" y2="12" />
          <line x1="18" y1="12" x2="22" y2="12" />
        </svg>
      );
    case 'connect4':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="7.5" cy="9" r="1.5" />
          <circle cx="12" cy="9" r="1.5" />
          <circle cx="16.5" cy="9" r="1.5" />
          <circle cx="7.5" cy="15" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="15" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="16.5" cy="15" r="1.5" />
        </svg>
      );
    case 'tictactoe':
      return (
        <svg {...baseSvg} className={className}>
          <line x1="9" y1="3" x2="9" y2="21" />
          <line x1="15" y1="3" x2="15" y2="21" />
          <line x1="3" y1="9" x2="21" y2="9" />
          <line x1="3" y1="15" x2="21" y2="15" />
          <line x1="4.5" y1="4.5" x2="7.5" y2="7.5" />
          <line x1="7.5" y1="4.5" x2="4.5" y2="7.5" />
          <circle cx="18" cy="18" r="1.5" />
        </svg>
      );
    case 'scrabble':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="4" y="4" width="16" height="16" rx="2.5" />
          <path d="M9.5 16 12 8l2.5 8" />
          <line x1="10.2" y1="13.5" x2="13.8" y2="13.5" />
        </svg>
      );
    case 'virus':
      return (
        <svg {...baseSvg} className={className}>
          <circle cx="12" cy="12" r="5" />
          <circle cx="10.5" cy="11" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="13.5" cy="13" r="0.8" fill="currentColor" stroke="none" />
          <line x1="12" y1="3" x2="12" y2="7" />
          <line x1="12" y1="17" x2="12" y2="21" />
          <line x1="3" y1="12" x2="7" y2="12" />
          <line x1="17" y1="12" x2="21" y2="12" />
          <line x1="5.8" y1="5.8" x2="8.5" y2="8.5" />
          <line x1="15.5" y1="15.5" x2="18.2" y2="18.2" />
          <line x1="18.2" y1="5.8" x2="15.5" y2="8.5" />
          <line x1="8.5" y1="15.5" x2="5.8" y2="18.2" />
        </svg>
      );
    case 'oca':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M4 17c0-4 3-6 7-6h3c2.5 0 4-1.5 4-4a2.5 2.5 0 0 0-5 0c0 1.5-1 2.5-3 2.5" />
          <path d="M18 6l2.5-.5L19 7.5" />
          <path d="M8 17v3" />
          <path d="M12 17v3" />
        </svg>
      );
    case 'impostor':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M3 10h18" />
          <path d="M6 10l1.5-5h9L18 10" />
          <circle cx="8.5" cy="15" r="2.2" />
          <circle cx="15.5" cy="15" r="2.2" />
          <line x1="10.7" y1="15" x2="13.3" y2="15" />
        </svg>
      );
    case 'pinturillo':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z" />
          <path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7" />
        </svg>
      );
    case 'yahtzee':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <circle cx="8.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="8.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'pueblo':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          <path d="M16 5l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z" />
        </svg>
      );
    case 'domino':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="6" y="2.5" width="12" height="19" rx="2" />
          <line x1="6" y1="12" x2="18" y2="12" />
          <circle cx="12" cy="7.2" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="9.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="18.2" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'presidente':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M3 17h18l-1.5-9-4.5 4-3-6-3 6-4.5-4L3 17Z" />
          <line x1="5" y1="20" x2="19" y2="20" />
        </svg>
      );
    case 'mentiroso':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
          <circle cx="12" cy="12" r="2.5" />
          <line x1="4" y1="4" x2="20" y2="20" />
        </svg>
      );
    case 'uno':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="5" y="3" width="14" height="18" rx="2.5" />
          <ellipse cx="12" cy="12" rx="4.5" ry="6.5" transform="rotate(-20 12 12)" />
        </svg>
      );
    case 'ronda':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="5" width="11" height="15" rx="2" />
          <rect x="10" y="4" width="11" height="15" rx="2" />
          <circle cx="15.5" cy="11.5" r="2" />
        </svg>
      );
    case 'jenga':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="5" y="16" width="14" height="3.5" rx="0.8" />
          <rect x="6" y="11.5" width="12" height="3.5" rx="0.8" />
          <rect x="5" y="7" width="14" height="3.5" rx="0.8" />
          <rect x="7" y="3" width="10" height="3" rx="0.8" />
        </svg>
      );
    case 'chinchon':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="5" width="10" height="14" rx="2" />
          <rect x="7" y="4" width="10" height="14" rx="2" />
          <rect x="11" y="5" width="10" height="14" rx="2" />
        </svg>
      );
    case 'poker':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M12 3c-4 4.5-7 7.5-7 10.5A4 4 0 0 0 12 16a4 4 0 0 0 7-2.5C19 10.5 16 7.5 12 3Z" />
          <path d="M12 16v5" />
          <path d="M9 21h6" />
        </svg>
      );
    case 'monopoly':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20h14V9.5" />
          <path d="M10 20v-5h4v5" />
        </svg>
      );
    case 'catan':
      return (
        <svg {...baseSvg} className={className}>
          <polygon points="12 2 20 6.5 20 15.5 12 20 4 15.5 4 6.5" />
          <circle cx="12" cy="11" r="2.5" />
        </svg>
      );
    case 'memory':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="4" width="9" height="13" rx="2" />
          <rect x="12" y="7" width="9" height="13" rx="2" fill="currentColor" fillOpacity="0.14" />
          <circle cx="7.5" cy="10.5" r="1.5" />
          <circle cx="16.5" cy="13.5" r="1.5" />
        </svg>
      );
    case 'checkers':
      return (
        <svg {...baseSvg} className={className}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'chess':
      return (
        <svg {...baseSvg} className={className}>
          <path d="M8 20h8" />
          <path d="M7 17h10l-1-3H8l-1 3Z" />
          <path d="M9 14c0-3 1.5-5 1.5-6.5a2 2 0 1 1 3 0C13.5 9 15 11 15 14" />
          <path d="M12 3v2.5M10.7 4.2h2.6" />
        </svg>
      );
    case 'bingo':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <line x1="3" y1="9.5" x2="21" y2="9.5" />
          <line x1="9" y1="9.5" x2="9" y2="20" />
          <line x1="15" y1="9.5" x2="15" y2="20" />
          <circle cx="6" cy="14.5" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="14.5" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="18" cy="14.5" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'cluedo':
      return (
        <svg {...baseSvg} className={className}>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <line x1="15.5" y1="15.5" x2="21" y2="21" />
          <circle cx="10.5" cy="10.5" r="2.2" />
        </svg>
      );
    case 'billiards':
      return (
        <svg {...baseSvg} className={className}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="10.5" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="12" cy="13.5" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'rummy':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="4" y="3.5" width="9" height="14" rx="1.8" />
          <rect x="11" y="6.5" width="9" height="14" rx="1.8" />
          <circle cx="8.5" cy="9" r="1.1" fill="currentColor" stroke="none" />
          <path d="M14 11.5h3M15.5 10v3" />
          <circle cx="15.5" cy="16.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'humanidad':
      return (
        <svg {...baseSvg} className={className}>
          <rect x="3.5" y="4.5" width="10" height="14" rx="2" fill="currentColor" stroke="none" />
          <line x1="6" y1="9" x2="11" y2="9" stroke="#ffffff" strokeWidth="1.6" />
          <line x1="6" y1="12.5" x2="9.5" y2="12.5" stroke="#ffffff" strokeWidth="1.6" />
          <rect x="11" y="6" width="9.5" height="13.5" rx="2" />
          <line x1="13.5" y1="11" x2="18" y2="11" />
          <line x1="13.5" y1="14.5" x2="17" y2="14.5" />
        </svg>
      );
  }
};

export const IconGamepad: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <rect x="2" y="6" width="20" height="12" rx="4" />
    <line x1="6" y1="12" x2="10" y2="12" />
    <line x1="8" y1="10" x2="8" y2="14" />
    <circle cx="15.5" cy="10.5" r="0.75" />
    <circle cx="17.5" cy="13.5" r="0.75" />
  </svg>
);

export const IconCalendar: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

export const IconTrophy: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M4 22h16" />
    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </svg>
);

export const IconSun: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2" />
    <path d="M12 20v2" />
    <path d="m4.93 4.93 1.41 1.41" />
    <path d="m17.66 17.66 1.41 1.41" />
    <path d="M2 12h2" />
    <path d="M20 12h2" />
    <path d="m6.34 17.66-1.41 1.41" />
    <path d="m19.07 4.93-1.41 1.41" />
  </svg>
);

export const IconMoon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
  </svg>
);

export const IconHelp: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <circle cx="12" cy="12" r="10" />
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

export const IconDownload: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

export const IconUpload: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

export const IconVolume: React.FC<{ muted: boolean; className?: string }> = ({ muted, className = 'w-5 h-5' }) =>
  muted ? (
    <svg {...baseSvg} className={className}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="22" y1="9" x2="16" y2="15" />
      <line x1="16" y1="9" x2="22" y2="15" />
    </svg>
  ) : (
    <svg {...baseSvg} className={className}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );

export const IconRefresh: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

export const IconMaximize: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M8 3H5a2 2 0 0 0-2 2v3" />
    <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
    <path d="M3 16v3a2 2 0 0 0 2 2h3" />
    <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
  </svg>
);

export const IconMinimize: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
  </svg>
);

export const IconRotateDevice: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <rect x="6" y="3" width="12" height="18" rx="2" transform="rotate(90 12 12)" />
    <path d="M16 3.5l2.5 2.5L16 8.5" />
  </svg>
);

export const IconClose: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const IconSearch: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

export const IconChevronDown: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

export const IconChevronRight: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <polyline points="9 18 15 12 9 6" />
  </svg>
);

export const IconFlag: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
    <line x1="4" y1="22" x2="4" y2="15" />
  </svg>
);

export const IconUndo: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
  </svg>
);

export const IconPencil: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </svg>
);

export const IconEraser: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
    <path d="M22 21H7" />
    <path d="m5 11 9 9" />
  </svg>
);

export const IconLightbulb: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
    <path d="M9 18h6" />
    <path d="M10 22h4" />
  </svg>
);

export const IconBackspace: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
    <line x1="18" y1="9" x2="12" y2="15" />
    <line x1="12" y1="9" x2="18" y2="15" />
  </svg>
);

export const IconCheck: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export const IconShare: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
  </svg>
);

export const IconWhatsApp: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
  </svg>
);

export const IconCopy: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const IconGrid: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
  </svg>
);

export const IconUsers: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

export const IconKofiCup: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className} aria-hidden="true">
    <path d="M3 7h13v6.5a5.5 5.5 0 0 1-5.5 5.5h-2A5.5 5.5 0 0 1 3 13.5V7Z" />
    <path d="M16 8.5h2a2.75 2.75 0 0 1 0 5.5h-2" />
    <path
      d="M9.5 15.6s-2.9-1.85-2.9-3.7a1.6 1.6 0 0 1 2.9-.92 1.6 1.6 0 0 1 2.9.92c0 1.85-2.9 3.7-2.9 3.7Z"
      fill="currentColor"
      stroke="none"
    />
    <line x1="5" y1="21" x2="14" y2="21" />
  </svg>
);

export const SUITE_HOME_URL = 'https://xiviot.com/';

export const IconArrowLeft: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className} aria-hidden="true">
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

interface BackToSuiteLinkProps {
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

export const BackToSuiteLink: React.FC<BackToSuiteLinkProps> = ({
  compact = false,
  onClick,
  className = '',
}) => (
  <a
    href={SUITE_HOME_URL}
    aria-label="Volver a la Suite"
    onClick={onClick}
    className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--md-outline-variant)]/55 bg-[var(--md-surface-container)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] font-semibold whitespace-nowrap shrink-0 md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] active:scale-[0.98] ${
      compact ? 'min-h-[36px] sm:min-h-[40px] px-3 text-[11px] sm:text-xs' : 'min-h-[44px] px-3.5 text-xs'
    } ${className}`}
  >
    <IconArrowLeft className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} />
    <span>Suite</span>
  </a>
);

export const IconCards: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className} aria-hidden="true">
    <rect x="6" y="4" width="13" height="17" rx="2" />
    <path d="M4 8v10a2 2 0 0 0 2 2h9" />
    <path d="M12.5 9.5 14 12.5l-1.5 3-1.5-3 1.5-3Z" />
  </svg>
);

export const IconBackpack: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvg} className={className} aria-hidden="true">
    <path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z" />
    <path d="M9 6V4a3 3 0 0 1 6 0v2" />
    <path d="M8 14h8" />
    <path d="M8 10h8" />
  </svg>
);

export const IconInfo: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

export const IconBolt: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvg} className={className} aria-hidden="true">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);
