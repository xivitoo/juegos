import React, { useEffect, useRef, useState } from 'react';
import {
  YAHTZEE_LOWER_CATEGORIES_5,
  YAHTZEE_LOWER_CATEGORIES_6,
  YAHTZEE_UPPER_CATEGORIES,
  computeYahtzeeCategoryScore,
  computeYahtzeeTotals,
  getYahtzeeBaseScore,
  getYahtzeeCategories,
  getYahtzeeUpperBonusAmount,
  getYahtzeeUpperTarget,
  isReYahtzeeBonusActive,
  isYahtzeeRoll,
} from '../../../server/tableGamesLogic';
import type {
  YahtzeeCategoryId,
  YahtzeeDiceCount,
  YahtzeePublicState,
} from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { TurnTimerBar } from '../../components/TurnTimerBar';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type YahtzeeMode = 'solo' | 'ai' | 'online';

interface YahtzeeGameProps {
  mode: YahtzeeMode;
  diceCount: YahtzeeDiceCount;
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
      className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl border-2 p-1.5 grid grid-cols-3 grid-rows-3 place-items-center transition-all select-none ${
        held
          ? 'border-neutral-950 dark:border-white bg-neutral-900 dark:bg-white ring-2 ring-neutral-900/30 dark:ring-white/30 -translate-y-1'
          : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900'
      } ${!disabled ? 'cursor-pointer active:scale-95' : 'opacity-70 cursor-default'}`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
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
  diceCount: YahtzeeDiceCount;
  vsAi: boolean;
  scores: Partial<Record<YahtzeeCategoryId, number>>[];
  yahtzeeBonus: number[];
  turnSeat: number;
  dice: number[];
  held: boolean[];
  rollsLeft: number;
  lastEventText: string;
  forfeited?: boolean;
}

function defaultDice(diceCount: YahtzeeDiceCount): number[] {
  return Array.from({ length: diceCount }, (_, i) => i + 1);
}

function defaultHeld(diceCount: YahtzeeDiceCount): boolean[] {
  return Array.from({ length: diceCount }, () => false);
}

function createLocalYahtzee(vsAi: boolean, diceCount: YahtzeeDiceCount): LocalYahtzeeState {
  return {
    phase: 'playing',
    diceCount,
    vsAi,
    scores: vsAi ? [{}, {}] : [{}],
    yahtzeeBonus: vsAi ? [0, 0] : [0],
    turnSeat: 0,
    dice: defaultDice(diceCount),
    held: defaultHeld(diceCount),
    rollsLeft: 3,
    lastEventText:
      diceCount === 6
        ? 'Modalidad 6 dados (Bonus 84+ · Doble Trío · Gran Escalera). ¡Tira los dados!'
        : 'Pulsa "Tirar dados" para iniciar el turno.',
  };
}

export const YahtzeeGame: React.FC<YahtzeeGameProps> = ({
  mode,
  diceCount,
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
    createLocalYahtzee(mode === 'ai', diceCount)
  );
  const [roundNonce, setRoundNonce] = useState(0);
  const statsRecordedRef = useRef(false);

  const onlineState: YahtzeePublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'yahtzee'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    statsRecordedRef.current = false;
    if (mode !== 'online') {
      setLocal(createLocalYahtzee(mode === 'ai', diceCount));
    }
  }, [mode, diceCount, restartNonce]);

  // Sync host's 5/6-dice selection into online waiting room
  useEffect(() => {
    if (
      mode === 'online' &&
      online.room?.mySeat === 0 &&
      onlineState?.phase === 'waiting' &&
      onlineState.diceCount !== diceCount
    ) {
      online.sendAction({ type: 'yahtzee:set_dice_count', diceCount });
    }
  }, [mode, diceCount, online, onlineState?.phase, onlineState?.diceCount]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) {
        onMetaChange(`Sala online · ${diceCount} dados`);
      } else {
        onMetaChange(
          `${onlineState.diceCount} dados · Turno J${onlineState.turnSeat + 1} · Tiradas: ${onlineState.rollsLeft}`
        );
      }
    } else {
      const myTot = computeYahtzeeTotals(
        local.scores[0],
        local.yahtzeeBonus[0],
        local.diceCount
      ).totalScore;
      onMetaChange(
        local.vsAi
          ? `${local.diceCount} dados · Tú: ${myTot} · Bot: ${
              computeYahtzeeTotals(local.scores[1], local.yahtzeeBonus[1], local.diceCount).totalScore
            }`
          : `${local.diceCount} dados · Puntuación: ${myTot} pts`
      );
    }
  }, [local, mode, diceCount, onMetaChange, onlineState]);

  const recordResult = (score: number, won: boolean, xoinReward: number) => {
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
    if (xoinReward > 0) {
      storageService.addXoin(xoinReward, 'Partida de Yahtzee');
    }
  };

  useEffect(() => {
    if (mode !== 'online' && local.phase === 'finished') {
      const myTot = computeYahtzeeTotals(
        local.scores[0],
        local.yahtzeeBonus[0],
        local.diceCount
      ).totalScore;
      const botTot = local.vsAi
        ? computeYahtzeeTotals(local.scores[1], local.yahtzeeBonus[1], local.diceCount).totalScore
        : 0;
      const won = local.forfeited
        ? false
        : local.vsAi
        ? myTot >= botTot
        : myTot >= (local.diceCount === 6 ? 220 : 150);
      const reward = local.forfeited
        ? 0
        : local.vsAi
        ? myTot > botTot
          ? 20
          : myTot === botTot
          ? 5
          : 0
        : won
        ? 15
        : 5;
      recordResult(myTot, won, reward);
    }
    if (mode === 'online' && onlineState?.phase === 'finished' && online.room) {
      const me = onlineState.players.find((p) => p.seat === online.room!.mySeat);
      const won = onlineState.winnerSeat === online.room.mySeat;
      const reward = won ? 20 : 0;
      recordResult(me?.totalScore ?? 0, won, reward);
    }
  }, [local, mode, onlineState, online.room]);

  const rollLocal = (seat: number) => {
    setLocal((prev) => {
      if (prev.phase !== 'playing' || prev.turnSeat !== seat || prev.rollsLeft <= 0) return prev;
      const first = prev.rollsLeft === 3;
      const nextDice = Array.from({ length: prev.diceCount }, (_, i) =>
        !first && prev.held[i] ? prev.dice[i] : 1 + Math.floor(Math.random() * 6)
      );
      return {
        ...prev,
        dice: nextDice,
        rollsLeft: prev.rollsLeft - 1,
        held: first ? defaultHeld(prev.diceCount) : prev.held,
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
      const pts = computeYahtzeeCategoryScore(prev.dice, cat, prev.diceCount, scores[seat]);
      const reyahtzee = isReYahtzeeBonusActive(prev.dice, scores[seat], prev.diceCount);
      if (reyahtzee) {
        yahtzeeBonus[seat] += 100;
      }
      scores[seat][cat] = pts;
      const totalCats = getYahtzeeCategories(prev.diceCount).length;
      const allDone = scores.every((s) => Object.keys(s).length === totalCats);
      const nextSeat = prev.vsAi ? (seat + 1) % 2 : 0;
      return {
        ...prev,
        phase: allDone ? 'finished' : 'playing',
        scores,
        yahtzeeBonus,
        turnSeat: nextSeat,
        rollsLeft: 3,
        held: defaultHeld(prev.diceCount),
        lastEventText: allDone
          ? '¡Partida completada!'
          : `${seat === 0 ? 'Anotaste' : 'El Bot anotó'} ${pts} pts${
              reyahtzee ? ' · ¡REYAHTZEE +100!' : ''
            }.`,
      };
    });
  };

  // Bot turn (5 or 6 dice aware)
  useEffect(() => {
    if (mode !== 'ai' || local.phase !== 'playing' || local.turnSeat !== 1) return;
    const timer = window.setTimeout(() => {
      const botScores = local.scores[1];
      const categories = getYahtzeeCategories(local.diceCount);
      const openCats = categories.filter((c) => botScores[c.id] === undefined);
      if (openCats.length === 0) return;

      if (local.rollsLeft > 0) {
        if (local.rollsLeft === 3) {
          rollLocal(1);
        } else {
          const counts = [0, 0, 0, 0, 0, 0, 0];
          local.dice.forEach((d) => counts[d]++);
          const maxCount = Math.max(...counts);
          const bestFace = counts.indexOf(maxCount);

          // Stop & score immediately on Yahtzee or Re-Yahtzee
          if (maxCount === local.diceCount) {
            if (botScores.yahtzee === undefined) {
              scoreLocal(1, 'yahtzee');
              return;
            }
            let bestCat = openCats[0].id;
            let bestPts = -1;
            for (const c of openCats) {
              const pts = computeYahtzeeCategoryScore(
                local.dice,
                c.id,
                local.diceCount,
                botScores
              );
              if (pts > bestPts) {
                bestPts = pts;
                bestCat = c.id;
              }
            }
            scoreLocal(1, bestCat);
            return;
          }

          setLocal((prev) => ({
            ...prev,
            held: prev.dice.map((d) => d === bestFace),
          }));
          rollLocal(1);
        }
      } else {
        let bestCat = openCats[0].id;
        let bestPts = -1;
        for (const c of openCats) {
          const pts = computeYahtzeeCategoryScore(local.dice, c.id, local.diceCount, botScores);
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

  const yahtzeeTimer = useTurnTimer({
    enabled: mode === 'ai' && local.phase === 'playing',
    isTurnActive: local.phase === 'playing' && local.turnSeat === 0,
    turnKey: `${local.turnSeat}-${local.rollsLeft}-${Object.keys(local.scores[0]).length}-${local.held.join('')}`,
    durationSec: 75,
    resetKey: `${mode}-${diceCount}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (mode !== 'ai' || local.phase !== 'playing' || local.turnSeat !== 0) return;
      soundService.step();
      setLocal((prev) => {
        if (prev.phase !== 'playing' || prev.turnSeat !== 0) return prev;
        const cats = getYahtzeeCategories(prev.diceCount);
        const openCat = cats.find((c) => prev.scores[0][c.id] === undefined);
        if (!openCat) return prev;
        const scores = prev.scores.map((s) => ({ ...s }));
        const yahtzeeBonus = [...prev.yahtzeeBonus];
        const pts =
          prev.rollsLeft < 3
            ? computeYahtzeeCategoryScore(prev.dice, openCat.id, prev.diceCount, scores[0])
            : 0;
        scores[0][openCat.id] = pts;
        const allDone = scores.every((s) => Object.keys(s).length === cats.length);
        return {
          ...prev,
          phase: allDone ? 'finished' : 'playing',
          scores,
          yahtzeeBonus,
          turnSeat: 1,
          rollsLeft: 3,
          held: defaultHeld(prev.diceCount),
          lastEventText: `Tiempo agotado · Anotado ${pts} en ${openCat.label}.`,
        };
      });
    },
    onForfeit: () => {
      if (mode !== 'ai' || local.phase !== 'playing') return;
      soundService.error();
      setLocal((prev) =>
        prev.phase !== 'playing'
          ? prev
          : {
              ...prev,
              phase: 'finished',
              forfeited: true,
              lastEventText: '2 turnos sin jugar · Victoria para el Bot.',
            }
      );
    },
  });

  // Helper to render scorecard split cleanly into two balanced side-by-side tables
  const renderSplitScorecard = (params: {
    diceCount: YahtzeeDiceCount;
    dice: number[];
    rollsLeft: number;
    isMyTurn: boolean;
    myColIndex: number;
    headers: string[];
    columns: {
      key: number;
      scores: Partial<Record<YahtzeeCategoryId, number>>;
      yahtzeeBonus: number;
      upperSum: number;
      upperBonus: number;
      totalScore: number;
    }[];
    onSelectCategory: (catId: YahtzeeCategoryId) => void;
  }) => {
    const {
      diceCount: activeDiceCount,
      dice,
      rollsLeft,
      isMyTurn,
      myColIndex,
      headers,
      columns,
      onSelectCategory,
    } = params;
    const myCol = columns[myColIndex];
    const myScores = myCol?.scores ?? {};
    const lowerCats =
      activeDiceCount === 6 ? YAHTZEE_LOWER_CATEGORIES_6 : YAHTZEE_LOWER_CATEGORIES_5;
    const upperTarget = getYahtzeeUpperTarget(activeDiceCount);
    const upperBonusAmt = getYahtzeeUpperBonusAmount(activeDiceCount);
    const showReYahtzeePreview =
      isMyTurn && rollsLeft < 3 && isReYahtzeeBonusActive(dice, myScores, activeDiceCount);

    const renderCategoryRow = (cat: { id: YahtzeeCategoryId; label: string }) => {
      const preview =
        isMyTurn && rollsLeft < 3 && myScores[cat.id] === undefined
          ? computeYahtzeeCategoryScore(dice, cat.id, activeDiceCount, myScores)
          : null;
      return (
        <tr key={cat.id} className="border-b border-neutral-100 dark:border-neutral-800/70">
          <td className="py-1 px-2 font-medium text-neutral-800 dark:text-neutral-200 truncate">
            {cat.label}
          </td>
          {columns.map((col, idx) => {
            const val = col.scores[cat.id];
            const canClick =
              idx === myColIndex && isMyTurn && rollsLeft < 3 && val === undefined;
            return (
              <td key={col.key} className="py-0.5 px-1 text-center">
                {canClick ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      onSelectCategory(cat.id);
                    }}
                    className={`w-full min-h-[26px] px-1 rounded-md border font-bold text-[11px] cursor-pointer transition-colors ${
                      showReYahtzeePreview
                        ? 'border-amber-500/70 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                        : 'border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    +{preview}
                    {showReYahtzeePreview ? '!' : ''}
                  </button>
                ) : (
                  <span className="font-semibold text-neutral-900 dark:text-white font-mono-tabular">
                    {val !== undefined ? val : '—'}
                  </span>
                )}
              </td>
            );
          })}
        </tr>
      );
    };

    const renderHead = (sectionTitle: string) => (
      <thead>
        <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 text-[10px] uppercase tracking-wider">
          <th className="text-left py-1.5 px-2">{sectionTitle}</th>
          {headers.map((h, i) => (
            <th key={i} className="py-1.5 px-1 text-center">
              {h}
            </th>
          ))}
        </tr>
      </thead>
    );

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200 dark:divide-neutral-800 text-[11px] sm:text-xs">
        <table className="w-full">
          {renderHead('Superior')}
          <tbody>
            {YAHTZEE_UPPER_CATEGORIES.map(renderCategoryRow)}
            <tr className="border-b border-neutral-200 dark:border-neutral-700 bg-neutral-100/80 dark:bg-neutral-800/60 font-bold text-neutral-900 dark:text-neutral-100">
              <td className="py-1 px-2">Bonus (+{upperBonusAmt} ≥{upperTarget})</td>
              {columns.map((col) => (
                <td key={col.key} className="py-1 px-1 text-center font-mono-tabular">
                  {col.upperBonus > 0 ? `+${col.upperBonus}` : `${col.upperSum}/${upperTarget}`}
                </td>
              ))}
            </tr>
            <tr className="bg-neutral-50 dark:bg-neutral-800/40 font-semibold text-neutral-800 dark:text-neutral-200">
              <td className="py-1 px-2">Reyahtzee (+100)</td>
              {columns.map((col) => (
                <td key={col.key} className="py-1 px-1 text-center font-mono-tabular">
                  {col.yahtzeeBonus > 0 ? `+${col.yahtzeeBonus}` : '0'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>

        <table className="w-full">
          {renderHead('Inferior')}
          <tbody>
            {lowerCats.map(renderCategoryRow)}
            <tr className="bg-neutral-100 dark:bg-neutral-800 font-black text-neutral-950 dark:text-white">
              <td className="py-1.5 px-2">TOTAL</td>
              {columns.map((col) => (
                <td key={col.key} className="py-1.5 px-1 text-center font-mono-tabular text-xs sm:text-sm">
                  {col.totalScore}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  if (mode === 'online') {
    if (
      !online.room ||
      !onlineState ||
      onlineState.phase === 'waiting' ||
      online.room.playerCount < online.room.minPlayers
    ) {
      const roomDice = onlineState?.diceCount ?? diceCount;
      return (
        <OnlineRoomLobby
          gameId="yahtzee"
          gameName={`Yahtzee (${roomDice} dados)`}
          subtitle={
            roomDice === 6
              ? 'Sala 2–4J · Modalidad 6 dados (Bonus 84+, Doble Trío, Gran Escalera y Reyahtzee)'
              : 'Sala 2–4J · Clásico 5 dados (Bonus 63+ y Reyahtzee +100)'
          }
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
    const myColIndex = Math.max(
      0,
      onlineState.players.findIndex((p) => p.seat === mySeat)
    );
    const myScores = onlineState.players[myColIndex]?.scores ?? {};
    const rolledYahtzee =
      onlineState.rollsLeft < 3 && isYahtzeeRoll(onlineState.dice, onlineState.diceCount);
    const reyahtzeeReady =
      rolledYahtzee &&
      isReYahtzeeBonusActive(onlineState.dice, myScores, onlineState.diceCount);

    return (
      <div className="w-full h-full max-w-5xl mx-auto flex flex-col gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
        <OnlineRoomBar
          gameId="yahtzee"
          gameName={`Yahtzee · ${onlineState.diceCount} dados`}
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[290px_minmax(0,1fr)] gap-2 overflow-hidden">
          {/* Dice Panel */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 p-2.5 flex flex-col items-center justify-between gap-2 shrink-0">
            <div className="text-[11px] sm:text-xs font-medium text-neutral-600 dark:text-neutral-300 text-center">
              {onlineState.lastEventText}
            </div>

            {rolledYahtzee && isMyTurn && (
              <div className="px-2.5 py-1 rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-[11px] font-bold text-center">
                {reyahtzeeReady
                  ? '¡REYAHTZEE! +100 pts extra al anotar'
                  : myScores.yahtzee === undefined
                  ? `¡YAHTZEE! Anótalo (+${getYahtzeeBaseScore(onlineState.diceCount)} pts)`
                  : '¡YAHTZEE! Comodín en combos'}
              </div>
            )}

            <div className="flex gap-1.5 justify-center flex-wrap">
              {onlineState.dice.map((d, i) => (
                <DieFace
                  key={i}
                  value={d}
                  held={Boolean(onlineState.held[i])}
                  disabled={!canHold}
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'yahtzee:toggle_hold', dieIndex: i });
                  }}
                />
              ))}
            </div>

            {onlineState.phase === 'finished' ? (
              <button
                type="button"
                disabled={onlineState.myRematchVoted}
                onClick={() => online.sendAction({ type: 'room:rematch' })}
                className="w-full min-h-[40px] px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {onlineState.myRematchVoted
                  ? `Esperando revancha (${onlineState.rematchVotes}/${onlineState.players.length})`
                  : `Revancha (${onlineState.rematchVotes}/${onlineState.players.length})`}
              </button>
            ) : (
              <button
                type="button"
                disabled={!isMyTurn || onlineState.rollsLeft <= 0}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'yahtzee:roll' });
                }}
                className="w-full min-h-[40px] px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                Tirar dados ({onlineState.rollsLeft})
              </button>
            )}
          </div>

          {/* Scorecard Panel */}
          <div className="flex-1 min-h-0 overflow-y-auto native-scroll rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
            {renderSplitScorecard({
              diceCount: onlineState.diceCount,
              dice: onlineState.dice,
              rollsLeft: onlineState.rollsLeft,
              isMyTurn,
              myColIndex,
              headers: onlineState.players.map((p) =>
                p.seat === mySeat ? `J${p.seat + 1}*` : `J${p.seat + 1}`
              ),
              columns: onlineState.players.map((p) => ({
                key: p.seat,
                scores: p.scores,
                yahtzeeBonus: p.yahtzeeBonus,
                upperSum: p.upperSum,
                upperBonus: p.upperBonus,
                totalScore: p.totalScore,
              })),
              onSelectCategory: (catId) =>
                online.sendAction({ type: 'yahtzee:score', category: catId }),
            })}
          </div>
        </div>
      </div>
    );
  }

  // SOLO / VS IA
  const isMyTurn = local.phase === 'playing' && local.turnSeat === 0;
  const canHold = isMyTurn && local.rollsLeft < 3 && local.rollsLeft > 0;
  const seatIndices = local.vsAi ? [0, 1] : [0];
  const rolledYahtzee = local.rollsLeft < 3 && isYahtzeeRoll(local.dice, local.diceCount);
  const reyahtzeeReady =
    rolledYahtzee && isReYahtzeeBonusActive(local.dice, local.scores[0], local.diceCount);

  return (
    <div className="w-full h-full max-w-5xl mx-auto flex flex-col gap-1.5 sm:gap-2 p-1.5 sm:p-3 overflow-hidden">
      {mode === 'ai' && (
        <div className="shrink-0">
          <TurnTimerBar timer={yahtzeeTimer} label="Tu turno" compact />
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[290px_minmax(0,1fr)] gap-2 overflow-hidden">
        {/* Dice Panel */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 p-2.5 flex flex-col items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] sm:text-xs font-medium text-neutral-600 dark:text-neutral-300 text-center">
            {local.lastEventText}
          </div>

          {rolledYahtzee && isMyTurn && (
            <div className="px-2.5 py-1 rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-[11px] font-bold text-center">
              {reyahtzeeReady
                ? '¡REYAHTZEE! +100 pts extra al anotar'
                : local.scores[0].yahtzee === undefined
                ? `¡YAHTZEE! Anótalo (+${getYahtzeeBaseScore(local.diceCount)} pts)`
                : '¡YAHTZEE! Comodín en combos'}
            </div>
          )}

          <div className="flex gap-1.5 justify-center flex-wrap">
            {local.dice.map((d, i) => (
              <DieFace
                key={i}
                value={d}
                held={Boolean(local.held[i])}
                disabled={!canHold}
                onClick={() => {
                  soundService.tap();
                  setLocal((prev) => {
                    const held = [...prev.held];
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
              className="w-full min-h-[40px] px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              Tirar dados ({local.rollsLeft})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                statsRecordedRef.current = false;
                setRoundNonce((n) => n + 1);
                setLocal(createLocalYahtzee(mode === 'ai', diceCount));
              }}
              className="w-full min-h-[40px] px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Nueva partida
            </button>
          )}
        </div>

        {/* Scorecard Panel */}
        <div className="flex-1 min-h-0 overflow-y-auto native-scroll rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          {renderSplitScorecard({
            diceCount: local.diceCount,
            dice: local.dice,
            rollsLeft: local.rollsLeft,
            isMyTurn,
            myColIndex: 0,
            headers: seatIndices.map((s) => (s === 0 ? 'Tú' : 'Bot')),
            columns: seatIndices.map((s) => {
              const t = computeYahtzeeTotals(
                local.scores[s],
                local.yahtzeeBonus[s],
                local.diceCount
              );
              return {
                key: s,
                scores: local.scores[s],
                yahtzeeBonus: local.yahtzeeBonus[s],
                upperSum: t.upperSum,
                upperBonus: t.upperBonus,
                totalScore: t.totalScore,
              };
            }),
            onSelectCategory: (catId) => scoreLocal(0, catId),
          })}
        </div>
      </div>
    </div>
  );
};
