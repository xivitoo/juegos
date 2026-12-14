import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';

export type BlackjackMode = 'solo' | 'online';

type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

interface Card {
  suit: Suit;
  rank: Rank;
}

interface PlayerHand {
  cards: Card[];
  bet: number;
  stood: boolean;
  doubled: boolean;
  busted: boolean;
  isBlackjack: boolean;
  outcome?: string;
}

interface BlackjackGameProps {
  mode: BlackjackMode;
  chips: number;
  onChipsChange: (chips: number) => void;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const BET_OPTIONS = [10, 25, 50, 100, 250];

function createShuffledDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function cardValue(rank: Rank): number {
  if (rank === 'A') return 11;
  if (['K', 'Q', 'J'].includes(rank)) return 10;
  return parseInt(rank, 10);
}

function evaluateHand(cards: Card[]): { total: number; isSoft: boolean; isBust: boolean; isBlackjack: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') aces++;
    total += cardValue(c.rank);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return {
    total,
    isSoft: aces > 0 && total <= 21,
    isBust: total > 21,
    isBlackjack: cards.length === 2 && total === 21,
  };
}

const SuitIcon: React.FC<{ suit: Suit; className?: string }> = ({ suit, className = 'w-4 h-4' }) => {
  switch (suit) {
    case 'spades':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M12 2C9 7 4 10 4 14.5C4 17 6 19 8.5 19C10 19 11 18.2 11.5 17.5C11.3 19.5 10.5 21 9 22H15C13.5 21 12.7 19.5 12.5 17.5C13 18.2 14 19 15.5 19C18 19 20 17 20 14.5C20 10 15 7 12 2Z" />
        </svg>
      );
    case 'clubs':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M12 3A3.5 3.5 0 0 0 8.5 6.5C8.5 7.5 9 8.4 9.7 9A3.5 3.5 0 0 0 4 12A3.5 3.5 0 0 0 7.5 15.5C9 15.5 10.2 14.6 10.8 13.4C10.5 16.5 9.8 19.5 8.5 21H15.5C14.2 19.5 13.5 16.5 13.2 13.4C13.8 14.6 15 15.5 16.5 15.5A3.5 3.5 0 0 0 20 12A3.5 3.5 0 0 0 14.3 9C15 8.4 15.5 7.5 15.5 6.5A3.5 3.5 0 0 0 12 3Z" />
        </svg>
      );
    case 'hearts':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M12 20.5S4 15.2 4 9.5A4.5 4.5 0 0 1 12 6.8A4.5 4.5 0 0 1 20 9.5C20 15.2 12 20.5 12 20.5Z" />
        </svg>
      );
    case 'diamonds':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2">
          <polygon points="12,3 20,12 12,21 4,12" />
        </svg>
      );
  }
};

const PlayingCardView: React.FC<{
  card?: Card;
  hidden?: boolean;
  compact?: boolean;
  anim?: 'deal' | 'flip';
}> = ({ card, hidden, compact = false, anim = 'deal' }) => {
  const animClass = anim === 'flip' ? 'animate-card-flip' : 'animate-card-deal';
  const dims = compact
    ? 'w-[42px] h-[60px] sm:w-[58px] sm:h-[82px]'
    : 'w-[48px] h-[68px] sm:w-[68px] sm:h-[96px]';

  if (hidden || !card) {
    return (
      <div
        className={`${dims} rounded-xl bg-neutral-900 dark:bg-neutral-200 border-2 border-neutral-950 dark:border-white flex items-center justify-center shadow-sm ${animClass}`}
      >
        <div className="w-[74%] h-[78%] rounded-lg border border-dashed border-neutral-500/70 dark:border-neutral-600/70" />
      </div>
    );
  }
  const isOutlined = card.suit === 'hearts' || card.suit === 'diamonds';
  return (
    <div
      className={`${dims} rounded-xl bg-white dark:bg-[#1c1c1c] border border-neutral-300 dark:border-neutral-700 shadow-sm p-1 sm:p-1.5 flex flex-col justify-between select-none ${animClass} ${
        isOutlined ? 'text-neutral-600 dark:text-neutral-300' : 'text-neutral-950 dark:text-white'
      }`}
    >
      <div className="flex items-center justify-between leading-none">
        <span className="font-mono-tabular text-[10px] sm:text-xs font-bold">{card.rank}</span>
        <SuitIcon suit={card.suit} className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />
      </div>
      <div className="flex items-center justify-center">
        <SuitIcon suit={card.suit} className={compact ? 'w-4 h-4 sm:w-6 sm:h-6' : 'w-5 h-5 sm:w-8 sm:h-8'} />
      </div>
      <div className="flex items-center justify-between leading-none rotate-180">
        <span className="font-mono-tabular text-[10px] sm:text-xs font-bold">{card.rank}</span>
        <SuitIcon suit={card.suit} className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />
      </div>
    </div>
  );
};

export const BlackjackGame: React.FC<BlackjackGameProps> = ({
  mode,
  chips,
  onChipsChange,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  // ---------------- SOLO STATE ----------------
  const [deck, setDeck] = useState<Card[]>(() => createShuffledDeck());
  const [bet, setBet] = useState(25);
  const [phase, setPhase] = useState<'betting' | 'dealing' | 'playing' | 'settled'>('betting');
  const [isShuffling, setIsShuffling] = useState(false);
  const [dealerCards, setDealerCards] = useState<Card[]>([]);
  const [hands, setHands] = useState<PlayerHand[]>([]);
  const [activeHandIdx, setActiveHandIdx] = useState(0);
  const timersRef = useRef<number[]>([]);
  const settledOnlineRoundsRef = useRef<Set<string>>(new Set());

  // ---------------- ONLINE STATE ----------------
  const online = useOnlineRoom({
    gameId: 'blackjack',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const onlineState =
    mode === 'online' &&
    online.room &&
    online.room.snapshot.gameId === 'blackjack'
      ? online.room.snapshot.state
      : null;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  useEffect(() => {
    if (mode === 'online') {
      if (onlineState && onlineState.phase !== 'waiting_players') {
        const mySeat: 0 | 1 = online.room?.mySeat === 1 ? 1 : 0;
        const mySeatData = onlineState.seats[mySeat];
        const inPlayWager =
          onlineState.phase === 'playing' || (onlineState.phase === 'betting' && mySeatData.betReady)
            ? mySeatData.bet
            : 0;
        const visibleBank = Math.max(0, chips - inPlayWager);
        onMetaChange(`${visibleBank.toLocaleString('es-ES')} Xoin · Sala ${online.room?.roomCode}`);
      } else {
        onMetaChange(`${chips.toLocaleString('es-ES')} Xoin · Online (2J)`);
      }
    } else {
      onMetaChange(`${chips.toLocaleString('es-ES')} Xoin · Apuesta ${bet}`);
    }
  }, [mode, onlineState, online.room?.mySeat, online.room?.roomCode, chips, bet, onMetaChange]);

  // Apply online round settlement delta atomically once per roundId
  useEffect(() => {
    if (!onlineState || !online.room) return;
    if (onlineState.phase !== 'settled' || onlineState.roundId <= 0) return;

    const roundKey = `${online.room.roomCode}:${onlineState.roundId}`;
    if (settledOnlineRoundsRef.current.has(roundKey)) return;
    settledOnlineRoundsRef.current.add(roundKey);

    const mySeatIdx: 0 | 1 = online.room.mySeat === 1 ? 1 : 0;
    const me = onlineState.seats[mySeatIdx];
    const currentBank = storageService.getChips();
    let finalBank = Math.max(0, currentBank + me.netDelta);
    onChipsChange(finalBank);

    if (me.netDelta > 0) soundService.win();
    else if (me.netDelta < 0) soundService.error();
    else soundService.step();

    const won = me.returned > me.bet;
    const bjWin = me.isBlackjack && me.returned > me.bet;
    if (me.bet > 0 || won) {
      storageService.recordGameXoin('blackjack', won ? me.returned : 0, me.bet);
    }
    if (me.netDelta > 0) {
      const bonus = storageService.syncOnlineBetBonus('blackjack', me.netDelta, 'Victoria Blackjack Online');
      finalBank = bonus.nextChips;
      onChipsChange(finalBank);
    } else if (me.netDelta < 0) {
      storageService.spendXoin(0);
    }
    const updated = storageService.updateStats((prev) => ({
      ...prev,
      blackjack: {
        handsPlayed: prev.blackjack.handsPlayed + 1,
        handsWon: prev.blackjack.handsWon + (won ? 1 : 0),
        blackjacks: prev.blackjack.blackjacks + (bjWin ? 1 : 0),
        bestBank: Math.max(prev.blackjack.bestBank, finalBank),
      },
    }));
    onStatsChange(updated);
  }, [onlineState, online.room, chips, onChipsChange, onStatsChange]);

  const resetTable = useCallback(() => {
    clearTimers();
    setIsShuffling(false);
    setPhase('betting');
    setDealerCards([]);
    setHands([]);
    setActiveHandIdx(0);
  }, [clearTimers]);

  useEffect(() => {
    if (restartNonce > 0 && mode === 'solo') resetTable();
  }, [restartNonce, mode, resetTable]);

  const drawCard = (currentDeck: Card[]): [Card, Card[]] => {
    const working = currentDeck.length < 15 ? createShuffledDeck() : [...currentDeck];
    const card = working.pop()!;
    return [card, working];
  };

  const settleRound = useCallback(
    (finalHands: PlayerHand[], currentDealer: Card[], workingDeck: Card[], baseChips: number) => {
      let dCards = [...currentDealer];
      let dDeck = [...workingDeck];
      const allPlayerBust = finalHands.every((h) => evaluateHand(h.cards).isBust);

      if (!allPlayerBust) {
        while (evaluateHand(dCards).total < 17) {
          const [nextCard, nextDeck] = drawCard(dDeck);
          dCards.push(nextCard);
          dDeck = nextDeck;
        }
      }

      const dEval = evaluateHand(dCards);
      let returnedChips = 0;
      let wonCount = 0;
      let bjCount = 0;

      const settledHands = finalHands.map((h) => {
        const pEval = evaluateHand(h.cards);
        let outcome = '';
        if (pEval.isBust) {
          outcome = 'Te pasaste';
        } else if (h.isBlackjack && !dEval.isBlackjack) {
          outcome = 'Blackjack (3:2)';
          returnedChips += Math.floor(h.bet * 2.5);
          wonCount++;
          bjCount++;
        } else if (dEval.isBlackjack && !h.isBlackjack) {
          outcome = 'Banca tiene Blackjack';
        } else if (dEval.isBust) {
          outcome = 'Ganas (Banca se pasó)';
          returnedChips += h.bet * 2;
          wonCount++;
        } else if (pEval.total > dEval.total) {
          outcome = 'Ganas';
          returnedChips += h.bet * 2;
          wonCount++;
        } else if (pEval.total === dEval.total) {
          outcome = 'Empate';
          returnedChips += h.bet;
        } else {
          outcome = 'Gana la banca';
        }
        return { ...h, outcome };
      });

      const totalStaked = settledHands.reduce((acc, h) => acc + h.bet, 0);
      let finalBank = baseChips;
      if (returnedChips > 0) {
        const res = storageService.settleBetReturn(
          'blackjack',
          totalStaked,
          returnedChips,
          'Premio Blackjack'
        );
        finalBank = res.nextChips;
      }
      onChipsChange(finalBank);
      setDeck(dDeck);
      setDealerCards(dCards);
      setHands(settledHands);
      setPhase('settled');

      if (wonCount > 0) {
        soundService.win();
      } else if (returnedChips === 0) {
        soundService.error();
      } else {
        soundService.step();
      }

      const updated = storageService.updateStats((prev) => ({
        ...prev,
        blackjack: {
          handsPlayed: prev.blackjack.handsPlayed + settledHands.length,
          handsWon: prev.blackjack.handsWon + wonCount,
          blackjacks: prev.blackjack.blackjacks + bjCount,
          bestBank: Math.max(prev.blackjack.bestBank, finalBank),
        },
      }));
      onStatsChange(updated);
    },
    [onChipsChange, onStatsChange]
  );

  const triggerReshuffle = () => {
    if (phase === 'dealing' || isShuffling) return;
    clearTimers();
    soundService.step();
    setIsShuffling(true);
    setDeck(createShuffledDeck());
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scheduleTimer(() => {
      setIsShuffling(false);
    }, reduced ? 0 : 560);
  };

  const deal = () => {
    if (phase === 'dealing' || isShuffling || chips < bet) {
      if (chips < bet) soundService.error();
      return;
    }

    clearTimers();
    if (!storageService.spendXoin(bet, 'Apuesta Blackjack', 'blackjack')) {
      soundService.error();
      return;
    }
    const afterBetChips = storageService.getChips();
    onChipsChange(afterBetChips);

    const needsShuffle = deck.length < 15;
    const working = needsShuffle ? createShuffledDeck() : [...deck];
    const p1 = working.pop()!;
    const d1 = working.pop()!;
    const p2 = working.pop()!;
    const d2 = working.pop()!;

    const pCards = [p1, p2];
    const dCards = [d1, d2];
    const pEval = evaluateHand(pCards);
    const dEval = evaluateHand(dCards);

    const initHand: PlayerHand = {
      cards: pCards,
      bet,
      stood: false,
      doubled: false,
      busted: false,
      isBlackjack: pEval.isBlackjack,
    };

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      soundService.tap();
      if (pEval.isBlackjack || dEval.isBlackjack) {
        settleRound([initHand], dCards, working, afterBetChips);
      } else {
        setDeck(working);
        setDealerCards(dCards);
        setHands([initHand]);
        setActiveHandIdx(0);
        setPhase('playing');
      }
      return;
    }

    setPhase('dealing');
    setDealerCards([]);
    setHands([]);
    setActiveHandIdx(0);

    const shuffleDelay = needsShuffle ? 540 : 0;
    if (needsShuffle) {
      setIsShuffling(true);
      soundService.step();
      scheduleTimer(() => setIsShuffling(false), shuffleDelay);
    }

    const emptyHand: PlayerHand = {
      cards: [],
      bet,
      stood: false,
      doubled: false,
      busted: false,
      isBlackjack: false,
    };

    scheduleTimer(() => {
      soundService.tap();
      setHands([{ ...emptyHand, cards: [p1] }]);
    }, shuffleDelay + 80);

    scheduleTimer(() => {
      soundService.tap();
      setDealerCards([d1]);
    }, shuffleDelay + 210);

    scheduleTimer(() => {
      soundService.tap();
      setHands([{ ...emptyHand, cards: [p1, p2] }]);
    }, shuffleDelay + 340);

    scheduleTimer(() => {
      soundService.tap();
      if (pEval.isBlackjack || dEval.isBlackjack) {
        settleRound([initHand], dCards, working, afterBetChips);
      } else {
        setDeck(working);
        setDealerCards(dCards);
        setHands([initHand]);
        setActiveHandIdx(0);
        setPhase('playing');
      }
    }, shuffleDelay + 480);
  };

  const advanceOrSettle = (updatedHands: PlayerHand[], workingDeck: Card[], currentChips: number) => {
    if (activeHandIdx + 1 < updatedHands.length) {
      setDeck(workingDeck);
      setHands(updatedHands);
      setActiveHandIdx(activeHandIdx + 1);
    } else {
      settleRound(updatedHands, dealerCards, workingDeck, currentChips);
    }
  };

  const hit = () => {
    if (phase !== 'playing') return;
    soundService.tap();
    const [card, nextDeck] = drawCard(deck);
    const nextHands = hands.map((h, i) => {
      if (i !== activeHandIdx) return h;
      const cards = [...h.cards, card];
      const ev = evaluateHand(cards);
      return { ...h, cards, busted: ev.isBust, stood: ev.total === 21 };
    });

    const cur = nextHands[activeHandIdx];
    if (cur.busted || cur.stood) {
      advanceOrSettle(nextHands, nextDeck, chips);
    } else {
      setDeck(nextDeck);
      setHands(nextHands);
    }
  };

  const stand = () => {
    if (phase !== 'playing') return;
    soundService.step();
    const nextHands = hands.map((h, i) => (i === activeHandIdx ? { ...h, stood: true } : h));
    advanceOrSettle(nextHands, deck, chips);
  };

  const doubleDown = () => {
    const cur = hands[activeHandIdx];
    if (phase !== 'playing' || !cur || cur.cards.length !== 2 || chips < cur.bet) return;
    if (!storageService.spendXoin(cur.bet, 'Apuesta Doble Blackjack', 'blackjack')) {
      soundService.error();
      return;
    }
    soundService.tap();
    const afterDoubleChips = storageService.getChips();
    onChipsChange(afterDoubleChips);

    const [card, nextDeck] = drawCard(deck);
    const nextHands = hands.map((h, i) => {
      if (i !== activeHandIdx) return h;
      const cards = [...h.cards, card];
      const ev = evaluateHand(cards);
      return { ...h, cards, bet: h.bet * 2, doubled: true, stood: true, busted: ev.isBust };
    });

    advanceOrSettle(nextHands, nextDeck, afterDoubleChips);
  };

  const split = () => {
    const cur = hands[activeHandIdx];
    if (
      phase !== 'playing' ||
      hands.length > 1 ||
      !cur ||
      cur.cards.length !== 2 ||
      chips < cur.bet ||
      cardValue(cur.cards[0].rank) !== cardValue(cur.cards[1].rank)
    ) {
      return;
    }
    if (!storageService.spendXoin(cur.bet, 'Apuesta Split Blackjack', 'blackjack')) {
      soundService.error();
      return;
    }
    soundService.tap();
    const afterSplitChips = storageService.getChips();
    onChipsChange(afterSplitChips);

    let working = deck.length < 15 ? createShuffledDeck() : [...deck];
    const c1 = working.pop()!;
    const c2 = working.pop()!;

    const h1: PlayerHand = {
      cards: [cur.cards[0], c1],
      bet: cur.bet,
      stood: false,
      doubled: false,
      busted: false,
      isBlackjack: false,
    };
    const h2: PlayerHand = {
      cards: [cur.cards[1], c2],
      bet: cur.bet,
      stood: false,
      doubled: false,
      busted: false,
      isBlackjack: false,
    };

    setDeck(working);
    setHands([h1, h2]);
    setActiveHandIdx(0);
  };

  // ---------------- ONLINE VIEW ----------------
  if (mode === 'online') {
    if (
      !online.room ||
      online.room.playerCount < 2 ||
      !onlineState ||
      onlineState.phase === 'waiting_players'
    ) {
      return (
        <OnlineRoomLobby
          gameId="blackjack"
          gameName="Blackjack"
          subtitle="2 jugadores juntos contra el crupier · Sin registro"
          connState={online.connState}
          room={online.room}
          errorMsg={online.errorMsg}
          onCreateRoom={online.createRoom}
          onJoinRoom={online.joinRoom}
          onLeaveRoom={online.leaveRoom}
        />
      );
    }

    const mySeat: 0 | 1 = online.room.mySeat === 1 ? 1 : 0;
    const mySeatData = onlineState.seats[mySeat];
    const inPlayWager =
      onlineState.phase === 'playing' || (onlineState.phase === 'betting' && mySeatData.betReady)
        ? mySeatData.bet
        : 0;
    const displayedBank = Math.max(0, chips - inPlayWager);
    const isMyTurn = onlineState.phase === 'playing' && onlineState.turnSeat === mySeat;
    const canOnlineDouble =
      isMyTurn && mySeatData.cards.length === 2 && chips >= mySeatData.bet * 2;
    const nextReadyCount =
      (onlineState.seats[0].nextRoundReady ? 1 : 0) +
      (onlineState.seats[1].nextRoundReady ? 1 : 0);

    return (
      <div className="w-full h-full max-w-3xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2.5 sm:px-6 gap-1 overflow-hidden">
        <OnlineRoomBar
          gameId="blackjack"
          gameName="Blackjack"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        {/* Bank & Status Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 py-1 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400">
              Tus Xoin
            </div>
            <div className="font-mono-tabular text-sm sm:text-lg font-bold text-neutral-950 dark:text-white leading-tight">
              {displayedBank.toLocaleString('es-ES')}
            </div>
          </div>

          <div className="text-right min-w-0">
            <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
              {onlineState.statusText}
            </div>
            <div className="text-[10px] font-mono-tabular text-neutral-500 dark:text-neutral-400">
              Mazo: {onlineState.deckRemaining} cartas
            </div>
          </div>

          {chips < 10 && onlineState.phase === 'betting' && !mySeatData.betReady && (
            <button
              type="button"
              onClick={() => {
                soundService.win();
                onChipsChange(storageService.claimRescueXoin('Rescate Blackjack'));
              }}
              className="min-h-[34px] px-3 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold shrink-0"
            >
              Rescate +50
            </button>
          )}
        </div>

        {/* Table Center: Dealer + Both Seats */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col justify-evenly gap-1.5 py-0.5">
          {/* Dealer */}
          <div className="flex flex-col items-center gap-1 shrink-0">
            <div className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
              <span>Crupier</span>
              {onlineState.dealerCards.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular font-bold text-neutral-950 dark:text-white">
                    {onlineState.dealerTotal}
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5 min-h-[66px] sm:min-h-[90px]">
              {onlineState.dealerCards.length === 0 ? (
                <div className="text-xs text-neutral-400">
                  Los 2 jugadores contra el crupier
                </div>
              ) : (
                <>
                  {onlineState.dealerCards.map((c, idx) => (
                    <PlayingCardView
                      key={`${onlineState.roundId}-d-${idx}-${c.rank}${c.suit}`}
                      card={c}
                      compact
                      anim={onlineState.phase === 'settled' && idx === 1 ? 'flip' : 'deal'}
                    />
                  ))}
                  {onlineState.dealerHoleHidden && (
                    <PlayingCardView key="hole-hidden" hidden compact anim="deal" />
                  )}
                </>
              )}
            </div>
          </div>

          {/* Two Players Grid */}
          <div className="grid grid-cols-2 gap-2 sm:gap-4 shrink-0">
            {onlineState.seats.map((seatData) => {
              const isMe = seatData.seat === mySeat;
              const isActiveTurn =
                onlineState.phase === 'playing' && onlineState.turnSeat === seatData.seat;

              return (
                <div
                  key={seatData.seat}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-colors ${
                    isActiveTurn
                      ? 'border-neutral-900 dark:border-white ring-1 ring-neutral-900 dark:ring-white bg-white dark:bg-[#171717]'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-[#171717]/70'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-1 text-[11px]">
                    <span className="font-bold text-neutral-950 dark:text-white truncate">
                      {isMe ? `Tú (J${seatData.seat + 1})` : `Compañero (J${seatData.seat + 1})`}
                    </span>
                    <span className="font-mono-tabular text-neutral-500 dark:text-neutral-400 shrink-0">
                      {seatData.bet} X
                    </span>
                  </div>

                  {seatData.cards.length > 0 ? (
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {seatData.cards.map((c, cIdx) => (
                        <PlayingCardView
                          key={`${onlineState.roundId}-s${seatData.seat}-${cIdx}`}
                          card={c}
                          compact
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="h-[64px] sm:h-[88px] flex items-center justify-center text-[11px] font-medium text-neutral-400">
                      {seatData.betReady ? 'Apuesta lista' : 'Eligiendo apuesta...'}
                    </div>
                  )}

                  {seatData.cards.length > 0 && (
                    <div className="text-[11px] font-mono-tabular font-bold text-neutral-950 dark:text-white">
                      {seatData.total}
                      {seatData.isSoft && seatData.total !== 21 ? ' suave' : ''}
                    </div>
                  )}

                  {seatData.outcome && (
                    <div className="text-[11px] font-bold text-center text-neutral-950 dark:text-white">
                      {seatData.outcome}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="shrink-0 space-y-1.5 pb-0.5">
          {onlineState.phase === 'betting' && (
            mySeatData.betReady ? (
              <div className="flex items-center gap-2">
                <div className="flex-1 min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-[#171717]/80 flex items-center justify-center text-xs font-semibold text-neutral-700 dark:text-neutral-200 px-3">
                  Listo ({mySeatData.bet} Xoin) · Esperando al compañero...
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'bj:unready' });
                  }}
                  className="min-h-[44px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-900 dark:text-white shrink-0"
                >
                  Cambiar
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                  {BET_OPTIONS.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setBet(amount);
                      }}
                      className={`h-[clamp(34px,5dvh,42px)] px-3 rounded-xl font-mono-tabular text-xs font-semibold border transition-colors ${
                        bet === amount
                          ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                          : 'bg-white dark:bg-[#171717] border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      {amount}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={chips < bet}
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'bj:ready', bet });
                  }}
                  className="w-full h-[clamp(40px,5.8dvh,48px)] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold disabled:opacity-40 active:scale-[0.98]"
                >
                  Apostar y Listo ({bet} Xoin)
                </button>
              </div>
            )
          )}

          {onlineState.phase === 'playing' && (
            isMyTurn ? (
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'bj:action', action: 'hit' });
                  }}
                  className="h-[clamp(40px,5.6dvh,48px)] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs sm:text-sm font-semibold active:scale-[0.98]"
                >
                  Pedir carta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundService.step();
                    online.sendAction({ type: 'bj:action', action: 'stand' });
                  }}
                  className="h-[clamp(40px,5.6dvh,48px)] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white active:scale-[0.98]"
                >
                  Plantarse
                </button>
                <button
                  type="button"
                  disabled={!canOnlineDouble}
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'bj:action', action: 'double' });
                  }}
                  className="h-[clamp(40px,5.6dvh,48px)] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white disabled:opacity-35 active:scale-[0.98]"
                >
                  Doblar
                </button>
              </div>
            ) : (
              <div className="h-[clamp(40px,5.8dvh,48px)] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-[#171717]/80 flex items-center justify-center text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                Turno de tu compañero (J{(onlineState.turnSeat ?? 0) + 1})...
              </div>
            )
          )}

          {onlineState.phase === 'settled' && (
            <button
              type="button"
              disabled={mySeatData.nextRoundReady}
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'bj:next_round' });
              }}
              className="w-full h-[clamp(40px,5.8dvh,48px)] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold disabled:opacity-55 active:scale-[0.98]"
            >
              {mySeatData.nextRoundReady
                ? `Esperando compañero (${nextReadyCount}/2)`
                : `Siguiente ronda (${nextReadyCount}/2)`}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------------- SOLO VIEW ----------------
  const activeHand = hands[activeHandIdx];
  const canDouble = phase === 'playing' && activeHand && activeHand.cards.length === 2 && chips >= activeHand.bet;
  const canSplit =
    phase === 'playing' &&
    hands.length === 1 &&
    activeHand &&
    activeHand.cards.length === 2 &&
    chips >= activeHand.bet &&
    cardValue(activeHand.cards[0].rank) === cardValue(activeHand.cards[1].rank);

  const dealerVisibleEval =
    (phase === 'playing' || phase === 'dealing') && dealerCards.length > 0
      ? evaluateHand([dealerCards[0]]).total
      : dealerCards.length > 0
      ? evaluateHand(dealerCards).total
      : 0;

  return (
    <div className="w-full h-full max-w-3xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2.5 sm:px-6 overflow-hidden">
      {/* Bank header + Shoe indicator */}
      <div className="shrink-0 flex items-center justify-between gap-2 py-1 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400">Cartera Xoin</div>
          <div className="font-mono-tabular text-base sm:text-xl font-bold text-neutral-950 dark:text-white leading-tight">
            {chips.toLocaleString('es-ES')}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={phase === 'playing' || phase === 'dealing' || isShuffling}
            onClick={triggerReshuffle}
            title="Barajar mazo"
            className="min-h-[34px] px-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 disabled:opacity-50"
          >
            <div className="relative w-4 h-5 flex items-center justify-center">
              <span
                className={`absolute inset-0 rounded-[3px] bg-neutral-900 dark:bg-neutral-200 border border-neutral-950 dark:border-white ${
                  isShuffling ? 'animate-shuffle-left' : ''
                }`}
              />
              <span
                className={`absolute inset-0 translate-x-0.5 -translate-y-0.5 rounded-[3px] bg-neutral-700 dark:bg-neutral-400 border border-neutral-950 dark:border-white ${
                  isShuffling ? 'animate-shuffle-right' : ''
                }`}
              />
            </div>
            <span className="font-mono-tabular">
              {isShuffling ? 'Barajando...' : `${deck.length} cartas`}
            </span>
          </button>

          {chips < 10 && phase !== 'playing' && phase !== 'dealing' && (
            <button
              type="button"
              onClick={() => {
                soundService.win();
                onChipsChange(storageService.claimRescueXoin('Rescate Blackjack'));
              }}
              className="min-h-[34px] px-3 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
            >
              Rescate +50 Xoin
            </button>
          )}
        </div>
      </div>

      {/* Table center */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col justify-evenly sm:justify-center gap-1.5 sm:gap-4 py-1">
        {isShuffling ? (
          <div className="flex flex-col items-center justify-center gap-2 py-4">
            <div className="relative w-20 h-20 flex items-center justify-center">
              <div className="w-[48px] h-[68px] sm:w-16 sm:h-24 rounded-xl bg-neutral-900 dark:bg-neutral-200 border-2 border-neutral-950 dark:border-white shadow-md animate-shuffle-left" />
              <div className="absolute w-[48px] h-[68px] sm:w-16 sm:h-24 rounded-xl bg-neutral-800 dark:bg-neutral-300 border-2 border-neutral-950 dark:border-white shadow-md animate-shuffle-right" />
            </div>
            <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              Barajando mazo...
            </span>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center gap-1 shrink-0">
              <div className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
                <span>Banca</span>
                {dealerCards.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular font-semibold text-neutral-950 dark:text-white">
                      {dealerVisibleEval}
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5 min-h-[68px] sm:min-h-[96px]">
                {dealerCards.length === 0 ? (
                  <div className="text-xs text-neutral-400">Selecciona tu apuesta y reparte</div>
                ) : (
                  dealerCards.map((c, idx) => (
                    <PlayingCardView
                      key={`${idx}-${c.rank}${c.suit}-${(phase === 'playing' || phase === 'dealing') && idx === 1 ? 'h' : 'v'}`}
                      card={c}
                      hidden={(phase === 'playing' || phase === 'dealing') && idx === 1}
                      anim={phase === 'settled' && idx === 1 ? 'flip' : 'deal'}
                    />
                  ))
                )}
              </div>
            </div>

            {hands.length > 0 && (
              <div className="flex flex-wrap items-start justify-center gap-3 sm:gap-6 shrink-0">
                {hands.map((hand, hIdx) => {
                  const ev = evaluateHand(hand.cards);
                  const isActive = phase === 'playing' && hIdx === activeHandIdx;
                  return (
                    <div
                      key={hIdx}
                      className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl transition-colors ${
                        isActive
                          ? 'ring-2 ring-neutral-900 dark:ring-white bg-white/60 dark:bg-[#171717]/60'
                          : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                        {hand.cards.map((c, cIdx) => (
                          <PlayingCardView key={cIdx} card={c} />
                        ))}
                      </div>
                      <div className="text-xs text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5 sm:gap-2">
                        <span>{hands.length > 1 ? `Mano ${hIdx + 1}` : 'Tu mano'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular font-bold text-neutral-950 dark:text-white">
                          {ev.total}
                          {ev.isSoft && ev.total !== 21 ? ' suave' : ''}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{hand.bet} Xoin</span>
                      </div>
                      {hand.outcome && (
                        <div className="text-xs font-bold text-neutral-950 dark:text-white">
                          {hand.outcome}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Controls */}
      <div className="shrink-0 space-y-1.5 pb-0.5">
        {phase === 'dealing' ? (
          <div className="h-[clamp(40px,5.8dvh,48px)] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-[#171717]/80 flex items-center justify-center text-xs font-semibold text-neutral-600 dark:text-neutral-300">
            {isShuffling ? 'Barajando cartas...' : 'Repartiendo cartas...'}
          </div>
        ) : phase === 'playing' ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={hit}
              className="h-[clamp(38px,5.5dvh,46px)] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs sm:text-sm font-semibold active:scale-[0.98]"
            >
              Pedir carta
            </button>
            <button
              type="button"
              onClick={stand}
              className="h-[clamp(38px,5.5dvh,46px)] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white active:scale-[0.98]"
            >
              Plantarse
            </button>
            <button
              type="button"
              disabled={!canDouble}
              onClick={doubleDown}
              className="h-[clamp(38px,5.5dvh,46px)] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white disabled:opacity-35 active:scale-[0.98]"
            >
              Doblar
            </button>
            <button
              type="button"
              disabled={!canSplit}
              onClick={split}
              className="h-[clamp(38px,5.5dvh,46px)] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white disabled:opacity-35 active:scale-[0.98]"
            >
              Dividir
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {BET_OPTIONS.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setBet(amount);
                  }}
                  className={`h-[clamp(34px,5.2dvh,44px)] px-3 rounded-xl font-mono-tabular text-xs font-semibold border transition-colors ${
                    bet === amount
                      ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                      : 'bg-white dark:bg-[#171717] border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  {amount}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={chips < bet}
              onClick={deal}
              className="w-full h-[clamp(40px,5.8dvh,48px)] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold disabled:opacity-40 active:scale-[0.98] transition-transform"
            >
              {phase === 'settled' ? `Nueva mano (${bet} Xoin)` : `Repartir (${bet} Xoin)`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
