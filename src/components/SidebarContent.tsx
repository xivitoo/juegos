import React, { useEffect, useState } from 'react';
import {
  CARD_CATALOG,
  EconomyProfileDTO,
  getCardBonusPct,
  PACK_CATALOG,
  RARITY_CONFIG,
} from '../../server/gachaCatalog';
import { GAME_CATALOG, GameId, SidebarTab } from '../types/games';
import { DailyLoyaltyState, SuiteStats } from '../services/storageService';
import { EvaluatedChallenge } from '../services/challengesService';
import { buildRecordsShareText, buildWhatsAppHref, getPublicAppUrl } from '../services/shareService';
import { soundService } from '../services/soundService';
import {
  GameIcon,
  IconBackpack,
  IconBolt,
  IconCards,
  IconCheck,
  IconChevronRight,
  IconWhatsApp,
} from './Icons';
import {
  countAllReadyFusions,
  formatDurationMMSS,
  GachaHubTab,
} from './GachaHubModal';
import { BackupControlsCard } from './BackupControlsCard';

interface SidebarContentProps {
  tab: SidebarTab;
  activeGame: GameId;
  stats: SuiteStats;
  chips: number;
  loyalty: DailyLoyaltyState;
  economyProfile: EconomyProfileDTO;
  remainingBoosterSec: number;
  challenges: EvaluatedChallenge[];
  wordCount: number;
  preserveEnie: boolean;
  onToggleEnie: () => void;
  onSelectGame: (id: GameId) => void;
  onOpenDailyWordle: (length: number) => void;
  onClaimChallenge: (id: string) => void;
  onClaimAllChallenges: () => void;
  onOpenChallengesModal: () => void;
  onOpenGachaHub: (tab: GachaHubTab) => void;
  onResetStats: () => void;
}

export function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatSeconds(sec: number | null): string {
  if (sec === null || sec < 0) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SidebarContent: React.FC<SidebarContentProps> = ({
  tab,
  activeGame,
  stats,
  chips,
  loyalty,
  economyProfile,
  remainingBoosterSec,
  challenges,
  wordCount,
  preserveEnie,
  onToggleEnie,
  onSelectGame,
  onOpenDailyWordle,
  onClaimChallenge,
  onClaimAllChallenges,
  onOpenChallengesModal,
  onOpenGachaHub,
  onResetStats,
}) => {
  const [countdown, setCountdown] = useState('00:00:00');
  const [confirmReset, setConfirmReset] = useState(false);
  const today = getLocalDateKey();

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const diff = Math.max(0, Math.floor((tomorrow.getTime() - now.getTime()) / 1000));
      const h = String(Math.floor(diff / 3600)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const s = String(diff % 60).padStart(2, '0');
      setCountdown(`${h}:${m}:${s}`);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  const getGameMeta = (id: GameId): string => {
    switch (id) {
      case 'wordle': {
        const totalWon = Object.values(stats.wordle).reduce((acc, s) => acc + s.won, 0);
        return `${totalWon} victorias · 4–8 letras`;
      }
      case 'wordChain':
        return `Récord IA ${stats.wordChain.bestStreakAI} · Superv. ${stats.wordChain.bestStreakSurvival}`;
      case 'mastermind':
        return `${stats.mastermind.won}/${stats.mastermind.played} resueltos`;
      case 'blackjack':
        return `${chips.toLocaleString('es-ES')} Xoin`;
      case 'slots':
        return `${stats.slots.spins} giros · Máx ${stats.slots.biggestWin} Xoin`;
      case 'roulette':
        return `${stats.roulette.spins} giros · Online 2–4J`;
      case 'solitaire':
        return `${stats.solitaire.won}/${stats.solitaire.played} · Mejor ${formatSeconds(stats.solitaire.bestTime)}`;
      case 'brisca':
        return `${stats.brisca.won}/${stats.brisca.played} · Máx ${stats.brisca.bestScore} pts`;
      case 'sudoku':
        return `Fácil ${formatSeconds(stats.sudoku.bestTimeEasy)}`;
      case 'minesweeper':
        return `9×9 ${formatSeconds(stats.minesweeper.bestTimeBeginner)}`;
      case 'pong':
        return `${stats.pong.winsAI} victorias IA`;
      case 'parchis':
        return `${stats.parchis.won}/${stats.parchis.played} ganadas · Online 2–4J`;
      case 'battleship':
        return `${stats.battleship.won}/${stats.battleship.played} ganadas · Online 2J`;
      case 'connect4':
        return `${stats.connect4.won}V · ${stats.connect4.drawn}E · ${stats.connect4.lost}D`;
      case 'tictactoe':
        return `${stats.tictactoe.won}V · ${stats.tictactoe.drawn}E · ${stats.tictactoe.lost}D`;
      case 'scrabble':
        return `${stats.scrabble.won}/${stats.scrabble.played} · Máx ${stats.scrabble.bestScore} pts`;
      case 'virus':
        return `${stats.virus.won}/${stats.virus.played} ganadas · Online 2–4J`;
      case 'oca':
        return `${stats.oca.won}/${stats.oca.played} ganadas · 63 casillas`;
      case 'impostor':
        return `${stats.impostor.won}/${stats.impostor.played} ganadas · Online 3–8J`;
      case 'pinturillo':
        return `Máx ${stats.pinturillo.bestScore} pts · Online 2–8J`;
      case 'yahtzee':
        return `Récord ${stats.yahtzee.bestScore} pts · Online 2–4J`;
      case 'pueblo':
        return `${stats.pueblo.won}/${stats.pueblo.played} ganadas · Online 4–12J`;
      case 'domino':
        return `${stats.domino.won}/${stats.domino.played} ganadas · Online 2–4J`;
      case 'presidente':
        return `${stats.presidente.won}/${stats.presidente.played} ganadas · Online 2–6J`;
      case 'mentiroso':
        return `${stats.mentiroso.won}/${stats.mentiroso.played} ganadas · Online 2–6J`;
      case 'uno':
        return `${stats.uno.won}/${stats.uno.played} ganadas · Online 2–6J`;
      case 'ronda':
        return `${stats.ronda.won}/${stats.ronda.played} · Máx ${stats.ronda.bestScore} pts`;
      case 'jenga':
        return `Récord ${stats.jenga.bestScore} bloques · 3D`;
      case 'chinchon':
        return `${stats.chinchon.won}/${stats.chinchon.played} ganadas · Online 2–4J`;
      case 'poker':
        return `${stats.poker.won}/${stats.poker.played} · Máx ${stats.poker.bestScore}`;
      case 'monopoly':
        return `${stats.monopoly.won}/${stats.monopoly.played} ganadas · Online 2–4J`;
      case 'catan':
        return `${stats.catan.won}/${stats.catan.played} ganadas · Online 2–4J`;
      case 'memory':
        return `${stats.memory.won}/${stats.memory.played} ganadas · Online 2J`;
      case 'checkers':
        return `${stats.checkers.won}V · ${stats.checkers.drawn}E · ${stats.checkers.lost}D`;
      case 'chess':
        return `${stats.chess.won}V · ${stats.chess.drawn}E · ${stats.chess.lost}D`;
      case 'bingo':
        return `${stats.bingo.won}/${stats.bingo.played} ganadas · Online 2–10J`;
      case 'cluedo':
        return `${stats.cluedo.won}/${stats.cluedo.played} ganadas · Solo Online 2–6J`;
      case 'billiards':
        return `${stats.billiards.won}V · ${stats.billiards.lost}D · Vs IA y Online 2J`;
      case 'rummy':
        return `${stats.rummy.won}/${stats.rummy.played} ganadas · Online 2–4J`;
      case 'humanidad':
        return `${stats.humanidad.won}/${stats.humanidad.played} ganadas · 3–8J`;
    }
  };

  if (tab === 'games') {
    return (
      <div>
        <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800">
          <h2 className="text-sm font-semibold tracking-tight text-neutral-950 dark:text-white">
            Catálogo de juegos
          </h2>
          <span className="font-mono-tabular text-xs text-neutral-500 dark:text-neutral-400">
            {GAME_CATALOG.length} disponibles
          </span>
        </div>

        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {GAME_CATALOG.map((game) => {
            const isSelected = activeGame === game.id;
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectGame(game.id)}
                className={`w-full min-h-[68px] px-5 py-3 flex items-center gap-3.5 text-left transition-colors duration-150 ${
                  isSelected
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/60 text-neutral-950 dark:text-neutral-100'
                }`}
              >
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    isSelected
                      ? 'border-white/25 bg-white/10 text-white dark:border-black/15 dark:bg-black/10 dark:text-neutral-950'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1c1c1c] text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <GameIcon id={game.id} className="w-5 h-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">{game.name}</span>
                    <span
                      className={`text-[11px] shrink-0 ${
                        isSelected
                          ? 'text-neutral-300 dark:text-neutral-600'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {game.category}
                    </span>
                  </div>
                  <p
                    className={`text-xs truncate mt-0.5 ${
                      isSelected
                        ? 'text-neutral-300 dark:text-neutral-600'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {game.shortDesc}
                  </p>
                  <p
                    className={`font-mono-tabular text-[11px] truncate mt-1 ${
                      isSelected
                        ? 'text-neutral-200 dark:text-neutral-700'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {getGameMeta(game.id)}
                  </p>
                </div>

                <IconChevronRight
                  className={`w-4 h-4 shrink-0 ${
                    isSelected ? 'text-white dark:text-neutral-950' : 'text-neutral-400'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="px-5 py-4 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Tratamiento de la letra Ñ
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Diccionario activo: <span className="font-mono-tabular">{wordCount.toLocaleString('es-ES')}</span> palabras
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleEnie}
              className="min-h-[44px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1c1c1c] text-xs font-semibold text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
            >
              {preserveEnie ? 'Conservar Ñ' : 'Convertir Ñ → N'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'gacha') {
    const unlockedCount = CARD_CATALOG.filter(
      (c) => (economyProfile.collection[c.gameId]?.highestTier ?? 'none') !== 'none'
    ).length;
    const readyFusions = countAllReadyFusions(economyProfile);
    const totalBoosters =
      (economyProfile.boosters.boost_basic || 0) +
      (economyProfile.boosters.boost_epic || 0) +
      (economyProfile.boosters.boost_legendary || 0);
    const activeEntry = economyProfile.collection[activeGame];
    const activeTier = activeEntry?.highestTier ?? 'none';
    const activeBonusPct = getCardBonusPct(activeTier);
    const activeGameTitle = GAME_CATALOG.find((g) => g.id === activeGame)?.name || 'Juego actual';

    return (
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Colección y Sobres
            </h2>
            <p className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              {unlockedCount}/40 cartas · {chips.toLocaleString('es-ES')} Xoin
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              onOpenGachaHub('store');
            }}
            className="min-h-[38px] px-3 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold whitespace-nowrap"
          >
            Abrir tienda
          </button>
        </div>

        {/* Active Game Bonus + Active Temp Booster */}
        <div className="px-5 py-3.5 space-y-2.5">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/75 dark:bg-neutral-900/50 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Bonus en {activeGameTitle}
              </div>
              <div className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                {activeTier === 'none'
                  ? 'Carta sin desbloquear'
                  : `Carta ${RARITY_CONFIG[activeTier].label}`}
              </div>
            </div>
            <span className="font-mono-tabular text-sm font-extrabold text-emerald-700 dark:text-emerald-400 shrink-0">
              +{activeBonusPct}%
            </span>
          </div>

          {remainingBoosterSec > 0 && economyProfile.activeBooster ? (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                onOpenGachaHub('backpack');
              }}
              className="w-full rounded-xl border border-amber-400/80 bg-amber-50 dark:bg-amber-950/30 px-3 py-2.5 flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-200"
            >
              <span className="flex items-center gap-1.5">
                <IconBolt className="w-4 h-4" />
                {economyProfile.activeBooster.name}
              </span>
              <span className="font-mono-tabular">{formatDurationMMSS(remainingBoosterSec)}</span>
            </button>
          ) : (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 px-3 py-2 text-[11px] text-neutral-500 dark:text-neutral-400">
              Potenciador activo: Ninguno · Actívalos en Mochila antes de jugar.
            </div>
          )}
        </div>

        {/* Direct 3 Sections */}
        <div className="px-5 py-3.5 space-y-2">
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              onOpenGachaHub('store');
            }}
            className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1a1a1a] hover:bg-neutral-50 dark:hover:bg-neutral-900 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <IconCards className="w-5 h-5 shrink-0 text-neutral-800 dark:text-neutral-200" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950 dark:text-white">
                  Tienda de Sobres
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  Básico ({PACK_CATALOG.basic.price}) · Épico ({PACK_CATALOG.epic.price}) · Legendario ({PACK_CATALOG.legendary.price})
                </div>
              </div>
            </div>
            <IconChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundService.tap();
              onOpenGachaHub('album');
            }}
            className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1a1a1a] hover:bg-neutral-50 dark:hover:bg-neutral-900 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <IconCheck className="w-5 h-5 shrink-0 text-neutral-800 dark:text-neutral-200" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950 dark:text-white">
                  Álbum de los 40 Juegos
                </div>
                <div className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {unlockedCount}/40 desbloqueadas{readyFusions > 0 ? ` · ${readyFusions} listas para fusionar` : ''}
                </div>
              </div>
            </div>
            <IconChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundService.tap();
              onOpenGachaHub('backpack');
            }}
            className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1a1a1a] hover:bg-neutral-50 dark:hover:bg-neutral-900 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <IconBackpack className="w-5 h-5 shrink-0 text-neutral-800 dark:text-neutral-200" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950 dark:text-white">
                  Mochila / Inventario
                </div>
                <div className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {totalBoosters} {totalBoosters === 1 ? 'potenciador disponible' : 'potenciadores disponibles'}
                </div>
              </div>
            </div>
            <IconChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
          </button>
        </div>

        <div className="px-5 py-3 text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
          Fusión: 10 Normales → 1 Plata (+5%), 25 Plata → 1 Oro (+12%), 50 Oro → 1 Holográfica (+25%). Tu bonus máximo alcanzado nunca baja al fusionar.
        </div>

        <div className="px-5 py-3.5">
          <BackupControlsCard compact />
        </div>
      </div>
    );
  }

  if (tab === 'daily') {
    const lengths = [4, 5, 6, 7, 8];
    const readyList = challenges.filter((c) => c.isReadyToClaim);
    const totalReadyXoin = readyList.reduce((acc, c) => acc + c.currentReward, 0);
    const completedTiers = challenges.reduce((acc, c) => acc + c.claimedCount, 0);
    const totalTiers = challenges.reduce((acc, c) => acc + c.totalTiers, 0);
    const activeGameChallenges = challenges.filter((c) => c.def.gameId === activeGame);
    const activeGameTitle = GAME_CATALOG.find((g) => g.id === activeGame)?.name || 'Actual';

    return (
      <div>
        {/* Ascending Challenges Summary */}
        <div className="px-5 pt-4 pb-3 border-b border-neutral-100 dark:border-neutral-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Retos ascendentes
              </h2>
              <p className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                {completedTiers} / {totalTiers} niveles · {challenges.length} retos
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                onOpenChallengesModal();
              }}
              className="min-h-[38px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs font-semibold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              Ver todos
            </button>
          </div>

          {readyList.length > 0 && (
            <div className="rounded-xl border border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  {readyList.length} {readyList.length === 1 ? 'reto listo' : 'retos listos'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundService.win();
                    onClaimAllChallenges();
                  }}
                  className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                >
                  Reclamar +{totalReadyXoin.toLocaleString('es-ES')} Xoin
                </button>
              </div>
              <div className="space-y-1.5">
                {readyList.slice(0, 3).map((item) => (
                  <div
                    key={item.def.id}
                    className="flex items-center justify-between gap-2 text-xs bg-white/80 dark:bg-[#171717]/80 rounded-lg px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-900 dark:text-white truncate">
                        {item.def.title}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        {item.def.gameName} · Nivel {item.claimedCount + 1}/{item.totalTiers}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundService.win();
                        onClaimChallenge(item.def.id);
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 text-white font-mono-tabular text-[11px] font-bold shrink-0"
                    >
                      +{item.currentReward}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Game Challenges Quick Progress */}
          {activeGameChallenges.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                En {activeGameTitle}
              </div>
              <div className="space-y-1.5">
                {activeGameChallenges.slice(0, 4).map((item) => (
                  <div
                    key={item.def.id}
                    className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 px-2.5 py-2 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-neutral-900 dark:text-white truncate">
                        {item.def.title}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
                        N{Math.min(item.claimedCount + 1, item.totalTiers)}/{item.totalTiers}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-snug">
                      {item.def.describe(item.currentTarget)}
                    </div>
                    <div className="h-1 w-full rounded-sm bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className={`h-full ${
                          item.isReadyToClaim || item.isAllCompleted
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : 'bg-neutral-900 dark:bg-white'
                        }`}
                        style={{ width: `${item.progressPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800">
          <div>
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Retos diarios · Wordle
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Palabra determinista del {today}
            </p>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Siguiente reto</div>
            <div className="font-mono-tabular text-xs font-semibold text-neutral-950 dark:text-white">
              {countdown}
            </div>
          </div>
        </div>

        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {lengths.map((len) => {
            const st = stats.wordle[len] || {
              played: 0,
              won: 0,
              currentStreak: 0,
              maxStreak: 0,
            };
            const doneToday = st.lastDailyDate === today;
            return (
              <button
                key={len}
                type="button"
                onClick={() => onOpenDailyWordle(len)}
                className="w-full min-h-[64px] px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-neutral-950 dark:text-white">
                      Wordle · {len} letras
                    </span>
                    {doneToday && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        <IconCheck className="w-3.5 h-3.5" />
                        {st.lastDailyWon ? 'Resuelto' : 'Finalizado'}
                      </span>
                    )}
                  </div>
                  <p className="font-mono-tabular text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Racha actual {st.currentStreak} · Máxima {st.maxStreak} · {st.won}/{st.played} ganadas
                  </p>
                </div>

                <span
                  className={`min-h-[36px] px-3 rounded-xl flex items-center text-xs font-semibold whitespace-nowrap shrink-0 ${
                    doneToday
                      ? 'border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                      : 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  }`}
                >
                  {doneToday ? 'Ver tablero' : 'Jugar'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="px-5 py-4 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
          <a
            href={buildWhatsAppHref(
              `Juegos by XivIoT · Reto diario de Wordle (${today})\n¿Adivinas la palabra española de hoy?\nJuega aquí: ${getPublicAppUrl('#wordle')}`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors active:scale-[0.98]"
          >
            <IconWhatsApp className="w-4 h-4" />
            Compartir Wordle del día por WhatsApp
          </a>
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                Cartera única · {chips.toLocaleString('es-ES')} Xoin
              </div>
              <span className="font-mono-tabular text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                Racha {loyalty.streak} {loyalty.streak === 1 ? 'día' : 'días'}
              </span>
            </div>
            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 10 }, (_, i) => {
                const cycleDay = loyalty.streak > 0 ? ((loyalty.streak - 1) % 10) + 1 : 0;
                const filled = i < cycleDay;
                return (
                  <div
                    key={i}
                    className={`h-1.5 rounded-full ${
                      filled
                        ? 'bg-neutral-900 dark:bg-white'
                        : 'bg-neutral-200 dark:bg-neutral-800'
                    }`}
                  />
                );
              })}
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              +50 Xoin diarios por entrar · +1.000 Xoin al completar 10 días seguidos. Pistas: 10 Xoin.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800">
        <div>
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Récords y cartera Xoin
          </h2>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            Saldo único en todos los juegos · Racha diaria: {loyalty.streak} {loyalty.streak === 1 ? 'día' : 'días'}
          </p>
        </div>
        <span className="font-mono-tabular text-xs font-bold text-neutral-950 dark:text-white shrink-0">
          {chips.toLocaleString('es-ES')} Xoin
        </span>
      </div>

      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Wordle (4–8)</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Total partidas y mejor racha
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {Object.values(stats.wordle).reduce((a, b) => a + b.won, 0)} /{' '}
              {Object.values(stats.wordle).reduce((a, b) => a + b.played, 0)}
            </div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Máx {Math.max(...Object.values(stats.wordle).map((s) => s.maxStreak), 0)}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">
              Palabras Encadenadas
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {stats.wordChain.totalWordsChained} palabras conectadas
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>IA: {stats.wordChain.bestStreakAI}</div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Superv.: {stats.wordChain.bestStreakSurvival}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Mastermind</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Mejor resolución en intentos
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {stats.mastermind.won} / {stats.mastermind.played}
            </div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Mín: {stats.mastermind.bestAttempts ?? '—'}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Blackjack</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {stats.blackjack.blackjacks} Blackjacks naturales
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {stats.blackjack.handsWon} / {stats.blackjack.handsPlayed}
            </div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Banco máx: {stats.blackjack.bestBank}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Tragaperras</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {stats.slots.wins} tiradas premiadas
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>{stats.slots.spins} giros</div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Premio máx: {stats.slots.biggestWin}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Ruleta</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {stats.roulette.wins} tiradas premiadas
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>{stats.roulette.spins} giros</div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Premio máx: {stats.roulette.biggestWin}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Solitario</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Mejor marca: {stats.solitaire.bestMoves ?? '—'} movs
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {stats.solitaire.won} / {stats.solitaire.played}
            </div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Tiempo: {formatSeconds(stats.solitaire.bestTime)}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Brisca</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Baraja española 40 cartas
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {stats.brisca.won} / {stats.brisca.played}
            </div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Máx: {stats.brisca.bestScore} pts
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Sudoku</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              F {stats.sudoku.completedEasy} · M {stats.sudoku.completedMedium} · D{' '}
              {stats.sudoku.completedHard}
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>F: {formatSeconds(stats.sudoku.bestTimeEasy)}</div>
            <div className="text-neutral-500 dark:text-neutral-400">
              D: {formatSeconds(stats.sudoku.bestTimeHard)}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Buscaminas</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Victorias: {stats.minesweeper.wonBeginner + stats.minesweeper.wonIntermediate + stats.minesweeper.wonExpert}
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>9×9: {formatSeconds(stats.minesweeper.bestTimeBeginner)}</div>
            <div className="text-neutral-500 dark:text-neutral-400">
              16×16: {formatSeconds(stats.minesweeper.bestTimeIntermediate)}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Ping Pong 2D</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {stats.pong.matchesLocal} duelos locales
            </div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>IA ganados: {stats.pong.winsAI}</div>
            <div className="text-neutral-500 dark:text-neutral-400">
              Derrotas: {stats.pong.lossesAI}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Parchís</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">2–4 jugadores</div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {stats.parchis.won} / {stats.parchis.played}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Hunde la Flota</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Flota 10×10</div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {stats.battleship.won} / {stats.battleship.played}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">4 en Raya</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Vs IA y Online</div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>{stats.connect4.won}V · {stats.connect4.drawn}E</div>
            <div className="text-neutral-500 dark:text-neutral-400">{stats.connect4.lost} derrotas</div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">3 en Raya</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Vs IA y Online</div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>{stats.tictactoe.won}V · {stats.tictactoe.drawn}E</div>
            <div className="text-neutral-500 dark:text-neutral-400">{stats.tictactoe.lost} derrotas</div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Scrabble</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Español 15×15</div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {stats.scrabble.won} / {stats.scrabble.played}
            </div>
            <div className="text-neutral-500 dark:text-neutral-400">Máx: {stats.scrabble.bestScore} pts</div>
          </div>
        </div>

        <div className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-white">Virus!</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">4 órganos sanos</div>
          </div>
          <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
            <div>
              {stats.virus.won} / {stats.virus.played}
            </div>
          </div>
        </div>

        {(
          [
            { name: 'La Oca', sub: '63 casillas', val: `${stats.oca.won} / ${stats.oca.played}` },
            { name: 'El Impostor', sub: '3–8 jugadores', val: `${stats.impostor.won} / ${stats.impostor.played}` },
            { name: 'Pinturillo', sub: 'Dibujo y palabras', val: `Máx ${stats.pinturillo.bestScore} pts` },
            { name: 'Yahtzee', sub: '5 o 6 dados · Reyahtzee', val: `Máx ${stats.yahtzee.bestScore} pts` },
            { name: 'El Pueblo Duerme', sub: 'Roles ocultos', val: `${stats.pueblo.won} / ${stats.pueblo.played}` },
            { name: 'Dominó', sub: 'Doble seis', val: `${stats.domino.won} / ${stats.domino.played}` },
            { name: 'El Presidente', sub: 'Jerarquía española', val: `${stats.presidente.won} / ${stats.presidente.played}` },
            { name: 'El Mentiroso', sub: 'Faroles y retos', val: `${stats.mentiroso.won} / ${stats.mentiroso.played}` },
            { name: 'El UNO', sub: 'Colores y +4', val: `${stats.uno.won} / ${stats.uno.played}` },
            { name: 'La Ronda', sub: 'Baraja española', val: `${stats.ronda.won} / ${stats.ronda.played}` },
            { name: 'Jenga 3D', sub: 'Torre física', val: `${stats.jenga.bestScore} bloques` },
            { name: 'El Chinchón', sub: 'Escaleras y cierre', val: `${stats.chinchon.won} / ${stats.chinchon.played}` },
            { name: 'Póker Hold\'em', sub: 'No-Limit', val: `${stats.poker.won} / ${stats.poker.played}` },
            { name: 'Monopoly', sub: '40 casillas', val: `${stats.monopoly.won} / ${stats.monopoly.played}` },
            { name: 'Catan', sub: '10 Puntos Victoria', val: `${stats.catan.won} / ${stats.catan.played}` },
            { name: 'Parejas de Cartas', sub: 'Memoria 4×4 a 6×4', val: `${stats.memory.won} / ${stats.memory.played}` },
            { name: 'Damas', sub: 'Vs IA y Online 2J', val: `${stats.checkers.won}V · ${stats.checkers.drawn}E · ${stats.checkers.lost}D` },
            { name: 'Ajedrez', sub: 'Vs IA y Online 2J', val: `${stats.chess.won}V · ${stats.chess.drawn}E · ${stats.chess.lost}D` },
            { name: 'Bingo 90', sub: '1–4 cartones · Online 2–10J', val: `${stats.bingo.won} / ${stats.bingo.played}` },
            { name: 'Cluedo', sub: 'Solo Online 2–6J', val: `${stats.cluedo.won} / ${stats.cluedo.played}` },
            { name: 'Billar 2D', sub: 'Vs IA y Online 2J', val: `${stats.billiards.won}V · ${stats.billiards.lost}D` },
            { name: 'Rummy de Fichas', sub: 'Vs IA y Online 2–4J', val: `${stats.rummy.won} / ${stats.rummy.played}` },
            { name: 'Cartas contra la Humanidad', sub: 'IA, Local y Online 3–8J', val: `${stats.humanidad.won} / ${stats.humanidad.played}` },
          ] as const
        ).map((row) => (
          <div key={row.name} className="px-5 py-3.5 min-h-[62px] flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-neutral-950 dark:text-white">{row.name}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">{row.sub}</div>
            </div>
            <div className="font-mono-tabular text-xs text-right text-neutral-900 dark:text-neutral-100">
              <div>{row.val}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="px-5 py-4 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
        <BackupControlsCard compact />
        <a
          href={buildWhatsAppHref(buildRecordsShareText(stats, chips))}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors active:scale-[0.98]"
        >
          <IconWhatsApp className="w-4 h-4" />
          Compartir récords por WhatsApp
        </a>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            Reiniciar estadísticas locales
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onResetStats();
                setConfirmReset(false);
              }}
              className="flex-1 min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
            >
              Confirmar borrado
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="flex-1 min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
