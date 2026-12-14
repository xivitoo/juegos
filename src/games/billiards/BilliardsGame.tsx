import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BALL_COLORS,
  BILLIARDS_BALL_R,
  BILLIARDS_POCKETS,
  BILLIARDS_RAIL,
  BILLIARDS_TABLE_H,
  BILLIARDS_TABLE_W,
  applyShotImpulse,
  cloneBalls,
  computeAIBilliardsShot,
  createInitialRack,
  isCueBallPositionValid,
  resolveEightBallShot,
  stepBilliardsFrame,
} from '../../../server/billiardsPhysics';
import type {
  BilliardsBallDTO,
  BilliardsGroup,
  BilliardsPublicState,
} from '../../../server/extraTypes';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type BilliardsMode = 'ai-easy' | 'ai-hard' | 'online';

interface BilliardsGameProps {
  mode: BilliardsMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalBilliardsState {
  phase: 'playing' | 'finished';
  turnSeat: 0 | 1; // 0 = Tú, 1 = IA
  balls: BilliardsBallDTO[];
  groups: [BilliardsGroup | null, BilliardsGroup | null];
  ballInHand: boolean;
  isBreakShot: boolean;
  winnerSeat: 0 | 1 | null;
  winReason: string | null;
  statusText: string;
}

function createInitialLocalBilliards(): LocalBilliardsState {
  return {
    phase: 'playing',
    turnSeat: 0,
    balls: createInitialRack(),
    groups: [null, null],
    ballInHand: true,
    isBreakShot: true,
    winnerSeat: null,
    winReason: null,
    statusText: 'Tu turno · Coloca la blanca si quieres y rompe la piña',
  };
}

interface RaycastPreview {
  hitX: number;
  hitY: number;
  hitBall: BilliardsBallDTO | null;
  targetDirX?: number;
  targetDirY?: number;
}

function computeAimRaycast(
  cueX: number,
  cueY: number,
  angle: number,
  balls: BilliardsBallDTO[]
): RaycastPreview {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const minX = BILLIARDS_RAIL + BILLIARDS_BALL_R;
  const maxX = BILLIARDS_TABLE_W - BILLIARDS_RAIL - BILLIARDS_BALL_R;
  const minY = BILLIARDS_RAIL + BILLIARDS_BALL_R;
  const maxY = BILLIARDS_TABLE_H - BILLIARDS_RAIL - BILLIARDS_BALL_R;

  let bestT = Infinity;
  if (dx > 1e-6) bestT = Math.min(bestT, (maxX - cueX) / dx);
  else if (dx < -1e-6) bestT = Math.min(bestT, (minX - cueX) / dx);
  if (dy > 1e-6) bestT = Math.min(bestT, (maxY - cueY) / dy);
  else if (dy < -1e-6) bestT = Math.min(bestT, (minY - cueY) / dy);

  const colDist = BILLIARDS_BALL_R * 2;
  const colDistSq = colDist * colDist;
  let hitBall: BilliardsBallDTO | null = null;

  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const ox = b.x - cueX;
    const oy = b.y - cueY;
    const proj = ox * dx + oy * dy;
    if (proj <= 0) continue;
    const perpSq = ox * ox + oy * oy - proj * proj;
    if (perpSq >= colDistSq) continue;
    const back = Math.sqrt(colDistSq - perpSq);
    const t = proj - back;
    if (t > 0 && t < bestT) {
      bestT = t;
      hitBall = b;
    }
  }

  if (!Number.isFinite(bestT) || bestT < 0) bestT = 120;
  const hitX = cueX + dx * bestT;
  const hitY = cueY + dy * bestT;

  if (hitBall) {
    const tx = hitBall.x - hitX;
    const ty = hitBall.y - hitY;
    const len = Math.hypot(tx, ty) || 1;
    return { hitX, hitY, hitBall, targetDirX: tx / len, targetDirY: ty / len };
  }
  return { hitX, hitY, hitBall: null };
}

function getRestCueOffset(power: number): number {
  return 15 + power * 52;
}

function drawTableAndBalls(
  ctx: CanvasRenderingContext2D,
  balls: BilliardsBallDTO[],
  options: {
    showAim: boolean;
    showCueStick?: boolean;
    aimAngle: number;
    power: number;
    cueOffsetPx?: number;
    placingCue: boolean;
    ghostCue: { x: number; y: number; valid: boolean } | null;
    isBreakShot: boolean;
  }
): void {
  const W = BILLIARDS_TABLE_W;
  const H = BILLIARDS_TABLE_H;
  const R = BILLIARDS_RAIL;

  ctx.clearRect(0, 0, W, H);

  // Outer Mahogany Rail
  const woodGrad = ctx.createLinearGradient(0, 0, 0, H);
  woodGrad.addColorStop(0, '#5a2d15');
  woodGrad.addColorStop(0.5, '#46210e');
  woodGrad.addColorStop(1, '#3a1a0a');
  ctx.fillStyle = woodGrad;
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 18);
  ctx.fill();

  // Subtle brass rail diamonds
  ctx.fillStyle = '#d4af37';
  const diamondXs = [W * 0.25, W * 0.375, W * 0.625, W * 0.75];
  for (const dx of diamondXs) {
    ctx.beginPath();
    ctx.arc(dx, R * 0.45, 2.4, 0, Math.PI * 2);
    ctx.arc(dx, H - R * 0.45, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const diamondYs = [H * 0.28, H * 0.5, H * 0.72];
  for (const dy of diamondYs) {
    ctx.beginPath();
    ctx.arc(R * 0.45, dy, 2.4, 0, Math.PI * 2);
    ctx.arc(W - R * 0.45, dy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Inner cushion bevel
  ctx.fillStyle = '#093822';
  ctx.beginPath();
  ctx.roundRect(R - 4, R - 4, W - (R - 4) * 2, H - (R - 4) * 2, 8);
  ctx.fill();

  // Green felt surface (#0F5132)
  const feltGrad = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.6);
  feltGrad.addColorStop(0, '#14663f');
  feltGrad.addColorStop(1, '#0d472c');
  ctx.fillStyle = feltGrad;
  ctx.fillRect(R, R, W - R * 2, H - R * 2);

  // Baulk head-string line + foot spot
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash(options.isBreakShot ? [6, 5] : []);
  ctx.beginPath();
  ctx.moveTo(275, R);
  ctx.lineTo(275, H - R);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.arc(635, H / 2, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Pockets
  for (const p of BILLIARDS_POCKETS) {
    ctx.fillStyle = '#1f140d';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#070707';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Aiming guideline & ghost ball
  const cue = balls.find((b) => b.id === 0);
  if (options.showAim && cue && !cue.pocketed && !options.placingCue) {
    const preview = computeAimRaycast(cue.x, cue.y, options.aimAngle, balls);

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(cue.x, cue.y);
    ctx.lineTo(preview.hitX, preview.hitY);
    ctx.stroke();

    // Ghost impact circle
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(preview.hitX, preview.hitY, BILLIARDS_BALL_R, 0, Math.PI * 2);
    ctx.stroke();

    // Target ball projected path
    if (preview.hitBall && preview.targetDirX !== undefined && preview.targetDirY !== undefined) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(preview.hitBall.x, preview.hitBall.y);
      ctx.lineTo(
        preview.hitBall.x + preview.targetDirX * 72,
        preview.hitBall.y + preview.targetDirY * 72
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  // Cue ball placement ghost (ball in hand)
  if (options.placingCue && options.ghostCue) {
    ctx.save();
    ctx.strokeStyle = options.ghostCue.valid ? '#4ade80' : '#f87171';
    ctx.fillStyle = options.ghostCue.valid ? 'rgba(74,222,128,0.22)' : 'rgba(248,113,113,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(options.ghostCue.x, options.ghostCue.y, BILLIARDS_BALL_R + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Draw all active balls
  for (const b of balls) {
    if (b.pocketed) continue;
    const style = BALL_COLORS[b.id] || { hex: '#e5e5e5', stripe: false };

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.arc(b.x + 2, b.y + 2.5, BILLIARDS_BALL_R, 0, Math.PI * 2);
    ctx.fill();

    // Base sphere
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.x, b.y, BILLIARDS_BALL_R, 0, Math.PI * 2);
    ctx.clip();

    if (style.stripe) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(
        b.x - BILLIARDS_BALL_R,
        b.y - BILLIARDS_BALL_R,
        BILLIARDS_BALL_R * 2,
        BILLIARDS_BALL_R * 2
      );
      ctx.fillStyle = style.hex;
      ctx.fillRect(
        b.x - BILLIARDS_BALL_R,
        b.y - BILLIARDS_BALL_R * 0.56,
        BILLIARDS_BALL_R * 2,
        BILLIARDS_BALL_R * 1.12
      );
    } else {
      ctx.fillStyle = style.hex;
      ctx.fillRect(
        b.x - BILLIARDS_BALL_R,
        b.y - BILLIARDS_BALL_R,
        BILLIARDS_BALL_R * 2,
        BILLIARDS_BALL_R * 2
      );
    }

    // Specular sheen
    const sheen = ctx.createRadialGradient(
      b.x - BILLIARDS_BALL_R * 0.35,
      b.y - BILLIARDS_BALL_R * 0.35,
      1,
      b.x,
      b.y,
      BILLIARDS_BALL_R
    );
    sheen.addColorStop(0, 'rgba(255,255,255,0.45)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.05)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = sheen;
    ctx.fillRect(
      b.x - BILLIARDS_BALL_R,
      b.y - BILLIARDS_BALL_R,
      BILLIARDS_BALL_R * 2,
      BILLIARDS_BALL_R * 2
    );
    ctx.restore();

    // Rim stroke
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(b.x, b.y, BILLIARDS_BALL_R, 0, Math.PI * 2);
    ctx.stroke();

    // Number badge or cue red dot
    if (b.id === 0) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(b.x + 2, b.y - 2, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#111111';
      ctx.font = '700 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.id), b.x, b.y + 0.4);
    }
  }

  // Cue stick
  const shouldDrawCue = options.showCueStick ?? options.showAim;
  if (shouldDrawCue && cue && !cue.pocketed && !options.placingCue) {
    const pullback = options.cueOffsetPx ?? getRestCueOffset(options.power);
    const stickLen = 195;
    const tipX = cue.x - Math.cos(options.aimAngle) * pullback;
    const tipY = cue.y - Math.sin(options.aimAngle) * pullback;
    const buttX = cue.x - Math.cos(options.aimAngle) * (pullback + stickLen);
    const buttY = cue.y - Math.sin(options.aimAngle) * (pullback + stickLen);

    ctx.save();
    ctx.lineCap = 'round';
    // Shadow
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(tipX + 2, tipY + 3);
    ctx.lineTo(buttX + 2, buttY + 3);
    ctx.stroke();

    // Cue shaft + butt gradient
    const cueGrad = ctx.createLinearGradient(tipX, tipY, buttX, buttY);
    cueGrad.addColorStop(0, '#38bdf8'); // chalk tip
    cueGrad.addColorStop(0.03, '#f5deb3');
    cueGrad.addColorStop(0.58, '#deb887');
    cueGrad.addColorStop(0.6, '#261409');
    cueGrad.addColorStop(1, '#111111');
    ctx.strokeStyle = cueGrad;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(buttX, buttY);
    ctx.stroke();
    ctx.restore();
  }
}

export const BilliardsGame: React.FC<BilliardsGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [local, setLocal] = useState<LocalBilliardsState>(createInitialLocalBilliards);
  const [aimAngle, setAimAngle] = useState<number>(0);
  const [power, setPower] = useState<number>(0.72);
  const [placingCue, setPlacingCue] = useState<boolean>(false);
  const [ghostCue, setGhostCue] = useState<{ x: number; y: number; valid: boolean } | null>(null);
  const [placedSpot, setPlacedSpot] = useState<{ x: number; y: number } | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [localShotCount, setLocalShotCount] = useState<number>(0);
  const [roundNonce, setRoundNonce] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animBallsRef = useRef<BilliardsBallDTO[] | null>(null);
  const rafRef = useRef<number | null>(null);
  const strikeRafRef = useRef<number | null>(null);
  const cueEaseRafRef = useRef<number | null>(null);
  const cueVisualOffsetRef = useRef<number>(getRestCueOffset(0.72));
  const aiTimerRef = useRef<number | null>(null);
  const pointerDownRef = useRef<boolean>(false);
  const lastShotIdPlayedRef = useRef<number>(0);
  const lastLocalOnlineStrikeAtRef = useRef<number>(0);
  const localRecordedRef = useRef<boolean>(false);
  const onlineRecordedKeyRef = useRef<string>('');

  const online = useOnlineRoom({
    gameId: 'billiards',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const onlineState: BilliardsPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'billiards'
      ? online.room.snapshot.state
      : null;

  const stopLoops = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (strikeRafRef.current !== null) {
      cancelAnimationFrame(strikeRafRef.current);
      strikeRafRef.current = null;
    }
    if (cueEaseRafRef.current !== null) {
      cancelAnimationFrame(cueEaseRafRef.current);
      cueEaseRafRef.current = null;
    }
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    animBallsRef.current = null;
    setIsAnimating(false);
  }, []);

  // Reset local match when mode or restartNonce changes
  useEffect(() => {
    stopLoops();
    if (mode === 'online') return;
    localRecordedRef.current = false;
    setLocal(createInitialLocalBilliards());
    setAimAngle(0);
    setPower(0.75);
    setPlacingCue(false);
    setGhostCue(null);
    setLocalShotCount(0);
    setRoundNonce((n) => n + 1);
  }, [mode, restartNonce, stopLoops]);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  useEffect(() => () => stopLoops(), [stopLoops]);

  const activeBalls =
    isAnimating && animBallsRef.current
      ? animBallsRef.current
      : mode === 'online'
      ? onlineState?.balls || createInitialRack()
      : local.balls;

  const activeTurnSeat: 0 | 1 =
    mode === 'online' ? onlineState?.turnSeat ?? 0 : local.turnSeat;
  const mySeat = mode === 'online' ? onlineState?.mySeat ?? 0 : 0;
  const activePhase =
    mode === 'online' ? onlineState?.phase ?? 'waiting' : local.phase;
  const activeGroups =
    mode === 'online' ? onlineState?.groups ?? [null, null] : local.groups;
  const activeBallInHand =
    mode === 'online' ? Boolean(onlineState?.ballInHand) : local.ballInHand;
  const activeBreakShot =
    mode === 'online' ? Boolean(onlineState?.isBreakShot) : local.isBreakShot;
  const activeWinner =
    mode === 'online' ? onlineState?.winnerSeat ?? null : local.winnerSeat;

  const isMyTurn =
    activePhase === 'playing' && !isAnimating && activeTurnSeat === mySeat;

  // Auto-reset placing mode when turn ends or ballInHand disappears
  useEffect(() => {
    if (!activeBallInHand || !isMyTurn) {
      setPlacingCue(false);
      setGhostCue(null);
    }
  }, [activeBallInHand, isMyTurn]);

  // Meta status bar
  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState || onlineState.phase === 'waiting') {
        onMetaChange('Billar 2D Online (2J)');
      } else if (onlineState.phase === 'finished') {
        onMetaChange(
          onlineState.winnerSeat === onlineState.mySeat ? '¡Victoria Online!' : 'Fin de la partida'
        );
      } else {
        onMetaChange(
          onlineState.turnSeat === onlineState.mySeat ? 'Tu turno · Billar 2D' : 'Turno rival · Billar 2D'
        );
      }
    } else if (local.phase === 'finished') {
      onMetaChange(local.winnerSeat === 0 ? '¡Has ganado!' : 'Ganó la IA');
    } else {
      onMetaChange(
        local.turnSeat === 0
          ? `Tu turno (${mode === 'ai-hard' ? 'IA Difícil' : 'IA Fácil'})`
          : 'Turno IA...'
      );
    }
  }, [mode, onlineState, local.phase, local.turnSeat, local.winnerSeat, onMetaChange]);

  // Stats + Xoin recording (Local Vs IA)
  useEffect(() => {
    if (mode === 'online') return;
    if (local.phase === 'finished' && !localRecordedRef.current) {
      localRecordedRef.current = true;
      const won = local.winnerSeat === 0;
      if (won) {
        soundService.win();
        storageService.addXoin(20, 'Victoria en Billar 2D');
      } else {
        soundService.error();
      }
      const next = storageService.updateStats((prev) => ({
        ...prev,
        billiards: {
          won: prev.billiards.won + (won ? 1 : 0),
          drawn: prev.billiards.drawn,
          lost: prev.billiards.lost + (won ? 0 : 1),
        },
      }));
      onStatsChange(next);
    }
  }, [mode, local.phase, local.winnerSeat, onStatsChange]);

  // Stats + Xoin recording (Online)
  useEffect(() => {
    if (mode !== 'online' || !onlineState || !online.room) {
      onlineRecordedKeyRef.current = '';
      return;
    }
    const key = `${online.room.roomCode}-${onlineState.phase}-${onlineState.shotCount}-${onlineState.winnerSeat}`;
    if (onlineState.phase === 'finished' && onlineRecordedKeyRef.current !== key) {
      onlineRecordedKeyRef.current = key;
      const won = onlineState.winnerSeat === onlineState.mySeat;
      if (won) {
        soundService.win();
        storageService.addXoin(20, 'Victoria en Billar Online');
      } else {
        soundService.error();
      }
      const next = storageService.updateStats((prev) => ({
        ...prev,
        billiards: {
          won: prev.billiards.won + (won ? 1 : 0),
          drawn: prev.billiards.drawn,
          lost: prev.billiards.lost + (won ? 0 : 1),
        },
      }));
      onStatsChange(next);
    }
  }, [mode, onlineState, online.room, onStatsChange]);

  // Cue stick 2-phase animation: (1) pull back away from ball, (2) accelerate forward to strike ball
  const runCueStrikeAnimation = useCallback(
    (
      ballsSnapshot: BilliardsBallDTO[],
      shotAngle: number,
      shotPower: number,
      showGuideline: boolean,
      onImpact: () => void
    ) => {
      if (strikeRafRef.current !== null) {
        cancelAnimationFrame(strikeRafRef.current);
        strikeRafRef.current = null;
      }
      if (cueEaseRafRef.current !== null) {
        cancelAnimationFrame(cueEaseRafRef.current);
        cueEaseRafRef.current = null;
      }

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) {
        soundService.tap();
        onImpact();
        return;
      }

      animBallsRef.current = ballsSnapshot;
      setIsAnimating(true);

      const restOffset = getRestCueOffset(shotPower);
      const startOffset = showGuideline ? cueVisualOffsetRef.current : restOffset;
      const peakOffset = restOffset + 22 + shotPower * 26;
      const impactOffset = BILLIARDS_BALL_R;
      const windupMs = 155;
      const strikeMs = 85;
      const totalMs = windupMs + strikeMs;
      const t0 = performance.now();

      const drawStrikeFrame = (now: number) => {
        const elapsed = now - t0;
        let offset = startOffset;

        if (elapsed < windupMs) {
          const p = Math.min(1, elapsed / windupMs);
          const eased = 1 - Math.pow(1 - p, 3);
          offset = startOffset + (peakOffset - startOffset) * eased;
        } else {
          const p = Math.min(1, (elapsed - windupMs) / strikeMs);
          const eased = p * p * p;
          offset = peakOffset + (impactOffset - peakOffset) * eased;
        }

        cueVisualOffsetRef.current = offset;

        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            drawTableAndBalls(ctx, ballsSnapshot, {
              showAim: showGuideline,
              showCueStick: true,
              aimAngle: shotAngle,
              power: shotPower,
              cueOffsetPx: offset,
              placingCue: false,
              ghostCue: null,
              isBreakShot: false,
            });
          }
        }

        if (elapsed >= totalMs) {
          strikeRafRef.current = null;
          cueVisualOffsetRef.current = getRestCueOffset(shotPower);
          soundService.hit();
          soundService.tap();
          onImpact();
          return;
        }

        strikeRafRef.current = requestAnimationFrame(drawStrikeFrame);
      };

      strikeRafRef.current = requestAnimationFrame(drawStrikeFrame);
    },
    []
  );

  // Trigger deterministic animation in Online mode whenever lastShot advances
  useEffect(() => {
    if (mode !== 'online') {
      lastShotIdPlayedRef.current = 0;
      return;
    }
    if (!onlineState?.lastShot) return;
    const shot = onlineState.lastShot;
    if (shot.shotId <= lastShotIdPlayedRef.current) return;
    lastShotIdPlayedRef.current = shot.shotId;

    const startPhysicsLoop = () => {
      const simBalls = cloneBalls(shot.ballsBefore);
      applyShotImpulse(simBalls, shot.angle, shot.power);
      animBallsRef.current = simBalls;
      setIsAnimating(true);

      let frameGuard = 0;
      const tick = () => {
        const ev = stepBilliardsFrame(simBalls, 3);
        if (ev.ballCollisions > 0) soundService.tap();
        if (ev.pocketedNow.length > 0) soundService.step();
        frameGuard++;

        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            drawTableAndBalls(ctx, simBalls, {
              showAim: false,
              showCueStick: false,
              aimAngle: 0,
              power: 0,
              placingCue: false,
              ghostCue: null,
              isBreakShot: false,
            });
          }
        }

        if (!ev.anyMoving || frameGuard >= 900) {
          animBallsRef.current = null;
          rafRef.current = null;
          setIsAnimating(false);
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    const justStruckLocally =
      shot.shooterSeat === onlineState.mySeat &&
      performance.now() - lastLocalOnlineStrikeAtRef.current < 1200;

    if (justStruckLocally) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      startPhysicsLoop();
    } else {
      stopLoops();
      runCueStrikeAnimation(shot.ballsBefore, shot.angle, shot.power, false, startPhysicsLoop);
    }
  }, [mode, onlineState?.lastShot, onlineState?.mySeat, stopLoops, runCueStrikeAnimation]);

  // Run animated shot locally (Vs IA)
  const executeLocalAnimatedShot = useCallback(
    (
      shooterSeat: 0 | 1,
      shotAngle: number,
      shotPower: number,
      cuePos?: { x: number; y: number }
    ) => {
      setLocal((prev) => {
        if (prev.phase !== 'playing') return prev;
        const ballsBefore = cloneBalls(prev.balls);
        if (cuePos) {
          const cue = ballsBefore.find((b) => b.id === 0);
          if (cue) {
            cue.x = cuePos.x;
            cue.y = cuePos.y;
            cue.pocketed = false;
          }
        }

        const simBalls = cloneBalls(ballsBefore);
        applyShotImpulse(simBalls, shotAngle, shotPower);
        animBallsRef.current = simBalls;
        setIsAnimating(true);
        soundService.tap();

        const pocketedIds: number[] = [];
        let firstHitBallId: number | null = null;
        let frameGuard = 0;

        const tick = () => {
          const ev = stepBilliardsFrame(simBalls, 3);
          if (firstHitBallId === null && ev.firstHitBallId !== null) {
            firstHitBallId = ev.firstHitBallId;
          }
          for (const pid of ev.pocketedNow) {
            if (!pocketedIds.includes(pid)) pocketedIds.push(pid);
          }
          if (ev.ballCollisions > 0) soundService.tap();
          if (ev.pocketedNow.length > 0) soundService.step();
          frameGuard++;

          const canvas = canvasRef.current;
          if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
              drawTableAndBalls(ctx, simBalls, {
                showAim: false,
                aimAngle: 0,
                power: 0,
                placingCue: false,
                ghostCue: null,
                isBreakShot: false,
              });
            }
          }

          if (!ev.anyMoving || frameGuard >= 900) {
            for (const b of simBalls) {
              b.vx = 0;
              b.vy = 0;
            }
            const res = resolveEightBallShot({
              shooterSeat,
              groups: prev.groups,
              isBreakShot: prev.isBreakShot,
              ballsBefore,
              simResult: {
                balls: simBalls,
                pocketedIds,
                firstHitBallId,
              },
            });

            animBallsRef.current = null;
            rafRef.current = null;
            setIsAnimating(false);
            setLocalShotCount((c) => c + 1);
            setLocal({
              phase: res.winnerSeat !== null ? 'finished' : 'playing',
              turnSeat: res.nextTurnSeat,
              balls: simBalls,
              groups: res.nextGroups,
              ballInHand: res.nextBallInHand,
              isBreakShot: false,
              winnerSeat: res.winnerSeat,
              winReason: res.winReason,
              statusText:
                res.winnerSeat !== null
                  ? res.winReason || 'Partida terminada'
                  : `${res.nextTurnSeat === 0 ? 'Tu turno' : 'Turno IA'} · ${res.summaryText}`,
            });
            return;
          }
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
        return prev;
      });
    },
    []
  );

  // Trigger AI shot when it is IA's turn
  useEffect(() => {
    if (mode === 'online') return;
    if (local.phase !== 'playing' || local.turnSeat !== 1 || isAnimating) return;

    aiTimerRef.current = window.setTimeout(() => {
      const diff = mode === 'ai-hard' ? 'hard' : 'easy';
      const shot = computeAIBilliardsShot(local.balls, local.groups[1], local.ballInHand, diff);
      const cuePos =
        shot.cueX !== undefined && shot.cueY !== undefined
          ? { x: shot.cueX, y: shot.cueY }
          : undefined;
      const previewBalls = cloneBalls(local.balls);
      if (cuePos) {
        const cue = previewBalls.find((b) => b.id === 0);
        if (cue) {
          cue.x = cuePos.x;
          cue.y = cuePos.y;
          cue.pocketed = false;
        }
      }
      runCueStrikeAnimation(previewBalls, shot.angle, shot.power, false, () => {
        executeLocalAnimatedShot(1, shot.angle, shot.power, cuePos);
      });
    }, 520);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [
    mode,
    local.phase,
    local.turnSeat,
    local.balls,
    local.groups,
    local.ballInHand,
    isAnimating,
    executeLocalAnimatedShot,
    runCueStrikeAnimation,
  ]);

  // Smoothly ease cue pullback whenever power slider changes while aiming
  useEffect(() => {
    if (isAnimating) return;
    const targetOffset = getRestCueOffset(power);

    const drawStaticOrEased = (offset: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = BILLIARDS_TABLE_W * dpr;
      const targetH = BILLIARDS_TABLE_H * dpr;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const ballsToDraw =
        mode === 'online' && placedSpot
          ? activeBalls.map((b) =>
              b.id === 0 ? { ...b, x: placedSpot.x, y: placedSpot.y, pocketed: false } : b
            )
          : activeBalls;

      drawTableAndBalls(ctx, ballsToDraw, {
        showAim: isMyTurn && !placingCue,
        showCueStick: isMyTurn && !placingCue,
        aimAngle,
        power,
        cueOffsetPx: offset,
        placingCue: isMyTurn && placingCue,
        ghostCue,
        isBreakShot: activeBreakShot,
      });
    };

    if (cueEaseRafRef.current !== null) {
      cancelAnimationFrame(cueEaseRafRef.current);
      cueEaseRafRef.current = null;
    }

    if (!isMyTurn || placingCue || Math.abs(cueVisualOffsetRef.current - targetOffset) < 0.4) {
      cueVisualOffsetRef.current = targetOffset;
      drawStaticOrEased(targetOffset);
      return;
    }

    const animatePullback = () => {
      const cur = cueVisualOffsetRef.current;
      const diff = targetOffset - cur;
      if (Math.abs(diff) < 0.5) {
        cueVisualOffsetRef.current = targetOffset;
        cueEaseRafRef.current = null;
        drawStaticOrEased(targetOffset);
        return;
      }
      cueVisualOffsetRef.current = cur + diff * 0.24;
      drawStaticOrEased(cueVisualOffsetRef.current);
      cueEaseRafRef.current = requestAnimationFrame(animatePullback);
    };
    cueEaseRafRef.current = requestAnimationFrame(animatePullback);

    return () => {
      if (cueEaseRafRef.current !== null) {
        cancelAnimationFrame(cueEaseRafRef.current);
        cueEaseRafRef.current = null;
      }
    };
  }, [
    mode,
    isAnimating,
    activeBalls,
    isMyTurn,
    aimAngle,
    power,
    placingCue,
    ghostCue,
    activeBreakShot,
    placedSpot,
  ]);

  const toLogicalCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * BILLIARDS_TABLE_W,
      y: ((clientY - rect.top) / rect.height) * BILLIARDS_TABLE_H,
    };
  };

  const handlePointerInteract = (clientX: number, clientY: number, commitPlace: boolean) => {
    if (!isMyTurn) return;
    const pt = toLogicalCoords(clientX, clientY);
    if (!pt) return;

    if (placingCue) {
      const valid = isCueBallPositionValid(pt.x, pt.y, activeBalls, activeBreakShot);
      setGhostCue({ x: pt.x, y: pt.y, valid });
      if (commitPlace && valid) {
        soundService.step();
        if (mode === 'online') {
          // Place cue locally until shot message sends cueX/cueY
          // Update ghostCue and exit placing mode while keeping custom spot stored in placedSpot
          setPlacedSpot({ x: pt.x, y: pt.y });
          setPlacingCue(false);
          setGhostCue(null);
        } else {
          setLocal((prev) => ({
            ...prev,
            balls: prev.balls.map((b) =>
              b.id === 0 ? { ...b, x: pt.x, y: pt.y, pocketed: false } : b
            ),
          }));
          setPlacingCue(false);
          setGhostCue(null);
        }
      }
      return;
    }

    const cue = activeBalls.find((b) => b.id === 0);
    if (!cue || cue.pocketed) return;
    const cx = mode === 'online' && placedSpot ? placedSpot.x : cue.x;
    const cy = mode === 'online' && placedSpot ? placedSpot.y : cue.y;
    const ang = Math.atan2(pt.y - cy, pt.x - cx);
    setAimAngle(ang);
  };

  useEffect(() => {
    if (!isMyTurn || !activeBallInHand) {
      setPlacedSpot(null);
    }
  }, [isMyTurn, activeBallInHand]);

  // Override visual cue position in online mode when player places cue ball before shooting
  const displayBalls = useMemo(() => {
    if (mode !== 'online' || !placedSpot || isAnimating) return activeBalls;
    return activeBalls.map((b) =>
      b.id === 0 ? { ...b, x: placedSpot.x, y: placedSpot.y, pocketed: false } : b
    );
  }, [mode, placedSpot, isAnimating, activeBalls]);

  const shootNow = useCallback(() => {
    if (!isMyTurn || placingCue) return;
    if (mode === 'online') {
      const snapshot = cloneBalls(displayBalls);
      const shotAngle = aimAngle;
      const shotPower = power;
      const spot = placedSpot ? { ...placedSpot } : null;
      runCueStrikeAnimation(snapshot, shotAngle, shotPower, true, () => {
        lastLocalOnlineStrikeAtRef.current = performance.now();
        online.sendAction({
          type: 'billiards:shoot',
          angle: shotAngle,
          power: shotPower,
          ...(spot ? { cueX: spot.x, cueY: spot.y } : {}),
        });
        setPlacedSpot(null);
      });
    } else {
      const snapshot = cloneBalls(local.balls);
      runCueStrikeAnimation(snapshot, aimAngle, power, true, () => {
        executeLocalAnimatedShot(0, aimAngle, power);
      });
    }
  }, [
    isMyTurn,
    placingCue,
    mode,
    displayBalls,
    online,
    aimAngle,
    power,
    placedSpot,
    local.balls,
    runCueStrikeAnimation,
    executeLocalAnimatedShot,
  ]);

  const turnTimer = useTurnTimer({
    enabled: mode !== 'online' && local.phase === 'playing',
    isTurnActive: local.phase === 'playing' && !isAnimating && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${localShotCount}`,
    strikeKey: 'player',
    durationSec: 90,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (local.phase !== 'playing') return;
      soundService.step();
      setPlacingCue(false);
      setGhostCue(null);
      setLocal((prev) =>
        prev.phase !== 'playing'
          ? prev
          : {
              ...prev,
              turnSeat: 1,
              ballInHand: false,
              statusText: 'Tiempo agotado · Turno de la IA',
            }
      );
    },
    onForfeit: () => {
      setPlacingCue(false);
      setGhostCue(null);
      setLocal((prev) =>
        prev.phase !== 'playing'
          ? prev
          : {
              ...prev,
              phase: 'finished',
              winnerSeat: 1,
              winReason: '2 turnos sin jugar · Victoria para la IA',
              statusText: '2 turnos sin jugar · Ganó la IA',
            }
      );
    },
  });

  if (mode === 'online' && (!online.room || !onlineState || onlineState.phase === 'waiting')) {
    return (
      <OnlineRoomLobby
        gameId="billiards"
        gameName="Billar 2D"
        subtitle="Sala temporal para 2 jugadores · Bola 8 oficial"
        connState={online.connState}
        room={online.room}
        errorMsg={online.errorMsg}
        onCreateRoom={online.createRoom}
        onJoinRoom={online.joinRoom}
        onLeaveRoom={online.leaveRoom}
      />
    );
  }

  const remainingSolids = displayBalls.filter((b) => !b.pocketed && b.id >= 1 && b.id <= 7);
  const remainingStripes = displayBalls.filter((b) => !b.pocketed && b.id >= 9 && b.id <= 15);
  const myGroup = activeGroups[mySeat];
  const oppSeat = mySeat === 0 ? 1 : 0;
  const oppGroup = activeGroups[oppSeat];

  const groupLabel = (g: BilliardsGroup | null) =>
    g === 'solids' ? 'Lisas (1–7)' : g === 'stripes' ? 'Rayadas (9–15)' : 'Mesa abierta';

  const statusText =
    mode === 'online' ? onlineState?.lastEventText || '' : local.statusText;

  return (
    <div className="h-full w-full overflow-hidden px-2.5 sm:px-5 py-1 flex flex-col max-w-5xl mx-auto gap-1.5">
      {mode === 'online' && online.room && (
        <div className="shrink-0">
          <OnlineRoomBar
            gameId="billiards"
            gameName="Billar 2D"
            room={online.room}
            onLeaveRoom={online.leaveRoom}
          />
        </div>
      )}

      {mode !== 'online' && (
        <div className="shrink-0">
          <TurnTimerBar timer={turnTimer} label="Tu turno · Apunta y golpea" compact />
        </div>
      )}

      {/* Match Header: Players + Ball Groups + Status */}
      <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#171717]/95 px-2.5 py-1.5 space-y-1">
        <div className="grid grid-cols-2 gap-1.5">
          <div
            className={`rounded-xl px-2.5 py-1 border flex items-center justify-between gap-2 transition-colors ${
              activePhase === 'playing' && activeTurnSeat === mySeat
                ? 'border-neutral-900 dark:border-white bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60'
            }`}
          >
            <span className="text-[11px] font-bold truncate">
              {mode === 'online' ? `Tú (J${mySeat + 1})` : 'Tú'}
            </span>
            <span className="text-[11px] font-semibold opacity-80 truncate">{groupLabel(myGroup)}</span>
          </div>

          <div
            className={`rounded-xl px-2.5 py-1 border flex items-center justify-between gap-2 transition-colors ${
              activePhase === 'playing' && activeTurnSeat === oppSeat
                ? 'border-neutral-900 dark:border-white bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60'
            }`}
          >
            <span className="text-[11px] font-semibold opacity-80 truncate">{groupLabel(oppGroup)}</span>
            <span className="text-[11px] font-bold truncate">
              {mode === 'online'
                ? `Rival (J${oppSeat + 1})`
                : mode === 'ai-hard'
                ? 'IA Difícil'
                : 'IA Fácil'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-medium text-neutral-700 dark:text-neutral-300 truncate">{statusText}</span>
          <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] text-neutral-500 dark:text-neutral-400 shrink-0">
            <span>Lisas: {remainingSolids.length}</span>
            <span>·</span>
            <span>Rayadas: {remainingStripes.length}</span>
          </div>
        </div>
      </div>

      {/* 2D Pool Table Canvas: fits available space in 2:1 aspect */}
      <div
        className="flex-1 min-h-0 w-full flex items-center justify-center"
        style={{ containerType: 'size' }}
      >
        <div
          className="aspect-[2/1] rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#171717]/95 p-1 sm:p-1.5 shadow-md"
          style={{ width: 'min(100cqw, calc(100cqh * 2))' }}
        >
          <div className="relative w-full h-full rounded-xl overflow-hidden touch-none select-none">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                pointerDownRef.current = true;
                handlePointerInteract(e.clientX, e.clientY, placingCue);
              }}
              onPointerMove={(e) => {
                if (!pointerDownRef.current && !placingCue) return;
                handlePointerInteract(e.clientX, e.clientY, false);
              }}
              onPointerUp={() => {
                pointerDownRef.current = false;
              }}
              onPointerCancel={() => {
                pointerDownRef.current = false;
              }}
              className="w-full h-full block cursor-crosshair"
            />
          </div>
        </div>
      </div>

      {/* Controls Bar: Power + Ball-in-Hand + Shoot / Rematch */}
      <div className="shrink-0">
        {activePhase === 'finished' ? (
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-neutral-950 dark:text-white truncate">
                {activeWinner === mySeat ? '¡Victoria en Billar 2D!' : 'Derrota en Billar 2D'}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {mode === 'online' ? onlineState?.winReason : local.winReason}
                {activeWinner === mySeat ? ' · +20 Xoin' : ''}
              </div>
            </div>

            {mode === 'online' && onlineState ? (
              <button
                type="button"
                disabled={onlineState.myRematchVoted}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'room:rematch' });
                }}
                className="min-h-[40px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50"
              >
                {onlineState.myRematchVoted
                  ? `Esperando rival (${onlineState.rematchVotes}/2)`
                  : `Revancha (${onlineState.rematchVotes}/2)`}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  stopLoops();
                  localRecordedRef.current = false;
                  setLocalShotCount(0);
                  setRoundNonce((n) => n + 1);
                  setLocal(createInitialLocalBilliards());
                }}
                className="min-h-[40px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
              >
                Jugar de nuevo
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#171717]/95 px-3 py-2 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex-1 min-w-[140px] flex items-center gap-2">
                <span className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 shrink-0">
                  Potencia
                </span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(power * 100)}
                  onChange={(e) => setPower(Number(e.target.value) / 100)}
                  disabled={!isMyTurn}
                  aria-label="Potencia de tiro"
                  className="flex-1 accent-neutral-900 dark:accent-white cursor-pointer"
                />
                <span className="font-mono-tabular text-[11px] font-bold text-neutral-950 dark:text-white w-9 text-right shrink-0">
                  {Math.round(power * 100)}%
                </span>
              </div>

              {activeBallInHand && isMyTurn && (
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setPlacingCue((p) => !p);
                    setGhostCue(null);
                  }}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                    placingCue
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  {placingCue ? 'Toca mesa' : 'Bola en mano'}
                </button>
              )}

              <button
                type="button"
                disabled={!isMyTurn || placingCue}
                onClick={shootNow}
                className="min-h-[40px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-40 hover:opacity-90 active:scale-[0.98]"
              >
                {isAnimating ? 'En juego...' : isMyTurn ? 'Golpear' : 'Esperando...'}
              </button>
            </div>

            {placingCue && (
              <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium truncate">
                {activeBreakShot
                  ? 'Toca en la zona izquierda tras la línea blanca para colocar la bola.'
                  : 'Toca cualquier espacio libre del tapete para colocar la bola blanca.'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
