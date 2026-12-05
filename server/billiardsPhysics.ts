import type { BilliardsBallDTO, BilliardsGroup } from './extraTypes.ts';

export const BILLIARDS_TABLE_W = 900;
export const BILLIARDS_TABLE_H = 450;
export const BILLIARDS_RAIL = 32;
export const BILLIARDS_BALL_R = 11;
export const BILLIARDS_POCKET_R = 21;
export const BILLIARDS_SIDE_POCKET_R = 19;

export const BILLIARDS_POCKETS: { id: number; x: number; y: number; r: number }[] = [
  { id: 0, x: BILLIARDS_RAIL + 3, y: BILLIARDS_RAIL + 3, r: BILLIARDS_POCKET_R },
  { id: 1, x: BILLIARDS_TABLE_W / 2, y: BILLIARDS_RAIL - 3, r: BILLIARDS_SIDE_POCKET_R },
  { id: 2, x: BILLIARDS_TABLE_W - BILLIARDS_RAIL - 3, y: BILLIARDS_RAIL + 3, r: BILLIARDS_POCKET_R },
  { id: 3, x: BILLIARDS_RAIL + 3, y: BILLIARDS_TABLE_H - BILLIARDS_RAIL - 3, r: BILLIARDS_POCKET_R },
  { id: 4, x: BILLIARDS_TABLE_W / 2, y: BILLIARDS_TABLE_H - BILLIARDS_RAIL + 3, r: BILLIARDS_SIDE_POCKET_R },
  { id: 5, x: BILLIARDS_TABLE_W - BILLIARDS_RAIL - 3, y: BILLIARDS_TABLE_H - BILLIARDS_RAIL - 3, r: BILLIARDS_POCKET_R },
];

export const BALL_COLORS: Record<number, { hex: string; stripe: boolean }> = {
  0: { hex: '#f8fafc', stripe: false },
  1: { hex: '#eab308', stripe: false },
  2: { hex: '#2563eb', stripe: false },
  3: { hex: '#dc2626', stripe: false },
  4: { hex: '#7e22ce', stripe: false },
  5: { hex: '#ea580c', stripe: false },
  6: { hex: '#16a34a', stripe: false },
  7: { hex: '#881337', stripe: false },
  8: { hex: '#171717', stripe: false },
  9: { hex: '#eab308', stripe: true },
  10: { hex: '#2563eb', stripe: true },
  11: { hex: '#dc2626', stripe: true },
  12: { hex: '#7e22ce', stripe: true },
  13: { hex: '#ea580c', stripe: true },
  14: { hex: '#16a34a', stripe: true },
  15: { hex: '#881337', stripe: true },
};

export function cloneBalls(balls: BilliardsBallDTO[]): BilliardsBallDTO[] {
  return balls.map((b) => ({ ...b }));
}

export function createInitialRack(): BilliardsBallDTO[] {
  const balls: BilliardsBallDTO[] = [];
  balls.push({
    id: 0,
    x: 245,
    y: BILLIARDS_TABLE_H / 2,
    vx: 0,
    vy: 0,
    pocketed: false,
  });

  // Standard 8-ball triangle: 8 in center (row 2, col 1), corners have 1 solid & 1 stripe
  const solids = [1, 2, 3, 4, 5, 6, 7];
  const stripes = [9, 10, 11, 12, 13, 14, 15];
  // Deterministic slightly varied shuffle-free or clean layout
  const rackIds: number[] = [
    solids[0], // apex (1)
    stripes[0], solids[1],
    solids[2], 8, stripes[1],
    stripes[2], solids[3], stripes[3], solids[4],
    solids[5], stripes[4], solids[6], stripes[5], stripes[6], // opposite corners: 6 (solid) and 15 (stripe)
  ];

  const startX = 635;
  const startY = BILLIARDS_TABLE_H / 2;
  const dx = BILLIARDS_BALL_R * 2 * 0.875;
  const dy = BILLIARDS_BALL_R * 2.04;

  let idx = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const id = rackIds[idx++];
      const x = startX + row * dx;
      const y = startY + (col - row / 2) * dy;
      balls.push({
        id,
        x,
        y,
        vx: 0,
        vy: 0,
        pocketed: false,
      });
    }
  }
  return balls;
}

export function isCueBallPositionValid(
  x: number,
  y: number,
  balls: BilliardsBallDTO[],
  isBreakShot = false
): boolean {
  const minX = BILLIARDS_RAIL + BILLIARDS_BALL_R + 2;
  const maxX = isBreakShot
    ? 275
    : BILLIARDS_TABLE_W - BILLIARDS_RAIL - BILLIARDS_BALL_R - 2;
  const minY = BILLIARDS_RAIL + BILLIARDS_BALL_R + 2;
  const maxY = BILLIARDS_TABLE_H - BILLIARDS_RAIL - BILLIARDS_BALL_R - 2;
  if (x < minX || x > maxX || y < minY || y > maxY) return false;

  for (const p of BILLIARDS_POCKETS) {
    const dx = x - p.x;
    const dy = y - p.y;
    if (dx * dx + dy * dy <= (p.r + 3) * (p.r + 3)) return false;
  }

  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const dx = x - b.x;
    const dy = y - b.y;
    if (dx * dx + dy * dy < (BILLIARDS_BALL_R * 2 + 1.5) ** 2) {
      return false;
    }
  }
  return true;
}

export function findSafeCueBallSpot(balls: BilliardsBallDTO[]): { x: number; y: number } {
  const candidates: [number, number][] = [
    [245, BILLIARDS_TABLE_H / 2],
    [200, BILLIARDS_TABLE_H / 2],
    [245, BILLIARDS_TABLE_H / 2 - 60],
    [245, BILLIARDS_TABLE_H / 2 + 60],
    [320, BILLIARDS_TABLE_H / 2],
  ];
  for (const [cx, cy] of candidates) {
    if (isCueBallPositionValid(cx, cy, balls, false)) return { x: cx, y: cy };
  }
  for (let x = 140; x <= 740; x += 28) {
    for (let y = 80; y <= 370; y += 28) {
      if (isCueBallPositionValid(x, y, balls, false)) return { x, y };
    }
  }
  return { x: 245, y: BILLIARDS_TABLE_H / 2 };
}

export interface StepFrameEvents {
  anyMoving: boolean;
  pocketedNow: number[];
  firstHitBallId: number | null;
  ballCollisions: number;
  wallCollisions: number;
}

export function stepBilliardsFrame(
  balls: BilliardsBallDTO[],
  substeps = 3
): StepFrameEvents {
  let anyMoving = false;
  const pocketedNow: number[] = [];
  let firstHitBallId: number | null = null;
  let ballCollisions = 0;
  let wallCollisions = 0;

  const dtFactor = 1 / substeps;
  const frictionPerSub = Math.pow(0.985, dtFactor);
  const minX = BILLIARDS_RAIL + BILLIARDS_BALL_R;
  const maxX = BILLIARDS_TABLE_W - BILLIARDS_RAIL - BILLIARDS_BALL_R;
  const minY = BILLIARDS_RAIL + BILLIARDS_BALL_R;
  const maxY = BILLIARDS_TABLE_H - BILLIARDS_RAIL - BILLIARDS_BALL_R;
  const dia = BILLIARDS_BALL_R * 2;
  const diaSq = dia * dia;

  for (let step = 0; step < substeps; step++) {
    // 1. Move + pocket check
    for (const b of balls) {
      if (b.pocketed) continue;
      b.x += b.vx * dtFactor;
      b.y += b.vy * dtFactor;

      let dropped = false;
      for (const p of BILLIARDS_POCKETS) {
        const dx = b.x - p.x;
        const dy = b.y - p.y;
        if (dx * dx + dy * dy <= p.r * p.r) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          pocketedNow.push(b.id);
          dropped = true;
          break;
        }
      }
      if (dropped) continue;

      // Wall bounce (skip near side/corner pocket mouths so balls can drop cleanly)
      const nearSideMouth = Math.abs(b.x - BILLIARDS_TABLE_W / 2) < 22;
      const nearTopCorner = b.y < BILLIARDS_RAIL + 24;
      const nearBotCorner = b.y > BILLIARDS_TABLE_H - BILLIARDS_RAIL - 24;
      const nearLeftCorner = b.x < BILLIARDS_RAIL + 24;
      const nearRightCorner = b.x > BILLIARDS_TABLE_W - BILLIARDS_RAIL - 24;

      if (b.x < minX && !(nearTopCorner || nearBotCorner)) {
        b.x = minX;
        b.vx = Math.abs(b.vx) * 0.82;
        wallCollisions++;
      } else if (b.x > maxX && !(nearTopCorner || nearBotCorner)) {
        b.x = maxX;
        b.vx = -Math.abs(b.vx) * 0.82;
        wallCollisions++;
      }

      if (b.y < minY && !(nearLeftCorner || nearRightCorner || nearSideMouth)) {
        b.y = minY;
        b.vy = Math.abs(b.vy) * 0.82;
        wallCollisions++;
      } else if (b.y > maxY && !(nearLeftCorner || nearRightCorner || nearSideMouth)) {
        b.y = maxY;
        b.vy = -Math.abs(b.vy) * 0.82;
        wallCollisions++;
      }

      // Clamp hard outer boundary in case a ball grazes pocket jaw
      if (b.x < BILLIARDS_RAIL - 4) {
        b.x = BILLIARDS_RAIL - 4;
        b.vx = Math.abs(b.vx) * 0.7;
      } else if (b.x > BILLIARDS_TABLE_W - BILLIARDS_RAIL + 4) {
        b.x = BILLIARDS_TABLE_W - BILLIARDS_RAIL + 4;
        b.vx = -Math.abs(b.vx) * 0.7;
      }
      if (b.y < BILLIARDS_RAIL - 4) {
        b.y = BILLIARDS_RAIL - 4;
        b.vy = Math.abs(b.vy) * 0.7;
      } else if (b.y > BILLIARDS_TABLE_H - BILLIARDS_RAIL + 4) {
        b.y = BILLIARDS_TABLE_H - BILLIARDS_RAIL + 4;
        b.vy = -Math.abs(b.vy) * 0.7;
      }
    }

    // 2. Ball-to-ball elastic collisions
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.pocketed) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        if (distSq > 0 && distSq < diaSq) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;

          // Separate overlap
          const overlap = dia - dist;
          a.x -= nx * (overlap * 0.505);
          a.y -= ny * (overlap * 0.505);
          b.x += nx * (overlap * 0.505);
          b.y += ny * (overlap * 0.505);

          // Relative velocity along normal
          const dvx = a.vx - b.vx;
          const dvy = a.vy - b.vy;
          const relVel = dvx * nx + dvy * ny;
          if (relVel > 0) {
            const impulse = relVel * 0.94;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
            ballCollisions++;

            if (firstHitBallId === null) {
              if (a.id === 0) firstHitBallId = b.id;
              else if (b.id === 0) firstHitBallId = a.id;
            }
          }
        }
      }
    }

    // 3. Apply friction
    for (const b of balls) {
      if (b.pocketed) continue;
      b.vx *= frictionPerSub;
      b.vy *= frictionPerSub;
    }
  }

  for (const b of balls) {
    if (b.pocketed) continue;
    const speedSq = b.vx * b.vx + b.vy * b.vy;
    if (speedSq < 0.008) {
      b.vx = 0;
      b.vy = 0;
    } else {
      anyMoving = true;
    }
  }

  return { anyMoving, pocketedNow, firstHitBallId, ballCollisions, wallCollisions };
}

export function applyShotImpulse(
  balls: BilliardsBallDTO[],
  angle: number,
  power: number // 0.08 .. 1.0
): void {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) return;
  const clampedPower = Math.max(0.08, Math.min(1, power));
  const speed = 4 + clampedPower * 22; // up to 26 px/frame (at 60Hz)
  cue.vx = Math.cos(angle) * speed;
  cue.vy = Math.sin(angle) * speed;
}

export interface BilliardsSimResult {
  balls: BilliardsBallDTO[];
  pocketedIds: number[];
  firstHitBallId: number | null;
}

export function simulateBilliardsShot(
  ballsBefore: BilliardsBallDTO[],
  angle: number,
  power: number
): BilliardsSimResult {
  const balls = cloneBalls(ballsBefore);
  applyShotImpulse(balls, angle, power);

  const pocketedIds: number[] = [];
  let firstHitBallId: number | null = null;

  for (let frame = 0; frame < 900; frame++) {
    const ev = stepBilliardsFrame(balls, 3);
    if (firstHitBallId === null && ev.firstHitBallId !== null) {
      firstHitBallId = ev.firstHitBallId;
    }
    for (const pid of ev.pocketedNow) {
      if (!pocketedIds.includes(pid)) pocketedIds.push(pid);
    }
    if (!ev.anyMoving) break;
  }

  // Stop any residual creep after 900 frames
  for (const b of balls) {
    b.vx = 0;
    b.vy = 0;
  }

  return { balls, pocketedIds, firstHitBallId };
}

export function ballGroupOf(id: number): BilliardsGroup | 'cue' | 'eight' {
  if (id === 0) return 'cue';
  if (id === 8) return 'eight';
  return id >= 1 && id <= 7 ? 'solids' : 'stripes';
}

export function countRemainingGroup(balls: BilliardsBallDTO[], group: BilliardsGroup): number {
  return balls.filter((b) => !b.pocketed && ballGroupOf(b.id) === group).length;
}

export interface EightBallResolution {
  nextTurnSeat: 0 | 1;
  nextGroups: [BilliardsGroup | null, BilliardsGroup | null];
  nextBallInHand: boolean;
  winnerSeat: 0 | 1 | null;
  winReason: string | null;
  foulReason: string | null;
  summaryText: string;
}

export function resolveEightBallShot(params: {
  shooterSeat: 0 | 1;
  groups: [BilliardsGroup | null, BilliardsGroup | null];
  isBreakShot: boolean;
  ballsBefore: BilliardsBallDTO[];
  simResult: BilliardsSimResult;
}): EightBallResolution {
  const { shooterSeat, groups, isBreakShot, ballsBefore, simResult } = params;
  const oppSeat: 0 | 1 = shooterSeat === 0 ? 1 : 0;
  const { balls, pocketedIds, firstHitBallId } = simResult;

  const scratched = pocketedIds.includes(0);
  const pocketedEight = pocketedIds.includes(8);
  const myGroup = groups[shooterSeat];
  const oppGroup = groups[oppSeat];

  let nextGroups: [BilliardsGroup | null, BilliardsGroup | null] = [...groups];

  // Respawn cue ball cleanly if pocketed
  if (scratched) {
    const cue = balls.find((b) => b.id === 0);
    if (cue) {
      const safe = findSafeCueBallSpot(balls);
      cue.pocketed = false;
      cue.x = safe.x;
      cue.y = safe.y;
      cue.vx = 0;
      cue.vy = 0;
    }
  }

  // Remaining count BEFORE shot (to know whether shooting 8-ball was legal)
  const myRemainingBefore = myGroup ? countRemainingGroup(ballsBefore, myGroup) : 7;

  // Check 8-ball pocket outcomes
  if (pocketedEight) {
    if (isBreakShot && !scratched) {
      // On break, pocketing 8 legally wins in casual bar rules — or let's make it win! Wait: classic casual 8-ball: win on break unless scratch
      return {
        nextTurnSeat: shooterSeat,
        nextGroups,
        nextBallInHand: false,
        winnerSeat: shooterSeat,
        winReason: '¡Bola 8 directa en la apertura!',
        foulReason: null,
        summaryText: '¡Bola 8 embocada limpiamente en la apertura!',
      };
    }
    if (scratched) {
      return {
        nextTurnSeat: oppSeat,
        nextGroups,
        nextBallInHand: true,
        winnerSeat: oppSeat,
        winReason: 'Falta al embocar la bola 8 (blanca en tronera)',
        foulReason: 'Blanca en tronera con la bola 8',
        summaryText: 'Falta fatal: cayó la blanca junto a la bola 8.',
      };
    }
    if (!myGroup || myRemainingBefore > 0) {
      return {
        nextTurnSeat: oppSeat,
        nextGroups,
        nextBallInHand: false,
        winnerSeat: oppSeat,
        winReason: 'Bola 8 embocada antes de limpiar su grupo',
        foulReason: 'Bola 8 prematura',
        summaryText: 'Se embocó la bola 8 antes de terminar sus bolas.',
      };
    }
    return {
      nextTurnSeat: shooterSeat,
      nextGroups,
      nextBallInHand: false,
      winnerSeat: shooterSeat,
      winReason: '¡Bola 8 embocada limpiamente!',
      foulReason: null,
      summaryText: '¡Partida ganada con la bola 8!',
    };
  }

  // Evaluate standard fouls
  let foulReason: string | null = null;
  if (scratched) {
    foulReason = 'Blanca en tronera';
  } else if (firstHitBallId === null) {
    foulReason = 'No tocó ninguna bola';
  } else if (!isBreakShot && myGroup !== null) {
    const firstGroup = ballGroupOf(firstHitBallId);
    if (myRemainingBefore > 0 && firstGroup !== myGroup) {
      foulReason = 'Primer toque a una bola contraria';
    } else if (myRemainingBefore === 0 && firstGroup !== 'eight') {
      foulReason = 'Debía tocar la bola 8 primero';
    }
  } else if (!isBreakShot && myGroup === null && firstHitBallId === 8) {
    foulReason = 'Tocó la bola 8 con la mesa abierta';
  }

  const pocketedSolids = pocketedIds.filter((id) => id >= 1 && id <= 7);
  const pocketedStripes = pocketedIds.filter((id) => id >= 9 && id <= 15);

  // Assign groups on open table if non-break and no foul
  if (!isBreakShot && !foulReason && nextGroups[0] === null && nextGroups[1] === null) {
    if (pocketedSolids.length > 0 && pocketedStripes.length === 0) {
      nextGroups = shooterSeat === 0 ? ['solids', 'stripes'] : ['stripes', 'solids'];
    } else if (pocketedStripes.length > 0 && pocketedSolids.length === 0) {
      nextGroups = shooterSeat === 0 ? ['stripes', 'solids'] : ['solids', 'stripes'];
    } else if (pocketedSolids.length > 0) {
      nextGroups = shooterSeat === 0 ? ['solids', 'stripes'] : ['stripes', 'solids'];
    }
  }

  if (foulReason) {
    return {
      nextTurnSeat: oppSeat,
      nextGroups,
      nextBallInHand: true,
      winnerSeat: null,
      winReason: null,
      foulReason,
      summaryText: `Falta (${foulReason}) · Bola en mano`,
    };
  }

  const assignedShooterGroup = nextGroups[shooterSeat];
  const scoredOwn =
    assignedShooterGroup === null
      ? pocketedSolids.length + pocketedStripes.length > 0
      : assignedShooterGroup === 'solids'
      ? pocketedSolids.length > 0
      : pocketedStripes.length > 0;

  const groupJustAssigned = groups[shooterSeat] === null && assignedShooterGroup !== null;
  const labelAssigned = assignedShooterGroup === 'solids' ? 'Lisas (1–7)' : 'Rayadas (9–15)';

  if (scoredOwn) {
    return {
      nextTurnSeat: shooterSeat,
      nextGroups,
      nextBallInHand: false,
      winnerSeat: null,
      winReason: null,
      foulReason: null,
      summaryText: groupJustAssigned
        ? `¡Bola embocada! Asigna ${labelAssigned} y sigue tirando.`
        : '¡Buena tronera! Conserva el turno.',
    };
  }

  return {
    nextTurnSeat: oppSeat,
    nextGroups,
    nextBallInHand: false,
    winnerSeat: null,
    winReason: null,
    foulReason: null,
    summaryText:
      pocketedIds.length > 0
        ? `Entró bola contraria (${oppGroup === 'solids' ? 'Lisa' : 'Rayada'}). Cambio de turno.`
        : 'Sin bolas embocadas. Cambio de turno.',
  };
}

function segmentBlocked(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  balls: BilliardsBallDTO[],
  ignoreIds: number[]
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return false;
  for (const b of balls) {
    if (b.pocketed || ignoreIds.includes(b.id)) continue;
    const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / lenSq));
    const px = x1 + t * dx;
    const py = y1 + t * dy;
    const dSq = (b.x - px) ** 2 + (b.y - py) ** 2;
    if (dSq < (BILLIARDS_BALL_R * 2 - 1) ** 2) return true;
  }
  return false;
}

export function computeAIBilliardsShot(
  balls: BilliardsBallDTO[],
  aiGroup: BilliardsGroup | null,
  ballInHand: boolean,
  difficulty: 'easy' | 'hard'
): { angle: number; power: number; cueX?: number; cueY?: number } {
  const working = cloneBalls(balls);
  let cue = working.find((b) => b.id === 0)!;

  let chosenCuePos: { x: number; y: number } | undefined;
  if (ballInHand) {
    chosenCuePos = findSafeCueBallSpot(working);
    cue.x = chosenCuePos.x;
    cue.y = chosenCuePos.y;
    cue.pocketed = false;
  }

  const remainingGroup = aiGroup ? countRemainingGroup(working, aiGroup) : 7;
  const targets = working.filter((b) => {
    if (b.pocketed || b.id === 0) return false;
    if (aiGroup === null) return b.id !== 8;
    if (remainingGroup === 0) return b.id === 8;
    return ballGroupOf(b.id) === aiGroup;
  });

  let bestScore = -Infinity;
  let bestAngle = 0;
  let bestPower = 0.65;
  let bestCueSpot = chosenCuePos;

  // Evaluate direct pot candidates
  for (const target of targets) {
    for (const pocket of BILLIARDS_POCKETS) {
      const toPocketX = pocket.x - target.x;
      const toPocketY = pocket.y - target.y;
      const distTP = Math.hypot(toPocketX, toPocketY);
      if (distTP < 1) continue;
      const ux = toPocketX / distTP;
      const uy = toPocketY / distTP;

      // Ghost ball spot behind target
      const gx = target.x - ux * (BILLIARDS_BALL_R * 2);
      const gy = target.y - uy * (BILLIARDS_BALL_R * 2);

      // If AI has ballInHand, place cue ball at clean straight shot behind ghost ball!
      if (ballInHand) {
        const idealCueX = gx - ux * 110;
        const idealCueY = gy - uy * 110;
        if (
          isCueBallPositionValid(idealCueX, idealCueY, working, false) &&
          !segmentBlocked(target.x, target.y, pocket.x, pocket.y, working, [0, target.id]) &&
          !segmentBlocked(idealCueX, idealCueY, gx, gy, working, [0, target.id])
        ) {
          const score = 2000 - distTP;
          if (score > bestScore) {
            bestScore = score;
            bestCueSpot = { x: idealCueX, y: idealCueY };
            bestAngle = Math.atan2(gy - idealCueY, gx - idealCueX);
            bestPower = Math.min(0.85, Math.max(0.42, 0.35 + distTP / 900));
          }
        }
      }

      const cueX = bestCueSpot ? bestCueSpot.x : cue.x;
      const cueY = bestCueSpot ? bestCueSpot.y : cue.y;
      const toGhostX = gx - cueX;
      const toGhostY = gy - cueY;
      const distCG = Math.hypot(toGhostX, toGhostY);
      if (distCG < 1) continue;

      const cux = toGhostX / distCG;
      const cuy = toGhostY / distCG;
      const cutDot = cux * ux + cuy * uy; // 1 = dead straight, <= 0 = impossible cut
      if (cutDot <= 0.25) continue;

      const blockedCue = segmentBlocked(cueX, cueY, gx, gy, working, [0, target.id]);
      const blockedTarget = segmentBlocked(target.x, target.y, pocket.x, pocket.y, working, [0, target.id]);

      let score = cutDot * 350 - distCG * 0.25 - distTP * 0.25;
      if (blockedCue) score -= 500;
      if (blockedTarget) score -= 400;

      if (score > bestScore) {
        bestScore = score;
        bestAngle = Math.atan2(toGhostY, toGhostX);
        bestPower = Math.min(0.92, Math.max(0.45, 0.35 + (distCG + distTP) / 1100 / Math.max(0.5, cutDot)));
      }
    }
  }

  // Fallback: hit closest valid target if all pockets blocked
  if (bestScore < -100 && targets.length > 0) {
    const cx = bestCueSpot ? bestCueSpot.x : cue.x;
    const cy = bestCueSpot ? bestCueSpot.y : cue.y;
    const t = targets[0];
    bestAngle = Math.atan2(t.y - cy, t.x - cx);
    bestPower = 0.6;
  }

  const jitter = difficulty === 'easy' ? (Math.random() - 0.5) * 0.14 : (Math.random() - 0.5) * 0.02;
  return {
    angle: bestAngle + jitter,
    power: bestPower,
    ...(bestCueSpot ? { cueX: bestCueSpot.x, cueY: bestCueSpot.y } : {}),
  };
}
