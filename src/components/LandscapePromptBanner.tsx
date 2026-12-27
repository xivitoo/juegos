import React, { useEffect, useState } from 'react';
import { GameId } from '../types/games';

export const LANDSCAPE_RECOMMENDED_GAMES: Partial<Record<GameId, string>> = {
  billiards: 'La mesa de billar 2:1 y el taco se ven al completo mucho mejor en horizontal.',
  pong: 'La cancha arcade se disfruta más ancha y precisa en modo horizontal.',
  oca: 'El tablero espiral 9×7 y los marcadores caben enteros en horizontal.',
  parchis: 'Verás el tablero completo, tus 4 fichas y los turnos sin apretar botones.',
  catan: 'El mapa hexagonal, tus recursos y el panel de construcción lucen mejor en horizontal.',
  monopoly: 'El tablero 11×11 y el inspector de propiedades se ven juntos en horizontal.',
  cluedo: 'Tendrás la mansión 11×11 y tu libreta de pistas lado a lado en horizontal.',
  battleship: 'Tus dos flotas (propia y radar enemigo) se ven a la vez en horizontal.',
  scrabble: 'El tablero 15×15 y tu atril completo respiran mucho mejor en horizontal.',
  rummy: 'Las combinaciones de mesa y tu atril completo caben sin desplazamientos.',
  humanidad: 'La carta negra, propuestas y tu mano completa se leen mejor en horizontal.',
  poker: 'La mesa ovalada con todos los asientos y tus botones se ven de un vistazo.',
  roulette: 'La ruleta europea y el tapete de apuestas se muestran juntos en horizontal.',
  bingo: 'El bombo, los números cantados y tus cartones caben sin hacer scroll.',
  pinturillo: 'El lienzo de dibujo y el chat de respuestas se ven lado a lado en horizontal.',
  yahtzee: 'Los 5/6 dados y la tabla completa de puntuaciones caben de una vez.',
  domino: 'La cadena de fichas y tu mano se despliegan mejor en pantalla horizontal.',
  solitaire: 'Las 7 columnas y las pilas superiores quedan mucho más claras en horizontal.',
  virus: 'Los 4 cuerpos y tus cartas se distinguen completos en horizontal.',
  uno: 'La mesa de juego y toda tu mano se ven más amplias en horizontal.',
  chinchon: 'El mazo, descarte y tus cartas caben cómodos en horizontal.',
  presidente: 'La mesa central y tus cartas ordenadas se ven sin compresión.',
  mentiroso: 'Los asientos y tu mano se visualizan completos en horizontal.',
  ronda: 'Las cartas en mesa y las capturas de ambos jugadores caben juntas.',
};

interface LandscapePromptBannerProps {
  activeGame: GameId;
  restartNonce: number;
  hidden?: boolean;
  onRequestFullscreenLandscape?: () => void;
}

export const LandscapePromptBanner: React.FC<LandscapePromptBannerProps> = ({
  activeGame,
  restartNonce,
  hidden = false,
  onRequestFullscreenLandscape,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024 && window.innerHeight > window.innerWidth;
  });

  const recommendation = LANDSCAPE_RECOMMENDED_GAMES[activeGame];

  // Reset visibility at the start of a match (game change or restart)
  useEffect(() => {
    setDismissed(false);
  }, [activeGame, restartNonce]);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerWidth < 1024 && window.innerHeight > window.innerWidth;
      setIsPortraitMobile(portrait);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (hidden || !recommendation || !isPortraitMobile || dismissed) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Recomendación de pantalla horizontal"
      className="fixed inset-x-3 top-20 z-40 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md pointer-events-auto"
    >
      <div className="rounded-[24px] border border-[var(--md-warning)]/35 bg-[var(--md-surface-container-low)]/95 backdrop-blur-md shadow-lg p-3.5 flex flex-col gap-2.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--md-warning-container)] text-[var(--md-on-warning-container)] flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
              aria-hidden="true"
            >
              <rect x="6" y="3" width="12" height="18" rx="2" transform="rotate(90 12 12)" />
              <path d="M16 4l2.5 2.5L16 9" />
            </svg>
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-xs font-bold text-[var(--md-on-surface)]">
              Mejor experiencia en horizontal
            </div>
            <p className="text-[11px] leading-snug text-[var(--md-on-surface-variant)]">
              {recommendation}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="min-h-[36px] px-3.5 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-[11px] font-semibold md-transition hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            Entendido
          </button>
          {onRequestFullscreenLandscape && (
            <button
              type="button"
              onClick={() => {
                onRequestFullscreenLandscape();
                setDismissed(true);
              }}
              className="min-h-[36px] px-3.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-semibold md-transition hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              Girar y ampliar
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

