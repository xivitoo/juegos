import React, { useEffect, useRef, useState } from 'react';
import {
  createSpanish40Deck,
  resolveRondaPlay,
  spanishRankLabel,
} from '../../../server/cardGamesLogic';
import type { RondaPublicState, SpanishCardDTO } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { SpanishCardView } from '../../components/SpanishCardView';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type RondaMode = 'ai-2p' | 'ai-4p' | 'online';

interface RondaGameProps {
  mode: RondaMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalRondaState {
  phase: 'playing' | 'finished';
  playerCount: number;
  deck: SpanishCardDTO[];
  tableCards: SpanishCardDTO[];
  hands: SpanishCardDTO[][];
  captured: number[];
  bonus: number[];
  calls: ('Ronda (+1)' | 'Tringa (+5)' | null)[];
  lastThrownCard: SpanishCardDTO | null;
  lastThrownSeat: number | null;
  lastCaptureSeat: number | null;
  turnSeat: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
}

function dealThreeWithCalls(
  deck: SpanishCardDTO[],
  hands: SpanishCardDTO[][],
  bonus: number[],
  calls: ('Ronda (+1)' | 'Tringa (+5)' | null)[],
  playerCount: number
): string {
  const msgs: string[] = [];
  for (let s = 0; s < playerCount; s++) {
    hands[s] = [];
    for (let i = 0; i < 3; i++) {
      const c = deck.pop();
      if (c) hands[s].push(c);
    }
    const counts = new Map<number, number>();
    hands[s].forEach((c) => counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1));
    const maxSame = Math.max(0, ...counts.values());
    if (maxSame === 3) {
      bonus[s] += 5;
      calls[s] = 'Tringa (+5)';
      msgs.push(`${s === 0 ? '¡Cantas' : `¡Bot ${s} canta`} Tringa (+5)!`);
    } else if (maxSame === 2) {
      bonus[s] += 1;
      calls[s] = 'Ronda (+1)';
      msgs.push(`${s === 0 ? '¡Cantas' : `¡Bot ${s} canta`} Ronda (+1)!`);
    } else {
      calls[s] = null;
    }
  }
  return msgs.join(' ');
}

function createLocalRonda(playerCount: number): LocalRondaState {
  const deck = createSpanish40Deck();
  const tableCards: SpanishCardDTO[] = [];
  const used = new Set<number>();
  for (let i = deck.length - 1; i >= 0 && tableCards.length < 4; i--) {
    if (!used.has(deck[i].rank)) {
      used.add(deck[i].rank);
      tableCards.push(deck.splice(i, 1)[0]);
    }
  }
  const hands: SpanishCardDTO[][] = Array.from({ length: playerCount }, () => []);
  const bonus = Array(playerCount).fill(0);
  const calls: ('Ronda (+1)' | 'Tringa (+5)' | null)[] = Array(playerCount).fill(null);
  const dealMsg = dealThreeWithCalls(deck, hands, bonus, calls, playerCount);

  return {
    phase: 'playing',
    playerCount,
    deck,
    tableCards,
    hands,
    captured: Array(playerCount).fill(0),
    bonus,
    calls,
    lastThrownCard: null,
    lastThrownSeat: null,
    lastCaptureSeat: null,
    turnSeat: 0,
    winnerSeat: null,
    lastEventText: dealMsg || 'Tu turno. Empareja cartas de la mesa para capturar en cadena.',
  };
}

function totalRondaPts(captured: number, bonus: number, playerCount: number): number {
  const threshold = Math.floor(40 / playerCount);
  return bonus + Math.max(0, captured - threshold);
}

export const RondaGame: React.FC<RondaGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'ronda',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const localCount = mode === 'ai-4p' ? 4 : 2;
  const [local, setLocal] = useState<LocalRondaState>(() => createLocalRonda(localCount));
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: RondaPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'ronda'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    statsRecordedRef.current = false;
    if (mode !== 'online') setLocal(createLocalRonda(mode === 'ai-4p' ? 4 : 2));
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–4 jugadores)');
      else
        onMetaChange(
          `Mazo: ${onlineState.deckCount} · Tus pts: ${
            onlineState.players.find((p) => p.seat === online.room?.mySeat)?.points ?? 0
          }`
        );
    } else {
      onMetaChange(
        `Mazo: ${local.deck.length} · Tus pts: ${totalRondaPts(
          local.captured[0],
          local.bonus[0],
          local.playerCount
        )}`
      );
    }
  }, [local, mode, onMetaChange, online.room?.mySeat, onlineState]);

  const recordWin = (won: boolean, draw: boolean, score: number) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      ronda: {
        played: prev.ronda.played + 1,
        won: prev.ronda.won + (won ? 1 : 0),
        bestScore: Math.max(prev.ronda.bestScore, score),
      },
    }));
    onStatsChange(next);
    if (won) storageService.addXoin(20, 'Victoria en La Ronda');
    else if (draw) storageService.addXoin(5, 'Empate en La Ronda');
  };

  useEffect(() => {
    if (mode !== 'online' && local.phase === 'finished') {
      recordWin(local.winnerSeat === 0, local.winnerSeat === 'draw', local.captured[0] ?? 0);
    }
    if (mode === 'online' && onlineState?.phase === 'finished' && online.room) {
      const me = onlineState.players.find((p) => p.seat === online.room!.mySeat);
      recordWin(
        onlineState.winnerSeat === online.room.mySeat,
        onlineState.winnerSeat === 'draw',
        me?.capturedCount ?? 0
      );
    }
  }, [local.phase, local.winnerSeat, local.captured, mode, onlineState, online.room]);

  const playLocalRondaCard = (seat: number, cardId: string) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat) return prev;
      const deck = [...prev.deck];
      const hands = prev.hands.map((h) => [...h]);
      const captured = [...prev.captured];
      const bonus = [...prev.bonus];
      const calls = [...prev.calls];
      const idx = hands[seat].findIndex((c) => c.id === cardId);
      if (idx < 0) return prev;
      const [played] = hands[seat].splice(idx, 1);

      const res = resolveRondaPlay(
        prev.tableCards,
        played,
        prev.lastThrownCard,
        prev.lastThrownSeat,
        seat
      );
      let tableCards = res.nextTable;
      let lastCapSeat = prev.lastCaptureSeat;
      let eventMsg = `${seat === 0 ? 'Tiraste' : `Bot ${seat} tiró`} ${spanishRankLabel(played.rank)}.`;

      if (res.captured.length > 0) {
        lastCapSeat = seat;
        captured[seat] += res.captured.length;
        const extras: string[] = [];
        if (res.caida) {
          bonus[seat] += 1;
          extras.push('¡Caída +1!');
        }
        if (res.mesaLimpia) {
          bonus[seat] += 1;
          extras.push('¡Mesa Limpia +1!');
        }
        eventMsg = `${seat === 0 ? 'Recogiste' : `Bot ${seat} recogió`} ${res.captured.length} cartas. ${extras.join(' ')}`.trim();
      }

      const anyLeft = hands.some((h) => h.length > 0);
      let phase: 'playing' | 'finished' = prev.phase;
      let winnerSeat = prev.winnerSeat;

      if (!anyLeft) {
        if (deck.length >= prev.playerCount * 3) {
          const dealMsg = dealThreeWithCalls(deck, hands, bonus, calls, prev.playerCount);
          if (dealMsg) eventMsg += ` ${dealMsg}`;
        } else {
          if (lastCapSeat !== null && tableCards.length > 0) {
            captured[lastCapSeat] += tableCards.length;
            tableCards = [];
          }
          phase = 'finished';
          let best = -1;
          let winners: number[] = [];
          for (let s = 0; s < prev.playerCount; s++) {
            const p = totalRondaPts(captured[s], bonus[s], prev.playerCount);
            if (p > best) {
              best = p;
              winners = [s];
            } else if (p === best) {
              winners.push(s);
            }
          }
          winnerSeat = winners.length === 1 ? winners[0] : 'draw';
          eventMsg =
            winnerSeat === 'draw'
              ? `¡Empate a ${best} puntos!`
              : `${winnerSeat === 0 ? '¡Ganaste' : `Bot ${winnerSeat} ganó`} La Ronda con ${best} pts!`;
        }
      }

      return {
        ...prev,
        phase,
        deck,
        tableCards,
        hands,
        captured,
        bonus,
        calls,
        lastThrownCard: res.nextLastThrownCard,
        lastThrownSeat: res.nextLastThrownSeat,
        lastCaptureSeat: lastCapSeat,
        turnSeat: (seat + 1) % prev.playerCount,
        winnerSeat,
        lastEventText: eventMsg,
      };
    });
  };

  useEffect(() => {
    if (mode === 'online' || local.phase !== 'playing' || local.turnSeat === 0) return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      const hand = local.hands[seat];
      if (hand.length === 0) return;
      // Pick card maximizing captures
      let bestCard = hand[0];
      let bestGain = -1;
      for (const c of hand) {
        const res = resolveRondaPlay(
          local.tableCards,
          c,
          local.lastThrownCard,
          local.lastThrownSeat,
          seat
        );
        const score = res.captured.length + (res.caida ? 3 : 0) + (res.mesaLimpia ? 3 : 0);
        if (score > bestGain) {
          bestGain = score;
          bestCard = c;
        }
      }
      playLocalRondaCard(seat, bestCard.id);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  const rondaTimer = useTurnTimer({
    enabled: mode !== 'online' && local.phase === 'playing',
    isTurnActive: local.phase === 'playing' && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${local.hands[0]?.length ?? 0}-${local.deck.length}-${local.tableCards.length}`,
    durationSec: 60,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode === 'online' || local.phase !== 'playing' || local.turnSeat !== 0) return;
      if (local.hands[0].length > 0) {
        soundService.step();
        playLocalRondaCard(0, local.hands[0][0].id);
      }
    },
    onForfeit: () => {
      if (mode === 'online' || local.phase !== 'playing') return;
      soundService.error();
      setLocal((prev) =>
        prev.phase !== 'playing'
          ? prev
          : {
              ...prev,
              phase: 'finished',
              winnerSeat: 1,
              lastEventText: '2 turnos sin jugar · Victoria para la IA.',
            }
      );
    },
  });

  if (mode === 'online') {
    if (
      !online.room ||
      !onlineState ||
      onlineState.phase === 'waiting' ||
      online.room.playerCount < online.room.minPlayers
    ) {
      return (
        <OnlineRoomLobby
          gameId="ronda"
          gameName="La Ronda Española"
          subtitle="Sala temporal para 2–4 jugadores · Rondas, Caídas y Mesas Limpias"
          connState={online.connState}
          room={online.room}
          errorMsg={online.errorMsg}
          onCreateRoom={online.createRoom}
          onJoinRoom={online.joinRoom}
          onLeaveRoom={online.leaveRoom}
          onStartRoom={online.startRoom}
        />
      );
    }

    const mySeat = online.room.mySeat;
    const isMyTurn = onlineState.phase === 'playing' && onlineState.turnSeat === mySeat;

    return (
      <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-2 p-1.5 sm:p-2 overflow-hidden">
        <OnlineRoomBar
          gameId="ronda"
          gameName="La Ronda Española"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />
        {onlineState.phase === 'finished' && (
          <div className="shrink-0 flex justify-center">
            <button
              type="button"
              disabled={onlineState.myRematchVoted}
              onClick={() => online.sendAction({ type: 'room:rematch' })}
              className="min-h-[40px] px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {onlineState.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/${onlineState.players.length})`
                : `Revancha (${onlineState.rematchVotes}/${onlineState.players.length})`}
            </button>
          </div>
        )}

        <div className={`shrink-0 grid ${onlineState.players.length <= 2 ? 'grid-cols-2' : 'grid-cols-4'} gap-1.5`}>
          {onlineState.players.map((p) => (
            <div
              key={p.seat}
              className={`rounded-xl border px-2 py-1.5 text-center text-xs ${
                onlineState.turnSeat === p.seat && onlineState.phase === 'playing'
                  ? 'border-neutral-900 dark:border-white bg-neutral-100 dark:bg-neutral-800'
                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900'
              }`}
            >
              <div className="font-bold text-neutral-900 dark:text-white truncate">
                J{p.seat + 1} {p.seat === mySeat ? '(Tú)' : ''}
              </div>
              <div className="text-[11px] font-mono-tabular text-neutral-500 dark:text-neutral-400">
                {p.points} pts · {p.capturedCount} rec.
              </div>
              {p.lastCall && (
                <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  {p.lastCall}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex-1 min-h-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
          <div className="text-xs font-medium text-neutral-600 dark:text-neutral-300 text-center line-clamp-2">
            {onlineState.lastEventText}
          </div>
          {onlineState.tableCards.length > 0 ? (
            <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2 overflow-y-auto native-scroll py-0.5">
              {onlineState.tableCards.map((c) => (
                <SpanishCardView
                  key={c.id}
                  card={c}
                  compact
                  highlighted={onlineState.lastThrownCard?.id === c.id}
                />
              ))}
            </div>
          ) : (
            <div className="h-20 flex items-center justify-center text-xs text-neutral-400 border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl px-6">
              Mesa vacía — ¡Mesa limpia!
            </div>
          )}
        </div>

        {onlineState.phase === 'playing' && (
          <div className="shrink-0 flex flex-wrap justify-center gap-2 pb-0.5">
            {onlineState.myHand.map((card) => (
              <SpanishCardView
                key={card.id}
                card={card}
                disabled={!isMyTurn}
                highlighted={onlineState.tableCards.some((t) => t.rank === card.rank)}
                onClick={() => {
                  if (!isMyTurn) return;
                  soundService.tap();
                  online.sendAction({ type: 'ronda:play', cardId: card.id });
                }}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // VS IA
  const isMyTurn = local.phase === 'playing' && local.turnSeat === 0;

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-2 p-1.5 sm:p-2 overflow-hidden">
      <div className={`shrink-0 grid ${local.playerCount === 2 ? 'grid-cols-2' : 'grid-cols-4'} gap-1.5`}>
        {local.hands.map((_, s) => (
          <div
            key={s}
            className={`rounded-xl border px-2 py-1.5 text-center text-xs ${
              local.turnSeat === s && local.phase === 'playing'
                ? 'border-neutral-900 dark:border-white bg-neutral-100 dark:bg-neutral-800'
                : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900'
            }`}
          >
            <div className="font-bold text-neutral-900 dark:text-white">
              {s === 0 ? 'Tú' : `Bot ${s}`}
            </div>
            <div className="text-[11px] font-mono-tabular text-neutral-500 dark:text-neutral-400">
              {totalRondaPts(local.captured[s], local.bonus[s], local.playerCount)} pts ·{' '}
              {local.captured[s]} rec.
            </div>
            {local.calls[s] && (
              <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                {local.calls[s]}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="shrink-0">
        <TurnTimerBar timer={rondaTimer} label="Tu turno" compact />
      </div>

      <div className="flex-1 min-h-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
        <div className="text-xs font-medium text-neutral-600 dark:text-neutral-300 text-center line-clamp-2">
          {local.lastEventText}
        </div>
        {local.tableCards.length > 0 ? (
          <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2 overflow-y-auto native-scroll py-0.5">
            {local.tableCards.map((c) => (
              <SpanishCardView
                key={c.id}
                card={c}
                compact
                highlighted={local.lastThrownCard?.id === c.id}
              />
            ))}
          </div>
        ) : (
          <div className="h-20 flex items-center justify-center text-xs text-neutral-400 border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl px-6">
            Mesa limpia
          </div>
        )}
      </div>

      {local.phase === 'playing' ? (
        <div className="shrink-0 flex flex-wrap justify-center gap-2 pb-0.5">
          {local.hands[0].map((card) => (
            <SpanishCardView
              key={card.id}
              card={card}
              disabled={!isMyTurn}
              highlighted={local.tableCards.some((t) => t.rank === card.rank)}
              onClick={() => {
                if (!isMyTurn) return;
                soundService.tap();
                playLocalRondaCard(0, card.id);
              }}
            />
          ))}
        </div>
      ) : (
        <div className="shrink-0 flex justify-center pb-0.5">
          <button
            type="button"
            onClick={() => {
              statsRecordedRef.current = false;
              setRoundNonce((n) => n + 1);
              setLocal(createLocalRonda(localCount));
            }}
            className="min-h-[42px] px-5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-sm font-semibold cursor-pointer"
          >
            Nueva partida
          </button>
        </div>
      )}
    </div>
  );
};
