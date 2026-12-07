import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { SpanishSuitSvg } from '../../components/SpanishCardView';
import { IconRefresh } from '../../components/Icons';

export type BriscaMode = 'normal' | 'hard' | 'online';
export type SpanishSuit = 'oros' | 'copas' | 'espadas' | 'bastos';

interface BriscaCard {
  id: string;
  suit: SpanishSuit;
  rank: number; // 1,2,3,4,5,6,7,10,11,12
}

interface BriscaGameProps {
  mode: BriscaMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const SUITS: SpanishSuit[] = ['oros', 'copas', 'espadas', 'bastos'];
const RANKS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const STRENGTH_ORDER = [2, 4, 5, 6, 7, 10, 11, 12, 3, 1];

const SUIT_LABELS: Record<SpanishSuit, string> = {
  oros: 'Oros',
  copas: 'Copas',
  espadas: 'Espadas',
  bastos: 'Bastos',
};

function getCardPoints(rank: number): number {
  switch (rank) {
    case 1:
      return 11;
    case 3:
      return 10;
    case 12:
      return 4;
    case 11:
      return 3;
    case 10:
      return 2;
    default:
      return 0;
  }
}

function getCardStrength(rank: number): number {
  return STRENGTH_ORDER.indexOf(rank);
}

function getRankShort(rank: number): string {
  return String(rank);
}

function getRankTitle(rank: number): string {
  if (rank === 1) return 'As';
  if (rank === 3) return 'Tres';
  if (rank === 10) return 'Sota';
  if (rank === 11) return 'Caballo';
  if (rank === 12) return 'Rey';
  return String(rank);
}

function getEligibleSwapRank(
  hand: BriscaCard[],
  trumpCard: BriscaCard | null,
  trumpSuit: SpanishSuit,
  trumpTaken: boolean
): 7 | 2 | null {
  if (trumpTaken || !trumpCard) return null;
  if (
    getCardPoints(trumpCard.rank) > 0 &&
    hand.some((c) => c.suit === trumpSuit && c.rank === 7)
  ) {
    return 7;
  }
  if (
    trumpCard.rank >= 4 &&
    trumpCard.rank <= 7 &&
    hand.some((c) => c.suit === trumpSuit && c.rank === 2)
  ) {
    return 2;
  }
  return null;
}

function createSpanishDeck(): BriscaCard[] {
  const deck: BriscaCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function resolveTrickWinner(
  lead: BriscaCard,
  follow: BriscaCard,
  trumpSuit: SpanishSuit
): 'lead' | 'follow' {
  if (lead.suit === follow.suit) {
    return getCardStrength(follow.rank) > getCardStrength(lead.rank) ? 'follow' : 'lead';
  }
  if (follow.suit === trumpSuit) {
    return 'follow';
  }
  return 'lead';
}

function chooseAICard(
  aiHand: BriscaCard[],
  playerCardOnTable: BriscaCard | null,
  trumpSuit: SpanishSuit,
  difficulty: 'normal' | 'hard',
  deckRemaining: number
): BriscaCard {
  const sortedSafe = [...aiHand].sort((a, b) => {
    const aTrump = a.suit === trumpSuit ? 1 : 0;
    const bTrump = b.suit === trumpSuit ? 1 : 0;
    if (aTrump !== bTrump) return aTrump - bTrump;
    const aPts = getCardPoints(a.rank);
    const bPts = getCardPoints(b.rank);
    if (aPts !== bPts) return aPts - bPts;
    return getCardStrength(a.rank) - getCardStrength(b.rank);
  });

  if (!playerCardOnTable) {
    if (difficulty === 'hard' && deckRemaining === 0 && aiHand.length <= 2) {
      const trumps = aiHand.filter((c) => c.suit === trumpSuit);
      if (trumps.length > 0) {
        return trumps.sort((a, b) => getCardStrength(b.rank) - getCardStrength(a.rank))[0];
      }
    }
    return sortedSafe[0];
  }

  const leadPts = getCardPoints(playerCardOnTable.rank);
  const winningCards = aiHand.filter(
    (c) => resolveTrickWinner(playerCardOnTable, c, trumpSuit) === 'follow'
  );

  if (winningCards.length > 0) {
    const sameSuitWins = winningCards
      .filter((c) => c.suit === playerCardOnTable.suit)
      .sort((a, b) => getCardStrength(a.rank) - getCardStrength(b.rank));

    const trumpWins = winningCards
      .filter((c) => c.suit === trumpSuit && c.suit !== playerCardOnTable.suit)
      .sort((a, b) => getCardStrength(a.rank) - getCardStrength(b.rank));

    if (leadPts >= 10) {
      if (sameSuitWins.length > 0) return sameSuitWins[sameSuitWins.length - 1];
      if (trumpWins.length > 0) return trumpWins[0];
    }

    if (leadPts >= 2) {
      if (sameSuitWins.length > 0) return sameSuitWins[0];
      if (difficulty === 'hard' && trumpWins.length > 0) {
        const cheapTrump = trumpWins.find((c) => getCardPoints(c.rank) <= 4);
        if (cheapTrump && (leadPts >= 4 || deckRemaining <= 4)) {
          return cheapTrump;
        }
      }
    }

    if (difficulty === 'hard' && leadPts === 0 && sameSuitWins.length > 0) {
      const safeWin = sameSuitWins.find((c) => getCardPoints(c.rank) <= 4);
      if (safeWin) return safeWin;
    }
  }

  return sortedSafe[0];
}

function renderCardBack(className = 'w-11 h-16 sm:w-14 sm:h-20') {
  return (
    <div
      className={`${className} rounded-xl bg-neutral-900 dark:bg-neutral-200 border-2 border-neutral-950 dark:border-white flex items-center justify-center shadow-sm`}
    >
      <div className="w-[74%] h-[78%] rounded-lg border border-dashed border-neutral-500/70 dark:border-neutral-600/70" />
    </div>
  );
}

export const BriscaGame: React.FC<BriscaGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  // ---------------- SOLO / AI STATE ----------------
  const [deck, setDeck] = useState<BriscaCard[]>([]);
  const [trumpCard, setTrumpCard] = useState<BriscaCard | null>(null);
  const [trumpSuit, setTrumpSuit] = useState<SpanishSuit>('oros');
  const [trumpTaken, setTrumpTaken] = useState(false);

  const [playerHand, setPlayerHand] = useState<BriscaCard[]>([]);
  const [aiHand, setAiHand] = useState<BriscaCard[]>([]);

  const [playerPlayed, setPlayerPlayed] = useState<BriscaCard | null>(null);
  const [aiPlayed, setAiPlayed] = useState<BriscaCard | null>(null);
  const [trickLeader, setTrickLeader] = useState<'player' | 'ai'>('player');
  const [turn, setTurn] = useState<'player' | 'ai' | 'resolving' | 'finished'>('player');
  const [sweepTarget, setSweepTarget] = useState<'player' | 'ai' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('Tu turno');

  const [playerPoints, setPlayerPoints] = useState(0);
  const [aiPoints, setAiPoints] = useState(0);
  const [playerTricks, setPlayerTricks] = useState(0);
  const [aiTricks, setAiTricks] = useState(0);

  const [isShuffling, setIsShuffling] = useState(false);
  const [isDealing, setIsDealing] = useState(false);
  const [trumpFlipAnim, setTrumpFlipAnim] = useState(false);
  const [forfeited, setForfeited] = useState(false);
  const [roundNonce, setRoundNonce] = useState(0);

  const timersRef = useRef<number[]>([]);
  const onlineRecordedPhaseRef = useRef<string>('');

  // ---------------- ONLINE STATE ----------------
  const online = useOnlineRoom({
    gameId: 'brisca',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const onlineState =
    mode === 'online' &&
    online.room &&
    online.room.snapshot.gameId === 'brisca'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'online') {
      if (onlineState && onlineState.phase !== 'waiting') {
        onMetaChange(`Tú ${onlineState.myPoints} – ${onlineState.opponentPoints} Rival`);
      } else {
        onMetaChange('Brisca Online (2J)');
      }
    } else {
      onMetaChange(`Tú ${playerPoints} – ${aiPoints} IA`);
    }
  }, [mode, onlineState, playerPoints, aiPoints, onMetaChange]);

  // Leave room if switching back to offline AI modes
  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  // Track online Brisca finish stats & sound
  useEffect(() => {
    if (!onlineState) {
      onlineRecordedPhaseRef.current = '';
      return;
    }
    const key = `${online.room?.roomCode}-${onlineState.phase}-${onlineState.myPoints}-${onlineState.opponentPoints}`;
    if (onlineState.phase === 'finished' && onlineRecordedPhaseRef.current !== key) {
      onlineRecordedPhaseRef.current = key;
      if (onlineState.winner === 'me') {
        soundService.win();
        storageService.addXoin(20, 'Victoria Brisca Online');
      } else if (onlineState.winner === 'opponent') {
        soundService.error();
      } else {
        soundService.step();
        storageService.addXoin(5, 'Empate Brisca Online');
      }

      const updated = storageService.updateStats((prev) => ({
        ...prev,
        brisca: {
          played: prev.brisca.played + 1,
          won: prev.brisca.won + (onlineState.winner === 'me' ? 1 : 0),
          bestScore: Math.max(prev.brisca.bestScore, onlineState.myPoints),
        },
      }));
      onStatsChange(updated);
    } else if (onlineState.phase === 'playing') {
      onlineRecordedPhaseRef.current = '';
    }
  }, [onlineState, online.room?.roomCode, onStatsChange]);

  const startNewGame = useCallback(() => {
    if (mode === 'online') return;
    clearTimers();
    const shuffled = createSpanishDeck();
    const pInit = shuffled.slice(0, 3);
    const aInit = shuffled.slice(3, 6);
    const tCard = shuffled[6];
    const restStack = shuffled.slice(7);

    setPlayerPlayed(null);
    setAiPlayed(null);
    setSweepTarget(null);
    setPlayerPoints(0);
    setAiPoints(0);
    setPlayerTricks(0);
    setAiTricks(0);
    setTrumpTaken(false);
    setTrumpFlipAnim(false);
    setTrickLeader('player');
    setForfeited(false);
    setRoundNonce((n) => n + 1);

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setIsShuffling(false);
      setIsDealing(false);
      setDeck(restStack);
      setTrumpCard(tCard);
      setTrumpSuit(tCard.suit);
      setPlayerHand(pInit);
      setAiHand(aInit);
      setTurn('player');
      setStatusMsg(`Triunfo: ${SUIT_LABELS[tCard.suit]} · Tu turno`);
      return;
    }

    setIsShuffling(true);
    setIsDealing(false);
    setDeck([]);
    setTrumpCard(null);
    setPlayerHand([]);
    setAiHand([]);
    setTurn('resolving');
    setStatusMsg('Barajando baraja española...');
    soundService.step();

    scheduleTimer(() => {
      setIsShuffling(false);
      setIsDealing(true);
      setDeck(restStack);
      setTrumpCard(tCard);
      setTrumpSuit(tCard.suit);
      setPlayerHand(pInit);
      setAiHand(aInit);
      soundService.tap();

      scheduleTimer(() => {
        setIsDealing(false);
        setTurn('player');
        setStatusMsg(`Triunfo: ${SUIT_LABELS[tCard.suit]} · Tu turno`);
      }, 380);
    }, 460);
  }, [clearTimers, scheduleTimer, mode]);

  useEffect(() => {
    if (mode !== 'online') {
      startNewGame();
    }
  }, [restartNonce, mode, startNewGame]);

  const remainingStackCount = deck.length + (!trumpTaken && trumpCard ? 1 : 0);

  const soloSwapRank = useMemo(() => {
    if (turn !== 'player' || isShuffling || isDealing) return null;
    return getEligibleSwapRank(playerHand, trumpCard, trumpSuit, trumpTaken);
  }, [turn, isShuffling, isDealing, playerHand, trumpCard, trumpSuit, trumpTaken]);

  const handleSoloSwap = () => {
    if (!soloSwapRank || !trumpCard) return;
    soundService.step();
    const swapCard = playerHand.find(
      (c) => c.suit === trumpSuit && c.rank === soloSwapRank
    );
    if (!swapCard) return;

    setPlayerHand((prev) =>
      prev.map((c) => (c.id === swapCard.id ? trumpCard : c))
    );
    setTrumpCard(swapCard);
    setTrumpFlipAnim(true);
    setStatusMsg(
      `Cambiaste el ${soloSwapRank} por el ${getRankTitle(trumpCard.rank)} de ${SUIT_LABELS[trumpSuit]}`
    );
    scheduleTimer(() => setTrumpFlipAnim(false), 300);
  };

  const resolveCurrentTrick = useCallback(
    (
      pCard: BriscaCard,
      aCard: BriscaCard,
      leader: 'player' | 'ai',
      nextPlayerHand: BriscaCard[],
      nextAiHand: BriscaCard[],
      currentDeck: BriscaCard[],
      currentTrumpCard: BriscaCard | null,
      isTrumpTaken: boolean,
      currentPScore: number,
      currentAScore: number
    ) => {
      const difficulty: 'normal' | 'hard' = mode === 'hard' ? 'hard' : 'normal';
      setTurn('resolving');
      const leadCard = leader === 'player' ? pCard : aCard;
      const followCard = leader === 'player' ? aCard : pCard;
      const outcome = resolveTrickWinner(leadCard, followCard, trumpSuit);
      const winner: 'player' | 'ai' =
        (leader === 'player' && outcome === 'lead') ||
        (leader === 'ai' && outcome === 'follow')
          ? 'player'
          : 'ai';

      const pts = getCardPoints(pCard.rank) + getCardPoints(aCard.rank);
      const newPScore = currentPScore + (winner === 'player' ? pts : 0);
      const newAScore = currentAScore + (winner === 'ai' ? pts : 0);

      setStatusMsg(
        winner === 'player'
          ? pts > 0
            ? `¡Baza para ti! (+${pts} pts)`
            : 'Baza para ti'
          : pts > 0
          ? `Baza para la IA (+${pts} pts)`
          : 'Baza para la IA'
      );

      if (winner === 'player') soundService.step();
      else soundService.tap();

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const pauseMs = reduced ? 120 : 760;
      const sweepMs = reduced ? 0 : 270;

      scheduleTimer(() => {
        setSweepTarget(winner);

        scheduleTimer(() => {
          setSweepTarget(null);
          setPlayerPlayed(null);
          setAiPlayed(null);
          setPlayerPoints(newPScore);
          setAiPoints(newAScore);
          if (winner === 'player') setPlayerTricks((t) => t + 1);
          else setAiTricks((t) => t + 1);

          const workingDeck = [...currentDeck];
          let nextTrumpTaken = isTrumpTaken;
          const drawOne = (): BriscaCard | null => {
            if (workingDeck.length > 0) return workingDeck.shift()!;
            if (!nextTrumpTaken && currentTrumpCard) {
              nextTrumpTaken = true;
              return currentTrumpCard;
            }
            return null;
          };

          const winnerDraw = drawOne();
          const loserDraw = drawOne();

          const updatedPHand = [...nextPlayerHand];
          const updatedAHand = [...nextAiHand];

          if (winner === 'player') {
            if (winnerDraw) updatedPHand.push(winnerDraw);
            if (loserDraw) updatedAHand.push(loserDraw);
          } else {
            if (winnerDraw) updatedAHand.push(winnerDraw);
            if (loserDraw) updatedPHand.push(loserDraw);
          }

          setDeck(workingDeck);
          setTrumpTaken(nextTrumpTaken);
          setPlayerHand(updatedPHand);
          setAiHand(updatedAHand);

          if (updatedPHand.length === 0 && updatedAHand.length === 0) {
            setTurn('finished');
            if (newPScore > newAScore) {
              soundService.win();
              storageService.addXoin(20, 'Victoria en Brisca');
              setStatusMsg(`¡Victoria! ${newPScore} a ${newAScore}`);
            } else if (newPScore < newAScore) {
              soundService.error();
              setStatusMsg(`Derrota · ${newPScore} a ${newAScore}`);
            } else {
              soundService.step();
              storageService.addXoin(5, 'Empate en Brisca');
              setStatusMsg('Empate a 60 puntos');
            }

            const updated = storageService.updateStats((prev) => ({
              ...prev,
              brisca: {
                played: prev.brisca.played + 1,
                won: prev.brisca.won + (newPScore > newAScore ? 1 : 0),
                bestScore: Math.max(prev.brisca.bestScore, newPScore),
              },
            }));
            onStatsChange(updated);
            return;
          }

          setTrickLeader(winner);

          if (winner === 'player') {
            setTurn('player');
            setStatusMsg('Tu turno');
          } else {
            setTurn('ai');
            setStatusMsg('IA pensando...');

            scheduleTimer(() => {
              let aiCardsNow = updatedAHand;
              let tableTrumpNow = currentTrumpCard;
              if (difficulty === 'hard' && !nextTrumpTaken && tableTrumpNow) {
                const aiSwap = getEligibleSwapRank(aiCardsNow, tableTrumpNow, trumpSuit, nextTrumpTaken);
                if (aiSwap) {
                  const sIdx = aiCardsNow.findIndex(
                    (c) => c.suit === trumpSuit && c.rank === aiSwap
                  );
                  if (sIdx >= 0) {
                    const swapped = tableTrumpNow;
                    tableTrumpNow = aiCardsNow[sIdx];
                    aiCardsNow = aiCardsNow.map((c, idx) => (idx === sIdx ? swapped : c));
                    setAiHand(aiCardsNow);
                    setTrumpCard(tableTrumpNow);
                  }
                }
              }

              const chosen = chooseAICard(
                aiCardsNow,
                null,
                trumpSuit,
                difficulty,
                workingDeck.length + (!nextTrumpTaken && tableTrumpNow ? 1 : 0)
              );
              soundService.tap();
              setAiHand(aiCardsNow.filter((c) => c.id !== chosen.id));
              setAiPlayed(chosen);
              setTurn('player');
              setStatusMsg('Responde a la carta de la IA');
            }, reduced ? 120 : 520);
          }
        }, sweepMs);
      }, pauseMs);
    },
    [trumpSuit, scheduleTimer, onStatsChange, mode]
  );

  const handleSoloPlayCard = (card: BriscaCard) => {
    if (turn !== 'player' || isShuffling || isDealing || playerPlayed) return;
    const difficulty: 'normal' | 'hard' = mode === 'hard' ? 'hard' : 'normal';

    soundService.tap();
    const nextPlayerHand = playerHand.filter((c) => c.id !== card.id);
    setPlayerHand(nextPlayerHand);
    setPlayerPlayed(card);

    if (trickLeader === 'ai' && aiPlayed) {
      resolveCurrentTrick(
        card,
        aiPlayed,
        'ai',
        nextPlayerHand,
        aiHand,
        deck,
        trumpCard,
        trumpTaken,
        playerPoints,
        aiPoints
      );
      return;
    }

    setTurn('ai');
    setStatusMsg('IA pensando...');

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    scheduleTimer(() => {
      const chosen = chooseAICard(
        aiHand,
        card,
        trumpSuit,
        difficulty,
        remainingStackCount
      );
      const nextAiHand = aiHand.filter((c) => c.id !== chosen.id);
      soundService.tap();
      setAiHand(nextAiHand);
      setAiPlayed(chosen);

      resolveCurrentTrick(
        card,
        chosen,
        'player',
        nextPlayerHand,
        nextAiHand,
        deck,
        trumpCard,
        trumpTaken,
        playerPoints,
        aiPoints
      );
    }, reduced ? 120 : 520);
  };

  const soloTurnTimer = useTurnTimer({
    enabled: mode !== 'online' && !isShuffling && !isDealing && turn !== 'finished',
    isTurnActive: turn === 'player' && !isShuffling && !isDealing && !playerPlayed,
    turnKey: `${turn}-${playerHand.length}-${aiHand.length}-${deck.length}-${playerPlayed?.id ?? 'n'}-${aiPlayed?.id ?? 'n'}`,
    durationSec: 30,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (turn !== 'player' || playerPlayed || playerHand.length === 0) return;
      const lowestCard = [...playerHand].sort((a, b) => {
        const aPts = getCardPoints(a.rank);
        const bPts = getCardPoints(b.rank);
        if (aPts !== bPts) return aPts - bPts;
        return getCardStrength(a.rank) - getCardStrength(b.rank);
      })[0];
      handleSoloPlayCard(lowestCard);
    },
    onForfeit: () => {
      clearTimers();
      soundService.error();
      setForfeited(true);
      setTurn('finished');
      setStatusMsg('2 turnos sin jugar · Gana la banca (IA)');
      const updated = storageService.updateStats((prev) => ({
        ...prev,
        brisca: {
          played: prev.brisca.played + 1,
          won: prev.brisca.won,
          bestScore: Math.max(prev.brisca.bestScore, playerPoints),
        },
      }));
      onStatsChange(updated);
    },
  });

  const renderSpanishCard = (
    card: BriscaCard,
    activeTrumpSuit: SpanishSuit,
    options: {
      interactive?: boolean;
      compact?: boolean;
      animClass?: string;
      onClick?: () => void;
    } = {}
  ) => {
    const { interactive = false, compact = false, animClass = '', onClick } = options;
    const pts = getCardPoints(card.rank);
    const isTrump = card.suit === activeTrumpSuit;

    const sizeClass = compact
      ? 'w-[50px] h-[72px] min-[375px]:w-[54px] min-[375px]:h-[78px] sm:w-[68px] sm:h-[98px]'
      : 'w-[70px] h-[102px] min-[375px]:w-[80px] min-[375px]:h-[116px] sm:w-[96px] sm:h-[138px]';

    const inner = (
      <div
        className={`${sizeClass} rounded-xl bg-white dark:bg-[#1c1c1c] border select-none flex flex-col justify-between p-1.5 sm:p-2 shadow-sm transition-transform ${
          isTrump
            ? 'border-amber-500/80 ring-1 ring-amber-400/50'
            : 'border-neutral-300 dark:border-neutral-700'
        } ${
          interactive
            ? 'hover:-translate-y-1.5 active:scale-[0.96] cursor-pointer'
            : ''
        } ${animClass}`}
      >
        <div className="flex items-start justify-between leading-none">
          <div className="flex flex-col items-start">
            <span className="font-mono-tabular text-sm sm:text-base font-extrabold text-neutral-950 dark:text-white leading-none">
              {getRankShort(card.rank)}
            </span>
            {!compact && pts > 0 && (
              <span className="font-mono-tabular text-[9px] font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                +{pts}
              </span>
            )}
          </div>
          <SpanishSuitSvg
            suit={card.suit}
            className={compact ? 'w-3.5 h-3.5 sm:w-4 sm:h-4' : 'w-4 h-4 sm:w-5 sm:h-5'}
          />
        </div>

        <div className="flex-1 flex items-center justify-center">
          <SpanishSuitSvg
            suit={card.suit}
            className={compact ? 'w-6 h-6 sm:w-8 sm:h-8' : 'w-8 h-8 sm:w-11 sm:h-11'}
          />
        </div>

        <div className="flex items-end justify-between leading-none">
          <span className="text-[9px] sm:text-[10px] font-semibold text-neutral-500 dark:text-neutral-400 truncate">
            {compact ? SUIT_LABELS[card.suit].slice(0, 3) : getRankTitle(card.rank)}
          </span>
          <span className="font-mono-tabular text-xs font-extrabold text-neutral-950 dark:text-white rotate-180">
            {getRankShort(card.rank)}
          </span>
        </div>
      </div>
    );

    if (!onClick) return inner;

    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${getRankTitle(card.rank)} de ${SUIT_LABELS[card.suit]}`}
        className="text-left focus:outline-none"
      >
        {inner}
      </button>
    );
  };

  // ---------------- RENDER ONLINE LOBBY OR MATCH ----------------
  if (mode === 'online') {
    if (!online.room || online.room.playerCount < 2 || !onlineState || onlineState.phase === 'waiting') {
      return (
        <OnlineRoomLobby
          gameId="brisca"
          gameName="Brisca"
          subtitle="Duelo 1 vs 1 con baraja española · Sin registro"
          connState={online.connState}
          room={online.room}
          errorMsg={online.errorMsg}
          onCreateRoom={online.createRoom}
          onJoinRoom={online.joinRoom}
          onLeaveRoom={online.leaveRoom}
        />
      );
    }

    const totalRemaining =
      onlineState.deckCount + (!onlineState.trumpTaken && onlineState.trumpCard ? 1 : 0);

    return (
      <div className="w-full h-full max-w-2xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2.5 sm:px-6 gap-1.5 sm:gap-2 overflow-y-auto native-scroll">
        <OnlineRoomBar
          gameId="brisca"
          gameName="Brisca"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        {/* Scoreboard HUD */}
        <div className="shrink-0 grid grid-cols-3 items-center py-1.5 px-2.5 rounded-2xl bg-white/80 dark:bg-[#171717]/80 border border-neutral-200 dark:border-neutral-800">
          <div>
            <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
              Tú ({onlineState.myTricks} bazas)
            </div>
            <div className="font-mono-tabular text-base sm:text-xl font-bold text-neutral-950 dark:text-white leading-tight">
              {onlineState.myPoints} pts
            </div>
          </div>

          <div className="text-center">
            <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
              Triunfo
            </div>
            <div className="inline-flex items-center justify-center gap-1 mt-0.5">
              <SpanishSuitSvg suit={onlineState.trumpSuit} className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-xs sm:text-sm font-bold text-neutral-950 dark:text-white">
                {SUIT_LABELS[onlineState.trumpSuit]}
              </span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
              Rival ({onlineState.opponentTricks} bazas)
            </div>
            <div className="font-mono-tabular text-base sm:text-xl font-bold text-neutral-950 dark:text-white leading-tight">
              {onlineState.opponentPoints} pts
            </div>
          </div>
        </div>

        {/* Opponent Row */}
        <div className="shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: onlineState.opponentCount }).map((_, idx) => (
              <div key={idx}>{renderCardBack('w-9 h-12 sm:w-12 sm:h-[68px]')}</div>
            ))}
          </div>

          <div className="text-right min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">
              {onlineState.isMyTurn ? 'Tu turno' : onlineState.statusText}
            </div>
            <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-tabular">
              Mazo: {totalRemaining} cartas
            </div>
          </div>
        </div>

        {/* Center Table: Side-by-side Deck + Visible Muestra & Trick Arena */}
        <div className="relative flex-1 min-h-0 flex items-center justify-between gap-2 sm:gap-5 px-0.5 sm:px-3">
          {/* Left: Stock Deck + Fully Visible Muestra Side by Side */}
          <div className="shrink-0 flex flex-col items-center gap-1.5">
            <div className="flex items-end gap-1.5 sm:gap-2">
              {onlineState.deckCount > 0 && (
                <div className="flex flex-col items-center gap-0.5">
                  <div className="relative">
                    {renderCardBack('w-[50px] h-[74px] sm:w-[64px] sm:h-[94px]')}
                    <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-white/95 dark:bg-neutral-900/95 font-mono-tabular text-[10px] font-bold text-neutral-900 dark:text-white">
                      {onlineState.deckCount}
                    </span>
                  </div>
                  <span className="text-[9px] font-medium text-neutral-400">Mazo</span>
                </div>
              )}

              {!onlineState.trumpTaken && onlineState.trumpCard && (
                <div className="flex flex-col items-center gap-0.5">
                  {renderSpanishCard(onlineState.trumpCard, onlineState.trumpSuit, {
                    compact: true,
                  })}
                  <span className="text-[9px] font-semibold text-amber-700 dark:text-amber-300">
                    Muestra
                  </span>
                </div>
              )}

              {totalRemaining === 0 && (
                <div className="w-[54px] h-[78px] sm:w-[68px] sm:h-[98px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-[10px] font-semibold text-neutral-400 text-center px-1">
                  Sin mazo
                </div>
              )}
            </div>

            {onlineState.canSwapRank && (
              <button
                type="button"
                onClick={() => {
                  soundService.step();
                  online.sendAction({ type: 'brisca:swap' });
                }}
                className="min-h-[34px] px-2.5 rounded-xl bg-amber-400 text-neutral-950 border border-neutral-950 text-[11px] font-extrabold shadow-sm active:scale-[0.96] transition-transform animate-tile-pop"
              >
                Cambiar {onlineState.canSwapRank}
              </button>
            )}
          </div>

          {/* Right: Center Trick Arena */}
          <div
            className={`flex-1 min-w-0 flex items-center justify-center gap-2 sm:gap-5 ${
              onlineState.sweepWinner === 'me'
                ? 'animate-sweep-player'
                : onlineState.sweepWinner === 'opponent'
                ? 'animate-sweep-ai'
                : ''
            }`}
          >
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                Rival
              </span>
              {onlineState.opponentPlayed ? (
                renderSpanishCard(onlineState.opponentPlayed, onlineState.trumpSuit, {
                  animClass: 'animate-card-deal',
                })
              ) : (
                <div className="w-[70px] h-[102px] min-[375px]:w-[80px] min-[375px]:h-[116px] sm:w-[96px] sm:h-[138px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700/80" />
              )}
            </div>

            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                Tú
              </span>
              {onlineState.myPlayed ? (
                renderSpanishCard(onlineState.myPlayed, onlineState.trumpSuit, {
                  animClass: 'animate-card-deal',
                })
              ) : (
                <div className="w-[70px] h-[102px] min-[375px]:w-[80px] min-[375px]:h-[116px] sm:w-[96px] sm:h-[138px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700/80" />
              )}
            </div>
          </div>

          {onlineState.phase === 'finished' && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-neutral-100/85 dark:bg-[#0f0f0f]/85 backdrop-blur-sm p-3">
              <div className="w-full max-w-xs rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-5 text-center shadow-xl space-y-3 animate-tile-pop">
                <div className="text-lg font-bold text-neutral-950 dark:text-white">
                  {onlineState.winner === 'me'
                    ? '¡Has ganado la Brisca!'
                    : onlineState.winner === 'opponent'
                    ? 'Gana tu rival'
                    : '¡Empate exacto!'}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-neutral-100 dark:bg-neutral-800/80 p-2.5">
                    <div className="text-neutral-500 dark:text-neutral-400">Tus puntos</div>
                    <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
                      {onlineState.myPoints}
                    </div>
                  </div>
                  <div className="rounded-xl bg-neutral-100 dark:bg-neutral-800/80 p-2.5">
                    <div className="text-neutral-500 dark:text-neutral-400">Rival</div>
                    <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
                      {onlineState.opponentPoints}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={onlineState.myRematchVoted}
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'room:rematch' });
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <IconRefresh className="w-4 h-4" />
                  {onlineState.myRematchVoted
                    ? `Esperando rival (${onlineState.rematchVotes}/2)`
                    : `Jugar otra (${onlineState.rematchVotes}/2)`}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Player Hand Row */}
        <div className="shrink-0 flex items-center justify-center gap-2 sm:gap-4 pb-0.5">
          {onlineState.myHand.map((card) => (
            <div key={card.id}>
              {renderSpanishCard(card, onlineState.trumpSuit, {
                interactive: onlineState.isMyTurn,
                onClick: () => {
                  if (!onlineState.isMyTurn) return;
                  soundService.tap();
                  online.sendAction({ type: 'brisca:play', cardId: card.id });
                },
              })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- RENDER SOLO AI MODE ----------------
  return (
    <div className="w-full h-full max-w-2xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2.5 sm:px-6 gap-1.5 sm:gap-2.5 overflow-y-auto native-scroll">
      {/* Top Scoreboard HUD */}
      <div className="shrink-0 grid grid-cols-3 items-center py-1.5 px-2.5 rounded-2xl bg-white/80 dark:bg-[#171717]/80 border border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
            Tú ({playerTricks} bazas)
          </div>
          <div className="font-mono-tabular text-base sm:text-xl font-bold text-neutral-950 dark:text-white leading-tight">
            {playerPoints} pts
          </div>
        </div>

        <div className="text-center">
          <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
            Triunfo
          </div>
          <div className="inline-flex items-center justify-center gap-1 mt-0.5">
            <SpanishSuitSvg suit={trumpSuit} className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-xs sm:text-sm font-bold text-neutral-950 dark:text-white">
              {SUIT_LABELS[trumpSuit]}
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
            IA ({aiTricks} bazas)
          </div>
          <div className="font-mono-tabular text-base sm:text-xl font-bold text-neutral-950 dark:text-white leading-tight">
            {aiPoints} pts
          </div>
        </div>
      </div>

      <TurnTimerBar timer={soloTurnTimer} label="Tu turno" compact />

      {/* Opponent Row */}
      <div className="shrink-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {aiHand.map((c, idx) => (
            <div
              key={c.id}
              style={isDealing ? { animationDelay: `${idx * 65}ms` } : undefined}
              className={isDealing ? 'animate-card-deal' : ''}
            >
              {renderCardBack('w-10 h-14 sm:w-12 sm:h-[68px]')}
            </div>
          ))}
        </div>

        <div className="text-right">
          <div className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {statusMsg}
          </div>
          <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-tabular">
            Mazo: {remainingStackCount} cartas
          </div>
        </div>
      </div>

      {/* Center Table: Side-by-side Deck + Fully Visible Muestra & Battle Trick Area */}
      <div className="relative flex-1 min-h-0 flex items-center justify-between gap-2 sm:gap-5 px-0.5 sm:px-3">
        {isShuffling ? (
          <div className="w-full flex flex-col items-center justify-center gap-3">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <div className="absolute w-14 h-20 rounded-xl bg-neutral-900 dark:bg-neutral-200 border-2 border-neutral-950 dark:border-white shadow-md animate-shuffle-left" />
              <div className="absolute w-14 h-20 rounded-xl bg-neutral-800 dark:bg-neutral-300 border-2 border-neutral-950 dark:border-white shadow-md animate-shuffle-right" />
            </div>
            <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              Barajando 40 cartas españolas...
            </p>
          </div>
        ) : (
          <>
            {/* Left: Stock Deck + Fully Visible Trump Card Side by Side */}
            <div className="shrink-0 flex flex-col items-center gap-1.5">
              <div className="flex items-end gap-1.5 sm:gap-2">
                {deck.length > 0 && (
                  <div className="flex flex-col items-center gap-0.5">
                    <div className="relative">
                      {renderCardBack('w-[50px] h-[74px] sm:w-[64px] sm:h-[94px]')}
                      <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-white/95 dark:bg-neutral-900/95 font-mono-tabular text-[10px] font-bold text-neutral-900 dark:text-white">
                        {deck.length}
                      </span>
                    </div>
                    <span className="text-[9px] font-medium text-neutral-400">Mazo</span>
                  </div>
                )}

                {!trumpTaken && trumpCard && (
                  <div
                    className={`flex flex-col items-center gap-0.5 ${
                      trumpFlipAnim ? 'animate-card-flip' : isDealing ? 'animate-card-deal' : ''
                    }`}
                  >
                    {renderSpanishCard(trumpCard, trumpSuit, { compact: true })}
                    <span className="text-[9px] font-semibold text-amber-700 dark:text-amber-300">
                      Muestra
                    </span>
                  </div>
                )}

                {remainingStackCount === 0 && (
                  <div className="w-[54px] h-[78px] sm:w-[68px] sm:h-[98px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-[10px] font-semibold text-neutral-400 text-center px-1">
                    Sin mazo
                  </div>
                )}
              </div>

              {soloSwapRank && (
                <button
                  type="button"
                  onClick={handleSoloSwap}
                  className="min-h-[34px] px-2.5 rounded-xl bg-amber-400 text-neutral-950 border border-neutral-950 text-[11px] font-extrabold shadow-sm active:scale-[0.96] transition-transform animate-tile-pop"
                >
                  Cambiar {soloSwapRank}
                </button>
              )}
            </div>

            {/* Right: Center Trick Arena */}
            <div
              className={`flex-1 min-w-0 flex items-center justify-center gap-2 sm:gap-5 ${
                sweepTarget === 'player'
                  ? 'animate-sweep-player'
                  : sweepTarget === 'ai'
                  ? 'animate-sweep-ai'
                  : ''
              }`}
            >
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  IA
                </span>
                {aiPlayed ? (
                  renderSpanishCard(aiPlayed, trumpSuit, { animClass: 'animate-card-deal' })
                ) : (
                  <div className="w-[70px] h-[102px] min-[375px]:w-[80px] min-[375px]:h-[116px] sm:w-[96px] sm:h-[138px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700/80" />
                )}
              </div>

              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  Tú
                </span>
                {playerPlayed ? (
                  renderSpanishCard(playerPlayed, trumpSuit, { animClass: 'animate-card-deal' })
                ) : (
                  <div className="w-[70px] h-[102px] min-[375px]:w-[80px] min-[375px]:h-[116px] sm:w-[96px] sm:h-[138px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700/80" />
                )}
              </div>
            </div>
          </>
        )}

        {/* Match End Overlay */}
        {turn === 'finished' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-neutral-100/85 dark:bg-[#0f0f0f]/85 backdrop-blur-sm p-3">
            <div className="w-full max-w-xs rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-5 text-center shadow-xl space-y-3 animate-tile-pop">
              <div className="text-lg font-bold text-neutral-950 dark:text-white">
                {forfeited
                  ? 'Derrota por inactividad (2 turnos)'
                  : playerPoints > aiPoints
                  ? '¡Has ganado la Brisca!'
                  : playerPoints < aiPoints
                  ? 'Gana la banca (IA)'
                  : '¡Empate exacto!'}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-neutral-100 dark:bg-neutral-800/80 p-2.5">
                  <div className="text-neutral-500 dark:text-neutral-400">Tus puntos</div>
                  <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
                    {playerPoints}
                  </div>
                </div>
                <div className="rounded-xl bg-neutral-100 dark:bg-neutral-800/80 p-2.5">
                  <div className="text-neutral-500 dark:text-neutral-400">Puntos IA</div>
                  <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
                    {aiPoints}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={startNewGame}
                className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-bold flex items-center justify-center gap-2"
              >
                <IconRefresh className="w-4 h-4" />
                Jugar otra
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Player Hand Row */}
      <div className="shrink-0 flex items-center justify-center gap-2 sm:gap-4 pb-0.5">
        {playerHand.map((card, idx) => (
          <div
            key={card.id}
            style={isDealing ? { animationDelay: `${idx * 70 + 80}ms` } : undefined}
            className={isDealing ? 'animate-card-deal' : ''}
          >
            {renderSpanishCard(card, trumpSuit, {
              interactive: turn === 'player' && !isShuffling && !isDealing && !playerPlayed,
              onClick: () => handleSoloPlayCard(card),
            })}
          </div>
        ))}
        {playerHand.length === 0 && !isShuffling && turn !== 'finished' && (
          <div className="h-[116px] sm:h-[138px]" />
        )}
      </div>
    </div>
  );
};
