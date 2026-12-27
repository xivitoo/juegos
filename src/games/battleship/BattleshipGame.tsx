import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { BattleshipShipDTO } from '../../../server/types';
import { SuiteStats, storageService } from '../../services/storageService';
import { soundService } from '../../services/soundService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type BattleshipMode = 'ai' | 'online';

interface BattleshipGameProps {
  mode: BattleshipMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const FLEET_SPECS = [
  { id: 'carrier', name: 'Portaaviones', size: 5 },
  { id: 'battleship', name: 'Acorazado', size: 4 },
  { id: 'cruiser', name: 'Crucero', size: 3 },
  { id: 'submarine', name: 'Submarino', size: 3 },
  { id: 'destroyer', name: 'Destructor', size: 2 },
];

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

function buildRandomFleet(): BattleshipShipDTO[] {
  const occupied = new Set<string>();
  const fleet: BattleshipShipDTO[] = [];

  for (const spec of FLEET_SPECS) {
    let placed: [number, number][] | null = null;
    for (let attempt = 0; attempt < 300; attempt++) {
      const horiz = Math.random() > 0.5;
      const r0 = Math.floor(Math.random() * (horiz ? 10 : 11 - spec.size));
      const c0 = Math.floor(Math.random() * (horiz ? 11 - spec.size : 10));
      const cells: [number, number][] = [];
      let conflict = false;
      for (let i = 0; i < spec.size; i++) {
        const r = horiz ? r0 : r0 + i;
        const c = horiz ? c0 + i : c0;
        const key = `${r},${c}`;
        if (occupied.has(key)) {
          conflict = true;
          break;
        }
        cells.push([r, c]);
      }
      if (!conflict) {
        for (const [r, c] of cells) occupied.add(`${r},${c}`);
        placed = cells;
        break;
      }
    }
    fleet.push({
      id: spec.id,
      name: spec.name,
      size: spec.size,
      cells: placed || [],
      sunk: false,
    });
  }
  return fleet;
}

function tryPlaceShip(
  ships: BattleshipShipDTO[],
  specIndex: number,
  row: number,
  col: number,
  horizontal: boolean
): BattleshipShipDTO[] | null {
  const spec = FLEET_SPECS[specIndex];
  if (!spec) return null;
  const cells: [number, number][] = [];
  const otherOccupied = new Set<string>();
  for (const s of ships) {
    if (s.id === spec.id) continue;
    for (const [r, c] of s.cells) otherOccupied.add(`${r},${c}`);
  }
  for (let i = 0; i < spec.size; i++) {
    const r = horizontal ? row : row + i;
    const c = horizontal ? col + i : col;
    if (r < 0 || r >= 10 || c < 0 || c >= 10) return null;
    if (otherOccupied.has(`${r},${c}`)) return null;
    cells.push([r, c]);
  }
  const next = ships.filter((s) => s.id !== spec.id);
  next.push({ id: spec.id, name: spec.name, size: spec.size, cells, sunk: false });
  return next;
}

function pickAIShot(shots: Record<string, 'miss' | 'hit'>, playerShips: BattleshipShipDTO[]): [number, number] {
  // Find unsunk hit cells and shoot adjacent orthogonal unknown cells first
  const unsunkHits: [number, number][] = [];
  for (const ship of playerShips) {
    if (ship.sunk) continue;
    for (const [r, c] of ship.cells) {
      if (shots[`${r},${c}`] === 'hit') unsunkHits.push([r, c]);
    }
  }

  if (unsunkHits.length > 0) {
    const candidates: [number, number][] = [];
    for (const [hr, hc] of unsunkHits) {
      const dirs: [number, number][] = [
        [hr - 1, hc],
        [hr + 1, hc],
        [hr, hc - 1],
        [hr, hc + 1],
      ];
      for (const [nr, nc] of dirs) {
        if (nr >= 0 && nr < 10 && nc >= 0 && nc < 10 && !shots[`${nr},${nc}`]) {
          candidates.push([nr, nc]);
        }
      }
    }
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }

  // Parity checkerboard search for efficiency
  const parity: [number, number][] = [];
  const rest: [number, number][] = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      if (!shots[`${r},${c}`]) {
        if ((r + c) % 2 === 0) parity.push([r, c]);
        else rest.push([r, c]);
      }
    }
  }
  const pool = parity.length > 0 ? parity : rest;
  return pool[Math.floor(Math.random() * pool.length)] ?? [0, 0];
}

export const BattleshipGame: React.FC<BattleshipGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [setupShips, setSetupShips] = useState<BattleshipShipDTO[]>(() => buildRandomFleet());
  const [selectedShipIdx, setSelectedShipIdx] = useState<number>(0);
  const [horizontal, setHorizontal] = useState<boolean>(true);
  const [mobileBoardTab, setMobileBoardTab] = useState<'radar' | 'fleet'>('radar');

  // Solo state
  const [soloPhase, setSoloPhase] = useState<'setup' | 'playing' | 'finished'>('setup');
  const [soloPlayerShips, setSoloPlayerShips] = useState<BattleshipShipDTO[]>([]);
  const [soloAiShips, setSoloAiShips] = useState<BattleshipShipDTO[]>([]);
  const [soloPlayerShots, setSoloPlayerShots] = useState<Record<string, 'miss' | 'hit' | 'sunk'>>({});
  const [soloAiShots, setSoloAiShots] = useState<Record<string, 'miss' | 'hit'>>({});
  const [soloTurn, setSoloTurn] = useState<'player' | 'ai'>('player');
  const [soloWinner, setSoloWinner] = useState<'player' | 'ai' | null>(null);
  const [soloStatus, setSoloStatus] = useState<string>('Coloca tu flota y pulsa Listo');
  const [roundNonce, setRoundNonce] = useState(0);
  const recordedOnlineRef = useRef<string | null>(null);

  const online = useOnlineRoom({
    gameId: 'battleship',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const resetSolo = useCallback(() => {
    setSetupShips(buildRandomFleet());
    setSelectedShipIdx(0);
    setSoloPhase('setup');
    setSoloPlayerShips([]);
    setSoloAiShips([]);
    setSoloPlayerShots({});
    setSoloAiShots({});
    setSoloTurn('player');
    setSoloWinner(null);
    setSoloStatus('Coloca tu flota y pulsa Listo');
    setRoundNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (mode !== 'online') resetSolo();
  }, [mode, restartNonce, resetSolo]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  // AI shooting turn loop (repeats on hit)
  useEffect(() => {
    if (mode !== 'ai' || soloPhase !== 'playing' || soloTurn !== 'ai' || soloWinner) return;
    const timer = window.setTimeout(() => {
      const [r, c] = pickAIShot(soloAiShots, soloPlayerShips);
      const key = `${r},${c}`;
      const hitShip = soloPlayerShips.find((s) => s.cells.some(([sr, sc]) => sr === r && sc === c));

      if (!hitShip) {
        soundService.tap();
        setSoloAiShots((prev) => ({ ...prev, [key]: 'miss' }));
        setSoloTurn('player');
        setSoloStatus(`IA falló en ${COL_LABELS[c]}${r + 1} · Tu turno`);
        return;
      }

      const nextShots = { ...soloAiShots, [key]: 'hit' as const };
      const nextShips = soloPlayerShips.map((s) => {
        if (s.id !== hitShip.id) return s;
        const isSunk = s.cells.every(([sr, sc]) => nextShots[`${sr},${sc}`] === 'hit');
        return { ...s, sunk: isSunk };
      });
      setSoloAiShots(nextShots);
      setSoloPlayerShips(nextShips);

      if (nextShips.every((s) => s.sunk)) {
        soundService.error();
        setSoloWinner('ai');
        setSoloPhase('finished');
        setSoloStatus('La IA hundió toda tu flota');
        onStatsChange(
          storageService.updateStats((st) => ({
            ...st,
            battleship: { ...st.battleship, played: st.battleship.played + 1 },
          }))
        );
      } else {
        soundService.hit();
        const sunkNow = nextShips.find((s) => s.id === hitShip.id)?.sunk;
        setSoloStatus(
          sunkNow
            ? `La IA hundió tu ${hitShip.name} (${COL_LABELS[c]}${r + 1})`
            : `IA acertó en ${COL_LABELS[c]}${r + 1}`
        );
      }
    }, 520);
    return () => window.clearTimeout(timer);
  }, [mode, soloPhase, soloTurn, soloWinner, soloAiShots, soloPlayerShips, onStatsChange]);

  const onlineState =
    mode === 'online' && online.room?.snapshot.gameId === 'battleship'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'online') {
      onMetaChange(onlineState ? `Sala ${online.room?.roomCode} · ${onlineState.statusText}` : 'Online (2J)');
    } else {
      onMetaChange(`Vs IA · ${soloStatus}`);
    }
  }, [mode, onlineState, online.room?.roomCode, soloStatus, onMetaChange]);

  // Record online win/loss
  useEffect(() => {
    if (!onlineState || onlineState.phase !== 'finished' || !online.room) return;
    const key = `${online.room.roomCode}-${onlineState.winnerSeat}-${Object.keys(onlineState.myShots).length}`;
    if (recordedOnlineRef.current === key) return;
    recordedOnlineRef.current = key;

    const won = onlineState.winnerSeat === online.room.mySeat;
    if (won) {
      soundService.win();
      storageService.addXoin(25, 'Victoria Flota Online');
    } else soundService.error();
    onStatsChange(
      storageService.updateStats((st) => ({
        ...st,
        battleship: {
          played: st.battleship.played + 1,
          won: st.battleship.won + (won ? 1 : 0),
        },
      }))
    );
  }, [onlineState, online.room, onStatsChange]);

  const soloShotsCount = Object.keys(soloPlayerShots).length + Object.keys(soloAiShots).length;
  const turnTimer = useTurnTimer({
    enabled: mode === 'ai' && (soloPhase === 'setup' || (soloPhase === 'playing' && !soloWinner)),
    isTurnActive: soloPhase === 'setup' || (soloPhase === 'playing' && soloTurn === 'player' && !soloWinner),
    turnKey: soloPhase === 'setup' ? 'setup' : `${soloTurn}-${soloShotsCount}`,
    strikeKey: 'player',
    durationSec: soloPhase === 'setup' ? 90 : 60,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      soundService.step();
      if (soloPhase === 'setup') {
        const fleet = setupShips.length === FLEET_SPECS.length ? setupShips : buildRandomFleet();
        setSoloPlayerShips(fleet.map((s) => ({ ...s, sunk: false })));
        setSoloAiShips(buildRandomFleet());
        setSoloPlayerShots({});
        setSoloAiShots({});
        setSoloTurn('player');
        setSoloWinner(null);
        setSoloPhase('playing');
        setSoloStatus('Tiempo agotado · Flota desplegada automáticamente');
        return;
      }
      if (soloPhase === 'playing' && !soloWinner) {
        setSoloTurn('ai');
        setSoloStatus('Tiempo agotado · Turno de la IA');
      }
    },
    onForfeit: () => {
      if (soloWinner) return;
      soundService.error();
      setSoloWinner('ai');
      setSoloPhase('finished');
      setSoloStatus('2 turnos sin jugar · Victoria para la IA');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          battleship: { ...st.battleship, played: st.battleship.played + 1 },
        }))
      );
    },
  });

  if (mode === 'online' && (!online.room || online.room.playerCount < 2)) {
    return (
      <OnlineRoomLobby
        gameId="battleship"
        gameName="Hunde la Flota"
        subtitle="Batalla naval secreta 10×10 para 2 jugadores"
        connState={online.connState}
        room={online.room}
        errorMsg={online.errorMsg}
        onCreateRoom={online.createRoom}
        onJoinRoom={online.joinRoom}
        onLeaveRoom={online.leaveRoom}
      />
    );
  }

  const activePhase = onlineState ? onlineState.phase : soloPhase;
  const myOnlineSeat = online.room?.mySeat ?? 0;

  // SETUP SCREEN
  if (activePhase === 'setup') {
    const waitingOpponent = Boolean(onlineState?.myReady);
    const displayedShips = onlineState?.myReady ? onlineState.myShips : setupShips;
    const shipCellMap = new Map<string, string>();
    for (const s of displayedShips) {
      for (const [r, c] of s.cells) shipCellMap.set(`${r},${c}`, s.id);
    }

    const handleSetupCellClick = (r: number, c: number) => {
      if (waitingOpponent) return;
      const placed = tryPlaceShip(setupShips, selectedShipIdx, r, c, horizontal);
      if (placed) {
        soundService.tap();
        turnTimer.registerAction();
        setSetupShips(placed);
        setSelectedShipIdx((idx) => (idx + 1) % FLEET_SPECS.length);
      } else {
        soundService.error();
      }
    };

    const confirmFleet = () => {
      if (setupShips.length !== FLEET_SPECS.length) return;
      soundService.step();
      if (mode === 'online') {
        online.sendAction({
          type: 'bs:place',
          ships: setupShips.map((s) => ({
            id: s.id,
            name: s.name,
            size: s.size,
            cells: s.cells,
          })),
        });
      } else {
        setSoloPlayerShips(setupShips.map((s) => ({ ...s, sunk: false })));
        setSoloAiShips(buildRandomFleet());
        setSoloPlayerShots({});
        setSoloAiShots({});
        setSoloTurn('player');
        setSoloWinner(null);
        setSoloPhase('playing');
        setSoloStatus('¡Tu turno! Dispara en el radar enemigo');
      }
    };

    return (
      <div className="w-full h-full flex flex-col px-2.5 sm:px-5 py-1 gap-1.5 max-w-5xl mx-auto overflow-hidden">
        {mode === 'online' && online.room && (
          <div className="w-full shrink-0">
            <OnlineRoomBar
              gameId="battleship"
              gameName="Hunde la Flota"
              room={online.room}
              onLeaveRoom={online.leaveRoom}
            />
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col land:grid land:grid-cols-[minmax(0,1fr)_225px] md:grid md:grid-cols-[minmax(0,1fr)_270px] gap-2 land:gap-1.5 overflow-hidden">
          {/* 10x10 Placement Grid */}
          <div
            className="flex-1 min-h-0 flex items-center justify-center"
            style={{ containerType: 'size' }}
          >
            <div
              className="aspect-square rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-1.5 shadow-sm"
              style={{ width: 'min(100cqw, 100cqh)' }}
            >
              <div className="grid grid-cols-10 grid-rows-10 gap-1 w-full h-full">
                {Array.from({ length: 100 }, (_, i) => {
                  const r = Math.floor(i / 10);
                  const c = i % 10;
                  const shipId = shipCellMap.get(`${r},${c}`);
                  const isSelectedShip = shipId === FLEET_SPECS[selectedShipIdx]?.id;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={waitingOpponent}
                      onClick={() => handleSetupCellClick(r, c)}
                      aria-label={`${COL_LABELS[c]}${r + 1}`}
                      className={`rounded-md border transition-colors ${
                        shipId
                          ? isSelectedShip
                            ? 'bg-[var(--md-tertiary)] border-[var(--md-tertiary)]'
                            : 'bg-[var(--md-secondary)] dark:bg-[var(--md-outline-variant)] border-[var(--md-outline)]/80 dark:border-[var(--md-outline-variant)]/65'
                          : 'bg-[var(--md-surface-container-high)] dark:bg-[#101010] border-[var(--md-outline-variant)]/45 hover:bg-[var(--md-surface-container-highest)]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Setup Controls */}
          <div className="shrink-0 md:h-full flex flex-col justify-between gap-1.5">
            <div className="space-y-1.5">
              {mode === 'ai' && (
                <TurnTimerBar timer={turnTimer} label="Coloca tu flota" compact />
              )}

              <div className="rounded-xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] px-2.5 py-1.5 flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-[var(--md-on-surface)] truncate">
                  {waitingOpponent ? 'Flota confirmada · Esperando...' : 'Coloca tu flota'}
                </div>
                {!waitingOpponent && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setHorizontal((h) => !h);
                      }}
                      className="min-h-[32px] px-2 rounded-lg border border-[var(--md-outline-variant)]/65 text-[11px] font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                    >
                      {horizontal ? 'Horiz. ↔' : 'Vert. ↕'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        turnTimer.registerAction();
                        setSetupShips(buildRandomFleet());
                      }}
                      className="min-h-[32px] px-2 rounded-lg border border-[var(--md-outline-variant)]/65 text-[11px] font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                    >
                      Aleatorio
                    </button>
                  </div>
                )}
              </div>

              {/* Ship selector strip */}
              {!waitingOpponent && (
                <div className="flex flex-wrap gap-1 justify-center md:justify-start">
                  {FLEET_SPECS.map((spec, idx) => {
                    const active = selectedShipIdx === idx;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => {
                          soundService.tap();
                          setSelectedShipIdx(idx);
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                          active
                            ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)]'
                            : 'bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)] border-[var(--md-outline-variant)]/45'
                        }`}
                      >
                        {spec.name} ({spec.size})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={waitingOpponent || setupShips.length !== FLEET_SPECS.length}
              onClick={confirmFleet}
              className="w-full min-h-[40px] rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold disabled:opacity-50 hover:opacity-90 active:scale-[0.98]"
            >
              {waitingOpponent ? 'Esperando al rival...' : '¡Flota lista! Empezar batalla'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // PLAYING / FINISHED SCREEN
  const myShips = onlineState ? onlineState.myShips : soloPlayerShips;
  const incomingShots = onlineState ? onlineState.incomingShots : soloAiShots;
  const myShots = onlineState ? onlineState.myShots : soloPlayerShots;
  const isMyTurn = onlineState
    ? activePhase === 'playing' && onlineState.turnSeat === myOnlineSeat
    : activePhase === 'playing' && soloTurn === 'player';
  const enemySunkCount = onlineState
    ? onlineState.opponentSunkShips.length
    : soloAiShips.filter((s) => s.sunk).length;
  const mySunkCount = myShips.filter((s) => s.sunk).length;

  const myShipCells = new Map<string, BattleshipShipDTO>();
  for (const s of myShips) {
    for (const [r, c] of s.cells) myShipCells.set(`${r},${c}`, s);
  }

  const handleFire = (r: number, c: number) => {
    if (!isMyTurn || activePhase !== 'playing') return;
    const key = `${r},${c}`;
    if (myShots[key]) return;

    if (mode === 'online') {
      soundService.tap();
      online.sendAction({ type: 'bs:fire', row: r, col: c });
      return;
    }

    const hitShip = soloAiShips.find((s) => s.cells.some(([sr, sc]) => sr === r && sc === c));
    if (!hitShip) {
      soundService.tap();
      setSoloPlayerShots((prev) => ({ ...prev, [key]: 'miss' }));
      setSoloTurn('ai');
      setSoloStatus(`Agua en ${COL_LABELS[c]}${r + 1} · Turno de la IA`);
      return;
    }

    const nextShots: Record<string, 'miss' | 'hit' | 'sunk'> = { ...soloPlayerShots, [key]: 'hit' };
    const nextAiShips = soloAiShips.map((s) => {
      if (s.id !== hitShip.id) return s;
      const isSunk = s.cells.every(([sr, sc]) => nextShots[`${sr},${sc}`] === 'hit' || nextShots[`${sr},${sc}`] === 'sunk');
      if (isSunk) {
        for (const [sr, sc] of s.cells) nextShots[`${sr},${sc}`] = 'sunk';
      }
      return { ...s, sunk: isSunk };
    });

    setSoloPlayerShots(nextShots);
    setSoloAiShips(nextAiShips);

    if (nextAiShips.every((s) => s.sunk)) {
      soundService.win();
      storageService.addXoin(25, 'Victoria Hunde la Flota');
      setSoloWinner('player');
      setSoloPhase('finished');
      setSoloStatus('¡Victoria! Hundiste toda la flota rival');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          battleship: { played: st.battleship.played + 1, won: st.battleship.won + 1 },
        }))
      );
    } else {
      soundService.hit();
      const sunkNow = nextAiShips.find((s) => s.id === hitShip.id)?.sunk;
      setSoloStatus(
        sunkNow
          ? `¡${hitShip.name} hundido! Repites disparo`
          : `¡Tocado en ${COL_LABELS[c]}${r + 1}! Repites disparo`
      );
    }
  };

  const statusText = onlineState ? onlineState.statusText : soloStatus;
  const iWon = onlineState
    ? onlineState.phase === 'finished' && onlineState.winnerSeat === myOnlineSeat
    : soloWinner === 'player';

  return (
    <div className="w-full h-full flex flex-col px-2.5 sm:px-5 py-1 gap-1.5 max-w-5xl mx-auto overflow-hidden">
      {mode === 'online' && online.room && (
        <div className="w-full shrink-0">
          <OnlineRoomBar
            gameId="battleship"
            gameName="Hunde la Flota"
            room={online.room}
            onLeaveRoom={online.leaveRoom}
          />
        </div>
      )}

      {mode === 'ai' && (
        <TurnTimerBar timer={turnTimer} label="Tu turno · Dispara en el radar" compact />
      )}

      {/* Top HUD */}
      <div className="shrink-0 w-full rounded-xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--md-on-surface)] truncate">{statusText}</span>
        <div className="font-mono-tabular flex items-center gap-2.5 text-[11px] text-[var(--md-on-surface-variant)] shrink-0">
          <span>Hundidos: {enemySunkCount}/5</span>
          <span>Bajas: {mySunkCount}/5</span>
        </div>
      </div>

      {/* Portrait Board Switcher (<640px) */}
      <div className="sm:hidden shrink-0 w-full grid grid-cols-2 gap-1 rounded-xl p-1 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45">
        <button
          type="button"
          onClick={() => {
            soundService.tap();
            setMobileBoardTab('radar');
          }}
          className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
            mobileBoardTab === 'radar'
              ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
              : 'text-[var(--md-on-surface-variant)]'
          }`}
        >
          Radar {isMyTurn ? '(Disparar)' : ''}
        </button>
        <button
          type="button"
          onClick={() => {
            soundService.tap();
            setMobileBoardTab('fleet');
          }}
          className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
            mobileBoardTab === 'fleet'
              ? 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)]'
              : 'text-[var(--md-on-surface-variant)]'
          }`}
        >
          Mi flota ({5 - mySunkCount}/5)
        </button>
      </div>

      {/* Dual Grids */}
      <div className="flex-1 min-h-0 w-full grid grid-cols-1 land:grid-cols-2 sm:grid-cols-2 gap-2 land:gap-2.5 sm:gap-4 overflow-hidden">
        {/* Enemy Radar */}
        <div
          className={`${
            mobileBoardTab === 'radar' ? 'flex' : 'hidden land:flex sm:flex'
          } flex-col min-h-0 gap-1 overflow-hidden`}
        >
          <div className="hidden land:flex sm:flex shrink-0 w-full justify-between text-[11px] font-semibold text-[var(--md-on-surface-variant)] px-1">
            <span>Radar enemigo</span>
            <span className="font-mono-tabular">{isMyTurn ? 'Tu turno' : 'Esperando'}</span>
          </div>
          <div
            className="flex-1 min-h-0 w-full flex items-center justify-center"
            style={{ containerType: 'size' }}
          >
            <div
              className="aspect-square rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-1.5 shadow-sm"
              style={{ width: 'min(100cqw, 100cqh)' }}
            >
              <div className="grid grid-cols-10 grid-rows-10 gap-0.5 sm:gap-1 w-full h-full">
                {Array.from({ length: 100 }, (_, i) => {
                  const r = Math.floor(i / 10);
                  const c = i % 10;
                  const mark = myShots[`${r},${c}`];
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={!isMyTurn || Boolean(mark)}
                      onClick={() => handleFire(r, c)}
                      aria-label={`Disparar ${COL_LABELS[c]}${r + 1}`}
                      className={`rounded-md border flex items-center justify-center transition-colors ${
                        mark === 'sunk'
                          ? 'bg-red-600 border-red-700 text-white'
                          : mark === 'hit'
                          ? 'bg-amber-500 border-amber-600 text-white'
                          : mark === 'miss'
                          ? 'bg-[var(--md-surface-container-highest)] border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                          : isMyTurn
                          ? 'bg-[var(--md-surface)] border-[var(--md-outline-variant)]/45 hover:border-[var(--md-tertiary)]'
                          : 'bg-[var(--md-surface-container)]/70 border-[var(--md-outline-variant)]/45 opacity-85'
                      }`}
                    >
                      {mark === 'miss' && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
                      {(mark === 'hit' || mark === 'sunk') && (
                        <span className="text-[10px] font-bold leading-none">✕</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* My Fleet */}
        <div
          className={`${
            mobileBoardTab === 'fleet' ? 'flex' : 'hidden land:flex sm:flex'
          } flex-col min-h-0 gap-1 overflow-hidden`}
        >
          <div className="hidden land:flex sm:flex shrink-0 w-full justify-between text-[11px] font-semibold text-[var(--md-on-surface-variant)] px-1">
            <span>Mi flota</span>
            <span className="font-mono-tabular">{5 - mySunkCount}/5 a flote</span>
          </div>
          <div
            className="flex-1 min-h-0 w-full flex items-center justify-center"
            style={{ containerType: 'size' }}
          >
            <div
              className="aspect-square rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-1.5 shadow-sm"
              style={{ width: 'min(100cqw, 100cqh)' }}
            >
              <div className="grid grid-cols-10 grid-rows-10 gap-0.5 sm:gap-1 w-full h-full">
                {Array.from({ length: 100 }, (_, i) => {
                  const r = Math.floor(i / 10);
                  const c = i % 10;
                  const ship = myShipCells.get(`${r},${c}`);
                  const shot = incomingShots[`${r},${c}`];
                  return (
                    <div
                      key={i}
                      className={`rounded-md border flex items-center justify-center ${
                        shot === 'hit'
                          ? ship?.sunk
                            ? 'bg-red-600 border-red-700 text-white'
                            : 'bg-amber-500 border-amber-600 text-white'
                          : ship
                          ? 'bg-[var(--md-tertiary)] dark:bg-[var(--md-surface-container-highest)] border-[var(--md-tertiary)] dark:border-[var(--md-outline-variant)]/45'
                          : shot === 'miss'
                          ? 'bg-[var(--md-surface-container-highest)] border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]'
                          : 'bg-[var(--md-surface)] border-[var(--md-outline-variant)]/45'
                      }`}
                    >
                      {shot === 'miss' && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
                      {shot === 'hit' && <span className="text-[10px] font-bold leading-none">✕</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* End / Rematch CTA */}
      {activePhase === 'finished' && (
        <div className="shrink-0 w-full max-w-md mx-auto flex items-center justify-center gap-2">
          {mode === 'online' && onlineState ? (
            <button
              type="button"
              disabled={onlineState.myRematchVoted}
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'room:rematch' });
              }}
              className="w-full min-h-[40px] rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold disabled:opacity-50"
            >
              {onlineState.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/2)...`
                : `${iWon ? '¡Ganaste!' : 'Fin'} · Jugar revancha (${onlineState.rematchVotes}/2)`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                resetSolo();
              }}
              className="w-full min-h-[40px] rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold"
            >
              Nueva batalla
            </button>
          )}
        </div>
      )}
    </div>
  );
};
