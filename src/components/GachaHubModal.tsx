import React, { useEffect, useMemo, useState } from 'react';
import {
  BOOSTER_CATALOG,
  BoosterId,
  CARD_CATALOG,
  CardCollectionEntry,
  CardRarity,
  EconomyProfileDTO,
  getCardBonusPct,
  PACK_CATALOG,
  PackId,
  RARITY_CONFIG,
} from '../../server/gachaCatalog';
import {
  activateBoosterApi,
  fuseCardApi,
  openPackApi,
} from '../services/gachaClient';
import { soundService } from '../services/soundService';
import { storageService } from '../services/storageService';
import { GameId } from '../types/games';
import {
  GameIcon,
  IconBackpack,
  IconBolt,
  IconCards,
  IconCheck,
  IconClose,
  IconInfo,
  IconSearch,
} from './Icons';
import { PackOpeningStage } from './PackOpeningStage';
import { BackupControlsCard } from './BackupControlsCard';

export type GachaHubTab = 'store' | 'album' | 'backpack';

interface GachaHubModalProps {
  open: boolean;
  tab: GachaHubTab;
  onTabChange: (tab: GachaHubTab) => void;
  profile: EconomyProfileDTO;
  isOnline: boolean;
  activeGame: GameId;
  remainingBoosterSec: number;
  onSelectGame: (id: GameId) => void;
  onClose: () => void;
}

type AlbumFilter = 'all' | 'unlocked' | 'locked' | 'fusible';

export function formatDurationMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getReadyFusionsForEntry(
  entry: CardCollectionEntry
): Array<{ fromTier: CardRarity; toTier: CardRarity; count: number; cost: number }> {
  const ready: Array<{ fromTier: CardRarity; toTier: CardRarity; count: number; cost: number }> = [];
  if (entry.normal >= 10) {
    ready.push({ fromTier: 'normal', toTier: 'silver', count: entry.normal, cost: 10 });
  }
  if (entry.silver >= 25) {
    ready.push({ fromTier: 'silver', toTier: 'gold', count: entry.silver, cost: 25 });
  }
  if (entry.gold >= 50) {
    ready.push({ fromTier: 'gold', toTier: 'holo', count: entry.gold, cost: 50 });
  }
  return ready;
}

export function countAllReadyFusions(profile: EconomyProfileDTO): number {
  let total = 0;
  for (const card of CARD_CATALOG) {
    const entry = profile.collection[card.gameId];
    if (entry && getReadyFusionsForEntry(entry).length > 0) {
      total += 1;
    }
  }
  return total;
}

function getTierCardClasses(tier: CardCollectionEntry['highestTier']): string {
  if (tier === 'holo') {
    return 'border-fuchsia-400/75 gacha-holo-foil bg-[var(--md-surface-container-low)]';
  }
  if (tier === 'gold') {
    return 'border-[var(--md-warning)]/55 bg-[var(--md-warning-container)]/35';
  }
  if (tier === 'silver') {
    return 'border-[var(--md-tertiary)]/55 bg-[var(--md-tertiary-container)]/35';
  }
  if (tier === 'normal') {
    return 'border-[var(--md-outline-variant)]/70 bg-[var(--md-surface-container)]';
  }
  return 'border-[var(--md-outline-variant)]/35 bg-[var(--md-surface-container)]/60 opacity-85';
}

function getNextFusionTarget(entry: CardCollectionEntry): {
  label: string;
  current: number;
  target: number;
} | null {
  if (entry.highestTier === 'holo' && entry.gold < 50 && entry.silver < 25 && entry.normal < 10) {
    return null;
  }
  if (entry.gold > 0 || entry.highestTier === 'gold') {
    return { label: 'Oro → Holográfica', current: entry.gold, target: 50 };
  }
  if (entry.silver > 0 || entry.highestTier === 'silver') {
    return { label: 'Plata → Oro', current: entry.silver, target: 25 };
  }
  return { label: 'Normal → Plata', current: entry.normal, target: 10 };
}

export const GachaHubModal: React.FC<GachaHubModalProps> = ({
  open,
  tab,
  onTabChange,
  profile,
  isOnline,
  activeGame,
  remainingBoosterSec,
  onSelectGame,
  onClose,
}) => {
  const [openingPackId, setOpeningPackId] = useState<PackId | null>(null);
  const [oddsOpenFor, setOddsOpenFor] = useState<PackId | null>(null);
  const [albumQuery, setAlbumQuery] = useState('');
  const [albumFilter, setAlbumFilter] = useState<AlbumFilter>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open || openingPackId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, openingPackId, onClose]);

  const albumStats = useMemo(() => {
    let unlocked = 0;
    let totalBonus = 0;
    let fusibleGames = 0;
    for (const card of CARD_CATALOG) {
      const entry = profile.collection[card.gameId];
      if (!entry || entry.highestTier === 'none') continue;
      unlocked += 1;
      totalBonus += getCardBonusPct(entry.highestTier);
      if (getReadyFusionsForEntry(entry).length > 0) fusibleGames += 1;
    }
    return { unlocked, totalBonus, fusibleGames };
  }, [profile.collection]);

  const totalBoostersOwned = useMemo(
    () =>
      (profile.boosters.boost_basic || 0) +
      (profile.boosters.boost_epic || 0) +
      (profile.boosters.boost_legendary || 0),
    [profile.boosters]
  );

  const filteredCards = useMemo(() => {
    const q = albumQuery.trim().toLowerCase();
    return CARD_CATALOG.filter((card) => {
      const entry = profile.collection[card.gameId] || {
        normal: 0,
        silver: 0,
        gold: 0,
        holo: 0,
        highestTier: 'none' as const,
      };
      if (q) {
        const hay = `${card.name} ${card.category} ${card.number}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (albumFilter === 'unlocked') return entry.highestTier !== 'none';
      if (albumFilter === 'locked') return entry.highestTier === 'none';
      if (albumFilter === 'fusible') return getReadyFusionsForEntry(entry).length > 0;
      return true;
    });
  }, [albumFilter, albumQuery, profile.collection]);

  if (!open) return null;

  const handleOpenPackRequest = async (packId: PackId) => {
    const res = await openPackApi(packId);
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    storageService.applyEconomyProfile(res.profile);
    return { ok: true as const, items: res.items };
  };

  const handleFuseCard = async (gameId: GameId, fromTier: CardRarity) => {
    const key = `${gameId}:${fromTier}`;
    if (busyKey) return;
    setBusyKey(key);
    setStatusFeedback(null);
    const res = await fuseCardApi(gameId, fromTier);
    setBusyKey(null);
    if (!res.ok) {
      soundService.error();
      setStatusFeedback({ type: 'error', text: res.error });
      return;
    }
    storageService.applyEconomyProfile(res.profile);
    soundService.win();
    try {
      navigator.vibrate?.([20, 25, 45]);
    } catch {
      // Ignore
    }
    setStatusFeedback({
      type: 'ok',
      text: `Fusión completada: nueva carta ${RARITY_CONFIG[res.newTier].label} (+${RARITY_CONFIG[res.newTier].bonusPct}% permanente máximo).`,
    });
  };

  const handleActivateBooster = async (boosterId: BoosterId) => {
    if (busyKey) return;
    setBusyKey(`booster:${boosterId}`);
    setStatusFeedback(null);
    const res = await activateBoosterApi(boosterId);
    setBusyKey(null);
    if (!res.ok) {
      soundService.error();
      setStatusFeedback({ type: 'error', text: res.error });
      return;
    }
    storageService.applyEconomyProfile(res.profile);
    soundService.win();
    try {
      navigator.vibrate?.([20, 30]);
    } catch {
      // Ignore
    }
    setStatusFeedback({
      type: 'ok',
      text: `${res.activeBooster.name} activado. Cuenta atrás iniciada.`,
    });
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sobres, Álbum y Mochila"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-[var(--md-scrim)] backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="w-full max-w-5xl max-h-[92dvh] rounded-t-[28px] sm:rounded-[28px] border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] shadow-2xl flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile grab handle */}
          <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-[var(--md-outline-variant)]/75" />
          </div>

          {/* Modal Header */}
          <div className="shrink-0 px-5 sm:px-6 py-3.5 border-b border-[var(--md-outline-variant)]/35 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-[var(--md-on-surface)] truncate">
                Sobres, Álbum y Mochila
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--md-on-surface-variant)] truncate">
                Colecciona cartas de los 40 juegos · Bonus permanentes y potenciadores globales
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {remainingBoosterSec > 0 && profile.activeBooster && (
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    onTabChange('backpack');
                  }}
                  className="md-transition min-h-[38px] px-3 rounded-full border border-[var(--md-warning)]/40 bg-[var(--md-warning-container)] text-[var(--md-on-warning-container)] font-mono-tabular tabular-nums text-xs font-bold flex items-center gap-1"
                >
                  <IconBolt className="w-3.5 h-3.5" />
                  <span>x{profile.activeBooster.multiplier}</span>
                  <span>·</span>
                  <span>{formatDurationMMSS(remainingBoosterSec)}</span>
                </button>
              )}

              <div className="min-h-[38px] px-3.5 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center font-mono-tabular tabular-nums text-xs font-bold">
                {profile.xoins.toLocaleString('es-ES')} Xoin
              </div>

              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  onClose();
                }}
                aria-label="Cerrar ventana"
                className="md-transition h-10 w-10 rounded-full border border-[var(--md-outline-variant)]/50 flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Hub Navigation Tabs */}
          <div className="shrink-0 px-5 sm:px-6 py-3 border-b border-[var(--md-outline-variant)]/30 bg-[var(--md-surface-container)]/50 grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'store' as const,
                  label: 'Tienda de Sobres',
                  icon: IconCards,
                  badge: null,
                },
                {
                  id: 'album' as const,
                  label: `Álbum (${albumStats.unlocked}/40)`,
                  icon: IconCheck,
                  badge: albumStats.fusibleGames > 0 ? `${albumStats.fusibleGames}` : null,
                },
                {
                  id: 'backpack' as const,
                  label: `Mochila (${totalBoostersOwned})`,
                  icon: IconBackpack,
                  badge: remainingBoosterSec > 0 ? 'ON' : null,
                },
              ]
            ).map((item) => {
              const active = tab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setStatusFeedback(null);
                    onTabChange(item.id);
                  }}
                  className={`md-transition min-h-[44px] px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 ${
                    active
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`font-mono-tabular tabular-nums px-1.5 py-0.5 rounded-full text-[10px] leading-none ${
                        active
                          ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                          : 'bg-[var(--md-success)] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Feedback Banner */}
          {statusFeedback && (
            <div className="shrink-0 px-5 sm:px-6 pt-3">
              <div
                role="status"
                className={`rounded-2xl px-4 py-2.5 text-xs font-semibold border ${
                  statusFeedback.type === 'error'
                    ? 'border-[var(--md-error)]/30 bg-[var(--md-error-container)] text-[var(--md-on-error-container)]'
                    : 'border-[var(--md-success)]/30 bg-[var(--md-success-container)] text-[var(--md-on-success-container)]'
                }`}
              >
                {statusFeedback.text}
              </div>
            </div>
          )}

          {/* Body Content */}
          <div className="flex-1 min-h-0 overflow-y-auto native-scroll lg:md-scrollbar p-4 sm:p-6">
            {tab === 'store' && (
              <div className="space-y-4">
                {!isOnline && (
                  <div className="rounded-2xl border border-[var(--md-warning)]/35 bg-[var(--md-warning-container)] px-4 py-2.5 text-xs font-semibold text-[var(--md-on-warning-container)]">
                    Modo sin conexión detectado: la apertura de sobres se valida en el servidor al recuperar conexión.
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(['basic', 'epic', 'legendary'] as PackId[]).map((pid) => {
                    const pack = PACK_CATALOG[pid];
                    const canAfford = profile.xoins >= pack.price;
                    const oddsOpen = oddsOpenFor === pid;
                    const openedCount = profile.packsOpened[pid] || 0;

                    return (
                      <div
                        key={pid}
                        className={`rounded-[24px] border p-5 flex flex-col justify-between gap-4 ${
                          pid === 'legendary'
                            ? 'border-[var(--md-warning)]/55 bg-gradient-to-b from-[var(--md-warning-container)]/50 to-[var(--md-surface-container)]'
                            : pid === 'epic'
                            ? 'border-[var(--md-tertiary)]/45 bg-gradient-to-b from-[var(--md-tertiary-container)]/45 to-[var(--md-surface-container)]'
                            : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)] tabular-nums">
                                {pack.itemCount} recompensas · Abiertos: {openedCount}
                              </div>
                              <h3 className="text-lg font-extrabold text-[var(--md-on-surface)] mt-0.5">
                                {pack.name}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                soundService.tap();
                                setOddsOpenFor((cur) => (cur === pid ? null : pid));
                              }}
                              aria-label={`Ver probabilidades de ${pack.name}`}
                              className={`md-transition min-h-[36px] px-3 rounded-full border text-xs font-semibold flex items-center gap-1 shrink-0 ${
                                oddsOpen
                                  ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] border-[var(--md-primary)]'
                                  : 'border-[var(--md-outline-variant)]/60 text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                              }`}
                            >
                              <IconInfo className="w-3.5 h-3.5" />
                              <span>Info</span>
                            </button>
                          </div>

                          <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                            {pack.subtitle}
                          </p>

                          <div className="rounded-2xl bg-[var(--md-surface-container-high)] px-3.5 py-2.5 text-[11px] font-semibold text-[var(--md-on-surface)]">
                            {pack.guarantee}
                          </div>

                          {oddsOpen && (
                            <div className="rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-3.5 space-y-1.5">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                                Probabilidades verificadas
                              </div>
                              {pack.odds.map((entry) => (
                                <div
                                  key={entry.label}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <span className="text-[var(--md-on-surface-variant)]">
                                    {entry.label}
                                  </span>
                                  <span className="font-mono-tabular tabular-nums font-bold text-[var(--md-on-surface)] shrink-0">
                                    {entry.chancePct}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2.5 pt-3 border-t border-[var(--md-outline-variant)]/35">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[var(--md-on-surface-variant)]">Precio</span>
                            <span className="font-mono-tabular tabular-nums text-base font-extrabold text-[var(--md-on-surface)]">
                              {pack.price.toLocaleString('es-ES')} Xoin
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={!canAfford || !isOnline}
                            onClick={() => {
                              soundService.tap();
                              setOpeningPackId(pid);
                            }}
                            className="md-transition w-full min-h-[44px] rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:opacity-92 text-xs sm:text-sm font-bold disabled:opacity-45 active:scale-[0.98]"
                          >
                            {!isOnline
                              ? 'Requiere conexión'
                              : canAfford
                              ? `Abrir ${pack.name}`
                              : `Faltan ${(pack.price - profile.xoins).toLocaleString('es-ES')} Xoin`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Economy formula clarity footer */}
                <div className="rounded-2xl border border-[var(--md-outline-variant)]/40 bg-[var(--md-surface-container)] px-4 py-3 text-xs text-[var(--md-on-surface-variant)] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Fórmula de partida: <strong className="text-[var(--md-on-surface)]">Base × (1 + Bonus Carta) × Potenciador</strong>
                  </span>
                  <span className="font-mono-tabular tabular-nums text-[11px] font-semibold">
                    10 Normales → 1 Plata · 25 Plata → 1 Oro · 50 Oro → 1 Holo
                  </span>
                </div>
              </div>
            )}

            {tab === 'album' && (
              <div className="space-y-4">
                {/* Summary + Filter Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-mono-tabular tabular-nums font-bold text-[var(--md-on-surface)]">
                      {albumStats.unlocked}/40 desbloqueadas
                    </span>
                    <span className="text-[var(--md-outline)]">·</span>
                    <span className="font-mono-tabular tabular-nums font-semibold text-[var(--md-on-surface-variant)]">
                      +{albumStats.totalBonus}% suma total de bonus
                    </span>
                    <span className="text-[var(--md-outline)]">·</span>
                    <span className="font-mono-tabular tabular-nums font-semibold text-[var(--md-success)]">
                      {albumStats.fusibleGames} listas para fusionar
                    </span>
                  </div>

                  <div className="relative sm:w-64">
                    <IconSearch className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={albumQuery}
                      onChange={(e) => setAlbumQuery(e.target.value)}
                      placeholder="Buscar juego o #..."
                      className="w-full min-h-[40px] pl-10 pr-4 rounded-full border border-[var(--md-outline-variant)]/55 bg-[var(--md-surface-container)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all' as const, label: 'Todas (40)' },
                      { id: 'unlocked' as const, label: `Desbloqueadas (${albumStats.unlocked})` },
                      { id: 'locked' as const, label: `Pendientes (${40 - albumStats.unlocked})` },
                      { id: 'fusible' as const, label: `Fusionables (${albumStats.fusibleGames})` },
                    ]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setAlbumFilter(f.id);
                      }}
                      className={`md-transition min-h-[36px] px-3.5 rounded-full text-xs font-semibold ${
                        albumFilter === f.id
                          ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                          : 'border border-[var(--md-outline-variant)]/55 text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* 40 Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredCards.map((card) => {
                    const entry = profile.collection[card.gameId] || {
                      normal: 0,
                      silver: 0,
                      gold: 0,
                      holo: 0,
                      highestTier: 'none' as const,
                    };
                    const bonusPct = getCardBonusPct(entry.highestTier);
                    const readyFusions = getReadyFusionsForEntry(entry);
                    const nextProgress = getNextFusionTarget(entry);
                    const isActiveGame = activeGame === card.gameId;

                    return (
                      <div
                        key={card.gameId}
                        className={`rounded-[24px] border p-4 flex flex-col justify-between gap-3 ${getTierCardClasses(
                          entry.highestTier
                        )}`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] flex items-center justify-center shrink-0 text-[var(--md-on-surface)]">
                              <GameIcon id={card.gameId} className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono-tabular tabular-nums text-[11px] text-[var(--md-on-surface-variant)]">
                                  #{String(card.number).padStart(2, '0')}
                                </span>
                                <span className="text-xs font-bold text-[var(--md-on-surface)] truncate">
                                  {card.name}
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--md-on-surface-variant)] truncate">
                                {entry.highestTier === 'none'
                                  ? 'Sin desbloquear'
                                  : `Rango máx: ${RARITY_CONFIG[entry.highestTier].label}`}
                                {isActiveGame ? ' · Activo' : ''}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className={`font-mono-tabular tabular-nums text-xs font-extrabold ${
                                bonusPct > 0
                                  ? 'text-[var(--md-success)]'
                                  : 'text-[var(--md-on-surface-variant)]/70'
                              }`}
                            >
                              +{bonusPct}%
                            </div>
                            <div className="text-[10px] text-[var(--md-on-surface-variant)]">
                              Xoin
                            </div>
                          </div>
                        </div>

                        {/* Duplicate Stock Breakdown */}
                        <div className="grid grid-cols-4 gap-1 text-center font-mono-tabular tabular-nums text-[10px]">
                          <div className="rounded-xl bg-[var(--md-surface-container-low)]/85 py-1.5 px-1">
                            <div className="text-[var(--md-on-surface-variant)]">Norm</div>
                            <div className="font-bold text-[var(--md-on-surface)]">{entry.normal}</div>
                          </div>
                          <div className="rounded-xl bg-[var(--md-surface-container-low)]/85 py-1.5 px-1">
                            <div className="text-[var(--md-on-surface-variant)]">Plata</div>
                            <div className="font-bold text-[var(--md-on-surface)]">{entry.silver}</div>
                          </div>
                          <div className="rounded-xl bg-[var(--md-surface-container-low)]/85 py-1.5 px-1">
                            <div className="text-[var(--md-on-surface-variant)]">Oro</div>
                            <div className="font-bold text-[var(--md-on-surface)]">{entry.gold}</div>
                          </div>
                          <div className="rounded-xl bg-[var(--md-surface-container-low)]/85 py-1.5 px-1">
                            <div className="text-[var(--md-on-surface-variant)]">Holo</div>
                            <div className="font-bold text-[var(--md-on-surface)]">{entry.holo}</div>
                          </div>
                        </div>

                        {/* Progress towards next fusion */}
                        {nextProgress && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold">
                              <span className="text-[var(--md-on-surface-variant)]">
                                {nextProgress.label}
                              </span>
                              <span className="font-mono-tabular tabular-nums text-[var(--md-on-surface)]">
                                {Math.min(nextProgress.current, nextProgress.target)}/{nextProgress.target}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[var(--md-surface-container-highest)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--md-primary)] transition-all"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round((nextProgress.current / nextProgress.target) * 100)
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Fusion Action(s) + Quick Play */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {readyFusions.map((rf) => {
                            const key = `${card.gameId}:${rf.fromTier}`;
                            return (
                              <button
                                key={key}
                                type="button"
                                disabled={!isOnline || busyKey === key}
                                onClick={() => void handleFuseCard(card.gameId, rf.fromTier)}
                                className="md-transition flex-1 min-h-[38px] px-3 rounded-full bg-[var(--md-success)] hover:opacity-92 text-white text-[11px] font-bold disabled:opacity-45 active:scale-[0.98]"
                              >
                                {busyKey === key
                                  ? 'Fusionando...'
                                  : `Fusionar ${rf.cost} → 1 ${RARITY_CONFIG[rf.toTier].label}`}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => {
                              soundService.tap();
                              onSelectGame(card.gameId);
                              onClose();
                            }}
                            className="md-transition min-h-[38px] px-3.5 rounded-full border border-[var(--md-outline-variant)]/65 text-[11px] font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                          >
                            Jugar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'backpack' && (
              <div className="space-y-4">
                {/* Active Booster Banner */}
                {remainingBoosterSec > 0 && profile.activeBooster ? (
                  <div className="rounded-[24px] border border-[var(--md-warning)]/45 bg-[var(--md-warning-container)]/75 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-[var(--md-warning)] text-white flex items-center justify-center font-mono-tabular tabular-nums text-sm font-extrabold shrink-0">
                        x{profile.activeBooster.multiplier}
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-[var(--md-on-warning-container)]/85">
                          Potenciador activo en todas tus partidas
                        </div>
                        <div className="text-sm font-extrabold text-[var(--md-on-warning-container)]">
                          {profile.activeBooster.name}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] text-[var(--md-on-warning-container)]/80">
                        Tiempo restante
                      </div>
                      <div className="font-mono-tabular tabular-nums text-xl font-extrabold text-[var(--md-on-warning-container)]">
                        {formatDurationMMSS(remainingBoosterSec)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[24px] border border-[var(--md-outline-variant)]/40 bg-[var(--md-surface-container)] px-4 py-3.5 text-xs text-[var(--md-on-surface-variant)]">
                    No hay ningún potenciador activo en este momento. Activa uno justo antes de empezar a jugar para maximizar tus Xoins (solo puede haber 1 activo a la vez).
                  </div>
                )}

                {/* Boosters Inventory Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {(['boost_basic', 'boost_epic', 'boost_legendary'] as BoosterId[]).map((bid) => {
                    const def = BOOSTER_CATALOG[bid];
                    const count = profile.boosters[bid] || 0;
                    const busy = busyKey === `booster:${bid}`;
                    const blockedByActive = remainingBoosterSec > 0;

                    return (
                      <div
                        key={bid}
                        className="rounded-[24px] border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)] p-4 flex flex-col justify-between gap-3.5"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-tabular tabular-nums px-3 py-1 rounded-full bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] text-xs font-extrabold">
                              x{def.multiplier}
                            </span>
                            <span className="font-mono-tabular tabular-nums text-xs font-bold text-[var(--md-on-surface-variant)]">
                              {count} {count === 1 ? 'unidad' : 'unidades'}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-base font-bold text-[var(--md-on-surface)]">
                              {def.name}
                            </h3>
                            <p className="text-xs text-[var(--md-on-surface-variant)] mt-1 leading-relaxed">
                              {def.description}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={count <= 0 || blockedByActive || !isOnline || busy}
                          onClick={() => void handleActivateBooster(bid)}
                          className="md-transition w-full min-h-[44px] rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:opacity-92 text-xs font-bold disabled:opacity-45 active:scale-[0.98]"
                        >
                          {busy
                            ? 'Activando...'
                            : count <= 0
                            ? 'Consíguelo en sobres'
                            : blockedByActive
                            ? 'Potenciador ya activo'
                            : !isOnline
                            ? 'Requiere conexión'
                            : `Activar (${Math.round(def.durationSec / 60)} min)`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <BackupControlsCard />
              </div>
            )}
          </div>
        </div>
      </div>

      {openingPackId && (
        <PackOpeningStage
          packId={openingPackId}
          xoins={profile.xoins}
          onOpenPack={handleOpenPackRequest}
          onGoToAlbum={() => {
            setOpeningPackId(null);
            onTabChange('album');
          }}
          onGoToBackpack={() => {
            setOpeningPackId(null);
            onTabChange('backpack');
          }}
          onClose={() => setOpeningPackId(null)}
        />
      )}
    </>
  );
};
