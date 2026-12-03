import React, { useEffect, useRef, useState } from 'react';
import {
  YAHTZEE_CATEGORIES,
  computeYahtzeeCategoryScore,
  computeYahtzeeTotals,
  isYahtzeeRoll,
} from '../../../server/tableGamesLogic';
import type { YahtzeeCategoryId, YahtzeePublicState } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type YahtzeeMode = 'solo' | 'ai' | 'online';

interface YahtzeeGameProps {
  mode: YahtzeeMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const DieFace: React.FC<{
  value: number;
  held: boolean;
  disabled: boolean;
  onClick: () => void;
}> = ({ value, held, disabled, onClick }) => {
  const dots = PIP_POSITIONS[value] ?? [];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`Dado ${value}${held ? ' bloqueado' : ''}`}
      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl border-2 p-2 grid grid-cols-3 grid-rows-3 place-items-center transition-all select-none ${
        held
          ? 'border-neutral-950 dark:border-white bg-neutral-900 dark:bg-white ring-2 ring-neutral-900/30 dark:ring-white/30 -translate-y-1'
          : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900'
      } ${!disabled ? 'cursor-pointer active:scale-95' : 'opacity-70 cursor-default'}`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={`w-2 h-2 rounded-full ${
            dots.includes(i)
              ? held
                ? 'bg-white dark:bg-neutral-950'
                : 'bg-neutral-900 dark:bg-white'
              : 'bg-transparent'
          }`}
        />
      ))}
    </button>
  );
};

interface LocalYahtzeeState {
  phase: 'playing' | 'finished';
  vsAi: boolean;
  scores: Partial<Record<YahtzeeCategoryId, number>>[];
  yahtzeeBonus: number[];
  turnSeat: number;
  dice: [number, number, number, number, number];
  held: [boolean, boolean, boolean, boolean, boolean];
  rollsLeft: number;
  lastEventText: string;
}

function createLocalYahtzee(vsAi: boolean): LocalYahtzeeState {
  return {
    phase: 'playing',
    vsAi,
    scores: vsAi ? [{}, {}] : [{}],
    yahtzeeBonus: vsAi ? [0, 0] : [0],
    turnSeat: 0,
    dice: [1, 2, 3, 4, 5],
    held: [false, false, false, false, false],
    rollsLeft: 3,
    lastEventText: 'Pulsa "Tirar dados" para iniciar el turno.',
  };
}

export const YahtzeeGame: React.FC<YahtzeeGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'yahtzee',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const [local, setLocal] = useState<LocalYahtzeeState>(() =>
    createLocalYahtzee(mode === 'ai')
  );
  const statsRecordedRef = useRef(false);

  const onlineState: YahtzeePublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'yahtzee'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    statsRecordedRef.current = false;
    if (mode !== 'online') setLocal(createLocalYahtzee(mode === 'ai'));
  }, [mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–4 jugadores)');
      else
        onMetaChange(
          `Turno J${onlineState.turnSeat + 1} · Tiradas: ${onlineState.rollsLeft}`
        );
    } else {
      const myTot = computeYahtzeeTotals(local.scores[0], local.yahtzeeBonus[0]).totalScore;
      onMetaChange(
        local.vsAi
          ? `Tú: ${myTot} pts · Bot: ${computeYahtzeeTotals(local.scores[1], local.yahtzeeBonus[1]).totalScore} pts`
          : `Puntuación actual: ${myTot} pts`
      );
    }
  }, [local, mode, onMetaChange, onlineState]);

  const recordResult = (score: number, won: boolean) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    const next = storageService.updateStats((prev) => ({
      ...prev,
      yahtzee: {
        played: prev.yahtzee.played + 1,
        won: prev.yahtzee.won + (won ? 1 : 0),
        bestScore: Math.max(prev.yahtzee.bestScore, score),
      },
    }));
    onStatsChange(next);
  };

  useEffect(() => {
    if (mode !== 'online' && local.phase === 'finished') {
      const myTot = computeYahtzeeTotals(local.scores[0], local.yahtzeeBonus[0]).totalScore;
      const won = local.vsAi
        ? myTot >= computeYahtzeeTotals(local.scores[1], local.yahtzeeBonus[1]).totalScore
        : myTot >= 150;
      recordResult(myTot, won);
    }
    if (mode === 'online' && onlineState?.phase === 'finished' && online.room) {
      const me = onlineState.players.find((p) => p.seat === online.room!.mySeat);
      recordResult(me?.totalScore ?? 0, onlineState.winnerSeat === online.room.mySeat);
    }
  }, [local, mode, onlineState, online.room]);

  const rollLocal = (seat: number) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat || prev.rollsLeft <= 0) return prev;
      const first = prev.rollsLeft === 3;
      const nextDice = prev.dice.map((d, i) =>
        !first && prev.held[i] ? d : 1 + Math.floor(Math.random() * 6)
      ) as [number, number, number, number, number];
      return {
        ...prev,
        dice: nextDice,
        rollsLeft: prev.rollsLeft - 1,
        held: first ? [false, false, false, false, false] : prev.held,
        lastEventText: `${seat === 0 ? 'Tiraste' : 'El Bot tiró'} [${nextDice.join(', ')}].`,
      };
    });
  };

  const scoreLocal = (seat: number, cat: YahtzeeCategoryId) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat || prev.rollsLeft === 3) return prev;
      if (prev.scores[seat][cat] !== undefined) return prev;
      const scores = prev.scores.map((s) => ({ ...s }));
      const yahtzeeBonus = [...prev.yahtzeeBonus];
      const pts = computeYahtzeeCategoryScore(prev.dice, cat);
      if (isYahtzeeRoll(prev.dice) && scores[seat].yahtzee === 50) {
        yahtzeeBonus[seat] += 100;
      }
      scores[seat][cat] = pts;
      const allDone = scores.every((s) => Object.keys(s).length === YAHTZEE_CATEGORIES.length);
      const nextSeat = prev.vsAi ? (seat + 1) % 2 : 0;
      return {
        ...prev,
        phase: allDone ? 'finished' : 'playing',
        scores,
        yahtzeeBonus,
        turnSeat: nextSeat,
        rollsLeft: 3,
        held: [false, false, false, false, false],
        lastEventText: allDone
          ? '¡Partida completada!'
          : `${seat === 0 ? 'Anotaste' : 'El Bot anotó'} ${pts} pts.`,
      };
    });
  };

  // Bot turn
  useEffect(() => {
    if (mode !== 'ai' || local.phase !== 'playing' || local.turnSeat !== 1) return;
    const timer = window.setTimeout(() => {
      if (local.rollsLeft > 0) {
        if (local.rollsLeft === 3) {
          rollLocal(1);
        } else {
          // Decide whether to hold majority die or score immediately if high hand
          const counts = [0, 0, 0, 0, 0, 0, 0];
          local.dice.forEach((d) => counts[d]++);
          const maxCount = Math.max(...counts);
          const bestFace = counts.indexOf(maxCount);
          const openCats = YAHTZEE_CATEGORIES.filter((c) => local.scores[1][c.id] === undefined);
          const yahtzeeHit = maxCount === 5 && local.scores[1].yahtzee === undefined;
          if (yahtzeeHit) {
            scoreLocal(1, 'yahtzee');
            return;
          }
          setLocal((prev) => ({
            ...prev,
            held: prev.dice.map((d) => d === bestFace) as [
              boolean,
              boolean,
              boolean,
              boolean,
              boolean,
            ],
          }));
          if (openCats.length > 0 && local.rollsLeft === 1) {
            rollLocal(1);
          } else {
            rollLocal(1);
          }
        }
      } else {
        const openCats = YAHTZEE_CATEGORIES.filter((c) => local.scores[1][c.id] === undefined);
        let bestCat = openCats[0].id;
        let bestPts = -1;
        for (const c of openCats) {
          const pts = computeYahtzeeCategoryScore(local.dice, c.id);
          if (pts > bestPts) {
            bestPts = pts;
            bestCat = c.id;
          }
        }
        scoreLocal(1, bestCat);
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [local, mode]);

  if (mode === 'online') {
    if (
      !online.room ||
      !onlineState ||
      onlineState.phase === 'waiting' ||
      online.room.playerCount < online.room.minPlayers
    ) {
      return (
        <OnlineRoomLobby
          gameId="yahtzee"
          gameName="Yahtzee"
          subtitle="Sala temporal para 2–4 jugadores · Tira hasta 3 veces y completa la tabla"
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

    const mySeat = online.room.mySeat;
    const isMyTurn = onlineState.phase === 'playing' && onlineState.turnSeat === mySeat;
    const canHold = isMyTurn && onlineState.rollsLeft < 3 && onlineState.rollsLeft > 0;
    const myScores = onlineState.players.find((p) => p.seat === mySeat)?.scores ?? {};

    return (
      <div className="w-full max-w-3xl mx-auto flex flex-col gap-3">
        <OnlineRoomBar
          gameId="yahtzee"
          gameName="Yahtzee"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />
        {onlineState.phase === 'finished' && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={onlineState.myRematchVoted}
              onClick={() => online.sendAction({ type: 'room:rematch' })}
              className="min-h-[42px] px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {onlineState.myRematchVoted
                ? `Esperando revancha (${onlineState.rematchVotes}/${onlineState.players.length})`
                : `Revancha (${onlineState.rematchVotes}/${onlineState.players.length})`}
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 p-3 flex flex-col items-center gap-3">
          <div className="text-xs font-medium text-neutral-600 dark:text-neutral-300 text-center">
            {onlineState.lastEventText}
          </div>
          <div className="flex gap-2 justify-center flex-wrap">
            {onlineState.dice.map((d, i) => (
              <DieFace
                key={i}
                value={d}
                held={onlineState.held[i]}
                disabled={!canHold}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'yahtzee:toggle_hold', dieIndex: i });
                }}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={!isMyTurn || onlineState.rollsLeft <= 0}
            onClick={() => {
              soundService.tap();
              online.sendAction({ type: 'yahtzee:roll' });
            }}
            className="min-h-[44px] px-5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-sm font-semibold disabled:opacity-40 cursor-pointer"
          >
            Tirar dados ({onlineState.rollsLeft} restantes)
          </button>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                <th className="text-left p-2">Categoría</th>
                {onlineState.players.map((p) => (
                  <th key={p.seat} className="p-2 text-center">
                    J{p.seat + 1} {p.seat === mySeat ? '(Tú)' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {YAHTZEE_CATEGORIES.map((cat) => {
                const preview =
                  isMyTurn && onlineState.rollsLeft < 3 && myScores[cat.id] === undefined
                    ? computeYahtzeeCategoryScore(onlineState.dice, cat.id)
                    : null;
                return (
                  <tr
                    key={cat.id}
                    className="border-b border-neutral-100 dark:border-neutral-800/70"
                  >
                    <td className="p-2 font-medium text-neutral-800 dark:text-neutral-200">
                      {cat.label}
                    </td>
                    {onlineState.players.map((p) => {
                      const val = p.scores[cat.id];
                      const canClick =
                        p.seat === mySeat &&
                        isMyTurn &&
                        onlineState.rollsLeft < 3 &&
                        val === undefined;
                      return (
                        <td key={p.seat} className="p-1 text-center">
                          {canClick ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundService.tap();
                                online.sendAction({ type: 'yahtzee:score', category: cat.id });
                              }}
                              className="w-full min-h-[34px] rounded-lg border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer"
                            >
                              +{preview}
                            </button>
                          ) : (
                            <span className="font-semibold text-neutral-900 dark:text-white">
                              {val !== undefined ? val : '—'}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              <tr className="bg-neutral-50 dark:bg-neutral-800/40 font-bold">
                <td className="p-2">Bonus sup. (+35 si ≥63)</td>
                {onlineState.players.map((p) => (
                  <td key={p.seat} className="p-2 text-center">
                    {p.upperBonus} ({p.upperSum}/63)
                  </td>
                ))}
              </tr>
              <tr className="bg-neutral-100 dark:bg-neutral-800 font-black">
                <td className="p-2">TOTAL</td>
                {onlineState.players.map((p) => (
                  <td key={p.seat} className="p-2 text-center">
                    {p.totalScore}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // SOLO / VS IA
  const isMyTurn = local.phase === 'playing' && local.turnSeat === 0;
  const canHold = isMyTurn && local.rollsLeft < 3 && local.rollsLeft > 0;
  const seatIndices = local.vsAi ? [0, 1] : [0];

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-3">
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 p-3 flex flex-col items-center gap-3">
        <div className="text-xs font-medium text-neutral-600 dark:text-neutral-300 text-center">
          {local.lastEventText}
        </div>
        <div className="flex gap-2 justify-center flex-wrap">
          {local.dice.map((d, i) => (
            <DieFace
              key={i}
              value={d}
              held={local.held[i]}
              disabled={!canHold}
              onClick={() => {
                soundService.tap();
                setLocal((prev) => {
                  const held = [...prev.held] as [boolean, boolean, boolean, boolean, boolean];
                  held[i] = !held[i];
                  return { ...prev, held };
                });
              }}
            />
          ))}
        </div>
        {local.phase === 'playing' ? (
          <button
            type="button"
            disabled={!isMyTurn || local.rollsLeft <= 0}
            onClick={() => {
              soundService.tap();
              rollLocal(0);
            }}
            className="min-h-[44px] px-5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-sm font-semibold disabled:opacity-40 cursor-pointer"
          >
            Tirar dados ({local.rollsLeft} restantes)
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setLocal(createLocalYahtzee(mode === 'ai'))}
            className="min-h-[44px] px-5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-sm font-semibold cursor-pointer"
          >
            Nueva partida
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
              <th className="text-left p-2">Categoría</th>
              {seatIndices.map((s) => (
                <th key={s} className="p-2 text-center">
                  {s === 0 ? 'Tú' : 'Bot'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {YAHTZEE_CATEGORIES.map((cat) => {
              const preview =
                isMyTurn && local.rollsLeft < 3 && local.scores[0][cat.id] === undefined
                  ? computeYahtzeeCategoryScore(local.dice, cat.id)
                  : null;
              return (
                <tr key={cat.id} className="border-b border-neutral-100 dark:border-neutral-800/70">
                  <td className="p-2 font-medium text-neutral-800 dark:text-neutral-200">
                    {cat.label}
                  </td>
                  {seatIndices.map((s) => {
                    const val = local.scores[s][cat.id];
                    const canClick =
                      s === 0 && isMyTurn && local.rollsLeft < 3 && val === undefined;
                    return (
                      <td key={s} className="p-1 text-center">
                        {canClick ? (
                          <button
                            type="button"
                            onClick={() => {
                              soundService.tap();
                              scoreLocal(0, cat.id);
                            }}
                            className="w-full min-h-[34px] rounded-lg border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer"
                          >
                            +{preview}
                          </button>
                        ) : (
                          <span className="font-semibold text-neutral-900 dark:text-white">
                            {val !== undefined ? val : '—'}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr className="bg-neutral-50 dark:bg-neutral-800/40 font-bold">
              <td className="p-2">Bonus sup. (+35 si ≥63)</td>
              {seatIndices.map((s) => {
                const t = computeYahtzeeTotals(local.scores[s], local.yahtzeeBonus[s]);
                return (
                  <td key={s} className="p-2 text-center">
                    {t.upperBonus} ({t.upperSum}/63)
                  </td>
                );
              })}
            </tr>
            <tr className="bg-neutral-100 dark:bg-neutral-800 font-black">
              <td className="p-2">TOTAL</td>
              {seatIndices.map((s) => (
                <td key={s} className="p-2 text-center">
                  {computeYahtzeeTotals(local.scores[s], local.yahtzeeBonus[s]).totalScore}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
