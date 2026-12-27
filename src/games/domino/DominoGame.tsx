import React, { useEffect, useRef, useState } from 'react';
import { canPlaceDominoTile, createDominoSet } from '../../../server/tableGamesLogic';
import type {
  DominoChainTileDTO,
  DominoPublicState,
  DominoTileDTO,
} from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type DominoMode = 'ai-2p' | 'ai-4p' | 'online';

interface DominoGameProps {
  mode: DominoMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const PIP_GRID: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const PipHalf: React.FC<{ pips: number; compact?: boolean }> = ({ pips, compact }) => {
  const active = PIP_GRID[pips] ?? [];
  return (
    <div
      className={`${
        compact ? 'w-5 h-5 p-0.5' : 'w-6 h-6 sm:w-7 sm:h-7 p-1'
      } grid grid-cols-3 grid-rows-3 place-items-center`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={`${compact ? 'w-1 h-1' : 'w-1.5 h-1.5'} rounded-full ${
            active.includes(i) ? 'bg-[var(--md-tertiary)]' : 'bg-transparent'
          }`}
        />
      ))}
    </div>
  );
};

const DominoTileView: React.FC<{
  a: number;
  b: number;
  vertical?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  disabled?: boolean;
  compact?: boolean;
  onClick?: () => void;
}> = ({
  a,
  b,
  vertical = false,
  selected = false,
  highlighted = false,
  disabled = false,
  compact = false,
  onClick,
}) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      disabled={onClick ? disabled : undefined}
      onClick={onClick}
      aria-label={`Ficha ${a}-${b}`}
      className={`inline-flex ${vertical ? 'flex-col' : 'flex-row'} items-center rounded-lg border bg-[var(--md-surface-container-low)] shadow-sm transition-all select-none ${
        selected
          ? 'border-[var(--md-tertiary)] ring-2 ring-[var(--md-tertiary)] -translate-y-1'
          : highlighted
            ? 'border-emerald-500 ring-1 ring-emerald-500/40'
            : 'border-[var(--md-outline-variant)]/65'
      } ${onClick && !disabled ? 'cursor-pointer active:scale-95' : ''} ${
        onClick && disabled ? 'opacity-50 cursor-not-allowed' : ''
      }`}
    >
      <PipHalf pips={a} compact={compact} />
      <div
        className={`${
          vertical ? 'w-4/5 h-[1px]' : 'h-4/5 w-[1px]'
        } bg-[var(--md-surface-container-highest)]`}
      />
      <PipHalf pips={b} compact={compact} />
    </Tag>
  );
};

interface LocalDominoState {
  phase: 'playing' | 'finished';
  playerCount: number;
  hands: DominoTileDTO[][];
  boneyard: DominoTileDTO[];
  chain: DominoChainTileDTO[];
  leftEnd: number | null;
  rightEnd: number | null;
  turnSeat: number;
  passes: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
}

function createLocalDomino(playerCount: number): LocalDominoState {
  const all = createDominoSet();
  const hands: DominoTileDTO[][] = Array.from({ length: playerCount }, () => all.splice(0, 7));
  let starter = 0;
  let bestD = -1;
  for (let s = 0; s < playerCount; s++) {
    for (const t of hands[s]) {
      if (t.a === t.b && t.a > bestD) {
        bestD = t.a;
        starter = s;
      }
    }
  }
  return {
    phase: 'playing',
    playerCount,
    hands,
    boneyard: all,
    chain: [],
    leftEnd: null,
    rightEnd: null,
    turnSeat: starter,
    passes: 0,
    winnerSeat: null,
    lastEventText: `${starter === 0 ? 'Empiezas tú' : `Empieza Bot ${starter}`}${bestD >= 0 ? ` (doble ${bestD})` : ''}.`,
  };
}

export const DominoGame: React.FC<DominoGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'domino',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const localCount = mode === 'ai-4p' ? 4 : 2;
  const [local, setLocal] = useState<LocalDominoState>(() => createLocalDomino(localCount));
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: DominoPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'domino'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    setSelectedTileId(null);
    statsRecordedRef.current = false;
    if (mode !== 'online') setLocal(createLocalDomino(mode === 'ai-4p' ? 4 : 2));
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–4 jugadores)');
      else
        onMetaChange(
          onlineState.leftEnd !== null
            ? `Extremos: ${onlineState.leftEnd} · ${onlineState.rightEnd} · Pozo: ${onlineState.boneyardCount}`
            : `Mesa abierta · Pozo: ${onlineState.boneyardCount}`
        );
    } else {
      onMetaChange(
        local.leftEnd !== null
          ? `Extremos: ${local.leftEnd} · ${local.rightEnd} · Pozo: ${local.boneyard.length}`
          : `Pozo: ${local.boneyard.length}`
      );
    }
  }, [local, mode, onMetaChange, onlineState]);

  const recordWin = (won: boolean) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      domino: {
        played: prev.domino.played + 1,
        won: prev.domino.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (won) {
      storageService.addXoin(20, 'Victoria en Dominó');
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

  const playLocalDomino = (seat: number, tileId: string, end: 'left' | 'right') => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat) return prev;
      const hands = prev.hands.map((h) => [...h]);
      const idx = hands[seat].findIndex((t) => t.id === tileId);
      if (idx < 0) return prev;
      const tile = hands[seat][idx];
      const fit = canPlaceDominoTile(tile, prev.leftEnd, prev.rightEnd);
      const chain = [...prev.chain];
      let leftEnd = prev.leftEnd;
      let rightEnd = prev.rightEnd;

      if (chain.length === 0) {
        hands[seat].splice(idx, 1);
        chain.push({ id: tile.id, left: tile.a, right: tile.b, bySeat: seat });
        leftEnd = tile.a;
        rightEnd = tile.b;
      } else if (end === 'left' && fit.canLeft && leftEnd !== null) {
        hands[seat].splice(idx, 1);
        const nl = tile.a === leftEnd ? tile.b : tile.a;
        chain.unshift({ id: tile.id, left: nl, right: leftEnd, bySeat: seat });
        leftEnd = nl;
      } else if (end === 'right' && fit.canRight && rightEnd !== null) {
        hands[seat].splice(idx, 1);
        const nr = tile.a === rightEnd ? tile.b : tile.a;
        chain.push({ id: tile.id, left: rightEnd, right: nr, bySeat: seat });
        rightEnd = nr;
      } else {
        return prev;
      }

      if (hands[seat].length === 0) {
        return {
          ...prev,
          phase: 'finished',
          hands,
          chain,
          leftEnd,
          rightEnd,
          winnerSeat: seat,
          lastEventText: seat === 0 ? '¡Dominó! Has ganado la partida.' : `Bot ${seat} hizo Dominó.`,
        };
      }

      return {
        ...prev,
        hands,
        chain,
        leftEnd,
        rightEnd,
        passes: 0,
        turnSeat: (seat + 1) % prev.playerCount,
        lastEventText: `${seat === 0 ? 'Jugaste' : `Bot ${seat} jugó`} [${tile.a}|${tile.b}].`,
      };
    });
  };

  const drawLocalDomino = (seat: number) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat || prev.boneyard.length === 0) return prev;
      const boneyard = [...prev.boneyard];
      const hands = prev.hands.map((h) => [...h]);
      const tile = boneyard.pop();
      if (tile) hands[seat].push(tile);
      return {
        ...prev,
        boneyard,
        hands,
        lastEventText: `${seat === 0 ? 'Robaste' : `Bot ${seat} robó`} del pozo.`,
      };
    });
  };

  const passLocalDomino = (seat: number) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat) return prev;
      const passes = prev.passes + 1;
      if (passes >= prev.playerCount) {
        let bestPips = 9999;
        let winners: number[] = [];
        for (let s = 0; s < prev.playerCount; s++) {
          const sum = prev.hands[s].reduce((acc, t) => acc + t.a + t.b, 0);
          if (sum < bestPips) {
            bestPips = sum;
            winners = [s];
          } else if (sum === bestPips) winners.push(s);
        }
        const winnerSeat = winners.length === 1 ? winners[0] : 'draw';
        return {
          ...prev,
          phase: 'finished',
          passes,
          winnerSeat,
          lastEventText:
            winnerSeat === 'draw'
              ? `¡Trancado! Empate a ${bestPips} puntos.`
              : `¡Trancado! ${winnerSeat === 0 ? 'Ganas tú' : `Gana Bot ${winnerSeat}`} (${bestPips} pts).`,
        };
      }
      return {
        ...prev,
        passes,
        turnSeat: (seat + 1) % prev.playerCount,
        lastEventText: `${seat === 0 ? 'Pasaste' : `Bot ${seat} pasó`}.`,
      };
    });
  };

  useEffect(() => {
    if (mode === 'online' || local.phase !== 'playing' || local.turnSeat === 0) return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      const hand = local.hands[seat];
      const playable = hand
        .map((t) => ({ tile: t, fit: canPlaceDominoTile(t, local.leftEnd, local.rightEnd) }))
        .filter((x) => x.fit.canLeft || x.fit.canRight);
      if (playable.length > 0) {
        playable.sort((a, b) => b.tile.a + b.tile.b - (a.tile.a + a.tile.b));
        const pick = playable[0];
        playLocalDomino(seat, pick.tile.id, pick.fit.canLeft ? 'left' : 'right');
      } else if (local.boneyard.length > 0) {
        drawLocalDomino(seat);
      } else {
        passLocalDomino(seat);
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  const dominoTimer = useTurnTimer({
    enabled: mode !== 'online' && local.phase === 'playing',
    isTurnActive: local.phase === 'playing' && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${local.chain.length}-${local.boneyard.length}-${local.passes}`,
    durationSec: 70,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode === 'online' || local.phase !== 'playing' || local.turnSeat !== 0) return;
      setSelectedTileId(null);
      soundService.step();
      setLocal((prev) =>
        prev.phase !== 'playing' || prev.turnSeat !== 0
          ? prev
          : {
              ...prev,
              turnSeat: (prev.turnSeat + 1) % prev.playerCount,
              lastEventText: 'Tiempo agotado · Turno cedido.',
            }
      );
    },
    onForfeit: () => {
      if (mode === 'online' || local.phase !== 'playing') return;
      setSelectedTileId(null);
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
          gameId="domino"
          gameName="Dominó"
          subtitle="Sala temporal para 2–4 jugadores · Doble seis clásico"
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
    const hasMove = onlineState.myHand.some((t) => {
      const f = canPlaceDominoTile(t, onlineState.leftEnd, onlineState.rightEnd);
      return f.canLeft || f.canRight;
    });
    const selectedTile = onlineState.myHand.find((t) => t.id === selectedTileId) ?? null;
    const selectedFit = selectedTile
      ? canPlaceDominoTile(selectedTile, onlineState.leftEnd, onlineState.rightEnd)
      : null;

    return (
      <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-2 overflow-hidden">
        <OnlineRoomBar
          gameId="domino"
          gameName="Dominó"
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

        <div className={`shrink-0 grid ${onlineState.players.length <= 2 ? 'grid-cols-2' : 'grid-cols-4'} gap-1.5`}>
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
                {p.tileCount}f {p.pipSum !== null ? `(${p.pipSum}p)` : ''}
              </div>
            </div>
          ))}
        </div>

        <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 flex flex-col items-center gap-2 overflow-hidden">
          <div className="shrink-0 text-xs font-medium text-[var(--md-on-surface-variant)] text-center line-clamp-1">
            {onlineState.lastEventText}
          </div>
          {onlineState.chain.length > 0 ? (
            <div className="flex-1 min-h-0 w-full overflow-y-auto native-scroll flex flex-wrap justify-center content-center items-center gap-1.5 p-1">
              {onlineState.chain.map((t) => (
                <DominoTileView
                  key={t.id}
                  a={t.left}
                  b={t.right}
                  vertical={t.left === t.right}
                  compact
                />
              ))}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--md-on-surface-variant)]/80">
              Mesa vacía — coloca la primera ficha
            </div>
          )}
        </div>

        {onlineState.phase === 'playing' && (
          <div className="shrink-0 flex flex-col gap-1.5 items-center pb-0.5">
            {selectedTile && selectedFit && (
              <div className="flex gap-2">
                {onlineState.chain.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      online.sendAction({ type: 'domino:play', tileId: selectedTile.id, end: 'left' });
                      setSelectedTileId(null);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold cursor-pointer"
                  >
                    Colocar en mesa
                  </button>
                ) : (
                  <>
                    {selectedFit.canLeft && (
                      <button
                        type="button"
                        onClick={() => {
                          online.sendAction({ type: 'domino:play', tileId: selectedTile.id, end: 'left' });
                          setSelectedTileId(null);
                        }}
                        className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold cursor-pointer"
                      >
                        ← Izquierda ({onlineState.leftEnd})
                      </button>
                    )}
                    {selectedFit.canRight && (
                      <button
                        type="button"
                        onClick={() => {
                          online.sendAction({ type: 'domino:play', tileId: selectedTile.id, end: 'right' });
                          setSelectedTileId(null);
                        }}
                        className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold cursor-pointer"
                      >
                        Derecha ({onlineState.rightEnd}) →
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1.5 max-h-[128px] land:max-h-none overflow-y-auto land:overflow-y-hidden native-scroll py-0.5">
              {onlineState.myHand.map((tile) => {
                const fit = canPlaceDominoTile(tile, onlineState.leftEnd, onlineState.rightEnd);
                const playable = isMyTurn && (fit.canLeft || fit.canRight);
                return (
                  <DominoTileView
                    key={tile.id}
                    a={tile.a}
                    b={tile.b}
                    vertical
                    compact
                    highlighted={playable}
                    selected={selectedTileId === tile.id}
                    disabled={!playable}
                    onClick={() => {
                      if (!playable) return;
                      soundService.tap();
                      if (onlineState.chain.length === 0 || (fit.canLeft && !fit.canRight)) {
                        online.sendAction({ type: 'domino:play', tileId: tile.id, end: 'left' });
                        setSelectedTileId(null);
                      } else if (!fit.canLeft && fit.canRight) {
                        online.sendAction({ type: 'domino:play', tileId: tile.id, end: 'right' });
                        setSelectedTileId(null);
                      } else {
                        setSelectedTileId(selectedTileId === tile.id ? null : tile.id);
                      }
                    }}
                  />
                );
              })}
            </div>

            {isMyTurn && !hasMove && (
              <div className="flex gap-2">
                {onlineState.boneyardCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => online.sendAction({ type: 'domino:draw' })}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Robar del pozo ({onlineState.boneyardCount})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => online.sendAction({ type: 'domino:pass' })}
                    className="min-h-[40px] px-4 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs sm:text-sm font-semibold cursor-pointer"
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
  const hasMove = local.hands[0].some((t) => {
    const f = canPlaceDominoTile(t, local.leftEnd, local.rightEnd);
    return f.canLeft || f.canRight;
  });
  const selectedTile = local.hands[0].find((t) => t.id === selectedTileId) ?? null;
  const selectedFit = selectedTile
    ? canPlaceDominoTile(selectedTile, local.leftEnd, local.rightEnd)
    : null;

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-2 overflow-hidden">
      <div className={`shrink-0 grid ${local.playerCount === 2 ? 'grid-cols-2' : 'grid-cols-4'} gap-1.5`}>
        {local.hands.map((h, s) => (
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
              {h.length} fichas
            </div>
          </div>
        ))}
      </div>

      <div className="shrink-0">
        <TurnTimerBar timer={dominoTimer} label="Tu turno" compact />
      </div>

      <div className="flex-1 min-h-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 p-2.5 flex flex-col items-center gap-2 overflow-hidden">
        <div className="shrink-0 text-xs font-medium text-[var(--md-on-surface-variant)] text-center line-clamp-1">
          {local.lastEventText}
        </div>
        {local.chain.length > 0 ? (
          <div className="flex-1 min-h-0 w-full overflow-y-auto native-scroll flex flex-wrap justify-center content-center items-center gap-1.5 p-1">
            {local.chain.map((t) => (
              <DominoTileView
                key={t.id}
                a={t.left}
                b={t.right}
                vertical={t.left === t.right}
                compact
              />
            ))}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs text-[var(--md-on-surface-variant)]/80">
            Mesa vacía — coloca tu ficha
          </div>
        )}
      </div>

      {local.phase === 'playing' ? (
        <div className="shrink-0 flex flex-col gap-1.5 items-center pb-0.5">
          {selectedTile && selectedFit && (
            <div className="flex gap-2">
              {selectedFit.canLeft && (
                <button
                  type="button"
                  onClick={() => {
                    playLocalDomino(0, selectedTile.id, 'left');
                    setSelectedTileId(null);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold cursor-pointer"
                >
                  ← Izquierda ({local.leftEnd})
                </button>
              )}
              {selectedFit.canRight && (
                <button
                  type="button"
                  onClick={() => {
                    playLocalDomino(0, selectedTile.id, 'right');
                    setSelectedTileId(null);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold cursor-pointer"
                >
                  Derecha ({local.rightEnd}) →
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap land:flex-nowrap land:overflow-x-auto justify-center land:justify-start gap-1.5 max-h-[128px] land:max-h-none overflow-y-auto land:overflow-y-hidden native-scroll py-0.5">
            {local.hands[0].map((tile) => {
              const fit = canPlaceDominoTile(tile, local.leftEnd, local.rightEnd);
              const playable = isMyTurn && (fit.canLeft || fit.canRight);
              return (
                <DominoTileView
                  key={tile.id}
                  a={tile.a}
                  b={tile.b}
                  vertical
                  compact
                  highlighted={playable}
                  selected={selectedTileId === tile.id}
                  disabled={!playable}
                  onClick={() => {
                    if (!playable) return;
                    soundService.tap();
                    if (local.chain.length === 0 || (fit.canLeft && !fit.canRight)) {
                      playLocalDomino(0, tile.id, 'left');
                      setSelectedTileId(null);
                    } else if (!fit.canLeft && fit.canRight) {
                      playLocalDomino(0, tile.id, 'right');
                      setSelectedTileId(null);
                    } else {
                      setSelectedTileId(selectedTileId === tile.id ? null : tile.id);
                    }
                  }}
                />
              );
            })}
          </div>

          {isMyTurn && !hasMove && (
            <div className="flex gap-2">
              {local.boneyard.length > 0 ? (
                <button
                  type="button"
                  onClick={() => drawLocalDomino(0)}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Robar del pozo ({local.boneyard.length})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => passLocalDomino(0)}
                  className="min-h-[40px] px-4 rounded-xl border border-[var(--md-outline-variant)]/65 text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Pasar turno
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="shrink-0 flex justify-center pb-0.5">
          <button
            type="button"
            onClick={() => {
              statsRecordedRef.current = false;
              setRoundNonce((n) => n + 1);
              setLocal(createLocalDomino(localCount));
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
