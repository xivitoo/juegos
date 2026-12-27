import React, { useEffect, useRef, useState } from 'react';
import {
  CATAN_COLOR_ORDER,
  CATAN_EDGES,
  CATAN_HARBORS,
  CATAN_HEX_VERTICES,
  CATAN_RESOURCES,
  CATAN_RESOURCE_LABELS,
  CATAN_VERTICES,
  type CatanCoreState,
  applyCatanBuildRoad,
  applyCatanBuildSettlement,
  applyCatanDiscard,
  applyCatanEndTurn,
  applyCatanMoveRobber,
  applyCatanRoll,
  applyCatanUpgradeCity,
  axialToPixel,
  canPlaceCatanRoad,
  canPlaceCatanSettlement,
  computeCatanPlayerVP,
  computeLongestRoadForSeat,
  emptyCatanResources,
  getCatanTradeRate,
  hasCatanCost,
  payCatanCost,
  startCatanMatch,
  totalCatanResources,
} from '../../../server/catanMonopolyLogic';
import type {
  CatanDevCard,
  CatanPublicState,
  CatanResource,
  CatanTerrain,
} from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type CatanMode = 'ai-3p' | 'ai-4p' | 'online';

interface CatanGameProps {
  mode: CatanMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const TERRAIN_META: Record<CatanTerrain, { fill: string; label: string }> = {
  wood: { fill: '#15803d', label: 'Bosque' },
  brick: { fill: '#c2410c', label: 'Arcilla' },
  sheep: { fill: '#65a30d', label: 'Pasto' },
  wheat: { fill: '#ca8a04', label: 'Trigo' },
  ore: { fill: '#475569', label: 'Cantera' },
  desert: { fill: '#d6b88d', label: 'Desierto' },
};

const SEAT_FILL: Record<'red' | 'blue' | 'amber' | 'emerald', string> = {
  red: '#e11d48',
  blue: '#0284c7',
  amber: '#d97706',
  emerald: '#059669',
};

function createLocalCatan(playerCount: number): CatanCoreState {
  const core: CatanCoreState = {
    phase: 'waiting',
    activeSeats: [],
    hexes: [],
    vertices: {},
    edges: {},
    robberHexId: 0,
    devDeck: [],
    resources: new Map(),
    devCards: new Map(),
    newDevCards: new Map(),
    knightsPlayed: new Map(),
    longestRoadSeat: null,
    largestArmySeat: null,
    setupSequence: [],
    setupCursor: 0,
    lastSetupVertexId: null,
    turnSeat: 0,
    lastDice: null,
    playedDevThisTurn: false,
    freeRoadsRemaining: 0,
    discardNeededSeats: [],
    tradeOffer: null,
    winnerSeat: null,
    lastEventText: '',
  };
  startCatanMatch(
    core,
    Array.from({ length: playerCount }, (_, i) => i)
  );
  return core;
}

function cloneCatanCore(core: CatanCoreState): CatanCoreState {
  return {
    ...core,
    hexes: core.hexes.map((h) => ({ ...h })),
    vertices: Object.fromEntries(
      Object.entries(core.vertices).map(([k, v]) => [Number(k), { ...v }])
    ),
    edges: { ...core.edges },
    resources: new Map([...core.resources.entries()].map(([k, v]) => [k, { ...v }])),
    devCards: new Map([...core.devCards.entries()].map(([k, v]) => [k, [...v]])),
    newDevCards: new Map([...core.newDevCards.entries()].map(([k, v]) => [k, [...v]])),
    knightsPlayed: new Map(core.knightsPlayed),
    discardNeededSeats: [...core.discardNeededSeats],
    devDeck: [...core.devDeck],
    lastDice: core.lastDice ? ([...core.lastDice] as [number, number]) : null,
  };
}

function hexPolygonPoints(q: number, r: number): string {
  const c = axialToPixel(q, r);
  const pts: string[] = [];
  for (let k = 0; k < 6; k++) {
    const a = ((60 * k - 30) * Math.PI) / 180;
    pts.push(`${(c.x + 54 * Math.cos(a)).toFixed(1)},${(c.y + 54 * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function pipWeight(token: number | null): number {
  if (!token) return 0;
  return 6 - Math.abs(7 - token);
}

export const CatanGame: React.FC<CatanGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'catan',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const localCount = mode === 'ai-4p' ? 4 : 3;
  const [local, setLocal] = useState<CatanCoreState>(() => createLocalCatan(localCount));
  const [buildTool, setBuildTool] = useState<'none' | 'settlement' | 'road' | 'city'>('none');
  const [panelTab, setPanelTab] = useState<'build' | 'trade' | 'dev'>('build');
  const [bankGive, setBankGive] = useState<CatanResource>('wood');
  const [bankGet, setBankGet] = useState<CatanResource>('wheat');
  const [discardPick, setDiscardPick] = useState<Record<CatanResource, number>>(emptyCatanResources());
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: CatanPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'catan'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    statsRecordedRef.current = false;
    setBuildTool('none');
    if (mode !== 'online') setLocal(createLocalCatan(mode === 'ai-4p' ? 4 : 3));
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–4 jugadores)');
      else
        onMetaChange(
          `Turno J${onlineState.turnSeat + 1} · Tus PV: ${
            onlineState.players.find((p) => p.seat === online.room?.mySeat)?.publicVP ?? 0
          }/10`
        );
    } else {
      onMetaChange(
        `Tus PV: ${computeCatanPlayerVP(local, 0, true)}/10 · Dados: ${
          local.lastDice ? `${local.lastDice[0]}+${local.lastDice[1]}` : '—'
        }`
      );
    }
  }, [local, mode, onMetaChange, online.room?.mySeat, onlineState]);

  const recordWin = (won: boolean) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      catan: {
        played: prev.catan.played + 1,
        won: prev.catan.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (won) {
      storageService.addXoin(30, 'Victoria en Catan');
    }
  };

  useEffect(() => {
    if (mode !== 'online' && local.phase === 'finished') recordWin(local.winnerSeat === 0);
    if (mode === 'online' && onlineState?.phase === 'finished' && online.room) {
      recordWin(onlineState.winnerSeat === online.room.mySeat);
    }
  }, [local.phase, local.winnerSeat, mode, onlineState, online.room]);

  // Bot automation in ai-3p / ai-4p
  useEffect(() => {
    if (mode === 'online' || local.phase === 'finished') return;
    // Handle bot robber discards first
    if (local.phase === 'discard_robber') {
      const botToDiscard = local.discardNeededSeats.find((s) => s !== 0);
      if (botToDiscard !== undefined) {
        const timer = window.setTimeout(() => {
          setLocal((prev) => {
            const next = cloneCatanCore(prev);
            const res = next.resources.get(botToDiscard)!;
            let need = Math.floor(totalCatanResources(res) / 2);
            const disc = emptyCatanResources();
            while (need > 0) {
              const richest = [...CATAN_RESOURCES].sort((a, b) => res[b] - disc[b] - (res[a] - disc[a]))[0];
              if (res[richest] - disc[richest] <= 0) break;
              disc[richest]++;
              need--;
            }
            applyCatanDiscard(next, botToDiscard, disc);
            return next;
          });
        }, 450);
        return () => window.clearTimeout(timer);
      }
      return;
    }

    if (local.turnSeat === 0) return;
    const seat = local.turnSeat;
    const timer = window.setTimeout(() => {
      setLocal((prev) => {
        const next = cloneCatanCore(prev);
        if (next.phase === 'setup_settlement') {
          let bestV = -1;
          let bestW = -1;
          for (const v of CATAN_VERTICES) {
            if (!canPlaceCatanSettlement(v.id, seat, true, next.vertices, next.edges)) continue;
            const w = v.adjHexIds.reduce((s, hid) => s + pipWeight(next.hexes[hid]?.numberToken), 0);
            if (w > bestW) {
              bestW = w;
              bestV = v.id;
            }
          }
          if (bestV >= 0) applyCatanBuildSettlement(next, seat, bestV);
        } else if (next.phase === 'setup_road') {
          const vId = next.lastSetupVertexId;
          if (vId !== null) {
            const validEdge = CATAN_VERTICES[vId].adjEdges.find((eId) =>
              canPlaceCatanRoad(eId, seat, vId, next.vertices, next.edges)
            );
            if (validEdge !== undefined) applyCatanBuildRoad(next, seat, validEdge);
          }
        } else if (next.phase === 'rolling') {
          applyCatanRoll(next, seat);
        } else if (next.phase === 'move_robber') {
          const targetHex =
            next.hexes.find(
              (h) =>
                h.id !== next.robberHexId &&
                CATAN_HEX_VERTICES[h.id].some((vId) => {
                  const o = next.vertices[vId];
                  return o && o.ownerSeat !== seat;
                })
            ) ?? next.hexes.find((h) => h.id !== next.robberHexId)!;
          applyCatanMoveRobber(next, seat, targetHex.id);
        } else if (next.phase === 'playing') {
          const res = next.resources.get(seat)!;
          // Try city -> settlement -> road -> 4:1 trade -> end
          let acted = false;
          if (hasCatanCost(res, { wheat: 2, ore: 3 })) {
            const ownSet = Object.entries(next.vertices).find(
              ([, v]) => v.ownerSeat === seat && v.level === 1
            );
            if (ownSet) acted = applyCatanUpgradeCity(next, seat, Number(ownSet[0]));
          }
          if (!acted && hasCatanCost(res, { wood: 1, brick: 1, sheep: 1, wheat: 1 })) {
            const validV = CATAN_VERTICES.find((v) =>
              canPlaceCatanSettlement(v.id, seat, false, next.vertices, next.edges)
            );
            if (validV) acted = applyCatanBuildSettlement(next, seat, validV.id);
          }
          if (!acted && hasCatanCost(res, { wood: 1, brick: 1 })) {
            const validE = CATAN_EDGES.find((e) =>
              canPlaceCatanRoad(e.id, seat, null, next.vertices, next.edges)
            );
            if (validE) acted = applyCatanBuildRoad(next, seat, validE.id);
          }
          if (!acted) {
            const excess = CATAN_RESOURCES.find(
              (r) => res[r] >= getCatanTradeRate(seat, r, next.vertices)
            );
            if (excess) {
              const rate = getCatanTradeRate(seat, excess, next.vertices);
              const need = CATAN_RESOURCES.find((r) => r !== excess && res[r] === 0);
              if (need) {
                res[excess] -= rate;
                res[need] += 1;
              }
            }
          }
          if (next.phase === 'playing') applyCatanEndTurn(next, seat);
        }
        return next;
      });
    }, 550);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  if (
    mode === 'online' &&
    (!online.room || !onlineState || onlineState.phase === 'waiting' || online.room.playerCount < online.room.minPlayers)
  ) {
    return (
      <OnlineRoomLobby
        gameId="catan"
        gameName="Catan"
        subtitle="Sala temporal para 2–4 jugadores · Coloniza la isla y alcanza 10 PV"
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
  const mySeat = isOnline ? online.room!.mySeat : 0;

  const viewState: CatanPublicState = isOnline
    ? onlineState!
    : {
        phase: local.phase,
        turnSeat: local.turnSeat,
        lastDice: local.lastDice,
        robberHexId: local.robberHexId,
        hexes: local.hexes,
        vertices: local.vertices,
        edges: local.edges,
        myResources: local.resources.get(0) ?? emptyCatanResources(),
        myDevCards: [...(local.devCards.get(0) ?? []), ...(local.newDevCards.get(0) ?? [])],
        playedDevThisTurn: local.playedDevThisTurn,
        freeRoadsRemaining: local.freeRoadsRemaining,
        discardNeededSeats: local.discardNeededSeats,
        tradeOffer: local.tradeOffer,
        players: local.activeSeats.map((s) => ({
          seat: s,
          connected: true,
          color: CATAN_COLOR_ORDER[s % 4],
          resourceCount: totalCatanResources(local.resources.get(s) ?? emptyCatanResources()),
          devCardCount: (local.devCards.get(s)?.length ?? 0) + (local.newDevCards.get(s)?.length ?? 0),
          knightsPlayed: local.knightsPlayed.get(s) ?? 0,
          longestRoadLen: computeLongestRoadForSeat(s, local.edges, local.vertices),
          publicVP: computeCatanPlayerVP(local, s, s === 0 || local.phase === 'finished'),
          hasLongestRoad: local.longestRoadSeat === s,
          hasLargestArmy: local.largestArmySeat === s,
        })),
        winnerSeat: local.winnerSeat,
        lastEventText: local.lastEventText,
        rematchVotes: 0,
        myRematchVoted: false,
      };

  const isMyTurn = viewState.phase !== 'finished' && viewState.turnSeat === mySeat;
  const needDiscard =
    viewState.phase === 'discard_robber' && viewState.discardNeededSeats.includes(mySeat);

  const catanTimer = useTurnTimer({
    enabled: !isOnline && local.phase !== 'finished',
    isTurnActive:
      !isOnline &&
      local.phase !== 'finished' &&
      (local.turnSeat === 0 ||
        (local.phase === 'discard_robber' && local.discardNeededSeats.includes(0))),
    turnKey: `${local.phase}-${local.turnSeat}-${local.setupCursor}-${local.freeRoadsRemaining}-${local.discardNeededSeats.join(',')}-${totalCatanResources(local.resources.get(0) ?? emptyCatanResources())}-${Object.keys(local.vertices).length}-${Object.keys(local.edges).length}`,
    durationSec: 100,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (isOnline || local.phase === 'finished') return;
      soundService.step();
      setBuildTool('none');
      setDiscardPick(emptyCatanResources());
      setLocal((prev) => {
        if (prev.phase === 'finished') return prev;
        const next = cloneCatanCore(prev);
        if (next.phase === 'discard_robber' && next.discardNeededSeats.includes(0)) {
          const res = next.resources.get(0)!;
          let need = Math.floor(totalCatanResources(res) / 2);
          const disc = emptyCatanResources();
          while (need > 0) {
            const richest = [...CATAN_RESOURCES].sort((a, b) => res[b] - disc[b] - (res[a] - disc[a]))[0];
            if (!richest || res[richest] - disc[richest] <= 0) break;
            disc[richest]++;
            need--;
          }
          applyCatanDiscard(next, 0, disc);
          next.lastEventText = 'Tiempo agotado · Descarte automático.';
          return next;
        }
        if (next.turnSeat !== 0) return prev;
        if (next.phase === 'setup_settlement') {
          const v = CATAN_VERTICES.find((cand) =>
            canPlaceCatanSettlement(cand.id, 0, true, next.vertices, next.edges)
          );
          if (v) applyCatanBuildSettlement(next, 0, v.id);
          next.lastEventText = 'Tiempo agotado · Poblado inicial automático.';
          return next;
        }
        if (next.phase === 'setup_road') {
          const vId = next.lastSetupVertexId;
          if (vId !== null) {
            const eId = CATAN_VERTICES[vId].adjEdges.find((edgeId) =>
              canPlaceCatanRoad(edgeId, 0, vId, next.vertices, next.edges)
            );
            if (eId !== undefined) applyCatanBuildRoad(next, 0, eId);
          }
          next.lastEventText = 'Tiempo agotado · Carretera inicial automática.';
          return next;
        }
        if (next.phase === 'move_robber') {
          const h = next.hexes.find((hex) => hex.id !== next.robberHexId);
          if (h) applyCatanMoveRobber(next, 0, h.id);
        }
        next.phase = 'playing';
        applyCatanEndTurn(next, 0);
        next.lastEventText = 'Tiempo agotado · Turno cedido.';
        return next;
      });
    },
    onForfeit: () => {
      if (isOnline || local.phase === 'finished') return;
      soundService.error();
      setBuildTool('none');
      setDiscardPick(emptyCatanResources());
      setLocal((prev) => {
        if (prev.phase === 'finished') return prev;
        const next = cloneCatanCore(prev);
        next.phase = 'finished';
        next.winnerSeat = 1;
        next.lastEventText = '2 turnos sin jugar · Victoria para la IA.';
        return next;
      });
    },
  });
  const effectiveVertexTool: 'settlement' | 'city' | null =
    isMyTurn && viewState.phase === 'setup_settlement'
      ? 'settlement'
      : isMyTurn && viewState.phase === 'playing' && (buildTool === 'settlement' || buildTool === 'city')
        ? buildTool
        : null;
  const effectiveRoadTool =
    isMyTurn &&
    (viewState.phase === 'setup_road' ||
      (viewState.phase === 'playing' && (buildTool === 'road' || viewState.freeRoadsRemaining > 0)));
  const effectiveRobberTool = isMyTurn && viewState.phase === 'move_robber';

  const onTapVertex = (vId: number) => {
    if (!effectiveVertexTool) return;
    soundService.tap();
    if (effectiveVertexTool === 'settlement') {
      if (isOnline) online.sendAction({ type: 'catan:build_settlement', vertexId: vId });
      else
        setLocal((prev) => {
          const next = cloneCatanCore(prev);
          applyCatanBuildSettlement(next, 0, vId);
          return next;
        });
      setBuildTool('none');
    } else {
      if (isOnline) online.sendAction({ type: 'catan:upgrade_city', vertexId: vId });
      else
        setLocal((prev) => {
          const next = cloneCatanCore(prev);
          applyCatanUpgradeCity(next, 0, vId);
          return next;
        });
      setBuildTool('none');
    }
  };

  const onTapEdge = (eId: number) => {
    if (!effectiveRoadTool) return;
    soundService.tap();
    if (isOnline) online.sendAction({ type: 'catan:build_road', edgeId: eId });
    else
      setLocal((prev) => {
        const next = cloneCatanCore(prev);
        applyCatanBuildRoad(next, 0, eId);
        return next;
      });
    setBuildTool('none');
  };

  const onTapHex = (hId: number) => {
    if (!effectiveRobberTool || hId === viewState.robberHexId) return;
    soundService.tap();
    if (isOnline) online.sendAction({ type: 'catan:move_robber', hexId: hId });
    else
      setLocal((prev) => {
        const next = cloneCatanCore(prev);
        applyCatanMoveRobber(next, 0, hId);
        return next;
      });
  };

  const myDiscardNeeded = Math.floor(totalCatanResources(viewState.myResources) / 2);
  const myDiscardPickedTotal = totalCatanResources(discardPick);

  return (
    <div className="h-full w-full max-w-6xl mx-auto px-2.5 sm:px-5 py-1 flex flex-col gap-1.5 overflow-hidden">
      {isOnline && online.room && onlineState && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1 min-w-[200px]">
            <OnlineRoomBar
              gameId="catan"
              gameName="Catan"
              room={online.room}
              onLeaveRoom={online.leaveRoom}
            />
          </div>
          {onlineState.phase === 'finished' && (
            <button
              type="button"
              disabled={onlineState.myRematchVoted}
              onClick={() => online.sendAction({ type: 'room:rematch' })}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
            >
              {onlineState.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/${onlineState.players.length})`
                : `Revancha (${onlineState.rematchVotes}/${onlineState.players.length})`}
            </button>
          )}
        </div>
      )}

      {/* Main Split: Board on left/top, HUD + Resources + Actions on right/bottom */}
      <div className="flex-1 min-h-0 flex flex-col land:grid land:grid-cols-[minmax(0,1fr)_250px] md:grid md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_350px] gap-2 land:gap-1.5 overflow-hidden">
        {/* SVG Catan Island Board */}
        <div
          className="flex-1 min-h-0 w-full flex items-center justify-center rounded-2xl border border-sky-300 dark:border-sky-900 bg-sky-100 dark:bg-sky-950/60 overflow-hidden p-1"
          style={{ containerType: 'size' }}
        >
          <svg
            viewBox="-280 -265 560 530"
            className="h-auto block select-none"
            style={{ width: 'min(100cqw, calc(100cqh * 560 / 530))' }}
          >
          {/* Harbors */}
          {CATAN_HARBORS.map((h) => {
            const va = CATAN_VERTICES[h.v1];
            const vb = CATAN_VERTICES[h.v2];
            const mx = (va.x + vb.x) / 2;
            const my = (va.y + vb.y) / 2;
            const len = Math.hypot(mx, my) || 1;
            const hx = mx + (mx / len) * 28;
            const hy = my + (my / len) * 28;
            return (
              <g key={h.id}>
                <line x1={va.x} y1={va.y} x2={hx} y2={hy} stroke="#0284c7" strokeWidth="1.5" strokeDasharray="3 3" />
                <line x1={vb.x} y1={vb.y} x2={hx} y2={hy} stroke="#0284c7" strokeWidth="1.5" strokeDasharray="3 3" />
                <circle cx={hx} cy={hy} r="13" fill="#ffffff" stroke="#0284c7" strokeWidth="1.5" />
                <text x={hx} y={hy + 3.5} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0f172a">
                  {h.rate}:1{h.kind === 'any' ? '' : CATAN_RESOURCE_LABELS[h.kind].slice(0, 1)}
                </text>
              </g>
            );
          })}

          {/* 19 Terrain Hexes */}
          {viewState.hexes.map((hex) => {
            const c = axialToPixel(hex.q, hex.r);
            const isRobber = viewState.robberHexId === hex.id;
            const clickable = effectiveRobberTool && !isRobber;
            return (
              <g
                key={hex.id}
                onClick={() => clickable && onTapHex(hex.id)}
                className={clickable ? 'cursor-pointer' : ''}
              >
                <polygon
                  points={hexPolygonPoints(hex.q, hex.r)}
                  fill={TERRAIN_META[hex.terrain].fill}
                  stroke={clickable ? '#fde047' : '#fef3c7'}
                  strokeWidth={clickable ? 3.5 : 2}
                />
                {hex.numberToken !== null && (
                  <g>
                    <circle cx={c.x} cy={c.y} r="15" fill="#fefce8" stroke="#78350f" strokeWidth="1.2" />
                    <text
                      x={c.x}
                      y={c.y + 5}
                      textAnchor="middle"
                      fontSize="14"
                      fontWeight="900"
                      fill={hex.numberToken === 6 || hex.numberToken === 8 ? '#dc2626' : '#171717'}
                    >
                      {hex.numberToken}
                    </text>
                  </g>
                )}
                {isRobber && (
                  <g>
                    <circle cx={c.x} cy={c.y - 16} r="9" fill="#171717" stroke="#ffffff" strokeWidth="2" />
                    <text x={c.x} y={c.y - 12.5} textAnchor="middle" fontSize="9" fill="#ffffff">
                      R
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Edges (Roads) */}
          {(() => {
            const setupVertexId =
              viewState.phase === 'setup_road'
                ? isOnline
                  ? (CATAN_VERTICES.find(
                      (v) =>
                        viewState.vertices[v.id]?.ownerSeat === mySeat &&
                        v.adjEdges.every((eid) => viewState.edges[eid] !== mySeat)
                    )?.id ?? null)
                  : local.lastSetupVertexId
                : null;
            return CATAN_EDGES.map((e) => {
              const owner = viewState.edges[e.id];
              const valid =
                effectiveRoadTool &&
                canPlaceCatanRoad(
                  e.id,
                  mySeat,
                  setupVertexId,
                  viewState.vertices,
                  viewState.edges
                );
              if (owner === undefined && !valid) return null;
              return (
                <g
                  key={e.id}
                  onClick={() => valid && onTapEdge(e.id)}
                  className={valid ? 'cursor-pointer' : ''}
                >
                  {valid && (
                    <line
                      x1={e.x1}
                      y1={e.y1}
                      x2={e.x2}
                      y2={e.y2}
                      stroke="#ffffff"
                      strokeWidth="10"
                      strokeLinecap="round"
                      opacity="0.65"
                    />
                  )}
                  <line
                    x1={e.x1}
                    y1={e.y1}
                    x2={e.x2}
                    y2={e.y2}
                    stroke={
                      owner !== undefined
                        ? SEAT_FILL[CATAN_COLOR_ORDER[owner % 4]]
                        : '#171717'
                    }
                    strokeWidth={owner !== undefined ? 6 : 4}
                    strokeDasharray={owner === undefined ? '5 4' : undefined}
                    strokeLinecap="round"
                  />
                </g>
              );
            });
          })()}

          {/* Vertices (Settlements & Cities) */}
          {CATAN_VERTICES.map((v) => {
            const occ = viewState.vertices[v.id];
            const validSet =
              effectiveVertexTool === 'settlement' &&
              canPlaceCatanSettlement(
                v.id,
                mySeat,
                viewState.phase === 'setup_settlement',
                viewState.vertices,
                viewState.edges
              );
            const validCity =
              effectiveVertexTool === 'city' && occ?.ownerSeat === mySeat && occ.level === 1;
            const valid = validSet || validCity;

            if (!occ && !valid) return null;
            return (
              <g
                key={v.id}
                onClick={() => valid && onTapVertex(v.id)}
                className={valid ? 'cursor-pointer' : ''}
              >
                {valid && (
                  <circle
                    cx={v.x}
                    cy={v.y}
                    r="13"
                    fill="#fde047"
                    fillOpacity="0.45"
                    stroke="#171717"
                    strokeWidth="2"
                  />
                )}
                {occ && occ.level === 1 && (
                  <circle
                    cx={v.x}
                    cy={v.y}
                    r="8"
                    fill={SEAT_FILL[CATAN_COLOR_ORDER[occ.ownerSeat % 4]]}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                )}
                {occ && occ.level === 2 && (
                  <rect
                    x={v.x - 9}
                    y={v.y - 9}
                    width="18"
                    height="18"
                    rx="3"
                    fill={SEAT_FILL[CATAN_COLOR_ORDER[occ.ownerSeat % 4]]}
                    stroke="#ffffff"
                    strokeWidth="2.2"
                  />
                )}
              </g>
            );
          })}
        </svg>
        </div>

        {/* Side / Bottom HUD + Resources + Actions */}
        <div className="shrink-0 md:h-full flex flex-col justify-between gap-1.5 min-h-0">
          {/* Players HUD */}
          <div
            className={`grid ${
              viewState.players.length <= 2
                ? 'grid-cols-2'
                : viewState.players.length === 3
                ? 'grid-cols-3 md:grid-cols-1'
                : 'grid-cols-4 md:grid-cols-2'
            } gap-1`}
          >
            {viewState.players.map((p) => (
              <div
                key={p.seat}
                className={`rounded-xl border px-2 py-1 text-[11px] ${
                  viewState.turnSeat === p.seat && viewState.phase !== 'finished'
                    ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                    : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]'
                }`}
              >
                <div className="flex items-center justify-between font-bold gap-1">
                  <span className="flex items-center gap-1 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: SEAT_FILL[p.color] }}
                    />
                    <span className="truncate">
                      {!isOnline ? (p.seat === 0 ? 'Tú' : `Bot ${p.seat}`) : `J${p.seat + 1}`}
                    </span>
                  </span>
                  <span className="font-mono-tabular shrink-0">{p.publicVP} PV</span>
                </div>
                <div className="text-[10px] text-[var(--md-on-surface-variant)] truncate">
                  {p.resourceCount} rec · {p.devCardCount} des
                  {p.hasLongestRoad ? ' · Ruta' : ''}
                  {p.hasLargestArmy ? ' · Ejérc' : ''}
                </div>
              </div>
            ))}
          </div>

          {!isOnline && <TurnTimerBar timer={catanTimer} label="Tu turno" compact />}

          {/* Status & dice banner */}
          <div className="rounded-xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-[var(--md-on-surface-variant)] line-clamp-2">
              {viewState.lastEventText}
            </span>
            {isMyTurn && viewState.phase === 'rolling' && (
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  if (isOnline) online.sendAction({ type: 'catan:roll' });
                  else
                    setLocal((prev) => {
                      const next = cloneCatanCore(prev);
                      applyCatanRoll(next, 0);
                      return next;
                    });
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] font-bold cursor-pointer shrink-0"
              >
                Tirar 2d6
              </button>
            )}
            {isMyTurn && viewState.phase === 'playing' && (
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  setBuildTool('none');
                  if (isOnline) online.sendAction({ type: 'catan:end_turn' });
                  else
                    setLocal((prev) => {
                      const next = cloneCatanCore(prev);
                      applyCatanEndTurn(next, 0);
                      return next;
                    });
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] font-bold cursor-pointer shrink-0"
              >
                Fin turno
              </button>
            )}
          </div>

          {/* Robber Discard Box */}
          {needDiscard && (
            <div className="rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-2 flex flex-col gap-1.5 text-[11px]">
              <div className="font-bold">
                7: descarta {myDiscardNeeded} ({myDiscardPickedTotal}/{myDiscardNeeded})
              </div>
              <div className="flex flex-wrap gap-1">
                {CATAN_RESOURCES.map((r) => (
                  <div
                    key={r}
                    className="flex items-center gap-1 rounded-lg border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] px-1.5 py-0.5"
                  >
                    <span>
                      {CATAN_RESOURCE_LABELS[r].slice(0, 3)} ({viewState.myResources[r]})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDiscardPick((p) => ({ ...p, [r]: Math.max(0, p[r] - 1) }))
                      }
                      className="px-1.5 rounded bg-[var(--md-surface-container-highest)] font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="font-bold">{discardPick[r]}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDiscardPick((p) => ({
                          ...p,
                          [r]: Math.min(viewState.myResources[r], p[r] + 1),
                        }))
                      }
                      className="px-1.5 rounded bg-[var(--md-surface-container-highest)] font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={myDiscardPickedTotal !== myDiscardNeeded}
                onClick={() => {
                  if (isOnline) online.sendAction({ type: 'catan:discard', discard: discardPick });
                  else
                    setLocal((prev) => {
                      const next = cloneCatanCore(prev);
                      applyCatanDiscard(next, 0, discardPick);
                      return next;
                    });
                  setDiscardPick(emptyCatanResources());
                }}
                className="self-start min-h-[34px] px-3 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] font-bold disabled:opacity-40 cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          )}

          {/* Resources Hand */}
          <div className="grid grid-cols-5 gap-1">
            {CATAN_RESOURCES.map((r) => (
              <div
                key={r}
                className="rounded-xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] py-1 px-1 text-center"
              >
                <div className="text-[10px] text-[var(--md-on-surface-variant)] truncate">{CATAN_RESOURCE_LABELS[r]}</div>
                <div className="font-mono-tabular font-black text-xs text-[var(--md-on-surface)]">
                  {viewState.myResources[r]}
                </div>
              </div>
            ))}
          </div>

          {/* Action Tabs */}
          {viewState.phase === 'finished' ? (
            !isOnline && (
              <button
                type="button"
                onClick={() => {
                  statsRecordedRef.current = false;
                  setRoundNonce((n) => n + 1);
                  setLocal(createLocalCatan(localCount));
                }}
                className="w-full min-h-[42px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold cursor-pointer"
              >
                Nueva partida
              </button>
            )
          ) : (
            <div className="rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-2 flex flex-col gap-1.5 text-[11px]">
              <div className="flex gap-1">
                {(
                  [
                    ['build', 'Construir'],
                    ['trade', 'Comercio'],
                    ['dev', `Desarr. (${viewState.myDevCards.length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPanelTab(id)}
                    className={`flex-1 min-h-[32px] rounded-lg font-semibold cursor-pointer ${
                      panelTab === id
                        ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
                        : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {panelTab === 'build' && (
                <div className="grid grid-cols-4 md:grid-cols-2 gap-1">
                  <button
                    type="button"
                    disabled={!isMyTurn || viewState.phase !== 'playing'}
                    onClick={() => setBuildTool(buildTool === 'road' ? 'none' : 'road')}
                    className={`min-h-[36px] rounded-xl border px-1.5 py-1 font-semibold cursor-pointer disabled:opacity-45 truncate ${
                      buildTool === 'road'
                        ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                        : 'border-[var(--md-outline-variant)]/45'
                    }`}
                  >
                    Camino (1M 1L)
                  </button>
                  <button
                    type="button"
                    disabled={!isMyTurn || viewState.phase !== 'playing'}
                    onClick={() => setBuildTool(buildTool === 'settlement' ? 'none' : 'settlement')}
                    className={`min-h-[36px] rounded-xl border px-1.5 py-1 font-semibold cursor-pointer disabled:opacity-45 truncate ${
                      buildTool === 'settlement'
                        ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                        : 'border-[var(--md-outline-variant)]/45'
                    }`}
                  >
                    Poblado (1M 1L 1O 1T)
                  </button>
                  <button
                    type="button"
                    disabled={!isMyTurn || viewState.phase !== 'playing'}
                    onClick={() => setBuildTool(buildTool === 'city' ? 'none' : 'city')}
                    className={`min-h-[36px] rounded-xl border px-1.5 py-1 font-semibold cursor-pointer disabled:opacity-45 truncate ${
                      buildTool === 'city'
                        ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container-high)]'
                        : 'border-[var(--md-outline-variant)]/45'
                    }`}
                  >
                    Ciudad (2T 3Mi)
                  </button>
                  <button
                    type="button"
                    disabled={
                      !isMyTurn ||
                      viewState.phase !== 'playing' ||
                      !hasCatanCost(viewState.myResources, { sheep: 1, wheat: 1, ore: 1 })
                    }
                    onClick={() => {
                      soundService.tap();
                      if (isOnline) online.sendAction({ type: 'catan:buy_dev' });
                      else
                        setLocal((prev) => {
                          const next = cloneCatanCore(prev);
                          const res = next.resources.get(0)!;
                          if (hasCatanCost(res, { sheep: 1, wheat: 1, ore: 1 }) && next.devDeck.length > 0) {
                            payCatanCost(res, { sheep: 1, wheat: 1, ore: 1 });
                            next.newDevCards.get(0)!.push(next.devDeck.pop()!);
                            next.lastEventText = 'Compraste carta de desarrollo.';
                          }
                          return next;
                        });
                    }}
                    className="min-h-[36px] rounded-xl border border-[var(--md-outline-variant)]/45 px-1.5 py-1 font-semibold cursor-pointer disabled:opacity-45 truncate"
                  >
                    Desarr. (1O 1T 1Mi)
                  </button>
                </div>
              )}

              {panelTab === 'trade' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span>{getCatanTradeRate(mySeat, bankGive, viewState.vertices)}×</span>
                  <select
                    value={bankGive}
                    onChange={(e) => setBankGive(e.target.value as CatanResource)}
                    className="min-h-[34px] rounded-lg border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] px-1.5"
                  >
                    {CATAN_RESOURCES.map((r) => (
                      <option key={r} value={r}>
                        {CATAN_RESOURCE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                  <span>→ 1×</span>
                  <select
                    value={bankGet}
                    onChange={(e) => setBankGet(e.target.value as CatanResource)}
                    className="min-h-[34px] rounded-lg border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] px-1.5"
                  >
                    {CATAN_RESOURCES.map((r) => (
                      <option key={r} value={r}>
                        {CATAN_RESOURCE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={
                      !isMyTurn ||
                      viewState.phase !== 'playing' ||
                      bankGive === bankGet ||
                      viewState.myResources[bankGive] < getCatanTradeRate(mySeat, bankGive, viewState.vertices)
                    }
                    onClick={() => {
                      const rate = getCatanTradeRate(mySeat, bankGive, viewState.vertices);
                      if (isOnline) online.sendAction({ type: 'catan:bank_trade', give: bankGive, get: bankGet });
                      else
                        setLocal((prev) => {
                          const next = cloneCatanCore(prev);
                          const res = next.resources.get(0)!;
                          if (res[bankGive] >= rate) {
                            res[bankGive] -= rate;
                            res[bankGet] += 1;
                            next.lastEventText = `Cambiaste ${rate}x ${CATAN_RESOURCE_LABELS[bankGive]} por ${CATAN_RESOURCE_LABELS[bankGet]}.`;
                          }
                          return next;
                        });
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] font-semibold disabled:opacity-45 cursor-pointer"
                  >
                    Cambiar
                  </button>
                </div>
              )}

              {panelTab === 'dev' && (
                <div className="flex flex-wrap gap-1">
                  {viewState.myDevCards.length === 0 ? (
                    <span className="text-[var(--md-on-surface-variant)]/80">Sin cartas de desarrollo aún.</span>
                  ) : (
                    viewState.myDevCards.map((c, idx) => (
                      <button
                        key={`${c}-${idx}`}
                        type="button"
                        disabled={
                          c === 'vp' ||
                          !isMyTurn ||
                          viewState.playedDevThisTurn ||
                          (viewState.phase !== 'playing' && viewState.phase !== 'rolling')
                        }
                        onClick={() => {
                          if (c === 'vp') return;
                          if (isOnline) {
                            online.sendAction({
                              type: 'catan:play_dev',
                              card: c as Exclude<CatanDevCard, 'vp'>,
                              resource1: bankGet,
                              resource2: bankGet,
                            });
                          } else {
                            setLocal((prev) => {
                              const next = cloneCatanCore(prev);
                              const devs = next.devCards.get(0) ?? [];
                              const dIdx = devs.indexOf(c);
                              if (dIdx < 0) return prev;
                              devs.splice(dIdx, 1);
                              next.playedDevThisTurn = true;
                              if (c === 'knight') {
                                next.knightsPlayed.set(0, (next.knightsPlayed.get(0) ?? 0) + 1);
                                next.phase = 'move_robber';
                                next.lastEventText = 'Jugaste Caballero: mueve el ladrón.';
                              } else if (c === 'road_building') {
                                next.freeRoadsRemaining += 2;
                                next.lastEventText = '+2 carreteras gratis este turno.';
                              } else if (c === 'year_plenty') {
                                next.resources.get(0)![bankGet] += 2;
                                next.lastEventText = `+2 ${CATAN_RESOURCE_LABELS[bankGet]}.`;
                              } else if (c === 'monopoly') {
                                let stolen = 0;
                                for (const s of next.activeSeats) {
                                  if (s === 0) continue;
                                  const o = next.resources.get(s)!;
                                  stolen += o[bankGet];
                                  o[bankGet] = 0;
                                }
                                next.resources.get(0)![bankGet] += stolen;
                                next.lastEventText = `Monopolio sobre ${CATAN_RESOURCE_LABELS[bankGet]} (+${stolen}).`;
                              }
                              return next;
                            });
                          }
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg border border-[var(--md-outline-variant)]/65 font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {c === 'knight'
                          ? 'Caballero'
                          : c === 'vp'
                            ? 'PV (+1)'
                            : c === 'road_building'
                              ? '+2 Caminos'
                              : c === 'year_plenty'
                                ? 'Abundancia'
                                : 'Monopolio'}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
