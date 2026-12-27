import React, { useEffect, useRef, useState } from 'react';
import { createUnoDeck, isUnoCardPlayable, shuffleArr } from '../../../server/cardGamesLogic';
import type { UnoCardDTO, UnoColor, UnoPublicState } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type UnoMode = 'ai-2p' | 'ai-4p' | 'online';

interface UnoGameProps {
  mode: UnoMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const UNO_COLOR_STYLES: Record<
  UnoColor,
  { bg: string; label: string; dot: string }
> = {
  red: { bg: 'bg-rose-600 text-white border-rose-700', label: 'Rojo', dot: 'bg-rose-500' },
  blue: { bg: 'bg-sky-600 text-white border-sky-700', label: 'Azul', dot: 'bg-sky-500' },
  green: { bg: 'bg-emerald-600 text-white border-emerald-700', label: 'Verde', dot: 'bg-emerald-500' },
  yellow: { bg: 'bg-amber-400 text-[#161d1c] border-amber-500', label: 'Amarillo', dot: 'bg-amber-400' },
  wild: {
    bg: 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]',
    label: 'Comodín',
    dot: 'bg-[var(--md-tertiary)]',
  },
};

function unoSymbol(v: UnoCardDTO['value']): string {
  if (v === 'skip') return '⊘';
  if (v === 'reverse') return '⇄';
  if (v === 'draw2') return '+2';
  if (v === 'wild') return '★';
  if (v === 'wild4') return '+4';
  return v;
}

interface LocalUnoState {
  phase: 'playing' | 'finished';
  playerCount: number;
  deck: UnoCardDTO[];
  discard: UnoCardDTO[];
  hands: UnoCardDTO[][];
  saidUno: boolean[];
  activeColor: Exclude<UnoColor, 'wild'>;
  direction: 1 | -1;
  turnSeat: number;
  drawnPlayableCardId: string | null;
  winnerSeat: number | null;
  lastEventText: string;
}

function createLocalUno(playerCount: number): LocalUnoState {
  const deck = createUnoDeck();
  const hands: UnoCardDTO[][] = Array.from({ length: playerCount }, () => []);
  for (let i = 0; i < 7; i++) {
    for (let s = 0; s < playerCount; s++) {
      const c = deck.pop();
      if (c) hands[s].push(c);
    }
  }
  let idx = deck.findIndex((c) => c.color !== 'wild' && !['skip', 'reverse', 'draw2'].includes(c.value));
  if (idx < 0) idx = deck.length - 1;
  const [starter] = deck.splice(idx, 1);
  return {
    phase: 'playing',
    playerCount,
    deck,
    discard: [starter],
    hands,
    saidUno: Array(playerCount).fill(false),
    activeColor: starter.color === 'wild' ? 'red' : starter.color,
    direction: 1,
    turnSeat: 0,
    drawnPlayableCardId: null,
    winnerSeat: null,
    lastEventText: 'Tu turno. Juega carta del mismo color o símbolo.',
  };
}

const UnoCardButton: React.FC<{
  card: UnoCardDTO;
  disabled?: boolean;
  playable?: boolean;
  onClick?: () => void;
}> = ({ card, disabled = false, playable = false, onClick }) => {
  const st = UNO_COLOR_STYLES[card.color];
  const sym = unoSymbol(card.value);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      disabled={onClick ? disabled : undefined}
      onClick={onClick}
      className={`w-11 h-16 sm:w-13 sm:h-[76px] rounded-xl border-2 p-1 sm:p-1.5 flex flex-col justify-between font-black select-none shadow-sm transition-all ${st.bg} ${
        playable ? 'ring-2 ring-[var(--md-tertiary)] -translate-y-1' : ''
      } ${onClick && !disabled ? 'cursor-pointer active:scale-95' : 'opacity-65'}`}
    >
      <span className="text-[10px] leading-none text-left">{sym}</span>
      <span className="text-lg sm:text-xl leading-none text-center">{sym}</span>
      <span className="text-[10px] leading-none text-right rotate-180">{sym}</span>
    </Tag>
  );
};

export const UnoGame: React.FC<UnoGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'uno',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const localCount = mode === 'ai-4p' ? 4 : 2;
  const [local, setLocal] = useState<LocalUnoState>(() => createLocalUno(localCount));
  const [pendingWildCardId, setPendingWildCardId] = useState<string | null>(null);
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: UnoPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'uno' ? online.room.snapshot.state : null;

  useEffect(() => {
    setPendingWildCardId(null);
    statsRecordedRef.current = false;
    if (mode !== 'online') {
      setLocal(createLocalUno(mode === 'ai-4p' ? 4 : 2));
    }
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–6 jugadores)');
      else
        onMetaChange(
          `Color: ${UNO_COLOR_STYLES[onlineState.activeColor].label} · Mazo: ${onlineState.deckCount}`
        );
    } else {
      onMetaChange(
        local.phase === 'finished'
          ? `Ganador: ${local.winnerSeat === 0 ? 'Tú' : `Bot ${local.winnerSeat}`}`
          : `Color: ${UNO_COLOR_STYLES[local.activeColor].label} · Tus cartas: ${local.hands[0].length}`
      );
    }
  }, [local, mode, onMetaChange, onlineState]);

  const recordWin = (won: boolean) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      uno: {
        played: prev.uno.played + 1,
        won: prev.uno.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (won) {
      storageService.addXoin(20, 'Victoria en El UNO');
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

  const drawNLocal = (
    deck: UnoCardDTO[],
    discard: UnoCardDTO[],
    hand: UnoCardDTO[],
    n: number
  ): UnoCardDTO[] => {
    const drawn: UnoCardDTO[] = [];
    for (let i = 0; i < n; i++) {
      if (deck.length === 0 && discard.length > 1) {
        const top = discard.pop()!;
        deck.push(...shuffleArr(discard.splice(0, discard.length)));
        discard.push(top);
      }
      const c = deck.pop();
      if (c) {
        hand.push(c);
        drawn.push(c);
      }
    }
    return drawn;
  };

  const applyLocalPlay = (
    seat: number,
    cardId: string,
    chosenColor?: Exclude<UnoColor, 'wild'>
  ) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat) return prev;
      const deck = [...prev.deck];
      const discard = [...prev.discard];
      const hands = prev.hands.map((h) => [...h]);
      const saidUno = [...prev.saidUno];
      const idx = hands[seat].findIndex((c) => c.id === cardId);
      if (idx < 0) return prev;
      const [card] = hands[seat].splice(idx, 1);
      discard.push(card);

      if (hands[seat].length === 0) {
        return {
          ...prev,
          phase: 'finished',
          deck,
          discard,
          hands,
          winnerSeat: seat,
          drawnPlayableCardId: null,
          lastEventText: seat === 0 ? '¡Ganaste el UNO!' : `¡Bot ${seat} ganó el UNO!`,
        };
      }
      if (hands[seat].length > 1) saidUno[seat] = false;

      let dir = prev.direction;
      let steps = 1;
      const n = prev.playerCount;
      const stepSeat = (k: number) => (((seat + dir * k) % n) + n) % n;

      if (card.value === 'reverse') {
        if (n === 2) steps = 2;
        else dir = dir === 1 ? -1 : 1;
      } else if (card.value === 'skip') {
        steps = 2;
      } else if (card.value === 'draw2') {
        const victim = stepSeat(1);
        drawNLocal(deck, discard, hands[victim], 2);
        saidUno[victim] = false;
        steps = 2;
      } else if (card.value === 'wild4') {
        const victim = stepSeat(1);
        drawNLocal(deck, discard, hands[victim], 4);
        saidUno[victim] = false;
        steps = 2;
      }

      const nextColor: Exclude<UnoColor, 'wild'> =
        card.color === 'wild' ? (chosenColor ?? 'red') : card.color;

      return {
        ...prev,
        deck,
        discard,
        hands,
        saidUno,
        activeColor: nextColor,
        direction: dir,
        turnSeat: (((seat + dir * steps) % n) + n) % n,
        drawnPlayableCardId: null,
        lastEventText: `${seat === 0 ? 'Jugaste' : `Bot ${seat} jugó`} ${unoSymbol(card.value)} (${UNO_COLOR_STYLES[nextColor].label}).`,
      };
    });
  };

  const applyLocalDraw = (seat: number) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat) return prev;
      const deck = [...prev.deck];
      const discard = [...prev.discard];
      const hands = prev.hands.map((h) => [...h]);
      const saidUno = [...prev.saidUno];
      const drawn = drawNLocal(deck, discard, hands[seat], 1);
      saidUno[seat] = false;
      const top = discard[discard.length - 1] ?? null;
      const nextSeat = (((seat + prev.direction) % prev.playerCount) + prev.playerCount) % prev.playerCount;
      if (seat === 0 && drawn[0] && isUnoCardPlayable(drawn[0], top, prev.activeColor)) {
        return {
          ...prev,
          deck,
          discard,
          hands,
          saidUno,
          drawnPlayableCardId: drawn[0].id,
          lastEventText: 'Carta robada jugable: puedes tirarla o pasar.',
        };
      }
      return {
        ...prev,
        deck,
        discard,
        hands,
        saidUno,
        turnSeat: nextSeat,
        drawnPlayableCardId: null,
        lastEventText: `${seat === 0 ? 'Robaste' : `Bot ${seat} robó`} 1 carta.`,
      };
    });
  };

  // Bot turn
  useEffect(() => {
    if (mode === 'online' || local.phase !== 'playing' || local.turnSeat === 0) return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      const top = local.discard[local.discard.length - 1] ?? null;
      const playable = local.hands[seat].filter((c) =>
        isUnoCardPlayable(c, top, local.activeColor)
      );
      if (playable.length > 0) {
        const chosen = playable.find((c) => c.color !== 'wild') ?? playable[0];
        const counts: Record<Exclude<UnoColor, 'wild'>, number> = {
          red: 0,
          blue: 0,
          green: 0,
          yellow: 0,
        };
        local.hands[seat].forEach((c) => {
          if (c.color !== 'wild') counts[c.color]++;
        });
        const bestColor = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ??
          'red') as Exclude<UnoColor, 'wild'>;
        applyLocalPlay(seat, chosen.id, bestColor);
      } else {
        applyLocalDraw(seat);
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  const unoTimer = useTurnTimer({
    enabled: mode !== 'online' && local.phase === 'playing',
    isTurnActive: local.phase === 'playing' && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${local.hands[0]?.length ?? 0}-${local.discard.length}-${local.drawnPlayableCardId ?? 'n'}`,
    durationSec: 60,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode === 'online' || local.phase !== 'playing' || local.turnSeat !== 0) return;
      setPendingWildCardId(null);
      soundService.step();
      setLocal((prev) =>
        prev.phase !== 'playing' || prev.turnSeat !== 0
          ? prev
          : {
              ...prev,
              drawnPlayableCardId: null,
              turnSeat: (((0 + prev.direction) % prev.playerCount) + prev.playerCount) % prev.playerCount,
              lastEventText: 'Tiempo agotado · Turno cedido.',
            }
      );
    },
    onForfeit: () => {
      if (mode === 'online' || local.phase !== 'playing') return;
      setPendingWildCardId(null);
      soundService.error();
      setLocal((prev) =>
        prev.phase !== 'playing'
          ? prev
          : {
              ...prev,
              phase: 'finished',
              winnerSeat: 1,
              drawnPlayableCardId: null,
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
          gameId="uno"
          gameName="El UNO"
          subtitle="Sala temporal para 2–6 jugadores · Roba, cambia de color y grita UNO"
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
    const catchableTargets = onlineState.players.filter(
      (p) => p.seat !== mySeat && p.cardCount === 1 && !p.saidUno
    );

    return (
      <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
        <OnlineRoomBar
          gameId="uno"
          gameName="El UNO"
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
                {p.cardCount} {p.saidUno && p.cardCount === 1 ? '· UNO!' : 'cartas'}
              </div>
            </div>
          ))}
        </div>

        <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
          <div className="text-[11px] sm:text-xs font-medium text-[var(--md-on-surface-variant)] text-center">
            {onlineState.lastEventText}
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={!isMyTurn || Boolean(onlineState.drawnPlayableCardId)}
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'uno:draw' });
              }}
              className="w-11 h-16 sm:w-13 sm:h-[76px] rounded-xl border-2 border-[var(--md-outline)]/65 bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] font-bold text-[10px] sm:text-xs flex flex-col items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <span>ROBAR</span>
              <span className="text-[9px] text-[var(--md-on-surface-variant)]/80">({onlineState.deckCount})</span>
            </button>
            {onlineState.topCard && <UnoCardButton card={onlineState.topCard} playable />}
            <div className="flex flex-col items-center gap-1 text-xs">
              <span className={`w-5 h-5 rounded-full ${UNO_COLOR_STYLES[onlineState.activeColor].dot}`} />
              <span className="font-semibold text-[var(--md-on-surface-variant)]">
                {onlineState.direction === 1 ? '↻' : '↺'}
              </span>
            </div>
          </div>

          {catchableTargets.length > 0 && (
            <div className="flex gap-2 flex-wrap justify-center">
              {catchableTargets.map((t) => (
                <button
                  key={t.seat}
                  type="button"
                  onClick={() => online.sendAction({ type: 'uno:catch_uno', targetSeat: t.seat })}
                  className="min-h-[34px] px-3 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  ¡Pillar sin UNO a J{t.seat + 1}! (+2)
                </button>
              ))}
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
            {pendingWildCardId && (
              <div className="flex items-center justify-center gap-1.5 p-1.5 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)]">
                <span className="text-xs font-semibold">Color:</span>
                {(['red', 'blue', 'green', 'yellow'] as const).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => {
                      online.sendAction({
                        type: 'uno:play',
                        cardId: pendingWildCardId,
                        chosenColor: col,
                      });
                      setPendingWildCardId(null);
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${UNO_COLOR_STYLES[col].bg}`}
                  >
                    {UNO_COLOR_STYLES[col].label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1 sm:gap-1.5 max-h-[156px] land:max-h-none overflow-y-auto land:overflow-y-hidden native-scroll py-0.5">
              {onlineState.myHand.map((card) => {
                const playable =
                  isMyTurn &&
                  (!onlineState.drawnPlayableCardId || onlineState.drawnPlayableCardId === card.id) &&
                  isUnoCardPlayable(card, onlineState.topCard, onlineState.activeColor);
                return (
                  <UnoCardButton
                    key={card.id}
                    card={card}
                    disabled={!playable}
                    playable={playable}
                    onClick={() => {
                      if (!playable) return;
                      soundService.tap();
                      if (card.color === 'wild') {
                        setPendingWildCardId(card.id);
                      } else {
                        online.sendAction({ type: 'uno:play', cardId: card.id });
                      }
                    }}
                  />
                );
              })}
            </div>

            {(onlineState.myHand.length <= 2 || (isMyTurn && onlineState.drawnPlayableCardId)) && (
              <div className="flex justify-center gap-2">
                {onlineState.myHand.length <= 2 && (
                  <button
                    type="button"
                    onClick={() => online.sendAction({ type: 'uno:call_uno' })}
                    className="min-h-[38px] px-5 rounded-xl bg-amber-500 text-[var(--md-on-surface)] font-black text-xs sm:text-sm cursor-pointer"
                  >
                    ¡UNO!
                  </button>
                )}
                {isMyTurn && onlineState.drawnPlayableCardId && (
                  <button
                    type="button"
                    onClick={() => online.sendAction({ type: 'uno:pass_drawn' })}
                    className="min-h-[38px] px-5 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Pasar turno
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // VS IA
  const isMyTurn = local.phase === 'playing' && local.turnSeat === 0;
  const topCard = local.discard[local.discard.length - 1] ?? null;

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
      <div className={`grid ${local.playerCount === 2 ? 'grid-cols-2' : 'grid-cols-4'} gap-1.5 shrink-0`}>
        {local.hands.map((h, s) => (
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
              {h.length} cartas
            </div>
          </div>
        ))}
      </div>

      <div className="shrink-0">
        <TurnTimerBar timer={unoTimer} label="Tu turno" compact />
      </div>

      <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
        <div className="text-[11px] sm:text-xs font-medium text-[var(--md-on-surface-variant)] text-center">
          {local.lastEventText}
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled={!isMyTurn || Boolean(local.drawnPlayableCardId)}
            onClick={() => {
              soundService.tap();
              applyLocalDraw(0);
            }}
            className="w-11 h-16 sm:w-13 sm:h-[76px] rounded-xl border-2 border-[var(--md-outline)]/65 bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] font-bold text-[10px] sm:text-xs flex flex-col items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <span>ROBAR</span>
            <span className="text-[9px] text-[var(--md-on-surface-variant)]/80">({local.deck.length})</span>
          </button>
          {topCard && <UnoCardButton card={topCard} playable />}
          <div className="flex flex-col items-center gap-1 text-xs">
            <span className={`w-5 h-5 rounded-full ${UNO_COLOR_STYLES[local.activeColor].dot}`} />
            <span className="font-semibold text-[var(--md-on-surface-variant)]">
              {local.direction === 1 ? '↻' : '↺'}
            </span>
          </div>
        </div>
      </div>

      {local.phase === 'playing' ? (
        <div className="shrink-0 flex flex-col gap-1.5">
          {pendingWildCardId && (
            <div className="flex items-center justify-center gap-1.5 p-1.5 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)]">
              <span className="text-xs font-semibold">Color:</span>
              {(['red', 'blue', 'green', 'yellow'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    applyLocalPlay(0, pendingWildCardId, col);
                    setPendingWildCardId(null);
                  }}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${UNO_COLOR_STYLES[col].bg}`}
                >
                  {UNO_COLOR_STYLES[col].label}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1 sm:gap-1.5 max-h-[156px] land:max-h-none overflow-y-auto land:overflow-y-hidden native-scroll py-0.5">
            {local.hands[0].map((card) => {
              const playable =
                isMyTurn &&
                (!local.drawnPlayableCardId || local.drawnPlayableCardId === card.id) &&
                isUnoCardPlayable(card, topCard, local.activeColor);
              return (
                <UnoCardButton
                  key={card.id}
                  card={card}
                  disabled={!playable}
                  playable={playable}
                  onClick={() => {
                    if (!playable) return;
                    soundService.tap();
                    if (card.color === 'wild') setPendingWildCardId(card.id);
                    else applyLocalPlay(0, card.id);
                  }}
                />
              );
            })}
          </div>

          {isMyTurn && local.drawnPlayableCardId && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setLocal((prev) => ({
                    ...prev,
                    drawnPlayableCardId: null,
                    turnSeat:
                      (((0 + prev.direction) % prev.playerCount) + prev.playerCount) %
                      prev.playerCount,
                    lastEventText: 'Guardaste la carta robada.',
                  }))
                }
                className="min-h-[38px] px-5 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Pasar turno
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="shrink-0 flex justify-center">
          <button
            type="button"
            onClick={() => {
              statsRecordedRef.current = false;
              setRoundNonce((n) => n + 1);
              setLocal(createLocalUno(localCount));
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
