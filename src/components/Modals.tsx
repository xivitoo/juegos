import React, { useMemo, useState } from 'react';
import { GAME_CATALOG, GameCatalogItem, GameId } from '../types/games';
import { soundService } from '../services/soundService';
import { BackToSuiteLink, BrandLogo, GameIcon, IconClose, IconSearch } from './Icons';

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GAME_CATALOG;
    return GAME_CATALOG.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.shortDesc.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-neutral-50/98 dark:bg-[#0f0f0f]/98 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar juego"
    >
      <div className="max-w-4xl w-full mx-auto px-3 sm:px-6 pt-header-safe pb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <BrandLogo className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl" />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white truncate">
              Juegos by XivIoT
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              {GAME_CATALOG.length} juegos clásicos offline
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <BackToSuiteLink onClick={() => soundService.tap()} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector"
            className="h-11 w-11 rounded-xl flex items-center justify-center bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors shrink-0"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 pb-4">
        <div className="relative">
          <IconSearch className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar juego o categoría..."
            autoFocus
            className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto native-scroll pb-8">
        <div className="max-w-4xl w-full mx-auto px-4 sm:px-6">
          {filtered.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 py-8 text-center">
              No se encontraron juegos con esa búsqueda.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                    className={`min-h-[74px] p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-all active:scale-[0.98] ${
                      selected
                        ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                        : 'bg-white dark:bg-[#171717] border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800/70'
                    }`}
                  >
                    <div
                      className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border ${
                        selected
                          ? 'border-white/20 bg-white/10 dark:border-black/15 dark:bg-black/10'
                          : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1c1c1c]'
                      }`}
                    >
                      <GameIcon id={game.id} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">{game.name}</span>
                        <span
                          className={`text-[11px] shrink-0 ${
                            selected
                              ? 'text-neutral-300 dark:text-neutral-600'
                              : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {game.category}
                        </span>
                      </div>
                      <p
                        className={`text-xs mt-0.5 line-clamp-1 ${
                          selected
                            ? 'text-neutral-300 dark:text-neutral-600'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {game.shortDesc}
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
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-neutral-50/98 dark:bg-[#0f0f0f]/98 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`Reglas de ${game.name}`}
    >
      <div className="max-w-2xl w-full mx-auto px-3 sm:px-6 pt-header-safe pb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <BrandLogo className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl" />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white truncate">
              Juegos by XivIoT
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              Reglas y guía rápida
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <BackToSuiteLink onClick={() => soundService.tap()} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reglas"
            className="h-11 w-11 rounded-xl flex items-center justify-center bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors shrink-0"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto native-scroll pb-10">
        <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 pt-4 space-y-6">
          <div className="border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">{game.category}</div>
            <h2 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white mt-1">
              {game.name}
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">{game.shortDesc}</p>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">Cómo jugar</h3>
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800 border-y border-neutral-200 dark:border-neutral-800">
              {game.rules.map((rule, idx) => (
                <li
                  key={idx}
                  className="py-3.5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300 flex gap-3"
                >
                  <span className="font-mono-tabular text-xs font-semibold text-neutral-400 dark:text-neutral-500 pt-0.5">
                    0{idx + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800">
            <div className="text-xs font-semibold text-neutral-950 dark:text-white">Controles</div>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">{game.controls}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors active:scale-[0.98]"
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
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-neutral-50/98 dark:bg-[#0f0f0f]/98 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Instalar aplicación"
    >
      <div className="max-w-md w-full mx-auto px-3 sm:px-4 pt-header-safe pb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <BrandLogo className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl" />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white truncate">
              Juegos by XivIoT
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              Aplicación web offline
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <BackToSuiteLink onClick={() => soundService.tap()} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía"
            className="h-11 w-11 rounded-xl flex items-center justify-center bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors shrink-0"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div className="max-w-md w-full mx-auto px-6 py-8 space-y-5">
        <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
          Instalar en iPhone o iPad
        </h2>
        <ol className="space-y-3 text-sm text-neutral-700 dark:text-neutral-300 divide-y divide-neutral-200 dark:divide-neutral-800">
          <li className="pt-3">01. Pulsa el botón Compartir en la barra inferior de Safari.</li>
          <li className="pt-3">02. Desliza hacia abajo y selecciona Añadir a pantalla de inicio.</li>
          <li className="pt-3">03. Pulsa Añadir para jugar 100 % sin conexión.</li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold"
        >
          Entendido
        </button>
      </div>
    </div>
  );
};
