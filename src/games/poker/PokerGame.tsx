import React, { useEffect, useRef, useState } from 'react';
import {
  compareHandVectors,
  createPoker52Deck,
  evaluateHoldem7,
} from '../../../server/tableGamesLogic';
import type { PokerCardDTO, PokerPublicState } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type PokerMode = 'ai' | 'online';

const POKER_BUYINS = [50, 100, 250, 500] as const;

function getBlinds(buyIn: number): { sb: number; bb: number } {
  const sb = Math.max(5, Math.round(buyIn * 0.05));
  return { sb, bb: sb * 2 };
}

interface PokerGameProps {
  mode: PokerMode;
  chips: number;
  onChipsChange: (next: number) => void;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const SUIT_SYM: Record<PokerCardDTO['suit'], { sym: string; red: boolean }> = {
  spades: { sym: '♠', red: false },
  clubs: { sym: '♣', red: false },
  hearts: { sym: '♥', red: true },
  diamonds: { sym: '♦', red: true },
};

function pokerRankStr(r: number): string {
  if (r === 14) return 'A';
  if (r === 13) return 'K';
  if (r === 12) return 'Q';
  if (r === 11) return 'J';
  return String(r);
}

const PokerCardView: React.FC<{ card?: PokerCardDTO; faceDown?: boolean; small?: boolean }> = ({
  card,
  faceDown = false,
  small = false,
}) => {
  if (faceDown || !card) {
    return (
      <div
        className={`${
          small ? 'w-7 h-10 sm:w-8 sm:h-11' : 'w-11 h-16 sm:w-14 sm:h-20'
        } rounded-lg border border-[var(--md-outline)]/65 bg-[var(--md-tertiary)] bg-[var(--md-surface-container-high)] flex items-center justify-center text-[10px] font-bold text-[var(--md-on-surface-variant)] select-none`}
      >
        ★
      </div>
    );
  }
  const meta = SUIT_SYM[card.suit];
  const r = pokerRankStr(card.rank);
  return (
    <div
      className={`${
        small ? 'w-7 h-10 p-0.5' : 'w-11 h-16 sm:w-14 sm:h-20 p-1 sm:p-1.5'
      } rounded-lg border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] flex flex-col justify-between shadow-sm select-none ${
        meta.red ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--md-on-surface)]'
      }`}
    >
      <span className={`${small ? 'text-[9px]' : 'text-[10px] sm:text-[11px]'} font-extrabold leading-none`}>{r}</span>
      <span className={`${small ? 'text-xs' : 'text-base sm:text-xl'} leading-none text-center`}>
        {meta.sym}
      </span>
      <span className={`${small ? 'text-[9px]' : 'text-[10px] sm:text-[11px]'} font-extrabold leading-none text-right rotate-180`}>{r}</span>
    </div>
  );
};

interface LocalPokerSeat {
  chips: number;
  cards: PokerCardDTO[];
  betThisStreet: number;
  totalBetHand: number;
  folded: boolean;
  allIn: boolean;
  busted: boolean;
  acted: boolean;
  lastAction: string | null;
  handName: string | null;
}

interface LocalPokerState {
  phase: 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'finished';
  buyIn: number;
  sb: number;
  bb: number;
  handNumber: number;
  seats: LocalPokerSeat[];
  deck: PokerCardDTO[];
  community: PokerCardDTO[];
  pot: number;
  currentBet: number;
  minRaise: number;
  dealerSeat: number;
  turnSeat: number | null;
  winnerSeats: number[];
  winnerSeat: number | null;
  lastEventText: string;
}

function nextActiveSeatIdx(
  seats: LocalPokerSeat[],
  from: number,
  pred: (s: LocalPokerSeat) => boolean
): number | null {
  for (let i = 1; i <= 4; i++) {
    const idx = (from + i) % 4;
    if (pred(seats[idx])) return idx;
  }
  return null;
}

function dealNewLocalHand(prev: LocalPokerState | null, buyIn = 100): LocalPokerState {
  const effectiveBuyIn = prev?.buyIn ?? buyIn;
  const { sb: sbAmt, bb: bbAmt } = getBlinds(effectiveBuyIn);

  const baseSeats: LocalPokerSeat[] = prev
    ? prev.seats.map((s) => ({
        chips: s.chips,
        cards: [],
        betThisStreet: 0,
        totalBetHand: 0,
        folded: s.chips <= 0,
        allIn: false,
        busted: s.chips <= 0,
        acted: false,
        lastAction: null,
        handName: null,
      }))
    : Array.from({ length: 4 }, () => ({
        chips: effectiveBuyIn,
        cards: [],
        betThisStreet: 0,
        totalBetHand: 0,
        folded: false,
        allIn: false,
        busted: false,
        acted: false,
        lastAction: null,
        handName: null,
      }));

  const alive = baseSeats.map((s, i) => (s.chips > 0 ? i : -1)).filter((i) => i >= 0);
  if (alive.length <= 1) {
    return {
      phase: 'finished',
      buyIn: effectiveBuyIn,
      sb: sbAmt,
      bb: bbAmt,
      handNumber: prev?.handNumber ?? 1,
      seats: baseSeats,
      deck: [],
      community: [],
      pot: 0,
      currentBet: 0,
      minRaise: bbAmt,
      dealerSeat: 0,
      turnSeat: null,
      winnerSeats: alive,
      winnerSeat: alive[0] ?? 0,
      lastEventText:
        alive[0] === 0 ? '¡Ganaste la mesa de Póker!' : `Bot ${alive[0]} ganó la mesa.`,
    };
  }

  const deck = createPoker52Deck();
  for (const s of baseSeats) {
    if (!s.busted) s.cards = [deck.pop()!, deck.pop()!];
  }
  const handNumber = (prev?.handNumber ?? 0) + 1;
  const dealerSeat = prev
    ? nextActiveSeatIdx(baseSeats, prev.dealerSeat, (s) => !s.busted) ?? alive[0]
    : 0;
  const sbSeat = nextActiveSeatIdx(baseSeats, dealerSeat, (s) => !s.busted) ?? alive[0];
  const bbSeat = nextActiveSeatIdx(baseSeats, sbSeat, (s) => !s.busted) ?? alive[0];

  const post = (idx: number, amt: number, lbl: string) => {
    const p = Math.min(baseSeats[idx].chips, amt);
    baseSeats[idx].chips -= p;
    baseSeats[idx].betThisStreet += p;
    baseSeats[idx].totalBetHand += p;
    if (baseSeats[idx].chips === 0) baseSeats[idx].allIn = true;
    baseSeats[idx].lastAction = `${lbl} ${p}`;
    return p;
  };
  const pot = post(sbSeat, sbAmt, 'SB') + post(bbSeat, bbAmt, 'BB');
  const turnSeat = nextActiveSeatIdx(
    baseSeats,
    bbSeat,
    (s) => !s.folded && !s.allIn && !s.busted
  );

  return {
    phase: 'preflop',
    buyIn: effectiveBuyIn,
    sb: sbAmt,
    bb: bbAmt,
    handNumber,
    seats: baseSeats,
    deck,
    community: [],
    pot,
    currentBet: Math.max(baseSeats[sbSeat].betThisStreet, baseSeats[bbSeat].betThisStreet),
    minRaise: bbAmt,
    dealerSeat,
    turnSeat,
    winnerSeats: [],
    winnerSeat: null,
    lastEventText: `Mano #${handNumber} · Ciegas ${sbAmt}/${bbAmt} Xoin`,
  };
}

export const PokerGame: React.FC<PokerGameProps> = ({
  mode,
  chips,
  onChipsChange,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'poker',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const [aiBuyIn, setAiBuyIn] = useState<number>(100);
  const [aiStage, setAiStage] = useState<'setup' | 'playing'>('setup');
  const [local, setLocal] = useState<LocalPokerState>(() => dealNewLocalHand(null, 100));
  const [roundNonce, setRoundNonce] = useState(0);

  const statsRecordedRef = useRef(false);
  const cashedOutLocalRef = useRef(false);
  const debitedOnlineMatchRef = useRef<string>('');
  const settledOnlineMatchRef = useRef<string>('');

  const onlineState: PokerPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'poker'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    statsRecordedRef.current = false;
    cashedOutLocalRef.current = false;
    if (mode === 'ai') {
      setAiStage('setup');
      setLocal(dealNewLocalHand(null, aiBuyIn));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode !== 'online' || !online.room || !onlineState) {
      debitedOnlineMatchRef.current = '';
      settledOnlineMatchRef.current = '';
    }
  }, [mode, online.room, onlineState]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState || onlineState.phase === 'waiting') {
        onMetaChange('Sala online (2–6J)');
      } else {
        onMetaChange(`Mano #${onlineState.handNumber} · Bote: ${onlineState.pot} Xoin`);
      }
    } else if (aiStage === 'setup') {
      onMetaChange(`Entrada ${aiBuyIn} Xoin · Vs IA`);
    } else {
      onMetaChange(
        `Mano #${local.handNumber} · Bote: ${local.pot} · Mesa: ${local.seats[0].chips} Xoin`
      );
    }
  }, [local, mode, aiStage, aiBuyIn, onMetaChange, onlineState]);

  const recordWin = (won: boolean, score: number) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      poker: {
        played: prev.poker.played + 1,
        won: prev.poker.won + (won ? 1 : 0),
        bestScore: Math.max(prev.poker.bestScore, score),
      },
    }));
    onStatsChange(next);
  };

  // AI finished settlement
  useEffect(() => {
    if (mode !== 'ai' || aiStage !== 'playing') return;
    if (local.phase === 'finished') {
      const myStack = local.seats[0]?.chips ?? 0;
      if (!cashedOutLocalRef.current) {
        cashedOutLocalRef.current = true;
        if (myStack > 0) {
          const { nextChips } = storageService.settleBetReturn(
            'poker',
            local.buyIn,
            myStack,
            'Mesa Póker ganada'
          );
          onChipsChange(nextChips);
        }
      }
      recordWin(local.winnerSeat === 0, myStack);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local.phase, local.winnerSeat, local.seats, mode, aiStage]);

  // Online debit + finished payout
  useEffect(() => {
    if (mode !== 'online' || !onlineState || !online.room) return;
    if (onlineState.matchId <= 0) return;

    const matchKey = `${online.room.roomCode}:${onlineState.matchId}`;
    const me = onlineState.players.find((p) => p.seat === online.room!.mySeat);
    if (!me) return;

    if (
      onlineState.phase !== 'waiting' &&
      debitedOnlineMatchRef.current !== matchKey
    ) {
      debitedOnlineMatchRef.current = matchKey;
      const available = storageService.getChips();
      const paid = Math.min(available, onlineState.buyIn);
      if (paid > 0) {
        storageService.spendXoin(paid, 'Mesa Póker Online');
        onChipsChange(storageService.getChips());
      }
      statsRecordedRef.current = false;
    }

    if (onlineState.phase === 'finished') {
      if (settledOnlineMatchRef.current !== matchKey) {
        settledOnlineMatchRef.current = matchKey;
        if (me.chips > 0) {
          const { nextChips } = storageService.settleBetReturn(
            'poker',
            onlineState.buyIn,
            me.chips,
            'Premio mesa Póker Online'
          );
          onChipsChange(nextChips);
        }
      }
      recordWin(onlineState.winnerSeat === online.room.mySeat, me.chips);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, onlineState, online.room]);

  const enterAiTable = () => {
    if (!storageService.spendXoin(aiBuyIn, 'Entrada mesa Póker')) {
      soundService.error();
      return;
    }
    onChipsChange(storageService.getChips());
    soundService.step();
    statsRecordedRef.current = false;
    cashedOutLocalRef.current = false;
    setRoundNonce((n) => n + 1);
    setLocal(dealNewLocalHand(null, aiBuyIn));
    setAiStage('playing');
  };

  const cashOutAiAndExit = () => {
    const myStack = local.seats[0]?.chips ?? 0;
    if (!cashedOutLocalRef.current && myStack > 0) {
      cashedOutLocalRef.current = true;
      const { nextChips } = storageService.settleBetReturn(
        'poker',
        local.buyIn,
        myStack,
        'Cobro mesa Póker'
      );
      onChipsChange(nextChips);
    }
    recordWin(myStack >= local.buyIn, myStack);
    soundService.win();
    setAiStage('setup');
  };

  const cashOutOnlineAndLeave = () => {
    if (!onlineState || !online.room) return;
    const matchKey = `${online.room.roomCode}:${onlineState.matchId}`;
    const me = onlineState.players.find((p) => p.seat === online.room!.mySeat);
    const myStack = me?.chips ?? 0;
    if (settledOnlineMatchRef.current !== matchKey) {
      settledOnlineMatchRef.current = matchKey;
      if (myStack > 0) {
        const { nextChips } = storageService.settleBetReturn(
          'poker',
          onlineState.buyIn,
          myStack,
          'Cobro mesa Póker Online'
        );
        onChipsChange(nextChips);
      }
    }
    recordWin(myStack >= onlineState.buyIn, myStack);
    soundService.win();
    online.leaveRoom();
  };

  const actLocal = (
    seat: number,
    action: 'fold' | 'check_call' | 'raise' | 'allin',
    raiseTo?: number
  ) => {
    setLocal((prev) => {
      if (prev.phase === 'showdown' || prev.phase === 'finished' || prev.turnSeat !== seat)
        return prev;
      const seats = prev.seats.map((s) => ({ ...s, cards: [...s.cards] }));
      const deck = [...prev.deck];
      const community = [...prev.community];
      let pot = prev.pot;
      let currentBet = prev.currentBet;
      let minRaise = prev.minRaise;
      let phase = prev.phase;
      const st = seats[seat];

      if (action === 'fold') {
        st.folded = true;
        st.acted = true;
        st.lastAction = 'Retirado';
      } else if (action === 'check_call') {
        const paid = Math.min(st.chips, Math.max(0, currentBet - st.betThisStreet));
        st.chips -= paid;
        st.betThisStreet += paid;
        st.totalBetHand += paid;
        pot += paid;
        if (st.chips === 0) st.allIn = true;
        st.acted = true;
        st.lastAction = paid === 0 ? 'Check' : `Call ${paid}`;
      } else {
        const maxTotal = st.betThisStreet + st.chips;
        const target =
          action === 'allin'
            ? maxTotal
            : Math.min(maxTotal, Math.max(currentBet + minRaise, raiseTo ?? currentBet + minRaise));
        const added = Math.max(0, target - st.betThisStreet);
        st.chips -= added;
        st.betThisStreet += added;
        st.totalBetHand += added;
        pot += added;
        if (st.chips === 0) st.allIn = true;
        st.acted = true;
        if (st.betThisStreet > currentBet) {
          if (st.betThisStreet - currentBet >= minRaise) minRaise = st.betThisStreet - currentBet;
          currentBet = st.betThisStreet;
          seats.forEach((o, i) => {
            if (i !== seat && !o.folded && !o.allIn && !o.busted) o.acted = false;
          });
        }
        st.lastAction = st.allIn ? `All-In ${st.betThisStreet}` : `Subió a ${st.betThisStreet}`;
      }

      const contenders = seats
        .map((s, i) => (!s.folded && !s.busted ? i : -1))
        .filter((i) => i >= 0);
      if (contenders.length === 1) {
        seats[contenders[0]].chips += pot;
        const aliveAfter = seats.filter((s) => s.chips > 0).length;
        return {
          ...prev,
          phase: aliveAfter <= 1 ? 'finished' : 'showdown',
          seats,
          pot,
          turnSeat: null,
          winnerSeats: [contenders[0]],
          winnerSeat: aliveAfter <= 1 ? contenders[0] : null,
          lastEventText: `${contenders[0] === 0 ? '¡Ganas' : `Bot ${contenders[0]} gana`} el bote (${pot} Xoin).`,
        };
      }

      const everyoneMatched = seats.every(
        (s) => s.folded || s.busted || s.allIn || (s.acted && s.betThisStreet >= currentBet)
      );

      if (everyoneMatched) {
        const settleShowdown = () => {
          while (community.length < 5 && deck.length > 0) community.push(deck.pop()!);
          let bestVec: number[] | null = null;
          let winners: number[] = [];
          for (const idx of contenders) {
            const ev = evaluateHoldem7([...seats[idx].cards, ...community]);
            seats[idx].handName = ev.handName;
            if (!bestVec) {
              bestVec = ev.vector;
              winners = [idx];
            } else {
              const cmp = compareHandVectors(ev.vector, bestVec);
              if (cmp > 0) {
                bestVec = ev.vector;
                winners = [idx];
              } else if (cmp === 0) winners.push(idx);
            }
          }
          const share = Math.floor(pot / winners.length);
          winners.forEach((w, i) => {
            seats[w].chips += share + (i === 0 ? pot - share * winners.length : 0);
          });
          const aliveAfter = seats.map((s, i) => (s.chips > 0 ? i : -1)).filter((i) => i >= 0);
          return {
            ...prev,
            phase: (aliveAfter.length <= 1 ? 'finished' : 'showdown') as LocalPokerState['phase'],
            seats,
            deck,
            community,
            pot,
            currentBet: 0,
            turnSeat: null,
            winnerSeats: winners,
            winnerSeat: aliveAfter.length <= 1 ? aliveAfter[0] : null,
            lastEventText: `Showdown: gana ${winners
              .map((w) => `${w === 0 ? 'Tú' : `Bot ${w}`} (${seats[w].handName})`)
              .join(', ')}`,
          };
        };

        if (phase === 'river') return settleShowdown();
        if (phase === 'preflop') {
          community.push(deck.pop()!, deck.pop()!, deck.pop()!);
          phase = 'flop';
        } else if (phase === 'flop') {
          community.push(deck.pop()!);
          phase = 'turn';
        } else if (phase === 'turn') {
          community.push(deck.pop()!);
          phase = 'river';
        }
        seats.forEach((s) => {
          s.betThisStreet = 0;
          s.acted = false;
        });
        currentBet = 0;
        minRaise = prev.bb;
        const canAct = seats.filter((s) => !s.folded && !s.allIn && !s.busted).length;
        if (canAct <= 1) return settleShowdown();
        const nextTurn = nextActiveSeatIdx(
          seats,
          prev.dealerSeat,
          (s) => !s.folded && !s.allIn && !s.busted
        );
        return {
          ...prev,
          phase,
          seats,
          deck,
          community,
          pot,
          currentBet,
          minRaise,
          turnSeat: nextTurn,
          lastEventText: `${phase.toUpperCase()} · Bote: ${pot} Xoin`,
        };
      }

      const nextTurn = nextActiveSeatIdx(
        seats,
        seat,
        (s) => !s.folded && !s.allIn && !s.busted && (!s.acted || s.betThisStreet < currentBet)
      );
      return {
        ...prev,
        seats,
        pot,
        currentBet,
        minRaise,
        turnSeat: nextTurn,
        lastEventText: `${seat === 0 ? 'Tú' : `Bot ${seat}`}: ${st.lastAction}`,
      };
    });
  };

  // Bot decision
  useEffect(() => {
    if (mode !== 'ai' || aiStage !== 'playing' || local.turnSeat === null || local.turnSeat === 0)
      return;
    if (local.phase === 'showdown' || local.phase === 'finished') return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      const st = local.seats[seat];
      const toCall = Math.max(0, local.currentBet - st.betThisStreet);
      const ev = evaluateHoldem7([...st.cards, ...local.community]);
      const pairOrBetter = ev.vector[0] >= 1;
      const highCard = Math.max(...st.cards.map((c) => c.rank));
      if (toCall > st.chips * 0.45 && !pairOrBetter && highCard < 12) {
        actLocal(seat, 'fold');
      } else if (toCall === 0 && (pairOrBetter || Math.random() < 0.2)) {
        actLocal(seat, 'raise', local.currentBet + local.bb * 2);
      } else {
        actLocal(seat, 'check_call');
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [local, mode, aiStage]);

  const pokerTimer = useTurnTimer({
    enabled:
      mode === 'ai' &&
      aiStage === 'playing' &&
      !['showdown', 'finished'].includes(local.phase),
    isTurnActive:
      local.turnSeat === 0 && !['showdown', 'finished'].includes(local.phase),
    turnKey: `${local.handNumber}-${local.phase}-${local.turnSeat ?? 'n'}-${local.pot}-${local.seats[0]?.betThisStreet ?? 0}`,
    durationSec: 75,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode !== 'ai' || aiStage !== 'playing' || local.turnSeat !== 0) return;
      const mySt = local.seats[0];
      const needCall = Math.max(0, local.currentBet - (mySt?.betThisStreet ?? 0));
      soundService.step();
      actLocal(0, needCall === 0 ? 'check_call' : 'fold');
    },
    onForfeit: () => {
      if (mode !== 'ai' || aiStage !== 'playing') return;
      soundService.error();
      setLocal((prev) => {
        if (prev.phase === 'finished') return prev;
        const seats = prev.seats.map((s) => ({ ...s, cards: [...s.cards] }));
        const forfeitedStack = seats[0].chips + prev.pot;
        seats[0].chips = 0;
        seats[0].folded = true;
        seats[0].busted = true;
        seats[1].chips += forfeitedStack;
        return {
          ...prev,
          phase: 'finished',
          seats,
          pot: 0,
          turnSeat: null,
          winnerSeats: [1],
          winnerSeat: 1,
          lastEventText: '2 turnos sin jugar · Victoria para la IA.',
        };
      });
    },
  });

  // ============================================================
  // ONLINE MODE
  // ============================================================

  if (mode === 'online') {
    if (
      !online.room ||
      !onlineState ||
      onlineState.phase === 'waiting' ||
      online.room.playerCount < online.room.minPlayers
    ) {
      const currentBuyIn = onlineState?.buyIn ?? 100;
      const blinds = getBlinds(currentBuyIn);
      const firstOccupied = online.room?.connectedSeats?.findIndex(Boolean) ?? -1;
      const isLobbyHost = Boolean(
        online.room && (online.room.canStart || online.room.mySeat === (firstOccupied >= 0 ? firstOccupied : 0))
      );
      const canAffordOnline = chips >= currentBuyIn;

      const pokerLobbyExtra =
        online.room && onlineState ? (
          <div className="space-y-2.5 pt-1 border-t border-[var(--md-outline-variant)]/45">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--md-on-surface-variant)]">
                Tu cartera:{' '}
                <strong className="font-mono-tabular text-[var(--md-on-surface)]">
                  {chips.toLocaleString('es-ES')} Xoin
                </strong>
              </span>
              {chips < 10 && (
                <button
                  type="button"
                  onClick={() => {
                    soundService.win();
                    onChipsChange(storageService.claimRescueXoin('Rescate Póker'));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-[11px] font-bold"
                >
                  +50 Xoin
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
                <span>Entrada de la mesa (ciegas {blinds.sb}/{blinds.bb})</span>
                {!isLobbyHost && <span>Solo anfitrión</span>}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {POKER_BUYINS.map((val) => {
                  const active = currentBuyIn === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      disabled={!isLobbyHost}
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'poker:set_buyin', buyIn: val });
                      }}
                      className={`min-h-[36px] rounded-xl font-mono-tabular text-xs font-bold border transition-colors ${
                        active
                          ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                          : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                      } disabled:opacity-65`}
                    >
                      {val} Xoin
                    </button>
                  );
                })}
              </div>
            </div>

            {!canAffordOnline && (
              <div className="rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                Necesitas {currentBuyIn} Xoin en tu cartera para entrar a esta mesa.
              </div>
            )}
          </div>
        ) : null;

      return (
        <OnlineRoomLobby
          gameId="poker"
          gameName="Póker Texas Hold'em"
          subtitle="Sala temporal para 2–6 jugadores · Entrada compartida en Xoin"
          connState={online.connState}
          room={online.room}
          errorMsg={online.errorMsg || online.actionError}
          onCreateRoom={online.createRoom}
          onJoinRoom={online.joinRoom}
          onLeaveRoom={online.leaveRoom}
          onStartRoom={() => {
            if (!canAffordOnline) {
              soundService.error();
              storageService.spendXoin(currentBuyIn, 'Entrada mesa Póker Online');
              return;
            }
            online.startRoom();
          }}
          lobbyExtra={pokerLobbyExtra}
        />
      );
    }

    const mySeat = online.room.mySeat;
    const me = onlineState.players.find((p) => p.seat === mySeat);
    const isMyTurn =
      onlineState.turnSeat === mySeat && !['showdown', 'finished'].includes(onlineState.phase);
    const toCall = me ? Math.max(0, onlineState.currentBet - me.betThisStreet) : 0;

    return (
      <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
        <OnlineRoomBar
          gameId="poker"
          gameName="Póker Hold'em"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 shrink-0">
          {onlineState.players.map((p) => (
            <div
              key={p.seat}
              className={`rounded-xl border p-1.5 text-center text-[11px] ${
                onlineState.turnSeat === p.seat
                  ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                  : onlineState.winnerSeats.includes(p.seat)
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
                  : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
              } ${p.folded || p.busted ? 'opacity-55' : ''}`}
            >
              <div className="font-bold leading-tight">
                J{p.seat + 1} {onlineState.dealerSeat === p.seat ? 'Ⓓ' : ''}
              </div>
              <div className="font-mono-tabular text-[10px] font-semibold text-[var(--md-on-surface-variant)]">
                {p.chips} X
              </div>
              <div className="text-[9px] text-[var(--md-on-surface-variant)] truncate">
                {p.lastAction ?? (p.busted ? 'Eliminado' : '—')}
              </div>
              {p.revealedCards && (
                <div className="flex justify-center gap-0.5 mt-0.5">
                  {p.revealedCards.map((c) => (
                    <PokerCardView key={c.id} card={c} small />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex-1 min-h-0 rounded-2xl border border-emerald-800/30 dark:border-emerald-500/30 bg-emerald-950/90 text-white p-2.5 sm:p-4 flex flex-col items-center justify-evenly gap-1.5 sm:gap-2.5 overflow-hidden">
          <div className="text-[11px] sm:text-xs font-semibold text-emerald-200 text-center">
            Bote: {onlineState.pot} Xoin · {onlineState.lastEventText}
          </div>
          <div className="flex gap-1.5 justify-center flex-wrap">
            {Array.from({ length: 5 }, (_, i) => (
              <PokerCardView
                key={i}
                card={onlineState.community[i]}
                faceDown={!onlineState.community[i]}
              />
            ))}
          </div>
          <div className="flex gap-2 items-center">
            {onlineState.myCards.map((c) => (
              <PokerCardView key={c.id} card={c} />
            ))}
          </div>
        </div>

        <div className="shrink-0">
          {onlineState.phase === 'finished' && (
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={onlineState.myRematchVoted || chips < onlineState.buyIn}
                onClick={() => online.sendAction({ type: 'room:rematch' })}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {onlineState.myRematchVoted
                  ? `Esperando revancha (${onlineState.rematchVotes}/${onlineState.players.length})`
                  : chips < onlineState.buyIn
                  ? `Faltan Xoin (${onlineState.buyIn})`
                  : `Revancha (${onlineState.buyIn} Xoin)`}
              </button>
            </div>
          )}

          {onlineState.phase === 'showdown' && (
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => online.sendAction({ type: 'poker:next_hand' })}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Siguiente mano
              </button>
              <button
                type="button"
                onClick={cashOutOnlineAndLeave}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-xs font-bold text-[var(--md-on-surface)] cursor-pointer"
              >
                Cobrar ({me?.chips ?? 0} Xoin) y salir
              </button>
            </div>
          )}

          {isMyTurn && me && (
            <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'poker:action', action: 'fold' });
                }}
                className="min-h-[40px] px-3.5 rounded-xl border border-rose-400 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
              >
                Retirarse
              </button>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'poker:action', action: 'check_call' });
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold cursor-pointer"
              >
                {toCall === 0 ? 'Pasar (Check)' : `Igualar ${Math.min(me.chips, toCall)}`}
              </button>
              <button
                type="button"
                disabled={me.chips <= toCall}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({
                    type: 'poker:action',
                    action: 'raise',
                    raiseTo: onlineState.currentBet + onlineState.minRaise * 2,
                  });
                }}
                className="min-h-[40px] px-3.5 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                Subir +{onlineState.minRaise * 2}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'poker:action', action: 'allin' });
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 text-[var(--md-on-surface)] text-xs font-black cursor-pointer"
              >
                All-In ({me.chips})
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================
  // VS IA — BUY-IN SETUP
  // ============================================================

  if (aiStage === 'setup') {
    const blinds = getBlinds(aiBuyIn);
    const canAfford = chips >= aiBuyIn;

    return (
      <div className="w-full max-w-lg mx-auto py-4 px-2">
        <div className="rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-5 space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--md-on-surface)]">
                Mesa de Póker Texas Hold&apos;em
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                Entra con tus Xoin contra 3 bots. Puedes retirarte y cobrar al acabar cualquier mano.
              </p>
            </div>
            <span className="rounded-xl bg-[var(--md-surface-container-high)] px-3 py-1.5 font-mono-tabular text-xs font-bold text-[var(--md-on-surface)] shrink-0">
              {chips.toLocaleString('es-ES')} Xoin
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
              Elige entrada de mesa (Buy-in)
            </div>
            <div className="grid grid-cols-4 gap-2">
              {POKER_BUYINS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setAiBuyIn(val);
                  }}
                  className={`min-h-[42px] rounded-xl font-mono-tabular text-xs font-bold border transition-colors ${
                    aiBuyIn === val
                      ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                      : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  {val} Xoin
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--md-surface-container-high)] px-3 py-2.5 flex items-center justify-between text-xs">
            <span className="text-[var(--md-on-surface-variant)]">
              Ciegas iniciales: <strong className="font-mono-tabular">{blinds.sb}/{blinds.bb}</strong>
            </span>
            <span className="text-[var(--md-on-surface-variant)]">
              3 bots con <strong className="font-mono-tabular">{aiBuyIn} Xoin</strong>
            </span>
          </div>

          {!canAfford && (
            <div className="rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
              <span>
                {chips < 10
                  ? 'Te quedaste sin saldo suficiente.'
                  : `Necesitas ${aiBuyIn} Xoin para esta mesa (juega Bingo desde 10 Xoin o juegos clásicos).`}
              </span>
              {chips < 10 && (
                <button
                  type="button"
                  onClick={() => {
                    soundService.win();
                    onChipsChange(storageService.claimRescueXoin('Rescate Póker'));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-[11px] font-bold shrink-0"
                >
                  +50 Xoin
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={enterAiTable}
            className={`w-full min-h-[46px] rounded-xl text-sm font-bold transition-transform active:scale-[0.98] ${
              canAfford
                ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
                : 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]'
            }`}
          >
            Entrar a la mesa (-{aiBuyIn} Xoin)
          </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // VS IA — ACTIVE TABLE
  // ============================================================

  const me = local.seats[0];
  const isMyTurn = local.turnSeat === 0 && !['showdown', 'finished'].includes(local.phase);
  const toCall = Math.max(0, local.currentBet - me.betThisStreet);
  const raiseStep = local.bb * 2;
  const showRevealed =
    (local.phase === 'showdown' || local.phase === 'finished') &&
    local.seats.filter((s) => !s.folded && !s.busted).length > 1;

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
      <div className="grid grid-cols-4 gap-1.5 shrink-0">
        {local.seats.map((p, s) => (
          <div
            key={s}
            className={`rounded-xl border p-1.5 text-center text-[11px] ${
              local.turnSeat === s
                ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                : local.winnerSeats.includes(s)
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
                : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
            } ${p.folded || p.busted ? 'opacity-55' : ''}`}
          >
            <div className="font-bold leading-tight">
              {s === 0 ? 'Tú' : `Bot ${s}`} {local.dealerSeat === s ? 'Ⓓ' : ''}
            </div>
            <div className="font-mono-tabular text-[10px] font-semibold">{p.chips} X</div>
            <div className="text-[9px] text-[var(--md-on-surface-variant)] truncate">{p.lastAction ?? '—'}</div>
            {showRevealed && s !== 0 && !p.folded && !p.busted && (
              <div className="flex justify-center gap-0.5 mt-0.5">
                {p.cards.map((c) => (
                  <PokerCardView key={c.id} card={c} small />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="shrink-0">
        <TurnTimerBar timer={pokerTimer} label="Tu turno" compact />
      </div>

      <div className="flex-1 min-h-0 rounded-2xl border border-emerald-800/30 bg-emerald-950/90 text-white p-2.5 sm:p-4 flex flex-col items-center justify-evenly gap-1.5 sm:gap-2.5 overflow-hidden">
        <div className="text-[11px] sm:text-xs font-semibold text-emerald-200 text-center">
          Bote: {local.pot} Xoin · {local.lastEventText}
        </div>
        <div className="flex gap-1.5 justify-center flex-wrap">
          {Array.from({ length: 5 }, (_, i) => (
            <PokerCardView key={i} card={local.community[i]} faceDown={!local.community[i]} />
          ))}
        </div>
        <div className="flex gap-2 items-center">
          {me.cards.map((c) => (
            <PokerCardView key={c.id} card={c} />
          ))}
        </div>
      </div>

      <div className="shrink-0">
        {local.phase === 'showdown' && (
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setLocal((prev) => dealNewLocalHand(prev))}
              className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Siguiente mano
            </button>
            <button
              type="button"
              onClick={cashOutAiAndExit}
              className="min-h-[40px] px-4 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-xs font-bold text-[var(--md-on-surface)] cursor-pointer"
            >
              Cobrar ({me.chips} Xoin) y salir
            </button>
          </div>
        )}
        {local.phase === 'finished' && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                cashedOutLocalRef.current = false;
                statsRecordedRef.current = false;
                setAiStage('setup');
              }}
              className="min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Nueva mesa
            </button>
          </div>
        )}

        {isMyTurn && (
          <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                actLocal(0, 'fold');
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-rose-400 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
            >
              Retirarse
            </button>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                actLocal(0, 'check_call');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold cursor-pointer"
            >
              {toCall === 0 ? 'Pasar' : `Igualar ${Math.min(me.chips, toCall)}`}
            </button>
            <button
              type="button"
              disabled={me.chips <= toCall}
              onClick={() => {
                soundService.tap();
                actLocal(0, 'raise', local.currentBet + raiseStep);
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              Subir +{raiseStep}
            </button>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                actLocal(0, 'allin');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 text-[var(--md-on-surface)] text-xs font-black cursor-pointer"
            >
              All-In ({me.chips})
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
