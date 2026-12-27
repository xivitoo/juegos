import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import type { YahtzeeDiceCount } from '../server/types';
import { EconomyProfileDTO } from '../server/gachaCatalog';
import { GAME_CATALOG, GameId, SidebarTab } from './types/games';
import { DictionaryData, dictionaryService } from './services/dictionaryService';
import {
  ChallengeTelemetry,
  DailyClaimResult,
  DailyLoyaltyState,
  storageService,
  SuiteStats,
  ThemeMode,
  XoinEventDetail,
} from './services/storageService';
import {
  bootstrapEconomySession,
  getEconomyAdjustedNow,
} from './services/gachaClient';
import {
  claimAllReadyChallenges,
  claimChallengeTier,
  evaluateAllChallenges,
} from './services/challengesService';
import { useOnlineStatus, usePWAInstall } from './services/pwaService';
import { soundService } from './services/soundService';
import {
  BackToSuiteLink,
  BrandLogo,
  GameIcon,
  IconBolt,
  IconCalendar,
  IconCards,
  IconChevronDown,
  IconDownload,
  IconGamepad,
  IconHelp,
  IconKofiCup,
  IconMaximize,
  IconMinimize,
  IconMoon,
  IconRefresh,
  IconRotateDevice,
  IconSun,
  IconTrophy,
  IconVolume,
} from './components/Icons';
import { SidebarContent } from './components/SidebarContent';
import { MobileBottomSheet, SheetHeight } from './components/MobileBottomSheet';
import { GameSelectorModal, IOSInstallModal, RulesModal } from './components/Modals';
import { ChallengesModal } from './components/ChallengesModal';
import {
  countAllReadyFusions,
  formatDurationMMSS,
  GachaHubModal,
  GachaHubTab,
} from './components/GachaHubModal';
import { KOFI_DONATION_URL, KofiDonationToast } from './components/KofiDonationToast';
import { LandscapePromptBanner } from './components/LandscapePromptBanner';
import { WordleGame, WordleLength, WordleMode } from './games/wordle/WordleGame';
import { WordChainGame, WordChainMode } from './games/wordChain/WordChainGame';
import { MastermindGame } from './games/mastermind/MastermindGame';
import { BlackjackGame, BlackjackMode } from './games/blackjack/BlackjackGame';
import { SlotsGame } from './games/slots/SlotsGame';
import { RouletteGame } from './games/roulette/RouletteGame';
import { SolitaireDrawMode, SolitaireGame } from './games/solitaire/SolitaireGame';
import { BriscaGame, BriscaMode } from './games/brisca/BriscaGame';
import { SudokuGame } from './games/sudoku/SudokuGame';
import { SudokuDifficulty } from './games/sudoku/sudokuEngine';
import { MinesDifficulty, MinesweeperGame } from './games/minesweeper/MinesweeperGame';
import { PongGame, PongMode } from './games/pong/PongGame';
import { ParchisGame, ParchisMode } from './games/parchis/ParchisGame';
import { BattleshipGame, BattleshipMode } from './games/battleship/BattleshipGame';
import { Connect4Game, Connect4Mode } from './games/connect4/Connect4Game';
import { TicTacToeGame, TicTacToeMode } from './games/tictactoe/TicTacToeGame';
import { ScrabbleGame, ScrabbleMode } from './games/scrabble/ScrabbleGame';
import { VirusGame, VirusMode } from './games/virus/VirusGame';
import { OcaGame, OcaMode } from './games/oca/OcaGame';
import { ImpostorGame, ImpostorMode } from './games/impostor/ImpostorGame';
import { PinturilloGame, PinturilloMode } from './games/pinturillo/PinturilloGame';
import { YahtzeeGame, YahtzeeMode } from './games/yahtzee/YahtzeeGame';
import { PuebloGame, PuebloMode } from './games/pueblo/PuebloGame';
import { DominoGame, DominoMode } from './games/domino/DominoGame';
import { PresidenteGame, PresidenteMode } from './games/presidente/PresidenteGame';
import { MentirosoGame, MentirosoMode } from './games/mentiroso/MentirosoGame';
import { UnoGame, UnoMode } from './games/uno/UnoGame';
import { RondaGame, RondaMode } from './games/ronda/RondaGame';
import { JengaGame, JengaMode } from './games/jenga/JengaGame';
import { ChinchonGame, ChinchonMode } from './games/chinchon/ChinchonGame';
import { PokerGame, PokerMode } from './games/poker/PokerGame';
import { MonopolyGame, MonopolyMode } from './games/monopoly/MonopolyGame';
import { CatanGame, CatanMode } from './games/catan/CatanGame';
import { MemoryGame, MemoryGrid, MemoryMode } from './games/memory/MemoryGame';
import { CheckersGame, CheckersMode } from './games/checkers/CheckersGame';
import { ChessGame, ChessMode } from './games/chess/ChessGame';
import { BingoGame } from './games/bingo/BingoGame';
import { CluedoGame } from './games/cluedo/CluedoGame';
import { BilliardsGame, BilliardsMode } from './games/billiards/BilliardsGame';
import { RummyGame, RummyMode } from './games/rummy/RummyGame';
import { HumanidadGame, HumanidadMode } from './games/humanidad/HumanidadGame';

const ONLINE_GAMES: ReadonlySet<GameId> = new Set([
  'blackjack',
  'brisca',
  'pong',
  'wordChain',
  'parchis',
  'battleship',
  'connect4',
  'tictactoe',
  'scrabble',
  'virus',
  'impostor',
  'pinturillo',
  'yahtzee',
  'pueblo',
  'domino',
  'presidente',
  'mentiroso',
  'uno',
  'ronda',
  'chinchon',
  'poker',
  'monopoly',
  'catan',
  'memory',
  'checkers',
  'chess',
  'roulette',
  'bingo',
  'cluedo',
  'billiards',
  'rummy',
  'humanidad',
]);

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => storageService.getTheme());
  const [muted, setMuted] = useState<boolean>(() => soundService.isMuted());
  const [preserveEnie, setPreserveEnie] = useState<boolean>(() => storageService.getPreserveEnie());
  const [activeGame, setActiveGame] = useState<GameId>(() => storageService.getActiveGame());
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('games');
  const [sheetHeight, setSheetHeight] = useState<SheetHeight>('min');

  const [stats, setStats] = useState<SuiteStats>(() => storageService.getStats());
  const [chips, setChips] = useState<number>(() => storageService.getChips());
  const [loyalty, setLoyalty] = useState<DailyLoyaltyState>(() => storageService.getLoyaltyState());
  const [economyProfile, setEconomyProfile] = useState<EconomyProfileDTO>(() =>
    storageService.getCachedEconomyProfile()
  );
  const [nowTickMs, setNowTickMs] = useState<number>(() => getEconomyAdjustedNow());
  const [challengeTelemetry, setChallengeTelemetry] = useState<ChallengeTelemetry>(() =>
    storageService.getChallengeTelemetry()
  );
  const [dailyBanner, setDailyBanner] = useState<DailyClaimResult | null>(null);
  const [xoinToast, setXoinToast] = useState<XoinEventDetail | null>(null);
  const [dictionary, setDictionary] = useState<DictionaryData | null>(null);
  const [gameMeta, setGameMeta] = useState<string>('');
  const [restartNonce, setRestartNonce] = useState(0);

  // Contextual sub-bar states
  const [wordleMode, setWordleMode] = useState<WordleMode>('daily');
  const [wordleLength, setWordleLength] = useState<WordleLength>(5);
  const [wordChainMode, setWordChainMode] = useState<WordChainMode>('ai');
  const [mmLength, setMmLength] = useState<4 | 5>(4);
  const [mmDuplicates, setMmDuplicates] = useState<boolean>(false);
  const [blackjackMode, setBlackjackMode] = useState<BlackjackMode>('solo');
  const [slotsReels, setSlotsReels] = useState<3 | 5>(3);
  const [solitaireMode, setSolitaireMode] = useState<SolitaireDrawMode>('draw1');
  const [briscaMode, setBriscaMode] = useState<BriscaMode>('normal');
  const [sudokuDiff, setSudokuDiff] = useState<SudokuDifficulty>('easy');
  const [minesDiff, setMinesDiff] = useState<MinesDifficulty>('beginner');
  const [pongMode, setPongMode] = useState<PongMode>('ai-normal');
  const [parchisMode, setParchisMode] = useState<ParchisMode>('ai-4p');
  const [battleshipMode, setBattleshipMode] = useState<BattleshipMode>('ai');
  const [connect4Mode, setConnect4Mode] = useState<Connect4Mode>('ai-hard');
  const [tttMode, setTttMode] = useState<TicTacToeMode>('ai');
  const [scrabbleMode, setScrabbleMode] = useState<ScrabbleMode>('ai');
  const [virusMode, setVirusMode] = useState<VirusMode>('ai');
  const [ocaMode, setOcaMode] = useState<OcaMode>('ai-2p');
  const [impostorMode, setImpostorMode] = useState<ImpostorMode>('local');
  const [pinturilloMode, setPinturilloMode] = useState<PinturilloMode>('online');
  const [yahtzeeMode, setYahtzeeMode] = useState<YahtzeeMode>('solo');
  const [yahtzeeDiceCount, setYahtzeeDiceCount] = useState<YahtzeeDiceCount>(5);
  const [puebloMode, setPuebloMode] = useState<PuebloMode>('local');
  const [dominoMode, setDominoMode] = useState<DominoMode>('ai-2p');
  const [presidenteMode, setPresidenteMode] = useState<PresidenteMode>('ai-4p');
  const [mentirosoMode, setMentirosoMode] = useState<MentirosoMode>('ai-4p');
  const [unoMode, setUnoMode] = useState<UnoMode>('ai-2p');
  const [rondaMode, setRondaMode] = useState<RondaMode>('ai-2p');
  const [jengaMode, setJengaMode] = useState<JengaMode>('solo');
  const [chinchonMode, setChinchonMode] = useState<ChinchonMode>('ai-2p');
  const [pokerMode, setPokerMode] = useState<PokerMode>('ai');
  const [monopolyMode, setMonopolyMode] = useState<MonopolyMode>('ai-2p');
  const [catanMode, setCatanMode] = useState<CatanMode>('ai-3p');
  const [memoryMode, setMemoryMode] = useState<MemoryMode>('solo');
  const [memoryGrid, setMemoryGrid] = useState<MemoryGrid>('4x4');
  const [checkersMode, setCheckersMode] = useState<CheckersMode>('ai-hard');
  const [chessMode, setChessMode] = useState<ChessMode>('ai-hard');
  const [rouletteMode, setRouletteMode] = useState<'solo' | 'online'>('solo');
  const [bingoMode, setBingoMode] = useState<'solo' | 'local' | 'online'>('solo');
  const [billiardsMode, setBilliardsMode] = useState<BilliardsMode>('ai-hard');
  const [rummyMode, setRummyMode] = useState<RummyMode>('ai-2p');
  const [humanidadMode, setHumanidadMode] = useState<HumanidadMode>('ai');
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(null);

  // Modals
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [challengesOpen, setChallengesOpen] = useState(false);
  const [gachaOpen, setGachaOpen] = useState(false);
  const [gachaTab, setGachaTab] = useState<GachaHubTab>('store');
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [desktopDrawerOpen, setDesktopDrawerOpen] = useState(false);
  const [isMobileKeyboardOpen, setIsMobileKeyboardOpen] = useState(false);
  const [isShortLandscape, setIsShortLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024 && window.innerWidth > window.innerHeight && window.innerHeight <= 560;
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  // Apply dark mode class + theme-color meta (Adriatic Teal)
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0e1514' : '#f4fbf9');
    }
    storageService.setTheme(theme);
  }, [theme]);

  // Load & normalize dictionary
  useEffect(() => {
    let active = true;
    dictionaryService.getDictionary(preserveEnie).then((data) => {
      if (active) setDictionary(data);
    });
    return () => {
      active = false;
    };
  }, [preserveEnie]);

  // Hash navigation sync
  useEffect(() => {
    const onHashChange = () => {
      setActiveGame(storageService.getActiveGame());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Unified Xoin wallet, server gacha profile & daily loyalty bonus sync
  useEffect(() => {
    let toastTimer: number | null = null;
    const checkDaily = () => {
      const claimed = storageService.claimDailyXoinBonus();
      if (claimed) {
        setDailyBanner(claimed);
        setChips(claimed.totalXoin);
        setLoyalty(storageService.getLoyaltyState());
      }
    };
    let cancelled = false;
    void (async () => {
      const restoredFromIdb = await storageService.hydrateFromIndexedDB();
      if (cancelled) return;
      if (restoredFromIdb) {
        setTheme(storageService.getTheme());
        const restoredMuted = storageService.getMuted();
        soundService.setMuted(restoredMuted);
        setMuted(restoredMuted);
        setPreserveEnie(storageService.getPreserveEnie());
        setStats(storageService.getStats());
        setChips(storageService.getChips());
        setLoyalty(storageService.getLoyaltyState());
        setChallengeTelemetry(storageService.getChallengeTelemetry());
        setEconomyProfile(storageService.getCachedEconomyProfile());
      }
      const profile = await bootstrapEconomySession(storageService.getChips());
      if (cancelled) return;
      if (profile) {
        const applied = storageService.applyEconomyProfile(profile);
        setEconomyProfile(applied);
        setChips(applied.xoins);
        setNowTickMs(getEconomyAdjustedNow());
      }
      checkDaily();
    })();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDaily();
        setNowTickMs(getEconomyAdjustedNow());
      }
    };
    const onChipsUpdated = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      if (typeof detail === 'number') setChips(detail);
    };
    const onLoyaltyUpdated = (e: Event) => {
      const detail = (e as CustomEvent<DailyLoyaltyState>).detail;
      if (detail) setLoyalty(detail);
    };
    const onStatsUpdated = (e: Event) => {
      const detail = (e as CustomEvent<SuiteStats>).detail;
      if (detail) setStats(detail);
    };
    const onBackupImported = (e: Event) => {
      const detail = (
        e as CustomEvent<{ theme?: ThemeMode; muted?: boolean; preserveEnie?: boolean }>
      ).detail;
      if (!detail) return;
      if (detail.theme === 'dark' || detail.theme === 'light') {
        setTheme(detail.theme);
      }
      if (typeof detail.muted === 'boolean') {
        soundService.setMuted(detail.muted);
        setMuted(detail.muted);
      }
      if (typeof detail.preserveEnie === 'boolean') {
        setPreserveEnie(detail.preserveEnie);
      }
    };
    const onGachaUpdated = (e: Event) => {
      const detail = (e as CustomEvent<EconomyProfileDTO>).detail;
      if (detail) {
        setEconomyProfile(detail);
        setNowTickMs(getEconomyAdjustedNow());
      }
    };
    const onXoinEvent = (e: Event) => {
      const detail = (e as CustomEvent<XoinEventDetail>).detail;
      if (!detail) return;
      if (detail.reason === 'Regalo diario' || detail.reason === '¡10 días seguidos!') return;
      setXoinToast(detail);
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => setXoinToast(null), 2600);
    };

    const onChallengesUpdated = (e: Event) => {
      const detail = (e as CustomEvent<ChallengeTelemetry>).detail;
      if (detail) setChallengeTelemetry(detail);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('xiviot-chips-updated', onChipsUpdated);
    window.addEventListener('xiviot-loyalty-updated', onLoyaltyUpdated);
    window.addEventListener('xiviot-stats-updated', onStatsUpdated);
    window.addEventListener('xiviot-backup-imported', onBackupImported);
    window.addEventListener('xiviot-gacha-updated', onGachaUpdated);
    window.addEventListener('xiviot-xoin-event', onXoinEvent);
    window.addEventListener('xiviot-challenges-updated', onChallengesUpdated);
    return () => {
      cancelled = true;
      if (toastTimer) window.clearTimeout(toastTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('xiviot-chips-updated', onChipsUpdated);
      window.removeEventListener('xiviot-loyalty-updated', onLoyaltyUpdated);
      window.removeEventListener('xiviot-stats-updated', onStatsUpdated);
      window.removeEventListener('xiviot-backup-imported', onBackupImported);
      window.removeEventListener('xiviot-gacha-updated', onGachaUpdated);
      window.removeEventListener('xiviot-xoin-event', onXoinEvent);
      window.removeEventListener('xiviot-challenges-updated', onChallengesUpdated);
    };
  }, []);

  // 1-second timer while a temporary booster is active
  const activeBoosterExpiresAt = economyProfile.activeBooster?.expiresAt ?? 0;
  useEffect(() => {
    if (!activeBoosterExpiresAt || activeBoosterExpiresAt <= getEconomyAdjustedNow()) return;
    const id = window.setInterval(() => {
      setNowTickMs(getEconomyAdjustedNow());
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeBoosterExpiresAt]);

  const remainingBoosterSec = useMemo(() => {
    if (!economyProfile.activeBooster) return 0;
    return Math.max(0, Math.ceil((economyProfile.activeBooster.expiresAt - nowTickMs) / 1000));
  }, [economyProfile.activeBooster, nowTickMs]);

  const readyFusionsCount = useMemo(
    () => countAllReadyFusions(economyProfile),
    [economyProfile]
  );

  const openGachaHub = useCallback((tab: GachaHubTab = 'store') => {
    soundService.tap();
    setGachaTab(tab);
    setGachaOpen(true);
  }, []);

  // Parse ?sala=XXXXXX invite link and route straight into Online mode
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('sala')?.trim().toUpperCase();
    if (!code) return;

    const hashGame = window.location.hash.replace('#', '') as GameId;
    const targetGame = ONLINE_GAMES.has(hashGame)
      ? hashGame
      : ONLINE_GAMES.has(activeGame)
      ? activeGame
      : 'brisca';

    setActiveGame(targetGame);
    storageService.setActiveGame(targetGame);
    if (targetGame === 'blackjack') setBlackjackMode('online');
    else if (targetGame === 'brisca') setBriscaMode('online');
    else if (targetGame === 'pong') setPongMode('online');
    else if (targetGame === 'wordChain') setWordChainMode('online');
    else if (targetGame === 'parchis') setParchisMode('online');
    else if (targetGame === 'battleship') setBattleshipMode('online');
    else if (targetGame === 'connect4') setConnect4Mode('online');
    else if (targetGame === 'tictactoe') setTttMode('online');
    else if (targetGame === 'scrabble') setScrabbleMode('online');
    else if (targetGame === 'virus') setVirusMode('online');
    else if (targetGame === 'impostor') setImpostorMode('online');
    else if (targetGame === 'pinturillo') setPinturilloMode('online');
    else if (targetGame === 'yahtzee') setYahtzeeMode('online');
    else if (targetGame === 'pueblo') setPuebloMode('online');
    else if (targetGame === 'domino') setDominoMode('online');
    else if (targetGame === 'presidente') setPresidenteMode('online');
    else if (targetGame === 'mentiroso') setMentirosoMode('online');
    else if (targetGame === 'uno') setUnoMode('online');
    else if (targetGame === 'ronda') setRondaMode('online');
    else if (targetGame === 'chinchon') setChinchonMode('online');
    else if (targetGame === 'poker') setPokerMode('online');
    else if (targetGame === 'monopoly') setMonopolyMode('online');
    else if (targetGame === 'catan') setCatanMode('online');
    else if (targetGame === 'memory') setMemoryMode('online');
    else if (targetGame === 'checkers') setCheckersMode('online');
    else if (targetGame === 'chess') setChessMode('online');
    else if (targetGame === 'roulette') setRouletteMode('online');
    else if (targetGame === 'bingo') setBingoMode('online');
    else if (targetGame === 'billiards') setBilliardsMode('online');
    else if (targetGame === 'rummy') setRummyMode('online');
    else if (targetGame === 'humanidad') setHumanidadMode('online');

    setPendingRoomCode(code);
  }, []); // run once on initial page load

  const consumePendingRoom = useCallback(() => {
    setPendingRoomCode(null);
    if (typeof window !== 'undefined' && window.location.search.includes('sala=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('sala');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  // Dynamic SEO title, description & canonical sync per active game
  useEffect(() => {
    const game = GAME_CATALOG.find((g) => g.id === activeGame);
    const defaultTitle = `Juegos by XivIoT – ${GAME_CATALOG.length} Juegos Clásicos Gratis y Online`;
    const defaultDesc =
      'Juega gratis sin registro a 40 juegos clásicos online y offline: Ajedrez, Rummy de Fichas, Cartas contra la Humanidad, Parchís, Billar 2D, Cluedo, Bingo, Póker, Wordle, Monopoly, Catan, Sudoku y más.';

    const pageTitle = game ? `${game.name} · Juegos by XivIoT` : defaultTitle;
    const pageDesc = game
      ? `${game.name} gratis en Juegos by XivIoT: ${game.shortDesc}. Juega sin registro en xiviot.com, offline u online.`
      : defaultDesc;

    document.title = pageTitle;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector<HTMLMetaElement>(selector);
      if (el) el.content = content;
    };

    setMeta('meta[name="description"]', pageDesc);
    setMeta('meta[property="og:title"]', pageTitle);
    setMeta('meta[property="og:description"]', pageDesc);
    setMeta('meta[name="twitter:title"]', pageTitle);
    setMeta('meta[name="twitter:description"]', pageDesc);

    const isProdDomain =
      window.location.hostname === 'xiviot.com' ||
      window.location.hostname.endsWith('.xiviot.com');
    const cleanPath = window.location.pathname.endsWith('/')
      ? window.location.pathname
      : `${window.location.pathname}/`;
    const canonicalUrl = isProdDomain
      ? `https://xiviot.com${cleanPath}`
      : 'https://xiviot.com/juegos/';

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.href = canonicalUrl;
    const altEs = document.querySelector<HTMLLinkElement>('link[rel="alternate"][hreflang="es"]');
    if (altEs) altEs.href = canonicalUrl;
    const altDefault = document.querySelector<HTMLLinkElement>(
      'link[rel="alternate"][hreflang="x-default"]'
    );
    if (altDefault) altDefault.href = canonicalUrl;

    setMeta('meta[property="og:url"]', canonicalUrl);
    setMeta('meta[name="twitter:url"]', canonicalUrl);
  }, [activeGame]);

  // Detect open mobile keyboard / focused text input on compact viewports
  useEffect(() => {
    let blurTimer: number | null = null;
    const isTextField = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el instanceof HTMLTextAreaElement) return true;
      if (el instanceof HTMLInputElement) {
        const type = el.type.toLowerCase();
        return !['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file'].includes(type);
      }
      return false;
    };

    const syncKeyboardState = () => {
      const compact = window.innerWidth < 1024;
      if (!compact) {
        setIsMobileKeyboardOpen(false);
        return;
      }
      const activeIsInput = isTextField(document.activeElement);
      const vv = window.visualViewport;
      const keyboardVisible = vv ? vv.height < window.innerHeight * 0.80 : activeIsInput;
      setIsMobileKeyboardOpen(keyboardVisible);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (blurTimer) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (isTextField(e.target)) {
        syncKeyboardState();
      }
    };

    const onFocusOut = () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(syncKeyboardState, 80);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.addEventListener('resize', syncKeyboardState);
    window.visualViewport?.addEventListener('resize', syncKeyboardState);

    return () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('resize', syncKeyboardState);
      window.visualViewport?.removeEventListener('resize', syncKeyboardState);
    };
  }, []);

  useEffect(() => {
    const syncOrientation = () => {
      const shortLand =
        window.innerWidth < 1024 &&
        window.innerWidth > window.innerHeight &&
        window.innerHeight <= 560;
      setIsShortLandscape(shortLand);
    };
    syncOrientation();
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
    };
  }, []);

  // Sync native Fullscreen API state (with iOS/iframe CSS pseudo-fullscreen fallback)
  useEffect(() => {
    const getNativeFs = () => {
      const d = document as Document & { webkitFullscreenElement?: Element | null };
      return Boolean(d.fullscreenElement || d.webkitFullscreenElement);
    };
    let hadNativeFs = getNativeFs();

    const onFsChange = () => {
      const nowNative = getNativeFs();
      if (hadNativeFs && !nowNative) {
        setIsFullscreen(false);
        try {
          (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
        } catch {
          // ignore
        }
      } else if (nowNative) {
        setIsFullscreen(true);
      }
      hadNativeFs = nowNative;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        isFullscreen &&
        !getNativeFs() &&
        !selectorOpen &&
        !rulesOpen &&
        !challengesOpen &&
        !gachaOpen &&
        !iosGuideOpen
      ) {
        setIsFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen, selectorOpen, rulesOpen, challengesOpen, gachaOpen, iosGuideOpen]);

  const focusWordChainInput = useCallback(() => {
    const el = document.querySelector<HTMLInputElement>('[data-wordchain-input="true"]');
    el?.focus({ preventScroll: true });
  }, []);

  const selectGame = useCallback(
    (id: GameId) => {
      soundService.tap();
      if (id === 'wordChain') {
        flushSync(() => {
          setSelectorOpen(false);
          setActiveGame(id);
          storageService.setActiveGame(id);
          setSheetHeight('min');
        });
        if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
          focusWordChainInput();
        }
      } else {
        setActiveGame(id);
        storageService.setActiveGame(id);
        setSheetHeight('min');
      }
    },
    [focusWordChainInput]
  );

  const handleChipsChange = useCallback((next: number) => {
    const clean = storageService.setChips(next);
    setChips(clean);
  }, []);

  const handleToggleEnie = useCallback(() => {
    const next = !preserveEnie;
    setPreserveEnie(next);
    storageService.setPreserveEnie(next);
    soundService.tap();
  }, [preserveEnie]);

  const handleToggleMute = () => {
    const next = !muted;
    soundService.setMuted(next);
    setMuted(next);
  };

  const handleToggleTheme = () => {
    soundService.tap();
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  };

  const handleOpenDailyWordle = useCallback((len: number) => {
    setWordleMode('daily');
    setWordleLength(len as WordleLength);
    setActiveGame('wordle');
    storageService.setActiveGame('wordle');
    setSheetHeight('min');
    soundService.tap();
  }, []);

  const handleResetStats = useCallback(() => {
    const fresh = storageService.resetAllStats();
    setStats(fresh);
    setChallengeTelemetry(storageService.getChallengeTelemetry());
    soundService.tap();
  }, []);

  const evaluatedChallenges = useMemo(
    () =>
      evaluateAllChallenges({
        stats,
        chips,
        loyalty,
        telemetry: challengeTelemetry,
      }),
    [stats, chips, loyalty, challengeTelemetry]
  );

  const readyChallengesCount = useMemo(
    () => evaluatedChallenges.filter((c) => c.isReadyToClaim).length,
    [evaluatedChallenges]
  );

  const handleClaimChallenge = useCallback(
    (id: string) => {
      const res = claimChallengeTier(id, {
        stats,
        chips,
        loyalty,
        telemetry: challengeTelemetry,
      });
      if (res) {
        setChallengeTelemetry(res.nextTelemetry);
        setChips(storageService.getChips());
      }
    },
    [stats, chips, loyalty, challengeTelemetry]
  );

  const handleClaimAllChallenges = useCallback(() => {
    const res = claimAllReadyChallenges({
      stats,
      chips,
      loyalty,
      telemetry: challengeTelemetry,
    });
    if (res.count > 0) {
      setChallengeTelemetry(res.nextTelemetry);
      setChips(storageService.getChips());
    }
  }, [stats, chips, loyalty, challengeTelemetry]);

  const tryLockLandscape = useCallback(() => {
    try {
      const orient = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      if (orient && typeof orient.lock === 'function') {
        orient.lock('landscape').catch(() => {});
      }
    } catch {
      // ignore unsupported orientation lock (e.g. iOS Safari)
    }
  }, []);

  const enterFullscreen = useCallback(
    (preferLandscape = false) => {
      soundService.tap();
      setSheetHeight('min');
      setDesktopDrawerOpen(false);
      setIsFullscreen(true);
      try {
        const el = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        };
        if (!document.fullscreenElement) {
          if (typeof el.requestFullscreen === 'function') {
            el.requestFullscreen().then(() => {
              if (preferLandscape) tryLockLandscape();
            }).catch(() => {
              if (preferLandscape) tryLockLandscape();
            });
          } else if (typeof el.webkitRequestFullscreen === 'function') {
            el.webkitRequestFullscreen();
            if (preferLandscape) tryLockLandscape();
          } else if (preferLandscape) {
            tryLockLandscape();
          }
        } else if (preferLandscape) {
          tryLockLandscape();
        }
      } catch {
        // CSS pseudo-fullscreen stays active
      }
    },
    [tryLockLandscape]
  );

  const exitFullscreen = useCallback(() => {
    soundService.tap();
    setIsFullscreen(false);
    try {
      (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
    } catch {
      // ignore
    }
    try {
      const d = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (d.fullscreenElement && typeof d.exitFullscreen === 'function') {
        d.exitFullscreen().catch(() => {});
      } else if (d.webkitFullscreenElement && typeof d.webkitExitFullscreen === 'function') {
        d.webkitExitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  const handleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen(false);
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  const handleMobileTabClick = (tab: SidebarTab) => {
    soundService.tap();
    if (sidebarTab === tab) {
      setSheetHeight((h) => (h === 'min' ? 'mid' : 'min'));
    } else {
      setSidebarTab(tab);
      if (sheetHeight === 'min') setSheetHeight('mid');
    }
  };

  const currentCatalogGame = useMemo(
    () => GAME_CATALOG.find((g) => g.id === activeGame) || GAME_CATALOG[0],
    [activeGame]
  );

  const renderSegmentedBar = () => {
    const pillBtn = (active: boolean, label: string, onClick: () => void, key: string) => (
      <button
        key={key}
        type="button"
        onClick={() => {
          soundService.tap();
          onClick();
          if (activeGame === 'wordChain' && typeof window !== 'undefined' && window.innerWidth >= 1024) {
            window.requestAnimationFrame(() => focusWordChainInput());
          }
        }}
        className={`min-h-[34px] sm:min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
          active
            ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
            : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
        }`}
      >
        {label}
      </button>
    );

    switch (activeGame) {
      case 'wordle':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(wordleMode === 'daily', 'Diario', () => setWordleMode('daily'), 'daily')}
            {pillBtn(wordleMode === 'unlimited', 'Ilimitado', () => setWordleMode('unlimited'), 'unlim')}
            <div className="h-5 w-px bg-[var(--md-outline-variant)]/60 mx-1 shrink-0" />
            {([4, 5, 6, 7, 8] as WordleLength[]).map((len) =>
              pillBtn(wordleLength === len, `${len}`, () => setWordleLength(len), `len-${len}`)
            )}
          </div>
        );
      case 'wordChain':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(wordChainMode === 'ai', 'Vs IA', () => setWordChainMode('ai'), 'ai')}
            {pillBtn(
              wordChainMode === 'survival',
              'Supervivencia',
              () => setWordChainMode('survival'),
              'surv'
            )}
            {pillBtn(
              wordChainMode === 'online',
              'Online (2J)',
              () => setWordChainMode('online'),
              'wconline'
            )}
          </div>
        );
      case 'mastermind':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(mmLength === 4, '4 pos.', () => setMmLength(4), 'mm4')}
            {pillBtn(mmLength === 5, '5 pos.', () => setMmLength(5), 'mm5')}
            <div className="h-5 w-px bg-[var(--md-outline-variant)]/60 mx-1 shrink-0" />
            {pillBtn(!mmDuplicates, 'Sin repetir', () => setMmDuplicates(false), 'nodup')}
            {pillBtn(mmDuplicates, 'Con repetir', () => setMmDuplicates(true), 'dup')}
          </div>
        );
      case 'blackjack':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(blackjackMode === 'solo', 'Individual', () => setBlackjackMode('solo'), 'bjsolo')}
            {pillBtn(blackjackMode === 'online', 'Online (2J)', () => setBlackjackMode('online'), 'bjonline')}
          </div>
        );
      case 'slots':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(slotsReels === 3, '3×3', () => setSlotsReels(3), 'r3')}
            {pillBtn(slotsReels === 5, '5×5', () => setSlotsReels(5), 'r5')}
          </div>
        );
      case 'solitaire':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(solitaireMode === 'draw1', 'Robar 1', () => setSolitaireMode('draw1'), 's1')}
            {pillBtn(solitaireMode === 'draw3', 'Robar 3', () => setSolitaireMode('draw3'), 's3')}
          </div>
        );
      case 'brisca':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(briscaMode === 'normal', 'IA Normal', () => setBriscaMode('normal'), 'bn')}
            {pillBtn(briscaMode === 'hard', 'IA Experta', () => setBriscaMode('hard'), 'bh')}
            {pillBtn(briscaMode === 'online', 'Online (2J)', () => setBriscaMode('online'), 'bo')}
          </div>
        );
      case 'sudoku':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(sudokuDiff === 'easy', 'Fácil', () => setSudokuDiff('easy'), 'se')}
            {pillBtn(sudokuDiff === 'medium', 'Medio', () => setSudokuDiff('medium'), 'sm')}
            {pillBtn(sudokuDiff === 'hard', 'Difícil', () => setSudokuDiff('hard'), 'sh')}
          </div>
        );
      case 'minesweeper':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(minesDiff === 'beginner', '9×9', () => setMinesDiff('beginner'), 'mb')}
            {pillBtn(minesDiff === 'intermediate', '16×16', () => setMinesDiff('intermediate'), 'mi')}
            {pillBtn(minesDiff === 'expert', '30×16', () => setMinesDiff('expert'), 'me')}
          </div>
        );
      case 'pong':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(pongMode === 'ai-easy', '1J Fácil', () => setPongMode('ai-easy'), 'pe')}
            {pillBtn(pongMode === 'ai-normal', '1J Normal', () => setPongMode('ai-normal'), 'pn')}
            {pillBtn(pongMode === 'ai-impossible', '1J Imposible', () => setPongMode('ai-impossible'), 'pi')}
            {pillBtn(pongMode === 'local-2p', '2J Local', () => setPongMode('local-2p'), 'p2')}
            {pillBtn(pongMode === 'online', 'Online (2J)', () => setPongMode('online'), 'po')}
          </div>
        );
      case 'parchis':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(parchisMode === 'ai-2p', 'IA (2J)', () => setParchisMode('ai-2p'), 'pa2')}
            {pillBtn(parchisMode === 'ai-4p', 'IA (4J)', () => setParchisMode('ai-4p'), 'pa4')}
            {pillBtn(parchisMode === 'online', 'Online (2–4J)', () => setParchisMode('online'), 'pao')}
          </div>
        );
      case 'battleship':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(battleshipMode === 'ai', 'Vs IA', () => setBattleshipMode('ai'), 'bsai')}
            {pillBtn(battleshipMode === 'online', 'Online (2J)', () => setBattleshipMode('online'), 'bson')}
          </div>
        );
      case 'connect4':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(connect4Mode === 'ai-easy', 'IA Fácil', () => setConnect4Mode('ai-easy'), 'c4e')}
            {pillBtn(connect4Mode === 'ai-hard', 'IA Difícil', () => setConnect4Mode('ai-hard'), 'c4h')}
            {pillBtn(connect4Mode === 'local', '2J Local', () => setConnect4Mode('local'), 'c4l')}
            {pillBtn(connect4Mode === 'online', 'Online (2J)', () => setConnect4Mode('online'), 'c4o')}
          </div>
        );
      case 'tictactoe':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(tttMode === 'ai', 'Vs IA', () => setTttMode('ai'), 'tttai')}
            {pillBtn(tttMode === 'local', '2J Local', () => setTttMode('local'), 'tttl')}
            {pillBtn(tttMode === 'online', 'Online (2J)', () => setTttMode('online'), 'ttto')}
          </div>
        );
      case 'scrabble':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(scrabbleMode === 'ai', 'Vs IA', () => setScrabbleMode('ai'), 'scai')}
            {pillBtn(scrabbleMode === 'online', 'Online (2J)', () => setScrabbleMode('online'), 'scon')}
          </div>
        );
      case 'virus':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(virusMode === 'ai', 'IA (2J)', () => setVirusMode('ai'), 'vai')}
            {pillBtn(virusMode === 'ai-4p', 'IA (4J)', () => setVirusMode('ai-4p'), 'va4')}
            {pillBtn(virusMode === 'online', 'Online (2–4J)', () => setVirusMode('online'), 'von')}
          </div>
        );
      case 'oca':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(ocaMode === 'ai-2p', 'IA (2J)', () => setOcaMode('ai-2p'), 'oa2')}
            {pillBtn(ocaMode === 'ai-4p', 'IA (4J)', () => setOcaMode('ai-4p'), 'oa4')}
            {pillBtn(ocaMode === 'local-2p', '2J Local', () => setOcaMode('local-2p'), 'ol2')}
            {pillBtn(ocaMode === 'local-4p', '4J Local', () => setOcaMode('local-4p'), 'ol4')}
          </div>
        );
      case 'impostor':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(impostorMode === 'local', 'Local (Pasar móvil)', () => setImpostorMode('local'), 'impl')}
            {pillBtn(impostorMode === 'online', 'Online (3–8J)', () => setImpostorMode('online'), 'impo')}
          </div>
        );
      case 'pinturillo':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(pinturilloMode === 'local', 'Pizarra Libre', () => setPinturilloMode('local'), 'pinl')}
            {pillBtn(pinturilloMode === 'online', 'Online (2–8J)', () => setPinturilloMode('online'), 'pino')}
          </div>
        );
      case 'yahtzee':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(yahtzeeMode === 'solo', 'Solitario', () => setYahtzeeMode('solo'), 'ys')}
            {pillBtn(yahtzeeMode === 'ai', 'Vs IA', () => setYahtzeeMode('ai'), 'yai')}
            {pillBtn(yahtzeeMode === 'online', 'Online (2–4J)', () => setYahtzeeMode('online'), 'yon')}
            <div className="h-5 w-px bg-[var(--md-outline-variant)]/60 mx-1 shrink-0" />
            {pillBtn(yahtzeeDiceCount === 5, '5 dados', () => setYahtzeeDiceCount(5), 'yd5')}
            {pillBtn(yahtzeeDiceCount === 6, '6 dados', () => setYahtzeeDiceCount(6), 'yd6')}
          </div>
        );
      case 'pueblo':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(puebloMode === 'local', 'Local (Pasar móvil)', () => setPuebloMode('local'), 'pul')}
            {pillBtn(puebloMode === 'online', 'Online (4–12J)', () => setPuebloMode('online'), 'puo')}
          </div>
        );
      case 'domino':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(dominoMode === 'ai-2p', 'IA (2J)', () => setDominoMode('ai-2p'), 'da2')}
            {pillBtn(dominoMode === 'ai-4p', 'IA (4J)', () => setDominoMode('ai-4p'), 'da4')}
            {pillBtn(dominoMode === 'online', 'Online (2–4J)', () => setDominoMode('online'), 'don')}
          </div>
        );
      case 'presidente':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(presidenteMode === 'ai-4p', 'IA (4J)', () => setPresidenteMode('ai-4p'), 'pr4')}
            {pillBtn(presidenteMode === 'online', 'Online (2–6J)', () => setPresidenteMode('online'), 'pron')}
          </div>
        );
      case 'mentiroso':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(mentirosoMode === 'ai-4p', 'IA (4J)', () => setMentirosoMode('ai-4p'), 'mn4')}
            {pillBtn(mentirosoMode === 'online', 'Online (2–6J)', () => setMentirosoMode('online'), 'mnon')}
          </div>
        );
      case 'uno':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(unoMode === 'ai-2p', 'IA (2J)', () => setUnoMode('ai-2p'), 'ua2')}
            {pillBtn(unoMode === 'ai-4p', 'IA (4J)', () => setUnoMode('ai-4p'), 'ua4')}
            {pillBtn(unoMode === 'online', 'Online (2–6J)', () => setUnoMode('online'), 'uon')}
          </div>
        );
      case 'ronda':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(rondaMode === 'ai-2p', 'IA (2J)', () => setRondaMode('ai-2p'), 'ra2')}
            {pillBtn(rondaMode === 'ai-4p', 'IA (4J)', () => setRondaMode('ai-4p'), 'ra4')}
            {pillBtn(rondaMode === 'online', 'Online (2–4J)', () => setRondaMode('online'), 'ron')}
          </div>
        );
      case 'jenga':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(jengaMode === 'solo', 'Solitario', () => setJengaMode('solo'), 'js')}
            {pillBtn(jengaMode === 'local-2p', '2J Local', () => setJengaMode('local-2p'), 'j2')}
            {pillBtn(jengaMode === 'local-4p', '4J Local', () => setJengaMode('local-4p'), 'j4')}
          </div>
        );
      case 'chinchon':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(chinchonMode === 'ai-2p', 'IA (2J)', () => setChinchonMode('ai-2p'), 'ca2')}
            {pillBtn(chinchonMode === 'ai-4p', 'IA (4J)', () => setChinchonMode('ai-4p'), 'ca4')}
            {pillBtn(chinchonMode === 'online', 'Online (2–4J)', () => setChinchonMode('online'), 'con')}
          </div>
        );
      case 'poker':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(pokerMode === 'ai', 'Mesa IA (4J)', () => setPokerMode('ai'), 'pkai')}
            {pillBtn(pokerMode === 'online', 'Online (2–6J)', () => setPokerMode('online'), 'pkon')}
          </div>
        );
      case 'monopoly':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(monopolyMode === 'ai-2p', 'IA (2J)', () => setMonopolyMode('ai-2p'), 'ma2')}
            {pillBtn(monopolyMode === 'ai-4p', 'IA (4J)', () => setMonopolyMode('ai-4p'), 'ma4')}
            {pillBtn(monopolyMode === 'local-2p', '2J Local', () => setMonopolyMode('local-2p'), 'ml2')}
            {pillBtn(monopolyMode === 'online', 'Online (2–4J)', () => setMonopolyMode('online'), 'mon')}
          </div>
        );
      case 'catan':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(catanMode === 'ai-3p', 'IA (3J)', () => setCatanMode('ai-3p'), 'cta3')}
            {pillBtn(catanMode === 'ai-4p', 'IA (4J)', () => setCatanMode('ai-4p'), 'cta4')}
            {pillBtn(catanMode === 'online', 'Online (2–4J)', () => setCatanMode('online'), 'cton')}
          </div>
        );
      case 'memory':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(memoryMode === 'solo', 'Solitario', () => setMemoryMode('solo'), 'mems')}
            {pillBtn(memoryMode === 'ai', 'Vs IA', () => setMemoryMode('ai'), 'memai')}
            {pillBtn(memoryMode === 'local', '2J Local', () => setMemoryMode('local'), 'meml')}
            {pillBtn(memoryMode === 'online', 'Online (2J)', () => setMemoryMode('online'), 'memo')}
            {memoryMode !== 'online' && (
              <>
                <div className="h-5 w-px bg-[var(--md-outline-variant)]/60 mx-1 shrink-0" />
                {pillBtn(memoryGrid === '4x4', '4×4', () => setMemoryGrid('4x4'), 'mg44')}
                {pillBtn(memoryGrid === '4x5', '4×5', () => setMemoryGrid('4x5'), 'mg45')}
                {pillBtn(memoryGrid === '6x4', '6×4', () => setMemoryGrid('6x4'), 'mg64')}
              </>
            )}
          </div>
        );
      case 'checkers':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(checkersMode === 'ai-easy', 'IA Fácil', () => setCheckersMode('ai-easy'), 'cke')}
            {pillBtn(checkersMode === 'ai-hard', 'IA Difícil', () => setCheckersMode('ai-hard'), 'ckh')}
            {pillBtn(checkersMode === 'local', '2J Local', () => setCheckersMode('local'), 'ckl')}
            {pillBtn(checkersMode === 'online', 'Online (2J)', () => setCheckersMode('online'), 'cko')}
          </div>
        );
      case 'chess':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(chessMode === 'ai-easy', 'IA Fácil', () => setChessMode('ai-easy'), 'che')}
            {pillBtn(chessMode === 'ai-hard', 'IA Difícil', () => setChessMode('ai-hard'), 'chh')}
            {pillBtn(chessMode === 'local', '2J Local', () => setChessMode('local'), 'chl')}
            {pillBtn(chessMode === 'online', 'Online (2J)', () => setChessMode('online'), 'cho')}
          </div>
        );
      case 'roulette':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 inline-flex items-center gap-1">
            {pillBtn(rouletteMode === 'solo', 'Individual', () => setRouletteMode('solo'), 'rsolo')}
            {pillBtn(rouletteMode === 'online', 'Online (2–4J)', () => setRouletteMode('online'), 'ronline')}
          </div>
        );
      case 'bingo':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(bingoMode === 'solo', 'Solitario', () => setBingoMode('solo'), 'bgs')}
            {pillBtn(bingoMode === 'local', 'Local (2–4J)', () => setBingoMode('local'), 'bgl')}
            {pillBtn(bingoMode === 'online', 'Online (2–10J)', () => setBingoMode('online'), 'bgo')}
          </div>
        );
      case 'cluedo':
        return null;
      case 'billiards':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(billiardsMode === 'ai-easy', 'IA Fácil', () => setBilliardsMode('ai-easy'), 'bae')}
            {pillBtn(billiardsMode === 'ai-hard', 'IA Difícil', () => setBilliardsMode('ai-hard'), 'bah')}
            {pillBtn(billiardsMode === 'online', 'Online (2J)', () => setBilliardsMode('online'), 'bao')}
          </div>
        );
      case 'rummy':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(rummyMode === 'ai-2p', 'IA (2J)', () => setRummyMode('ai-2p'), 'rum2')}
            {pillBtn(rummyMode === 'ai-4p', 'IA (4J)', () => setRummyMode('ai-4p'), 'rum4')}
            {pillBtn(rummyMode === 'online', 'Online (2–4J)', () => setRummyMode('online'), 'rumo')}
          </div>
        );
      case 'humanidad':
        return (
          <div className="rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 overflow-x-auto native-scroll">
            {pillBtn(humanidadMode === 'ai', 'Vs Bots IA', () => setHumanidadMode('ai'), 'humai')}
            {pillBtn(humanidadMode === 'local', 'Fiesta Local (3–8J)', () => setHumanidadMode('local'), 'humloc')}
            {pillBtn(humanidadMode === 'online', 'Online (3–8J)', () => setHumanidadMode('online'), 'humon')}
          </div>
        );
    }
  };

  const renderGame = () => {
    switch (activeGame) {
      case 'wordle':
        return (
          <WordleGame
            dictionary={dictionary}
            mode={wordleMode}
            length={wordleLength}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
          />
        );
      case 'wordChain':
        return (
          <WordChainGame
            dictionary={dictionary}
            mode={wordChainMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'wordChain' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'mastermind':
        return (
          <MastermindGame
            codeLength={mmLength}
            allowDuplicates={mmDuplicates}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
          />
        );
      case 'blackjack':
        return (
          <BlackjackGame
            mode={blackjackMode}
            chips={chips}
            onChipsChange={handleChipsChange}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'blackjack' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'slots':
        return (
          <SlotsGame
            reelsCount={slotsReels}
            chips={chips}
            onChipsChange={handleChipsChange}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
          />
        );
      case 'roulette':
        return (
          <RouletteGame
            mode={rouletteMode}
            chips={chips}
            onChipsChange={handleChipsChange}
            isDark={theme === 'dark'}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'roulette' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'solitaire':
        return (
          <SolitaireGame
            drawMode={solitaireMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
          />
        );
      case 'brisca':
        return (
          <BriscaGame
            mode={briscaMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'brisca' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'sudoku':
        return (
          <SudokuGame
            difficulty={sudokuDiff}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
          />
        );
      case 'minesweeper':
        return (
          <MinesweeperGame
            difficulty={minesDiff}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
          />
        );
      case 'pong':
        return (
          <PongGame
            mode={pongMode}
            isDark={theme === 'dark'}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'pong' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'parchis':
        return (
          <ParchisGame
            mode={parchisMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'parchis' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'battleship':
        return (
          <BattleshipGame
            mode={battleshipMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'battleship' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'connect4':
        return (
          <Connect4Game
            mode={connect4Mode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'connect4' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'tictactoe':
        return (
          <TicTacToeGame
            mode={tttMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'tictactoe' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'scrabble':
        return (
          <ScrabbleGame
            dictionary={dictionary}
            mode={scrabbleMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'scrabble' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'virus':
        return (
          <VirusGame
            mode={virusMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'virus' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'oca':
        return (
          <OcaGame
            mode={ocaMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
          />
        );
      case 'jenga':
        return (
          <JengaGame
            mode={jengaMode}
            isDark={theme === 'dark'}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
          />
        );
      case 'impostor':
        return (
          <ImpostorGame
            mode={impostorMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'impostor' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'pinturillo':
        return (
          <PinturilloGame
            mode={pinturilloMode}
            isDark={theme === 'dark'}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'pinturillo' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'pueblo':
        return (
          <PuebloGame
            mode={puebloMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'pueblo' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'yahtzee':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <YahtzeeGame
              mode={yahtzeeMode}
              diceCount={yahtzeeDiceCount}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'yahtzee' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'domino':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <DominoGame
              mode={dominoMode}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'domino' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'presidente':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <PresidenteGame
              mode={presidenteMode}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'presidente' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'mentiroso':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <MentirosoGame
              mode={mentirosoMode}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'mentiroso' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'uno':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <UnoGame
              mode={unoMode}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'uno' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'ronda':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <RondaGame
              mode={rondaMode}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'ronda' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'chinchon':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <ChinchonGame
              mode={chinchonMode}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'chinchon' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'poker':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <PokerGame
              mode={pokerMode}
              chips={chips}
              onChipsChange={handleChipsChange}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'poker' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'monopoly':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <MonopolyGame
              mode={monopolyMode}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'monopoly' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'catan':
        return (
          <div className="h-full w-full overflow-y-auto native-scroll px-3.5 sm:px-6 py-2">
            <CatanGame
              mode={catanMode}
              restartNonce={restartNonce}
              stats={stats}
              onStatsChange={setStats}
              onMetaChange={setGameMeta}
              initialRoomCode={activeGame === 'catan' ? pendingRoomCode : null}
              onInitialRoomConsumed={consumePendingRoom}
            />
          </div>
        );
      case 'memory':
        return (
          <MemoryGame
            mode={memoryMode}
            gridSize={memoryGrid}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'memory' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'checkers':
        return (
          <CheckersGame
            mode={checkersMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'checkers' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'chess':
        return (
          <ChessGame
            mode={chessMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'chess' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'bingo':
        return (
          <BingoGame
            mode={bingoMode}
            chips={chips}
            onChipsChange={handleChipsChange}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'bingo' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'cluedo':
        return (
          <CluedoGame
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'cluedo' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'billiards':
        return (
          <BilliardsGame
            mode={billiardsMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'billiards' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'rummy':
        return (
          <RummyGame
            mode={rummyMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'rummy' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
      case 'humanidad':
        return (
          <HumanidadGame
            mode={humanidadMode}
            restartNonce={restartNonce}
            stats={stats}
            onStatsChange={setStats}
            onMetaChange={setGameMeta}
            initialRoomCode={activeGame === 'humanidad' ? pendingRoomCode : null}
            onInitialRoomConsumed={consumePendingRoom}
          />
        );
    }
  };

  const segmented = renderSegmentedBar();

  const handleDesktopRailClick = (tab: SidebarTab) => {
    soundService.tap();
    if (desktopDrawerOpen && sidebarTab === tab) {
      setDesktopDrawerOpen(false);
    } else {
      setSidebarTab(tab);
      setDesktopDrawerOpen(true);
    }
  };

  return (
    <div
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-50 h-[100dvh] w-[100dvw]'
          : 'h-[100dvh] w-full'
      } overflow-hidden bg-[var(--md-surface)] text-[var(--md-on-surface)] lg:flex`}
    >
      {/* Desktop M3 Navigation Rail */}
      <nav
        aria-label="Navegación principal"
        className={`${
          isFullscreen ? 'hidden' : 'hidden lg:flex'
        } lg:w-[88px] lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh bg-[var(--md-surface-container-low)] border-r border-[var(--md-outline-variant)]/40 flex-col items-center justify-between py-4 px-2 z-30`}
      >
        <div className="flex flex-col items-center gap-5 w-full">
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              setSelectorOpen(true);
            }}
            aria-label="Abrir catálogo de juegos"
            title="Juegos by XivIoT"
            className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] active:scale-[0.96] md-transition"
          >
            <BrandLogo className="h-11 w-11 rounded-2xl" />
          </button>

          <div className="flex flex-col items-center gap-2 w-full">
            {(
              [
                { id: 'games', label: 'Juegos', badge: 0, icon: IconGamepad },
                { id: 'gacha', label: 'Sobres', badge: readyFusionsCount, icon: IconCards },
                { id: 'daily', label: 'Retos', badge: readyChallengesCount, icon: IconCalendar },
                { id: 'records', label: 'Récords', badge: 0, icon: IconTrophy },
              ] as const
            ).map((item) => {
              const active = desktopDrawerOpen && sidebarTab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleDesktopRailClick(item.id)}
                  aria-pressed={active}
                  className="group w-full flex flex-col items-center gap-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] rounded-2xl"
                >
                  <div
                    className={`relative h-8 w-14 rounded-full flex items-center justify-center md-transition ${
                      active
                        ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                        : 'text-[var(--md-on-surface-variant)] group-hover:bg-[var(--md-surface-container-high)] group-hover:text-[var(--md-on-surface)]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    {item.badge > 0 && (
                      <span className="absolute -top-1 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] font-mono tabular-nums text-[10px] font-bold flex items-center justify-center leading-none">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-semibold leading-none whitespace-nowrap ${
                      active ? 'text-[var(--md-on-surface)]' : 'text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 w-full">
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            {theme === 'dark' ? <IconSun className="w-5 h-5" /> : <IconMoon className="w-5 h-5" />}
          </button>

          <a
            href={KOFI_DONATION_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => soundService.tap()}
            aria-label="Donación en Ko-fi"
            title="Apoyar en Ko-fi"
            className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            <IconKofiCup className="w-5 h-5" />
          </a>

          <a
            href="https://xiviot.com/"
            onClick={() => soundService.tap()}
            aria-label="Volver a la Suite XivIoT"
            title="Volver a XivIoT Suite"
            className="min-h-[36px] px-2.5 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-[11px] font-semibold inline-flex items-center justify-center whitespace-nowrap md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            Suite
          </a>
        </div>
      </nav>

      {/* Collapsible Desktop Drawer Panel */}
      {desktopDrawerOpen && !isFullscreen && (
        <aside
          aria-label="Panel lateral"
          className="hidden lg:flex lg:w-[348px] xl:w-[376px] lg:shrink-0 lg:h-full border-r border-[var(--md-outline-variant)]/40 bg-[var(--md-surface-container-lowest)] flex-col z-20"
        >
          <div className="px-4 h-14 border-b border-[var(--md-outline-variant)]/35 shrink-0 flex items-center justify-between gap-2 bg-[var(--md-surface-container-low)]">
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight text-[var(--md-on-surface)] truncate">
                {sidebarTab === 'games'
                  ? 'Juegos'
                  : sidebarTab === 'gacha'
                  ? 'Sobres y álbum'
                  : sidebarTab === 'daily'
                  ? 'Retos'
                  : 'Récords y copia'}
              </h2>
              <p className="text-[11px] text-[var(--md-on-surface-variant)] truncate tabular-nums">
                {GAME_CATALOG.length} juegos · Offline y online
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setDesktopDrawerOpen(false);
              }}
              aria-label="Contraer panel lateral"
              className="h-9 px-3 rounded-full text-xs font-semibold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              Ocultar
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto native-scroll md-scrollbar">
            <SidebarContent
              tab={sidebarTab}
              activeGame={activeGame}
              stats={stats}
              chips={chips}
              loyalty={loyalty}
              economyProfile={economyProfile}
              remainingBoosterSec={remainingBoosterSec}
              challenges={evaluatedChallenges}
              wordCount={dictionary?.totalCount ?? 0}
              preserveEnie={preserveEnie}
              onToggleEnie={handleToggleEnie}
              onSelectGame={selectGame}
              onOpenDailyWordle={handleOpenDailyWordle}
              onClaimChallenge={handleClaimChallenge}
              onClaimAllChallenges={handleClaimAllChallenges}
              onOpenChallengesModal={() => setChallengesOpen(true)}
              onOpenGachaHub={openGachaHub}
              onResetStats={handleResetStats}
            />
          </div>
        </aside>
      )}

      {/* Main Stage */}
      <main className="flex-1 relative h-full flex flex-col overflow-hidden min-w-0">
        {/* Top App Bar (compact glass bar on mobile, ultra-slim single row in short landscape, hidden in fullscreen) */}
        {!isFullscreen && (
          <header
            className={`shrink-0 z-20 w-full sticky top-0 bg-[var(--md-bar-glass)] backdrop-blur-md border-b border-[var(--md-outline-variant)]/30 ${
              isShortLandscape
                ? 'px-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] py-1'
                : 'px-3 sm:px-6 pt-header-safe pb-2 space-y-2'
            }`}
          >
            {isShortLandscape ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setSelectorOpen(true);
                  }}
                  className="h-8 px-2.5 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.98] shrink-0 max-w-[160px]"
                >
                  <GameIcon id={activeGame} className="w-3.5 h-3.5 shrink-0 text-[var(--md-tertiary)]" />
                  <span className="truncate">{currentCatalogGame.name}</span>
                  <IconChevronDown className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                </button>

                {segmented && (
                  <div className="flex-1 min-w-0 overflow-x-auto native-scroll flex items-center [&_button]:min-h-[28px] [&_button]:px-2.5 [&_button]:text-[11px] [&_div]:py-0.5">
                    {segmented}
                  </div>
                )}

                <div className="flex items-center gap-1 shrink-0 ml-auto">
                  <button
                    type="button"
                    onClick={() => openGachaHub('store')}
                    aria-label="Abrir sobres y álbum"
                    className="relative h-8 px-2 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 text-[11px] font-bold text-[var(--md-on-surface)]"
                  >
                    <span className="tabular-nums">{chips.toLocaleString('es-ES')}</span>
                    <IconCards className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                    {readyFusionsCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--md-success-container)] text-[var(--md-on-success-container)] text-[9px] font-bold flex items-center justify-center">
                        {readyFusionsCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMobileTabClick('games')}
                    aria-label="Abrir menú"
                    title="Menú de juegos, retos y récords"
                    className="relative h-8 w-8 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)]"
                  >
                    <IconGamepad className="w-4 h-4" />
                    {readyChallengesCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[9px] font-bold flex items-center justify-center">
                        {readyChallengesCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
                    className="h-8 w-8 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)]"
                  >
                    <IconVolume muted={muted} className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      setRulesOpen(true);
                    }}
                    aria-label="Reglas y ayuda"
                    className="h-8 w-8 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)]"
                  >
                    <IconHelp className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleFullscreen}
                    aria-label="Pantalla completa"
                    title="Pantalla completa"
                    className="h-8 w-8 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border border-[var(--md-primary)]/25 flex items-center justify-center"
                  >
                    <IconMaximize className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Mobile Top Brand + Back to Suite Row */}
                <div className="lg:hidden flex items-center justify-between gap-2 h-9">
                  <div className="flex items-center gap-2 min-w-0">
                    <BrandLogo className="h-8 w-8 rounded-xl" />
                    <span className="text-sm font-bold tracking-tight text-[var(--md-on-surface)] truncate">
                      Juegos by XivIoT
                    </span>
                  </div>
                  <BackToSuiteLink compact onClick={() => soundService.tap()} />
                </div>

                <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-1.5 sm:gap-2">
                  {/* Compact Primary Game Selector */}
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      setSelectorOpen(true);
                    }}
                    className="min-h-[40px] sm:min-h-[42px] px-3 sm:px-4 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.98] min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                  >
                    <GameIcon id={activeGame} className="w-4 h-4 shrink-0 text-[var(--md-tertiary)]" />
                    <span className="truncate">{currentCatalogGame.name}</span>
                    {!isOnline && (
                      <span className="text-[11px] font-normal text-[var(--md-on-surface-variant)] shrink-0">
                        · Offline
                      </span>
                    )}
                    <IconChevronDown className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" />
                  </button>

                  {/* Quick Action Controls */}
                  <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    {remainingBoosterSec > 0 && economyProfile.activeBooster && (
                      <button
                        type="button"
                        onClick={() => openGachaHub('backpack')}
                        title={`${economyProfile.activeBooster.name} activo (${formatDurationMMSS(remainingBoosterSec)})`}
                        className="hidden sm:flex min-h-[40px] px-3 rounded-full bg-[var(--md-warning-container)] text-[var(--md-on-warning-container)] items-center gap-1 tabular-nums text-xs font-bold hover:opacity-90 md-transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                      >
                        <IconBolt className="w-3.5 h-3.5" />
                        <span>x{economyProfile.activeBooster.multiplier}</span>
                        <span>·</span>
                        <span>{formatDurationMMSS(remainingBoosterSec)}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openGachaHub('store')}
                      aria-label="Abrir tienda de sobres y álbum"
                      title="Tienda de sobres, álbum y mochila"
                      className="relative min-h-[40px] px-2.5 sm:px-3 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1.5 text-xs font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                    >
                      <IconCards className="w-4 h-4 shrink-0 text-[var(--md-primary)]" />
                      <span className="hidden sm:inline">Sobres</span>
                      {readyFusionsCount > 0 && (
                        <span className="font-mono tabular-nums px-1.5 py-0.5 rounded-full bg-[var(--md-success-container)] text-[var(--md-on-success-container)] text-[10px] leading-none font-bold">
                          {readyFusionsCount}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setSidebarTab('records');
                        if (window.innerWidth < 1024) {
                          setSheetHeight('mid');
                        } else {
                          setDesktopDrawerOpen(true);
                        }
                      }}
                      title={`Cartera única: ${chips.toLocaleString('es-ES')} Xoin · Racha ${loyalty.streak}/10`}
                      className="min-h-[40px] px-2.5 sm:px-3 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center gap-1 text-xs font-bold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                    >
                      <span className="tabular-nums">{chips.toLocaleString('es-ES')}</span>
                      <span className="hidden sm:inline text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                        Xoin
                      </span>
                    </button>

                    {!isInstalled && (isInstallable || isIOS) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isInstallable) void install();
                          else if (isIOS) setIosGuideOpen(true);
                        }}
                        aria-label="Instalar aplicación PWA"
                        className="h-9 w-9 sm:h-11 sm:w-11 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                      >
                        <IconDownload className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleFullscreen}
                      aria-label="Pantalla completa"
                      title="Pantalla completa"
                      className="lg:hidden h-9 w-9 sm:h-11 sm:w-11 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border border-[var(--md-primary)]/25 flex items-center justify-center hover:opacity-90 md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                    >
                      <IconMaximize className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleMute}
                      aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
                      className="h-9 w-9 sm:h-11 sm:w-11 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                    >
                      <IconVolume muted={muted} className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleTheme}
                      aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                      className="lg:hidden h-9 w-9 sm:h-11 sm:w-11 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                    >
                      {theme === 'dark' ? <IconSun className="w-4 h-4 sm:w-5 sm:h-5" /> : <IconMoon className="w-4 h-4 sm:w-5 sm:h-5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setRulesOpen(true);
                      }}
                      aria-label="Reglas y ayuda"
                      className="h-9 w-9 sm:h-11 sm:w-11 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                    >
                      <IconHelp className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                  </div>
                </div>

                {remainingBoosterSec > 0 && economyProfile.activeBooster && (
                  <button
                    type="button"
                    onClick={() => openGachaHub('backpack')}
                    className="sm:hidden w-full min-h-[30px] px-3 rounded-full bg-[var(--md-warning-container)] text-[var(--md-on-warning-container)] flex items-center justify-between text-[11px] font-bold"
                  >
                    <span className="flex items-center gap-1.5">
                      <IconBolt className="w-3.5 h-3.5" />
                      {economyProfile.activeBooster.name} activo
                    </span>
                    <span className="tabular-nums">{formatDurationMMSS(remainingBoosterSec)}</span>
                  </button>
                )}

                {/* Row 2: Contextual Mode / Difficulty Selector */}
                {segmented && (
                  <div className="max-w-6xl w-full mx-auto flex justify-start sm:justify-center">
                    {segmented}
                  </div>
                )}
              </>
            )}
          </header>
        )}

        {/* Active Game Stage */}
        <section
          className={`flex-1 min-h-0 overflow-hidden transition-[padding] duration-150 ${
            isFullscreen
              ? 'pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]'
              : isMobileKeyboardOpen || isShortLandscape
              ? 'pb-1 lg:pb-3'
              : 'pb-[calc(114px+env(safe-area-inset-bottom,0px))] lg:pb-3'
          }`}
        >
          {renderGame()}
        </section>

        {/* Immersive Fullscreen Floating Exit/Utility Bar (Mobile + Desktop) */}
        {isFullscreen && (
          <div
            className="fixed z-40 flex items-center gap-1 p-1 rounded-full bg-[var(--md-surface-container-low)]/92 backdrop-blur-md border border-[var(--md-outline-variant)]/50 shadow-lg"
            style={{
              top: 'max(0.5rem, env(safe-area-inset-top, 0px))',
              right: 'max(0.5rem, env(safe-area-inset-right, 0px))',
            }}
          >
            <button
              type="button"
              onClick={tryLockLandscape}
              aria-label="Intentar girar a horizontal"
              title="Girar a horizontal"
              className="lg:hidden h-8 w-8 rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.95]"
            >
              <IconRotateDevice className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setRestartNonce((n) => n + 1);
              }}
              aria-label="Reiniciar partida"
              title="Reiniciar partida"
              className="h-8 w-8 rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.95]"
            >
              <IconRefresh className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="h-8 w-8 rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.95]"
            >
              <IconVolume muted={muted} className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setRulesOpen(true);
              }}
              aria-label="Reglas y ayuda"
              className="h-8 w-8 rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.95]"
            >
              <IconHelp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={exitFullscreen}
              aria-label="Salir de pantalla completa"
              title="Salir de pantalla completa"
              className="h-8 px-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] flex items-center gap-1 text-[11px] font-semibold md-transition hover:opacity-90 active:scale-[0.95]"
            >
              <IconMinimize className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        )}

        {/* Desktop Bottom-Right Secondary Floating Controls */}
        {!isFullscreen && (
          <div className="hidden lg:flex fixed bottom-5 right-5 z-20 gap-2">
            <button
              type="button"
              onClick={() => setRestartNonce((n) => n + 1)}
              aria-label="Reiniciar partida"
              title="Reiniciar partida"
              className="h-11 w-11 rounded-full bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/50 shadow-sm flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <IconRefresh className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              aria-label="Pantalla completa"
              title="Pantalla completa"
              className="h-11 w-11 rounded-full bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/50 shadow-sm flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <IconMaximize className="w-5 h-5" />
            </button>
          </div>
        )}
      </main>

      {/* Mobile Bottom Sheet */}
      <MobileBottomSheet
        height={sheetHeight}
        onChangeHeight={setSheetHeight}
        hidden={isFullscreen || isMobileKeyboardOpen || (isShortLandscape && sheetHeight === 'min')}
        title={
          sidebarTab === 'games'
            ? currentCatalogGame.name
            : sidebarTab === 'gacha'
            ? 'Sobres y álbum'
            : sidebarTab === 'daily'
            ? 'Retos'
            : 'Récords'
        }
        meta={gameMeta || currentCatalogGame.category}
      >
        <SidebarContent
          tab={sidebarTab}
          activeGame={activeGame}
          stats={stats}
          chips={chips}
          loyalty={loyalty}
          economyProfile={economyProfile}
          remainingBoosterSec={remainingBoosterSec}
          challenges={evaluatedChallenges}
          wordCount={dictionary?.totalCount ?? 0}
          preserveEnie={preserveEnie}
          onToggleEnie={handleToggleEnie}
          onSelectGame={selectGame}
          onOpenDailyWordle={handleOpenDailyWordle}
          onClaimChallenge={handleClaimChallenge}
          onClaimAllChallenges={handleClaimAllChallenges}
          onOpenChallengesModal={() => setChallengesOpen(true)}
          onOpenGachaHub={openGachaHub}
          onResetStats={handleResetStats}
        />
      </MobileBottomSheet>

      {/* Mobile M3 Bottom Navigation Bar (hidden on short landscape, fullscreen, and when keyboard is open) */}
      <footer
        aria-label="Pie de página móvil"
        aria-hidden={isFullscreen || isMobileKeyboardOpen || isShortLandscape}
        className={`lg:hidden fixed inset-x-0 bottom-0 z-40 pb-safe bg-[var(--md-bar-glass)] backdrop-blur-xl border-t border-[var(--md-outline-variant)]/40 md-transition h-[calc(64px+env(safe-area-inset-bottom,0px))] ${
          isFullscreen || isMobileKeyboardOpen || isShortLandscape
            ? 'translate-y-full opacity-0 pointer-events-none'
            : 'translate-y-0 opacity-100'
        }`}
      >
        <nav aria-label="Navegación principal móvil" className="grid grid-cols-5 h-full px-1">
          {(
            [
              { id: 'games', label: 'Juegos', badge: 0, icon: IconGamepad },
              { id: 'gacha', label: 'Sobres', badge: readyFusionsCount, icon: IconCards },
              { id: 'daily', label: 'Retos', badge: readyChallengesCount, icon: IconCalendar },
              { id: 'records', label: 'Récords', badge: 0, icon: IconTrophy },
            ] as const
          ).map((item) => {
            const active = sidebarTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleMobileTabClick(item.id)}
                className={`${isShortLandscape ? 'min-h-[38px] flex-row gap-1.5' : 'min-h-[44px] flex-col gap-0.5'} flex items-center justify-center md-transition px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] rounded-2xl`}
              >
                <div
                  className={`relative flex items-center justify-center rounded-full md-transition ${
                    isShortLandscape ? 'h-7 w-7' : 'h-7 w-12'
                  } ${
                    active
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  <Icon className={isShortLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
                  {item.badge > 0 && (
                    <span className="absolute -top-1 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] font-mono tabular-nums text-[9px] font-bold flex items-center justify-center leading-none">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10px] font-semibold leading-none truncate max-w-full ${
                    active ? 'text-[var(--md-on-surface)]' : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}

          <a
            href={KOFI_DONATION_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => soundService.tap()}
            aria-label="Donación en Ko-fi (se abre en una nueva pestaña)"
            className={`${isShortLandscape ? 'min-h-[38px] flex-row gap-1.5' : 'min-h-[44px] flex-col gap-0.5'} flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] md-transition active:scale-[0.97] px-0.5`}
          >
            <div className="h-7 w-12 flex items-center justify-center">
              <IconKofiCup className={isShortLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
            </div>
            <span className="text-[10px] font-semibold leading-none truncate max-w-full">Donación</span>
          </a>
        </nav>
      </footer>

      {/* Floating Xoin Event Toast */}
      {xoinToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed z-40 left-1/2 -translate-x-1/2 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] lg:bottom-6 pointer-events-none px-4 py-2 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border border-[var(--md-primary)]/25 shadow-md text-xs font-bold flex items-center gap-2 max-w-[92vw]"
        >
          <span className="tabular-nums shrink-0">
            {xoinToast.insufficient
              ? `Necesitas ${xoinToast.required ?? 10} Xoin`
              : xoinToast.delta > 0
              ? `+${xoinToast.delta} Xoin`
              : `${xoinToast.delta} Xoin`}
          </span>
          {xoinToast.reason && (
            <span className="font-medium opacity-85 truncate">· {xoinToast.reason}</span>
          )}
          {((xoinToast.cardBonusPct ?? 0) > 0 || (xoinToast.tempMultiplier ?? 1) > 1) && (
            <span className="tabular-nums text-[11px] font-bold text-[var(--md-success)] shrink-0">
              ({[
                (xoinToast.cardBonusPct ?? 0) > 0 ? `+${xoinToast.cardBonusPct}%` : null,
                (xoinToast.tempMultiplier ?? 1) > 1 ? `x${xoinToast.tempMultiplier}` : null,
              ]
                .filter(Boolean)
                .join(' · ')})
            </span>
          )}
        </div>
      )}

      {/* Daily Xoin Loyalty Gift Banner */}
      {dailyBanner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Regalo diario de Xoin"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[var(--md-scrim)] backdrop-blur-xs"
        >
          <div className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface)] p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-[var(--md-primary)]">
                  {dailyBanner.isMilestone10 ? 'Hito de 10 días seguidos' : 'Fidelidad diaria'}
                </div>
                <h2 className="text-lg font-bold text-[var(--md-on-surface)] mt-0.5 tabular-nums">
                  +{dailyBanner.reward.toLocaleString('es-ES')} Xoin de regalo
                </h2>
              </div>
              <span className="tabular-nums px-2.5 py-1 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] text-xs font-bold shrink-0">
                Día {dailyBanner.dayInCycle}/10
              </span>
            </div>

            <div className="grid grid-cols-10 gap-1.5">
              {Array.from({ length: 10 }, (_, i) => {
                const filled = i < dailyBanner.dayInCycle;
                return (
                  <div
                    key={i}
                    className={`h-2 rounded-full ${
                      filled
                        ? 'bg-[var(--md-primary)]'
                        : 'bg-[var(--md-surface-container-highest)]'
                    }`}
                  />
                );
              })}
            </div>

            <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
              {dailyBanner.isMilestone10
                ? 'Has completado 10 días consecutivos. Disfruta de tus 1.000 Xoin en cualquiera de los juegos.'
                : `Racha actual: ${dailyBanner.streak} ${dailyBanner.streak === 1 ? 'día' : 'días'}. Vuelve mañana por +50 Xoin más y consigue +1.000 Xoin al llegar a 10 días seguidos.`}
            </p>

            <div className="rounded-2xl bg-[var(--md-surface-container-low)] px-3.5 py-2.5 flex items-center justify-between text-xs border border-[var(--md-outline-variant)]/35">
              <span className="text-[var(--md-on-surface-variant)]">Tu cartera Xoin</span>
              <span className="tabular-nums font-bold text-[var(--md-on-surface)]">
                {dailyBanner.totalXoin.toLocaleString('es-ES')} Xoin
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundService.win();
                setDailyBanner(null);
              }}
              className="w-full min-h-[48px] rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-sm font-semibold hover:opacity-90 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              Recoger y jugar
            </button>
          </div>
        </div>
      )}

      {/* Floating Ko-fi Donation Notification */}
      <KofiDonationToast hidden={isFullscreen || isMobileKeyboardOpen || isShortLandscape} />

      {/* Horizontal orientation prompt for wide/multi-panel games */}
      <LandscapePromptBanner
        activeGame={activeGame}
        restartNonce={restartNonce}
        hidden={isFullscreen}
        onRequestFullscreenLandscape={() => enterFullscreen(true)}
      />

      {/* Modals */}
      <GameSelectorModal
        open={selectorOpen}
        activeGame={activeGame}
        onSelect={selectGame}
        onClose={() => setSelectorOpen(false)}
      />
      <RulesModal
        open={rulesOpen}
        game={currentCatalogGame}
        onClose={() => setRulesOpen(false)}
      />
      <ChallengesModal
        open={challengesOpen}
        activeGame={activeGame}
        challenges={evaluatedChallenges}
        onClaim={handleClaimChallenge}
        onClaimAll={handleClaimAllChallenges}
        onSelectGame={selectGame}
        onClose={() => setChallengesOpen(false)}
      />
      <GachaHubModal
        open={gachaOpen}
        tab={gachaTab}
        onTabChange={setGachaTab}
        profile={economyProfile}
        isOnline={isOnline}
        activeGame={activeGame}
        remainingBoosterSec={remainingBoosterSec}
        onSelectGame={selectGame}
        onClose={() => setGachaOpen(false)}
      />
      <IOSInstallModal open={iosGuideOpen} onClose={() => setIosGuideOpen(false)} />
    </div>
  );
}
