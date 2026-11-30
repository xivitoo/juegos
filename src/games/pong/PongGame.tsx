import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { IconRefresh } from '../../components/Icons';

export type PongMode = 'ai-easy' | 'ai-normal' | 'ai-impossible' | 'local-2p';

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
}

const WIN_SCORE = 7;

export const PongGame: React.FC<PongGameProps> = ({
  mode,
  isDark,
  restartNonce,
  onStatsChange,
  onMetaChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scores, setScores] = useState({ left: 0, right: 0 });
  const [winner, setWinner] = useState<'left' | 'right' | null>(null);
  const [paused, setPaused] = useState(false);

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
    resetMatch();
  }, [mode, restartNonce, resetMatch]);

  useEffect(() => {
    onMetaChange(`${scores.left} : ${scores.right}`);
  }, [scores, onMetaChange]);

  useEffect(() => {
    stateRef.current.paused = paused;
  }, [paused]);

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
          setPaused((p) => !p);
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
  }, []);

  useEffect(() => {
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

      if (!s.paused && !s.finished) {
        const paddleSpeed = 0.85;
        // Left paddle (Player 1: W/S or ArrowUp/ArrowDown in 1P, or touchLeftY)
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

        // Right paddle (Player 2 or AI)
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

        // Ball motion
        s.ballX += s.ballVX * s.speedMult * dt;
        s.ballY += s.ballVY * s.speedMult * dt;

        // Top / bottom bounce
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

        // Left paddle collision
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

        // Right paddle collision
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

        // Scoring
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

        // Update particles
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

      // Draw
      const bg = isDark ? '#141414' : '#ffffff';
      const fg = isDark ? '#fafafa' : '#0a0a0a';
      const muted = isDark ? '#2a2a2a' : '#e5e5e5';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, targetW, targetH);

      // Center dashed line
      ctx.strokeStyle = muted;
      ctx.lineWidth = Math.max(2, targetW * 0.004);
      ctx.setLineDash([targetH * 0.025, targetH * 0.02]);
      ctx.beginPath();
      ctx.moveTo(targetW / 2, 0);
      ctx.lineTo(targetW / 2, targetH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Score watermark-free crisp HUD on top center
      ctx.fillStyle = fg;
      ctx.font = `700 ${Math.round(targetH * 0.11)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(s.leftScore), targetW * 0.4, targetH * 0.06);
      ctx.fillText(String(s.rightScore), targetW * 0.6, targetH * 0.06);

      // Paddles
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

      // Particles
      for (const p of s.particles) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = fg;
        ctx.fillRect(p.x * targetW - 2, p.y * targetH - 2, 4 * dpr, 4 * dpr);
      }
      ctx.globalAlpha = 1;

      // Ball
      const bRadius = ballR * targetW;
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(s.ballX * targetW, s.ballY * targetH, bRadius, 0, Math.PI * 2);
      ctx.fill();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [mode, isDark, onStatsChange]);

  const handleTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    let sawLeft = false;
    let sawRight = false;

    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      const relX = (t.clientX - rect.left) / rect.width;
      const relY = Math.max(0, Math.min(1, (t.clientY - rect.top) / rect.height));
      if (mode !== 'local-2p') {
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

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between py-2 px-3 sm:px-6">
      <div className="shrink-0 flex items-center justify-between py-1.5">
        <span className="text-xs text-neutral-500 dark:text-neutral-400">
          {mode === 'local-2p'
            ? 'Teclado W/S vs ↑/↓ · Táctil en cada mitad'
            : 'W/S o ↑/↓ · Arrastra en pantalla'}
        </span>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="min-h-[38px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-900 dark:text-neutral-100"
        >
          {paused ? 'Reanudar' : 'Pausar'}
        </button>
      </div>

      <div
        ref={containerRef}
        className="flex-1 min-h-0 relative rounded-3xl overflow-hidden border border-neutral-200 dark:border-neutral-800 shadow-sm my-1"
      >
        <canvas
          ref={canvasRef}
          onTouchStart={handleTouch}
          onTouchMove={handleTouch}
          onTouchEnd={handleTouch}
          className="w-full h-full block touch-none grayscale"
        />

        {winner && (
          <div className="absolute inset-0 bg-neutral-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-4 p-6 text-center">
            <div className="text-xl font-bold text-white">
              {mode === 'local-2p'
                ? winner === 'left'
                  ? 'Gana Jugador 1'
                  : 'Gana Jugador 2'
                : winner === 'left'
                ? '¡Victoria!'
                : 'Gana la IA'}
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-neutral-200">
              {scores.left} — {scores.right}
            </div>
            <button
              type="button"
              onClick={resetMatch}
              className="min-h-[46px] px-5 rounded-xl bg-white text-neutral-950 text-xs font-semibold flex items-center gap-2"
            >
              <IconRefresh className="w-4 h-4" />
              Jugar de nuevo
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
