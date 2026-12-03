import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { useContainerSize } from '../../hooks/useContainerSize';
import { IconRefresh, IconUndo } from '../../components/Icons';

// Authentic European single-zero wheel order (clockwise)
const WHEEL_ORDER: number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export type PocketColor = 'green' | 'red' | 'black';

export function getPocketColor(n: number): PocketColor {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

type BetKey = string; // e.g. 'num:17', 'split:14-17', 'color:red', 'color:black', 'parity:even', 'parity:odd', 'half:low', 'half:high', 'dozen:1'..'3', 'col:1'..'3'

type BetBatch = Array<{ key: BetKey; amount: number }>;

interface SectorDef {
  id: 'jeuZero' | 'voisins' | 'orphelins' | 'tiers';
  name: string;
  shortDesc: string;
  numbers: number[];
}

const ROULETTE_SECTORS: SectorDef[] = [
  {
    id: 'jeuZero',
    name: 'Jeu Zéro',
    shortDesc: '7 núms alrededor del 0',
    numbers: [12, 35, 3, 26, 0, 32, 15],
  },
  {
    id: 'voisins',
    name: 'Voisins du Zéro',
    shortDesc: '17 núms del arco del 0',
    numbers: [22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25],
  },
  {
    id: 'orphelins',
    name: 'Orphelins',
    shortDesc: '8 núms laterales',
    numbers: [1, 20, 14, 31, 9, 17, 34, 6],
  },
  {
    id: 'tiers',
    name: 'Tiers du Cylindre',
    shortDesc: '12 núms opuestos al 0',
    numbers: [27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33],
  },
];

const JEU_ZERO_SET = new Set([12, 35, 3, 26, 0, 32, 15]);
const VOISINS_SET = new Set([22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25]);
const ORPHELINS_SET = new Set([1, 20, 14, 31, 9, 17, 34, 6]);

function getWheelSectorLabel(n: number): { label: string; badgeClass: string } {
  if (JEU_ZERO_SET.has(n)) {
    return {
      label: 'Zéro',
      badgeClass: 'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (VOISINS_SET.has(n)) {
    return {
      label: 'Voisins',
      badgeClass: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
    };
  }
  if (ORPHELINS_SET.has(n)) {
    return {
      label: 'Orphel.',
      badgeClass: 'bg-sky-500/20 text-sky-800 dark:text-sky-300',
    };
  }
  return {
    label: 'Tiers',
    badgeClass: 'bg-purple-500/20 text-purple-800 dark:text-purple-300',
  };
}

function makeSplitKey(a: number, b: number): BetKey {
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  return `split:${min}-${max}`;
}

function getSplitNeighbors(n: number): number[] {
  if (n === 0) return [1, 2, 3];
  const res: number[] = [];
  if (n <= 3) res.push(0);
  if (n >= 4) res.push(n - 3);
  if (n <= 33) res.push(n + 3);
  if (n % 3 !== 1) res.push(n - 1);
  if (n % 3 !== 0) res.push(n + 1);
  return res;
}

function getWheelNeighbors(centerNum: number, radius = 2): number[] {
  const idx = WHEEL_ORDER.indexOf(centerNum);
  if (idx < 0) return [centerNum];
  const nums: number[] = [];
  for (let d = -radius; d <= radius; d++) {
    const pos = (idx + d + WHEEL_ORDER.length) % WHEEL_ORDER.length;
    nums.push(WHEEL_ORDER[pos]);
  }
  return nums;
}

const CHIP_VALUES = [5, 10, 25, 50, 100];
const SECTOR = (Math.PI * 2) / 37;

interface RouletteGameProps {
  chips: number;
  onChipsChange: (chips: number) => void;
  isDark: boolean;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

interface SpinPhysics {
  active: boolean;
  startTime: number;
  duration: number;
  wheelStart: number;
  wheelDelta: number;
  winningIdx: number;
  winningNumber: number;
  relStart: number;
  relTotal: number;
  bounceAudio1Done: boolean;
  bounceAudio2Done: boolean;
  committedBets: Record<BetKey, number>;
  committedTotal: number;
  bankAfterBet: number;
}

function evaluateBet(key: BetKey, amount: number, winningNumber: number): number {
  const color = getPocketColor(winningNumber);
  if (key.startsWith('num:')) {
    const target = parseInt(key.slice(4), 10);
    return target === winningNumber ? amount * 36 : 0;
  }
  if (key.startsWith('split:')) {
    const [aStr, bStr] = key.slice(6).split('-');
    const a = parseInt(aStr, 10);
    const b = parseInt(bStr, 10);
    return winningNumber === a || winningNumber === b ? amount * 18 : 0;
  }
  if (winningNumber === 0) return 0;

  switch (key) {
    case 'color:red':
      return color === 'red' ? amount * 2 : 0;
    case 'color:black':
      return color === 'black' ? amount * 2 : 0;
    case 'parity:even':
      return winningNumber % 2 === 0 ? amount * 2 : 0;
    case 'parity:odd':
      return winningNumber % 2 === 1 ? amount * 2 : 0;
    case 'half:low':
      return winningNumber >= 1 && winningNumber <= 18 ? amount * 2 : 0;
    case 'half:high':
      return winningNumber >= 19 && winningNumber <= 36 ? amount * 2 : 0;
    case 'dozen:1':
      return winningNumber >= 1 && winningNumber <= 12 ? amount * 3 : 0;
    case 'dozen:2':
      return winningNumber >= 13 && winningNumber <= 24 ? amount * 3 : 0;
    case 'dozen:3':
      return winningNumber >= 25 && winningNumber <= 36 ? amount * 3 : 0;
    case 'col:1':
      return winningNumber % 3 === 1 ? amount * 3 : 0;
    case 'col:2':
      return winningNumber % 3 === 2 ? amount * 3 : 0;
    case 'col:3':
      return winningNumber % 3 === 0 ? amount * 3 : 0;
    default:
      return 0;
  }
}

export const RouletteGame: React.FC<RouletteGameProps> = ({
  chips,
  onChipsChange,
  isDark,
  restartNonce,
  onStatsChange,
  onMetaChange,
}) => {
  const [selectedChip, setSelectedChip] = useState<number>(10);
  const [bets, setBets] = useState<Record<BetKey, number>>({});
  const [betHistory, setBetHistory] = useState<BetBatch[]>([]);
  const [lastRoundBets, setLastRoundBets] = useState<Record<BetKey, number> | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [mobileView, setMobileView] = useState<'table' | 'sectors' | 'wheel'>('table');
  const [desktopTab, setDesktopTab] = useState<'table' | 'sectors'>('table');
  const [betMode, setBetMode] = useState<'straight' | 'split'>('straight');
  const [splitFirst, setSplitFirst] = useState<number | null>(null);
  const [wheelNeighborsMode, setWheelNeighborsMode] = useState<boolean>(true);
  const [hoveredWheelNum, setHoveredWheelNum] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [lastResult, setLastResult] = useState<{
    number: number;
    color: PocketColor;
    payout: number;
    totalBet: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wheelBoxRef = useRef<HTMLDivElement>(null);
  const wheelBoxSize = useContainerSize(wheelBoxRef);
  const rafRef = useRef<number | null>(null);
  const wheelAngleRef = useRef<number>(0);
  const ballAngleRef = useRef<number>(0);
  const ballRadiusRatioRef = useRef<number>(0.61);
  const ballVisibleRef = useRef<boolean>(true);
  const spinRef = useRef<SpinPhysics | null>(null);
  const isDarkRef = useRef<boolean>(isDark);
  isDarkRef.current = isDark;

  const totalBet = useMemo(
    () => Object.values(bets).reduce((sum, v) => sum + v, 0),
    [bets]
  );

  const activeSplits = useMemo(
    () =>
      Object.entries(bets)
        .filter(([k]) => k.startsWith('split:'))
        .map(([k, amount]) => ({
          key: k,
          pair: k.slice(6),
          amount,
        })),
    [bets]
  );

  const splitNeighborsSet = useMemo(() => {
    if (splitFirst === null) return null;
    return new Set(getSplitNeighbors(splitFirst));
  }, [splitFirst]);

  const highlightedWheelNeighbors = useMemo(() => {
    if (!wheelNeighborsMode || hoveredWheelNum === null) return null;
    return new Set(getWheelNeighbors(hoveredWheelNum, 2));
  }, [wheelNeighborsMode, hoveredWheelNum]);

  const availableChips = spinning ? chips : Math.max(0, chips - totalBet);

  useEffect(() => {
    onMetaChange(`${chips.toLocaleString('es-ES')} fichas`);
  }, [chips, onMetaChange]);

  // Reset pending bets on restartNonce if not spinning
  useEffect(() => {
    if (!spinRef.current?.active) {
      setBets({});
      setBetHistory([]);
      setLastResult(null);
      setSplitFirst(null);
      setMobileView('table');
    }
  }, [restartNonce]);

  const drawWheel = useCallback(
    (
      wheelAngle: number,
      ballAngle: number,
      ballRadiusRatio: number,
      winningHighlightIdx: number | null
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const cssSize = canvas.clientWidth;
      if (cssSize <= 0) return;
      const targetPx = Math.round(cssSize * dpr);
      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const size = cssSize;
      const cx = size / 2;
      const cy = size / 2;
      const R = size * 0.475;
      const dark = isDarkRef.current;

      ctx.clearRect(0, 0, size, size);

      // 1. Outer bowl rim
      const outerGrad = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
      outerGrad.addColorStop(0, dark ? '#181818' : '#262626');
      outerGrad.addColorStop(0.84, dark ? '#0f0f0f' : '#171717');
      outerGrad.addColorStop(0.96, dark ? '#3f3f46' : '#52525b');
      outerGrad.addColorStop(1, dark ? '#27272a' : '#27272a');

      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = outerGrad;
      ctx.fill();

      // Ball track groove
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.885, 0, Math.PI * 2);
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = Math.max(1, R * 0.014);
      ctx.stroke();

      // Deflector ring subtle edge
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.785, 0, Math.PI * 2);
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(1, R * 0.01);
      ctx.stroke();

      // 8 Diamond deflectors on outer bowl
      for (let d = 0; d < 8; d++) {
        const a = (d * Math.PI) / 4;
        const dr = R * 0.805;
        const dx = cx + Math.cos(a) * dr;
        const dy = cy + Math.sin(a) * dr;
        const dw = R * 0.036;
        const dh = R * 0.022;

        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0, -dh);
        ctx.lineTo(dw, 0);
        ctx.lineTo(0, dh);
        ctx.lineTo(-dw, 0);
        ctx.closePath();
        ctx.fillStyle = dark ? '#d4d4d8' : '#e4e4e7';
        ctx.fill();
        ctx.strokeStyle = '#52525b';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      }

      // 2. Rotating Rotor (37 colored pockets)
      const rOuter = R * 0.745;
      const rInner = R * 0.44;
      const rPocketRing = R * 0.54;

      for (let i = 0; i < 37; i++) {
        const num = WHEEL_ORDER[i];
        const color = getPocketColor(num);
        const startA = wheelAngle + (i - 0.5) * SECTOR;
        const endA = wheelAngle + (i + 0.5) * SECTOR;
        const midA = wheelAngle + i * SECTOR;

        let fillCol = '#16a34a';
        let textCol = '#ffffff';
        if (color === 'red') {
          fillCol = '#dc2626';
          textCol = '#ffffff';
        } else if (color === 'black') {
          fillCol = dark ? '#f5f5f5' : '#141414';
          textCol = dark ? '#0a0a0a' : '#ffffff';
        }

        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(startA) * rInner, cy + Math.sin(startA) * rInner);
        ctx.arc(cx, cy, rOuter, startA, endA);
        ctx.arc(cx, cy, rInner, endA, startA, true);
        ctx.closePath();
        ctx.fillStyle = fillCol;
        ctx.fill();

        // Highlight winning sector subtly
        if (winningHighlightIdx === i) {
          ctx.fillStyle = color === 'black' && dark ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.2)';
          ctx.fill();
        }

        // Radial pocket fret divider
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(startA) * rInner, cy + Math.sin(startA) * rInner);
        ctx.lineTo(cx + Math.cos(startA) * rOuter, cy + Math.sin(startA) * rOuter);
        ctx.strokeStyle = dark ? '#52525b' : '#a1a1aa';
        ctx.lineWidth = Math.max(1, R * 0.009);
        ctx.stroke();

        // Pocket number oriented tangentially toward center
        const textR = R * 0.675;
        ctx.save();
        ctx.translate(cx + Math.cos(midA) * textR, cy + Math.sin(midA) * textR);
        ctx.rotate(midA + Math.PI / 2);
        ctx.fillStyle = textCol;
        ctx.font = `700 ${Math.max(8, Math.round(R * 0.068))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(num), 0, 0);
        ctx.restore();
      }

      // Inner pocket separator ring
      ctx.beginPath();
      ctx.arc(cx, cy, rPocketRing, 0, Math.PI * 2);
      ctx.strokeStyle = dark ? 'rgba(113,113,122,0.55)' : 'rgba(212,212,216,0.45)';
      ctx.lineWidth = Math.max(1, R * 0.008);
      ctx.stroke();

      // Rotor outer chrome ring
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.strokeStyle = dark ? '#71717a' : '#d4d4d8';
      ctx.lineWidth = Math.max(1.5, R * 0.015);
      ctx.stroke();

      // 3. Center cone & rotating turret
      const coneGrad = ctx.createRadialGradient(cx - R * 0.08, cy - R * 0.08, R * 0.03, cx, cy, rInner);
      coneGrad.addColorStop(0, dark ? '#52525b' : '#52525b');
      coneGrad.addColorStop(0.55, dark ? '#27272a' : '#262626');
      coneGrad.addColorStop(1, dark ? '#18181b' : '#171717');

      ctx.beginPath();
      ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
      ctx.fillStyle = coneGrad;
      ctx.fill();
      ctx.strokeStyle = dark ? '#71717a' : '#a1a1aa';
      ctx.lineWidth = Math.max(1.5, R * 0.014);
      ctx.stroke();

      // 4-spoke turret spinning with rotor
      for (let s = 0; s < 4; s++) {
        const sa = wheelAngle + (s * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(sa) * (rInner * 0.8), cy + Math.sin(sa) * (rInner * 0.8));
        ctx.strokeStyle = '#d4d4d8';
        ctx.lineWidth = Math.max(2, R * 0.028);
        ctx.lineCap = 'round';
        ctx.stroke();

        // Finial knob
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(sa) * (rInner * 0.8),
          cy + Math.sin(sa) * (rInner * 0.8),
          R * 0.032,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = '#e4e4e7';
        ctx.fill();
      }

      // Center cap
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.085, 0, Math.PI * 2);
      ctx.fillStyle = '#f4f4f5';
      ctx.fill();
      ctx.strokeStyle = '#3f3f46';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 4. Rolling Physics Ball
      if (ballVisibleRef.current) {
        const br = R * ballRadiusRatio;
        const bx = cx + Math.cos(ballAngle) * br;
        const by = cy + Math.sin(ballAngle) * br;
        const ballSize = Math.max(4.5, R * 0.044);

        // Drop shadow (tightens as ball settles into pocket)
        const heightFactor = Math.max(0, (ballRadiusRatio - 0.59) / 0.28);
        ctx.beginPath();
        ctx.arc(bx + 1.5 + heightFactor * 2, by + 2 + heightFactor * 2.5, ballSize * 1.05, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fill();

        // 3D sphere shading
        const bGrad = ctx.createRadialGradient(
          bx - ballSize * 0.35,
          by - ballSize * 0.35,
          ballSize * 0.12,
          bx,
          by,
          ballSize
        );
        bGrad.addColorStop(0, '#ffffff');
        bGrad.addColorStop(0.65, '#e4e4e7');
        bGrad.addColorStop(1, '#71717a');

        ctx.beginPath();
        ctx.arc(bx, by, ballSize, 0, Math.PI * 2);
        ctx.fillStyle = bGrad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      ctx.restore();
    },
    []
  );

  // Continuous ambient animation loop (smoothly coasts when idle, simulates physics when spinning)
  useEffect(() => {
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const sp = spinRef.current;
      if (sp && sp.active) {
        const elapsed = now - sp.startTime;
        const u = Math.min(1, elapsed / sp.duration);

        // Rotor eases gently clockwise
        const wheelEased = 1 - Math.pow(1 - u, 1.75);
        const wAngle = sp.wheelStart + sp.wheelDelta * wheelEased;
        wheelAngleRef.current = wAngle;

        const pocketWorld = wAngle + sp.winningIdx * SECTOR;
        let relAngle = 0;
        let rRatio = 0.605;

        if (u < 0.78) {
          // Counter-clockwise orbit on outer track + spiral drop through deflectors
          const p = u / 0.78;
          const pEased = 1 - Math.pow(1 - p, 2.3);
          relAngle = sp.relStart + sp.relTotal * pEased;

          if (u < 0.48) {
            rRatio = 0.875 + Math.sin(u * 42) * 0.004;
          } else {
            const d = (u - 0.48) / 0.3;
            const dEased = 1 - Math.pow(1 - d, 1.6);
            // Smooth spiral drop from 0.875 -> 0.605 with realistic deflector bump
            const deflectorBump =
              d > 0.12 && d < 0.62
                ? Math.abs(Math.sin(d * Math.PI * 4.5)) * 0.032 * (1 - d)
                : 0;
            rRatio = 0.875 - (0.875 - 0.605) * dEased + deflectorBump;
            relAngle += Math.sin(d * 18) * 0.035 * (1 - d);
          }
        } else if (u < 0.94) {
          // Pocket fret bounce & rattle
          const b = (u - 0.78) / 0.16;
          if (!sp.bounceAudio1Done) {
            sp.bounceAudio1Done = true;
            soundService.step();
          }
          if (b > 0.45 && !sp.bounceAudio2Done) {
            sp.bounceAudio2Done = true;
            soundService.tap();
          }
          rRatio = 0.605 + Math.abs(Math.sin(b * Math.PI * 2.5)) * (1 - b) * 0.052;
          relAngle = Math.sin(b * Math.PI * 3) * (1 - b) * (SECTOR * 0.36);
        } else {
          // Locked inside winning pocket
          rRatio = 0.605;
          relAngle = 0;
        }

        const bAngle = pocketWorld + relAngle;
        ballAngleRef.current = bAngle;
        ballRadiusRatioRef.current = rRatio;

        drawWheel(wAngle, bAngle, rRatio, u >= 0.94 ? sp.winningIdx : null);

        if (u >= 1) {
          sp.active = false;
          spinRef.current = null;
          setSpinning(false);

          const winNum = sp.winningNumber;
          const winColor = getPocketColor(winNum);
          let payout = 0;
          for (const [key, amount] of Object.entries(sp.committedBets)) {
            payout += evaluateBet(key, amount, winNum);
          }

          if (payout > 0) {
            soundService.win();
            onChipsChange(sp.bankAfterBet + payout);
          } else {
            soundService.error();
          }

          setHistory((prev) => [winNum, ...prev].slice(0, 14));
          setLastResult({
            number: winNum,
            color: winColor,
            payout,
            totalBet: sp.committedTotal,
          });
          setLastRoundBets(sp.committedBets);
          setBets({});
          setBetHistory([]);

          const updated = storageService.updateStats((prev) => ({
            ...prev,
            roulette: {
              spins: prev.roulette.spins + 1,
              wins: prev.roulette.wins + (payout > 0 ? 1 : 0),
              biggestWin: Math.max(prev.roulette.biggestWin, payout),
            },
          }));
          onStatsChange(updated);
        }
      } else {
        // Gentle idle wheel rotation (ball rides inside last pocket)
        const delta = dt * 0.14;
        wheelAngleRef.current += delta;
        ballAngleRef.current += delta;
        const highlightIdx =
          lastResult !== null ? WHEEL_ORDER.indexOf(lastResult.number) : null;
        drawWheel(
          wheelAngleRef.current,
          ballAngleRef.current,
          ballRadiusRatioRef.current,
          highlightIdx !== null && highlightIdx >= 0 ? highlightIdx : null
        );
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [drawWheel, lastResult, onChipsChange, onStatsChange]);

  const placeBet = useCallback(
    (key: BetKey) => {
      if (spinning) return;
      if (availableChips < selectedChip) {
        soundService.error();
        return;
      }
      soundService.tap();
      setBets((prev) => ({ ...prev, [key]: (prev[key] || 0) + selectedChip }));
      setBetHistory((prev) => [...prev, [{ key, amount: selectedChip }]]);
    },
    [spinning, availableChips, selectedChip]
  );

  const placeMultiNumberBet = useCallback(
    (numbers: number[]) => {
      if (spinning || numbers.length === 0) return;
      const needed = selectedChip * numbers.length;
      if (availableChips < needed) {
        soundService.error();
        return;
      }
      soundService.tap();
      const batch: BetBatch = numbers.map((n) => ({
        key: `num:${n}`,
        amount: selectedChip,
      }));
      setBets((prev) => {
        const next = { ...prev };
        for (const item of batch) {
          next[item.key] = (next[item.key] || 0) + item.amount;
        }
        return next;
      });
      setBetHistory((prev) => [...prev, batch]);
    },
    [spinning, availableChips, selectedChip]
  );

  const handleNumberTap = useCallback(
    (num: number) => {
      if (spinning) return;
      if (betMode === 'straight') {
        placeBet(`num:${num}`);
        return;
      }
      // Caballo (2-number split) selection mode
      if (splitFirst === null) {
        soundService.tap();
        setSplitFirst(num);
        return;
      }
      if (splitFirst === num) {
        soundService.tap();
        setSplitFirst(null);
        return;
      }
      const neighbors = getSplitNeighbors(splitFirst);
      if (neighbors.includes(num)) {
        placeBet(makeSplitKey(splitFirst, num));
        setSplitFirst(null);
      } else {
        // Re-anchor selection to the tapped number
        soundService.tap();
        setSplitFirst(num);
      }
    },
    [spinning, betMode, splitFirst, placeBet]
  );

  const undoLastBet = useCallback(() => {
    if (spinning || betHistory.length === 0) return;
    soundService.tap();
    const lastBatch = betHistory[betHistory.length - 1];
    setBetHistory((prev) => prev.slice(0, -1));
    setBets((prev) => {
      const next = { ...prev };
      for (const item of lastBatch) {
        const rem = (next[item.key] || 0) - item.amount;
        if (rem <= 0) delete next[item.key];
        else next[item.key] = rem;
      }
      return next;
    });
  }, [spinning, betHistory]);

  const clearBets = useCallback(() => {
    if (spinning || totalBet === 0) return;
    soundService.tap();
    setBets({});
    setBetHistory([]);
    setSplitFirst(null);
  }, [spinning, totalBet]);

  const repeatLastBets = useCallback(() => {
    if (spinning || !lastRoundBets) return;
    const needed = Object.values(lastRoundBets).reduce((a, b) => a + b, 0);
    if (needed <= 0 || needed > chips) {
      soundService.error();
      return;
    }
    soundService.tap();
    setBets({ ...lastRoundBets });
    setBetHistory([
      Object.entries(lastRoundBets).map(([key, amount]) => ({ key, amount })),
    ]);
  }, [spinning, lastRoundBets, chips]);

  const doubleBets = useCallback(() => {
    if (spinning || totalBet === 0) return;
    if (availableChips < totalBet) {
      soundService.error();
      return;
    }
    soundService.tap();
    const batch: BetBatch = Object.entries(bets).map(([key, amount]) => ({
      key,
      amount,
    }));
    setBets((prev) => {
      const next: Record<BetKey, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = v * 2;
      }
      return next;
    });
    setBetHistory((prev) => [...prev, batch]);
  }, [spinning, totalBet, availableChips, bets]);

  const spin = useCallback(() => {
    if (spinning || totalBet <= 0 || totalBet > chips) {
      if (totalBet <= 0 || totalBet > chips) soundService.error();
      return;
    }

    const bankAfterBet = chips - totalBet;
    onChipsChange(bankAfterBet);
    setSpinning(true);
    setSplitFirst(null);
    setMobileView('wheel');
    setLastResult(null);
    soundService.tap();

    const winningIdx = Math.floor(Math.random() * 37);
    const winningNumber = WHEEL_ORDER[winningIdx];

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      let payout = 0;
      for (const [key, amount] of Object.entries(bets)) {
        payout += evaluateBet(key, amount, winningNumber);
      }
      if (payout > 0) {
        soundService.win();
        onChipsChange(bankAfterBet + payout);
      } else {
        soundService.error();
      }
      const targetAngle = wheelAngleRef.current + winningIdx * SECTOR;
      ballAngleRef.current = targetAngle;
      ballRadiusRatioRef.current = 0.605;
      drawWheel(wheelAngleRef.current, targetAngle, 0.605, winningIdx);
      setHistory((prev) => [winningNumber, ...prev].slice(0, 14));
      setLastResult({
        number: winningNumber,
        color: getPocketColor(winningNumber),
        payout,
        totalBet,
      });
      setLastRoundBets({ ...bets });
      setBets({});
      setBetHistory([]);
      setSpinning(false);

      const updated = storageService.updateStats((prev) => ({
        ...prev,
        roulette: {
          spins: prev.roulette.spins + 1,
          wins: prev.roulette.wins + (payout > 0 ? 1 : 0),
          biggestWin: Math.max(prev.roulette.biggestWin, payout),
        },
      }));
      onStatsChange(updated);
      return;
    }

    const wStart = wheelAngleRef.current;
    const wDelta = (2.1 + Math.random() * 0.7) * Math.PI * 2;
    const rawRel = ballAngleRef.current - (wStart + winningIdx * SECTOR);
    const twoPi = Math.PI * 2;
    const relMod = ((rawRel % twoPi) + twoPi) % twoPi;
    const extraTurns = 6 + Math.floor(Math.random() * 2);
    const relTotal = -(extraTurns * twoPi + relMod);

    spinRef.current = {
      active: true,
      startTime: performance.now(),
      duration: 4600,
      wheelStart: wStart,
      wheelDelta: wDelta,
      winningIdx,
      winningNumber,
      relStart: relMod,
      relTotal,
      bounceAudio1Done: false,
      bounceAudio2Done: false,
      committedBets: { ...bets },
      committedTotal: totalBet,
      bankAfterBet,
    };
  }, [spinning, totalBet, chips, onChipsChange, bets, drawWheel, onStatsChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'BUTTON') return;
        e.preventDefault();
        spin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [spin]);

  const getCellColorClass = (n: number) => {
    const c = getPocketColor(n);
    if (c === 'green') return 'bg-green-600 text-white border-green-700 hover:bg-green-500';
    if (c === 'red') return 'bg-red-600 text-white border-red-700 hover:bg-red-500';
    // Black in light mode, WHITE in dark mode
    return 'bg-neutral-950 text-white border-neutral-800 hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:border-neutral-300 dark:hover:bg-neutral-200';
  };

  const getHistoryBadgeClass = (n: number) => {
    const c = getPocketColor(n);
    if (c === 'green') return 'bg-green-600 text-white';
    if (c === 'red') return 'bg-red-600 text-white';
    return 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950';
  };

  const renderBetBadge = (key: BetKey) => {
    const amt = bets[key];
    if (!amt) return null;
    return (
      <span className="absolute -top-1.5 -right-1.5 z-10 min-w-[20px] h-5 px-1 rounded-full bg-amber-400 text-neutral-950 border border-neutral-950 font-mono-tabular text-[10px] font-extrabold flex items-center justify-center shadow-sm pointer-events-none">
        {amt}
      </span>
    );
  };

  // Classic desktop 3 rows x 12 columns ordering: top=3,6..36 | mid=2,5..35 | bot=1,4..34
  const desktopRows = [
    Array.from({ length: 12 }, (_, c) => (c + 1) * 3),
    Array.from({ length: 12 }, (_, c) => c * 3 + 2),
    Array.from({ length: 12 }, (_, c) => c * 3 + 1),
  ];

  const wheelSquarePx =
    wheelBoxSize.width > 0 && wheelBoxSize.height > 0
      ? Math.max(156, Math.min(340, Math.floor(Math.min(wheelBoxSize.width, wheelBoxSize.height - 34))))
      : 240;

  const renderSplitModeBar = (compact = false) => (
    <div className="shrink-0 flex items-center justify-between gap-1.5">
      <div className="inline-flex rounded-lg p-0.5 bg-neutral-200/80 dark:bg-neutral-800/80">
        <button
          type="button"
          disabled={spinning}
          onClick={() => {
            soundService.tap();
            setBetMode('straight');
            setSplitFirst(null);
          }}
          className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
            betMode === 'straight'
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-300'
          }`}
        >
          Pleno (35:1)
        </button>
        <button
          type="button"
          disabled={spinning}
          onClick={() => {
            soundService.tap();
            setBetMode('split');
            setSplitFirst(null);
          }}
          className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
            betMode === 'split'
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-300'
          }`}
        >
          Caballo · 2 núms (17:1)
        </button>
      </div>

      <span className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
        {betMode === 'split'
          ? splitFirst !== null
            ? `Elige adyacente al ${splitFirst}`
            : compact
            ? 'Toca 2 números vecinos'
            : 'Toca un borde o 2 vecinos'
          : compact
          ? 'Toca un número'
          : 'Bordes entre casillas = Caballo'}
      </span>
    </div>
  );

  const renderActiveSplitsBar = () => {
    if (activeSplits.length === 0) return null;
    return (
      <div className="shrink-0 flex items-center gap-1 overflow-x-auto native-scroll py-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 shrink-0">
          Caballos:
        </span>
        {activeSplits.map((sp) => (
          <span
            key={sp.key}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-500/40 text-amber-800 dark:text-amber-300 font-mono-tabular text-[10px] font-bold shrink-0"
          >
            {sp.pair} ({sp.amount})
          </span>
        ))}
      </div>
    );
  };

  const renderSectorsPanel = () => (
    <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 sm:gap-2">
      {/* 4 Classic French Call Sectors */}
      <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {ROULETTE_SECTORS.map((sec) => {
          const cost = sec.numbers.length * selectedChip;
          const canAfford = !spinning && availableChips >= cost;
          return (
            <button
              key={sec.id}
              type="button"
              disabled={!canAfford}
              onClick={() => placeMultiNumberBet(sec.numbers)}
              className="rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] p-2 text-left hover:border-neutral-500 dark:hover:border-neutral-500 disabled:opacity-45 active:scale-[0.98] transition-all"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                  {sec.name}
                </span>
                <span className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 shrink-0">
                  ×{sec.numbers.length} ({cost})
                </span>
              </div>
              <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                {sec.shortDesc}
              </div>
            </button>
          );
        })}
      </div>

      {/* Wheel-order Racetrack Toggle */}
      <div className="shrink-0 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
          Orden real en la ruleta (37 casillas)
        </span>
        <div className="inline-flex rounded-lg p-0.5 bg-neutral-200/80 dark:bg-neutral-800/80">
          <button
            type="button"
            disabled={spinning}
            onClick={() => {
              soundService.tap();
              setWheelNeighborsMode(true);
            }}
            className={`px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-semibold ${
              wheelNeighborsMode
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Vecinos ±2 (×5)
          </button>
          <button
            type="button"
            disabled={spinning}
            onClick={() => {
              soundService.tap();
              setWheelNeighborsMode(false);
            }}
            className={`px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-semibold ${
              !wheelNeighborsMode
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Pleno (×1)
          </button>
        </div>
      </div>

      {/* 37 Pockets in Exact Clockwise Wheel Order */}
      <div className="flex-1 min-h-0 grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-10 gap-1 content-start overflow-y-auto native-scroll pr-0.5">
        {WHEEL_ORDER.map((num) => {
          const secTag = getWheelSectorLabel(num);
          const isHoveredNeighbor = highlightedWheelNeighbors?.has(num) ?? false;
          const isLastWin = lastResult?.number === num && !spinning;
          return (
            <button
              key={`wheel-${num}`}
              type="button"
              disabled={spinning}
              onMouseEnter={() => setHoveredWheelNum(num)}
              onMouseLeave={() => setHoveredWheelNum(null)}
              onClick={() =>
                wheelNeighborsMode
                  ? placeMultiNumberBet(getWheelNeighbors(num, 2))
                  : placeBet(`num:${num}`)
              }
              className={`relative rounded-lg border p-1 flex flex-col items-center justify-center min-h-[38px] sm:min-h-[42px] transition-transform active:scale-[0.95] ${getCellColorClass(
                num
              )} ${
                isLastWin
                  ? 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-[#0f0f0f]'
                  : isHoveredNeighbor
                  ? 'ring-2 ring-amber-300/90'
                  : ''
              }`}
            >
              <span className="font-mono-tabular text-xs font-bold leading-none">{num}</span>
              <span className="text-[8px] font-semibold opacity-80 leading-tight mt-0.5">
                {secTag.label}
              </span>
              {renderBetBadge(`num:${num}`)}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="w-full h-full max-w-5xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2 sm:px-6 gap-1.5 sm:gap-2 overflow-y-auto lg:overflow-hidden native-scroll">
      {/* Top Bank & Result Strip */}
      <div className="shrink-0 flex items-center justify-between gap-2 py-1 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex items-center gap-3">
          <div>
            <div className="text-[10px] sm:text-[11px] leading-tight text-neutral-500 dark:text-neutral-400">
              Fichas
            </div>
            <div className="font-mono-tabular text-base sm:text-xl font-bold text-neutral-950 dark:text-white leading-tight">
              {availableChips.toLocaleString('es-ES')}
            </div>
          </div>
          {totalBet > 0 && (
            <div>
              <div className="text-[10px] sm:text-[11px] leading-tight text-neutral-500 dark:text-neutral-400">
                Apuesta
              </div>
              <div className="font-mono-tabular text-base sm:text-xl font-bold text-neutral-950 dark:text-white leading-tight">
                {totalBet.toLocaleString('es-ES')}
              </div>
            </div>
          )}
        </div>

        {chips < 5 && totalBet === 0 && !spinning ? (
          <button
            type="button"
            onClick={() => {
              soundService.win();
              onChipsChange(chips + 500);
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
          >
            Recargar +500
          </button>
        ) : (
          <div className="flex items-center gap-1 overflow-x-auto native-scroll max-w-[56%] py-0.5">
            {history.length === 0 ? (
              <span className="text-[11px] sm:text-xs text-neutral-400 whitespace-nowrap">
                Sin tiradas previas
              </span>
            ) : (
              history.map((num, i) => (
                <span
                  key={`${num}-${i}`}
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg font-mono-tabular text-[11px] sm:text-xs font-bold flex items-center justify-center shrink-0 ${getHistoryBadgeClass(
                    num
                  )} ${
                    i === 0
                      ? 'ring-2 ring-neutral-900 dark:ring-white ring-offset-1 dark:ring-offset-[#0f0f0f]'
                      : 'opacity-80'
                  }`}
                >
                  {num}
                </span>
              ))
            )}
          </div>
        )}
      </div>

      {/* Mobile View Switcher (Tapete / Sectores / Ruleta) */}
      <div className="lg:hidden shrink-0 grid grid-cols-3 gap-1 p-1 rounded-xl bg-neutral-200/80 dark:bg-neutral-800/80">
        <button
          type="button"
          onClick={() => {
            soundService.tap();
            setMobileView('table');
          }}
          className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
            mobileView === 'table'
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-300'
          }`}
        >
          Tapete{totalBet > 0 ? ` (${totalBet})` : ''}
        </button>
        <button
          type="button"
          onClick={() => {
            soundService.tap();
            setMobileView('sectors');
          }}
          className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
            mobileView === 'sectors'
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-300'
          }`}
        >
          Sectores
        </button>
        <button
          type="button"
          onClick={() => {
            soundService.tap();
            setMobileView('wheel');
          }}
          className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
            mobileView === 'wheel'
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-300'
          }`}
        >
          {spinning ? 'Girando...' : 'Ruleta'}
        </button>
      </div>

      {/* Main Content: Wheel + Betting Table / Sectors */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-stretch justify-between gap-2 lg:gap-5">
        {/* Wheel Column (visible on desktop or when mobileView === 'wheel') */}
        <div
          ref={wheelBoxRef}
          className={`${
            mobileView === 'wheel' ? 'flex-1 min-h-0 flex' : 'hidden lg:flex'
          } lg:w-[320px] xl:w-[340px] lg:shrink-0 flex-col items-center justify-center gap-1.5`}
        >
          <div
            className="relative flex items-center justify-center shrink-0"
            style={{ width: wheelSquarePx, height: wheelSquarePx }}
          >
            <canvas ref={canvasRef} className="w-full h-full block" />
          </div>

          <div className="min-h-[28px] flex flex-wrap items-center justify-center gap-2">
            {spinning ? (
              <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                No va más... bola en juego
              </span>
            ) : lastResult ? (
              <>
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-neutral-950 dark:text-white">
                  <span
                    className={`px-2 py-0.5 rounded-md font-mono-tabular ${getHistoryBadgeClass(
                      lastResult.number
                    )}`}
                  >
                    {lastResult.number}
                  </span>
                  <span className="font-mono-tabular">
                    {lastResult.payout > 0
                      ? `¡+${lastResult.payout.toLocaleString('es-ES')} fichas!`
                      : 'Sin premio'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setMobileView('table');
                  }}
                  className="lg:hidden px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[11px] font-semibold text-neutral-800 dark:text-neutral-200"
                >
                  Ver tapete
                </button>
              </>
            ) : (
              <span className="text-xs text-neutral-400">
                Coloca tus fichas y pulsa Girar
              </span>
            )}
          </div>
        </div>

        {/* Right Side: Desktop Tabs + Mobile/Desktop Views */}
        <div
          className={`${
            mobileView !== 'wheel' ? 'flex-1 min-h-0 flex' : 'hidden lg:flex lg:flex-1 lg:min-h-0'
          } flex-col justify-between lg:justify-center gap-1.5 sm:gap-2`}
        >
          {/* Desktop View Toggle (Tapete vs Sectores) */}
          <div className="hidden lg:flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl p-1 bg-neutral-200/80 dark:bg-neutral-800/80">
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  setDesktopTab('table');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  desktopTab === 'table'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                Tapete clásico
              </button>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  setDesktopTab('sectors');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  desktopTab === 'sectors'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                Sectores de la ruleta
              </button>
            </div>
            {desktopTab === 'table' && renderSplitModeBar(false)}
          </div>

          {/* Mobile Sectors Panel */}
          {mobileView === 'sectors' && (
            <div className="lg:hidden flex-1 min-h-0 flex flex-col">
              {renderSectorsPanel()}
            </div>
          )}

          {/* Mobile Zero-Scroll Felt (< lg) */}
          {mobileView === 'table' && (
            <div className="lg:hidden flex-1 min-h-0 flex flex-col gap-1">
              {renderSplitModeBar(true)}
              {renderActiveSplitsBar()}

              {/* Row 1: 0 + Dozens */}
              <div className="shrink-0 grid grid-cols-4 gap-1">
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => handleNumberTap(0)}
                  className={`relative h-[clamp(28px,4.5dvh,38px)] rounded-lg border font-mono-tabular text-xs font-bold flex items-center justify-center active:scale-[0.97] transition-transform ${getCellColorClass(
                    0
                  )} ${
                    betMode === 'split' && splitFirst === 0
                      ? 'ring-2 ring-amber-400 scale-[1.03]'
                      : betMode === 'split' && splitNeighborsSet?.has(0)
                      ? 'ring-2 ring-dashed ring-amber-400'
                      : lastResult?.number === 0 && !spinning
                      ? 'ring-2 ring-amber-400'
                      : ''
                  }`}
                >
                  0
                  {renderBetBadge('num:0')}
                </button>
                {([
                  { id: 'dozen:1', label: '1ª 1–12' },
                  { id: 'dozen:2', label: '2ª 13–24' },
                  { id: 'dozen:3', label: '3ª 25–36' },
                ] as const).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={spinning}
                    onClick={() => placeBet(d.id)}
                    className="relative h-[clamp(28px,4.5dvh,38px)] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97] transition-transform"
                  >
                    {d.label}
                    {renderBetBadge(d.id)}
                  </button>
                ))}
              </div>

              {/* Row 2: 6 Outside Even-Money Bets */}
              <div className="shrink-0 grid grid-cols-6 gap-1">
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('half:low')}
                  className="relative h-[clamp(28px,4.5dvh,38px)] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[10px] sm:text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97]"
                >
                  1–18
                  {renderBetBadge('half:low')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('parity:even')}
                  className="relative h-[clamp(28px,4.5dvh,38px)] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[10px] sm:text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97]"
                >
                  Par
                  {renderBetBadge('parity:even')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('color:red')}
                  className="relative h-[clamp(28px,4.5dvh,38px)] rounded-lg border border-red-700 bg-red-600 text-white text-[10px] sm:text-[11px] font-bold active:scale-[0.97]"
                >
                  Rojo
                  {renderBetBadge('color:red')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('color:black')}
                  className="relative h-[clamp(28px,4.5dvh,38px)] rounded-lg border border-neutral-800 bg-neutral-950 text-white dark:border-neutral-300 dark:bg-white dark:text-neutral-950 text-[10px] sm:text-[11px] font-bold active:scale-[0.97]"
                >
                  {isDark ? 'Blanco' : 'Negro'}
                  {renderBetBadge('color:black')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('parity:odd')}
                  className="relative h-[clamp(28px,4.5dvh,38px)] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[10px] sm:text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97]"
                >
                  Impar
                  {renderBetBadge('parity:odd')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('half:high')}
                  className="relative h-[clamp(28px,4.5dvh,38px)] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-[10px] sm:text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97]"
                >
                  19–36
                  {renderBetBadge('half:high')}
                </button>
              </div>

              {/* Row 3: Flex 6x6 Grid of Numbers 1..36 */}
              <div className="flex-1 min-h-0 grid grid-cols-6 grid-rows-6 gap-1">
                {Array.from({ length: 36 }, (_, i) => i + 1).map((num) => {
                  const isAnchor = betMode === 'split' && splitFirst === num;
                  const isNeighbor = betMode === 'split' && (splitNeighborsSet?.has(num) ?? false);
                  const isDimmed =
                    betMode === 'split' && splitFirst !== null && !isAnchor && !isNeighbor;
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={spinning}
                      onClick={() => handleNumberTap(num)}
                      className={`relative h-full min-h-0 rounded-lg border font-mono-tabular text-xs sm:text-sm font-bold flex items-center justify-center active:scale-[0.95] transition-all ${getCellColorClass(
                        num
                      )} ${
                        isAnchor
                          ? 'ring-2 ring-amber-400 scale-[1.03] z-10'
                          : isNeighbor
                          ? 'ring-2 ring-amber-300'
                          : isDimmed
                          ? 'opacity-45'
                          : lastResult?.number === num && !spinning
                          ? 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-[#0f0f0f]'
                          : ''
                      }`}
                    >
                      {num}
                      {renderBetBadge(`num:${num}`)}
                    </button>
                  );
                })}
              </div>

              {/* Row 4: 3 Column Bets (2:1) */}
              <div className="shrink-0 grid grid-cols-3 gap-1">
                {(['col:1', 'col:2', 'col:3'] as const).map((colId, idx) => (
                  <button
                    key={colId}
                    type="button"
                    disabled={spinning}
                    onClick={() => placeBet(colId)}
                    className="relative h-[clamp(26px,4dvh,36px)] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] font-mono-tabular text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 flex items-center justify-center active:scale-[0.97]"
                  >
                    Columna {idx + 1} (2:1)
                    {renderBetBadge(colId)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Desktop Sectors Panel */}
          {desktopTab === 'sectors' && (
            <div className="hidden lg:flex flex-1 min-h-0 flex-col">
              {renderSectorsPanel()}
            </div>
          )}

          {/* Desktop Classic Horizontal Roulette Board with Real Split Seams (lg+) */}
          {desktopTab === 'table' && (
            <div className="hidden lg:flex flex-col gap-2">
              <div className="grid grid-cols-6 gap-1.5">
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('half:low')}
                  className="relative min-h-[38px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97] transition-transform"
                >
                  1–18
                  {renderBetBadge('half:low')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('parity:even')}
                  className="relative min-h-[38px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97] transition-transform"
                >
                  Par
                  {renderBetBadge('parity:even')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('color:red')}
                  className="relative min-h-[38px] rounded-xl border border-red-700 bg-red-600 text-white text-xs font-bold active:scale-[0.97] transition-transform"
                >
                  Rojo
                  {renderBetBadge('color:red')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('color:black')}
                  className="relative min-h-[38px] rounded-xl border border-neutral-800 bg-neutral-950 text-white dark:border-neutral-300 dark:bg-white dark:text-neutral-950 text-xs font-bold active:scale-[0.97] transition-transform"
                >
                  {isDark ? 'Blanco' : 'Negro'}
                  {renderBetBadge('color:black')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('parity:odd')}
                  className="relative min-h-[38px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97] transition-transform"
                >
                  Impar
                  {renderBetBadge('parity:odd')}
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => placeBet('half:high')}
                  className="relative min-h-[38px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97] transition-transform"
                >
                  19–36
                  {renderBetBadge('half:high')}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'dozen:1', label: '1ª 1–12' },
                  { id: 'dozen:2', label: '2ª 13–24' },
                  { id: 'dozen:3', label: '3ª 25–36' },
                ] as const).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={spinning}
                    onClick={() => placeBet(d.id)}
                    className="relative min-h-[36px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-900 dark:text-neutral-100 active:scale-[0.97] transition-transform"
                  >
                    {d.label}
                    {renderBetBadge(d.id)}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-[44px_repeat(12,minmax(0,1fr))_40px] gap-1">
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => handleNumberTap(0)}
                  className={`relative row-span-3 rounded-xl border font-mono-tabular text-sm font-bold flex items-center justify-center active:scale-[0.97] transition-transform ${getCellColorClass(
                    0
                  )} ${
                    betMode === 'split' && splitFirst === 0
                      ? 'ring-2 ring-amber-400'
                      : betMode === 'split' && splitNeighborsSet?.has(0)
                      ? 'ring-2 ring-amber-300'
                      : lastResult?.number === 0 && !spinning
                      ? 'ring-2 ring-amber-400'
                      : ''
                  }`}
                >
                  0
                  {renderBetBadge('num:0')}
                </button>

                {desktopRows.map((rowNums, rIdx) => {
                  const colId = `col:${3 - rIdx}` as BetKey;
                  return (
                    <React.Fragment key={rIdx}>
                      {rowNums.map((num, cIdx) => {
                        const isAnchor = betMode === 'split' && splitFirst === num;
                        const isNeighbor = betMode === 'split' && (splitNeighborsSet?.has(num) ?? false);
                        const isDimmed =
                          betMode === 'split' && splitFirst !== null && !isAnchor && !isNeighbor;

                        const leftNeighbor = cIdx === 0 ? 0 : num - 3;
                        const leftSplitKey = makeSplitKey(leftNeighbor, num);
                        const leftSplitAmt = bets[leftSplitKey];

                        const downNeighbor = rIdx < 2 ? num - 1 : null;
                        const downSplitKey = downNeighbor !== null ? makeSplitKey(downNeighbor, num) : null;
                        const downSplitAmt = downSplitKey ? bets[downSplitKey] : undefined;

                        return (
                          <div key={num} className="relative">
                            <button
                              type="button"
                              disabled={spinning}
                              onClick={() => handleNumberTap(num)}
                              className={`relative w-full min-h-[44px] rounded-lg border font-mono-tabular text-xs font-bold flex items-center justify-center active:scale-[0.95] transition-all ${getCellColorClass(
                                num
                              )} ${
                                isAnchor
                                  ? 'ring-2 ring-amber-400 z-10'
                                  : isNeighbor
                                  ? 'ring-2 ring-amber-300'
                                  : isDimmed
                                  ? 'opacity-50'
                                  : lastResult?.number === num && !spinning
                                  ? 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-[#0f0f0f]'
                                  : ''
                              }`}
                            >
                              {num}
                              {renderBetBadge(`num:${num}`)}
                            </button>

                            {/* Left seam hotspot (split with 0 or num-3) */}
                            <button
                              type="button"
                              disabled={spinning}
                              title={`Caballo ${Math.min(leftNeighbor, num)}-${Math.max(leftNeighbor, num)} (17:1)`}
                              aria-label={`Caballo ${Math.min(leftNeighbor, num)}-${Math.max(leftNeighbor, num)}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                placeBet(leftSplitKey);
                              }}
                              className="group absolute -left-2 top-2 bottom-2 w-3.5 z-20 flex items-center justify-center cursor-pointer"
                            >
                              {leftSplitAmt ? (
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-neutral-950 border border-neutral-950 font-mono-tabular text-[9px] font-extrabold flex items-center justify-center shadow">
                                  {leftSplitAmt}
                                </span>
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-amber-400/0 group-hover:bg-amber-400/90 transition-colors" />
                              )}
                            </button>

                            {/* Bottom seam hotspot (split with num-1) */}
                            {downSplitKey && downNeighbor !== null && (
                              <button
                                type="button"
                                disabled={spinning}
                                title={`Caballo ${downNeighbor}-${num} (17:1)`}
                                aria-label={`Caballo ${downNeighbor}-${num}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  placeBet(downSplitKey);
                                }}
                                className="group absolute left-2 right-2 -bottom-2 h-3.5 z-20 flex items-center justify-center cursor-pointer"
                              >
                                {downSplitAmt ? (
                                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-neutral-950 border border-neutral-950 font-mono-tabular text-[9px] font-extrabold flex items-center justify-center shadow">
                                    {downSplitAmt}
                                  </span>
                                ) : (
                                  <span className="w-2 h-2 rounded-full bg-amber-400/0 group-hover:bg-amber-400/90 transition-colors" />
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        disabled={spinning}
                        onClick={() => placeBet(colId)}
                        className="relative min-h-[44px] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] font-mono-tabular text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 flex items-center justify-center active:scale-[0.96]"
                      >
                        2:1
                        {renderBetBadge(colId)}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              {renderActiveSplitsBar()}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Controls: Chip Selector + Bet Actions + Spin */}
      <div className="shrink-0 space-y-1.5 pb-0.5">
        <div className="flex items-center gap-1.5">
          {CHIP_VALUES.map((val) => {
            const active = selectedChip === val;
            return (
              <button
                key={val}
                type="button"
                disabled={spinning}
                onClick={() => {
                  soundService.tap();
                  setSelectedChip(val);
                }}
                className={`h-[clamp(34px,5dvh,42px)] flex-1 rounded-xl border font-mono-tabular text-xs font-bold transition-all active:scale-[0.96] ${
                  active
                    ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white shadow-sm'
                    : 'bg-white dark:bg-[#171717] border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100'
                }`}
              >
                {val}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={spinning || betHistory.length === 0}
            onClick={undoLastBet}
            aria-label="Deshacer última ficha"
            className="h-[clamp(40px,5.8dvh,46px)] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center justify-center disabled:opacity-35"
          >
            <IconUndo className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={spinning || totalBet === 0}
            onClick={clearBets}
            className="h-[clamp(40px,5.8dvh,46px)] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200 disabled:opacity-35"
          >
            Limpiar
          </button>

          {totalBet === 0 && lastRoundBets ? (
            <button
              type="button"
              disabled={spinning}
              onClick={repeatLastBets}
              className="h-[clamp(40px,5.8dvh,46px)] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5"
            >
              <IconRefresh className="w-3.5 h-3.5" />
              Repetir
            </button>
          ) : (
            <button
              type="button"
              disabled={spinning || totalBet === 0 || availableChips < totalBet}
              onClick={doubleBets}
              className="h-[clamp(40px,5.8dvh,46px)] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] font-mono-tabular text-xs font-bold text-neutral-800 dark:text-neutral-200 disabled:opacity-35"
            >
              ×2
            </button>
          )}

          <button
            type="button"
            disabled={spinning || totalBet === 0}
            onClick={spin}
            className="flex-1 h-[clamp(40px,5.8dvh,46px)] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-bold tracking-wide disabled:opacity-40 active:scale-[0.98] transition-transform"
          >
            {spinning ? 'Girando...' : `Girar (${totalBet})`}
          </button>
        </div>
      </div>
    </div>
  );
};
