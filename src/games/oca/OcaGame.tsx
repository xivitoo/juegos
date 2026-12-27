import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type OcaMode = 'ai-2p' | 'ai-4p' | 'local-2p' | 'local-4p';

interface OcaGameProps {
  mode: OcaMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

type SpecialKind =
  | 'start'
  | 'oca'
  | 'puente'
  | 'posada'
  | 'dados'
  | 'pozo'
  | 'laberinto'
  | 'carcel'
  | 'muerte'
  | 'meta'
  | 'normal';

interface PlayerToken {
  id: number;
  name: string;
  isAI: boolean;
  pos: number; // 1..63
  skipTurns: number;
  colorClass: string;
  ringClass: string;
  dotHex: string;
}

const OCA_SQUARES = [5, 9, 14, 18, 23, 27, 32, 36, 41, 45, 50, 54, 59];

function getSquareKind(n: number): { kind: SpecialKind; label: string; short: string } {
  if (n === 1) return { kind: 'start', label: 'Salida', short: 'SAL' };
  if (n === 63) return { kind: 'meta', label: 'Jardín de la Oca', short: 'META' };
  if (OCA_SQUARES.includes(n)) return { kind: 'oca', label: 'Oca', short: 'OCA' };
  if (n === 6 || n === 12) return { kind: 'puente', label: 'Puente', short: 'PTE' };
  if (n === 19) return { kind: 'posada', label: 'Posada (1t)', short: 'POS' };
  if (n === 26 || n === 53) return { kind: 'dados', label: 'Dados', short: 'DAD' };
  if (n === 31) return { kind: 'pozo', label: 'Pozo (2t)', short: 'POZ' };
  if (n === 42) return { kind: 'laberinto', label: 'Laberinto → 30', short: 'LAB' };
  if (n === 52) return { kind: 'carcel', label: 'Cárcel (2t)', short: 'CAR' };
  if (n === 58) return { kind: 'muerte', label: 'Calavera → 1', short: 'CAL' };
  return { kind: 'normal', label: `Casilla ${n}`, short: '' };
}

// Build 9x7 spiral coordinates so all 63 squares fill the rectangle cleanly
const SPIRAL_COORDS: { num: number; row: number; col: number }[] = (() => {
  const cols = 9;
  const rows = 7;
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const dirs = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  let r = 0;
  let c = 0;
  let d = 0;
  const out: { num: number; row: number; col: number }[] = [];
  for (let num = 1; num <= 63; num++) {
    out.push({ num, row: r, col: c });
    visited[r][c] = true;
    const nr = r + dirs[d][0];
    const nc = c + dirs[d][1];
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || visited[nr][nc]) {
      d = (d + 1) % 4;
    }
    r += dirs[d][0];
    c += dirs[d][1];
  }
  return out;
})();

const GRID_NUM_AT: number[][] = (() => {
  const grid = Array.from({ length: 7 }, () => Array(9).fill(0));
  for (const item of SPIRAL_COORDS) {
    grid[item.row][item.col] = item.num;
  }
  return grid;
})();

const TOKEN_STYLES = [
  { name: 'Rojo', colorClass: 'bg-red-500 text-white', ringClass: 'ring-red-300', dotHex: '#ef4444' },
  { name: 'Azul', colorClass: 'bg-sky-500 text-white', ringClass: 'ring-sky-300', dotHex: '#0ea5e9' },
  { name: 'Verde', colorClass: 'bg-emerald-500 text-white', ringClass: 'ring-emerald-300', dotHex: '#10b981' },
  { name: 'Ámbar', colorClass: 'bg-amber-400 text-[#161d1c]', ringClass: 'ring-amber-200', dotHex: '#f59e0b' },
];

function createPlayers(mode: OcaMode): PlayerToken[] {
  const count = mode === 'ai-4p' || mode === 'local-4p' ? 4 : 2;
  const isAI = mode === 'ai-2p' || mode === 'ai-4p';
  return Array.from({ length: count }, (_, idx) => ({
    ...TOKEN_STYLES[idx],
    id: idx,
    name: isAI ? (idx === 0 ? 'Tú' : `Bot ${idx}`) : `J${idx + 1}`,
    isAI: isAI && idx > 0,
    pos: 1,
    skipTurns: 0,
  }));
}

export const OcaGame: React.FC<OcaGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
}) => {
  const [players, setPlayers] = useState<PlayerToken[]>(() => createPlayers(mode));
  const [turnIdx, setTurnIdx] = useState(0);
  const [dice, setDice] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const [winner, setWinner] = useState<PlayerToken | null>(null);
  const [statusText, setStatusText] = useState('Pulsa Tirar dado para empezar la partida');
  const [eliminatedIds, setEliminatedIds] = useState<number[]>([]);
  const [roundNonce, setRoundNonce] = useState(0);
  const timersRef = useRef<number[]>([]);
  const statsRecordedRef = useRef(false);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const resetGame = useCallback(() => {
    clearTimers();
    const initial = createPlayers(mode);
    setPlayers(initial);
    setTurnIdx(0);
    setDice(null);
    setRolling(false);
    setWinner(null);
    setEliminatedIds([]);
    setRoundNonce((n) => n + 1);
    setStatusText(`Turno de ${initial[0].name} · Pulsa Tirar dado`);
    statsRecordedRef.current = false;
  }, [clearTimers, mode]);

  useEffect(() => {
    resetGame();
    return () => clearTimers();
  }, [resetGame, restartNonce]);

  useEffect(() => {
    const cur = players[turnIdx];
    onMetaChange(
      winner
        ? `Gana ${winner.name}`
        : `Turno: ${cur?.name ?? ''} · Casilla ${cur?.pos ?? 1}/63`
    );
  }, [onMetaChange, players, turnIdx, winner]);

  const recordOutcome = useCallback(
    (winPlayer: PlayerToken) => {
      if (statsRecordedRef.current) return;
      statsRecordedRef.current = true;
      const isAI = mode === 'ai-2p' || mode === 'ai-4p';
      const userWon = isAI ? winPlayer.id === 0 : true;
      if (isAI && userWon) {
        storageService.addXoin(20, 'Victoria en La Oca');
      }
      const next = storageService.updateStats((prev) => ({
        ...prev,
        oca: {
          played: prev.oca.played + 1,
          won: prev.oca.won + (userWon ? 1 : 0),
        },
      }));
      onStatsChange(next);
    },
    [mode, onStatsChange]
  );

  const getNextActiveIdx = useCallback(
    (fromIdx: number, list: PlayerToken[], elim: number[]) => {
      for (let off = 1; off <= list.length; off++) {
        const cand = (fromIdx + off) % list.length;
        if (!elim.includes(list[cand].id)) return cand;
      }
      return fromIdx;
    },
    []
  );

  const rollTurn = useCallback(() => {
    if (rolling || winner) return;
    const current = players[turnIdx];
    if (!current) return;

    if (current.skipTurns > 0) {
      soundService.tap();
      const updated = players.map((p, i) =>
        i === turnIdx ? { ...p, skipTurns: p.skipTurns - 1 } : p
      );
      const nextIdx = getNextActiveIdx(turnIdx, updated, eliminatedIds);
      setPlayers(updated);
      setDice(null);
      setStatusText(
        `${current.name} pierde turno (${current.skipTurns} restante). Turno de ${updated[nextIdx].name}`
      );
      setTurnIdx(nextIdx);
      return;
    }

    setRolling(true);
    soundService.tap();
    const rolled = Math.floor(Math.random() * 6) + 1;

    const animId = window.setTimeout(() => {
      setDice(rolled);
      let target = current.pos + rolled;
      if (target > 63) {
        target = 63 - (target - 63);
      }

      let extraTurn = false;
      let nextSkip = 0;
      let msg = `${current.name} sacó ${rolled} → casilla ${target}`;

      if (target === 63) {
        msg = `¡${current.name} llegó al Jardín de la Oca!`;
      } else if (OCA_SQUARES.includes(target)) {
        const idx = OCA_SQUARES.indexOf(target);
        const nextOca = idx < OCA_SQUARES.length - 1 ? OCA_SQUARES[idx + 1] : 63;
        target = nextOca;
        if (target === 63) {
          msg = `¡De oca a oca hasta la Meta! ¡Gana ${current.name}!`;
        } else {
          extraTurn = true;
          msg = `¡De oca a oca al ${target} y tira porque le toca!`;
        }
      } else if (target === 6 || target === 12) {
        target = target === 6 ? 12 : 6;
        extraTurn = true;
        msg = `¡De puente a puente al ${target} y vuelve a tirar!`;
      } else if (target === 26 || target === 53) {
        target = target === 26 ? 53 : 26;
        extraTurn = true;
        msg = `¡De dado a dado al ${target} y vuelve a tirar!`;
      } else if (target === 19) {
        nextSkip = 1;
        msg = `${current.name} cae en la Posada (19): pierde 1 turno`;
      } else if (target === 31) {
        nextSkip = 2;
        msg = `${current.name} cae al Pozo (31): pierde 2 turnos`;
      } else if (target === 42) {
        target = 30;
        msg = `Laberinto (42): ${current.name} retrocede a la casilla 30`;
      } else if (target === 52) {
        nextSkip = 2;
        msg = `${current.name} va a la Cárcel (52): pierde 2 turnos`;
      } else if (target === 58) {
        target = 1;
        msg = `Calavera (58): ¡${current.name} vuelve a la casilla 1!`;
      }

      const nextPlayers = players.map((p, i) => {
        if (i === turnIdx) {
          return { ...p, pos: target, skipTurns: nextSkip };
        }
        // Optional rescue rule: falling into Pozo frees previous occupant
        if (target === 31 && p.pos === 31 && p.skipTurns > 0) {
          return { ...p, skipTurns: 0 };
        }
        return p;
      });

      setPlayers(nextPlayers);
      setRolling(false);

      if (target === 63) {
        soundService.win();
        const winToken = nextPlayers[turnIdx];
        setWinner(winToken);
        setStatusText(msg);
        recordOutcome(winToken);
        return;
      }

      soundService.step();
      if (extraTurn) {
        setStatusText(msg);
      } else {
        const nextIdx = getNextActiveIdx(turnIdx, nextPlayers, eliminatedIds);
        setTurnIdx(nextIdx);
        setStatusText(`${msg} · Turno de ${nextPlayers[nextIdx].name}`);
      }
    }, 320);

    timersRef.current.push(animId);
  }, [eliminatedIds, getNextActiveIdx, players, recordOutcome, rolling, turnIdx, winner]);

  // AI auto-roll effect
  useEffect(() => {
    if (winner || rolling) return;
    const current = players[turnIdx];
    if (!current?.isAI) return;
    const id = window.setTimeout(() => {
      rollTurn();
    }, 620);
    return () => window.clearTimeout(id);
  }, [players, rollTurn, rolling, turnIdx, winner]);

  const currentPlayer = players[turnIdx];

  const ocaTimer = useTurnTimer({
    enabled: !winner,
    isTurnActive: !winner && !rolling && !players[turnIdx]?.isAI,
    turnKey: `${turnIdx}-${players.map((p) => `${p.pos}:${p.skipTurns}`).join(',')}-${eliminatedIds.join(',')}`,
    strikeKey: players[turnIdx]?.id ?? 0,
    durationSec: 50,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      const cur = players[turnIdx];
      if (!cur || winner) return;
      soundService.step();
      const nextIdx = getNextActiveIdx(turnIdx, players, eliminatedIds);
      setTurnIdx(nextIdx);
      setStatusText(`Tiempo agotado (${cur.name}) · Turno de ${players[nextIdx].name}`);
    },
    onForfeit: () => {
      const cur = players[turnIdx];
      if (!cur || winner) return;
      const isAI = mode === 'ai-2p' || mode === 'ai-4p';
      if (isAI && cur.id === 0) {
        soundService.error();
        const aiWinner = players.find((p) => p.id !== 0) ?? players[1];
        setWinner(aiWinner);
        setStatusText(`2 turnos sin jugar · Victoria para ${aiWinner.name}`);
        recordOutcome(aiWinner);
        return;
      }
      const nextElim = [...eliminatedIds, cur.id];
      const remaining = players.filter((p) => !nextElim.includes(p.id));
      setEliminatedIds(nextElim);
      if (remaining.length <= 1) {
        const champ = remaining[0] ?? players[(turnIdx + 1) % players.length];
        soundService.win();
        setWinner(champ);
        setStatusText(`${cur.name} eliminado (2 turnos) · ¡Gana ${champ.name}!`);
        recordOutcome(champ);
        return;
      }
      soundService.error();
      const nextIdx = getNextActiveIdx(turnIdx, players, nextElim);
      setTurnIdx(nextIdx);
      setStatusText(`${cur.name} eliminado por inactividad · Turno de ${players[nextIdx].name}`);
    },
  });

  const specialBg = useMemo(
    () => (kind: SpecialKind) => {
      switch (kind) {
        case 'oca':
          return 'bg-amber-100/90 dark:bg-amber-900/35 border-amber-300 dark:border-amber-700/70 text-amber-950 dark:text-amber-100';
        case 'puente':
          return 'bg-sky-100/90 dark:bg-sky-900/35 border-sky-300 dark:border-sky-700/70 text-sky-950 dark:text-sky-100';
        case 'dados':
          return 'bg-indigo-100/90 dark:bg-indigo-900/35 border-indigo-300 dark:border-indigo-700/70 text-indigo-950 dark:text-indigo-100';
        case 'posada':
        case 'pozo':
        case 'carcel':
          return 'bg-[var(--md-surface-container-highest)] border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface)]';
        case 'laberinto':
        case 'muerte':
          return 'bg-rose-100/90 dark:bg-rose-950/45 border-rose-300 dark:border-rose-800/70 text-rose-950 dark:text-rose-100';
        case 'meta':
          return 'bg-emerald-600 text-white border-emerald-500';
        case 'start':
          return 'bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-[var(--md-tertiary)] dark:border-[var(--md-outline-variant)]/45';
        default:
          return 'bg-[var(--md-surface-container-low)] border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface-variant)]';
      }
    },
    []
  );

  return (
    <div className="w-full h-full flex flex-col max-w-5xl mx-auto px-2.5 sm:px-5 py-1 gap-1.5 overflow-hidden">
      {/* Players HUD */}
      <div className={`shrink-0 grid ${players.length <= 2 ? 'grid-cols-2' : 'grid-cols-4'} gap-1`}>
        {players.map((p, idx) => {
          const active = !winner && turnIdx === idx;
          return (
            <div
              key={p.id}
              className={`px-2 py-1 rounded-xl border text-[11px] flex items-center justify-between gap-1.5 transition-colors ${
                active
                  ? 'border-[var(--md-tertiary)] bg-[var(--md-surface-container)] shadow-sm'
                  : 'border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)]/75 opacity-80'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${p.colorClass}`} />
                <span className="font-semibold truncate text-[var(--md-on-surface)]">
                  {p.name}
                </span>
              </div>
              <span className="font-mono-tabular font-bold text-[10px] text-[var(--md-on-surface-variant)] shrink-0">
                {p.pos}/63{p.skipTurns > 0 ? `(-${p.skipTurns})` : ''}
              </span>
            </div>
          );
        })}
      </div>

      <TurnTimerBar
        timer={ocaTimer}
        label={
          mode.startsWith('ai')
            ? 'Tu turno'
            : `Turno de ${currentPlayer?.name ?? 'Jugador'}`
        }
        compact
      />

      {/* 9x7 Spiral Board */}
      <div
        className="flex-1 min-h-0 flex items-center justify-center"
        style={{ containerType: 'size' }}
      >
        <div
          className="aspect-[9/7] grid grid-cols-9 grid-rows-7 gap-1 sm:gap-1.5 bg-[var(--md-surface-container-highest)]/70 bg-[var(--md-surface-container)]/70 p-1 sm:p-1.5 rounded-2xl border border-[var(--md-outline-variant)]/65"
          style={{ width: 'min(100cqw, calc(100cqh * 9 / 7))' }}
        >
          {GRID_NUM_AT.flatMap((rowArr, rIdx) =>
            rowArr.map((num, cIdx) => {
              const info = getSquareKind(num);
              const tokensHere = players.filter((p) => p.pos === num);
              return (
                <div
                  key={`${rIdx}-${cIdx}`}
                  title={info.label}
                  className={`relative rounded-lg border flex flex-col items-center justify-between p-0.5 sm:p-1 select-none overflow-hidden ${specialBg(
                    info.kind
                  )}`}
                >
                  <span className="font-mono-tabular text-[9px] sm:text-[11px] font-bold leading-none self-start">
                    {num}
                  </span>

                  {info.short && (
                    <span className="text-[7px] sm:text-[9px] font-extrabold tracking-tight leading-none opacity-85">
                      {info.short}
                    </span>
                  )}

                  {tokensHere.length > 0 && (
                    <div className="absolute inset-0 flex items-center justify-center flex-wrap gap-0.5 p-0.5 pointer-events-none">
                      {tokensHere.map((tok) => (
                        <span
                          key={tok.id}
                          className={`w-3 h-3 sm:w-4 sm:h-4 rounded-full border border-white border-[var(--md-outline-variant)]/45 shadow-sm ${tok.colorClass}`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Controls & Status */}
      <div className="shrink-0 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] px-2.5 py-1.5 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--md-on-surface)] truncate">
            {statusText}
          </p>
          <p className="hidden sm:block text-[10px] text-[var(--md-on-surface-variant)] truncate">
            Oca: 5, 9, 14... · Puentes: 6↔12 · Dados: 26↔53 · Laberinto: 42→30 · Calavera: 58→1
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dice !== null && (
            <div className="h-11 w-11 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container)] flex items-center justify-center font-mono-tabular text-lg font-extrabold text-[var(--md-on-surface)]">
              {dice}
            </div>
          )}

          {winner ? (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                resetGame();
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold hover:opacity-90 active:scale-[0.98]"
            >
              Jugar otra vez
            </button>
          ) : (
            <button
              type="button"
              disabled={rolling || Boolean(currentPlayer?.isAI)}
              onClick={rollTurn}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold disabled:opacity-45 hover:opacity-90 active:scale-[0.98]"
            >
              {rolling
                ? 'Tirando...'
                : currentPlayer?.isAI
                ? 'Turno IA...'
                : currentPlayer && currentPlayer.skipTurns > 0
                ? 'Saltar turno'
                : 'Tirar dado'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
