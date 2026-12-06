import React, { useMemo, useState } from 'react';
import { GAME_CATALOG, GameId } from '../types/games';
import { EvaluatedChallenge } from '../services/challengesService';
import { soundService } from '../services/soundService';
import { GameIcon, IconCheck, IconClose, IconTrophy } from './Icons';

type ChallengeFilter = 'all' | 'ready' | 'current' | 'completed';

interface ChallengesModalProps {
  open: boolean;
  activeGame: GameId;
  challenges: EvaluatedChallenge[];
  onClaim: (id: string) => void;
  onClaimAll: () => void;
  onSelectGame: (id: GameId) => void;
  onClose: () => void;
}

function formatMetricValue(val: number | null, unit: string, isLte: boolean): string {
  if (val === null || (isLte && val <= 0)) return 'Sin marca';
  if (unit === 'seg') {
    const m = Math.floor(val / 60);
    const s = val % 60;
    return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
  }
  return `${val.toLocaleString('es-ES')} ${unit}`;
}

export const ChallengesModal: React.FC<ChallengesModalProps> = ({
  open,
  activeGame,
  challenges,
  onClaim,
  onClaimAll,
  onSelectGame,
  onClose,
}) => {
  const [filter, setFilter] = useState<ChallengeFilter>('all');
  const [gameScope, setGameScope] = useState<string>('all');

  const readyChallenges = useMemo(
    () => challenges.filter((c) => c.isReadyToClaim),
    [challenges]
  );
  const totalReadyXoin = useMemo(
    () => readyChallenges.reduce((sum, c) => sum + c.currentReward, 0),
    [readyChallenges]
  );
  const completedTiersCount = useMemo(
    () => challenges.reduce((sum, c) => sum + c.claimedCount, 0),
    [challenges]
  );
  const totalTiersCount = useMemo(
    () => challenges.reduce((sum, c) => sum + c.totalTiers, 0),
    [challenges]
  );

  const visibleChallenges = useMemo(() => {
    const filtered = challenges.filter((item) => {
      if (gameScope !== 'all' && item.def.gameId !== gameScope) return false;
      if (filter === 'ready') return item.isReadyToClaim;
      if (filter === 'current') return item.def.gameId === activeGame;
      if (filter === 'completed') return item.isAllCompleted;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.isReadyToClaim !== b.isReadyToClaim) return a.isReadyToClaim ? -1 : 1;
      const aActive = a.def.gameId === activeGame;
      const bActive = b.def.gameId === activeGame;
      if (aActive !== bActive) return aActive ? -1 : 1;
      if (a.isAllCompleted !== b.isAllCompleted) return a.isAllCompleted ? 1 : -1;
      return b.progressPct - a.progressPct;
    });
  }, [challenges, filter, gameScope, activeGame]);

  if (!open) return null;

  const activeGameName = GAME_CATALOG.find((g) => g.id === activeGame)?.name || 'Actual';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Retos y logros ascendentes"
        className="w-full max-w-3xl max-h-[88dvh] bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white truncate">
              Retos ascendentes de la Suite
            </h2>
            <p className="font-mono-tabular text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {completedTiersCount} / {totalTiersCount} niveles completados ·{' '}
              {challenges.length} retos en {GAME_CATALOG.length} juegos
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {readyChallenges.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  soundService.win();
                  onClaimAll();
                }}
                className="min-h-[40px] px-3 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold whitespace-nowrap active:scale-[0.98]"
              >
                Reclamar todo (+{totalReadyXoin.toLocaleString('es-ES')} Xoin)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar retos"
              className="h-10 w-10 rounded-xl flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <IconClose className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-neutral-50/70 dark:bg-neutral-900/40">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: `Todos (${challenges.length})` },
                { id: 'ready', label: `Listos (${readyChallenges.length})` },
                { id: 'current', label: activeGameName },
                { id: 'completed', label: 'Completados' },
              ] as const
            ).map((tabItem) => {
              const active = filter === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setFilter(tabItem.id);
                  }}
                  className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800'
                  }`}
                >
                  {tabItem.label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Filtrar retos por juego"
            value={gameScope}
            onChange={(e) => {
              soundService.tap();
              setGameScope(e.target.value);
            }}
            className="min-h-[36px] px-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-900 dark:text-white"
          >
            <option value="all">Todos los juegos + Suite</option>
            <option value="suite">Retos globales de la Suite</option>
            {GAME_CATALOG.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        {/* List */}
        <div className="flex-1 min-h-0 overflow-y-auto native-scroll p-3 sm:p-4 space-y-2.5">
          {visibleChallenges.length === 0 ? (
            <div className="py-12 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No hay retos que coincidan con el filtro seleccionado.
            </div>
          ) : (
            visibleChallenges.map((item) => {
              const { def } = item;
              const isLte = def.comparator === 'lte';
              const valueStr = formatMetricValue(item.rawValue, def.unit, isLte);
              const targetStr = isLte
                ? `≤ ${item.currentTarget.toLocaleString('es-ES')} ${def.unit}`
                : `${item.currentTarget.toLocaleString('es-ES')} ${def.unit}`;

              return (
                <div
                  key={def.id}
                  className={`rounded-2xl border p-3.5 transition-colors ${
                    item.isReadyToClaim
                      ? 'border-emerald-500/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                      : item.isAllCompleted
                      ? 'border-neutral-200/80 dark:border-neutral-800/80 bg-neutral-50/70 dark:bg-neutral-900/40'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1c1c1c] flex items-center justify-center shrink-0 text-neutral-700 dark:text-neutral-300 mt-0.5">
                        {def.gameId === 'suite' ? (
                          <IconTrophy className="w-4 h-4" />
                        ) : (
                          <GameIcon id={def.gameId} className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                          <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                            {def.gameName}
                          </span>
                          <span>·</span>
                          <span className="font-mono-tabular">
                            Nivel {Math.min(item.claimedCount + 1, item.totalTiers)}/{item.totalTiers}
                          </span>
                          {!item.isAllCompleted && (
                            <>
                              <span>·</span>
                              <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                                +{item.currentReward.toLocaleString('es-ES')} Xoin
                              </span>
                            </>
                          )}
                        </div>

                        <div className="text-sm font-bold text-neutral-950 dark:text-white leading-snug">
                          {def.title}
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-300">
                          {def.describe(item.currentTarget)}
                        </p>

                        {/* Progress bar */}
                        <div className="pt-1 space-y-1">
                          <div className="h-1.5 w-full rounded-sm bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                item.isReadyToClaim || item.isAllCompleted
                                  ? 'bg-emerald-600 dark:bg-emerald-500'
                                  : 'bg-neutral-900 dark:bg-white'
                              }`}
                              style={{ width: `${item.progressPct}%` }}
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
                            <span className="text-neutral-700 dark:text-neutral-300 font-semibold">
                              {valueStr} / {targetStr}
                            </span>
                            <span className="text-neutral-500 dark:text-neutral-400">
                              Escalado:{' '}
                              {def.tiers.map((t, idx) => (
                                <React.Fragment key={t}>
                                  {idx > 0 && ' → '}
                                  <span
                                    className={
                                      idx < item.claimedCount
                                        ? 'line-through opacity-50'
                                        : idx === item.activeTierIndex && !item.isAllCompleted
                                        ? 'font-bold text-neutral-950 dark:text-white'
                                        : 'opacity-70'
                                    }
                                  >
                                    {t.toLocaleString('es-ES')}
                                  </span>
                                </React.Fragment>
                              ))}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2 self-end sm:self-center">
                      {item.isReadyToClaim ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundService.win();
                            onClaim(def.id);
                          }}
                          className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap active:scale-[0.98]"
                        >
                          Reclamar +{item.currentReward.toLocaleString('es-ES')} Xoin
                        </button>
                      ) : item.isAllCompleted ? (
                        <span className="min-h-[38px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <IconCheck className="w-3.5 h-3.5" />
                          Completado
                        </span>
                      ) : def.gameId !== 'suite' && def.gameId !== activeGame ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectGame(def.gameId as GameId);
                            onClose();
                          }}
                          className="min-h-[44px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
                        >
                          Jugar
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
