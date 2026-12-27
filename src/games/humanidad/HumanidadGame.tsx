import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CAH_BLACK_CARDS,
  CAH_WHITE_CARDS,
  type CahBlackCard,
  type CahWhiteCard,
  formatCahFilledText,
} from '../../../server/cahDeck';
import type { HumanidadPublicState } from '../../../server/extraTypes';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type HumanidadMode = 'ai' | 'local' | 'online';

interface HumanidadGameProps {
  mode: HumanidadMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const AI_BOT_NAMES = ['Tú', 'La Vecina', 'El Cuñado', 'Ibai Bot'];
const DEFAULT_LOCAL_NAMES = [
  'Jugador 1',
  'Jugador 2',
  'Jugador 3',
  'Jugador 4',
  'Jugador 5',
  'Jugador 6',
  'Jugador 7',
  'Jugador 8',
];

function shuffleArr<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface LocalHumanidadSubmission {
  id: string;
  ownerSeat: number;
  cards: CahWhiteCard[];
}

interface LocalHumanidadState {
  phase: 'setup' | 'pass_curtain' | 'submitting' | 'judging' | 'round_end' | 'finished';
  names: string[];
  targetScore: 5 | 7;
  includeSpicy: boolean;
  round: number;
  czarSeat: number;
  activeSubmitterCursor: number; // used in local pass-and-play
  blackDeck: CahBlackCard[];
  whiteDeck: CahWhiteCard[];
  currentBlack: CahBlackCard;
  hands: CahWhiteCard[][];
  scores: number[];
  submissions: Record<number, CahWhiteCard[]>;
  shuffledSubmissions: LocalHumanidadSubmission[];
  roundWinnerSeat: number | null;
  winnerSeat: number | null;
  lastEventText: string;
}

function drawWhiteFromDecks(
  whiteDeck: CahWhiteCard[],
  count: number,
  includeSpicy: boolean
): { drawn: CahWhiteCard[]; nextDeck: CahWhiteCard[] } {
  const deck = [...whiteDeck];
  const drawn: CahWhiteCard[] = [];
  for (let i = 0; i < count; i++) {
    if (deck.length === 0) {
      const pool = includeSpicy
        ? CAH_WHITE_CARDS
        : CAH_WHITE_CARDS.filter((c) => c.spice === 'normal');
      deck.push(...shuffleArr(pool));
    }
    const card = deck.pop();
    if (card) drawn.push(card);
  }
  return { drawn, nextDeck: deck };
}

function drawBlackFromDeck(
  blackDeck: CahBlackCard[],
  includeSpicy: boolean
): { card: CahBlackCard; nextDeck: CahBlackCard[] } {
  const deck = [...blackDeck];
  if (deck.length === 0) {
    const pool = includeSpicy
      ? CAH_BLACK_CARDS
      : CAH_BLACK_CARDS.filter((c) => c.spice === 'normal');
    deck.push(...shuffleArr(pool));
  }
  const card = deck.pop() ?? CAH_BLACK_CARDS[0];
  return { card, nextDeck: deck };
}

function createAiMatchState(targetScore: 5 | 7, includeSpicy: boolean): LocalHumanidadState {
  const blackPool = includeSpicy
    ? CAH_BLACK_CARDS
    : CAH_BLACK_CARDS.filter((c) => c.spice === 'normal');
  const whitePool = includeSpicy
    ? CAH_WHITE_CARDS
    : CAH_WHITE_CARDS.filter((c) => c.spice === 'normal');

  let whiteDeck = shuffleArr(whitePool);
  const blackRes = drawBlackFromDeck(shuffleArr(blackPool), includeSpicy);
  const hands: CahWhiteCard[][] = [];
  for (let s = 0; s < 4; s++) {
    const res = drawWhiteFromDecks(whiteDeck, 10, includeSpicy);
    hands.push(res.drawn);
    whiteDeck = res.nextDeck;
  }

  return {
    phase: 'submitting',
    names: [...AI_BOT_NAMES],
    targetScore,
    includeSpicy,
    round: 1,
    czarSeat: 1, // Let AI start as Zar on Round 1 so player immediately picks funny cards!
    activeSubmitterCursor: 0,
    blackDeck: blackRes.nextDeck,
    whiteDeck,
    currentBlack: blackRes.card,
    hands,
    scores: [0, 0, 0, 0],
    submissions: {},
    shuffledSubmissions: [],
    roundWinnerSeat: null,
    winnerSeat: null,
    lastEventText: `Ronda 1 · ${AI_BOT_NAMES[1]} es el Zar. Elige la respuesta más brutal.`,
  };
}

function createLocalSetupState(): LocalHumanidadState {
  return {
    phase: 'setup',
    names: DEFAULT_LOCAL_NAMES.slice(0, 4),
    targetScore: 5,
    includeSpicy: true,
    round: 1,
    czarSeat: 0,
    activeSubmitterCursor: 1,
    blackDeck: [],
    whiteDeck: [],
    currentBlack: CAH_BLACK_CARDS[0],
    hands: [],
    scores: [],
    submissions: {},
    shuffledSubmissions: [],
    roundWinnerSeat: null,
    winnerSeat: null,
    lastEventText: 'Configura entre 3 y 8 jugadores para empezar la fiesta.',
  };
}

export const HumanidadGame: React.FC<HumanidadGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'humanidad',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const [aiTargetScore, setAiTargetScore] = useState<5 | 7>(5);
  const [aiIncludeSpicy, setAiIncludeSpicy] = useState<boolean>(true);
  const [local, setLocal] = useState<LocalHumanidadState>(() =>
    mode === 'local' ? createLocalSetupState() : createAiMatchState(5, true)
  );
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [setupCount, setSetupCount] = useState<number>(4);
  const [setupNames, setSetupNames] = useState<string[]>(DEFAULT_LOCAL_NAMES);
  const [setupTargetScore, setSetupTargetScore] = useState<5 | 7>(5);
  const [setupSpicy, setSetupSpicy] = useState<boolean>(true);
  const statsRecordedRef = useRef(false);

  const onlineState: HumanidadPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'humanidad'
      ? online.room.snapshot.state
      : null;

  const isOnline = mode === 'online';

  // Reset on mode or restart
  useEffect(() => {
    statsRecordedRef.current = false;
    setSelectedCardIds([]);
    if (mode === 'ai') {
      setLocal(createAiMatchState(aiTargetScore, aiIncludeSpicy));
    } else if (mode === 'local') {
      setLocal(createLocalSetupState());
    }
  }, [aiIncludeSpicy, aiTargetScore, mode, restartNonce]);

  // Meta bar info
  useEffect(() => {
    if (isOnline) {
      if (!onlineState) {
        onMetaChange('Sala online (3–8 jugadores)');
      } else {
        const myScore =
          onlineState.players.find((p) => p.seat === online.room?.mySeat)?.score ?? 0;
        onMetaChange(
          `Ronda ${onlineState.round} · Puntos: ${myScore}/${onlineState.targetScore}`
        );
      }
    } else if (mode === 'local') {
      if (local.phase === 'setup') {
        onMetaChange('Fiesta Local (3–8 jugadores)');
      } else {
        onMetaChange(
          `Ronda ${local.round} · Meta: ${local.targetScore} pts`
        );
      }
    } else {
      onMetaChange(
        `Ronda ${local.round} · Tus pts: ${local.scores[0] ?? 0}/${local.targetScore}`
      );
    }
  }, [
    isOnline,
    local.phase,
    local.round,
    local.scores,
    local.targetScore,
    mode,
    onMetaChange,
    online.room?.mySeat,
    onlineState,
  ]);

  // Record finished stats & Xoins
  useEffect(() => {
    if (statsRecordedRef.current) return;
    if (isOnline && onlineState?.phase === 'finished' && online.room) {
      statsRecordedRef.current = true;
      const won = onlineState.winnerSeat === online.room.mySeat;
      const next = storageService.updateStats((prev) => ({
        ...prev,
        humanidad: {
          played: prev.humanidad.played + 1,
          won: prev.humanidad.won + (won ? 1 : 0),
        },
      }));
      onStatsChange(next);
      if (won) {
        storageService.addXoin(35, 'Victoria en Cartas contra la Humanidad', 'humanidad');
        soundService.win();
      } else {
        soundService.error();
      }
    } else if (!isOnline && local.phase === 'finished') {
      statsRecordedRef.current = true;
      const won = mode === 'ai' ? local.winnerSeat === 0 : true;
      const next = storageService.updateStats((prev) => ({
        ...prev,
        humanidad: {
          played: prev.humanidad.played + 1,
          won: prev.humanidad.won + (mode === 'ai' && local.winnerSeat === 0 ? 1 : 0),
        },
      }));
      onStatsChange(next);
      if (won) {
        storageService.addXoin(
          mode === 'ai' ? 35 : 20,
          'Partida de Cartas contra la Humanidad',
          'humanidad'
        );
        soundService.win();
      } else {
        soundService.error();
      }
    }
  }, [isOnline, local.phase, local.winnerSeat, mode, onStatsChange, online.room, onlineState]);

  // AI auto-fill when player is Zar in round start, OR AI Zar picks winner during judging
  useEffect(() => {
    if (mode !== 'ai') return;

    // When player (seat 0) is Zar during 'submitting', bots automatically submit after 650ms
    if (local.phase === 'submitting' && local.czarSeat === 0) {
      const timer = window.setTimeout(() => {
        setLocal((prev) => {
          if (prev.phase !== 'submitting' || prev.czarSeat !== 0) return prev;
          const need = prev.currentBlack.pick;
          const hands = prev.hands.map((h) => [...h]);
          const submissions: Record<number, CahWhiteCard[]> = {};
          const seats: number[] = [];
          for (let s = 1; s < prev.names.length; s++) {
            const picked = shuffleArr(hands[s]).slice(0, need);
            const pickedIds = new Set(picked.map((c) => c.id));
            hands[s] = hands[s].filter((c) => !pickedIds.has(c.id));
            submissions[s] = picked;
            seats.push(s);
          }
          const shuffled = shuffleArr(seats).map((s, idx) => ({
            id: `sub-${idx}`,
            ownerSeat: s,
            cards: submissions[s],
          }));
          return {
            ...prev,
            phase: 'judging',
            hands,
            submissions,
            shuffledSubmissions: shuffled,
            lastEventText: 'Eres el Zar en esta ronda. Elige la combinación ganadora.',
          };
        });
      }, 650);
      return () => window.clearTimeout(timer);
    }

    // When AI is Zar during 'judging', AI reads and crowns a winner after 1100ms
    if (local.phase === 'judging' && local.czarSeat !== 0) {
      const timer = window.setTimeout(() => {
        setLocal((prev) => {
          if (prev.phase !== 'judging' || prev.czarSeat === 0) return prev;
          if (prev.shuffledSubmissions.length === 0) return prev;
          const chosen =
            prev.shuffledSubmissions[
              Math.floor(Math.random() * prev.shuffledSubmissions.length)
            ];
          const winnerSeat = chosen.ownerSeat;
          const scores = [...prev.scores];
          scores[winnerSeat] = (scores[winnerSeat] ?? 0) + 1;
          const nextScore = scores[winnerSeat];

          if (nextScore >= prev.targetScore) {
            return {
              ...prev,
              scores,
              roundWinnerSeat: winnerSeat,
              winnerSeat,
              phase: 'finished',
              lastEventText: `¡${prev.names[winnerSeat]} gana la partida con ${nextScore} puntos!`,
            };
          }
          return {
            ...prev,
            scores,
            roundWinnerSeat: winnerSeat,
            phase: 'round_end',
            lastEventText: `${prev.names[prev.czarSeat]} eligió la carta de ${prev.names[winnerSeat]} (+1 punto).`,
          };
        });
      }, 1100);
      return () => window.clearTimeout(timer);
    }
  }, [local.czarSeat, local.phase, mode]);

  const startLocalPartyMatch = () => {
    soundService.tap();
    const names = setupNames
      .slice(0, setupCount)
      .map((n, i) => n.trim().slice(0, 16) || `Jugador ${i + 1}`);
    const blackPool = setupSpicy
      ? CAH_BLACK_CARDS
      : CAH_BLACK_CARDS.filter((c) => c.spice === 'normal');
    const whitePool = setupSpicy
      ? CAH_WHITE_CARDS
      : CAH_WHITE_CARDS.filter((c) => c.spice === 'normal');

    let whiteDeck = shuffleArr(whitePool);
    const blackRes = drawBlackFromDeck(shuffleArr(blackPool), setupSpicy);
    const hands: CahWhiteCard[][] = [];
    for (let s = 0; s < names.length; s++) {
      const res = drawWhiteFromDecks(whiteDeck, 10, setupSpicy);
      hands.push(res.drawn);
      whiteDeck = res.nextDeck;
    }

    const firstSubmitter = 1 % names.length;
    setSelectedCardIds([]);
    setLocal({
      phase: 'pass_curtain',
      names,
      targetScore: setupTargetScore,
      includeSpicy: setupSpicy,
      round: 1,
      czarSeat: 0,
      activeSubmitterCursor: firstSubmitter,
      blackDeck: blackRes.nextDeck,
      whiteDeck,
      currentBlack: blackRes.card,
      hands,
      scores: Array(names.length).fill(0),
      submissions: {},
      shuffledSubmissions: [],
      roundWinnerSeat: null,
      winnerSeat: null,
      lastEventText: `Ronda 1 · ${names[0]} es el Zar. Pasa el dispositivo a ${names[firstSubmitter]}.`,
    });
  };

  const activeSeatForLocalTurn =
    mode === 'local'
      ? local.phase === 'judging'
        ? local.czarSeat
        : local.activeSubmitterCursor
      : 0;

  const currentBlack: CahBlackCard = isOnline
    ? onlineState?.currentBlack ?? CAH_BLACK_CARDS[0]
    : local.currentBlack;

  const currentHand: CahWhiteCard[] = isOnline
    ? onlineState?.myHand ?? []
    : local.hands[activeSeatForLocalTurn] ?? [];

  const needPick = currentBlack.pick;

  const toggleSelectWhiteCard = (cardId: string) => {
    soundService.tap();
    setSelectedCardIds((prev) => {
      if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
      if (prev.length >= needPick) {
        return [...prev.slice(1), cardId];
      }
      return [...prev, cardId];
    });
  };

  const submitSelectedCards = useCallback(
    (autoCards?: string[]) => {
      const picks = autoCards ?? selectedCardIds;
      if (picks.length !== needPick) return;
      soundService.step();

      if (isOnline) {
        online.sendAction({ type: 'humanidad:submit', cardIds: picks });
        setSelectedCardIds([]);
        return;
      }

      setSelectedCardIds([]);
      setLocal((prev) => {
        if (prev.phase !== 'submitting') return prev;
        const seat = mode === 'ai' ? 0 : prev.activeSubmitterCursor;
        const hand = prev.hands[seat] ?? [];
        const pickedCards = picks
          .map((id) => hand.find((c) => c.id === id))
          .filter((c): c is CahWhiteCard => Boolean(c));
        if (pickedCards.length !== prev.currentBlack.pick) return prev;

        const pickedSet = new Set(pickedCards.map((c) => c.id));
        const hands = prev.hands.map((h) => [...h]);
        hands[seat] = hand.filter((c) => !pickedSet.has(c.id));
        const submissions: Record<number, CahWhiteCard[]> = {
          ...prev.submissions,
          [seat]: pickedCards,
        };

        if (mode === 'ai') {
          // Bots submit immediately alongside the player
          const seats: number[] = [];
          for (let s = 0; s < prev.names.length; s++) {
            if (s === prev.czarSeat) continue;
            if (s !== 0) {
              const botPicks = shuffleArr(hands[s]).slice(0, prev.currentBlack.pick);
              const botIds = new Set(botPicks.map((c) => c.id));
              hands[s] = hands[s].filter((c) => !botIds.has(c.id));
              submissions[s] = botPicks;
            }
            seats.push(s);
          }
          const shuffled = shuffleArr(seats).map((s, idx) => ({
            id: `sub-${idx}`,
            ownerSeat: s,
            cards: submissions[s],
          }));
          return {
            ...prev,
            hands,
            submissions,
            shuffledSubmissions: shuffled,
            phase: 'judging',
            lastEventText: `${prev.names[prev.czarSeat]} está leyendo las respuestas...`,
          };
        }

        // Local pass-and-play: find next player who hasn't submitted
        const nextPending = Array.from({ length: prev.names.length }, (_, i) => i).find(
          (s) => s !== prev.czarSeat && !submissions[s]
        );

        if (nextPending === undefined) {
          const allNonCzar = Array.from({ length: prev.names.length }, (_, i) => i).filter(
            (s) => s !== prev.czarSeat
          );
          const shuffled = shuffleArr(allNonCzar).map((s, idx) => ({
            id: `sub-${idx}`,
            ownerSeat: s,
            cards: submissions[s],
          }));
          return {
            ...prev,
            hands,
            submissions,
            shuffledSubmissions: shuffled,
            phase: 'judging',
            lastEventText: `¡Todas las cartas listas! Turno del Zar (${prev.names[prev.czarSeat]}).`,
          };
        }

        return {
          ...prev,
          hands,
          submissions,
          activeSubmitterCursor: nextPending,
          phase: 'pass_curtain',
          lastEventText: `Turno secreto de ${prev.names[nextPending]}.`,
        };
      });
    },
    [isOnline, mode, needPick, online, selectedCardIds]
  );

  const pickWinningSubmission = useCallback(
    (submissionId: string) => {
      soundService.step();
      if (isOnline) {
        online.sendAction({ type: 'humanidad:pick_winner', submissionId });
        return;
      }

      setLocal((prev) => {
        if (prev.phase !== 'judging') return prev;
        const found = prev.shuffledSubmissions.find((s) => s.id === submissionId);
        if (!found) return prev;
        const winnerSeat = found.ownerSeat;
        const scores = [...prev.scores];
        scores[winnerSeat] = (scores[winnerSeat] ?? 0) + 1;
        const nextScore = scores[winnerSeat];

        if (nextScore >= prev.targetScore) {
          return {
            ...prev,
            scores,
            roundWinnerSeat: winnerSeat,
            winnerSeat,
            phase: 'finished',
            lastEventText: `¡${prev.names[winnerSeat]} gana la partida con ${nextScore} puntos!`,
          };
        }
        return {
          ...prev,
          scores,
          roundWinnerSeat: winnerSeat,
          phase: 'round_end',
          lastEventText: `¡Punto para ${prev.names[winnerSeat]}! (${nextScore}/${prev.targetScore})`,
        };
      });
    },
    [isOnline, online]
  );

  const advanceNextRound = () => {
    soundService.tap();
    setSelectedCardIds([]);
    if (isOnline) {
      online.sendAction({ type: 'humanidad:next_round' });
      return;
    }

    setLocal((prev) => {
      if (prev.phase !== 'round_end') return prev;
      const nextCzar = (prev.czarSeat + 1) % prev.names.length;
      const blackRes = drawBlackFromDeck(prev.blackDeck, prev.includeSpicy);
      let whiteDeck = [...prev.whiteDeck];
      const hands = prev.hands.map((h) => {
        if (h.length >= 10) return [...h];
        const drawRes = drawWhiteFromDecks(whiteDeck, 10 - h.length, prev.includeSpicy);
        whiteDeck = drawRes.nextDeck;
        return [...h, ...drawRes.drawn];
      });
      const firstSub = (nextCzar + 1) % prev.names.length;

      return {
        ...prev,
        round: prev.round + 1,
        czarSeat: nextCzar,
        activeSubmitterCursor: mode === 'local' ? firstSub : 0,
        blackDeck: blackRes.nextDeck,
        whiteDeck,
        currentBlack: blackRes.card,
        hands,
        submissions: {},
        shuffledSubmissions: [],
        roundWinnerSeat: null,
        phase: mode === 'local' ? 'pass_curtain' : 'submitting',
        lastEventText:
          mode === 'local'
            ? `Ronda ${prev.round + 1} · ${prev.names[nextCzar]} es el Zar. Pasa el dispositivo a ${prev.names[firstSub]}.`
            : `Ronda ${prev.round + 1} · ${prev.names[nextCzar]} es el Zar.`,
      };
    });
  };

  // Turn timer for AI mode when player needs to submit or judge
  const playerNeedsAiAction =
    mode === 'ai' &&
    ((local.phase === 'submitting' && local.czarSeat !== 0) ||
      (local.phase === 'judging' && local.czarSeat === 0));

  const aiTimer = useTurnTimer({
    enabled: mode === 'ai' && (local.phase === 'submitting' || local.phase === 'judging'),
    isTurnActive: playerNeedsAiAction,
    turnKey: `${local.round}-${local.phase}-${local.czarSeat}`,
    durationSec: 90,
    resetKey: `${mode}-${restartNonce}-${aiTargetScore}-${aiIncludeSpicy}`,
    onTimeout: () => {
      if (mode !== 'ai') return;
      if (local.phase === 'submitting' && local.czarSeat !== 0) {
        const autoIds = (local.hands[0] ?? []).slice(0, local.currentBlack.pick).map((c) => c.id);
        submitSelectedCards(autoIds);
      } else if (local.phase === 'judging' && local.czarSeat === 0) {
        const rand =
          local.shuffledSubmissions[Math.floor(Math.random() * local.shuffledSubmissions.length)];
        if (rand) pickWinningSubmission(rand.id);
      }
    },
    onForfeit: () => {
      setLocal((prev) => ({
        ...prev,
        phase: 'finished',
        winnerSeat: 1,
        lastEventText: 'Perdiste por acumular 2 turnos sin responder.',
      }));
    },
  });

  // Online Lobby View
  if (isOnline && (!online.room || !onlineState || onlineState.phase === 'waiting')) {
    const isHost = online.room?.canStart;
    return (
      <OnlineRoomLobby
        gameId="humanidad"
        gameName="Cartas contra la Humanidad"
        subtitle="Sala fiesta de 3 a 8 jugadores · Zar rotatorio y humor sin filtros"
        connState={online.connState}
        room={online.room}
        errorMsg={online.errorMsg}
        onCreateRoom={() => online.createRoom()}
        onJoinRoom={(code) => online.joinRoom(code)}
        onLeaveRoom={() => online.leaveRoom()}
        onStartRoom={() => online.startRoom()}
        lobbyExtra={
          online.room && onlineState ? (
            <div className="rounded-xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)] p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--md-on-surface-variant)]">
                  Puntos para ganar
                </span>
                <div className="flex items-center gap-1">
                  {([5, 7] as const).map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'humanidad:set_options', targetScore: pts });
                      }}
                      className={`min-h-[34px] px-2.5 rounded-lg font-bold border ${
                        onlineState.targetScore === pts
                          ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                          : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)] disabled:opacity-60'
                      }`}
                    >
                      {pts} pts
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--md-on-surface-variant)]">
                  Mazo de cartas +18 / picantes
                </span>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({
                      type: 'humanidad:set_options',
                      includeSpicy: !onlineState.includeSpicy,
                    });
                  }}
                  className={`min-h-[34px] px-3 rounded-lg font-bold border ${
                    onlineState.includeSpicy
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                  } disabled:opacity-60`}
                >
                  {onlineState.includeSpicy ? 'Activadas (+18)' : 'Solo suaves'}
                </button>
              </div>
            </div>
          ) : null
        }
      />
    );
  }

  // Local Pass-and-play Setup View
  if (mode === 'local' && local.phase === 'setup') {
    return (
      <div className="h-full w-full flex p-3 sm:p-6 overflow-y-auto native-scroll">
        <div className="w-full max-w-lg m-auto rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-4 sm:p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--md-on-surface)]">
              Cartas contra la Humanidad · Fiesta Local
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Juega pasando un solo móvil o tablet (3 a 8 jugadores) con pantalla privada entre turnos.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                Jugadores ({setupCount})
              </label>
              <div className="flex flex-wrap gap-1">
                {[3, 4, 5, 6, 7, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      setSetupCount(n);
                    }}
                    className={`min-h-[38px] w-9 rounded-lg text-xs font-bold border ${
                      setupCount === n
                        ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                        : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                Meta y tono
              </label>
              <div className="flex gap-1.5">
                {([5, 7] as const).map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      setSetupTargetScore(pts);
                    }}
                    className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold border ${
                      setupTargetScore === pts
                        ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                        : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {pts} pts
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setSetupSpicy((v) => !v);
                  }}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold border ${
                    setupSpicy
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {setupSpicy ? '+18 ON' : 'Suave'}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Array.from({ length: setupCount }, (_, idx) => (
              <input
                key={idx}
                type="text"
                maxLength={16}
                value={setupNames[idx]}
                onChange={(e) => {
                  const val = e.target.value;
                  setSetupNames((prev) => {
                    const next = [...prev];
                    next[idx] = val;
                    return next;
                  });
                }}
                placeholder={`Jugador ${idx + 1}`}
                aria-label={`Nombre del jugador ${idx + 1}`}
                className="min-h-[42px] px-3 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface)] text-xs font-semibold text-[var(--md-on-surface)]"
              />
            ))}
          </div>

          <button
            type="button"
            onClick={startLocalPartyMatch}
            className="w-full min-h-[46px] rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-sm font-bold hover:opacity-90 active:scale-[0.98]"
          >
            Empezar partida ({setupCount} jugadores)
          </button>
        </div>
      </div>
    );
  }

  // Local Privacy Curtain (Pass-and-Play)
  if (mode === 'local' && local.phase === 'pass_curtain') {
    const nextName = local.names[local.activeSubmitterCursor] ?? 'Siguiente jugador';
    const czarName = local.names[local.czarSeat] ?? 'Zar';
    return (
      <div className="h-full w-full flex p-4">
        <div className="w-full max-w-md m-auto rounded-2xl border border-[var(--md-tertiary)] bg-[var(--md-surface)] text-white p-6 text-center space-y-5 shadow-xl">
          <div className="text-[11px] uppercase tracking-[0.2em] text-[var(--md-on-surface-variant)]/80 font-bold">
            Ronda {local.round} · Zar: {czarName}
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-extrabold">Pasa el dispositivo a</h2>
            <div className="text-2xl font-black text-amber-300">{nextName}</div>
            <p className="text-xs text-[var(--md-on-surface-variant)]/80">
              Asegúrate de que nadie más mire la pantalla para mantener tus cartas en secreto.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              setSelectedCardIds([]);
              setLocal((prev) => ({ ...prev, phase: 'submitting' }));
            }}
            className="w-full min-h-[48px] rounded-full bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-sm font-extrabold hover:opacity-92 active:scale-[0.98]"
          >
            Ver mis cartas secretas
          </button>
        </div>
      </div>
    );
  }

  const phase = isOnline ? onlineState!.phase : local.phase;
  const round = isOnline ? onlineState!.round : local.round;
  const targetScore = isOnline ? onlineState!.targetScore : local.targetScore;
  const czarSeat = isOnline ? onlineState!.czarSeat : local.czarSeat;
  const mySeat = isOnline ? onlineState!.mySeat : mode === 'ai' ? 0 : activeSeatForLocalTurn;
  const amICzar = mySeat === czarSeat;
  const lastEventText = isOnline ? onlineState!.lastEventText : local.lastEventText;
  const winnerSeat = isOnline ? onlineState!.winnerSeat : local.winnerSeat;

  const playersSummary = isOnline
    ? onlineState!.players
    : local.names.map((name, s) => ({
        seat: s,
        name,
        connected: true,
        score: local.scores[s] ?? 0,
        isCzar: s === local.czarSeat,
        hasSubmitted: Boolean(local.submissions[s]),
      }));

  const submissions = isOnline
    ? onlineState!.submissions
    : local.shuffledSubmissions.map((sub) => ({
        id: sub.id,
        ownerSeat: local.phase === 'judging' ? null : sub.ownerSeat,
        cards: sub.cards,
        isWinner: local.roundWinnerSeat === sub.ownerSeat,
      }));

  const myAlreadySubmitted = isOnline
    ? (onlineState?.mySubmittedCards.length ?? 0) > 0
    : Boolean(local.submissions[mySeat]);

  const previewAnswers = selectedCardIds
    .map((id) => currentHand.find((c) => c.id === id)?.text)
    .filter((t): t is string => Boolean(t));

  return (
    <div className="h-full w-full flex flex-col gap-1.5 sm:gap-2 p-1.5 sm:p-3 max-w-6xl mx-auto overflow-hidden">
      {isOnline && online.room && (
        <OnlineRoomBar
          gameId="humanidad"
          gameName="Cartas contra la Humanidad"
          room={online.room}
          onLeaveRoom={() => online.leaveRoom()}
        />
      )}

      {mode === 'ai' && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
          <div className="flex-1 min-w-[180px]">
            <TurnTimerBar timer={aiTimer} label={amICzar ? 'Elige ganadora' : 'Elige tu carta'} compact />
          </div>
          <div className="flex items-center gap-1">
            {([5, 7] as const).map((pts) => (
              <button
                key={pts}
                type="button"
                onClick={() => {
                  soundService.tap();
                  setAiTargetScore(pts);
                }}
                className={`min-h-[32px] px-2 rounded-xl border text-[11px] font-bold ${
                  aiTargetScore === pts
                    ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                    : 'border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)]'
                }`}
              >
                Meta {pts}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setAiIncludeSpicy((v) => !v);
              }}
              className={`min-h-[32px] px-2 rounded-xl border text-[11px] font-bold ${
                aiIncludeSpicy
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)]'
              }`}
            >
              {aiIncludeSpicy ? '+18 ON' : 'Suave'}
            </button>
          </div>
        </div>
      )}

      {/* Scoreboard Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 shrink-0">
        {playersSummary.map((p) => {
          const isMe = isOnline ? p.seat === onlineState!.mySeat : mode === 'ai' && p.seat === 0;
          return (
            <div
              key={p.seat}
              className={`rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                p.isCzar
                  ? 'border-[var(--md-tertiary)] bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
                  : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] text-[var(--md-on-surface)]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-bold truncate">
                  {isMe ? `${p.name} (Tú)` : p.name}
                </div>
                <div
                  className={`text-[9px] sm:text-[10px] truncate ${
                    p.isCzar ? 'opacity-80' : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {p.isCzar
                    ? 'ZAR'
                    : p.hasSubmitted
                    ? 'Enviada ✓'
                    : 'Eligiendo...'}
                </div>
              </div>
              <div className="font-mono-tabular text-xs sm:text-sm font-black shrink-0">
                {p.score}/{targetScore}
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Split Workspace: Left Black Card + Status, Right White Hand OR Judging Submissions */}
      <div className="flex-1 min-h-0 grid grid-cols-1 land:grid-cols-12 md:grid-cols-12 gap-2 land:gap-1.5 overflow-hidden">
        {/* Iconic Black Prompt Card */}
        <div className="land:col-span-4 md:col-span-4 lg:col-span-5 flex flex-col gap-2 min-h-0 shrink-0">
          <div className="flex-1 min-h-0 rounded-2xl bg-[#121615] text-[#f4fbf9] border border-[var(--md-outline-variant)]/40 p-3 land:p-2.5 sm:p-5 flex flex-col justify-between shadow-md">
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-[#bec9c7]">
              <span>Carta Negra · R{round}</span>
              <span>Elige {currentBlack.pick}</span>
            </div>

            <p className="text-sm land:text-[13px] sm:text-lg lg:text-xl font-extrabold leading-snug my-1.5 sm:my-2 overflow-y-auto native-scroll">
              {phase === 'submitting' && !amICzar && previewAnswers.length > 0
                ? formatCahFilledText(currentBlack.text, previewAnswers)
                : currentBlack.text}
            </p>

            <div className="flex items-center justify-between gap-2 pt-1.5 sm:pt-2 border-t border-white/15 text-[10px] sm:text-[11px] text-[#bec9c7]">
              <span className="truncate">{lastEventText}</span>
              <span className="shrink-0">{currentBlack.spice === 'picante' ? '+18' : 'ES'}</span>
            </div>
          </div>
        </div>

        {/* Right Panel: Hand Picker OR Submissions / Result */}
        <div className="land:col-span-8 md:col-span-8 lg:col-span-7 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-2 sm:p-3.5 flex flex-col gap-1.5 sm:gap-2 overflow-hidden">
          {phase === 'submitting' && !amICzar && !myAlreadySubmitted ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-bold text-[var(--md-on-surface)]">
                  Tu mano ({currentHand.length} cartas · Elige {needPick})
                </span>
                <button
                  type="button"
                  disabled={selectedCardIds.length !== needPick}
                  onClick={() => submitSelectedCards()}
                  className="min-h-[34px] sm:min-h-[38px] px-3.5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-extrabold disabled:opacity-40 hover:opacity-90 active:scale-[0.98]"
                >
                  Enviar jugada ({selectedCardIds.length}/{needPick})
                </button>
              </div>

              <div className="flex-1 min-h-0 grid grid-cols-2 land:grid-cols-3 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 sm:gap-2 overflow-y-auto native-scroll content-start pr-0.5">
                {currentHand.map((card) => {
                  const selIdx = selectedCardIds.indexOf(card.id);
                  const selected = selIdx !== -1;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => toggleSelectWhiteCard(card.id)}
                      className={`text-left rounded-xl border p-2 sm:p-2.5 min-h-[68px] sm:min-h-[76px] flex flex-col justify-between transition-all shadow-sm ${
                        selected
                          ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)] ring-2 ring-amber-400'
                          : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface)] border-[var(--md-outline-variant)]/65 hover:border-[var(--md-tertiary)] hover:border-[var(--md-outline)] active:scale-[0.98]'
                      }`}
                    >
                      <span className="text-[11px] sm:text-xs font-bold leading-snug">{card.text}</span>
                      <div className="flex items-center justify-between pt-1 text-[9px] sm:text-[10px] font-bold opacity-70">
                        <span>{card.spice === 'picante' ? '+18' : 'ES'}</span>
                        {selected && (
                          <span>{needPick === 2 ? `${selIdx + 1}ª` : '✓'}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <p className="text-xs font-semibold text-[var(--md-on-surface)]">
                  {phase === 'submitting'
                    ? amICzar
                      ? 'Eres el Zar de esta ronda'
                      : '¡Jugada secreta enviada!'
                    : phase === 'judging'
                    ? amICzar
                      ? 'Toca la combinación más graciosa'
                      : 'El Zar está decidiendo...'
                    : lastEventText}
                </p>
                {phase === 'round_end' && (amICzar || !isOnline || (onlineState && onlineState.mySeat === onlineState.hostSeat)) && (
                  <button
                    type="button"
                    onClick={advanceNextRound}
                    className="min-h-[38px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold hover:opacity-90 active:scale-[0.98]"
                  >
                    Siguiente ronda →
                  </button>
                )}
                {phase === 'finished' && (
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      if (isOnline) online.sendAction({ type: 'room:rematch' });
                      else if (mode === 'local') {
                        statsRecordedRef.current = false;
                        setLocal(createLocalSetupState());
                      } else {
                        statsRecordedRef.current = false;
                        setLocal(createAiMatchState(aiTargetScore, aiIncludeSpicy));
                      }
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold hover:opacity-90 active:scale-[0.98]"
                  >
                    {isOnline
                      ? onlineState?.myRematchVoted
                        ? `Revancha (${onlineState.rematchVotes}/${playersSummary.length})`
                        : 'Jugar otra vez'
                      : 'Nueva partida'}
                  </button>
                )}
              </div>

              {phase === 'submitting' ? (
                <div className="m-auto text-center space-y-1.5 py-6">
                  <div className="text-sm font-bold text-[var(--md-on-surface)]">
                    {amICzar ? 'Esperando respuestas...' : 'Cartas enviadas en secreto'}
                  </div>
                  <p className="text-xs text-[var(--md-on-surface-variant)]">
                    {amICzar
                      ? 'En cuanto todos envíen sus cartas blancas podrás coronar la ganadora.'
                      : 'Se revelarán todas de golpe cuando falten cero jugadores.'}
                  </p>
                </div>
              ) : (
                <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto native-scroll content-start pr-0.5">
                  {submissions.map((sub) => {
                    const filled = formatCahFilledText(
                      currentBlack.text,
                      sub.cards.map((c) => c.text)
                    );
                    const ownerName =
                      sub.ownerSeat !== null
                        ? playersSummary.find((p) => p.seat === sub.ownerSeat)?.name ??
                          `J${sub.ownerSeat + 1}`
                        : null;
                    const canJudgePick = phase === 'judging' && amICzar;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        disabled={!canJudgePick}
                        onClick={() => pickWinningSubmission(sub.id)}
                        className={`text-left rounded-xl border p-3 transition-all flex flex-col justify-between gap-2 min-h-[88px] ${
                          sub.isWinner
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 ring-2 ring-amber-400'
                            : canJudgePick
                            ? 'border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] hover:border-[var(--md-tertiary)] cursor-pointer active:scale-[0.98]'
                            : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 cursor-default'
                        }`}
                      >
                        <div className="text-xs sm:text-sm font-bold text-[var(--md-on-surface)] leading-snug">
                          {filled}
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span
                            className={
                              sub.isWinner
                                ? 'text-amber-700 dark:text-amber-300 font-extrabold'
                                : 'text-[var(--md-on-surface-variant)]'
                            }
                          >
                            {sub.isWinner
                              ? `★ Ganadora · ${ownerName}`
                              : ownerName
                              ? ownerName
                              : canJudgePick
                              ? 'Toca para premiar'
                              : 'Anónima'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {phase === 'finished' && winnerSeat !== null && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-1.5 text-xs font-bold text-amber-900 dark:text-amber-200 text-center shrink-0">
                  ¡{playersSummary.find((p) => p.seat === winnerSeat)?.name ?? 'Ganador'} domina Cartas contra la Humanidad!
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
