import React, { useEffect, useRef, useState } from 'react';
import {
  SPANISH_RANKS,
  createSpanish40Deck,
  sortPresidenteHand,
  spanishRankLabel,
} from '../../../server/cardGamesLogic';
import type { MentirosoPublicState, SpanishCardDTO } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { SpanishCardView } from '../../components/SpanishCardView';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type MentirosoMode = 'ai-4p' | 'online';

interface MentirosoGameProps {
  mode: MentirosoMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalMentirosoState {
  phase: 'playing' | 'finished';
  hands: SpanishCardDTO[][];
  pile: SpanishCardDTO[];
  lastPlayedCards: SpanishCardDTO[];
  lastPlaySeat: number | null;
  declaredRank: number | null;
  pendingWinnerSeat: number | null;
  turnSeat: number;
  revealed: {
    accuser: number;
    target: number;
    wasLiar: boolean;
    cards: SpanishCardDTO[];
  } | null;
  winnerSeat: number | null;
  lastEventText: string;
}

function createLocalMentiroso(): LocalMentirosoState {
  const deck = createSpanish40Deck();
  const hands: SpanishCardDTO[][] = [[], [], [], []];
  deck.forEach((c, idx) => hands[idx % 4].push(c));
  for (let i = 0; i < 4; i++) hands[i] = sortPresidenteHand(hands[i]);
  return {
    phase: 'playing',
    hands,
    pile: [],
    lastPlayedCards: [],
    lastPlaySeat: null,
    declaredRank: null,
    pendingWinnerSeat: null,
    turnSeat: 0,
    revealed: null,
    winnerSeat: null,
    lastEventText: 'Tu turno: elige 1–3 cartas y declara un número (puedes mentir).',
  };
}

export const MentirosoGame: React.FC<MentirosoGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'mentiroso',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const [local, setLocal] = useState<LocalMentirosoState>(() => createLocalMentiroso());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [claimedRank, setClaimedRank] = useState<number>(1);
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: MentirosoPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'mentiroso'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    setSelectedIds([]);
    statsRecordedRef.current = false;
    if (mode === 'ai-4p') setLocal(createLocalMentiroso());
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–6 jugadores)');
      else
        onMetaChange(
          `Montón: ${onlineState.pileCount} · ${
            onlineState.currentDeclaredRank
              ? `Declara: ${spanishRankLabel(onlineState.currentDeclaredRank)}`
              : 'Mesa libre'
          }`
        );
    } else {
      onMetaChange(
        local.phase === 'finished'
          ? `Ganador: ${local.winnerSeat === 0 ? 'Tú' : `Bot ${local.winnerSeat}`}`
          : `Montón: ${local.pile.length} · Tus cartas: ${local.hands[0].length}`
      );
    }
  }, [local, mode, onMetaChange, onlineState]);

  const recordWin = (won: boolean) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      mentiroso: {
        played: prev.mentiroso.played + 1,
        won: prev.mentiroso.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (won) {
      storageService.addXoin(20, 'Victoria en El Mentiroso');
    }
  };

  useEffect(() => {
    if (mode === 'ai-4p' && local.phase === 'finished') {
      recordWin(local.winnerSeat === 0);
    }
    if (mode === 'online' && onlineState?.phase === 'finished' && online.room) {
      recordWin(onlineState.winnerSeat === online.room.mySeat);
    }
  }, [local.phase, local.winnerSeat, mode, onlineState, online.room]);

  const callLocalLiar = (accuserSeat: number) => {
    setLocal((prev) => {
      if (
        prev.phase !== 'playing' ||
        prev.lastPlaySeat === null ||
        prev.lastPlaySeat === accuserSeat ||
        prev.lastPlayedCards.length === 0
      ) {
        return prev;
      }
      const targetSeat = prev.lastPlaySeat;
      const wasLiar = prev.lastPlayedCards.some((c) => c.rank !== prev.declaredRank);
      const loser = wasLiar ? targetSeat : accuserSeat;
      const hands = prev.hands.map((h) => [...h]);
      hands[loser] = sortPresidenteHand([...hands[loser], ...prev.pile]);

      if (!wasLiar && prev.pendingWinnerSeat === targetSeat) {
        return {
          ...prev,
          phase: 'finished',
          hands,
          pile: [],
          lastPlayedCards: [],
          lastPlaySeat: null,
          declaredRank: null,
          winnerSeat: targetSeat,
          revealed: {
            accuser: accuserSeat,
            target: targetSeat,
            wasLiar: false,
            cards: prev.lastPlayedCards,
          },
          lastEventText: `${targetSeat === 0 ? '¡Decías la verdad y ganaste!' : `Bot ${targetSeat} decía la verdad y ganó.`}`,
        };
      }

      const nextTurn = wasLiar ? accuserSeat : targetSeat;
      return {
        ...prev,
        hands,
        pile: [],
        lastPlayedCards: [],
        lastPlaySeat: null,
        declaredRank: null,
        pendingWinnerSeat: null,
        turnSeat: nextTurn,
        revealed: {
          accuser: accuserSeat,
          target: targetSeat,
          wasLiar,
          cards: prev.lastPlayedCards,
        },
        lastEventText: wasLiar
          ? `¡Mentía! ${targetSeat === 0 ? 'Te llevas' : `Bot ${targetSeat} se lleva`} el montón.`
          : `¡Decía la verdad! ${accuserSeat === 0 ? 'Te llevas' : `Bot ${accuserSeat} se lleva`} el montón.`,
      };
    });
  };

  const playLocalCards = (seat: number, cards: SpanishCardDTO[], rankIfOpen?: number) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat) return prev;
      if (prev.pendingWinnerSeat !== null && prev.pendingWinnerSeat !== seat) {
        return {
          ...prev,
          phase: 'finished',
          winnerSeat: prev.pendingWinnerSeat,
          lastEventText: `${prev.pendingWinnerSeat === 0 ? '¡Ganaste!' : `Bot ${prev.pendingWinnerSeat} ganó`}`,
        };
      }
      const rank = prev.declaredRank ?? rankIfOpen ?? cards[0].rank;
      const playedIds = new Set(cards.map((c) => c.id));
      const hands = prev.hands.map((h) => [...h]);
      hands[seat] = hands[seat].filter((c) => !playedIds.has(c.id));
      const pending = hands[seat].length === 0 ? seat : null;
      const nextTurn = (seat + 1) % 4;
      return {
        ...prev,
        hands,
        pile: [...prev.pile, ...cards],
        lastPlayedCards: cards,
        lastPlaySeat: seat,
        declaredRank: rank,
        pendingWinnerSeat: pending,
        turnSeat: nextTurn,
        revealed: null,
        lastEventText:
          pending !== null
            ? `${seat === 0 ? 'Jugaste tus últimas cartas' : `Bot ${seat} jugó sus últimas cartas`} (${spanishRankLabel(rank)}).`
            : `${seat === 0 ? 'Tiraste' : `Bot ${seat} tiró`} ${cards.length}x "${spanishRankLabel(rank)}".`,
      };
    });
  };

  // Bot turn scheduler
  useEffect(() => {
    if (mode !== 'ai-4p' || local.phase !== 'playing' || local.turnSeat === 0) return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      // Decide whether to accuse previous player
      const shouldCall =
        local.lastPlaySeat !== null &&
        local.lastPlaySeat !== seat &&
        (local.pendingWinnerSeat !== null ||
          local.lastPlayedCards.length >= 3 ||
          (local.pile.length >= 6 && Math.random() < 0.28));

      if (shouldCall) {
        callLocalLiar(seat);
        return;
      }

      const hand = local.hands[seat];
      if (local.declaredRank === null) {
        // Open cleanly with most abundant rank
        const byRank = new Map<number, SpanishCardDTO[]>();
        for (const c of hand) {
          const arr = byRank.get(c.rank) ?? [];
          arr.push(c);
          byRank.set(c.rank, arr);
        }
        const bestGroup = [...byRank.values()].sort((a, b) => b.length - a.length)[0];
        playLocalCards(seat, bestGroup.slice(0, 3), bestGroup[0].rank);
      } else {
        const matching = hand.filter((c) => c.rank === local.declaredRank);
        if (matching.length > 0) {
          playLocalCards(seat, matching.slice(0, 3));
        } else {
          // Bluff 1 or 2 cards
          const count = Math.random() < 0.72 || hand.length === 1 ? 1 : 2;
          playLocalCards(seat, hand.slice(0, count));
        }
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  const mentirosoTimer = useTurnTimer({
    enabled: mode === 'ai-4p' && local.phase === 'playing',
    isTurnActive: local.phase === 'playing' && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${local.hands[0]?.length ?? 0}-${local.pile.length}-${local.declaredRank ?? 'n'}`,
    durationSec: 70,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode !== 'ai-4p' || local.phase !== 'playing' || local.turnSeat !== 0) return;
      setSelectedIds([]);
      soundService.step();
      if (local.hands[0].length > 0) {
        const c = local.hands[0][0];
        playLocalCards(0, [c], local.declaredRank ?? c.rank);
      }
    },
    onForfeit: () => {
      if (mode !== 'ai-4p' || local.phase !== 'playing') return;
      setSelectedIds([]);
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
          gameId="mentiroso"
          gameName="El Mentiroso"
          subtitle="Sala temporal para 2–6 jugadores · Farolea sin que te pillen"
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
    const canCall =
      onlineState.phase === 'playing' &&
      onlineState.lastPlaySeat !== null &&
      onlineState.lastPlaySeat !== mySeat &&
      onlineState.pileCount > 0;

    return (
      <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-2 overflow-hidden">
        <OnlineRoomBar
          gameId="mentiroso"
          gameName="El Mentiroso"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />
        {onlineState.phase === 'finished' && (
          <div className="shrink-0 flex justify-center">
            <button
              type="button"
              disabled={onlineState.myRematchVoted}
              onClick={() => online.sendAction({ type: 'room:rematch' })}
              className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {onlineState.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/${onlineState.players.length})`
                : `Revancha (${onlineState.rematchVotes}/${onlineState.players.length})`}
            </button>
          </div>
        )}

        <div className="shrink-0 grid grid-cols-3 sm:grid-cols-6 gap-1">
          {onlineState.players.map((p) => (
            <div
              key={p.seat}
              className={`rounded-xl border px-2 py-1 text-center text-xs ${
                onlineState.turnSeat === p.seat && onlineState.phase === 'playing'
                  ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                  : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
              }`}
            >
              <div className="font-bold text-[var(--md-on-surface)] truncate">
                J{p.seat + 1} {p.seat === mySeat ? '(Tú)' : ''}
              </div>
              <div className="text-[11px] font-mono-tabular text-[var(--md-on-surface-variant)]">
                {p.cardCount}c
              </div>
            </div>
          ))}
        </div>

        <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 sm:p-3 flex flex-col items-center justify-center gap-2 text-center overflow-hidden">
          <div className="text-xs font-medium text-[var(--md-on-surface-variant)] line-clamp-2">
            {onlineState.lastEventText}
          </div>
          <div className="flex flex-wrap justify-center gap-2 text-xs">
            <div className="rounded-lg border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] px-2.5 py-1.5 font-mono-tabular">
              Montón: <strong className="text-[var(--md-on-surface)]">{onlineState.pileCount}</strong>
            </div>
            <div className="rounded-lg border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] px-2.5 py-1.5">
              Valor declarado:{' '}
              <strong className="text-[var(--md-on-surface)]">
                {onlineState.currentDeclaredRank
                  ? spanishRankLabel(onlineState.currentDeclaredRank)
                  : 'Libre'}
              </strong>
            </div>
          </div>

          {onlineState.revealedLastPlay && (
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                Cartas destapadas
              </span>
              <div className="flex gap-1 flex-wrap justify-center">
                {onlineState.revealedLastPlay.cards.map((c) => (
                  <SpanishCardView key={c.id} card={c} compact />
                ))}
              </div>
            </div>
          )}

          {canCall && (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'mentiroso:call' });
              }}
              className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              ¡Mentiroso! (Levantar última jugada)
            </button>
          )}
        </div>

        {onlineState.phase === 'playing' && (
          <div className="shrink-0 flex flex-col gap-1.5">
            {isMyTurn && onlineState.currentDeclaredRank === null && (
              <div className="flex flex-wrap justify-center gap-1 items-center">
                <span className="text-[11px] text-[var(--md-on-surface-variant)] mr-1">Declarar:</span>
                {SPANISH_RANKS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setClaimedRank(r)}
                    className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      claimedRank === r
                        ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                        : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {spanishRankLabel(r)}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1 max-h-[152px] land:max-h-none overflow-y-auto land:overflow-y-hidden native-scroll py-0.5">
              {onlineState.myHand.map((card) => (
                <SpanishCardView
                  key={card.id}
                  card={card}
                  compact
                  selected={selectedIds.includes(card.id)}
                  disabled={!isMyTurn}
                  onClick={() =>
                    setSelectedIds((prev) =>
                      prev.includes(card.id)
                        ? prev.filter((id) => id !== card.id)
                        : prev.length < 3
                          ? [...prev, card.id]
                          : prev
                    )
                  }
                />
              ))}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                disabled={!isMyTurn || selectedIds.length === 0 || selectedIds.length > 3}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({
                    type: 'mentiroso:play',
                    cardIds: selectedIds,
                    claimedRank: onlineState.currentDeclaredRank ?? claimedRank,
                  });
                  setSelectedIds([]);
                }}
                className="min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                Jugar boca abajo ({selectedIds.length}/3)
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // VS IA 4P
  const myHand = local.hands[0];
  const isMyTurn = local.phase === 'playing' && local.turnSeat === 0;
  const canCall =
    local.phase === 'playing' &&
    local.lastPlaySeat !== null &&
    local.lastPlaySeat !== 0 &&
    local.pile.length > 0;

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-2 overflow-hidden">
      <div className="shrink-0 grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((s) => (
          <div
            key={s}
            className={`rounded-xl border px-2 py-1 text-center text-xs ${
              local.turnSeat === s && local.phase === 'playing'
                ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
            }`}
          >
            <div className="font-bold text-[var(--md-on-surface)]">
              {s === 0 ? 'Tú' : `Bot ${s}`}
            </div>
            <div className="text-[11px] font-mono-tabular text-[var(--md-on-surface-variant)]">
              {local.hands[s].length} cartas
            </div>
          </div>
        ))}
      </div>

      <div className="shrink-0">
        <TurnTimerBar timer={mentirosoTimer} label="Tu turno" compact />
      </div>

      <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 sm:p-3 flex flex-col items-center justify-center gap-2 text-center overflow-hidden">
        <div className="text-xs font-medium text-[var(--md-on-surface-variant)] line-clamp-2">
          {local.lastEventText}
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-xs">
          <div className="rounded-lg border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] px-2.5 py-1.5 font-mono-tabular">
            Montón: <strong className="text-[var(--md-on-surface)]">{local.pile.length}</strong>
          </div>
          <div className="rounded-lg border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] px-2.5 py-1.5">
            Se juega a:{' '}
            <strong className="text-[var(--md-on-surface)]">
              {local.declaredRank ? spanishRankLabel(local.declaredRank) : 'Libre'}
            </strong>
          </div>
        </div>

        {local.revealed && (
          <div className="flex gap-1 flex-wrap justify-center">
            {local.revealed.cards.map((c) => (
              <SpanishCardView key={c.id} card={c} compact />
            ))}
          </div>
        )}

        {canCall && (
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              callLocalLiar(0);
            }}
            className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            ¡Mentiroso!
          </button>
        )}
      </div>

      {local.phase === 'playing' ? (
        <div className="shrink-0 flex flex-col gap-1.5">
          {isMyTurn && local.declaredRank === null && (
            <div className="flex flex-wrap justify-center gap-1 items-center">
              <span className="text-[11px] text-[var(--md-on-surface-variant)] mr-1">Declarar:</span>
              {SPANISH_RANKS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setClaimedRank(r)}
                  className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    claimedRank === r
                      ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                      : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {spanishRankLabel(r)}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1 max-h-[152px] land:max-h-none overflow-y-auto land:overflow-y-hidden native-scroll py-0.5">
            {myHand.map((card) => (
              <SpanishCardView
                key={card.id}
                card={card}
                compact
                selected={selectedIds.includes(card.id)}
                disabled={!isMyTurn}
                onClick={() =>
                  setSelectedIds((prev) =>
                    prev.includes(card.id)
                      ? prev.filter((id) => id !== card.id)
                      : prev.length < 3
                        ? [...prev, card.id]
                        : prev
                  )
                }
              />
            ))}
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              disabled={!isMyTurn || selectedIds.length === 0}
              onClick={() => {
                soundService.tap();
                const chosen = myHand.filter((c) => selectedIds.includes(c.id));
                setSelectedIds([]);
                playLocalCards(0, chosen, local.declaredRank ?? claimedRank);
              }}
              className="min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              Jugar ({selectedIds.length}/3)
            </button>
          </div>
        </div>
      ) : (
        <div className="shrink-0 flex justify-center">
          <button
            type="button"
            onClick={() => {
              statsRecordedRef.current = false;
              setRoundNonce((n) => n + 1);
              setLocal(createLocalMentiroso());
            }}
            className="min-h-[42px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-sm font-semibold cursor-pointer"
          >
            Nueva partida
          </button>
        </div>
      )}
    </div>
  );
};
