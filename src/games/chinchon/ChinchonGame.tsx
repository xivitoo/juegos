import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createSpanish40Deck,
  evaluateChinchonHand,
  shuffleArr,
  sortPresidenteHand,
  spanishRankLabel,
} from '../../../server/cardGamesLogic';
import type { ChinchonPublicState, SpanishCardDTO } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { SpanishCardView } from '../../components/SpanishCardView';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type ChinchonMode = 'ai-2p' | 'ai-4p' | 'online';

interface ChinchonGameProps {
  mode: ChinchonMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalChinchonState {
  phase: 'playing' | 'round_end' | 'finished';
  subPhase: 'draw' | 'discard';
  roundNumber: number;
  playerCount: number;
  deck: SpanishCardDTO[];
  discard: SpanishCardDTO[];
  hands: SpanishCardDTO[][];
  totalPoints: number[];
  eliminated: boolean[];
  roundDelta: (number | null)[];
  turnSeat: number;
  winnerSeat: number | null;
  lastEventText: string;
}

function dealChinchonRoundState(
  prev: LocalChinchonState | null,
  playerCount: number
): LocalChinchonState {
  const deck = createSpanish40Deck();
  const totalPoints = prev ? [...prev.totalPoints] : Array(playerCount).fill(0);
  const eliminated = prev ? [...prev.eliminated] : Array(playerCount).fill(false);
  const roundNumber = prev ? prev.roundNumber + 1 : 1;
  const hands: SpanishCardDTO[][] = Array.from({ length: playerCount }, () => []);

  for (let s = 0; s < playerCount; s++) {
    if (eliminated[s]) continue;
    for (let i = 0; i < 7; i++) {
      const c = deck.pop();
      if (c) hands[s].push(c);
    }
    hands[s] = sortPresidenteHand(hands[s]);
  }
  const firstDiscard = deck.pop();
  const alive = Array.from({ length: playerCount }, (_, i) => i).filter((s) => !eliminated[s]);
  const starter = alive[(roundNumber - 1) % alive.length] ?? 0;

  return {
    phase: 'playing',
    subPhase: 'draw',
    roundNumber,
    playerCount,
    deck,
    discard: firstDiscard ? [firstDiscard] : [],
    hands,
    totalPoints,
    eliminated,
    roundDelta: Array(playerCount).fill(null),
    turnSeat: starter,
    winnerSeat: null,
    lastEventText: `Ronda ${roundNumber}. ${starter === 0 ? 'Tu turno: roba del mazo o descarte.' : `Bot ${starter} empieza.`}`,
  };
}

export const ChinchonGame: React.FC<ChinchonGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'chinchon',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const localCount = mode === 'ai-4p' ? 4 : 2;
  const [local, setLocal] = useState<LocalChinchonState>(() =>
    dealChinchonRoundState(null, localCount)
  );
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: ChinchonPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'chinchon'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    setSelectedIdx(null);
    statsRecordedRef.current = false;
    if (mode !== 'online') setLocal(dealChinchonRoundState(null, mode === 'ai-4p' ? 4 : 2));
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–4 jugadores)');
      else
        onMetaChange(
          `Ronda ${onlineState.roundNumber} · Tus pts: ${
            onlineState.players.find((p) => p.seat === online.room?.mySeat)?.totalPoints ?? 0
          }/100`
        );
    } else {
      onMetaChange(`Ronda ${local.roundNumber} · Tus pts: ${local.totalPoints[0]}/100`);
    }
  }, [local.roundNumber, local.totalPoints, mode, onMetaChange, online.room?.mySeat, onlineState]);

  const recordWin = (won: boolean) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      chinchon: {
        played: prev.chinchon.played + 1,
        won: prev.chinchon.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (won) {
      storageService.addXoin(25, 'Victoria en El Chinchón');
    }
  };

  useEffect(() => {
    if (mode !== 'online' && local.phase === 'finished') {
      recordWin(local.winnerSeat === 0);
    }
    if (mode === 'online' && onlineState?.phase === 'finished' && online.room) {
      recordWin(onlineState.winnerSeat === online.room.mySeat);
    }
  }, [local.phase, local.winnerSeat, mode, onlineState, online.room]);

  const activeHand = mode === 'online' ? (onlineState?.myHand ?? []) : local.hands[0];
  const myEval = useMemo(() => evaluateChinchonHand(activeHand), [activeHand]);
  const meldCardIds = useMemo(() => {
    const set = new Set<string>();
    myEval.meldGroups.forEach((g) => g.forEach((c) => set.add(c.id)));
    return set;
  }, [myEval]);

  const selectedEvalIfDiscarded = useMemo(() => {
    if (selectedIdx === null || selectedIdx < 0 || selectedIdx >= activeHand.length) return null;
    if (activeHand.length !== 8) return null;
    return evaluateChinchonHand(activeHand.filter((_, i) => i !== selectedIdx));
  }, [activeHand, selectedIdx]);

  const localDraw = (seat: number, source: 'deck' | 'discard') => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat || prev.subPhase !== 'draw') return prev;
      const deck = [...prev.deck];
      const discard = [...prev.discard];
      const hands = prev.hands.map((h) => [...h]);
      let card: SpanishCardDTO | undefined;
      if (source === 'discard' && discard.length > 0) {
        card = discard.pop();
      } else {
        if (deck.length === 0 && discard.length > 1) {
          const top = discard.pop()!;
          deck.push(...shuffleArr(discard.splice(0, discard.length)));
          discard.push(top);
        }
        card = deck.pop();
      }
      if (!card) return prev;
      hands[seat].push(card);
      return {
        ...prev,
        deck,
        discard,
        hands,
        subPhase: 'discard',
        lastEventText: `${seat === 0 ? 'Robaste' : `Bot ${seat} robó`} del ${
          source === 'discard' ? 'descarte' : 'mazo'
        }.`,
      };
    });
  };

  const localDiscard = (seat: number, idx: number, close = false) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat || prev.subPhase !== 'discard') return prev;
      const hands = prev.hands.map((h) => [...h]);
      const discard = [...prev.discard];
      if (idx < 0 || idx >= hands[seat].length) return prev;
      const remaining = hands[seat].filter((_, i) => i !== idx);
      const evalRes = evaluateChinchonHand(remaining);
      if (close && !evalRes.canClose && !evalRes.isChinchon) return prev;

      const [thrown] = hands[seat].splice(idx, 1);
      discard.push(thrown);

      if (close || evalRes.isChinchon) {
        if (evalRes.isChinchon) {
          return {
            ...prev,
            hands,
            discard,
            phase: 'finished',
            winnerSeat: seat,
            lastEventText: `¡CHINCHÓN! ${seat === 0 ? '¡Has ganado!' : `Bot ${seat} hizo Chinchón.`}`,
          };
        }

        const totalPoints = [...prev.totalPoints];
        const eliminated = [...prev.eliminated];
        const roundDelta = [...prev.roundDelta];
        for (let s = 0; s < prev.playerCount; s++) {
          if (eliminated[s]) continue;
          const r = evaluateChinchonHand(hands[s]).deadwoodPoints;
          roundDelta[s] = r;
          totalPoints[s] += r;
          if (totalPoints[s] > 100) eliminated[s] = true;
        }
        const survivors = Array.from({ length: prev.playerCount }, (_, i) => i).filter(
          (s) => !eliminated[s]
        );
        if (survivors.length <= 1) {
          let winner = survivors[0] ?? 0;
          if (survivors.length === 0) {
            winner = totalPoints.reduce((best, pts, s) => (pts < totalPoints[best] ? s : best), 0);
          }
          return {
            ...prev,
            hands,
            discard,
            totalPoints,
            eliminated,
            roundDelta,
            phase: 'finished',
            winnerSeat: winner,
            lastEventText: `${winner === 0 ? '¡Ganaste El Chinchón!' : `Bot ${winner} gana la partida.`}`,
          };
        }
        return {
          ...prev,
          hands,
          discard,
          totalPoints,
          eliminated,
          roundDelta,
          phase: 'round_end',
          lastEventText: `${seat === 0 ? 'Cerraste' : `Bot ${seat} cerró`} la ronda (${evalRes.deadwoodPoints} pts).`,
        };
      }

      const alive = Array.from({ length: prev.playerCount }, (_, i) => i).filter(
        (s) => !prev.eliminated[s]
      );
      const nextSeat = alive[(alive.indexOf(seat) + 1) % alive.length] ?? 0;
      return {
        ...prev,
        hands,
        discard,
        subPhase: 'draw',
        turnSeat: nextSeat,
        lastEventText: `${seat === 0 ? 'Descartaste' : `Bot ${seat} descartó`} ${spanishRankLabel(thrown.rank)}.`,
      };
    });
  };

  // Bot turn
  useEffect(() => {
    if (mode === 'online' || local.phase !== 'playing' || local.turnSeat === 0) return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      if (local.subPhase === 'draw') {
        const top = local.discard[local.discard.length - 1];
        const currEval = evaluateChinchonHand(local.hands[seat]);
        const withTopEval = top ? evaluateChinchonHand([...local.hands[seat], top]) : null;
        const takeDiscard =
          withTopEval !== null &&
          withTopEval.meldGroups.length > currEval.meldGroups.length;
        localDraw(seat, takeDiscard ? 'discard' : 'deck');
      } else {
        const hand = local.hands[seat];
        let bestIdx = 0;
        let bestScore = 9999;
        let bestCanClose = false;
        for (let i = 0; i < hand.length; i++) {
          const ev = evaluateChinchonHand(hand.filter((_, idx) => idx !== i));
          if (ev.isChinchon) {
            bestIdx = i;
            bestCanClose = true;
            break;
          }
          if (ev.deadwoodPoints < bestScore) {
            bestScore = ev.deadwoodPoints;
            bestIdx = i;
            bestCanClose = ev.canClose;
          }
        }
        localDiscard(seat, bestIdx, bestCanClose);
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  const chinchonTimer = useTurnTimer({
    enabled: mode !== 'online' && local.phase === 'playing',
    isTurnActive: local.phase === 'playing' && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${local.subPhase}-${local.roundNumber}-${local.hands[0]?.length ?? 0}`,
    durationSec: 80,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode === 'online' || local.phase !== 'playing' || local.turnSeat !== 0) return;
      setSelectedIdx(null);
      soundService.step();
      if (local.subPhase === 'discard') {
        const lastIdx = local.hands[0].length - 1;
        if (lastIdx >= 0) localDiscard(0, lastIdx, false);
        return;
      }
      setLocal((prev) => {
        if (prev.phase !== 'playing' || prev.turnSeat !== 0) return prev;
        const deck = [...prev.deck];
        const discard = [...prev.discard];
        if (deck.length === 0 && discard.length > 1) {
          const top = discard.pop()!;
          deck.push(...shuffleArr(discard.splice(0, discard.length)));
          discard.push(top);
        }
        const drawn = deck.pop();
        if (drawn) discard.push(drawn);
        const alive = Array.from({ length: prev.playerCount }, (_, i) => i).filter(
          (s) => !prev.eliminated[s]
        );
        const nextSeat = alive[(alive.indexOf(0) + 1) % alive.length] ?? 1;
        return {
          ...prev,
          deck,
          discard,
          subPhase: 'draw',
          turnSeat: nextSeat,
          lastEventText: 'Tiempo agotado · Turno cedido.',
        };
      });
    },
    onForfeit: () => {
      if (mode === 'online' || local.phase === 'finished') return;
      setSelectedIdx(null);
      soundService.error();
      setLocal((prev) =>
        prev.phase === 'finished'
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
          gameId="chinchon"
          gameName="El Chinchón"
          subtitle="Sala temporal para 2–4 jugadores · Forma tríos o escaleras y cierra con <= 5 pts"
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
    const canDraw = isMyTurn && onlineState.subPhase === 'draw';
    const canDiscard = isMyTurn && onlineState.subPhase === 'discard';

    return (
      <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
        <OnlineRoomBar
          gameId="chinchon"
          gameName="El Chinchón"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        <div className={`grid ${onlineState.players.length <= 2 ? 'grid-cols-2' : 'grid-cols-4'} gap-1.5 shrink-0`}>
          {onlineState.players.map((p) => (
            <div
              key={p.seat}
              className={`rounded-xl border p-1.5 text-center text-[11px] ${
                onlineState.turnSeat === p.seat && onlineState.phase === 'playing'
                  ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                  : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
              } ${p.eliminated ? 'opacity-50' : ''}`}
            >
              <div className="font-bold text-[var(--md-on-surface)] leading-tight">
                J{p.seat + 1} {p.seat === mySeat ? '(Tú)' : ''}
              </div>
              <div className="text-[10px] text-[var(--md-on-surface-variant)] font-mono-tabular">
                {p.totalPoints}/100 {p.roundDelta !== null ? `(${p.roundDelta >= 0 ? '+' : ''}${p.roundDelta})` : ''}
              </div>
            </div>
          ))}
        </div>

        <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
          <div className="text-[11px] sm:text-xs font-medium text-[var(--md-on-surface-variant)] text-center">
            {onlineState.lastEventText}
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              disabled={!canDraw}
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'chinchon:draw', source: 'deck' });
              }}
              className="flex flex-col items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <SpanishCardView card={{ id: 'back', suit: 'oros', rank: 1 }} faceDown compact />
              <span className="text-[10px] sm:text-[11px] font-semibold">Mazo ({onlineState.deckCount})</span>
            </button>

            <button
              type="button"
              disabled={!canDraw || !onlineState.discardTop}
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'chinchon:draw', source: 'discard' });
              }}
              className="flex flex-col items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              {onlineState.discardTop ? (
                <SpanishCardView card={onlineState.discardTop} compact />
              ) : (
                <div className="w-11 h-16 rounded-xl border border-dashed border-[var(--md-outline-variant)]/65" />
              )}
              <span className="text-[10px] sm:text-[11px] font-semibold">Descarte</span>
            </button>
          </div>

          {onlineState.phase === 'round_end' && (
            <button
              type="button"
              onClick={() => online.sendAction({ type: 'chinchon:next_round' })}
              className="min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Siguiente ronda
            </button>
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
          <div className="shrink-0 flex flex-col gap-1.5 items-center">
            <div className="text-[11px] text-[var(--md-on-surface-variant)]">
              Ligadas en verde · Sueltos:{' '}
              <strong className="text-[var(--md-on-surface)] font-mono-tabular">{myEval.deadwoodPoints}</strong>
            </div>
            <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1 sm:gap-1.5 native-scroll">
              {onlineState.myHand.map((card, i) => (
                <SpanishCardView
                  key={card.id}
                  card={card}
                  compact
                  selected={selectedIdx === i}
                  highlighted={meldCardIds.has(card.id)}
                  onClick={() => setSelectedIdx(selectedIdx === i ? null : i)}
                />
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                disabled={selectedIdx === null || selectedIdx === 0}
                onClick={() => {
                  if (selectedIdx === null || selectedIdx === 0) return;
                  online.sendAction({
                    type: 'chinchon:reorder',
                    fromIdx: selectedIdx,
                    toIdx: selectedIdx - 1,
                  });
                  setSelectedIdx(selectedIdx - 1);
                }}
                className="min-h-[38px] px-2.5 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                ◀ Mover
              </button>
              <button
                type="button"
                disabled={selectedIdx === null || selectedIdx >= onlineState.myHand.length - 1}
                onClick={() => {
                  if (selectedIdx === null || selectedIdx >= onlineState.myHand.length - 1) return;
                  online.sendAction({
                    type: 'chinchon:reorder',
                    fromIdx: selectedIdx,
                    toIdx: selectedIdx + 1,
                  });
                  setSelectedIdx(selectedIdx + 1);
                }}
                className="min-h-[38px] px-2.5 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                Mover ▶
              </button>
              <button
                type="button"
                disabled={!canDiscard || selectedIdx === null}
                onClick={() => {
                  if (selectedIdx === null) return;
                  const c = onlineState.myHand[selectedIdx];
                  if (!c) return;
                  soundService.tap();
                  online.sendAction({ type: 'chinchon:discard', cardId: c.id, close: false });
                  setSelectedIdx(null);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Descartar
              </button>
              {selectedEvalIfDiscarded?.canClose && canDiscard && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedIdx === null) return;
                    const c = onlineState.myHand[selectedIdx];
                    if (!c) return;
                    online.sendAction({ type: 'chinchon:discard', cardId: c.id, close: true });
                    setSelectedIdx(null);
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  ¡Cerrar ({selectedEvalIfDiscarded.deadwoodPoints} pts)!
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // VS IA
  const isMyTurn = local.phase === 'playing' && local.turnSeat === 0;
  const canDraw = isMyTurn && local.subPhase === 'draw';
  const canDiscard = isMyTurn && local.subPhase === 'discard';
  const topDiscard = local.discard[local.discard.length - 1] ?? null;

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
      <div className={`grid ${local.playerCount === 2 ? 'grid-cols-2' : 'grid-cols-4'} gap-1.5 shrink-0`}>
        {local.hands.map((_, s) => (
          <div
            key={s}
            className={`rounded-xl border p-1.5 text-center text-[11px] ${
              local.turnSeat === s && local.phase === 'playing'
                ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
            } ${local.eliminated[s] ? 'opacity-50' : ''}`}
          >
            <div className="font-bold text-[var(--md-on-surface)] leading-tight">
              {s === 0 ? 'Tú' : `Bot ${s}`}
            </div>
            <div className="text-[10px] text-[var(--md-on-surface-variant)] font-mono-tabular">
              {local.totalPoints[s]}/100{' '}
              {local.roundDelta[s] !== null ? `(${local.roundDelta[s]! >= 0 ? '+' : ''}${local.roundDelta[s]})` : ''}
            </div>
          </div>
        ))}
      </div>

      <div className="shrink-0">
        <TurnTimerBar timer={chinchonTimer} label="Tu turno" compact />
      </div>

      <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
        <div className="text-[11px] sm:text-xs font-medium text-[var(--md-on-surface-variant)] text-center">
          {local.lastEventText}
        </div>
        <div className="flex items-center gap-5">
          <button
            type="button"
            disabled={!canDraw}
            onClick={() => {
              soundService.tap();
              localDraw(0, 'deck');
            }}
            className="flex flex-col items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            <SpanishCardView card={{ id: 'back', suit: 'oros', rank: 1 }} faceDown compact />
            <span className="text-[10px] sm:text-[11px] font-semibold">Mazo ({local.deck.length})</span>
          </button>

          <button
            type="button"
            disabled={!canDraw || !topDiscard}
            onClick={() => {
              soundService.tap();
              localDraw(0, 'discard');
            }}
            className="flex flex-col items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            {topDiscard ? (
              <SpanishCardView card={topDiscard} compact />
            ) : (
              <div className="w-11 h-16 rounded-xl border border-dashed border-[var(--md-outline-variant)]/65" />
            )}
            <span className="text-[10px] sm:text-[11px] font-semibold">Descarte</span>
          </button>
        </div>

        {local.phase === 'round_end' && (
          <button
            type="button"
            onClick={() => setLocal((prev) => dealChinchonRoundState(prev, prev.playerCount))}
            className="min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            Siguiente ronda
          </button>
        )}
        {local.phase === 'finished' && (
          <button
            type="button"
            onClick={() => {
              statsRecordedRef.current = false;
              setRoundNonce((n) => n + 1);
              setLocal(dealChinchonRoundState(null, localCount));
            }}
            className="min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            Nueva partida
          </button>
        )}
      </div>

      {local.phase === 'playing' && (
        <div className="shrink-0 flex flex-col gap-1.5 items-center">
          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
            Ligadas en verde · Sueltos:{' '}
            <strong className="text-[var(--md-on-surface)] font-mono-tabular">{myEval.deadwoodPoints}</strong>
          </div>
          <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1 sm:gap-1.5 native-scroll">
            {local.hands[0].map((card, i) => (
              <SpanishCardView
                key={card.id}
                card={card}
                compact
                selected={selectedIdx === i}
                highlighted={meldCardIds.has(card.id)}
                onClick={() => setSelectedIdx(selectedIdx === i ? null : i)}
              />
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            <button
              type="button"
              disabled={selectedIdx === null || selectedIdx === 0}
              onClick={() => {
                if (selectedIdx === null || selectedIdx === 0) return;
                setLocal((prev) => {
                  const hands = prev.hands.map((h) => [...h]);
                  const [item] = hands[0].splice(selectedIdx, 1);
                  hands[0].splice(selectedIdx - 1, 0, item);
                  return { ...prev, hands };
                });
                setSelectedIdx(selectedIdx - 1);
              }}
              className="min-h-[38px] px-2.5 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              ◀ Mover
            </button>
            <button
              type="button"
              disabled={selectedIdx === null || selectedIdx >= local.hands[0].length - 1}
              onClick={() => {
                if (selectedIdx === null || selectedIdx >= local.hands[0].length - 1) return;
                setLocal((prev) => {
                  const hands = prev.hands.map((h) => [...h]);
                  const [item] = hands[0].splice(selectedIdx, 1);
                  hands[0].splice(selectedIdx + 1, 0, item);
                  return { ...prev, hands };
                });
                setSelectedIdx(selectedIdx + 1);
              }}
              className="min-h-[38px] px-2.5 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              Mover ▶
            </button>
            <button
              type="button"
              disabled={!canDiscard || selectedIdx === null}
              onClick={() => {
                if (selectedIdx === null) return;
                soundService.tap();
                localDiscard(0, selectedIdx, false);
                setSelectedIdx(null);
              }}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Descartar
            </button>
            {selectedEvalIfDiscarded?.canClose && canDiscard && (
              <button
                type="button"
                onClick={() => {
                  if (selectedIdx === null) return;
                  soundService.tap();
                  localDiscard(0, selectedIdx, true);
                  setSelectedIdx(null);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                ¡Cerrar ({selectedEvalIfDiscarded.deadwoodPoints} pts)!
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
