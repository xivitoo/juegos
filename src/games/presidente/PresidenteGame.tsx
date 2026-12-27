import React, { useEffect, useRef, useState } from 'react';
import {
  canPlayPresidenteCards,
  createSpanish40Deck,
  sortPresidenteHand,
  spanishRankLabel,
} from '../../../server/cardGamesLogic';
import type { PresidentePublicState, SpanishCardDTO } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { SpanishCardView } from '../../components/SpanishCardView';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type PresidenteMode = 'ai-4p' | 'online';

interface PresidenteGameProps {
  mode: PresidenteMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalPresidenteState {
  phase: 'playing' | 'finished';
  hands: SpanishCardDTO[][];
  passed: boolean[];
  finishOrder: number[];
  turnSeat: number;
  tableRank: number | null;
  tableCount: number;
  tableCards: SpanishCardDTO[];
  lastPlayerSeat: number | null;
  lastEventText: string;
}

function createLocalPresidente(): LocalPresidenteState {
  const deck = createSpanish40Deck();
  const hands: SpanishCardDTO[][] = [[], [], [], []];
  deck.forEach((c, i) => hands[i % 4].push(c));
  let starter = 0;
  for (let s = 0; s < 4; s++) {
    hands[s] = sortPresidenteHand(hands[s]);
    if (hands[s].some((c) => c.suit === 'oros' && c.rank === 3)) starter = s;
  }
  return {
    phase: 'playing',
    hands,
    passed: [false, false, false, false],
    finishOrder: [],
    turnSeat: starter,
    tableRank: null,
    tableCount: 0,
    tableCards: [],
    lastPlayerSeat: null,
    lastEventText:
      starter === 0
        ? 'Tienes el 3 de Oros. ¡Empiezas abriendo mesa!'
        : `Bot ${starter} tiene el 3 de Oros y abre mesa.`,
  };
}

function roleTitle(pos: number | null, total: number): string {
  if (pos === null) return '';
  if (pos === 0) return 'Presidente';
  if (pos === total - 1) return 'Culo';
  if (total >= 4 && pos === 1) return 'Vicepres.';
  if (total >= 4 && pos === total - 2) return 'Viceculo';
  return `${pos + 1}º`;
}

function nextLocalSeat(st: LocalPresidenteState, from: number, ignorePassed = false): number {
  for (let i = 1; i <= 4; i++) {
    const s = (from + i) % 4;
    if (st.hands[s].length === 0) continue;
    if (!ignorePassed && st.passed[s]) continue;
    return s;
  }
  return from;
}

function findBotPresidentePlay(
  hand: SpanishCardDTO[],
  tableRank: number | null,
  tableCount: number
): SpanishCardDTO[] | null {
  const groups = new Map<number, SpanishCardDTO[]>();
  for (const c of hand) {
    const arr = groups.get(c.rank) ?? [];
    arr.push(c);
    groups.set(c.rank, arr);
  }
  const orderedGroups = [...groups.values()];
  if (tableRank === null) {
    // Lead with lowest rank (play pairs/triples if low to shed faster)
    const nonTwos = orderedGroups.filter((g) => g[0].rank !== 2);
    return nonTwos.length > 0 ? nonTwos[0] : orderedGroups[0] ?? null;
  }
  // Find lowest valid non-2 group matching count
  for (const g of orderedGroups) {
    if (g[0].rank === 2) continue;
    if (g.length >= tableCount) {
      const slice = g.slice(0, tableCount);
      if (canPlayPresidenteCards(slice, tableRank, tableCount)) return slice;
    }
  }
  // Use 2 only if few cards left or table is Ace/King
  const twos = groups.get(2);
  if (twos && (hand.length <= 4 || tableRank === 1 || tableRank === 12)) {
    const need = Math.max(1, tableCount - 1);
    if (twos.length >= need) return twos.slice(0, need);
  }
  return null;
}

export const PresidenteGame: React.FC<PresidenteGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'presidente',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const [local, setLocal] = useState<LocalPresidenteState>(() => createLocalPresidente());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: PresidentePublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'presidente'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    setSelectedIds([]);
    statsRecordedRef.current = false;
    if (mode === 'ai-4p') {
      setLocal(createLocalPresidente());
    }
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–6 jugadores)');
      else onMetaChange(`Turno J${onlineState.turnSeat + 1} · ${onlineState.players.length} jugadores`);
    } else {
      const finished = local.phase === 'finished';
      onMetaChange(
        finished
          ? `Fin · Tú: ${roleTitle(local.finishOrder.indexOf(0), 4)}`
          : `Tus cartas: ${local.hands[0].length} · Turno: ${local.turnSeat === 0 ? 'Tú' : `Bot ${local.turnSeat}`}`
      );
    }
  }, [local, mode, onMetaChange, onlineState]);

  const recordWin = (won: boolean, xoinReward: number) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      presidente: {
        played: prev.presidente.played + 1,
        won: prev.presidente.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (xoinReward > 0) {
      storageService.addXoin(xoinReward, 'Podio en El Presidente');
    }
  };

  useEffect(() => {
    if (mode === 'ai-4p' && local.phase === 'finished') {
      const rank = local.finishOrder.indexOf(0);
      recordWin(rank === 0, rank === 0 ? 25 : rank === 1 ? 10 : 0);
    }
    if (mode === 'online' && onlineState?.phase === 'finished' && online.room) {
      const rank = onlineState.finishOrder.indexOf(online.room.mySeat);
      const reward = rank === 0 ? 25 : rank === 1 && onlineState.players.length >= 3 ? 10 : 0;
      recordWin(rank === 0, reward);
    }
  }, [local.phase, local.finishOrder, mode, onlineState, online.room]);

  const applyLocalMove = (seat: number, cards: SpanishCardDTO[] | null) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat) return prev;
      const hands = prev.hands.map((h) => [...h]);
      const passed = [...prev.passed];
      const finishOrder = [...prev.finishOrder];

      if (!cards) {
        passed[seat] = true;
        const remaining = [0, 1, 2, 3].filter((s) => hands[s].length > 0 && !passed[s]);
        if (remaining.length === 0 || (remaining.length === 1 && remaining[0] === prev.lastPlayerSeat)) {
          const opener =
            prev.lastPlayerSeat !== null && hands[prev.lastPlayerSeat].length > 0
              ? prev.lastPlayerSeat
              : nextLocalSeat(prev, seat, true);
          return {
            ...prev,
            passed: [false, false, false, false],
            tableRank: null,
            tableCount: 0,
            tableCards: [],
            lastPlayerSeat: null,
            turnSeat: opener,
            lastEventText: `Baza cerrada. Abre ${opener === 0 ? 'Tú' : `Bot ${opener}`}.`,
          };
        }
        const nextTurn = nextLocalSeat({ ...prev, hands, passed }, seat, false);
        return {
          ...prev,
          passed,
          turnSeat: nextTurn,
          lastEventText: `${seat === 0 ? 'Pasaste' : `Bot ${seat} pasó`}.`,
        };
      }

      const playedSet = new Set(cards.map((c) => c.id));
      hands[seat] = hands[seat].filter((c) => !playedSet.has(c.id));
      const finishedNow = hands[seat].length === 0;
      if (finishedNow && !finishOrder.includes(seat)) finishOrder.push(seat);

      const stillPlaying = [0, 1, 2, 3].filter((s) => hands[s].length > 0);
      if (stillPlaying.length <= 1) {
        for (const s of stillPlaying) {
          if (!finishOrder.includes(s)) finishOrder.push(s);
        }
        return {
          ...prev,
          phase: 'finished',
          hands,
          finishOrder,
          tableCards: cards,
          lastEventText: `Partida terminada. Presidente: ${
            finishOrder[0] === 0 ? '¡Tú!' : `Bot ${finishOrder[0]}`
          }`,
        };
      }

      const rank = cards[0].rank;
      if (rank === 2) {
        const nextTurn = finishedNow ? nextLocalSeat({ ...prev, hands, passed }, seat, true) : seat;
        return {
          ...prev,
          hands,
          passed: [false, false, false, false],
          finishOrder,
          tableRank: null,
          tableCount: 0,
          tableCards: [],
          lastPlayerSeat: null,
          turnSeat: nextTurn,
          lastEventText: `${seat === 0 ? 'Tiraste' : `Bot ${seat} tiró`} 2 y limpió la mesa.`,
        };
      }

      const nextCandidates = [0, 1, 2, 3].filter(
        (s) => hands[s].length > 0 && !passed[s] && s !== seat
      );
      if (nextCandidates.length === 0) {
        const nextTurn = finishedNow ? nextLocalSeat({ ...prev, hands, passed }, seat, true) : seat;
        return {
          ...prev,
          hands,
          passed: [false, false, false, false],
          finishOrder,
          tableRank: null,
          tableCount: 0,
          tableCards: [],
          lastPlayerSeat: null,
          turnSeat: nextTurn,
          lastEventText: `${seat === 0 ? 'Ganas' : `Bot ${seat} gana`} la baza.`,
        };
      }

      const nextTurn = nextLocalSeat({ ...prev, hands, passed }, seat, false);
      return {
        ...prev,
        hands,
        finishOrder,
        tableRank: rank,
        tableCount: cards.length,
        tableCards: cards,
        lastPlayerSeat: seat,
        turnSeat: nextTurn,
        lastEventText: `${seat === 0 ? 'Jugaste' : `Bot ${seat} jugó`} ${cards.length}x ${spanishRankLabel(rank)}.`,
      };
    });
  };

  // Bot turn scheduler
  useEffect(() => {
    if (mode !== 'ai-4p' || local.phase !== 'playing' || local.turnSeat === 0) return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      const play = findBotPresidentePlay(local.hands[seat], local.tableRank, local.tableCount);
      applyLocalMove(seat, play);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  const presidenteTimer = useTurnTimer({
    enabled: mode === 'ai-4p' && local.phase === 'playing',
    isTurnActive: local.phase === 'playing' && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${local.hands[0]?.length ?? 0}-${local.tableRank ?? 'n'}-${local.tableCount}-${local.passed.join(',')}`,
    durationSec: 70,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode !== 'ai-4p' || local.phase !== 'playing' || local.turnSeat !== 0) return;
      setSelectedIds([]);
      soundService.step();
      if (local.tableRank !== null) {
        applyLocalMove(0, null);
      } else {
        const autoCards = findBotPresidentePlay(local.hands[0], null, 0);
        if (autoCards && autoCards.length > 0) applyLocalMove(0, autoCards);
        else if (local.hands[0].length > 0) applyLocalMove(0, [local.hands[0][0]]);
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
              finishOrder: [1, 2, 3, 0],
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
          gameId="presidente"
          gameName="El Presidente / El Culo"
          subtitle="Sala temporal para 2–6 jugadores · Baraja española de 40 cartas"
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
    const selectedCards = onlineState.myHand.filter((c) => selectedIds.includes(c.id));
    const canPlaySelected =
      isMyTurn && canPlayPresidenteCards(selectedCards, onlineState.tableRank, onlineState.tableCount);

    const toggleCard = (card: SpanishCardDTO) => {
      if (!isMyTurn) return;
      setSelectedIds((prev) => {
        if (prev.includes(card.id)) return prev.filter((id) => id !== card.id);
        const existingRank = onlineState.myHand.find((c) => prev.includes(c.id))?.rank;
        if (existingRank !== undefined && existingRank !== card.rank) {
          return [card.id];
        }
        return [...prev, card.id];
      });
    };

    return (
      <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
        <OnlineRoomBar
          gameId="presidente"
          gameName="El Presidente"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 shrink-0">
          {onlineState.players.map((p) => (
            <div
              key={p.seat}
              className={`rounded-xl border p-1.5 text-center text-[11px] ${
                onlineState.turnSeat === p.seat && onlineState.phase === 'playing'
                  ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                  : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
              }`}
            >
              <div className="font-bold text-[var(--md-on-surface)] leading-tight">
                J{p.seat + 1} {p.seat === mySeat ? '(Tú)' : ''}
              </div>
              <div className="text-[10px] text-[var(--md-on-surface-variant)]">
                {p.finishOrder !== null
                  ? roleTitle(p.finishOrder, onlineState.players.length)
                  : p.passedThisTrick
                    ? 'Pasó'
                    : `${p.cardCount} cartas`}
              </div>
            </div>
          ))}
        </div>

        <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
          <div className="text-[11px] sm:text-xs font-medium text-[var(--md-on-surface-variant)] text-center">
            {onlineState.lastEventText}
          </div>
          {onlineState.tableCards.length > 0 ? (
            <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
              {onlineState.tableCards.map((c) => (
                <SpanishCardView key={c.id} card={c} compact />
              ))}
            </div>
          ) : (
            <div className="h-16 flex items-center justify-center text-xs text-[var(--md-on-surface-variant)]/75 border border-dashed border-[var(--md-outline-variant)]/65 rounded-xl px-5">
              Mesa limpia — abre con cualquier grupo igual
            </div>
          )}
          {onlineState.phase === 'finished' && (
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
          )}
        </div>

        {onlineState.phase === 'playing' && (
          <div className="shrink-0 flex flex-col gap-1.5">
            <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1 sm:gap-1.5 native-scroll">
              {onlineState.myHand.map((card) => (
                <SpanishCardView
                  key={card.id}
                  card={card}
                  compact
                  selected={selectedIds.includes(card.id)}
                  disabled={!isMyTurn}
                  onClick={() => toggleCard(card)}
                />
              ))}
            </div>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                disabled={!canPlaySelected}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'presidente:play', cardIds: selectedIds });
                  setSelectedIds([]);
                }}
                className="min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                Jugar ({selectedIds.length})
              </button>
              <button
                type="button"
                disabled={!isMyTurn || onlineState.tableRank === null}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'presidente:pass' });
                  setSelectedIds([]);
                }}
                className="min-h-[40px] px-5 rounded-xl border border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface)] text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                Pasar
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
  const selectedCards = myHand.filter((c) => selectedIds.includes(c.id));
  const canPlaySelected =
    isMyTurn && canPlayPresidenteCards(selectedCards, local.tableRank, local.tableCount);

  const toggleLocalCard = (card: SpanishCardDTO) => {
    if (!isMyTurn) return;
    setSelectedIds((prev) => {
      if (prev.includes(card.id)) return prev.filter((id) => id !== card.id);
      const existingRank = myHand.find((c) => prev.includes(c.id))?.rank;
      if (existingRank !== undefined && existingRank !== card.rank) return [card.id];
      return [...prev, card.id];
    });
  };

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
      <div className="grid grid-cols-4 gap-1.5 shrink-0">
        {[0, 1, 2, 3].map((s) => {
          const finIdx = local.finishOrder.indexOf(s);
          return (
            <div
              key={s}
              className={`rounded-xl border p-1.5 text-center text-[11px] ${
                local.turnSeat === s && local.phase === 'playing'
                  ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                  : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
              }`}
            >
              <div className="font-bold text-[var(--md-on-surface)] leading-tight">
                {s === 0 ? 'Tú' : `Bot ${s}`}
              </div>
              <div className="text-[10px] text-[var(--md-on-surface-variant)]">
                {finIdx >= 0
                  ? roleTitle(finIdx, 4)
                  : local.passed[s]
                    ? 'Pasó'
                    : `${local.hands[s].length} cartas`}
              </div>
            </div>
          );
        })}
      </div>

      <div className="shrink-0">
        <TurnTimerBar timer={presidenteTimer} label="Tu turno" compact />
      </div>

      <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
        <div className="text-[11px] sm:text-xs font-medium text-[var(--md-on-surface-variant)] text-center">
          {local.lastEventText}
        </div>
        {local.tableCards.length > 0 ? (
          <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
            {local.tableCards.map((c) => (
              <SpanishCardView key={c.id} card={c} compact />
            ))}
          </div>
        ) : (
          <div className="h-16 flex items-center justify-center text-xs text-[var(--md-on-surface-variant)]/75 border border-dashed border-[var(--md-outline-variant)]/65 rounded-xl px-5 text-center">
            Mesa limpia — tira carta única o pareja/trío igual (el 2 corta todo)
          </div>
        )}
      </div>

      {local.phase === 'playing' ? (
        <div className="shrink-0 flex flex-col gap-1.5">
          <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1 sm:gap-1.5 native-scroll">
            {myHand.map((card) => (
              <SpanishCardView
                key={card.id}
                card={card}
                compact
                selected={selectedIds.includes(card.id)}
                disabled={!isMyTurn}
                onClick={() => toggleLocalCard(card)}
              />
            ))}
          </div>
          <div className="flex gap-2 justify-center">
            <button
              type="button"
              disabled={!canPlaySelected}
              onClick={() => {
                soundService.tap();
                const toPlay = [...selectedCards];
                setSelectedIds([]);
                applyLocalMove(0, toPlay);
              }}
              className="min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              Jugar ({selectedIds.length})
            </button>
            <button
              type="button"
              disabled={!isMyTurn || local.tableRank === null}
              onClick={() => {
                soundService.tap();
                setSelectedIds([]);
                applyLocalMove(0, null);
              }}
              className="min-h-[40px] px-5 rounded-xl border border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface)] text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              Pasar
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
              setLocal(createLocalPresidente());
            }}
            className="min-h-[42px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            Nueva partida
          </button>
        </div>
      )}
    </div>
  );
};
