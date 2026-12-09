import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CardRarity,
  PACK_CATALOG,
  PackId,
  PackRewardItem,
  RARITY_CONFIG,
} from '../../server/gachaCatalog';
import { soundService } from '../services/soundService';
import { GameIcon, IconCheck, IconClose } from './Icons';

interface PackOpeningStageProps {
  packId: PackId;
  xoins: number;
  onOpenPack: (
    packId: PackId
  ) => Promise<
    | { ok: true; items: PackRewardItem[] }
    | { ok: false; error: string }
  >;
  onGoToAlbum: () => void;
  onGoToBackpack: () => void;
  onClose: () => void;
}

type StagePhase = 'sealed' | 'ripping' | 'revealing';

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported devices
  }
}

function getRarityLabel(rarity: CardRarity, isJackpot = false): string {
  if (isJackpot) return 'JACKPOT';
  return RARITY_CONFIG[rarity].label.toUpperCase();
}

function getPreFlipAuraClass(rarity: CardRarity, isJackpot = false): string {
  if (isJackpot || rarity === 'holo') return 'gacha-aura-holo';
  if (rarity === 'gold') return 'gacha-aura-gold';
  if (rarity === 'silver') return 'gacha-aura-silver';
  return 'gacha-aura-normal';
}

function getCardBorderClass(rarity: CardRarity, isJackpot = false): string {
  if (isJackpot || rarity === 'holo') {
    return 'border-fuchsia-400/80 dark:border-fuchsia-400/80 gacha-holo-foil bg-white dark:bg-[#171717]';
  }
  if (rarity === 'gold') {
    return 'border-amber-400 dark:border-amber-500 bg-gradient-to-br from-amber-50 via-white to-amber-100/70 dark:from-amber-950/50 dark:via-[#171717] dark:to-amber-900/25';
  }
  if (rarity === 'silver') {
    return 'border-slate-300 dark:border-slate-500 bg-gradient-to-br from-slate-100 via-white to-slate-200/70 dark:from-slate-800/70 dark:via-[#171717] dark:to-slate-900/60';
  }
  return 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1b1b1b]';
}

function getPackVisualClasses(packId: PackId): {
  shell: string;
  accent: string;
  seal: string;
  badgeText: string;
} {
  if (packId === 'legendary') {
    return {
      shell:
        'border-amber-400/80 bg-gradient-to-br from-amber-950 via-neutral-950 to-amber-900/80 text-white shadow-xl shadow-amber-500/20',
      accent: 'text-amber-300',
      seal: 'bg-amber-400/20 border-amber-300/60 text-amber-200',
      badgeText: '5 RECOMPENSAS · ORO / HOLO / JACKPOT',
    };
  }
  if (packId === 'epic') {
    return {
      shell:
        'border-slate-300/80 bg-gradient-to-br from-slate-900 via-neutral-900 to-slate-800 text-white shadow-xl shadow-slate-500/20',
      accent: 'text-slate-200',
      seal: 'bg-slate-300/15 border-slate-300/50 text-slate-100',
      badgeText: '4 RECOMPENSAS · PLATA GARANTIZADA',
    };
  }
  return {
    shell:
      'border-neutral-700 bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-800 text-white shadow-xl',
    accent: 'text-neutral-300',
    seal: 'bg-white/10 border-white/25 text-neutral-100',
    badgeText: '3 RECOMPENSAS · COLECCIÓN 38 JUEGOS',
  };
}

export const PackOpeningStage: React.FC<PackOpeningStageProps> = ({
  packId,
  xoins,
  onOpenPack,
  onGoToAlbum,
  onGoToBackpack,
  onClose,
}) => {
  const pack = PACK_CATALOG[packId];
  const packTheme = getPackVisualClasses(packId);

  const [phase, setPhase] = useState<StagePhase>('sealed');
  const [tearProgress, setTearProgress] = useState(0);
  const [holdProgress, setHoldProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [items, setItems] = useState<PackRewardItem[]>([]);
  const [flipped, setFlipped] = useState<boolean[]>([]);

  const tearStripRef = useRef<HTMLDivElement | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const holdRafRef = useRef<number | null>(null);
  const lastTickAtRef = useRef<number>(0);
  const revealTimeoutsRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
      for (const id of revealTimeoutsRef.current) window.clearTimeout(id);
    };
  }, []);

  const clearScheduledFlips = () => {
    for (const id of revealTimeoutsRef.current) window.clearTimeout(id);
    revealTimeoutsRef.current = [];
  };

  const triggerServerOpen = useCallback(async () => {
    if (isRequesting || phase !== 'sealed') return;
    setErrorMsg(null);
    setIsHolding(false);
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }

    if (xoins < pack.price) {
      soundService.error();
      vibrate([25, 30, 25]);
      setErrorMsg(`Necesitas ${pack.price.toLocaleString('es-ES')} Xoin para abrir este sobre.`);
      setTearProgress(0);
      setHoldProgress(0);
      return;
    }

    setIsRequesting(true);
    const res = await onOpenPack(packId);
    if (!mountedRef.current) return;
    setIsRequesting(false);

    if (!res.ok) {
      soundService.error();
      vibrate([30, 40, 30]);
      setErrorMsg(res.error);
      setTearProgress(0);
      setHoldProgress(0);
      return;
    }

    soundService.packTear();
    vibrate([30, 35, 65]);
    setPhase('ripping');
    setItems(res.items);
    setFlipped(res.items.map(() => false));

    window.setTimeout(() => {
      if (!mountedRef.current) return;
      setPhase('revealing');
    }, 360);
  }, [isRequesting, onOpenPack, pack.price, packId, phase, xoins]);

  // Swipe across tear strip
  const onTearPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'sealed' || isRequesting) return;
    e.stopPropagation();
    dragPointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
    soundService.packTick(0.1);
    vibrate(10);
  };

  const onTearPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId || phase !== 'sealed' || isRequesting) return;
    const width = tearStripRef.current?.clientWidth || 240;
    const delta = Math.max(0, e.clientX - dragStartXRef.current);
    const ratio = Math.min(1, delta / Math.max(120, width * 0.72));
    setTearProgress(ratio);

    const now = performance.now();
    if (now - lastTickAtRef.current > 85 && ratio > 0.08) {
      lastTickAtRef.current = now;
      soundService.packTick(ratio);
      vibrate(8);
    }

    if (ratio >= 0.85) {
      dragPointerIdRef.current = null;
      void triggerServerOpen();
    }
  };

  const onTearPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    dragPointerIdRef.current = null;
    if (tearProgress < 0.85 && phase === 'sealed' && !isRequesting) {
      setTearProgress(0);
    }
  };

  // Press & hold body to pop open
  const startHoldCharge = () => {
    if (phase !== 'sealed' || isRequesting) return;
    setIsHolding(true);
    const started = performance.now();
    const duration = 900;

    const tick = (now: number) => {
      const ratio = Math.min(1, (now - started) / duration);
      setHoldProgress(ratio);
      if (now - lastTickAtRef.current > 95) {
        lastTickAtRef.current = now;
        soundService.packTick(ratio);
        vibrate(ratio > 0.6 ? 16 : 9);
      }
      if (ratio >= 1) {
        setIsHolding(false);
        holdRafRef.current = null;
        void triggerServerOpen();
        return;
      }
      holdRafRef.current = requestAnimationFrame(tick);
    };

    holdRafRef.current = requestAnimationFrame(tick);
  };

  const stopHoldCharge = () => {
    setIsHolding(false);
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    if (phase === 'sealed' && !isRequesting) {
      setHoldProgress(0);
    }
  };

  const flipCardAt = (index: number) => {
    if (flipped[index]) return;
    const item = items[index];
    if (!item) return;
    const isJackpot = item.kind === 'xoin_bag' && item.isJackpot;
    soundService.cardReveal(item.rarity, isJackpot);
    if (isJackpot || item.rarity === 'holo') vibrate([35, 30, 80]);
    else if (item.rarity === 'gold') vibrate([25, 25, 45]);
    else vibrate(14);

    setFlipped((prev) => prev.map((v, idx) => (idx === index ? true : v)));
  };

  const flipAllCards = () => {
    clearScheduledFlips();
    const pendingIndexes = items
      .map((_, idx) => idx)
      .filter((idx) => !flipped[idx]);
    pendingIndexes.forEach((cardIdx, step) => {
      const tid = window.setTimeout(() => {
        if (!mountedRef.current) return;
        flipCardAt(cardIdx);
      }, step * 140);
      revealTimeoutsRef.current.push(tid);
    });
  };

  const resetForAnotherPack = () => {
    clearScheduledFlips();
    setItems([]);
    setFlipped([]);
    setTearProgress(0);
    setHoldProgress(0);
    setErrorMsg(null);
    setPhase('sealed');
  };

  const allRevealed = items.length > 0 && flipped.length === items.length && flipped.every(Boolean);
  const canAffordAnother = xoins >= pack.price;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Apertura de ${pack.name}`}
      className="fixed inset-0 z-[60] flex flex-col bg-neutral-950/92 backdrop-blur-md text-white overflow-y-auto native-scroll"
    >
      {/* Top Bar */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/10">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            Apertura de sobre
          </div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
            {pack.name} · <span className="font-mono-tabular">{pack.price.toLocaleString('es-ES')} Xoin</span>
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-mono-tabular text-xs font-bold">
            {xoins.toLocaleString('es-ES')} Xoin
          </div>
          <button
            type="button"
            disabled={isRequesting}
            onClick={() => {
              soundService.tap();
              onClose();
            }}
            aria-label="Cerrar apertura"
            className="h-10 w-10 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-40"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content Stage */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        {(phase === 'sealed' || phase === 'ripping') && (
          <div className="w-full max-w-sm flex flex-col items-center gap-5">
            <div className="text-center space-y-1">
              <p className="text-xs font-medium text-neutral-300">
                Desliza el precinto superior hacia la derecha o mantén pulsado el sobre para abrirlo.
              </p>
            </div>

            {/* Interactive Foil Pack */}
            <div
              onPointerDown={startHoldCharge}
              onPointerUp={stopHoldCharge}
              onPointerCancel={stopHoldCharge}
              onPointerLeave={stopHoldCharge}
              className={`relative w-64 sm:w-72 select-none touch-none ${
                isHolding ? 'animate-pack-charge' : ''
              }`}
              style={{
                transform:
                  isHolding && holdProgress > 0
                    ? `scale(${1 + holdProgress * 0.04})`
                    : undefined,
              }}
            >
              {/* Top Tear Strip */}
              <div
                ref={tearStripRef}
                onPointerDown={onTearPointerDown}
                onPointerMove={onTearPointerMove}
                onPointerUp={onTearPointerEnd}
                onPointerCancel={onTearPointerEnd}
                className={`relative h-14 rounded-t-2xl border-x-2 border-t-2 border-dashed px-3 flex items-center justify-between cursor-grab active:cursor-grabbing overflow-hidden ${
                  packTheme.shell
                } ${phase === 'ripping' ? 'animate-pack-rip-top' : ''}`}
              >
                <div
                  className="absolute inset-y-0 left-0 bg-white/25 transition-none pointer-events-none"
                  style={{ width: `${Math.round(tearProgress * 100)}%` }}
                />
                <span className="relative z-10 text-[11px] font-bold tracking-wider uppercase text-white/90">
                  {tearProgress > 0.05 ? `Rasgando ${Math.round(tearProgress * 100)}%` : 'Desliza → para rasgar'}
                </span>
                <span className="relative z-10 font-mono-tabular text-xs font-bold text-white/80">
                  ≫≫
                </span>
              </div>

              {/* Pack Body */}
              <div
                className={`relative rounded-b-2xl border-2 p-6 min-h-[280px] flex flex-col items-center justify-between text-center transition-transform ${packTheme.shell}`}
              >
                <div className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold tracking-wider ${packTheme.seal}`}>
                  {packTheme.badgeText}
                </div>

                <div className="space-y-2 my-4">
                  <div className={`text-xs font-bold uppercase tracking-widest ${packTheme.accent}`}>
                    Juegos by XivIoT
                  </div>
                  <div className="text-2xl font-extrabold tracking-tight text-white">
                    {pack.name}
                  </div>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {pack.guarantee}
                  </p>
                </div>

                {/* Hold progress bar */}
                <div className="w-full space-y-1.5">
                  <div className="h-2 w-full rounded-sm bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-white transition-none"
                      style={{
                        width: `${Math.round(Math.max(holdProgress, tearProgress) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="text-[11px] text-neutral-300 font-medium">
                    {isRequesting
                      ? 'Validando recompensas en servidor...'
                      : isHolding
                      ? `Cargando apertura... ${Math.round(holdProgress * 100)}%`
                      : 'Mantén pulsado aquí o rasga arriba'}
                  </div>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="w-full rounded-xl border border-red-500/60 bg-red-950/60 px-3.5 py-2.5 text-xs font-semibold text-red-200 text-center"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={isRequesting || phase === 'ripping'}
              onClick={() => void triggerServerOpen()}
              className="w-full min-h-[46px] rounded-xl bg-white text-neutral-950 hover:bg-neutral-200 text-sm font-bold transition-colors active:scale-[0.98] disabled:opacity-45"
            >
              {isRequesting
                ? 'Abriendo sobre...'
                : `Rasgar sobre (${pack.price.toLocaleString('es-ES')} Xoin)`}
            </button>
          </div>
        )}

        {phase === 'revealing' && (
          <div className="w-full max-w-5xl flex flex-col items-center gap-5">
            <div className="text-center space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                {allRevealed ? 'Sobre completado' : 'Toca cada carta para voltearla'}
              </div>
              <p className="text-xs text-neutral-300">
                El resplandor exterior anticipa la rareza antes de descubrir cada recompensa.
              </p>
            </div>

            {/* Cards Grid */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5 justify-items-center">
              {items.map((item, idx) => {
                const isFlipped = Boolean(flipped[idx]);
                const isJackpot = item.kind === 'xoin_bag' && item.isJackpot;
                const auraClass = getPreFlipAuraClass(item.rarity, isJackpot);
                const faceClass = getCardBorderClass(item.rarity, isJackpot);

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => flipCardAt(idx)}
                    aria-label={
                      isFlipped
                        ? `Recompensa ${idx + 1} revelada`
                        : `Voltear recompensa ${idx + 1} (${getRarityLabel(item.rarity, isJackpot)})`
                    }
                    className="gacha-perspective w-full max-w-[230px] h-[290px] text-left focus:outline-none group animate-card-deal"
                    style={{ animationDelay: `${idx * 75}ms` }}
                  >
                    <div
                      className={`gacha-card-inner relative w-full h-full ${
                        isFlipped ? 'is-flipped' : ''
                      }`}
                    >
                      {/* Card Back (Face Down with Pre-Flip Rarity Aura) */}
                      <div
                        className={`gacha-card-face absolute inset-0 rounded-2xl border-2 p-4 flex flex-col items-center justify-between text-center transition-transform group-hover:scale-[1.02] ${
                          isJackpot || item.rarity === 'holo'
                            ? 'border-fuchsia-400/80 bg-neutral-900'
                            : item.rarity === 'gold'
                            ? 'border-amber-400/90 bg-neutral-900'
                            : item.rarity === 'silver'
                            ? 'border-slate-300/80 bg-neutral-900'
                            : 'border-neutral-600 bg-neutral-900'
                        } ${auraClass}`}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                          Recompensa #{idx + 1}
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-lg font-extrabold tracking-tight text-white">
                            ?
                          </div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-200">
                            Resplandor {getRarityLabel(item.rarity, isJackpot)}
                          </div>
                        </div>

                        <div className="w-full py-1.5 rounded-lg border border-white/15 bg-white/5 text-[11px] font-semibold text-white">
                          Tocar para voltear
                        </div>
                      </div>

                      {/* Card Front (Revealed) */}
                      <div
                        className={`gacha-card-face gacha-card-front absolute inset-0 rounded-2xl border-2 p-4 flex flex-col justify-between text-neutral-950 dark:text-white shadow-lg ${faceClass}`}
                      >
                        {item.kind === 'card' && (
                          <>
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                              <span className="font-mono-tabular opacity-75">
                                #{String(item.cardNumber).padStart(2, '0')} · {item.category}
                              </span>
                              <span className="uppercase tracking-wider">
                                {RARITY_CONFIG[item.rarity].label}
                              </span>
                            </div>

                            <div className="flex flex-col items-center text-center gap-2.5 my-auto">
                              <div className="w-14 h-14 rounded-2xl border border-black/10 dark:border-white/15 bg-black/5 dark:bg-white/10 flex items-center justify-center">
                                <GameIcon id={item.gameId} className="w-7 h-7" />
                              </div>
                              <div>
                                <div className="text-base font-extrabold leading-tight">
                                  {item.gameName}
                                </div>
                                <div className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5">
                                  {item.tagline}
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1.5 border-t border-black/10 dark:border-white/10 pt-2.5">
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span>Bonus permanente</span>
                                <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                                  +{item.bonusPctAfter}% Xoin
                                </span>
                              </div>
                              {(item.isNewUnlock || item.upgradedHighestTier) && (
                                <div className="rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 px-2 py-1 text-[10px] font-bold text-center">
                                  {item.isNewUnlock
                                    ? 'NUEVA EN TU ÁLBUM'
                                    : '¡RANGO MÁXIMO SUPERADO!'}
                                </div>
                              )}
                            </div>
                          </>
                        )}

                        {item.kind === 'booster' && (
                          <>
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                              <span>POTENCIADOR</span>
                              <span className="uppercase tracking-wider">
                                {RARITY_CONFIG[item.rarity].label}
                              </span>
                            </div>

                            <div className="flex flex-col items-center text-center gap-2 my-auto">
                              <div className="w-14 h-14 rounded-2xl border border-black/10 dark:border-white/15 bg-black/5 dark:bg-white/10 flex items-center justify-center font-mono-tabular text-xl font-extrabold">
                                x{item.multiplier}
                              </div>
                              <div className="text-base font-extrabold">{item.name}</div>
                              <div className="font-mono-tabular text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                                Duración: {Math.round(item.durationSec / 60)} minutos
                              </div>
                            </div>

                            <div className="rounded-lg border border-black/10 dark:border-white/15 bg-black/5 dark:bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-center flex items-center justify-center gap-1">
                              <IconCheck className="w-3.5 h-3.5 shrink-0" />
                              Guardado en tu Mochila
                            </div>
                          </>
                        )}

                        {item.kind === 'xoin_bag' && (
                          <>
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                              <span>{item.isJackpot ? 'PREMIO GORDO' : 'BOLSA DE XOIN'}</span>
                              <span className="uppercase tracking-wider">
                                {item.isJackpot ? 'JACKPOT' : RARITY_CONFIG[item.rarity].label}
                              </span>
                            </div>

                            <div className="flex flex-col items-center text-center gap-2 my-auto">
                              <div className="font-mono-tabular text-2xl sm:text-3xl font-extrabold tracking-tight">
                                +{item.amount.toLocaleString('es-ES')}
                              </div>
                              <div className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                                Xoin directos
                              </div>
                            </div>

                            <div className="rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 px-2.5 py-1.5 text-[11px] font-bold text-center">
                              Sumados a tu cartera única
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {!allRevealed ? (
                <button
                  type="button"
                  onClick={flipAllCards}
                  className="min-h-[44px] px-5 rounded-xl bg-white text-neutral-950 hover:bg-neutral-200 text-sm font-bold active:scale-[0.98]"
                >
                  Voltear todas
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!canAffordAnother}
                    onClick={resetForAnotherPack}
                    className="min-h-[44px] px-4 rounded-xl bg-white text-neutral-950 hover:bg-neutral-200 text-xs sm:text-sm font-bold disabled:opacity-45 active:scale-[0.98]"
                  >
                    Abrir otro ({pack.price.toLocaleString('es-ES')} Xoin)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      onGoToAlbum();
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-semibold text-white"
                  >
                    Ver Álbum
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      onGoToBackpack();
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-semibold text-white"
                  >
                    Abrir Mochila
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      onClose();
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-white/15 text-xs sm:text-sm font-semibold text-neutral-300 hover:text-white"
                  >
                    Cerrar
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
