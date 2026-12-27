import React, { useEffect, useMemo, useState } from 'react';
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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--md-scrim)] backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Retos y logros ascendentes"
        className="w-full max-w-3xl max-h-[88dvh] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 rounded-t-[28px] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--md-outline-variant)]/75" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--md-outline-variant)]/35 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[var(--md-on-surface)] truncate">
              Retos ascendentes de la Suite
            </h2>
            <p className="font-mono-tabular tabular-nums text-xs text-[var(--md-on-surface-variant)] mt-0.5">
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
                className="md-transition min-h-[40px] px-4 rounded-full bg-[var(--md-success)] text-white hover:opacity-92 text-xs font-bold whitespace-nowrap active:scale-[0.98]"
              >
                Reclamar todo (+{totalReadyXoin.toLocaleString('es-ES')} Xoin)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar retos"
              className="md-transition h-10 w-10 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <IconClose className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="px-5 py-3 border-b border-[var(--md-outline-variant)]/30 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[var(--md-surface-container)]/60">
          <div className="flex flex-wrap items-center gap-1.5">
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
                  className={`md-transition min-h-[36px] px-3.5 rounded-full text-xs font-semibold ${
                    active
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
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
            className="min-h-[36px] px-3.5 rounded-full border border-[var(--md-outline-variant)]/60 bg-[var(--md-surface-container-low)] text-xs font-semibold text-[var(--md-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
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
        <div className="flex-1 min-h-0 overflow-y-auto native-scroll lg:md-scrollbar p-4 sm:p-5 space-y-2.5">
          {visibleChallenges.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--md-on-surface-variant)]">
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
                  className={`md-transition rounded-[24px] border p-4 ${
                    item.isReadyToClaim
                      ? 'border-[var(--md-success)]/45 bg-[var(--md-success-container)]/45'
                      : item.isAllCompleted
                      ? 'border-[var(--md-outline-variant)]/35 bg-[var(--md-surface-container)]/70'
                      : 'border-[var(--md-outline-variant)]/40 bg-[var(--md-surface-container)]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] flex items-center justify-center shrink-0 text-[var(--md-on-surface-variant)] mt-0.5">
                        {def.gameId === 'suite' ? (
                          <IconTrophy className="w-4 h-4" />
                        ) : (
                          <GameIcon id={def.gameId} className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--md-on-surface-variant)]">
                          <span className="font-semibold text-[var(--md-on-surface)]">
                            {def.gameName}
                          </span>
                          <span>·</span>
                          <span className="font-mono-tabular tabular-nums">
                            Nivel {Math.min(item.claimedCount + 1, item.totalTiers)}/{item.totalTiers}
                          </span>
                          {!item.isAllCompleted && (
                            <>
                              <span>·</span>
                              <span className="font-mono-tabular tabular-nums font-semibold text-[var(--md-success)]">
                                +{item.currentReward.toLocaleString('es-ES')} Xoin
                              </span>
                            </>
                          )}
                        </div>

                        <div className="text-sm font-bold text-[var(--md-on-surface)] leading-snug">
                          {def.title}
                        </div>
                        <p className="text-xs text-[var(--md-on-surface-variant)]">
                          {def.describe(item.currentTarget)}
                        </p>

                        {/* Progress bar */}
                        <div className="pt-1.5 space-y-1">
                          <div className="h-1.5 w-full rounded-full bg-[var(--md-surface-container-highest)] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                item.isReadyToClaim || item.isAllCompleted
                                  ? 'bg-[var(--md-success)]'
                                  : 'bg-[var(--md-primary)]'
                              }`}
                              style={{ width: `${item.progressPct}%` }}
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular tabular-nums">
                            <span className="text-[var(--md-on-surface)] font-semibold">
                              {valueStr} / {targetStr}
                            </span>
                            <span className="text-[var(--md-on-surface-variant)]">
                              Escalado:{' '}
                              {def.tiers.map((t, idx) => (
                                <React.Fragment key={t}>
                                  {idx > 0 && ' → '}
                                  <span
                                    className={
                                      idx < item.claimedCount
                                        ? 'line-through opacity-50'
                                        : idx === item.activeTierIndex && !item.isAllCompleted
                                        ? 'font-bold text-[var(--md-on-surface)]'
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
                          className="md-transition min-h-[44px] px-4 rounded-full bg-[var(--md-success)] hover:opacity-92 text-white text-xs font-bold whitespace-nowrap active:scale-[0.98]"
                        >
                          Reclamar +{item.currentReward.toLocaleString('es-ES')} Xoin
                        </button>
                      ) : item.isAllCompleted ? (
                        <span className="min-h-[38px] px-3.5 rounded-full bg-[var(--md-success-container)] text-[var(--md-on-success-container)] text-xs font-semibold inline-flex items-center gap-1">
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
                          className="md-transition min-h-[44px] px-4 rounded-full border border-[var(--md-outline-variant)]/70 bg-[var(--md-surface-container-low)] text-xs font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] whitespace-nowrap"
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
