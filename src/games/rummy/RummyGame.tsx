import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  analyzeRummyMeld,
  createRummyDeck,
  findBestAiRummyTurn,
  rackPenaltyTotal,
  validateRummyTurnCommit,
} from '../../../server/rummyLogic';
import type {
  RummyColor,
  RummyMeldDTO,
  RummyPublicState,
  RummyTileDTO,
} from '../../../server/extraTypes';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type RummyMode = 'ai-2p' | 'ai-4p' | 'online';

interface RummyGameProps {
  mode: RummyMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalRummyState {
  phase: 'playing' | 'finished';
  playerCount: number;
  turnSeat: number;
  pool: RummyTileDTO[];
  table: RummyMeldDTO[];
  racks: RummyTileDTO[][];
  opened: boolean[];
  consecutivePasses: number;
  winnerSeat: number | null;
  lastEventText: string;
}

function createLocalRummyGame(playerCount: number): LocalRummyState {
  const deck = createRummyDeck();
  const racks: RummyTileDTO[][] = [];
  for (let s = 0; s < playerCount; s++) {
    racks.push(sortTilesByNum(deck.splice(0, 14)));
  }
  return {
    phase: 'playing',
    playerCount,
    turnSeat: 0,
    pool: deck,
    table: [],
    racks,
    opened: Array(playerCount).fill(false),
    consecutivePasses: 0,
    winnerSeat: null,
    lastEventText: `Partida de Rummy (${playerCount}J). Baja ≥ 30 pts para abrir tu juego.`,
  };
}

function sortTilesByNum(tiles: readonly RummyTileDTO[]): RummyTileDTO[] {
  const colorRank: Record<RummyColor, number> = { red: 0, blue: 1, amber: 2, black: 3 };
  return [...tiles].sort((a, b) => {
    if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
    if (a.num !== b.num) return a.num - b.num;
    return colorRank[a.color] - colorRank[b.color];
  });
}

function sortTilesByColor(tiles: readonly RummyTileDTO[]): RummyTileDTO[] {
  const colorRank: Record<RummyColor, number> = { red: 0, blue: 1, amber: 2, black: 3 };
  return [...tiles].sort((a, b) => {
    if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
    if (colorRank[a.color] !== colorRank[b.color]) return colorRank[a.color] - colorRank[b.color];
    return a.num - b.num;
  });
}

const COLOR_TEXT_CLASS: Record<RummyColor, string> = {
  red: 'text-red-600 dark:text-red-400',
  blue: 'text-blue-600 dark:text-blue-400',
  amber: 'text-amber-600 dark:text-amber-400',
  black: 'text-neutral-900 dark:text-neutral-100',
};

const COLOR_DOT_SYMBOL: Record<RummyColor, string> = {
  red: '●',
  blue: '◆',
  amber: '▲',
  black: '■',
};

const RummyTileView: React.FC<{
  tile: RummyTileDTO;
  selected?: boolean;
  compact?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}> = ({ tile, selected = false, compact = false, onClick, disabled = false }) => {
  const sizeClass = compact
    ? 'w-7 h-10 sm:w-9 sm:h-[46px] text-sm sm:text-base'
    : 'w-9 h-12 sm:w-11 sm:h-[56px] text-base sm:text-lg';

  return (
    <button
      type="button"
      disabled={disabled || !onClick}
      onClick={onClick}
      aria-label={tile.isJoker ? 'Comodín' : `Ficha ${tile.num}`}
      className={`${sizeClass} relative shrink-0 rounded-xl border select-none flex flex-col items-center justify-center font-mono-tabular font-extrabold transition-all shadow-sm ${
        tile.isJoker
          ? 'bg-gradient-to-b from-amber-50 to-rose-50 dark:from-neutral-800 dark:to-neutral-900 border-amber-400 dark:border-amber-500/70 text-rose-600 dark:text-amber-300'
          : 'bg-[#FAF6ED] dark:bg-[#24221E] border-neutral-300 dark:border-neutral-700'
      } ${
        selected
          ? '-translate-y-1.5 ring-2 ring-neutral-950 dark:ring-white shadow-md z-10'
          : onClick && !disabled
          ? 'hover:-translate-y-0.5 active:scale-95 cursor-pointer'
          : 'cursor-default'
      }`}
    >
      {tile.isJoker ? (
        <>
          <span className="leading-none text-base sm:text-lg">★</span>
          <span className="text-[9px] font-sans font-bold tracking-wider uppercase mt-0.5 opacity-85">
            COM
          </span>
        </>
      ) : (
        <>
          <span className={`leading-none ${COLOR_TEXT_CLASS[tile.color]}`}>{tile.num}</span>
          <span className={`text-[9px] leading-none mt-1 opacity-75 ${COLOR_TEXT_CLASS[tile.color]}`}>
            {COLOR_DOT_SYMBOL[tile.color]}
          </span>
        </>
      )}
    </button>
  );
};

export const RummyGame: React.FC<RummyGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'rummy',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const localPlayerCount = mode === 'ai-4p' ? 4 : 2;
  const [local, setLocal] = useState<LocalRummyState>(() =>
    createLocalRummyGame(localPlayerCount)
  );
  const [rackSortMode, setRackSortMode] = useState<'num' | 'color'>('num');

  // Interactive turn draft workspace (authoritative state is snapshotted at turn start)
  const [draftTable, setDraftTable] = useState<RummyMeldDTO[]>([]);
  const [draftRack, setDraftRack] = useState<RummyTileDTO[]>([]);
  const [selectedRackIds, setSelectedRackIds] = useState<string[]>([]);
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([]);
  const [draftError, setDraftError] = useState<string | null>(null);
  const statsRecordedRef = useRef(false);

  const onlineState: RummyPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'rummy'
      ? online.room.snapshot.state
      : null;

  const isOnline = mode === 'online';
  const phase = isOnline ? onlineState?.phase ?? 'waiting' : local.phase;
  const mySeat = isOnline ? onlineState?.mySeat ?? 0 : 0;
  const turnSeat = isOnline ? onlineState?.turnSeat ?? 0 : local.turnSeat;
  const isMyTurn = phase === 'playing' && turnSeat === mySeat;
  const myHasOpened = isOnline ? Boolean(onlineState?.myHasOpened) : local.opened[0];
  const poolCount = isOnline ? onlineState?.poolCount ?? 0 : local.pool.length;
  const authTable = isOnline ? onlineState?.table ?? [] : local.table;
  const authRack = isOnline ? onlineState?.myRack ?? [] : local.racks[0] ?? [];
  const lastEventText = isOnline ? onlineState?.lastEventText ?? '' : local.lastEventText;
  const winnerSeat = isOnline ? onlineState?.winnerSeat ?? null : local.winnerSeat;

  // Reset local state on mode / restart
  useEffect(() => {
    statsRecordedRef.current = false;
    setSelectedRackIds([]);
    setSelectedTableIds([]);
    setDraftError(null);
    if (mode !== 'online') {
      setLocal(createLocalRummyGame(mode === 'ai-4p' ? 4 : 2));
    }
  }, [mode, restartNonce]);

  // Sync draft workspace whenever authoritative rack/table/turn changes
  const authSignature = useMemo(() => {
    const tSig = authTable.map((m) => m.tiles.map((t) => t.id).join(',')).join(';');
    const rSig = authRack.map((t) => t.id).join(',');
    return `${turnSeat}|${phase}|${tSig}|${rSig}`;
  }, [authRack, authTable, phase, turnSeat]);

  useEffect(() => {
    const sortedRack =
      rackSortMode === 'num' ? sortTilesByNum(authRack) : sortTilesByColor(authRack);
    setDraftTable(authTable.map((m) => ({ id: m.id, tiles: [...m.tiles] })));
    setDraftRack(sortedRack);
    setSelectedRackIds([]);
    setSelectedTableIds([]);
    setDraftError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authSignature]);

  // Meta header update
  useEffect(() => {
    if (isOnline) {
      if (!onlineState) onMetaChange('Sala online (2–4 jugadores)');
      else
        onMetaChange(
          `Pozo: ${onlineState.poolCount} · Tus fichas: ${onlineState.myRack.length}`
        );
    } else {
      onMetaChange(`Pozo: ${local.pool.length} · Tus fichas: ${local.racks[0].length}`);
    }
  }, [isOnline, local.pool.length, local.racks, onMetaChange, onlineState]);

  // Record finished match stats & Xoins once
  useEffect(() => {
    if (phase !== 'finished' || winnerSeat === null || statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const won = winnerSeat === mySeat;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      rummy: {
        played: prev.rummy.played + 1,
        won: prev.rummy.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (won) {
      storageService.addXoin(35, 'Victoria en Rummy de Fichas', 'rummy');
      soundService.win();
    } else {
      soundService.error();
    }
  }, [mySeat, onStatsChange, phase, winnerSeat]);

  // AI turn execution in local mode
  useEffect(() => {
    if (isOnline || local.phase !== 'playing' || local.turnSeat === 0) return;
    const aiSeat = local.turnSeat;
    const timer = window.setTimeout(() => {
      setLocal((prev) => {
        if (prev.phase !== 'playing' || prev.turnSeat !== aiSeat) return prev;
        const plan = findBestAiRummyTurn({
          table: prev.table,
          rack: prev.racks[aiSeat],
          hasOpened: prev.opened[aiSeat],
        });

        const racks = prev.racks.map((r) => [...r]);
        const opened = [...prev.opened];
        const pool = [...prev.pool];
        const nextSeat = (aiSeat + 1) % prev.playerCount;

        if (plan.action === 'play') {
          racks[aiSeat] = plan.nextRack;
          opened[aiSeat] = true;
          if (plan.nextRack.length === 0) {
            return {
              ...prev,
              table: plan.nextTable,
              racks,
              opened,
              phase: 'finished',
              winnerSeat: aiSeat,
              lastEventText: `Bot ${aiSeat} vacía su atril y gana la partida.`,
            };
          }
          return {
            ...prev,
            table: plan.nextTable,
            racks,
            opened,
            consecutivePasses: 0,
            turnSeat: nextSeat,
            lastEventText: `Bot ${aiSeat} bajó ${plan.playedCount} ficha${
              plan.playedCount > 1 ? 's' : ''
            } (${plan.pointsMelded} pts).`,
          };
        }

        if (pool.length > 0) {
          const drawn = pool.pop()!;
          racks[aiSeat].push(drawn);
          return {
            ...prev,
            pool,
            racks,
            consecutivePasses: 0,
            turnSeat: nextSeat,
            lastEventText: `Bot ${aiSeat} robó una ficha del pozo.`,
          };
        }

        const nextPasses = prev.consecutivePasses + 1;
        if (nextPasses >= prev.playerCount) {
          let bestSeat = 0;
          let bestPen = Infinity;
          for (let s = 0; s < prev.playerCount; s++) {
            const p = rackPenaltyTotal(racks[s]);
            if (p < bestPen) {
              bestPen = p;
              bestSeat = s;
            }
          }
          return {
            ...prev,
            pool,
            consecutivePasses: nextPasses,
            phase: 'finished',
            winnerSeat: bestSeat,
            lastEventText: `Pozo agotado. ${
              bestSeat === 0 ? '¡Ganas tú' : `Bot ${bestSeat} gana`
            } con ${bestPen} pts en atril.`,
          };
        }

        return {
          ...prev,
          consecutivePasses: nextPasses,
          turnSeat: nextSeat,
          lastEventText: `Bot ${aiSeat} pasó (pozo vacío).`,
        };
      });
    }, 850);

    return () => window.clearTimeout(timer);
  }, [isOnline, local.phase, local.playerCount, local.turnSeat]);

  const drawOrPass = useCallback(
    (byTimeout = false) => {
      if (!isMyTurn) return;
      soundService.tap();
      setSelectedRackIds([]);
      setSelectedTableIds([]);
      setDraftError(null);
      if (isOnline) {
        online.sendAction({ type: 'rummy:draw_pass' });
        return;
      }
      setLocal((prev) => {
        if (prev.phase !== 'playing' || prev.turnSeat !== 0) return prev;
        const pool = [...prev.pool];
        const racks = prev.racks.map((r) => [...r]);
        const nextSeat = (0 + 1) % prev.playerCount;
        if (pool.length > 0) {
          const drawn = pool.pop()!;
          racks[0].push(drawn);
          return {
            ...prev,
            pool,
            racks,
            consecutivePasses: 0,
            turnSeat: nextSeat,
            lastEventText: byTimeout
              ? 'Tiempo agotado: robaste 1 ficha automáticamente.'
              : 'Robaste 1 ficha del pozo.',
          };
        }
        const nextPasses = prev.consecutivePasses + 1;
        if (nextPasses >= prev.playerCount) {
          let bestSeat = 0;
          let bestPen = Infinity;
          for (let s = 0; s < prev.playerCount; s++) {
            const p = rackPenaltyTotal(racks[s]);
            if (p < bestPen) {
              bestPen = p;
              bestSeat = s;
            }
          }
          return {
            ...prev,
            consecutivePasses: nextPasses,
            phase: 'finished',
            winnerSeat: bestSeat,
            lastEventText: `Pozo vacío sin jugadas. ${
              bestSeat === 0 ? '¡Ganas tú' : `Bot ${bestSeat} gana`
            } con ${bestPen} pts.`,
          };
        }
        return {
          ...prev,
          consecutivePasses: nextPasses,
          turnSeat: nextSeat,
          lastEventText: byTimeout ? 'Tiempo agotado: turno pasado.' : 'Pasaste turno (pozo vacío).',
        };
      });
    },
    [isMyTurn, isOnline, online]
  );

  // Local turn timer (100s, 2 timeouts = forfeit)
  const localTimer = useTurnTimer({
    enabled: !isOnline && local.phase === 'playing',
    isTurnActive: !isOnline && local.phase === 'playing' && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${local.pool.length}-${local.table.length}`,
    durationSec: 100,
    resetKey: `${mode}-${restartNonce}`,
    onTimeout: () => drawOrPass(true),
    onForfeit: () => {
      setLocal((prev) => ({
        ...prev,
        phase: 'finished',
        winnerSeat: 1,
        lastEventText: 'Perdiste por acumular 2 turnos sin jugar.',
      }));
    },
  });

  // Draft editing computations
  const selectedTiles = useMemo(() => {
    const rackMap = new Map(draftRack.map((t) => [t.id, t]));
    const tableMap = new Map<string, RummyTileDTO>();
    for (const m of draftTable) {
      for (const t of m.tiles) tableMap.set(t.id, t);
    }
    const list: RummyTileDTO[] = [];
    for (const id of selectedRackIds) {
      const t = rackMap.get(id);
      if (t) list.push(t);
    }
    for (const id of selectedTableIds) {
      const t = tableMap.get(id);
      if (t) list.push(t);
    }
    return list;
  }, [draftRack, draftTable, selectedRackIds, selectedTableIds]);

  const selectionAnalysis = useMemo(() => {
    if (selectedTiles.length === 0) return null;
    return analyzeRummyMeld(selectedTiles);
  }, [selectedTiles]);

  const draftPlayedFromRack = authRack.length - draftRack.length;

  const toggleRackTile = (id: string) => {
    if (!isMyTurn) return;
    soundService.tap();
    setDraftError(null);
    setSelectedRackIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleTableTile = (id: string) => {
    if (!isMyTurn) return;
    if (!myHasOpened) {
      soundService.error();
      setDraftError('Antes de abrir con ≥ 30 pts no puedes mover fichas que ya estaban en la mesa.');
      return;
    }
    soundService.tap();
    setDraftError(null);
    setSelectedTableIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSortRack = (kind: 'num' | 'color') => {
    soundService.tap();
    setRackSortMode(kind);
    setDraftRack((prev) => (kind === 'num' ? sortTilesByNum(prev) : sortTilesByColor(prev)));
  };

  const handleResetDraft = () => {
    soundService.tap();
    const sorted =
      rackSortMode === 'num' ? sortTilesByNum(authRack) : sortTilesByColor(authRack);
    setDraftTable(authTable.map((m) => ({ id: m.id, tiles: [...m.tiles] })));
    setDraftRack(sorted);
    setSelectedRackIds([]);
    setSelectedTableIds([]);
    setDraftError(null);
  };

  const handleCreateNewMeldFromSelected = () => {
    if (!isMyTurn || selectedTiles.length < 3) return;
    const check = analyzeRummyMeld(selectedTiles);
    if (!check.valid) {
      soundService.error();
      setDraftError(check.reason || 'Combinación no válida.');
      return;
    }

    const movingRack = new Set(selectedRackIds);
    const movingTable = new Set(selectedTableIds);

    const nextTable: RummyMeldDTO[] = [];
    for (const m of draftTable) {
      const kept = m.tiles.filter((t) => !movingTable.has(t.id));
      if (kept.length > 0) {
        const recheck = analyzeRummyMeld(kept);
        nextTable.push({
          id: m.id,
          tiles: recheck.valid ? recheck.orderedTiles : kept,
        });
      }
    }
    nextTable.push({
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tiles: check.orderedTiles,
    });

    soundService.step();
    setDraftTable(nextTable);
    setDraftRack((prev) => prev.filter((t) => !movingRack.has(t.id)));
    setSelectedRackIds([]);
    setSelectedTableIds([]);
    setDraftError(null);
  };

  const handleAddSelectedToTableMeld = (targetMeldId: string) => {
    if (!isMyTurn || selectedTiles.length === 0) return;
    if (!myHasOpened) {
      soundService.error();
      setDraftError('Primero debes abrir la partida bajando combinaciones nuevas de tu atril que sumen ≥ 30 pts.');
      return;
    }

    const targetIdx = draftTable.findIndex((m) => m.id === targetMeldId);
    if (targetIdx === -1) return;

    const movingRack = new Set(selectedRackIds);
    const movingTable = new Set(selectedTableIds);
    // Avoid pulling tiles out of the target meld itself into itself
    const targetOriginalTiles = draftTable[targetIdx].tiles.filter(
      (t) => !movingTable.has(t.id)
    );
    const incomingTiles = selectedTiles;
    const mergedAttempt = [...targetOriginalTiles, ...incomingTiles];
    const check = analyzeRummyMeld(mergedAttempt);

    if (!check.valid) {
      soundService.error();
      setDraftError(
        check.reason || 'Las fichas seleccionadas no encajan válidamente en esa combinación.'
      );
      return;
    }

    const nextTable: RummyMeldDTO[] = [];
    for (let i = 0; i < draftTable.length; i++) {
      if (i === targetIdx) {
        nextTable.push({ id: draftTable[i].id, tiles: check.orderedTiles });
      } else {
        const kept = draftTable[i].tiles.filter((t) => !movingTable.has(t.id));
        if (kept.length > 0) {
          const recheck = analyzeRummyMeld(kept);
          nextTable.push({
            id: draftTable[i].id,
            tiles: recheck.valid ? recheck.orderedTiles : kept,
          });
        }
      }
    }

    soundService.step();
    setDraftTable(nextTable);
    setDraftRack((prev) => prev.filter((t) => !movingRack.has(t.id)));
    setSelectedRackIds([]);
    setSelectedTableIds([]);
    setDraftError(null);
  };

  const handleConfirmTurn = () => {
    if (!isMyTurn) return;
    const validation = validateRummyTurnCommit({
      prevTable: authTable,
      prevRack: authRack,
      hasOpened: myHasOpened,
      proposedTable: draftTable,
    });

    if (!validation.ok) {
      soundService.error();
      setDraftError(validation.error);
      return;
    }

    soundService.step();
    setDraftError(null);
    setSelectedRackIds([]);
    setSelectedTableIds([]);

    if (isOnline) {
      online.sendAction({ type: 'rummy:commit', table: validation.normalizedTable });
      return;
    }

    localTimer.registerAction();
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== 0) return prev;
      const racks = prev.racks.map((r) => [...r]);
      const opened = [...prev.opened];
      racks[0] = sortTilesByNum(validation.normalizedNextRack);
      const wasFirstOpen = !opened[0];
      opened[0] = true;

      if (racks[0].length === 0) {
        return {
          ...prev,
          table: validation.normalizedTable,
          racks,
          opened,
          phase: 'finished',
          winnerSeat: 0,
          lastEventText: '¡Vaciaste tu atril y ganaste el Rummy de Fichas!',
        };
      }

      const nextSeat = (0 + 1) % prev.playerCount;
      const countPlayed = prev.racks[0].length - racks[0].length;
      return {
        ...prev,
        table: validation.normalizedTable,
        racks,
        opened,
        consecutivePasses: 0,
        turnSeat: nextSeat,
        lastEventText: wasFirstOpen
          ? `Abriste con ${validation.pointsMeldedNew} pts (${countPlayed} fichas). Turno de Bot ${nextSeat}.`
          : `Bajaste ${countPlayed} ficha${countPlayed > 1 ? 's' : ''}. Turno de Bot ${nextSeat}.`,
      };
    });
  };

  const handleRestartMatch = () => {
    soundService.tap();
    if (isOnline) {
      online.sendAction({ type: 'room:rematch' });
      return;
    }
    statsRecordedRef.current = false;
    setLocal(createLocalRummyGame(localPlayerCount));
  };

  // Online Lobby when not started
  if (isOnline && (!online.room || !onlineState || onlineState.phase === 'waiting')) {
    return (
      <OnlineRoomLobby
        gameId="rummy"
        gameName="Rummy de Fichas"
        subtitle="Sala para 2 a 4 jugadores · 106 fichas con comodines"
        connState={online.connState}
        room={online.room}
        errorMsg={online.errorMsg}
        onCreateRoom={() => online.createRoom()}
        onJoinRoom={(code) => online.joinRoom(code)}
        onLeaveRoom={() => online.leaveRoom()}
        onStartRoom={() => online.startRoom()}
      />
    );
  }

  const playersSummary = isOnline
    ? onlineState!.players
    : Array.from({ length: local.playerCount }, (_, s) => ({
        seat: s,
        name: s === 0 ? 'Tú' : `Bot ${s}`,
        connected: true,
        tileCount: local.racks[s].length,
        hasOpened: local.opened[s],
        penaltyPoints: local.phase === 'finished' ? rackPenaltyTotal(local.racks[s]) : null,
      }));

  const currentRackPenalty = rackPenaltyTotal(draftRack);

  return (
    <div className="h-full w-full flex flex-col gap-1.5 sm:gap-2 p-1.5 sm:p-3 max-w-6xl mx-auto overflow-hidden">
      {isOnline && online.room && (
        <OnlineRoomBar
          gameId="rummy"
          gameName="Rummy de Fichas"
          room={online.room}
          onLeaveRoom={() => online.leaveRoom()}
        />
      )}

      {/* Players, Pool & Timer Strip */}
      <div className="flex flex-wrap items-stretch gap-1.5 shrink-0">
        {!isOnline && (
          <div className="w-full sm:w-auto sm:min-w-[180px] flex items-center">
            <div className="w-full">
              <TurnTimerBar timer={localTimer} label="Tu turno" compact />
            </div>
          </div>
        )}
        <div className="flex-1 grid grid-cols-3 sm:grid-cols-5 gap-1.5">
          {playersSummary.map((p) => {
            const isTurn = phase === 'playing' && p.seat === turnSeat;
            const isMe = p.seat === mySeat;
            return (
              <div
                key={p.seat}
                className={`rounded-xl border px-2 sm:px-2.5 py-1.5 flex items-center justify-between gap-1.5 transition-colors ${
                  isTurn
                    ? 'border-neutral-900 dark:border-white bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] text-neutral-900 dark:text-neutral-100'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-bold truncate">
                    {isMe ? `${p.name} (Tú)` : p.name}
                  </div>
                  <div
                    className={`text-[9px] sm:text-[10px] truncate ${
                      isTurn ? 'opacity-80' : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {p.hasOpened ? 'Abierta' : 'Sin abrir'}
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono-tabular">
                  <div className="text-xs sm:text-sm font-extrabold leading-none">{p.tileCount}</div>
                  <div
                    className={`text-[9px] leading-none mt-0.5 ${
                      isTurn ? 'opacity-75' : 'text-neutral-400'
                    }`}
                  >
                    {p.penaltyPoints !== null ? `${p.penaltyPoints}p` : 'fichas'}
                  </div>
                </div>
              </div>
            );
          })}

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-2 sm:px-2.5 py-1.5 flex items-center justify-between">
            <div>
              <div className="text-[9px] sm:text-[10px] uppercase tracking-wider font-semibold text-neutral-500 dark:text-neutral-400">
                Pozo
              </div>
              <div className="text-[10px] sm:text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                {myHasOpened ? 'Libre' : '≥ 30 pts'}
              </div>
            </div>
            <span className="font-mono-tabular text-sm sm:text-base font-extrabold text-neutral-950 dark:text-white">
              {poolCount}
            </span>
          </div>
        </div>
      </div>

      {/* Tabletop Banner / Status */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/90 dark:bg-[#171717]/90 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <p className="text-[11px] sm:text-xs font-medium text-neutral-700 dark:text-neutral-300 truncate">
          {lastEventText}
        </p>
        {phase === 'finished' && (
          <button
            type="button"
            onClick={handleRestartMatch}
            className="min-h-[34px] px-3.5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold hover:opacity-90 active:scale-[0.98]"
          >
            {isOnline
              ? onlineState?.myRematchVoted
                ? `Revancha (${onlineState.rematchVotes}/${playersSummary.length})`
                : 'Pedir revancha'
              : 'Nueva partida'}
          </button>
        )}
      </div>

      {/* Center Tabletop Area */}
      <div className="flex-1 min-h-0 rounded-2xl border border-emerald-900/20 dark:border-emerald-500/20 bg-emerald-950/[0.06] dark:bg-emerald-950/20 p-2 sm:p-3 overflow-y-auto native-scroll flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            Mesa ({draftTable.length})
          </span>
          {isMyTurn && (
            <span className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              {myHasOpened
                ? 'Toca una jugada para añadir o reorganizar fichas'
                : 'Baja jugadas nuevas ≥ 30 pts'}
            </span>
          )}
        </div>

        {draftTable.length === 0 ? (
          <div className="m-auto text-center max-w-sm py-3 space-y-1">
            <div className="text-xs sm:text-sm font-bold text-neutral-800 dark:text-neutral-200">
              La mesa está vacía
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Elige 3+ fichas en tu atril (trío o escalera) y pulsa &ldquo;+ Nuevo grupo&rdquo;.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 items-start content-start">
            {draftTable.map((meld) => {
              const analysis = analyzeRummyMeld(meld.tiles);
              const canDropHere = isMyTurn && selectedTiles.length > 0 && myHasOpened;
              return (
                <div
                  key={meld.id}
                  className={`rounded-xl border p-1.5 transition-colors flex flex-col gap-1 ${
                    !analysis.valid
                      ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30'
                      : canDropHere
                      ? 'border-emerald-500/70 bg-white/95 dark:bg-[#191919] shadow-sm'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white/85 dark:bg-[#191919]/90'
                  }`}
                >
                  <div className="flex items-center gap-1 flex-wrap">
                    {meld.tiles.map((tile) => (
                      <RummyTileView
                        key={tile.id}
                        tile={tile}
                        compact
                        selected={selectedTableIds.includes(tile.id)}
                        disabled={!isMyTurn}
                        onClick={() => toggleTableTile(tile.id)}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span
                      className={`text-[10px] font-mono-tabular font-semibold ${
                        analysis.valid
                          ? 'text-neutral-500 dark:text-neutral-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {analysis.valid
                        ? `${analysis.kind === 'group' ? 'Trío' : 'Escalera'} · ${analysis.points}p`
                        : 'Inválida'}
                    </span>
                    {canDropHere && (
                      <button
                        type="button"
                        onClick={() => handleAddSelectedToTableMeld(meld.id)}
                        className="min-h-[26px] px-2 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:opacity-90 active:scale-95"
                      >
                        + Añadir
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Error banner */}
      {draftError && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 dark:text-rose-200 shrink-0">
          {draftError}
        </div>
      )}

      {/* Action Controls Bar */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-1.5 sm:p-2 flex flex-wrap items-center justify-between gap-1.5 shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={!isMyTurn || selectedTiles.length < 3}
            onClick={handleCreateNewMeldFromSelected}
            className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-[11px] sm:text-xs font-bold disabled:opacity-40 hover:opacity-90 active:scale-[0.98]"
          >
            + Grupo
            {selectionAnalysis && selectionAnalysis.valid ? ` (${selectionAnalysis.points})` : ''}
          </button>

          <button
            type="button"
            disabled={!isMyTurn || draftPlayedFromRack === 0}
            onClick={handleConfirmTurn}
            className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-emerald-600 text-white text-[11px] sm:text-xs font-bold disabled:opacity-40 hover:opacity-90 active:scale-[0.98]"
          >
            Confirmar ({draftPlayedFromRack})
          </button>

          <button
            type="button"
            disabled={!isMyTurn || (draftPlayedFromRack === 0 && selectedTableIds.length === 0 && selectedRackIds.length === 0)}
            onClick={handleResetDraft}
            className="min-h-[36px] sm:min-h-[40px] px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-[11px] sm:text-xs font-semibold text-neutral-800 dark:text-neutral-200 disabled:opacity-40 hover:bg-neutral-50 dark:hover:bg-neutral-800"
          >
            Deshacer
          </button>

          <button
            type="button"
            disabled={!isMyTurn}
            onClick={() => drawOrPass(false)}
            className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-[11px] sm:text-xs font-bold text-neutral-900 dark:text-white disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            {poolCount > 0 ? 'Robar ficha' : 'Pasar'}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleSortRack('num')}
            className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-semibold ${
              rackSortMode === 'num'
                ? 'border-neutral-900 dark:border-white bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
            }`}
          >
            123
          </button>
          <button
            type="button"
            onClick={() => handleSortRack('color')}
            className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-semibold ${
              rackSortMode === 'color'
                ? 'border-neutral-900 dark:border-white bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Color
          </button>
        </div>
      </div>

      {/* Player's Tile Rack */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2 sm:p-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[11px] sm:text-xs font-bold text-neutral-900 dark:text-white">
            Tu atril ({draftRack.length} fichas · {currentRackPenalty} pts)
          </span>
          <span className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
            {isMyTurn
              ? selectedRackIds.length > 0
                ? `${selectedRackIds.length} sel.`
                : 'Toca fichas para combinar'
              : phase === 'finished'
              ? 'Partida finalizada'
              : `Esperando a ${playersSummary.find((p) => p.seat === turnSeat)?.name ?? 'rival'}...`}
          </span>
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5 max-h-[120px] sm:max-h-none overflow-y-auto native-scroll">
          {draftRack.map((tile) => (
            <RummyTileView
              key={tile.id}
              tile={tile}
              selected={selectedRackIds.includes(tile.id)}
              disabled={!isMyTurn}
              onClick={() => toggleRackTile(tile.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
