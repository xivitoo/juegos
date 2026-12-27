import React, { useEffect, useMemo, useState } from 'react';
import { GAME_CATALOG, GameCatalogItem, GameId } from '../types/games';
import { soundService } from '../services/soundService';
import { BackToSuiteLink, BrandLogo, GameIcon, IconClose, IconSearch } from './Icons';

function useEscapeClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
}

interface GameSelectorModalProps {
  open: boolean;
  activeGame: GameId;
  onSelect: (id: GameId) => void;
  onClose: () => void;
}

export const GameSelectorModal: React.FC<GameSelectorModalProps> = ({
  open,
  activeGame,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');

  useEscapeClose(open, onClose);

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(GAME_CATALOG.map((g) => g.category)));
    return ['Todas', ...uniq];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GAME_CATALOG.filter((g) => {
      if (selectedCategory !== 'Todas' && g.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.shortDesc.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCategory]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-[var(--md-scrim)] backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar juego"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-4xl h-[92dvh] sm:h-[84dvh] rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-2 border-b border-[var(--md-outline-variant)]/40 bg-[var(--md-surface-container-low)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo className="h-10 w-10 rounded-2xl" />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-[var(--md-on-surface)] truncate">
                Catálogo de juegos
              </div>
              <div className="text-[11px] text-[var(--md-on-surface-variant)] truncate tabular-nums">
                {GAME_CATALOG.length} juegos · Offline y salas online
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <BackToSuiteLink compact onClick={() => soundService.tap()} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar selector"
              className="h-11 w-11 rounded-full flex items-center justify-center bg-[var(--md-surface-container)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <IconClose className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-6 pt-3 pb-2.5 space-y-2.5 bg-[var(--md-surface)] shrink-0">
          <div className="relative">
            <IconSearch className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar juego o categoría..."
              autoFocus
              className="w-full min-h-[46px] pl-11 pr-4 rounded-full bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/55 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto native-scroll pb-0.5">
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setSelectedCategory(cat);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                    active
                      ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
                      : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto native-scroll md-scrollbar px-4 sm:px-6 pb-6 pt-1">
          {filtered.length === 0 ? (
            <p className="text-sm text-[var(--md-on-surface-variant)] py-10 text-center">
              No se encontraron juegos con esa búsqueda.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filtered.map((game) => {
                const selected = game.id === activeGame;
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelect(game.id);
                    }}
                    className={`min-h-[76px] p-3.5 rounded-[24px] border text-left flex items-center gap-3 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                      selected
                        ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] border-[var(--md-tertiary)]/40'
                        : 'bg-[var(--md-surface-container-low)] border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                    }`}
                  >
                    <div
                      className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
                          : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]'
                      }`}
                    >
                      <GameIcon id={game.id} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">{game.name}</span>
                      </div>
                      <p
                        className={`text-xs mt-0.5 line-clamp-1 ${
                          selected
                            ? 'text-[var(--md-on-tertiary-container)]/80'
                            : 'text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        {game.category} · {game.shortDesc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface RulesModalProps {
  open: boolean;
  game: GameCatalogItem;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ open, game, onClose }) => {
  useEscapeClose(open, onClose);
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-[var(--md-scrim)] backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Reglas de ${game.name}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88dvh] rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 flex flex-col overflow-hidden"
      >
        <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2 border-b border-[var(--md-outline-variant)]/40 bg-[var(--md-surface-container-low)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] flex items-center justify-center shrink-0">
              <GameIcon id={game.id} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-[var(--md-on-surface)] truncate">
                {game.name}
              </div>
              <div className="text-[11px] text-[var(--md-on-surface-variant)] truncate">
                {game.category} · Reglas y guía rápida
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reglas"
            className="h-11 w-11 rounded-full flex items-center justify-center bg-[var(--md-surface-container)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto native-scroll px-5 py-5 space-y-5">
          <p className="text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
            {game.shortDesc}
          </p>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-[var(--md-on-surface)]">Cómo jugar</h3>
            <ul className="divide-y divide-[var(--md-outline-variant)]/35 border-y border-[var(--md-outline-variant)]/35">
              {game.rules.map((rule, idx) => (
                <li
                  key={idx}
                  className="py-3 text-sm leading-relaxed text-[var(--md-on-surface)] flex gap-3"
                >
                  <span className="font-mono tabular-nums text-xs font-semibold text-[var(--md-tertiary)] pt-0.5 shrink-0">
                    0{idx + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/40">
            <div className="text-xs font-bold text-[var(--md-on-surface)]">Controles</div>
            <p className="text-sm text-[var(--md-on-surface-variant)] mt-1">{game.controls}</p>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[var(--md-outline-variant)]/40 bg-[var(--md-surface-container-low)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-full bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-sm font-semibold hover:opacity-90 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            Volver al juego
          </button>
        </div>
      </div>
    </div>
  );
};

interface IOSInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export const IOSInstallModal: React.FC<IOSInstallModalProps> = ({ open, onClose }) => {
  useEscapeClose(open, onClose);
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-[var(--md-scrim)] backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Instalar aplicación"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 overflow-hidden"
      >
        <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2 border-b border-[var(--md-outline-variant)]/40 bg-[var(--md-surface-container-low)]">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo className="h-10 w-10 rounded-2xl" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[var(--md-on-surface)] truncate">
                Instalar en iPhone o iPad
              </div>
              <div className="text-[11px] text-[var(--md-on-surface-variant)] truncate">
                Aplicación web offline
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía"
            className="h-11 w-11 rounded-full flex items-center justify-center bg-[var(--md-surface-container)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <ol className="space-y-3 text-sm text-[var(--md-on-surface)] divide-y divide-[var(--md-outline-variant)]/35">
            <li className="pt-2 flex gap-3">
              <span className="font-mono tabular-nums text-xs font-semibold text-[var(--md-primary)] pt-0.5">01</span>
              <span>Pulsa el botón Compartir en la barra inferior de Safari.</span>
            </li>
            <li className="pt-3 flex gap-3">
              <span className="font-mono tabular-nums text-xs font-semibold text-[var(--md-primary)] pt-0.5">02</span>
              <span>Desliza hacia abajo y selecciona Añadir a pantalla de inicio.</span>
            </li>
            <li className="pt-3 flex gap-3">
              <span className="font-mono tabular-nums text-xs font-semibold text-[var(--md-primary)] pt-0.5">03</span>
              <span>Pulsa Añadir para jugar 100 % sin conexión.</span>
            </li>
          </ol>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-sm font-semibold hover:opacity-90 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
