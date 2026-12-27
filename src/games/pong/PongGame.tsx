import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { IconRefresh } from '../../components/Icons';

export type PongMode = 'ai-easy' | 'ai-normal' | 'ai-impossible' | 'local-2p' | 'online';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface PongGameProps {
  mode: PongMode;
  isDark: boolean;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const WIN_SCORE = 7;

export const PongGame: React.FC<PongGameProps> = ({
  mode,
  isDark,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scores, setScores] = useState({ left: 0, right: 0 });
  const [winner, setWinner] = useState<'left' | 'right' | null>(null);
  const [paused, setPaused] = useState(false);
  const onlineRecordedMatchRef = useRef<string>('');
  const lastSentYRef = useRef<number>(0.5);
  const lastSentAtRef = useRef<number>(0);

  const online = useOnlineRoom({
    gameId: 'pong',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const onlineState =
    mode === 'online' &&
    online.room &&
    online.room.snapshot.gameId === 'pong'
      ? online.room.snapshot.state
      : null;

  const stateRef = useRef({
    leftY: 0.5,
    rightY: 0.5,
    ballX: 0.5,
    ballY: 0.5,
    ballVX: 0.42,
    ballVY: 0.24,
    speedMult: 1,
    leftScore: 0,
    rightScore: 0,
    particles: [] as Particle[],
    keys: new Set<string>(),
    touchLeftY: null as number | null,
    touchRightY: null as number | null,
    finished: false,
    paused: false,
  });

  const resetMatch = useCallback(() => {
    const dir = Math.random() > 0.5 ? 1 : -1;
    const angle = (Math.random() - 0.5) * 0.6;
    stateRef.current = {
      leftY: 0.5,
      rightY: 0.5,
      ballX: 0.5,
      ballY: 0.5,
      ballVX: dir * 0.44 * Math.cos(angle),
      ballVY: 0.44 * Math.sin(angle),
      speedMult: 1,
      leftScore: 0,
      rightScore: 0,
      particles: [],
      keys: new Set<string>(),
      touchLeftY: null,
      touchRightY: null,
      finished: false,
      paused: false,
    };
    setScores({ left: 0, right: 0 });
    setWinner(null);
    setPaused(false);
  }, []);

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  useEffect(() => {
    if (mode !== 'online') {
      resetMatch();
    }
  }, [mode, restartNonce, resetMatch]);

  useEffect(() => {
    if (mode === 'online' && onlineState) {
      onMetaChange(`${onlineState.leftScore} : ${onlineState.rightScore}`);
    } else {
      onMetaChange(`${scores.left} : ${scores.right}`);
    }
  }, [mode, onlineState, scores, onMetaChange]);

  useEffect(() => {
    stateRef.current.paused = paused;
  }, [paused]);

  // Sync authoritative server state into Pong render ref
  useEffect(() => {
    if (mode !== 'online' || !onlineState || !online.room) return;
    const s = stateRef.current;
    const mySeat = online.room.mySeat;

    if (mySeat !== 0 || s.touchLeftY === null) {
      s.leftY = onlineState.leftY;
    }
    if (mySeat !== 1 || s.touchRightY === null) {
      s.rightY = onlineState.rightY;
    }
    s.ballX = onlineState.ballX;
    s.ballY = onlineState.ballY;
    s.ballVX = onlineState.ballVX;
    s.ballVY = onlineState.ballVY;
    s.speedMult = onlineState.speedMult;
    s.leftScore = onlineState.leftScore;
    s.rightScore = onlineState.rightScore;
    s.paused = onlineState.paused;
    s.finished = onlineState.phase === 'finished';

    if (onlineState.sfx === 'hit') {
      soundService.hit();
      for (let i = 0; i < 6; i++) {
        s.particles.push({
          x: onlineState.ballX,
          y: onlineState.ballY,
          vx: (Math.random() - 0.5) * 0.4,
          vy: (Math.random() - 0.5) * 0.4,
          life: 1,
        });
      }
    } else if (onlineState.sfx === 'wall') {
      soundService.tap();
    } else if (onlineState.sfx === 'score_left') {
      if (mySeat === 0) soundService.win();
      else soundService.error();
    } else if (onlineState.sfx === 'score_right') {
      if (mySeat === 1) soundService.win();
      else soundService.error();
    } else if (onlineState.sfx === 'win' && onlineState.winner) {
      const iWon =
        (onlineState.winner === 'left' && mySeat === 0) ||
        (onlineState.winner === 'right' && mySeat === 1);
      if (iWon) soundService.win();
      else soundService.error();

      const matchKey = `${online.room.roomCode}-${onlineState.leftScore}-${onlineState.rightScore}`;
      if (onlineRecordedMatchRef.current !== matchKey) {
        onlineRecordedMatchRef.current = matchKey;
        if (iWon) {
          storageService.addXoin(20, 'Victoria Pong Online');
        }
        const updated = storageService.updateStats((prev) => ({
          ...prev,
          pong: {
            ...prev.pong,
            matchesLocal: prev.pong.matchesLocal + 1,
          },
        }));
        onStatsChange(updated);
      }
    }
    if (onlineState.phase === 'playing') {
      onlineRecordedMatchRef.current = '';
    }
  }, [mode, onlineState, online.room, onStatsChange]);

  const sendOnlineAction = online.sendAction;

  const sendPaddleY = useCallback(
    (y: number, force = false) => {
      const now = performance.now();
      if (!force && Math.abs(y - lastSentYRef.current) < 0.005 && now - lastSentAtRef.current < 30) {
        return;
      }
      if (!force && now - lastSentAtRef.current < 24) return;
      lastSentYRef.current = y;
      lastSentAtRef.current = now;
      sendOnlineAction({ type: 'pong:paddle', y });
    },
    [sendOnlineAction]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S'].includes(e.key)) {
        e.preventDefault();
        stateRef.current.keys.add(e.key.toLowerCase());
      }
      if (e.key === ' ') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'BUTTON' && tag !== 'INPUT') {
          e.preventDefault();
          if (mode === 'online') {
            sendOnlineAction({ type: 'pong:pause' });
          } else {
            setPaused((p) => !p);
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      stateRef.current.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [mode, sendOnlineAction]);

  const myOnlineSeat = online.room?.mySeat ?? 0;
  const isOnlinePlaying =
    mode === 'online' &&
    online.room !== null &&
    online.room.playerCount === 2 &&
    onlineState !== null &&
    onlineState.phase !== 'waiting';

  useEffect(() => {
    if (mode === 'online' && !isOnlinePlaying) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let rafId = 0;
    let lastTime = performance.now();

    const paddleH = 0.2;
    const paddleW = 0.018;
    const paddleMargin = 0.035;
    const ballR = 0.014;

    const spawnParticles = (x: number, y: number) => {
      for (let i = 0; i < 6; i++) {
        stateRef.current.particles.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 0.4,
          vy: (Math.random() - 0.5) * 0.4,
          life: 1,
        });
      }
    };

    const resetBall = (serveToRight: boolean) => {
      const s = stateRef.current;
      s.ballX = 0.5;
      s.ballY = 0.5;
      s.speedMult = 1;
      const angle = (Math.random() - 0.5) * 0.7;
      const dir = serveToRight ? 1 : -1;
      s.ballVX = dir * 0.44 * Math.cos(angle);
      s.ballVY = 0.44 * Math.sin(angle);
    };

    const loop = (now: number) => {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;

      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(300, Math.floor(rect.width * dpr));
      const targetH = Math.max(200, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = stateRef.current;
      const aspect = targetW / targetH;

      if (mode === 'online') {
        if (!s.paused && !s.finished) {
          const paddleSpeed = 0.9;
          if (myOnlineSeat === 0) {
            if (s.touchLeftY !== null) {
              s.leftY += (s.touchLeftY - s.leftY) * Math.min(1, dt * 22);
              sendPaddleY(s.leftY);
            } else if (s.keys.has('w') || s.keys.has('arrowup')) {
              s.leftY = Math.max(paddleH / 2, s.leftY - paddleSpeed * dt);
              sendPaddleY(s.leftY);
            } else if (s.keys.has('s') || s.keys.has('arrowdown')) {
              s.leftY = Math.min(1 - paddleH / 2, s.leftY + paddleSpeed * dt);
              sendPaddleY(s.leftY);
            }
          } else {
            if (s.touchRightY !== null) {
              s.rightY += (s.touchRightY - s.rightY) * Math.min(1, dt * 22);
              sendPaddleY(s.rightY);
            } else if (s.keys.has('w') || s.keys.has('arrowup')) {
              s.rightY = Math.max(paddleH / 2, s.rightY - paddleSpeed * dt);
              sendPaddleY(s.rightY);
            } else if (s.keys.has('s') || s.keys.has('arrowdown')) {
              s.rightY = Math.min(1 - paddleH / 2, s.rightY + paddleSpeed * dt);
              sendPaddleY(s.rightY);
            }
          }

          // Smooth dead-reckoning between server ticks
          s.ballX = Math.max(0.01, Math.min(0.99, s.ballX + s.ballVX * s.speedMult * dt));
          s.ballY = Math.max(0.02, Math.min(0.98, s.ballY + s.ballVY * s.speedMult * dt));
        }
        s.particles = s.particles
          .map((p) => ({
            x: p.x + p.vx * dt,
            y: p.y + p.vy * dt,
            vx: p.vx,
            vy: p.vy,
            life: p.life - dt * 2.5,
          }))
          .filter((p) => p.life > 0);
      } else if (!s.paused && !s.finished) {
        const paddleSpeed = 0.85;
        if (s.touchLeftY !== null) {
          s.leftY += (s.touchLeftY - s.leftY) * Math.min(1, dt * 18);
        } else {
          if (s.keys.has('w') || (mode !== 'local-2p' && s.keys.has('arrowup'))) {
            s.leftY -= paddleSpeed * dt;
          }
          if (s.keys.has('s') || (mode !== 'local-2p' && s.keys.has('arrowdown'))) {
            s.leftY += paddleSpeed * dt;
          }
        }
        s.leftY = Math.max(paddleH / 2, Math.min(1 - paddleH / 2, s.leftY));

        if (mode === 'local-2p') {
          if (s.touchRightY !== null) {
            s.rightY += (s.touchRightY - s.rightY) * Math.min(1, dt * 18);
          } else {
            if (s.keys.has('arrowup')) s.rightY -= paddleSpeed * dt;
            if (s.keys.has('arrowdown')) s.rightY += paddleSpeed * dt;
          }
        } else {
          const aiMaxSpeed =
            mode === 'ai-easy' ? 0.38 : mode === 'ai-normal' ? 0.65 : 1.15;
          const targetY =
            s.ballVX > 0
              ? s.ballY
              : 0.5 + (s.ballY - 0.5) * 0.25;
          const diff = targetY - s.rightY;
          const step = Math.sign(diff) * Math.min(Math.abs(diff), aiMaxSpeed * dt);
          s.rightY += step;
        }
        s.rightY = Math.max(paddleH / 2, Math.min(1 - paddleH / 2, s.rightY));

        s.ballX += s.ballVX * s.speedMult * dt;
        s.ballY += s.ballVY * s.speedMult * dt;

        const rY = ballR * aspect;
        if (s.ballY - rY < 0) {
          s.ballY = rY;
          s.ballVY = Math.abs(s.ballVY);
          soundService.tap();
        } else if (s.ballY + rY > 1) {
          s.ballY = 1 - rY;
          s.ballVY = -Math.abs(s.ballVY);
          soundService.tap();
        }

        const leftEdge = paddleMargin + paddleW;
        if (
          s.ballVX < 0 &&
          s.ballX - ballR <= leftEdge &&
          s.ballX >= paddleMargin - 0.01 &&
          Math.abs(s.ballY - s.leftY) <= paddleH / 2 + rY
        ) {
          const hitOffset = Math.max(-1, Math.min(1, (s.ballY - s.leftY) / (paddleH / 2)));
          const bounceAngle = hitOffset * (Math.PI / 3.2);
          const mag = Math.hypot(s.ballVX, s.ballVY);
          s.ballVX = Math.abs(mag * Math.cos(bounceAngle));
          s.ballVY = mag * Math.sin(bounceAngle);
          s.speedMult = Math.min(2.1, s.speedMult + 0.045);
          s.ballX = leftEdge + ballR;
          spawnParticles(s.ballX, s.ballY);
          soundService.hit();
        }

        const rightEdge = 1 - paddleMargin - paddleW;
        if (
          s.ballVX > 0 &&
          s.ballX + ballR >= rightEdge &&
          s.ballX <= 1 - paddleMargin + 0.01 &&
          Math.abs(s.ballY - s.rightY) <= paddleH / 2 + rY
        ) {
          const hitOffset = Math.max(-1, Math.min(1, (s.ballY - s.rightY) / (paddleH / 2)));
          const bounceAngle = hitOffset * (Math.PI / 3.2);
          const mag = Math.hypot(s.ballVX, s.ballVY);
          s.ballVX = -Math.abs(mag * Math.cos(bounceAngle));
          s.ballVY = mag * Math.sin(bounceAngle);
          s.speedMult = Math.min(2.1, s.speedMult + 0.045);
          s.ballX = rightEdge - ballR;
          spawnParticles(s.ballX, s.ballY);
          soundService.hit();
        }

        if (s.ballX < -0.02) {
          s.rightScore += 1;
          setScores({ left: s.leftScore, right: s.rightScore });
          soundService.error();
          if (s.rightScore >= WIN_SCORE) {
            s.finished = true;
            setWinner('right');
            const updated = storageService.updateStats((prev) => ({
              ...prev,
              pong: {
                winsAI: prev.pong.winsAI,
                lossesAI: mode === 'local-2p' ? prev.pong.lossesAI : prev.pong.lossesAI + 1,
                matchesLocal: mode === 'local-2p' ? prev.pong.matchesLocal + 1 : prev.pong.matchesLocal,
              },
            }));
            onStatsChange(updated);
          } else {
            resetBall(true);
          }
        } else if (s.ballX > 1.02) {
          s.leftScore += 1;
          setScores({ left: s.leftScore, right: s.rightScore });
          soundService.win();
          if (s.leftScore >= WIN_SCORE) {
            s.finished = true;
            setWinner('left');
            if (mode !== 'local-2p') {
              storageService.addXoin(20, 'Victoria en Pong');
            }
            const updated = storageService.updateStats((prev) => ({
              ...prev,
              pong: {
                winsAI: mode === 'local-2p' ? prev.pong.winsAI : prev.pong.winsAI + 1,
                lossesAI: prev.pong.lossesAI,
                matchesLocal: mode === 'local-2p' ? prev.pong.matchesLocal + 1 : prev.pong.matchesLocal,
              },
            }));
            onStatsChange(updated);
          } else {
            resetBall(false);
          }
        }

        s.particles = s.particles
          .map((p) => ({
            x: p.x + p.vx * dt,
            y: p.y + p.vy * dt,
            vx: p.vx,
            vy: p.vy,
            life: p.life - dt * 2.5,
          }))
          .filter((p) => p.life > 0);
      }

      const bg = isDark ? '#141414' : '#ffffff';
      const fg = isDark ? '#fafafa' : '#0a0a0a';
      const muted = isDark ? '#2a2a2a' : '#e5e5e5';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, targetW, targetH);

      ctx.strokeStyle = muted;
      ctx.lineWidth = Math.max(2, targetW * 0.004);
      ctx.setLineDash([targetH * 0.025, targetH * 0.02]);
      ctx.beginPath();
      ctx.moveTo(targetW / 2, 0);
      ctx.lineTo(targetW / 2, targetH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = fg;
      ctx.font = `700 ${Math.round(targetH * 0.11)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(s.leftScore), targetW * 0.4, targetH * 0.06);
      ctx.fillText(String(s.rightScore), targetW * 0.6, targetH * 0.06);

      const pW = paddleW * targetW;
      const pH = paddleH * targetH;
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.roundRect(
        paddleMargin * targetW,
        s.leftY * targetH - pH / 2,
        pW,
        pH,
        pW / 2
      );
      ctx.roundRect(
        (1 - paddleMargin - paddleW) * targetW,
        s.rightY * targetH - pH / 2,
        pW,
        pH,
        pW / 2
      );
      ctx.fill();

      for (const p of s.particles) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = fg;
        ctx.fillRect(p.x * targetW - 2, p.y * targetH - 2, 4 * dpr, 4 * dpr);
      }
      ctx.globalAlpha = 1;

      const bRadius = ballR * targetW;
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(s.ballX * targetW, s.ballY * targetH, bRadius, 0, Math.PI * 2);
      ctx.fill();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [mode, isDark, onStatsChange, isOnlinePlaying, myOnlineSeat, sendPaddleY]);

  const handleTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    let sawLeft = false;
    let sawRight = false;

    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      const relX = (t.clientX - rect.left) / rect.width;
      const relY = Math.max(0.1, Math.min(0.9, (t.clientY - rect.top) / rect.height));
      if (mode === 'online') {
        if (myOnlineSeat === 0) {
          stateRef.current.touchLeftY = relY;
          sawLeft = true;
        } else {
          stateRef.current.touchRightY = relY;
          sawRight = true;
        }
        sendPaddleY(relY, e.type === 'touchstart');
      } else if (mode !== 'local-2p') {
        stateRef.current.touchLeftY = relY;
        sawLeft = true;
      } else {
        if (relX < 0.5) {
          stateRef.current.touchLeftY = relY;
          sawLeft = true;
        } else {
          stateRef.current.touchRightY = relY;
          sawRight = true;
        }
      }
    }
    if (!sawLeft && e.type === 'touchend') stateRef.current.touchLeftY = null;
    if (!sawRight && e.type === 'touchend') stateRef.current.touchRightY = null;
  };

  if (mode === 'online' && !isOnlinePlaying) {
    return (
      <OnlineRoomLobby
        gameId="pong"
        gameName="Ping Pong 2D"
        subtitle="Duelo en tiempo real 1 vs 1 · Sin registro"
        connState={online.connState}
        room={online.room}
        errorMsg={online.errorMsg}
        onCreateRoom={online.createRoom}
        onJoinRoom={online.joinRoom}
        onLeaveRoom={online.leaveRoom}
      />
    );
  }

  const activeWinner = mode === 'online' ? onlineState?.winner ?? null : winner;
  const activePaused = mode === 'online' ? onlineState?.paused ?? false : paused;

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-3 sm:px-6 gap-1.5">
      {mode === 'online' && online.room && (
        <OnlineRoomBar
          gameId="pong"
          gameName="Ping Pong 2D"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />
      )}

      <div className="shrink-0 flex items-center justify-between py-1">
        <span className="text-xs text-[var(--md-on-surface-variant)]">
          {mode === 'online'
            ? myOnlineSeat === 0
              ? 'Tú: Pala Izquierda · W/S, ↑/↓ o arrastra'
              : 'Tú: Pala Derecha · W/S, ↑/↓ o arrastra'
            : mode === 'local-2p'
            ? 'Teclado W/S vs ↑/↓ · Táctil en cada mitad'
            : 'W/S o ↑/↓ · Arrastra en pantalla'}
        </span>
        <button
          type="button"
          onClick={() => {
            soundService.tap();
            if (mode === 'online') {
              online.sendAction({ type: 'pong:pause' });
            } else {
              setPaused((p) => !p);
            }
          }}
          className="min-h-[38px] px-3 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-xs font-semibold text-[var(--md-on-surface)]"
        >
          {activePaused ? 'Reanudar' : 'Pausar'}
        </button>
      </div>

      <div
        ref={containerRef}
        className="flex-1 min-h-0 relative rounded-3xl overflow-hidden border border-[var(--md-outline-variant)]/45 shadow-sm my-0.5"
      >
        <canvas
          ref={canvasRef}
          onTouchStart={handleTouch}
          onTouchMove={handleTouch}
          onTouchEnd={handleTouch}
          className="w-full h-full block touch-none grayscale"
        />

        {activeWinner && (
          <div className="absolute inset-0 bg-[var(--md-tertiary)]/75 backdrop-blur-sm flex flex-col items-center justify-center gap-4 p-6 text-center">
            <div className="text-xl font-bold text-white">
              {mode === 'online'
                ? (activeWinner === 'left' && myOnlineSeat === 0) ||
                  (activeWinner === 'right' && myOnlineSeat === 1)
                  ? '¡Victoria!'
                  : 'Gana tu rival'
                : mode === 'local-2p'
                ? activeWinner === 'left'
                  ? 'Gana Jugador 1'
                  : 'Gana Jugador 2'
                : activeWinner === 'left'
                ? '¡Victoria!'
                : 'Gana la IA'}
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[var(--md-on-surface)]">
              {mode === 'online' && onlineState
                ? `${onlineState.leftScore} — ${onlineState.rightScore}`
                : `${scores.left} — ${scores.right}`}
            </div>
            <button
              type="button"
              disabled={mode === 'online' && Boolean(onlineState?.myRematchVoted)}
              onClick={() => {
                soundService.tap();
                if (mode === 'online') {
                  online.sendAction({ type: 'room:rematch' });
                } else {
                  resetMatch();
                }
              }}
              className="min-h-[46px] px-5 rounded-full bg-[#80d5d4] text-[#003737] text-xs font-semibold hover:opacity-92 flex items-center gap-2 disabled:opacity-60"
            >
              <IconRefresh className="w-4 h-4" />
              {mode === 'online' && onlineState
                ? onlineState.myRematchVoted
                  ? `Esperando rival (${onlineState.rematchVotes}/2)`
                  : `Jugar de nuevo (${onlineState.rematchVotes}/2)`
                : 'Jugar de nuevo'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
