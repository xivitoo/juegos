import React, { useMemo, useState } from 'react';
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
    return 'border-fuchsia-400/75 dark:border-fuchsia-400/75 gacha-holo-foil bg-white dark:bg-[#181818]';
  }
  if (tier === 'gold') {
    return 'border-amber-400 dark:border-amber-500 bg-amber-50/45 dark:bg-amber-950/20';
  }
  if (tier === 'silver') {
    return 'border-slate-300 dark:border-slate-500 bg-slate-50/60 dark:bg-slate-900/40';
  }
  if (tier === 'normal') {
    return 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#191919]';
  }
  return 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 opacity-80';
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
        className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-black/50 backdrop-blur-xs"
      >
        <div className="w-full max-w-5xl max-h-[92dvh] rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] shadow-2xl flex flex-col overflow-hidden">
          {/* Modal Header */}
          <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-neutral-950 dark:text-white truncate">
                Sobres, Álbum y Mochila
              </h2>
              <p className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 truncate">
                Colecciona cartas de los 38 juegos · Bonus permanentes y potenciadores globales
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
                  className="min-h-[38px] px-2.5 rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 font-mono-tabular text-xs font-bold flex items-center gap-1"
                >
                  <IconBolt className="w-3.5 h-3.5" />
                  <span>x{profile.activeBooster.multiplier}</span>
                  <span>·</span>
                  <span>{formatDurationMMSS(remainingBoosterSec)}</span>
                </button>
              )}

              <div className="min-h-[38px] px-3 rounded-xl bg-neutral-100 dark:bg-neutral-900 flex items-center font-mono-tabular text-xs font-bold text-neutral-950 dark:text-white">
                {profile.xoins.toLocaleString('es-ES')} Xoin
              </div>

              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  onClose();
                }}
                aria-label="Cerrar ventana"
                className="h-10 w-10 rounded-xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Hub Navigation Tabs */}
          <div className="shrink-0 px-4 sm:px-6 pt-3 pb-2 border-b border-neutral-100 dark:border-neutral-800 grid grid-cols-3 gap-2">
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
                  label: `Álbum (${albumStats.unlocked}/38)`,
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
                  className={`min-h-[44px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                      : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`font-mono-tabular px-1.5 py-0.5 rounded text-[10px] leading-none ${
                        active
                          ? 'bg-white/20 text-white dark:bg-black/15 dark:text-neutral-950'
                          : 'bg-emerald-600 text-white'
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
            <div className="shrink-0 px-4 sm:px-6 pt-3">
              <div
                role="status"
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold border ${
                  statusFeedback.type === 'error'
                    ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                }`}
              >
                {statusFeedback.text}
              </div>
            </div>
          )}

          {/* Body Content */}
          <div className="flex-1 min-h-0 overflow-y-auto native-scroll p-4 sm:p-6">
            {tab === 'store' && (
              <div className="space-y-4">
                {!isOnline && (
                  <div className="rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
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
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 ${
                          pid === 'legendary'
                            ? 'border-amber-400/80 dark:border-amber-500/80 bg-gradient-to-b from-amber-50/70 to-white dark:from-amber-950/25 dark:to-[#1a1a1a]'
                            : pid === 'epic'
                            ? 'border-slate-300 dark:border-slate-600 bg-gradient-to-b from-slate-50 to-white dark:from-slate-900/40 dark:to-[#1a1a1a]'
                            : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1a1a1a]'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                                {pack.itemCount} recompensas · Abiertos: {openedCount}
                              </div>
                              <h3 className="text-lg font-extrabold text-neutral-950 dark:text-white mt-0.5">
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
                              className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 ${
                                oddsOpen
                                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                              }`}
                            >
                              <IconInfo className="w-3.5 h-3.5" />
                              <span>Info</span>
                            </button>
                          </div>

                          <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                            {pack.subtitle}
                          </p>

                          <div className="rounded-xl bg-neutral-100/90 dark:bg-neutral-900/75 px-3 py-2 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                            {pack.guarantee}
                          </div>

                          {oddsOpen && (
                            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/90 p-3 space-y-1.5">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                                Probabilidades verificadas
                              </div>
                              {pack.odds.map((entry) => (
                                <div
                                  key={entry.label}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <span className="text-neutral-700 dark:text-neutral-300">
                                    {entry.label}
                                  </span>
                                  <span className="font-mono-tabular font-bold text-neutral-950 dark:text-white shrink-0">
                                    {entry.chancePct}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-500 dark:text-neutral-400">Precio</span>
                            <span className="font-mono-tabular text-base font-extrabold text-neutral-950 dark:text-white">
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
                            className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 text-xs sm:text-sm font-bold transition-colors disabled:opacity-45 active:scale-[0.98]"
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
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/75 dark:bg-neutral-900/45 px-4 py-3 text-xs text-neutral-600 dark:text-neutral-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Fórmula de partida: <strong className="text-neutral-950 dark:text-white">Base × (1 + Bonus Carta) × Potenciador</strong>
                  </span>
                  <span className="font-mono-tabular text-[11px] font-semibold">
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
                    <span className="font-mono-tabular font-bold text-neutral-950 dark:text-white">
                      {albumStats.unlocked}/38 desbloqueadas
                    </span>
                    <span className="text-neutral-400">·</span>
                    <span className="font-mono-tabular font-semibold text-neutral-600 dark:text-neutral-300">
                      +{albumStats.totalBonus}% suma total de bonus
                    </span>
                    <span className="text-neutral-400">·</span>
                    <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      {albumStats.fusibleGames} listas para fusionar
                    </span>
                  </div>

                  <div className="relative sm:w-60">
                    <IconSearch className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={albumQuery}
                      onChange={(e) => setAlbumQuery(e.target.value)}
                      placeholder="Buscar juego o #..."
                      className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all' as const, label: 'Todas (38)' },
                      { id: 'unlocked' as const, label: `Desbloqueadas (${albumStats.unlocked})` },
                      { id: 'locked' as const, label: `Pendientes (${38 - albumStats.unlocked})` },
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
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                        albumFilter === f.id
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* 38 Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                        className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 ${getTierCardClasses(
                          entry.highestTier
                        )}`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl border border-black/10 dark:border-white/15 bg-black/5 dark:bg-white/10 flex items-center justify-center shrink-0 text-neutral-900 dark:text-white">
                              <GameIcon id={card.gameId} className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                                  #{String(card.number).padStart(2, '0')}
                                </span>
                                <span className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                                  {card.name}
                                </span>
                              </div>
                              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                                {entry.highestTier === 'none'
                                  ? 'Sin desbloquear'
                                  : `Rango máx: ${RARITY_CONFIG[entry.highestTier].label}`}
                                {isActiveGame ? ' · Activo' : ''}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className={`font-mono-tabular text-xs font-extrabold ${
                                bonusPct > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-neutral-400 dark:text-neutral-500'
                              }`}
                            >
                              +{bonusPct}%
                            </div>
                            <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                              Xoin
                            </div>
                          </div>
                        </div>

                        {/* Duplicate Stock Breakdown */}
                        <div className="grid grid-cols-4 gap-1 text-center font-mono-tabular text-[10px]">
                          <div className="rounded-lg bg-black/5 dark:bg-white/5 py-1 px-1">
                            <div className="text-neutral-500 dark:text-neutral-400">Norm</div>
                            <div className="font-bold text-neutral-900 dark:text-white">{entry.normal}</div>
                          </div>
                          <div className="rounded-lg bg-black/5 dark:bg-white/5 py-1 px-1">
                            <div className="text-neutral-500 dark:text-neutral-400">Plata</div>
                            <div className="font-bold text-neutral-900 dark:text-white">{entry.silver}</div>
                          </div>
                          <div className="rounded-lg bg-black/5 dark:bg-white/5 py-1 px-1">
                            <div className="text-neutral-500 dark:text-neutral-400">Oro</div>
                            <div className="font-bold text-neutral-900 dark:text-white">{entry.gold}</div>
                          </div>
                          <div className="rounded-lg bg-black/5 dark:bg-white/5 py-1 px-1">
                            <div className="text-neutral-500 dark:text-neutral-400">Holo</div>
                            <div className="font-bold text-neutral-900 dark:text-white">{entry.holo}</div>
                          </div>
                        </div>

                        {/* Progress towards next fusion */}
                        {nextProgress && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold">
                              <span className="text-neutral-600 dark:text-neutral-300">
                                {nextProgress.label}
                              </span>
                              <span className="font-mono-tabular text-neutral-900 dark:text-white">
                                {Math.min(nextProgress.current, nextProgress.target)}/{nextProgress.target}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-sm bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                              <div
                                className="h-full bg-neutral-900 dark:bg-white transition-all"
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
                                className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-45 active:scale-[0.98]"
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
                            className="min-h-[36px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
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
                  <div className="rounded-2xl border border-amber-400 dark:border-amber-500 bg-amber-50/75 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center font-mono-tabular text-sm font-extrabold shrink-0">
                        x{profile.activeBooster.multiplier}
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          Potenciador activo en todas tus partidas
                        </div>
                        <div className="text-sm font-extrabold text-neutral-950 dark:text-white">
                          {profile.activeBooster.name}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
                        Tiempo restante
                      </div>
                      <div className="font-mono-tabular text-xl font-extrabold text-neutral-950 dark:text-white">
                        {formatDurationMMSS(remainingBoosterSec)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/50 px-4 py-3 text-xs text-neutral-600 dark:text-neutral-300">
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
                        className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1a1a1a] p-4 flex flex-col justify-between gap-3.5"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-tabular px-2.5 py-1 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-extrabold">
                              x{def.multiplier}
                            </span>
                            <span className="font-mono-tabular text-xs font-bold text-neutral-700 dark:text-neutral-300">
                              {count} {count === 1 ? 'unidad' : 'unidades'}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                              {def.name}
                            </h3>
                            <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
                              {def.description}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={count <= 0 || blockedByActive || !isOnline || busy}
                          onClick={() => void handleActivateBooster(bid)}
                          className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 text-xs font-bold transition-colors disabled:opacity-45 active:scale-[0.98]"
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
