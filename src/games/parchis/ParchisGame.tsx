import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PARCHIS_COLOR_LABELS,
  PARCHIS_SAFE_SQUARES,
  PARCHIS_START_SQUARE,
  createInitialParchisPlayers,
  getMovablePieceIds,
  simulateParchisMove,
} from '../../../server/parchisLogic';
import type { ParchisColor, ParchisPlayerDTO, ParchisPublicState, SeatIndex } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type ParchisMode = 'ai-2p' | 'ai-4p' | 'online';

interface ParchisGameProps {
  mode: ParchisMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface CellGeom {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  orientation: 'h-band' | 'v-band' | 'corner';
}

const A = 210; // Casa size
const L = 60;  // Lane width (3 lanes * 60 = 180)
const D = A / 8; // 26.25 per track band

function buildTrackGeometry(): CellGeom[] {
  const cells: CellGeom[] = new Array(68);

  const makeCell = (
    x: number,
    y: number,
    w: number,
    h: number,
    orientation: CellGeom['orientation']
  ): CellGeom => ({
    x,
    y,
    w,
    h,
    cx: x + w / 2,
    cy: y + h / 2,
    orientation,
  });

  // Bottom arm: y goes 600 - (k+1)*D .. 600 - k*D for k = 0..7 (outer bottom k=0, near meta k=7)
  // pos 0..7 -> Right col (x = 330..390), going UP (k = 0..7)
  for (let k = 0; k < 8; k++) {
    cells[k] = makeCell(330, 600 - (k + 1) * D, L, D, 'h-band');
  }

  // Right arm: x goes 600 - (k+1)*D .. 600 - k*D for k = 0..7 (outer right k=0, near meta k=7)
  // pos 8..15 -> Bottom row (y = 330..390), going RIGHT (k = 7 down to 0)
  for (let i = 0; i < 8; i++) {
    const k = 7 - i;
    cells[8 + i] = makeCell(600 - (k + 1) * D, 330, D, L, 'v-band');
  }
  // pos 16 -> Right outer middle rim (Blue gate, casilla 17)
  cells[16] = makeCell(600 - D, 270, D, L, 'corner');
  // pos 17..24 -> Top row (y = 210..270), going LEFT (k = 0..7)
  for (let k = 0; k < 8; k++) {
    cells[17 + k] = makeCell(600 - (k + 1) * D, 210, D, L, 'v-band');
  }

  // Top arm: y goes k*D .. (k+1)*D for k = 0..7 (outer top k=0, near meta k=7)
  // pos 25..32 -> Right col (x = 330..390), going UP (k = 7 down to 0)
  for (let i = 0; i < 8; i++) {
    const k = 7 - i;
    cells[25 + i] = makeCell(330, k * D, L, D, 'h-band');
  }
  // pos 33 -> Top outer middle rim (Red gate, casilla 34)
  cells[33] = makeCell(270, 0, L, D, 'corner');
  // pos 34..41 -> Left col (x = 210..270), going DOWN (k = 0..7)
  for (let k = 0; k < 8; k++) {
    cells[34 + k] = makeCell(210, k * D, L, D, 'h-band');
  }

  // Left arm: x goes k*D .. (k+1)*D for k = 0..7 (outer left k=0, near meta k=7)
  // pos 42..49 -> Top row (y = 210..270), going LEFT (k = 7 down to 0)
  for (let i = 0; i < 8; i++) {
    const k = 7 - i;
    cells[42 + i] = makeCell(k * D, 210, D, L, 'v-band');
  }
  // pos 50 -> Left outer middle rim (Green gate, casilla 51)
  cells[50] = makeCell(0, 270, D, L, 'corner');
  // pos 51..58 -> Bottom row (y = 330..390), going RIGHT (k = 0..7)
  for (let k = 0; k < 8; k++) {
    cells[51 + k] = makeCell(k * D, 330, D, L, 'v-band');
  }

  // Bottom arm Left col (x = 210..270), going DOWN (k = 7 down to 0) -> pos 59..66
  for (let i = 0; i < 8; i++) {
    const k = 7 - i;
    cells[59 + i] = makeCell(210, 600 - (k + 1) * D, L, D, 'h-band');
  }
  // pos 67 -> Bottom outer middle rim (Yellow gate, casilla 68)
  cells[67] = makeCell(270, 600 - D, L, D, 'corner');

  return cells;
}

function buildPasilloGeometry(): Record<ParchisColor, CellGeom[]> {
  const make = (x: number, y: number, w: number, h: number, orientation: CellGeom['orientation']): CellGeom => ({
    x,
    y,
    w,
    h,
    cx: x + w / 2,
    cy: y + h / 2,
    orientation,
  });

  const yellow: CellGeom[] = [];
  const blue: CellGeom[] = [];
  const red: CellGeom[] = [];
  const green: CellGeom[] = [];

  for (let step = 1; step <= 7; step++) {
    yellow.push(make(270, 600 - (step + 1) * D, L, D, 'h-band'));
    blue.push(make(600 - (step + 1) * D, 270, D, L, 'v-band'));
    red.push(make(270, step * D, L, D, 'h-band'));
    green.push(make(step * D, 270, D, L, 'v-band'));
  }

  return { yellow, blue, red, green };
}

const TRACK_GEOM = buildTrackGeometry();
const PASILLO_GEOM = buildPasilloGeometry();

const HOME_SLOTS: Record<ParchisColor, [number, number][]> = {
  red: [
    [68, 68],
    [142, 68],
    [68, 142],
    [142, 142],
  ],
  blue: [
    [458, 68],
    [532, 68],
    [458, 142],
    [532, 142],
  ],
  yellow: [
    [458, 458],
    [532, 458],
    [458, 532],
    [532, 532],
  ],
  green: [
    [68, 458],
    [142, 458],
    [68, 532],
    [142, 532],
  ],
};

const GOAL_SLOTS: Record<ParchisColor, [number, number][]> = {
  red: [
    [275, 228],
    [300, 228],
    [325, 228],
    [300, 254],
  ],
  blue: [
    [372, 275],
    [372, 300],
    [372, 325],
    [346, 300],
  ],
  yellow: [
    [275, 372],
    [300, 372],
    [325, 372],
    [300, 346],
  ],
  green: [
    [228, 275],
    [228, 300],
    [228, 325],
    [254, 300],
  ],
};

const COLOR_STYLES: Record<
  ParchisColor,
  {
    fill: string;
    fillLight: string;
    stroke: string;
    badgeBg: string;
    ringClass: string;
    dotClass: string;
  }
> = {
  red: {
    fill: '#dc2626',
    fillLight: '#fecaca',
    stroke: '#7f1d1d',
    badgeBg: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40',
    ringClass: 'ring-red-500',
    dotClass: 'bg-red-500',
  },
  green: {
    fill: '#059669',
    fillLight: '#a7f3d0',
    stroke: '#064e3b',
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
    ringClass: 'ring-emerald-500',
    dotClass: 'bg-emerald-500',
  },
  yellow: {
    fill: '#eab308',
    fillLight: '#fef08a',
    stroke: '#713f12',
    badgeBg: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
    ringClass: 'ring-amber-400',
    dotClass: 'bg-amber-400',
  },
  blue: {
    fill: '#0284c7',
    fillLight: '#bae6fd',
    stroke: '#0c4a6e',
    badgeBg: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40',
    ringClass: 'ring-sky-500',
    dotClass: 'bg-sky-500',
  },
};

function getPieceProgress(color: ParchisColor, pos: number): number {
  if (pos === -1) return 0;
  if (pos === 107) return 80;
  if (pos >= 100) return 69 + (pos - 100);
  const start = PARCHIS_START_SQUARE[color];
  return ((pos - start + 68) % 68) + 1;
}

function pickBestParchisPiece(
  players: ParchisPlayerDTO[],
  seat: SeatIndex,
  movableIds: number[],
  steps: number
): number {
  const player = players[seat];
  if (!player || movableIds.length === 0) return 0;
  let bestId = movableIds[0];
  let bestScore = -Infinity;

  for (const id of movableIds) {
    const piece = player.pieces[id];
    const sim = simulateParchisMove(players, seat, id, steps);
    if (!sim.valid) continue;

    let score = getPieceProgress(player.color, piece.pos) * 1.4;
    if (sim.reachedGoal) score += 600;
    if (sim.capture) score += 400;
    if (piece.pos === -1) score += 220;
    if (sim.targetPos >= 100 && sim.targetPos < 107) score += 140;
    if (sim.targetPos >= 0 && sim.targetPos <= 67 && PARCHIS_SAFE_SQUARES.has(sim.targetPos)) {
      score += 85;
    }

    // Check if forming a safe pair or breaking out of danger
    if (piece.pos >= 0 && piece.pos <= 67 && PARCHIS_SAFE_SQUARES.has(piece.pos)) {
      if (sim.targetPos <= 67 && !PARCHIS_SAFE_SQUARES.has(sim.targetPos) && !sim.capture) {
        score -= 35;
      }
    }

    score += Math.random() * 6;
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }

  return bestId;
}

const DiceFace: React.FC<{ value: number | null; rolling?: boolean }> = ({ value, rolling }) => {
  const pipsMap: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
  };
  const pips = value && pipsMap[value] ? pipsMap[value] : [];

  return (
    <svg
      viewBox="0 0 100 100"
      className={`w-8 h-8 shrink-0 rounded-lg border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] shadow-xs ${
        rolling ? 'animate-spin' : ''
      }`}
    >
      {value === null ? (
        <text
          x="50"
          y="58"
          textAnchor="middle"
          className="fill-[var(--md-outline)] text-[34px] font-bold"
        >
          ?
        </text>
      ) : (
        pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={9}
            className="fill-[var(--md-on-surface)] dark:fill-white"
          />
        ))
      )}
    </svg>
  );
};

export const ParchisGame: React.FC<ParchisGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const initialSeats: SeatIndex[] = mode === 'ai-4p' ? [0, 1, 2, 3] : [0, 1];
  const [soloPhase, setSoloPhase] = useState<'rolling' | 'moving' | 'finished'>('rolling');
  const [soloPlayers, setSoloPlayers] = useState<ParchisPlayerDTO[]>(() =>
    createInitialParchisPlayers(initialSeats)
  );
  const [soloTurn, setSoloTurn] = useState<SeatIndex>(0);
  const [soloDice, setSoloDice] = useState<number | null>(null);
  const [soloEffectiveSteps, setSoloEffectiveSteps] = useState(0);
  const [soloBonusSteps, setSoloBonusSteps] = useState(0);
  const [soloConsecSix, setSoloConsecSix] = useState(0);
  const [soloLastMovedId, setSoloLastMovedId] = useState<number | null>(null);
  const [soloMovableIds, setSoloMovableIds] = useState<number[]>([]);
  const [soloWinner, setSoloWinner] = useState<SeatIndex | null>(null);
  const [soloEventText, setSoloEventText] = useState<string>('Tira el dado para comenzar · Saca un 5 para salir');
  const [rollingAnim, setRollingAnim] = useState(false);
  const [roundNonce, setRoundNonce] = useState(0);

  const recordedOnlineRef = useRef<string | null>(null);

  const online = useOnlineRoom({
    gameId: 'parchis',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const resetSolo = useCallback(() => {
    const seats: SeatIndex[] = mode === 'ai-4p' ? [0, 1, 2, 3] : [0, 1];
    setSoloPhase('rolling');
    setSoloPlayers(createInitialParchisPlayers(seats));
    setSoloTurn(0);
    setSoloDice(null);
    setSoloEffectiveSteps(0);
    setSoloBonusSteps(0);
    setSoloConsecSix(0);
    setSoloLastMovedId(null);
    setSoloMovableIds([]);
    setSoloWinner(null);
    setSoloEventText('Tu turno (Rojo) · Tira el dado');
    setRollingAnim(false);
    setRoundNonce((n) => n + 1);
  }, [mode]);

  useEffect(() => {
    if (mode !== 'online') {
      resetSolo();
    }
  }, [mode, restartNonce, resetSolo]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  const onlineState: ParchisPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'parchis'
      ? online.room.snapshot.state
      : null;

  const mySeat: SeatIndex = mode === 'online' && online.room ? online.room.mySeat : 0;

  const activePhase = mode === 'online' ? onlineState?.phase ?? 'waiting' : soloPhase;
  const activePlayers = mode === 'online' ? onlineState?.players ?? [] : soloPlayers;
  const activeTurnSeat = mode === 'online' ? onlineState?.turnSeat ?? 0 : soloTurn;
  const activeDice = mode === 'online' ? onlineState?.dice ?? null : soloDice;
  const activeEffectiveSteps = mode === 'online' ? onlineState?.effectiveSteps ?? 0 : soloEffectiveSteps;
  const activeBonusSteps = mode === 'online' ? onlineState?.bonusSteps ?? 0 : soloBonusSteps;
  const activeMovableIds = mode === 'online' ? onlineState?.movablePieceIds ?? [] : soloMovableIds;
  const activeWinnerSeat = mode === 'online' ? onlineState?.winnerSeat ?? null : soloWinner;
  const activeEventText = mode === 'online' ? onlineState?.lastEventText ?? '' : soloEventText;

  const isMyTurn = activeTurnSeat === mySeat;

  // Record online result once
  useEffect(() => {
    if (mode !== 'online' || !online.room || !onlineState) return;
    if (onlineState.phase === 'finished' && onlineState.winnerSeat !== null) {
      const key = `${online.room.roomCode}-${onlineState.winnerSeat}-${onlineState.players
        .map((p) => p.finishedCount)
        .join('')}`;
      if (recordedOnlineRef.current === key) return;
      recordedOnlineRef.current = key;
      const won = onlineState.winnerSeat === online.room.mySeat;
      if (won) {
        soundService.win();
        storageService.addXoin(25, 'Victoria Parchís Online');
      } else soundService.error();
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          parchis: {
            played: st.parchis.played + 1,
            won: st.parchis.won + (won ? 1 : 0),
          },
        }))
      );
    } else if (onlineState.phase === 'rolling') {
      recordedOnlineRef.current = null;
    }
  }, [mode, online.room, onlineState, onStatsChange]);

  // Meta text for shell / bottom sheet
  useEffect(() => {
    if (mode === 'online') {
      onMetaChange(
        online.room
          ? `Sala ${online.room.roomCode} · ${online.room.playerCount}/4J`
          : 'Online (2–4J)'
      );
    } else {
      const turnPlayer = activePlayers[activeTurnSeat];
      const label = turnPlayer ? PARCHIS_COLOR_LABELS[turnPlayer.color] : '';
      onMetaChange(`${mode === 'ai-4p' ? '4J' : '2J'} · Turno ${label}`);
    }
  }, [mode, online.room, activePlayers, activeTurnSeat, onMetaChange]);

  const advanceSoloTurn = useCallback(
    (playersList: ParchisPlayerDTO[], fromSeat: SeatIndex) => {
      for (let offset = 1; offset <= 4; offset++) {
        const nextSeat = ((fromSeat + offset) % 4) as SeatIndex;
        const cand = playersList[nextSeat];
        if (cand && cand.active && cand.finishedCount < 4) {
          setSoloTurn(nextSeat);
          break;
        }
      }
      setSoloPhase('rolling');
      setSoloDice(null);
      setSoloEffectiveSteps(0);
      setSoloBonusSteps(0);
      setSoloConsecSix(0);
      setSoloLastMovedId(null);
      setSoloMovableIds([]);
    },
    []
  );

  const soloTurnTimer = useTurnTimer({
    enabled: mode !== 'online' && soloPhase !== 'finished',
    isTurnActive: soloPhase !== 'finished' && soloTurn === 0,
    turnKey: `${soloPhase}-${soloTurn}-${soloDice ?? 'n'}-${soloPlayers[0]?.pieces.map((p) => p.pos).join(',') ?? ''}-${soloBonusSteps}`,
    durationSec: 60,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode === 'online' || soloPhase === 'finished' || soloTurn !== 0) return;
      soundService.step();
      setSoloEventText('Tiempo agotado · Turno cedido');
      advanceSoloTurn(soloPlayers, 0);
    },
    onForfeit: () => {
      if (mode === 'online' || soloPhase === 'finished') return;
      soundService.error();
      setSoloPhase('finished');
      setSoloWinner(1);
      setSoloMovableIds([]);
      setSoloBonusSteps(0);
      setSoloEventText('2 turnos sin jugar · Victoria para la IA');
      onStatsChange(
        storageService.updateStats((st) => ({
          ...st,
          parchis: {
            played: st.parchis.played + 1,
            won: st.parchis.won,
          },
        }))
      );
    },
  });

  const performSoloRoll = useCallback(
    (seat: SeatIndex) => {
      const player = soloPlayers[seat];
      if (!player || !player.active) return;
      const colorName = PARCHIS_COLOR_LABELS[player.color];
      const roll = Math.floor(Math.random() * 6) + 1;
      setSoloDice(roll);
      soundService.tap();

      const nextSixes = roll === 6 ? soloConsecSix + 1 : 0;
      setSoloConsecSix(nextSixes);

      if (nextSixes >= 3) {
        const cloned = soloPlayers.map((pl) => ({
          ...pl,
          pieces: pl.pieces.map((pc) => ({ ...pc })) as ParchisPlayerDTO['pieces'],
        }));
        if (soloLastMovedId !== null) {
          const pen = cloned[seat].pieces.find((pc) => pc.id === soloLastMovedId);
          if (pen && pen.pos >= 0 && pen.pos < 100) {
            pen.pos = -1;
          }
        }
        setSoloPlayers(cloned);
        setSoloEventText(`${colorName} sacó tres 6 seguidos: ficha a casa y pierde turno`);
        soundService.error();
        advanceSoloTurn(cloned, seat);
        return;
      }

      const { movableIds, effectiveSteps } = getMovablePieceIds(soloPlayers, seat, roll, 0);
      setSoloEffectiveSteps(effectiveSteps);
      setSoloMovableIds(movableIds);

      if (movableIds.length === 0) {
        if (roll === 6) {
          setSoloPhase('rolling');
          setSoloEventText(`${colorName} sacó 6 sin movimiento · Vuelve a tirar`);
        } else {
          setSoloEventText(`${colorName} sacó ${roll} sin movimiento`);
          advanceSoloTurn(soloPlayers, seat);
        }
        return;
      }

      setSoloPhase('moving');
      setSoloEventText(
        effectiveSteps === 7
          ? `${colorName} sacó 6 (todas fuera → avanza 7)`
          : `${colorName} sacó un ${roll}`
      );
    },
    [soloPlayers, soloConsecSix, soloLastMovedId, advanceSoloTurn]
  );

  const performSoloMove = useCallback(
    (seat: SeatIndex, pieceId: number) => {
      if (soloPhase !== 'moving' || soloTurn !== seat) return;
      if (!soloMovableIds.includes(pieceId)) return;

      const steps = soloBonusSteps > 0 ? soloBonusSteps : soloEffectiveSteps;
      const cloned = soloPlayers.map((pl) => ({
        ...pl,
        pieces: pl.pieces.map((pc) => ({ ...pc })) as ParchisPlayerDTO['pieces'],
      }));
      const currentPlayer = cloned[seat];
      const colorName = PARCHIS_COLOR_LABELS[currentPlayer.color];
      const sim = simulateParchisMove(cloned, seat, pieceId, steps);
      if (!sim.valid) return;

      const piece = currentPlayer.pieces.find((pc) => pc.id === pieceId)!;
      piece.pos = sim.targetPos;
      setSoloLastMovedId(piece.id);

      let eventDesc = '';
      let nextBonus = 0;

      if (sim.capture) {
        const victim = cloned[sim.capture.seat];
        const vPiece = victim?.pieces.find((pc) => pc.id === sim.capture!.pieceId);
        if (vPiece) vPiece.pos = -1;
        nextBonus = 20;
        soundService.hit();
        eventDesc = `${colorName} comió a ${PARCHIS_COLOR_LABELS[victim.color]} (+20)`;
      } else if (sim.reachedGoal) {
        currentPlayer.finishedCount = currentPlayer.pieces.filter((pc) => pc.pos === 107).length;
        if (currentPlayer.finishedCount >= 4) {
          setSoloPlayers(cloned);
          setSoloPhase('finished');
          setSoloWinner(seat);
          setSoloMovableIds([]);
          setSoloBonusSteps(0);
          setSoloEventText(`¡${colorName} ha metido las 4 fichas y gana!`);
          const won = seat === 0;
          if (won) {
            soundService.win();
            storageService.addXoin(25, 'Victoria en Parchís');
          } else soundService.error();
          onStatsChange(
            storageService.updateStats((st) => ({
              ...st,
              parchis: {
                played: st.parchis.played + 1,
                won: st.parchis.won + (won ? 1 : 0),
              },
            }))
          );
          return;
        }
        nextBonus = 10;
        soundService.win();
        eventDesc = `${colorName} llegó a la meta (+10)`;
      } else {
        soundService.step();
        eventDesc = `${colorName} movió ${steps} ${steps === 1 ? 'casilla' : 'casillas'}`;
      }

      setSoloPlayers(cloned);

      if (nextBonus > 0) {
        const bonusEval = getMovablePieceIds(cloned, seat, 0, nextBonus);
        if (bonusEval.movableIds.length > 0) {
          setSoloBonusSteps(nextBonus);
          setSoloEffectiveSteps(bonusEval.effectiveSteps);
          setSoloMovableIds(bonusEval.movableIds);
          setSoloPhase('moving');
          setSoloEventText(`${eventDesc} · Avanza ${nextBonus} casillas`);
          return;
        }
      }

      setSoloBonusSteps(0);
      setSoloMovableIds([]);

      if (soloDice === 6) {
        setSoloPhase('rolling');
        setSoloDice(null);
        setSoloEffectiveSteps(0);
        setSoloEventText(`${eventDesc} · Repite tirada por sacar 6`);
      } else {
        setSoloEventText(eventDesc);
        advanceSoloTurn(cloned, seat);
      }
    },
    [
      soloPhase,
      soloTurn,
      soloMovableIds,
      soloBonusSteps,
      soloEffectiveSteps,
      soloPlayers,
      soloDice,
      advanceSoloTurn,
      onStatsChange,
    ]
  );

  // AI Automation in Solo Mode
  useEffect(() => {
    if (mode === 'online' || soloPhase === 'finished' || soloTurn === 0) return;

    if (soloPhase === 'rolling') {
      const timer = window.setTimeout(() => {
        performSoloRoll(soloTurn);
      }, 650);
      return () => window.clearTimeout(timer);
    }

    if (soloPhase === 'moving' && soloMovableIds.length > 0) {
      const steps = soloBonusSteps > 0 ? soloBonusSteps : soloEffectiveSteps;
      const timer = window.setTimeout(() => {
        const chosen = pickBestParchisPiece(soloPlayers, soloTurn, soloMovableIds, steps);
        performSoloMove(soloTurn, chosen);
      }, 620);
      return () => window.clearTimeout(timer);
    }
  }, [
    mode,
    soloPhase,
    soloTurn,
    soloMovableIds,
    soloBonusSteps,
    soloEffectiveSteps,
    soloPlayers,
    performSoloRoll,
    performSoloMove,
  ]);

  const handleRollClick = () => {
    if (activePhase !== 'rolling' || !isMyTurn) return;
    setRollingAnim(true);
    window.setTimeout(() => setRollingAnim(false), 260);
    if (mode === 'online') {
      soundService.tap();
      online.sendAction({ type: 'parchis:roll' });
    } else {
      performSoloRoll(0);
    }
  };

  const handlePieceClick = (pieceId: number) => {
    if (activePhase !== 'moving' || !isMyTurn) return;
    if (!activeMovableIds.includes(pieceId)) return;
    if (mode === 'online') {
      soundService.step();
      online.sendAction({ type: 'parchis:move', pieceId });
    } else {
      performSoloMove(0, pieceId);
    }
  };

  // Compute rendered coordinates for every active piece, fanning out stacked pieces
  const renderedPieces = useMemo(() => {
    type RenderedPiece = {
      seat: SeatIndex;
      color: ParchisColor;
      id: number;
      pos: number;
      x: number;
      y: number;
      canMove: boolean;
      dimmed: boolean;
    };

    const groupedByKey = new Map<string, { player: ParchisPlayerDTO; id: number; pos: number }[]>();
    for (const player of activePlayers) {
      if (!player.active) continue;
      for (const pc of player.pieces) {
        const key =
          pc.pos === -1
            ? `home:${player.color}`
            : pc.pos === 107
            ? `goal:${player.color}`
            : pc.pos >= 100
            ? `pasillo:${player.color}:${pc.pos}`
            : `track:${pc.pos}`;
        const list = groupedByKey.get(key) || [];
        list.push({ player, id: pc.id, pos: pc.pos });
        groupedByKey.set(key, list);
      }
    }

    const result: RenderedPiece[] = [];

    for (const [key, group] of groupedByKey.entries()) {
      if (key.startsWith('home:')) {
        for (const item of group) {
          const [x, y] = HOME_SLOTS[item.player.color][item.id];
          const canMove =
            activePhase === 'moving' &&
            isMyTurn &&
            item.player.seat === mySeat &&
            activeMovableIds.includes(item.id);
          result.push({
            seat: item.player.seat,
            color: item.player.color,
            id: item.id,
            pos: item.pos,
            x,
            y,
            canMove,
            dimmed: !item.player.connected,
          });
        }
        continue;
      }

      if (key.startsWith('goal:')) {
        for (const item of group) {
          const [x, y] = GOAL_SLOTS[item.player.color][item.id];
          result.push({
            seat: item.player.seat,
            color: item.player.color,
            id: item.id,
            pos: item.pos,
            x,
            y,
            canMove: false,
            dimmed: !item.player.connected,
          });
        }
        continue;
      }

      let geom: CellGeom | undefined;
      if (key.startsWith('pasillo:')) {
        const [, colorStr, posStr] = key.split(':');
        const stepIdx = Number(posStr) - 100;
        geom = PASILLO_GEOM[colorStr as ParchisColor]?.[stepIdx];
      } else {
        const trackIdx = Number(key.split(':')[1]);
        geom = TRACK_GEOM[trackIdx];
      }
      if (!geom) continue;

      const n = group.length;
      group.forEach((item, idx) => {
        let dx = 0;
        let dy = 0;
        if (n === 2) {
          if (geom!.orientation === 'v-band') {
            dy = idx === 0 ? -13 : 13;
          } else {
            dx = idx === 0 ? -14 : 14;
          }
        } else if (n >= 3) {
          const angle = (idx / n) * Math.PI * 2;
          dx = Math.cos(angle) * 11;
          dy = Math.sin(angle) * 11;
        }
        const canMove =
          activePhase === 'moving' &&
          isMyTurn &&
          item.player.seat === mySeat &&
          activeMovableIds.includes(item.id);
        result.push({
          seat: item.player.seat,
          color: item.player.color,
          id: item.id,
          pos: item.pos,
          x: geom!.cx + dx,
          y: geom!.cy + dy,
          canMove,
          dimmed: !item.player.connected,
        });
      });
    }

    // Draw movable pieces last so they appear cleanly on top
    return result.sort((a, b) => Number(a.canMove) - Number(b.canMove));
  }, [activePlayers, activePhase, isMyTurn, mySeat, activeMovableIds]);

  // Show Online Lobby while creating/joining or waiting for host start (2-4 players)
  if (
    mode === 'online' &&
    (!online.room ||
      online.room.snapshot.gameId !== 'parchis' ||
      online.room.snapshot.state.phase === 'waiting')
  ) {
    return (
      <OnlineRoomLobby
        gameId="parchis"
        gameName="Parchís"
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

  const startSquareColor = (idx: number): ParchisColor | null => {
    if (idx === PARCHIS_START_SQUARE.red) return 'red';
    if (idx === PARCHIS_START_SQUARE.green) return 'green';
    if (idx === PARCHIS_START_SQUARE.yellow) return 'yellow';
    if (idx === PARCHIS_START_SQUARE.blue) return 'blue';
    return null;
  };

  const winnerPlayer =
    activeWinnerSeat !== null
      ? activePlayers.find((p) => p.seat === activeWinnerSeat) ?? null
      : null;

  return (
    <div className="w-full h-full flex flex-col overflow-hidden px-2.5 sm:px-5 py-1 max-w-5xl mx-auto gap-1.5">
      {/* Online Room Bar */}
      {mode === 'online' && online.room && (
        <div className="w-full shrink-0">
          <OnlineRoomBar
            gameId="parchis"
            gameName="Parchís"
            room={online.room}
            onLeaveRoom={online.leaveRoom}
          />
        </div>
      )}

      {/* Split Workspace: Board + Side Controls */}
      <div className="flex-1 min-h-0 flex flex-col land:grid land:grid-cols-[minmax(0,1fr)_225px] md:grid md:grid-cols-[minmax(0,1fr)_270px] gap-2 land:gap-1.5 overflow-hidden">
        {/* 68-Square Spanish Parchís SVG Board */}
        <div
          className="flex-1 min-h-0 w-full flex items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="aspect-square rounded-2xl overflow-hidden border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] shadow-sm"
            style={{ width: 'min(100cqw, 100cqh)' }}
          >
            <svg viewBox="0 0 600 600" className="w-full h-full select-none block">
            {/* Corner Casas */}
            {(
              [
                { color: 'red' as ParchisColor, x: 0, y: 0 },
                { color: 'blue' as ParchisColor, x: 390, y: 0 },
                { color: 'yellow' as ParchisColor, x: 390, y: 390 },
                { color: 'green' as ParchisColor, x: 0, y: 390 },
              ] as const
            ).map(({ color, x, y }) => {
              const st = COLOR_STYLES[color];
              const isTurn = activePlayers.some(
                (p) => p.active && p.color === color && p.seat === activeTurnSeat && activePhase !== 'finished'
              );
              return (
                <g key={color}>
                  <rect
                    x={x}
                    y={y}
                    width={A}
                    height={A}
                    fill={st.fill}
                    opacity={isTurn ? 0.92 : 0.78}
                    stroke="#262626"
                    strokeWidth={1.5}
                  />
                  <rect
                    x={x + 26}
                    y={y + 26}
                    width={A - 52}
                    height={A - 52}
                    rx={18}
                    className="fill-white dark:fill-[#141414]"
                    stroke={st.stroke}
                    strokeWidth={2}
                  />
                  {HOME_SLOTS[color].map(([sx, sy], idx) => (
                    <circle
                      key={idx}
                      cx={sx}
                      cy={sy}
                      r={18}
                      fill={st.fillLight}
                      stroke={st.stroke}
                      strokeWidth={1.5}
                    />
                  ))}
                </g>
              );
            })}

            {/* 68 Outer Track Squares */}
            {TRACK_GEOM.map((cell, idx) => {
              const startColor = startSquareColor(idx);
              const isSafe = PARCHIS_SAFE_SQUARES.has(idx);
              const fill = startColor
                ? COLOR_STYLES[startColor].fill
                : isSafe
                ? undefined
                : undefined;

              return (
                <g key={idx}>
                  <rect
                    x={cell.x}
                    y={cell.y}
                    width={cell.w}
                    height={cell.h}
                    fill={fill}
                    className={
                      startColor
                        ? ''
                        : isSafe
                        ? 'fill-[var(--md-surface-container-highest)] dark:fill-[var(--md-on-surface)]'
                        : 'fill-white dark:fill-[#181818]'
                    }
                    stroke="#737373"
                    strokeWidth={0.9}
                  />
                  {isSafe && !startColor && (
                    <text
                      x={cell.cx}
                      y={cell.cy + 4}
                      textAnchor="middle"
                      fontSize={12}
                      className="fill-[var(--md-outline)] dark:fill-[var(--md-outline)] font-bold pointer-events-none"
                    >
                      ★
                    </text>
                  )}
                  {startColor && (
                    <text
                      x={cell.cx}
                      y={cell.cy + 4}
                      textAnchor="middle"
                      fontSize={10}
                      className="fill-white font-extrabold pointer-events-none"
                    >
                      ●
                    </text>
                  )}
                </g>
              );
            })}

            {/* 4 Colored Pasillos (100..106) */}
            {(['red', 'blue', 'yellow', 'green'] as ParchisColor[]).map((color) =>
              PASILLO_GEOM[color].map((cell, stepIdx) => (
                <rect
                  key={`${color}-${stepIdx}`}
                  x={cell.x}
                  y={cell.y}
                  width={cell.w}
                  height={cell.h}
                  fill={COLOR_STYLES[color].fill}
                  opacity={0.78}
                  stroke="#404040"
                  strokeWidth={0.9}
                />
              ))
            )}

            {/* Center Meta (4 colored triangles meeting at 300,300) */}
            <g>
              <polygon
                points="210,210 390,210 300,300"
                fill={COLOR_STYLES.red.fill}
                opacity={0.9}
                stroke="#262626"
                strokeWidth={1.2}
              />
              <polygon
                points="390,210 390,390 300,300"
                fill={COLOR_STYLES.blue.fill}
                opacity={0.9}
                stroke="#262626"
                strokeWidth={1.2}
              />
              <polygon
                points="210,390 390,390 300,300"
                fill={COLOR_STYLES.yellow.fill}
                opacity={0.9}
                stroke="#262626"
                strokeWidth={1.2}
              />
              <polygon
                points="210,210 210,390 300,300"
                fill={COLOR_STYLES.green.fill}
                opacity={0.9}
                stroke="#262626"
                strokeWidth={1.2}
              />
              <circle cx="300" cy="300" r="18" className="fill-white dark:fill-[#141414]" stroke="#262626" strokeWidth={1.5} />
              <text
                x="300"
                y="304"
                textAnchor="middle"
                fontSize="10"
                className="fill-[var(--md-on-surface)] dark:fill-white font-extrabold pointer-events-none"
              >
                META
              </text>
            </g>

            {/* Pieces */}
            {renderedPieces.map((pc) => {
              const st = COLOR_STYLES[pc.color];
              return (
                <g
                  key={`${pc.seat}-${pc.id}`}
                  onClick={() => pc.canMove && handlePieceClick(pc.id)}
                  className={pc.canMove ? 'cursor-pointer' : ''}
                  opacity={pc.dimmed ? 0.55 : 1}
                >
                  {pc.canMove && (
                    <circle
                      cx={pc.x}
                      cy={pc.y}
                      r={16}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={3}
                    />
                  )}
                  <circle
                    cx={pc.x}
                    cy={pc.y}
                    r={10.5}
                    fill={st.fill}
                    stroke={pc.canMove ? '#111111' : '#ffffff'}
                    strokeWidth={pc.canMove ? 2.6 : 1.8}
                  />
                  <circle
                    cx={pc.x}
                    cy={pc.y}
                    r={4.2}
                    fill="#ffffff"
                    opacity={0.85}
                    className="pointer-events-none"
                  />
                  {/* Larger invisible touch target for movable pieces */}
                  {pc.canMove && (
                    <circle
                      cx={pc.x}
                      cy={pc.y}
                      r={19}
                      fill="transparent"
                    />
                  )}
                </g>
              );
            })}
            </svg>
          </div>
        </div>

        {/* HUD & Bottom/Side Controls */}
        <div className="shrink-0 md:h-full flex flex-col justify-between gap-1.5">
          <div className="space-y-1.5">
            {/* Active Players Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-1">
              {activePlayers
                .filter((pl) => pl.active)
                .map((pl) => {
                  const isTurn = activeTurnSeat === pl.seat && activePhase !== 'finished';
                  const style = COLOR_STYLES[pl.color];
                  const isMe = pl.seat === mySeat;
                  return (
                    <div
                      key={pl.seat}
                      className={`px-2 py-1 rounded-xl border text-[11px] flex items-center justify-between transition-all ${
                        isTurn
                          ? `border-[var(--md-tertiary)] bg-[var(--md-surface-container-low)] shadow-xs ring-2 ${style.ringClass}`
                          : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]/70 opacity-80'
                      }`}
                    >
                      <span className="flex items-center gap-1 min-w-0 font-semibold text-[var(--md-on-surface)] truncate">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dotClass}`} />
                        <span className="truncate">
                          {PARCHIS_COLOR_LABELS[pl.color]}
                          {mode === 'online'
                            ? isMe
                              ? ' (Tú)'
                              : ''
                            : pl.seat === 0
                            ? ' (Tú)'
                            : ''}
                        </span>
                      </span>
                      <span className="font-mono-tabular font-bold text-[var(--md-on-surface-variant)] shrink-0 ml-1">
                        {pl.finishedCount}/4
                      </span>
                    </div>
                  );
                })}
            </div>

            {mode !== 'online' && (
              <TurnTimerBar timer={soloTurnTimer} label="Tu turno" compact />
            )}

            {/* Event / Turn Status */}
            <div className="rounded-xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)]/70 px-2.5 py-1 text-center text-[11px] font-medium text-[var(--md-on-surface-variant)] truncate">
              {online.actionError ? (
                <span className="text-red-600 dark:text-red-400 font-semibold">{online.actionError}</span>
              ) : (
                activeEventText
              )}
            </div>
          </div>

          {activePhase === 'finished' ? (
            <div className="flex flex-col gap-1.5">
              <div className="w-full px-3 py-2 rounded-xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] text-center text-xs font-bold text-[var(--md-on-surface)]">
                {winnerPlayer
                  ? winnerPlayer.seat === mySeat
                    ? '¡Victoria! Has ganado la partida'
                    : `Ganó ${PARCHIS_COLOR_LABELS[winnerPlayer.color]}`
                  : 'Partida finalizada'}
              </div>
              {mode === 'online' && onlineState ? (
                <button
                  type="button"
                  disabled={onlineState.myRematchVoted}
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'room:rematch' });
                  }}
                  className="w-full min-h-[40px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold disabled:opacity-50"
                >
                  {onlineState.myRematchVoted
                    ? `Revancha (${onlineState.rematchVotes}/${activePlayers.filter((p) => p.active).length})...`
                    : `Revancha (${onlineState.rematchVotes}/${activePlayers.filter((p) => p.active).length})`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    resetSolo();
                  }}
                  className="w-full min-h-[40px] px-5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold"
                >
                  Nueva partida
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]/90 shadow-xs">
              <div className="flex items-center gap-2 min-w-0">
                <DiceFace value={activeDice} rolling={rollingAnim} />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--md-on-surface)] truncate">
                    {activePhase === 'rolling'
                      ? isMyTurn
                        ? 'Tu turno · Dado'
                        : `Turno de ${
                            activePlayers[activeTurnSeat]
                              ? PARCHIS_COLOR_LABELS[activePlayers[activeTurnSeat].color]
                              : 'rival'
                          }`
                      : isMyTurn
                      ? activeBonusSteps > 0
                        ? `Bono +${activeBonusSteps}`
                        : `Avanza ${activeEffectiveSteps}`
                      : 'Rival eligiendo...'}
                  </div>
                  <div className="text-[10px] text-[var(--md-on-surface-variant)] truncate">
                    {isMyTurn && activePhase === 'moving'
                      ? `${activeMovableIds.length} ${
                          activeMovableIds.length === 1 ? 'ficha' : 'fichas'
                        }`
                      : '5 saca · 6 repite'}
                  </div>
                </div>
              </div>

              {activePhase === 'rolling' ? (
                <button
                  type="button"
                  disabled={!isMyTurn}
                  onClick={handleRollClick}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold disabled:opacity-40 active:scale-[0.97] shrink-0"
                >
                  Tirar dado
                </button>
              ) : (
                isMyTurn &&
                activeMovableIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handlePieceClick(activeMovableIds[0])}
                    className="min-h-[40px] px-3 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-semibold active:scale-[0.97] shrink-0"
                  >
                    {activeMovableIds.length === 1 ? 'Mover' : 'Auto'}
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
