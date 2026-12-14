import React, { useEffect, useRef, useState } from 'react';
import {
  MONOPOLY_GROUP_COLORS,
  MONOPOLY_SQUARES,
  type MonopolyCoreState,
  advanceMonopolyTurn,
  applyMonopolyBuild,
  applyMonopolyBuy,
  applyMonopolyDeclineBuy,
  applyMonopolyEndTurn,
  applyMonopolyMortgage,
  applyMonopolyRoll,
  applyMonopolySellHouse,
  canBuildMonopolyHouse,
  createMonopolyBoardState,
  startMonopolyMatch,
} from '../../../server/catanMonopolyLogic';
import type {
  MonopolyPlayerDTO,
  MonopolyPublicState,
  MonopolySquareOwnershipDTO,
} from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type MonopolyMode = 'ai-2p' | 'ai-4p' | 'local-2p' | 'online';

interface MonopolyGameProps {
  mode: MonopolyMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const TOKEN_COLORS = ['bg-rose-600', 'bg-sky-600', 'bg-amber-500', 'bg-emerald-600'];

function createLocalMonopoly(playerCount: number): MonopolyCoreState {
  const core: MonopolyCoreState = {
    phase: 'rolling',
    activeSeats: [],
    players: new Map(),
    boardState: createMonopolyBoardState(),
    turnSeat: 0,
    lastDice: null,
    doublesCount: 0,
    winnerSeat: null,
    lastEventText: '',
  };
  startMonopolyMatch(
    core,
    Array.from({ length: playerCount }, (_, i) => i)
  );
  return core;
}

function cloneCore(core: MonopolyCoreState): MonopolyCoreState {
  const players = new Map(
    [...core.players.entries()].map(([k, v]) => [k, { ...v }])
  );
  const boardState: Record<number, MonopolySquareOwnershipDTO> = {};
  for (const [k, v] of Object.entries(core.boardState)) {
    boardState[Number(k)] = { ...v };
  }
  return {
    ...core,
    players,
    boardState,
    lastDice: core.lastDice ? [...core.lastDice] as [number, number] : null,
  };
}

function gridCoordForSquare(idx: number): { row: number; col: number } {
  if (idx <= 10) return { row: 11, col: 11 - idx };
  if (idx <= 20) return { row: 11 - (idx - 10), col: 1 };
  if (idx <= 30) return { row: 1, col: 1 + (idx - 20) };
  return { row: 1 + (idx - 30), col: 11 };
}

export const MonopolyGame: React.FC<MonopolyGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'monopoly',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const localCount = mode === 'ai-4p' ? 4 : 2;
  const [local, setLocal] = useState<MonopolyCoreState>(() => createLocalMonopoly(localCount));
  const [inspectIdx, setInspectIdx] = useState<number>(1);
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: MonopolyPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'monopoly'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    statsRecordedRef.current = false;
    if (mode !== 'online') {
      setLocal(createLocalMonopoly(mode === 'ai-4p' ? 4 : 2));
      setInspectIdx(1);
    }
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–4 jugadores)');
      else
        onMetaChange(
          `Turno J${onlineState.turnSeat + 1} · Tu saldo: ${
            onlineState.players.find((p) => p.seat === online.room?.mySeat)?.money ?? 0
          }M`
        );
    } else {
      onMetaChange(
        `Turno: ${
          mode === 'local-2p'
            ? `J${local.turnSeat + 1}`
            : local.turnSeat === 0
              ? 'Tú'
              : `Bot ${local.turnSeat}`
        } · Tu saldo: ${local.players.get(0)?.money ?? 0}M`
      );
    }
  }, [local, mode, onMetaChange, online.room?.mySeat, onlineState]);

  const recordWin = (won: boolean, allowXoin: boolean) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      monopoly: {
        played: prev.monopoly.played + 1,
        won: prev.monopoly.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (won && allowXoin) {
      storageService.addXoin(30, 'Victoria en Monopoly');
    }
  };

  useEffect(() => {
    if (mode !== 'online' && local.phase === 'finished') {
      recordWin(local.winnerSeat === 0, mode !== 'local-2p');
    }
    if (mode === 'online' && onlineState?.phase === 'finished' && online.room) {
      recordWin(onlineState.winnerSeat === online.room.mySeat, true);
    }
  }, [local.phase, local.winnerSeat, mode, onlineState, online.room]);

  // Bot automation in ai-2p / ai-4p
  useEffect(() => {
    if ((mode !== 'ai-2p' && mode !== 'ai-4p') || local.phase === 'finished') return;
    if (local.turnSeat === 0) return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      setLocal((prev) => {
        const next = cloneCore(prev);
        const p = next.players.get(seat);
        if (!p || next.turnSeat !== seat) return prev;
        if (next.phase === 'rolling') {
          if (p.inJail && p.money >= 300) {
            p.money -= 50;
            p.inJail = false;
            p.jailTurns = 0;
          }
          applyMonopolyRoll(next, seat);
        } else if (next.phase === 'awaiting_buy') {
          const sq = MONOPOLY_SQUARES[p.pos];
          if (p.money >= (sq.price ?? 0) + 120) applyMonopolyBuy(next, seat);
          else applyMonopolyDeclineBuy(next, seat);
        } else if (next.phase === 'turn_end') {
          // Try building if rich
          if (p.money > 450) {
            for (const sq of MONOPOLY_SQUARES) {
              if (canBuildMonopolyHouse(next, seat, sq.idx)) {
                applyMonopolyBuild(next, seat, sq.idx);
                break;
              }
            }
          }
          applyMonopolyEndTurn(next, seat);
        }
        return next;
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  if (mode === 'online' && (!online.room || !onlineState || onlineState.phase === 'waiting' || online.room.playerCount < online.room.minPlayers)) {
    return (
      <OnlineRoomLobby
        gameId="monopoly"
        gameName="Monopoly"
        subtitle="Sala temporal para 2–4 jugadores · Compra calles, edifica y evita la bancarrota"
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

  const isOnline = mode === 'online';
  const mySeat = isOnline ? online.room!.mySeat : mode === 'local-2p' ? local.turnSeat : 0;

  const viewState: {
    phase: MonopolyPublicState['phase'];
    turnSeat: number;
    lastDice: [number, number] | null;
    players: MonopolyPlayerDTO[];
    boardState: Record<number, MonopolySquareOwnershipDTO>;
    winnerSeat: number | null;
    lastEventText: string;
  } = isOnline
    ? onlineState!
    : {
        phase: local.phase,
        turnSeat: local.turnSeat,
        lastDice: local.lastDice,
        players: local.activeSeats.map((s) => {
          const p = local.players.get(s)!;
          return {
            seat: s,
            connected: true,
            money: p.money,
            pos: p.pos,
            inJail: p.inJail,
            jailTurns: p.jailTurns,
            bankrupt: p.bankrupt,
          };
        }),
        boardState: local.boardState,
        winnerSeat: local.winnerSeat,
        lastEventText: local.lastEventText,
      };

  const isMyTurn = viewState.phase !== 'finished' && viewState.turnSeat === mySeat;

  const monopolyTimer = useTurnTimer({
    enabled: !isOnline && local.phase !== 'finished',
    isTurnActive:
      !isOnline &&
      local.phase !== 'finished' &&
      (mode === 'local-2p' || local.turnSeat === 0),
    turnKey: `${local.turnSeat}-${local.phase}-${local.players.get(local.turnSeat)?.pos ?? 0}-${local.doublesCount}-${local.players.get(local.turnSeat)?.money ?? 0}`,
    strikeKey: mode === 'local-2p' ? local.turnSeat : 0,
    durationSec: 90,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (isOnline || local.phase === 'finished') return;
      const seat = local.turnSeat;
      if (mode !== 'local-2p' && seat !== 0) return;
      soundService.step();
      setLocal((prev) => {
        if (prev.phase === 'finished' || prev.turnSeat !== seat) return prev;
        const next = cloneCore(prev);
        if (next.phase === 'awaiting_buy') {
          applyMonopolyDeclineBuy(next, seat);
        }
        advanceMonopolyTurn(next);
        next.lastEventText = `Tiempo agotado (${mode === 'local-2p' ? `J${seat + 1}` : 'Tú'}) · Turno cedido.`;
        return next;
      });
    },
    onForfeit: () => {
      if (isOnline || local.phase === 'finished') return;
      const seat = local.turnSeat;
      if (mode !== 'local-2p' && seat !== 0) return;
      soundService.error();
      setLocal((prev) => {
        if (prev.phase === 'finished') return prev;
        const next = cloneCore(prev);
        const p = next.players.get(seat);
        if (p) {
          p.bankrupt = true;
          p.money = 0;
        }
        const alive = next.activeSeats.filter((s) => !next.players.get(s)?.bankrupt);
        const winner =
          mode !== 'local-2p'
            ? next.activeSeats.find((s) => s !== 0 && !next.players.get(s)?.bankrupt) ?? 1
            : alive[0] ?? (seat === 0 ? 1 : 0);
        next.phase = 'finished';
        next.winnerSeat = winner;
        next.lastEventText = `2 turnos sin jugar (${mode === 'local-2p' ? `J${seat + 1}` : 'Tú'}) · Gana ${mode === 'local-2p' ? `J${winner + 1}` : 'la IA'}.`;
        return next;
      });
    },
  });
  const activePlayer = viewState.players.find((p) => p.seat === viewState.turnSeat);
  const currentSquare = activePlayer ? MONOPOLY_SQUARES[activePlayer.pos] : MONOPOLY_SQUARES[0];
  const inspectedSq = MONOPOLY_SQUARES[inspectIdx];
  const inspectedOwn = viewState.boardState[inspectIdx];

  const doRoll = () => {
    soundService.tap();
    if (isOnline) online.sendAction({ type: 'monopoly:roll' });
    else
      setLocal((prev) => {
        const next = cloneCore(prev);
        applyMonopolyRoll(next, mySeat);
        setInspectIdx(next.players.get(mySeat)?.pos ?? 0);
        return next;
      });
  };
  const doBuy = () => {
    soundService.tap();
    if (isOnline) online.sendAction({ type: 'monopoly:buy' });
    else
      setLocal((prev) => {
        const next = cloneCore(prev);
        applyMonopolyBuy(next, mySeat);
        return next;
      });
  };
  const doDecline = () => {
    soundService.tap();
    if (isOnline) online.sendAction({ type: 'monopoly:decline_buy' });
    else
      setLocal((prev) => {
        const next = cloneCore(prev);
        applyMonopolyDeclineBuy(next, mySeat);
        return next;
      });
  };
  const doEndTurn = () => {
    soundService.tap();
    if (isOnline) online.sendAction({ type: 'monopoly:end_turn' });
    else
      setLocal((prev) => {
        const next = cloneCore(prev);
        applyMonopolyEndTurn(next, mySeat);
        return next;
      });
  };
  const doPayJail = () => {
    soundService.tap();
    if (isOnline) online.sendAction({ type: 'monopoly:pay_jail' });
    else
      setLocal((prev) => {
        const next = cloneCore(prev);
        const p = next.players.get(mySeat)!;
        if (p.inJail && p.money >= 50) {
          p.money -= 50;
          p.inJail = false;
          p.jailTurns = 0;
          next.lastEventText = `Pagaste 50M de fianza.`;
        }
        return next;
      });
  };

  return (
    <div className="h-full w-full max-w-6xl mx-auto px-2.5 sm:px-5 py-1 flex flex-col gap-1.5 overflow-hidden">
      {isOnline && online.room && onlineState && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1 min-w-[200px]">
            <OnlineRoomBar
              gameId="monopoly"
              gameName="Monopoly"
              room={online.room}
              onLeaveRoom={online.leaveRoom}
            />
          </div>
          {onlineState.phase === 'finished' && (
            <button
              type="button"
              disabled={onlineState.myRematchVoted}
              onClick={() => online.sendAction({ type: 'room:rematch' })}
              className="min-h-[38px] px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
            >
              {onlineState.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/${onlineState.players.length})`
                : `Revancha (${onlineState.rematchVotes}/${onlineState.players.length})`}
            </button>
          )}
        </div>
      )}

      {/* Split Workspace: 11x11 Board + Side HUD & Inspector */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_270px] lg:grid-cols-[minmax(0,1fr)_310px] gap-2 overflow-hidden">
        {/* 11x11 Perimeter Board container */}
        <div
          className="flex-1 min-h-0 w-full flex items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="aspect-square rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-emerald-50/70 dark:bg-neutral-900 p-1 grid grid-cols-11 grid-rows-11 gap-0.5 relative"
            style={{ width: 'min(100cqw, 100cqh)' }}
          >
        {MONOPOLY_SQUARES.map((sq) => {
          const { row, col } = gridCoordForSquare(sq.idx);
          const own = viewState.boardState[sq.idx];
          const playersHere = viewState.players.filter((p) => !p.bankrupt && p.pos === sq.idx);
          const colorHex = sq.group ? MONOPOLY_GROUP_COLORS[sq.group] : null;
          const isInspected = inspectIdx === sq.idx;

          return (
            <button
              key={sq.idx}
              type="button"
              onClick={() => setInspectIdx(sq.idx)}
              style={{ gridRowStart: row, gridColumnStart: col }}
              title={sq.name}
              className={`relative rounded border flex flex-col justify-between items-center p-0.5 text-[8px] sm:text-[9px] leading-tight overflow-hidden cursor-pointer ${
                isInspected
                  ? 'border-neutral-950 dark:border-white ring-1 ring-neutral-950 dark:ring-white bg-white dark:bg-neutral-800'
                  : 'border-neutral-300 dark:border-neutral-700 bg-white/90 dark:bg-neutral-950/90'
              } ${own?.mortgaged ? 'opacity-50' : ''}`}
            >
              {colorHex ? (
                <div className="w-full h-1.5 rounded-sm shrink-0" style={{ backgroundColor: colorHex }} />
              ) : (
                <div className="w-full h-1" />
              )}
              <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate w-full text-center">
                {sq.idx === 0
                  ? 'GO'
                  : sq.idx === 10
                    ? '🔒'
                    : sq.idx === 20
                      ? '🅿'
                      : sq.idx === 30
                        ? '👮'
                        : sq.kind === 'chance'
                          ? '?'
                          : sq.kind === 'chest'
                            ? '📦'
                            : sq.kind === 'tax'
                              ? '💸'
                              : sq.price}
              </span>
              <div className="flex flex-wrap justify-center gap-0.5 min-h-[8px]">
                {own && own.ownerSeat !== null && (
                  <span
                    className={`w-1.5 h-1.5 rounded-sm ${TOKEN_COLORS[own.ownerSeat % 4]}`}
                    title={`Propiedad J${own.ownerSeat + 1}`}
                  />
                )}
                {own && own.houses > 0 && (
                  <span className="text-[7px] font-black text-emerald-600 dark:text-emerald-400">
                    {own.houses === 5 ? 'H' : own.houses}
                  </span>
                )}
              </div>
              {playersHere.length > 0 && (
                <div className="absolute inset-0 flex items-center justify-center gap-0.5 pointer-events-none">
                  {playersHere.map((ph) => (
                    <span
                      key={ph.seat}
                      className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border border-white shadow ${
                        TOKEN_COLORS[ph.seat % 4]
                      }`}
                    />
                  ))}
                </div>
              )}
            </button>
          );
        })}

        {/* Center arena */}
        <div
          style={{ gridRow: '2 / 11', gridColumn: '2 / 11' }}
          className="rounded-xl bg-white/85 dark:bg-neutral-950/85 border border-neutral-200 dark:border-neutral-800 p-1.5 sm:p-4 flex flex-col items-center justify-center text-center gap-1.5 sm:gap-2 overflow-hidden"
        >
          <div className="text-[10px] sm:text-xs font-medium text-neutral-700 dark:text-neutral-300 line-clamp-2 sm:line-clamp-3">
            {viewState.lastEventText}
          </div>
          {viewState.lastDice && (
            <div className="flex gap-1.5 sm:gap-2">
              {viewState.lastDice.map((d, i) => (
                <span
                  key={i}
                  className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 font-black text-xs sm:text-sm flex items-center justify-center"
                >
                  {d}
                </span>
              ))}
            </div>
          )}

          {viewState.phase === 'finished' ? (
            !isOnline && (
              <button
                type="button"
                onClick={() => {
                  statsRecordedRef.current = false;
                  setRoundNonce((n) => n + 1);
                  setLocal(createLocalMonopoly(localCount));
                }}
                className="min-h-[36px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] sm:text-xs font-bold cursor-pointer"
              >
                Nueva partida
              </button>
            )
          ) : isMyTurn ? (
            <div className="flex flex-wrap justify-center gap-1 sm:gap-1.5">
              {viewState.phase === 'rolling' && (
                <>
                  <button
                    type="button"
                    onClick={doRoll}
                    className="min-h-[36px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] sm:text-xs font-bold cursor-pointer"
                  >
                    Tirar dados
                  </button>
                  {activePlayer?.inJail && activePlayer.money >= 50 && (
                    <button
                      type="button"
                      onClick={doPayJail}
                      className="min-h-[36px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-[11px] sm:text-xs font-semibold cursor-pointer"
                    >
                      Fianza 50M
                    </button>
                  )}
                </>
              )}
              {viewState.phase === 'awaiting_buy' && (
                <>
                  <button
                    type="button"
                    onClick={doBuy}
                    className="min-h-[36px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-emerald-600 text-white text-[11px] sm:text-xs font-bold cursor-pointer"
                  >
                    Comprar ({currentSquare.price}M)
                  </button>
                  <button
                    type="button"
                    onClick={doDecline}
                    className="min-h-[36px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-[11px] sm:text-xs font-semibold cursor-pointer"
                  >
                    Pasar
                  </button>
                </>
              )}
              {viewState.phase === 'turn_end' && (
                <button
                  type="button"
                  onClick={doEndTurn}
                  className="min-h-[36px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] sm:text-xs font-bold cursor-pointer"
                >
                  Terminar turno
                </button>
              )}
            </div>
          ) : (
            <div className="text-[11px] text-neutral-400">Esperando turno rival...</div>
          )}
          </div>
        </div>
        </div>

        {/* Right / Bottom HUD + Inspector */}
        <div className="shrink-0 md:h-full flex flex-col justify-between gap-1.5 min-h-0">
          <div
            className={`grid ${
              viewState.players.length <= 2 ? 'grid-cols-2 md:grid-cols-1' : 'grid-cols-4 md:grid-cols-2'
            } gap-1`}
          >
            {viewState.players.map((p) => (
              <div
                key={p.seat}
                className={`rounded-xl border px-2 py-1.5 text-[11px] flex items-center gap-1.5 ${
                  viewState.turnSeat === p.seat && viewState.phase !== 'finished'
                    ? 'border-neutral-900 dark:border-white bg-neutral-100 dark:bg-neutral-800'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900'
                } ${p.bankrupt ? 'opacity-45' : ''}`}
              >
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${TOKEN_COLORS[p.seat % 4]}`} />
                <div className="min-w-0 flex-1 flex items-center justify-between gap-1">
                  <span className="font-bold truncate">
                    {!isOnline && mode !== 'local-2p'
                      ? p.seat === 0
                        ? 'Tú'
                        : `Bot ${p.seat}`
                      : `J${p.seat + 1}`}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-neutral-600 dark:text-neutral-300 shrink-0">
                    {p.bankrupt ? 'Quiebra' : `${p.money}M`}
                    {p.inJail ? ' 🔒' : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {!isOnline && (
            <TurnTimerBar
              timer={monopolyTimer}
              label={mode === 'local-2p' ? `Turno J${local.turnSeat + 1}` : 'Tu turno'}
              compact
            />
          )}

          {/* Selected square details & management */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-2.5 flex flex-wrap md:flex-col items-center md:items-stretch justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5 truncate">
                {inspectedSq.group && (
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: MONOPOLY_GROUP_COLORS[inspectedSq.group] }}
                  />
                )}
                <span className="truncate">{inspectedSq.name}</span>
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {inspectedSq.price
                  ? `Precio: ${inspectedSq.price}M · ${
                      inspectedOwn?.ownerSeat !== null && inspectedOwn?.ownerSeat !== undefined
                        ? `Dueño: J${inspectedOwn.ownerSeat + 1}${
                            inspectedOwn.mortgaged
                              ? ' (Hipotecada)'
                              : inspectedOwn.houses > 0
                                ? ` · ${inspectedOwn.houses === 5 ? 'Hotel' : `${inspectedOwn.houses} casas`}`
                                : ''
                          }`
                        : 'Libre'
                    }`
                  : 'Casilla especial'}
              </div>
            </div>

            {isMyTurn && inspectedOwn?.ownerSeat === mySeat && (
              <div className="flex flex-wrap gap-1.5 shrink-0">
                {inspectedSq.kind === 'property' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (isOnline) online.sendAction({ type: 'monopoly:build', squareIdx: inspectIdx });
                        else
                          setLocal((prev) => {
                            const next = cloneCore(prev);
                            applyMonopolyBuild(next, mySeat, inspectIdx);
                            return next;
                          });
                      }}
                      className="min-h-[36px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      +Casa ({inspectedSq.houseCost}M)
                    </button>
                    {inspectedOwn.houses > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isOnline)
                            online.sendAction({ type: 'monopoly:sell_house', squareIdx: inspectIdx });
                          else
                            setLocal((prev) => {
                              const next = cloneCore(prev);
                              applyMonopolySellHouse(next, mySeat, inspectIdx);
                              return next;
                            });
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-[11px] font-semibold cursor-pointer"
                      >
                        -Casa
                      </button>
                    )}
                  </>
                )}
                {inspectedOwn.houses === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isOnline)
                        online.sendAction({ type: 'monopoly:mortgage', squareIdx: inspectIdx });
                      else
                        setLocal((prev) => {
                          const next = cloneCore(prev);
                          applyMonopolyMortgage(next, mySeat, inspectIdx);
                          return next;
                        });
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-[11px] font-semibold cursor-pointer"
                  >
                    {inspectedOwn.mortgaged ? 'Deshipotecar' : 'Hipotecar'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
