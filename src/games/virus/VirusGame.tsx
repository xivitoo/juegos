import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  SeatIndex,
  VirusActionPayload,
  VirusCardDTO,
  VirusColor,
  VirusOrganSlotDTO,
  VirusPlayerPublicDTO,
} from '../../../server/types';
import {
  type VirusEngineState,
  VIRUS_COLOR_LABELS,
  applyVirusAction,
  countHealthyOrgans,
  createVirusDeck,
  hasColorInBody,
  isColorCompatible,
  isOrganImmunized,
  isOrganInfected,
} from '../../../server/virusLogic';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type VirusMode = 'ai' | 'ai-4p' | 'online';

interface VirusGameProps {
  mode: VirusMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const COLOR_STYLES: Record<
  VirusColor,
  { badge: string; border: string; symbol: string }
> = {
  red: {
    badge: 'bg-rose-600 text-white',
    border: 'border-rose-400 dark:border-rose-700',
    symbol: '♥',
  },
  blue: {
    badge: 'bg-sky-600 text-white',
    border: 'border-sky-400 dark:border-sky-700',
    symbol: '◈',
  },
  green: {
    badge: 'bg-emerald-600 text-white',
    border: 'border-emerald-400 dark:border-emerald-700',
    symbol: '✚',
  },
  yellow: {
    badge: 'bg-amber-400 text-neutral-950',
    border: 'border-amber-400 dark:border-amber-600',
    symbol: '❖',
  },
  multi: {
    badge: 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950',
    border: 'border-neutral-500 dark:border-neutral-400',
    symbol: '✦',
  },
};

function initSoloVirusState(fourPlayers: boolean): VirusEngineState {
  const deck = createVirusDeck();
  if (fourPlayers) {
    return {
      hands: [deck.splice(0, 3), deck.splice(0, 3), deck.splice(0, 3), deck.splice(0, 3)],
      bodies: [[], [], [], []],
      active: [true, true, true, true],
      deck,
      discard: [],
      slotSeq: 0,
    };
  }
  return {
    hands: [deck.splice(0, 3), deck.splice(0, 3), [], []],
    bodies: [[], [], [], []],
    active: [true, true, false, false],
    deck,
    discard: [],
    slotSeq: 0,
  };
}

function cloneEngineState(st: VirusEngineState): VirusEngineState {
  return {
    hands: st.hands.map((h) => [...h]) as VirusEngineState['hands'],
    bodies: st.bodies.map((b) =>
      b.map((s) => ({ ...s, modifiers: [...s.modifiers] }))
    ) as VirusEngineState['bodies'],
    active: [...st.active] as VirusEngineState['active'],
    deck: [...st.deck],
    discard: [...st.discard],
    slotSeq: st.slotSeq,
  };
}

function pickBestAIVirusAction(state: VirusEngineState, aiSeat: SeatIndex): VirusActionPayload {
  const aiHand = state.hands[aiSeat];
  const aiBody = state.bodies[aiSeat];

  if (aiHand.length === 0) {
    return { mode: 'discard', cardIds: [] };
  }

  // Sort active rivals by who is closest to winning (healthy organs descending)
  const rivals = ([0, 1, 2, 3] as SeatIndex[])
    .filter((s) => s !== aiSeat && state.active[s])
    .sort((a, b) => countHealthyOrgans(state.bodies[b]) - countHealthyOrgans(state.bodies[a]));

  // 1. Organ card not yet in AI body
  for (const card of aiHand) {
    if (card.kind === 'organ' && !hasColorInBody(aiBody, card.color)) {
      return { mode: 'play_organ', cardId: card.id };
    }
  }

  // 2. Medicine: cure own infected organ
  const infectedAiSlot = aiBody.find((s) => isOrganInfected(s));
  if (infectedAiSlot) {
    const med = aiHand.find(
      (c) => c.kind === 'medicine' && isColorCompatible(c.color, infectedAiSlot.organ.color)
    );
    if (med) {
      return {
        mode: 'play_modifier',
        cardId: med.id,
        targetSeat: aiSeat,
        targetSlotId: infectedAiSlot.slotId,
      };
    }
  }

  // 3. Virus on leading rival
  for (const card of aiHand) {
    if (card.kind !== 'virus') continue;
    for (const rSeat of rivals) {
      const target = state.bodies[rSeat].find(
        (s) => !isOrganImmunized(s) && isColorCompatible(card.color, s.organ.color)
      );
      if (target) {
        return {
          mode: 'play_modifier',
          cardId: card.id,
          targetSeat: rSeat,
          targetSlotId: target.slotId,
        };
      }
    }
  }

  // 4. Thief treatment from leading rival
  for (const card of aiHand) {
    if (card.kind === 'treatment' && card.treatment === 'thief') {
      for (const rSeat of rivals) {
        const target = state.bodies[rSeat].find(
          (s) => !isOrganImmunized(s) && !hasColorInBody(aiBody, s.organ.color)
        );
        if (target) {
          return {
            mode: 'play_treatment',
            cardId: card.id,
            targetSeat: rSeat,
            rivalSlotId: target.slotId,
          };
        }
      }
    }
  }

  // 5. Medicine to protect/immunize
  for (const card of aiHand) {
    if (card.kind !== 'medicine') continue;
    const target = aiBody.find(
      (s) => !isOrganImmunized(s) && isColorCompatible(card.color, s.organ.color)
    );
    if (target) {
      return {
        mode: 'play_modifier',
        cardId: card.id,
        targetSeat: aiSeat,
        targetSlotId: target.slotId,
      };
    }
  }

  // 6. Latex, Medical Error, or Contagion
  for (const card of aiHand) {
    if (card.kind === 'treatment' && card.treatment === 'latex') {
      return { mode: 'play_treatment', cardId: card.id };
    }
    if (card.kind === 'treatment' && card.treatment === 'medical_error' && rivals.length > 0) {
      const leaderSeat = rivals[0];
      if (countHealthyOrgans(state.bodies[leaderSeat]) > countHealthyOrgans(aiBody)) {
        return { mode: 'play_treatment', cardId: card.id, targetSeat: leaderSeat };
      }
    }
    if (card.kind === 'treatment' && card.treatment === 'contagion') {
      const myInfected = aiBody.filter((s) => isOrganInfected(s));
      const moves: { fromOwnSlotId: string; toRivalSeat: SeatIndex; toRivalSlotId: string }[] = [];
      for (const src of myInfected) {
        const v = src.modifiers.find((m) => m.kind === 'virus');
        if (!v) continue;
        for (const rSeat of rivals) {
          const dst = state.bodies[rSeat].find(
            (p) =>
              p.modifiers.length === 0 &&
              isColorCompatible(v.color, p.organ.color) &&
              !moves.some((m) => m.toRivalSlotId === p.slotId)
          );
          if (dst) {
            moves.push({ fromOwnSlotId: src.slotId, toRivalSeat: rSeat, toRivalSlotId: dst.slotId });
            break;
          }
        }
      }
      if (moves.length > 0) {
        return { mode: 'play_treatment', cardId: card.id, moves };
      }
    }
  }

  // 7. Transplant infected own organ for healthy rival organ
  for (const card of aiHand) {
    if (card.kind === 'treatment' && card.treatment === 'transplant') {
      for (const own of aiBody) {
        if (isOrganImmunized(own)) continue;
        for (const rSeat of rivals) {
          const rBody = state.bodies[rSeat];
          for (const riv of rBody) {
            if (isOrganImmunized(riv)) continue;
            if (
              !hasColorInBody(aiBody, riv.organ.color, own.slotId) &&
              !hasColorInBody(rBody, own.organ.color, riv.slotId) &&
              isOrganInfected(own) &&
              !isOrganInfected(riv)
            ) {
              return {
                mode: 'play_treatment',
                cardId: card.id,
                sourceSeat: aiSeat,
                ownSlotId: own.slotId,
                targetSeat: rSeat,
                rivalSlotId: riv.slotId,
              };
            }
          }
        }
      }
    }
  }

  return { mode: 'discard', cardIds: aiHand.slice(0, Math.min(2, aiHand.length)).map((c) => c.id) };
}

export const VirusGame: React.FC<VirusGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [soloEngine, setSoloEngine] = useState<VirusEngineState>(() =>
    initSoloVirusState(mode === 'ai-4p')
  );
  const [soloTurn, setSoloTurn] = useState<SeatIndex>(0);
  const [soloWinner, setSoloWinner] = useState<SeatIndex | null>(null);
  const [soloText, setSoloText] = useState<string>('Completa 4 órganos sanos de distinto color');

  // UI Selection state
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [discardMode, setDiscardMode] = useState<boolean>(false);
  const [discardIds, setDiscardIds] = useState<Set<string>>(new Set());
  const [transplantSource, setTransplantSource] = useState<{ seat: SeatIndex; slotId: string } | null>(
    null
  );
  const [contagionSrcId, setContagionSrcId] = useState<string | null>(null);
  const [contagionMoves, setContagionMoves] = useState<
    { fromOwnSlotId: string; toRivalSeat: SeatIndex; toRivalSlotId: string }[]
  >([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [roundNonce, setRoundNonce] = useState(0);
  const recordedOnlineRef = useRef<string | null>(null);

  const online = useOnlineRoom({
    gameId: 'virus',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const resetSolo = useCallback(() => {
    setSoloEngine(initSoloVirusState(mode === 'ai-4p'));
    setSoloTurn(0);
    setSoloWinner(null);
    setSoloText('Completa 4 órganos sanos de distinto color');
    setSelectedCardId(null);
    setDiscardMode(false);
    setDiscardIds(new Set());
    setTransplantSource(null);
    setContagionSrcId(null);
    setContagionMoves([]);
    setLocalError(null);
    setRoundNonce((n) => n + 1);
  }, [mode]);

  useEffect(() => {
    if (mode !== 'online') resetSolo();
  }, [mode, restartNonce, resetSolo]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  const onlineState =
    mode === 'online' && online.room?.snapshot.gameId === 'virus'
      ? online.room.snapshot.state
      : null;

  const mySeat: SeatIndex = mode === 'online' ? online.room?.mySeat ?? 0 : 0;
  const activeTurn = onlineState ? onlineState.turnSeat : soloTurn;
  const isFinished = onlineState ? onlineState.phase === 'finished' : soloWinner !== null;
  const isMyTurn = !isFinished && activeTurn === mySeat;

  // Clear temporary selections when turn advances
  useEffect(() => {
    setSelectedCardId(null);
    setDiscardMode(false);
    setDiscardIds(new Set());
    setTransplantSource(null);
    setContagionSrcId(null);
    setContagionMoves([]);
  }, [activeTurn, isFinished]);

  const activePlayers: VirusPlayerPublicDTO[] = useMemo(() => {
    if (onlineState) {
      return onlineState.players.filter((p) => p.active);
    }
    return ([0, 1, 2, 3] as SeatIndex[])
      .filter((idx) => soloEngine.active[idx])
      .map((seat) => ({
        seat,
        active: true,
        connected: true,
        handCount: soloEngine.hands[seat].length,
        body: soloEngine.bodies[seat],
      }));
  }, [onlineState, soloEngine]);

  const myPlayer = activePlayers.find((p) => p.seat === mySeat) ?? activePlayers[0];
  const rivalPlayers = activePlayers.filter((p) => p.seat !== mySeat);
  const myBody = myPlayer?.body ?? [];

  // AI turn automation in solo modes (2P and 4P)
  useEffect(() => {
    if (mode === 'online' || soloWinner !== null || soloTurn === 0) return;
    const timer = window.setTimeout(() => {
      const clone = cloneEngineState(soloEngine);
      const action = pickBestAIVirusAction(clone, soloTurn);
      const res = applyVirusAction(clone, soloTurn, action);
      setSoloEngine(clone);
      setSoloText(res.actionText);
      if (res.winnerSeat !== null) {
        const won = res.winnerSeat === 0;
        if (won) {
          soundService.win();
          storageService.addXoin(20, 'Victoria en Virus!');
        } else soundService.error();
        setSoloWinner(res.winnerSeat);
        onStatsChange(
          storageService.updateStats((st) => ({
            ...st,
            virus: {
              played: st.virus.played + 1,
              won: st.virus.won + (won ? 1 : 0),
            },
          }))
        );
      } else {
        soundService.step();
        for (let offset = 1; offset <= 4; offset++) {
          const cand = ((soloTurn + offset) % 4) as SeatIndex;
          if (clone.active[cand]) {
            setSoloTurn(cand);
            break;
          }
        }
      }
    }, 620);
    return () => window.clearTimeout(timer);
  }, [mode, soloWinner, soloTurn, soloEngine, onStatsChange]);

  const myHand = onlineState ? onlineState.myHand : soloEngine.hands[0];
  const deckCount = onlineState ? onlineState.deckCount : soloEngine.deck.length;
  const statusText = onlineState ? onlineState.lastActionText : soloText;
  const winnerSeat = onlineState ? onlineState.winnerSeat : soloWinner;

  useEffect(() => {
    const myH = countHealthyOrgans(myBody);
    onMetaChange(
      mode === 'online'
        ? online.room
          ? `Sala ${online.room.roomCode} (${activePlayers.length}J) · Sanos ${myH}/4`
          : 'Online (2–4J)'
        : `${mode === 'ai-4p' ? '4J' : '2J'} · Sanos ${myH}/4`
    );
  }, [mode, online.room, activePlayers.length, myBody, onMetaChange]);

  useEffect(() => {
    if (!onlineState || onlineState.phase !== 'finished' || !online.room) return;
    const key = `${online.room.roomCode}-${onlineState.winnerSeat}-${onlineState.lastActionText}`;
    if (recordedOnlineRef.current === key) return;
    recordedOnlineRef.current = key;
    const won = onlineState.winnerSeat === online.room.mySeat;
    if (won) {
      soundService.win();
      storageService.addXoin(20, 'Victoria Virus! Online');
    } else soundService.error();
    onStatsChange(
      storageService.updateStats((st) => ({
        ...st,
        virus: {
          played: st.virus.played + 1,
          won: st.virus.won + (won ? 1 : 0),
        },
      }))
    );
  }, [onlineState, online.room, onStatsChange]);

  // Show multi-player waiting lobby for 2-4 players
  if (
    mode === 'online' &&
    (!online.room ||
      online.room.snapshot.gameId !== 'virus' ||
      online.room.snapshot.state.phase === 'waiting')
  ) {
    return (
      <OnlineRoomLobby
        gameId="virus"
        gameName="Virus!"
        subtitle="Sala temporal de 2 a 4 jugadores · Sin registro"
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

  const dispatchAction = (payload: VirusActionPayload) => {
    setLocalError(null);
    online.clearActionError();

    if (mode === 'online') {
      soundService.tap();
      online.sendAction({ type: 'virus:action', payload });
      return;
    }

    const clone = cloneEngineState(soloEngine);
    const res = applyVirusAction(clone, 0, payload);
    if (!res.ok) {
      soundService.error();
      setLocalError(res.error || 'Jugada inválida.');
      return;
    }

    setSoloEngine(clone);
    setSoloText(res.actionText);
    if (res.winnerSeat !== null) {
      const won = res.winnerSeat === 0;
      if (won) {
        soundService.win();
        storageService.addXoin(20, 'Victoria en Virus!');
      } else soundService.error();
      setSoloWinner(res.winnerSeat);
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          virus: {
            played: st.virus.played + 1,
            won: st.virus.won + (won ? 1 : 0),
          },
        }))
      );
    } else {
      soundService.step();
      for (let offset = 1; offset <= 4; offset++) {
        const cand = ((0 + offset) % 4) as SeatIndex;
        if (clone.active[cand]) {
          setSoloTurn(cand);
          break;
        }
      }
    }
  };

  const virusTimer = useTurnTimer({
    enabled: mode !== 'online' && soloWinner === null,
    isTurnActive: soloWinner === null && soloTurn === 0,
    turnKey: `${soloTurn}-${soloEngine.deck.length}-${soloEngine.hands[0]?.length ?? 0}-${soloEngine.slotSeq}`,
    durationSec: 35,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode === 'online' || soloWinner !== null || soloTurn !== 0) return;
      const firstId = soloEngine.hands[0][0]?.id;
      dispatchAction({ mode: 'discard', cardIds: firstId ? [firstId] : [] });
      setSoloText('Tiempo agotado · Carta descartada automáticamente.');
    },
    onForfeit: () => {
      if (mode === 'online' || soloWinner !== null) return;
      soundService.error();
      setSoloWinner(1);
      setSoloText('2 turnos sin jugar · Victoria para la IA');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          virus: {
            played: st.virus.played + 1,
            won: st.virus.won,
          },
        }))
      );
    },
  });

  const selectedCard: VirusCardDTO | null =
    myHand.find((c) => c.id === selectedCardId) ?? null;

  const getPlayerLabel = (seat: SeatIndex) => {
    if (seat === mySeat) return 'Tú';
    if (mode === 'online') return `Jugador ${seat + 1}`;
    return mode === 'ai-4p' ? `IA ${seat}` : 'IA';
  };

  const handleOrganClick = (targetSeat: SeatIndex, slot: VirusOrganSlotDTO) => {
    if (!isMyTurn || discardMode || !selectedCard) return;

    if (selectedCard.kind === 'medicine' || selectedCard.kind === 'virus') {
      dispatchAction({
        mode: 'play_modifier',
        cardId: selectedCard.id,
        targetSeat,
        targetSlotId: slot.slotId,
      });
      return;
    }

    if (selectedCard.kind === 'treatment') {
      if (selectedCard.treatment === 'thief' && targetSeat !== mySeat) {
        dispatchAction({
          mode: 'play_treatment',
          cardId: selectedCard.id,
          targetSeat,
          rivalSlotId: slot.slotId,
        });
      } else if (selectedCard.treatment === 'transplant') {
        if (!transplantSource) {
          if (!isOrganImmunized(slot)) {
            soundService.tap();
            setTransplantSource({ seat: targetSeat, slotId: slot.slotId });
          }
        } else if (transplantSource.seat === targetSeat && transplantSource.slotId === slot.slotId) {
          soundService.tap();
          setTransplantSource(null);
        } else if (transplantSource.seat !== targetSeat) {
          dispatchAction({
            mode: 'play_treatment',
            cardId: selectedCard.id,
            sourceSeat: transplantSource.seat,
            ownSlotId: transplantSource.slotId,
            targetSeat,
            rivalSlotId: slot.slotId,
          });
        }
      } else if (selectedCard.treatment === 'contagion') {
        if (targetSeat === mySeat && isOrganInfected(slot)) {
          soundService.tap();
          setContagionSrcId(slot.slotId);
        } else if (targetSeat !== mySeat && contagionSrcId) {
          soundService.tap();
          setContagionMoves((prev) => [
            ...prev.filter((m) => m.fromOwnSlotId !== contagionSrcId && m.toRivalSlotId !== slot.slotId),
            { fromOwnSlotId: contagionSrcId, toRivalSeat: targetSeat, toRivalSlotId: slot.slotId },
          ]);
          setContagionSrcId(null);
        }
      }
    }
  };

  const renderOrganCard = (slot: VirusOrganSlotDTO, ownerSeat: SeatIndex, compact = false) => {
    const st = COLOR_STYLES[slot.organ.color];
    const viruses = slot.modifiers.filter((m) => m.kind === 'virus').length;
    const meds = slot.modifiers.filter((m) => m.kind === 'medicine').length;
    const ownerBody = activePlayers.find((p) => p.seat === ownerSeat)?.body ?? [];

    let highlighted = false;
    if (isMyTurn && !discardMode && selectedCard) {
      if (
        selectedCard.kind === 'virus' &&
        ownerSeat !== mySeat &&
        !isOrganImmunized(slot) &&
        isColorCompatible(selectedCard.color, slot.organ.color)
      ) {
        highlighted = true;
      } else if (
        selectedCard.kind === 'medicine' &&
        ownerSeat === mySeat &&
        !isOrganImmunized(slot) &&
        isColorCompatible(selectedCard.color, slot.organ.color)
      ) {
        highlighted = true;
      } else if (selectedCard.kind === 'treatment') {
        if (
          selectedCard.treatment === 'thief' &&
          ownerSeat !== mySeat &&
          !isOrganImmunized(slot) &&
          !hasColorInBody(myBody, slot.organ.color)
        ) {
          highlighted = true;
        } else if (selectedCard.treatment === 'transplant' && !isOrganImmunized(slot)) {
          if (!transplantSource) {
            highlighted = true;
          } else if (transplantSource.seat !== ownerSeat) {
            const firstBody = activePlayers.find((p) => p.seat === transplantSource.seat)?.body ?? [];
            const firstSlot = firstBody.find((s) => s.slotId === transplantSource.slotId);
            if (
              firstSlot &&
              !hasColorInBody(firstBody, slot.organ.color, firstSlot.slotId) &&
              !hasColorInBody(ownerBody, firstSlot.organ.color, slot.slotId)
            ) {
              highlighted = true;
            }
          }
        } else if (selectedCard.treatment === 'contagion') {
          if (ownerSeat === mySeat && isOrganInfected(slot) && !contagionSrcId) highlighted = true;
          else if (ownerSeat !== mySeat && contagionSrcId && slot.modifiers.length === 0) {
            const src = myBody.find((s) => s.slotId === contagionSrcId);
            const v = src?.modifiers.find((m) => m.kind === 'virus');
            if (v && isColorCompatible(v.color, slot.organ.color)) highlighted = true;
          }
        }
      }
    }

    const isChosen =
      (transplantSource?.seat === ownerSeat && transplantSource.slotId === slot.slotId) ||
      (ownerSeat === mySeat && contagionSrcId === slot.slotId);

    return (
      <button
        key={slot.slotId}
        type="button"
        disabled={!highlighted && !isChosen}
        onClick={() => handleOrganClick(ownerSeat, slot)}
        className={`relative rounded-xl border-2 text-left transition-all ${
          compact ? 'px-2 py-1.5 min-w-[70px]' : 'p-2 min-w-[78px] sm:min-w-[92px]'
        } ${st.border} bg-white dark:bg-[#171717] ${
          isChosen
            ? 'ring-2 ring-neutral-950 dark:ring-white -translate-y-0.5'
            : highlighted
            ? 'ring-2 ring-neutral-950 dark:ring-white hover:-translate-y-0.5 cursor-pointer'
            : 'cursor-default'
        }`}
      >
        <div className="flex items-center justify-between gap-1">
          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${st.badge}`}>
            {st.symbol}
          </span>
          <span className="text-[9px] sm:text-[10px] font-mono-tabular font-semibold text-neutral-600 dark:text-neutral-300">
            {meds >= 2 ? 'INM' : meds === 1 ? 'VAC' : viruses >= 1 ? 'INF' : 'OK'}
          </span>
        </div>
        <div className="text-[11px] sm:text-xs font-bold text-neutral-950 dark:text-white mt-0.5 truncate">
          {VIRUS_COLOR_LABELS[slot.organ.color]}
        </div>
      </button>
    );
  };

  const myHealthy = countHealthyOrgans(myBody);
  const errDisplay = online.actionError || localError;
  const isMedicalErrorTargeting =
    isMyTurn && !discardMode && selectedCard?.kind === 'treatment' && selectedCard.treatment === 'medical_error';

  return (
    <div className="w-full h-full flex flex-col justify-between px-3 sm:px-6 py-1.5 gap-1.5 sm:gap-2 max-w-4xl mx-auto">
      {mode === 'online' && online.room && (
        <OnlineRoomBar
          gameId="virus"
          gameName="Virus!"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />
      )}

      {/* Top HUD */}
      <div className="shrink-0 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-3 py-1.5 sm:py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-neutral-950 dark:text-white truncate">{statusText}</span>
        <div className="font-mono-tabular flex items-center gap-3 text-neutral-600 dark:text-neutral-300 shrink-0">
          <span>Mazo: {deckCount}</span>
          <span>
            {isFinished
              ? winnerSeat === mySeat
                ? '¡Victoria!'
                : `Ganó ${winnerSeat !== null ? getPlayerLabel(winnerSeat) : 'rival'}`
              : isMyTurn
              ? 'Tu turno'
              : `Turno ${getPlayerLabel(activeTurn)}`}
          </span>
        </div>
      </div>

      {mode !== 'online' && <TurnTimerBar timer={virusTimer} label="Tu turno" compact />}

      {/* Scrollable Middle Boards (Opponents + My Body) */}
      <div className="flex-1 min-h-0 overflow-y-auto native-scroll space-y-2 pr-0.5">
        {/* Opponents Grid (1 to 3 opponents) */}
        <div
          className={`grid gap-2 ${
            rivalPlayers.length === 1
              ? 'grid-cols-1'
              : rivalPlayers.length === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-3'
          }`}
        >
          {rivalPlayers.map((rp) => {
            const healthy = countHealthyOrgans(rp.body);
            const isTheirTurn = !isFinished && activeTurn === rp.seat;
            const clickableForMedError = isMedicalErrorTargeting;
            return (
              <div
                key={rp.seat}
                onClick={() => {
                  if (clickableForMedError && selectedCard) {
                    dispatchAction({
                      mode: 'play_treatment',
                      cardId: selectedCard.id,
                      targetSeat: rp.seat,
                    });
                  }
                }}
                className={`rounded-2xl border p-2.5 space-y-1.5 transition-all ${
                  clickableForMedError
                    ? 'border-neutral-950 dark:border-white bg-neutral-100 dark:bg-neutral-900 cursor-pointer ring-2 ring-neutral-950 dark:ring-white'
                    : isTheirTurn
                    ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#171717]'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-[#171717]/80'
                }`}
              >
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate flex items-center gap-1.5">
                    {isTheirTurn && <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />}
                    <span>{getPlayerLabel(rp.seat)}</span>
                    <span className="text-[11px] font-normal text-neutral-500">
                      ({rp.handCount}c)
                    </span>
                    {!rp.connected && (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400">· off</span>
                    )}
                  </span>
                  <span className="font-mono-tabular font-bold text-neutral-950 dark:text-white shrink-0">
                    {healthy}/4
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 min-h-[48px] items-center">
                  {rp.body.length === 0 ? (
                    <span className="text-[11px] text-neutral-400">Sin órganos aún</span>
                  ) : (
                    rp.body.map((slot) => renderOrganCard(slot, rp.seat, rivalPlayers.length > 1))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* My Body */}
        <div
          className={`rounded-2xl border p-2.5 sm:p-3 space-y-1.5 ${
            isMyTurn
              ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#171717]'
              : 'border-neutral-200 dark:border-neutral-800 bg-white/90 dark:bg-[#171717]/90'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              {isMyTurn && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
              <span>Tu cuerpo ({mode === 'online' ? `J${mySeat + 1}` : 'Tú'})</span>
            </span>
            <span className="font-mono-tabular font-bold text-neutral-950 dark:text-white">
              Sanos: {myHealthy}/4
            </span>
          </div>
          <div className="flex flex-wrap gap-2 min-h-[54px] items-center">
            {myBody.length === 0 ? (
              <span className="text-xs text-neutral-400">Juega un órgano para empezar</span>
            ) : (
              myBody.map((slot) => renderOrganCard(slot, mySeat, false))
            )}
          </div>
        </div>
      </div>

      {errDisplay && (
        <div className="shrink-0 text-center text-xs font-semibold text-red-600 dark:text-red-400">
          {errDisplay}
        </div>
      )}

      {/* Hand & Contextual Action Prompt */}
      {isFinished ? (
        <div className="w-full max-w-md mx-auto shrink-0 pb-1">
          {mode === 'online' && onlineState ? (
            <button
              type="button"
              disabled={onlineState.myRematchVoted}
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'room:rematch' });
              }}
              className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold disabled:opacity-50"
            >
              {onlineState.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/${activePlayers.length})...`
                : `Jugar revancha (${onlineState.rematchVotes}/${activePlayers.length})`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                resetSolo();
              }}
              className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
            >
              Nueva partida de Virus!
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-1.5 shrink-0">
          {/* Context prompt bar */}
          {isMyTurn && selectedCard && !discardMode && (
            <div className="rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="truncate font-medium">
                {selectedCard.kind === 'organ'
                  ? hasColorInBody(myBody, selectedCard.color)
                    ? 'Ya tienes ese órgano en tu cuerpo (puedes descartarlo).'
                    : `Colocar ${selectedCard.title} en tu cuerpo`
                  : selectedCard.kind === 'virus'
                  ? 'Toca un órgano compatible de cualquier rival para infectarlo'
                  : selectedCard.kind === 'medicine'
                  ? 'Toca uno de tus órganos compatibles para vacunar/curar'
                  : selectedCard.treatment === 'medical_error'
                  ? 'Toca el cuerpo del rival con el que quieres intercambiarlo'
                  : selectedCard.treatment === 'latex'
                  ? 'Todos los rivales descartarán su mano'
                  : selectedCard.treatment === 'thief'
                  ? 'Toca un órgano rival no inmune para robarlo'
                  : selectedCard.treatment === 'transplant'
                  ? transplantSource
                    ? 'Paso 2: toca el órgano de otro jugador para intercambiar'
                    : 'Paso 1: toca el primer órgano no inmune (tuyo o rival)'
                  : contagionSrcId
                  ? 'Toca un órgano libre compatible de cualquier rival'
                  : `Toca un órgano tuyo infectado (${contagionMoves.length} movs listos)`}
              </span>

              {selectedCard.kind === 'organ' && !hasColorInBody(myBody, selectedCard.color) && (
                <button
                  type="button"
                  onClick={() => dispatchAction({ mode: 'play_organ', cardId: selectedCard.id })}
                  className="px-3 py-1.5 rounded-lg bg-white text-neutral-950 dark:bg-neutral-900 dark:text-white font-bold shrink-0"
                >
                  Colocar
                </button>
              )}

              {selectedCard.kind === 'treatment' && selectedCard.treatment === 'latex' && (
                <button
                  type="button"
                  onClick={() =>
                    dispatchAction({ mode: 'play_treatment', cardId: selectedCard.id })
                  }
                  className="px-3 py-1.5 rounded-lg bg-white text-neutral-950 dark:bg-neutral-900 dark:text-white font-bold shrink-0"
                >
                  Aplicar
                </button>
              )}

              {isMedicalErrorTargeting && (
                <div className="flex flex-wrap gap-1">
                  {rivalPlayers.map((rp) => (
                    <button
                      key={rp.seat}
                      type="button"
                      onClick={() =>
                        dispatchAction({
                          mode: 'play_treatment',
                          cardId: selectedCard.id,
                          targetSeat: rp.seat,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-white text-neutral-950 dark:bg-neutral-900 dark:text-white font-bold text-[11px]"
                    >
                      Con {getPlayerLabel(rp.seat)}
                    </button>
                  ))}
                </div>
              )}

              {selectedCard.kind === 'treatment' &&
                selectedCard.treatment === 'contagion' &&
                contagionMoves.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      dispatchAction({
                        mode: 'play_treatment',
                        cardId: selectedCard.id,
                        moves: contagionMoves,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-white text-neutral-950 dark:bg-neutral-900 dark:text-white font-bold shrink-0"
                  >
                    Enviar ({contagionMoves.length})
                  </button>
                )}
            </div>
          )}

          {/* Hand Cards + Discard toggle */}
          {myHand.length === 0 && isMyTurn ? (
            <button
              type="button"
              onClick={() => dispatchAction({ mode: 'discard', cardIds: [] })}
              className="w-full min-h-[46px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
            >
              Robar 3 cartas (Guante de látex)
            </button>
          ) : (
            <div className="flex items-stretch gap-2">
              <div className="flex-1 grid grid-cols-3 gap-2">
                {myHand.map((card) => {
                  const st = COLOR_STYLES[card.color];
                  const selected = discardMode
                    ? discardIds.has(card.id)
                    : selectedCardId === card.id;
                  const kindLabel =
                    card.kind === 'organ'
                      ? 'Órgano'
                      : card.kind === 'virus'
                      ? 'Virus'
                      : card.kind === 'medicine'
                      ? 'Vacuna'
                      : 'Tratam.';
                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={!isMyTurn}
                      onClick={() => {
                        soundService.tap();
                        setLocalError(null);
                        if (discardMode) {
                          setDiscardIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(card.id)) next.delete(card.id);
                            else next.add(card.id);
                            return next;
                          });
                        } else {
                          setTransplantSource(null);
                          setContagionSrcId(null);
                          setContagionMoves([]);
                          setSelectedCardId((cur) => (cur === card.id ? null : card.id));
                        }
                      }}
                      className={`min-h-[64px] rounded-xl border-2 p-2 text-left flex flex-col justify-between transition-all ${
                        st.border
                      } bg-white dark:bg-[#171717] ${
                        selected
                          ? 'ring-2 ring-neutral-950 dark:ring-white -translate-y-0.5'
                          : 'opacity-95 hover:opacity-100'
                      } disabled:opacity-50`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${st.badge}`}>
                          {st.symbol}
                        </span>
                        <span className="text-[10px] font-semibold text-neutral-500 dark:text-neutral-400">
                          {kindLabel}
                        </span>
                      </div>
                      <div className="text-[11px] sm:text-xs font-bold text-neutral-950 dark:text-white leading-tight line-clamp-2">
                        {card.title}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-1.5 shrink-0">
                {!discardMode ? (
                  <button
                    type="button"
                    disabled={!isMyTurn || myHand.length === 0}
                    onClick={() => {
                      soundService.tap();
                      setSelectedCardId(null);
                      setDiscardMode(true);
                    }}
                    className="h-full px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200 disabled:opacity-40"
                  >
                    Descartar
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={discardIds.size === 0}
                      onClick={() =>
                        dispatchAction({ mode: 'discard', cardIds: Array.from(discardIds) })
                      }
                      className="flex-1 px-3 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold disabled:opacity-40"
                    >
                      Confirmar ({discardIds.size})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscardMode(false);
                        setDiscardIds(new Set());
                      }}
                      className="px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300"
                    >
                      Cancelar
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
