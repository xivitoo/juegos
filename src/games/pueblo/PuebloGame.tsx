import React, { useEffect, useState } from 'react';
import type { PuebloPublicState, PuebloRole } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type PuebloMode = 'local' | 'online';

interface PuebloGameProps {
  mode: PuebloMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const ROLE_LABELS: Record<PuebloRole, string> = {
  wolf: 'Lobo',
  seer: 'Vidente',
  doctor: 'Médico',
  villager: 'Aldeano',
};

interface LocalPuebloState {
  phase: 'night_pass' | 'day_vote' | 'finished';
  dayNumber: number;
  count: number;
  roles: PuebloRole[];
  alive: boolean[];
  turnCursor: number;
  peekVisible: boolean;
  wolfTarget: number | null;
  doctorTarget: number | null;
  seerResult: string | null;
  dawnMsg: string;
  winnerSide: 'town' | 'wolves' | null;
}

function createLocalPueblo(count: number): LocalPuebloState {
  const wolves = count >= 6 ? 2 : 1;
  const pool: PuebloRole[] = [];
  for (let i = 0; i < wolves; i++) pool.push('wolf');
  pool.push('seer', 'doctor');
  while (pool.length < count) pool.push('villager');
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return {
    phase: 'night_pass',
    dayNumber: 1,
    count,
    roles: pool,
    alive: Array(count).fill(true),
    turnCursor: 0,
    peekVisible: false,
    wolfTarget: null,
    doctorTarget: null,
    seerResult: null,
    dawnMsg: 'Noche 1 · Pasa el dispositivo en secreto',
    winnerSide: null,
  };
}

export const PuebloGame: React.FC<PuebloGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'pueblo',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const [localCount, setLocalCount] = useState(5);
  const [local, setLocal] = useState<LocalPuebloState>(() => createLocalPueblo(5));
  const [chatInput, setChatInput] = useState('');
  const [hideRole, setHideRole] = useState(false);

  const onlineState: PuebloPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'pueblo'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'local') {
      setLocal(createLocalPueblo(localCount));
    }
  }, [localCount, mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (4–10 jugadores)');
      else
        onMetaChange(
          `Día ${onlineState.dayNumber} · ${
            onlineState.phase === 'night'
              ? `Noche (${onlineState.timeLeft}s)`
              : onlineState.phase === 'day'
              ? `Día (${onlineState.timeLeft}s)`
              : 'Fin'
          }`
        );
    } else {
      onMetaChange(`Presencial ${local.count}J · Día ${local.dayNumber}`);
    }
  }, [local.count, local.dayNumber, mode, onMetaChange, onlineState]);

  const recordStats = (won: boolean) => {
    const next = storageService.updateStats((prev) => ({
      ...prev,
      pueblo: {
        played: prev.pueblo.played + 1,
        won: prev.pueblo.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
  };

  if (mode === 'online') {
    if (
      !online.room ||
      !onlineState ||
      onlineState.phase === 'waiting' ||
      online.room.playerCount < online.room.minPlayers
    ) {
      return (
        <OnlineRoomLobby
          gameId="pueblo"
          gameName="El Pueblo Duerme"
          subtitle="Sala temporal para 4–10 jugadores · Sin registro"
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

    const me = onlineState.players.find((p) => p.seat === onlineState.mySeat);
    const aliveMe = Boolean(me?.alive);
    const canNightAct =
      onlineState.phase === 'night' &&
      aliveMe &&
      !onlineState.myNightSubmitted &&
      onlineState.myRole !== 'villager';

    return (
      <div className="w-full h-full flex flex-col max-w-4xl mx-auto px-2.5 sm:px-6 pb-2 gap-2 overflow-y-auto native-scroll">
        <OnlineRoomBar
          gameId="pueblo"
          gameName="El Pueblo Duerme"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        {/* Role & Phase Header */}
        <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {onlineState.phase === 'night'
                ? `Noche ${onlineState.dayNumber} · ${onlineState.timeLeft}s`
                : onlineState.phase === 'day'
                ? `Día ${onlineState.dayNumber} · ${onlineState.timeLeft}s`
                : 'Partida finalizada'}
            </div>
            <div className="text-sm font-extrabold text-neutral-950 dark:text-white truncate">
              {hideRole ? 'Rol oculto' : `Tu rol: ${ROLE_LABELS[onlineState.myRole]}`}
              {!aliveMe && ' (Eliminado)'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setHideRole((v) => !v)}
            className="min-h-[38px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold shrink-0"
          >
            {hideRole ? 'Ver rol' : 'Ocultar'}
          </button>
        </div>

        <div className="shrink-0 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-3 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
          {onlineState.lastDawnText}
        </div>

        {onlineState.myRole === 'seer' && onlineState.seerFindings.length > 0 && (
          <div className="shrink-0 flex flex-wrap gap-1.5 text-[11px]">
            {onlineState.seerFindings.map((f) => (
              <span
                key={f.seat}
                className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-semibold"
              >
                Vidente: J{f.seat + 1} es {ROLE_LABELS[f.role]}
              </span>
            ))}
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2">
          {/* Players Grid */}
          <div className="flex-1 min-h-[150px] overflow-y-auto native-scroll grid grid-cols-2 sm:grid-cols-3 gap-2 content-start">
            {onlineState.players.map((p) => {
              const isMe = p.seat === onlineState.mySeat;
              const validNightTarget =
                canNightAct &&
                p.alive &&
                ((onlineState.myRole === 'wolf' && p.revealedRole !== 'wolf') ||
                  onlineState.myRole === 'doctor' ||
                  (onlineState.myRole === 'seer' && !isMe));
              const validDayVote =
                onlineState.phase === 'day' && aliveMe && p.alive && me?.votedFor === null;

              return (
                <div
                  key={p.seat}
                  className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 text-xs ${
                    !p.alive
                      ? 'opacity-50 border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900'
                      : isMe
                      ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#1a1a1a]'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717]'
                  }`}
                >
                  <div>
                    <div className="font-bold text-neutral-950 dark:text-white">
                      J{p.seat + 1} {isMe ? '(Tú)' : ''}
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {!p.alive
                        ? `Muerto (${p.revealedRole ? ROLE_LABELS[p.revealedRole] : '?'})`
                        : p.revealedRole
                        ? ROLE_LABELS[p.revealedRole]
                        : 'Vivo'}
                    </div>
                  </div>

                  {validNightTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'pueblo:night_action', targetSeat: p.seat });
                      }}
                      className="min-h-[38px] rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-bold"
                    >
                      {onlineState.myRole === 'wolf'
                        ? 'Atacar'
                        : onlineState.myRole === 'doctor'
                        ? 'Proteger'
                        : 'Investigar'}
                    </button>
                  )}

                  {validDayVote && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'pueblo:vote', targetSeat: p.seat });
                      }}
                      className="min-h-[38px] rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-bold"
                    >
                      Votar linchar
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Village Chat & Controls */}
          <div className="shrink-0 lg:w-64 h-36 sm:h-44 lg:h-auto flex flex-col rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto native-scroll p-2.5 space-y-1 text-xs">
              {onlineState.chat.map((c) => (
                <div
                  key={c.id}
                  className={
                    c.system
                      ? 'font-semibold text-neutral-500 dark:text-neutral-400'
                      : 'text-neutral-900 dark:text-neutral-100'
                  }
                >
                  {c.seat !== null && <span className="font-bold">J{c.seat + 1}: </span>}
                  {c.text}
                </div>
              ))}
            </div>

            {onlineState.phase === 'day' && aliveMe && (
              <div className="p-2 border-t border-neutral-100 dark:border-neutral-800 space-y-1.5">
                {me?.votedFor === null && (
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      online.sendAction({ type: 'pueblo:vote', targetSeat: 'skip' });
                    }}
                    className="w-full min-h-[36px] rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold"
                  >
                    Omitir voto del día
                  </button>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    online.sendAction({ type: 'pueblo:chat', text: chatInput });
                    setChatInput('');
                  }}
                  className="flex gap-1"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Debate del pueblo..."
                    className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-neutral-50 dark:bg-[#111] border border-neutral-200 dark:border-neutral-700 text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                  >
                    Ok
                  </button>
                </form>
              </div>
            )}

            {onlineState.phase === 'finished' && (
              <div className="p-2.5 border-t border-neutral-100 dark:border-neutral-800 text-center space-y-2">
                <div className="text-xs font-extrabold">
                  {onlineState.winnerSide === 'town' ? '¡Gana el Pueblo!' : '¡Ganan los Lobos!'}
                </div>
                <button
                  type="button"
                  onClick={() => online.sendAction({ type: 'room:rematch' })}
                  className="w-full min-h-[40px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                >
                  {onlineState.myRematchVoted ? `Esperando (${onlineState.rematchVotes})` : 'Revancha'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // LOCAL PASS-AND-PLAY MODE
  const advanceLocalNight = (patch: Partial<LocalPuebloState>) => {
    setLocal((prev) => {
      const merged = { ...prev, ...patch };
      let nextIdx = merged.turnCursor + 1;
      while (nextIdx < merged.count && !merged.alive[nextIdx]) nextIdx++;
      if (nextIdx >= merged.count) {
        // Dawn resolution
        const alive = [...merged.alive];
        let msg = 'Amanece sin víctimas en el pueblo.';
        if (merged.wolfTarget !== null && merged.wolfTarget !== merged.doctorTarget) {
          alive[merged.wolfTarget] = false;
          msg = `Anoche murió J${merged.wolfTarget + 1} (${ROLE_LABELS[merged.roles[merged.wolfTarget]]}).`;
        } else if (merged.wolfTarget !== null && merged.wolfTarget === merged.doctorTarget) {
          msg = '¡El Médico salvó a la víctima esta noche!';
        }
        const wolves = alive.filter((a, i) => a && merged.roles[i] === 'wolf').length;
        const others = alive.filter((a, i) => a && merged.roles[i] !== 'wolf').length;
        if (wolves === 0 || wolves >= others) {
          const side = wolves === 0 ? 'town' : 'wolves';
          recordStats(side === 'town');
          return {
            ...merged,
            alive,
            phase: 'finished',
            winnerSide: side,
            dawnMsg: msg,
            peekVisible: false,
            seerResult: null,
          };
        }
        return {
          ...merged,
          alive,
          phase: 'day_vote',
          dawnMsg: msg,
          peekVisible: false,
          seerResult: null,
        };
      }
      return {
        ...merged,
        turnCursor: nextIdx,
        peekVisible: false,
        seerResult: null,
      };
    });
  };

  const activeSeat = local.turnCursor;
  const activeRole = local.roles[activeSeat];

  return (
    <div className="w-full h-full flex flex-col max-w-2xl mx-auto px-3 sm:px-6 py-2 gap-3 overflow-y-auto native-scroll justify-start sm:justify-center">
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3">
        <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
          Aldea presencial:
        </span>
        <div className="flex items-center gap-1 overflow-x-auto">
          {[4, 5, 6, 7, 8].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                soundService.tap();
                setLocalCount(n);
                setLocal(createLocalPueblo(n));
              }}
              className={`h-9 w-9 rounded-xl text-xs font-bold ${
                localCount === n
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'bg-neutral-100 dark:bg-neutral-800'
              }`}
            >
              {n}J
            </button>
          ))}
        </div>
      </div>

      {local.phase === 'night_pass' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-5 text-center space-y-4">
          <div className="text-xs font-semibold text-neutral-500">Noche {local.dayNumber}</div>
          <h2 className="text-xl font-extrabold">Jugador {activeSeat + 1}</h2>
          {!local.peekVisible ? (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setLocal((p) => ({ ...p, peekVisible: true }));
              }}
              className="w-full min-h-[46px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
            >
              Ver mi rol y actuar en secreto
            </button>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-neutral-100 dark:bg-neutral-900 p-3 font-bold text-sm">
                Rol: {ROLE_LABELS[activeRole]}
              </div>
              {activeRole === 'villager' ? (
                <button
                  type="button"
                  onClick={() => advanceLocalNight({})}
                  className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                >
                  Ocultar y dormir
                </button>
              ) : (
                <div className="space-y-2">
                  {local.seerResult && (
                    <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {local.seerResult}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {local.alive.map((isAlive, idx) =>
                      isAlive && !(activeRole === 'seer' && idx === activeSeat) ? (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            soundService.step();
                            if (activeRole === 'wolf') advanceLocalNight({ wolfTarget: idx });
                            else if (activeRole === 'doctor') advanceLocalNight({ doctorTarget: idx });
                            else if (activeRole === 'seer') {
                              setLocal((p) => ({
                                ...p,
                                seerResult: `J${idx + 1} es ${ROLE_LABELS[p.roles[idx]]}`,
                              }));
                            }
                          }}
                          className="min-h-[40px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold"
                        >
                          J{idx + 1}
                        </button>
                      ) : null
                    )}
                  </div>
                  {local.seerResult && (
                    <button
                      type="button"
                      onClick={() => advanceLocalNight({})}
                      className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                    >
                      Ocultar y pasar móvil
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {local.phase === 'day_vote' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-5 space-y-4">
          <div className="text-center space-y-1">
            <div className="text-xs font-semibold text-neutral-500">Día {local.dayNumber}</div>
            <h3 className="text-base font-bold">{local.dawnMsg}</h3>
            <p className="text-xs text-neutral-500">Debatid y expulsad a un sospechoso (o pasad a la noche):</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {local.alive.map((isAlive, idx) =>
              isAlive ? (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    const alive = local.alive.map((a, i) => (i === idx ? false : a));
                    const wolves = alive.filter((a, i) => a && local.roles[i] === 'wolf').length;
                    const others = alive.filter((a, i) => a && local.roles[i] !== 'wolf').length;
                    if (wolves === 0 || wolves >= others) {
                      const side = wolves === 0 ? 'town' : 'wolves';
                      recordStats(side === 'town');
                      setLocal((p) => ({
                        ...p,
                        alive,
                        phase: 'finished',
                        winnerSide: side,
                        dawnMsg: `J${idx + 1} era ${ROLE_LABELS[p.roles[idx]]}.`,
                      }));
                    } else {
                      const firstAlive = alive.findIndex(Boolean);
                      setLocal((p) => ({
                        ...p,
                        alive,
                        phase: 'night_pass',
                        dayNumber: p.dayNumber + 1,
                        turnCursor: Math.max(0, firstAlive),
                        wolfTarget: null,
                        doctorTarget: null,
                        dawnMsg: `J${idx + 1} (${ROLE_LABELS[p.roles[idx]]}) fue expulsado.`,
                      }));
                    }
                  }}
                  className="min-h-[42px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold"
                >
                  Linchar J{idx + 1}
                </button>
              ) : null
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              const firstAlive = local.alive.findIndex(Boolean);
              setLocal((p) => ({
                ...p,
                phase: 'night_pass',
                dayNumber: p.dayNumber + 1,
                turnCursor: Math.max(0, firstAlive),
                wolfTarget: null,
                doctorTarget: null,
              }));
            }}
            className="w-full min-h-[42px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
          >
            Nadie muere hoy → Caer la noche
          </button>
        </div>
      )}

      {local.phase === 'finished' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-6 text-center space-y-3">
          <h3 className="text-lg font-extrabold">
            {local.winnerSide === 'town' ? '¡Gana el Pueblo!' : '¡Ganan los Lobos!'}
          </h3>
          <p className="text-xs text-neutral-500">{local.dawnMsg}</p>
          <div className="flex flex-wrap justify-center gap-1.5 text-[11px]">
            {local.roles.map((r, i) => (
              <span key={i} className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 font-semibold">
                J{i + 1}: {ROLE_LABELS[r]}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setLocal(createLocalPueblo(localCount))}
            className="min-h-[44px] px-5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
          >
            Nueva partida
          </button>
        </div>
      )}
    </div>
  );
};
